import os, secrets, hashlib, hmac, io, uuid, json, logging, time
from contextlib import contextmanager
from datetime import timedelta
from pathlib import Path
from typing import Literal
from fastapi import FastAPI, Request, Response, Depends, HTTPException, UploadFile, File
from fastapi.responses import JSONResponse
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool
from pydantic import BaseModel, Field, ConfigDict, model_validator
from .passwords import PasswordHasher
from PIL import Image, UnidentifiedImageError
from sqlalchemy import select, func, text, inspect, case
from .db import Session, engine, begin_write
from .models import *
from .services import *

app = FastAPI(title="ЛавBerries", docs_url=None, redoc_url=None, openapi_url=None)
hosts = os.getenv("ALLOWED_HOSTS", "localhost,127.0.0.1,testserver").split(",")
app.add_middleware(TrustedHostMiddleware, allowed_hosts=hosts)
production = os.getenv("ENVIRONMENT") == "production"
allowed_origins = set(os.getenv("PUBLIC_ORIGIN", "").rstrip("/").split(","))
if not production:
    allowed_origins.update(["http://localhost:5173","http://127.0.0.1:5173","http://localhost:8000","http://127.0.0.1:8000","http://testserver"])
uploads = Path(os.getenv("UPLOAD_DIR", "uploads"))
uploads.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=uploads), name="uploads")
ph = PasswordHasher()
log = logging.getLogger("lavzon")
log.setLevel(logging.INFO)
if not log.handlers:
    log.addHandler(logging.StreamHandler())

def rate_allowed(ip, token="", game=False):
    with writing() as db:
        if not str(engine.url).startswith("sqlite"):
            db.execute(text("SELECT pg_advisory_xact_lock(734192)"))
        session=db.get(LoginSession,digest(token)) if game and token else None
        if session and session.expires>now():
            # Scene actions and refreshes are frequent. Separate each signed-in
            # player's game traffic from the shared IP and login limits.
            k=digest("game:user:"+str(session.user_id))
            limit=1200
        else:
            k=digest("api:"+ip)
            limit=240
        row=db.get(Throttle,k)
        if not row:
            row=Throttle(key=k,count=0,reset=now()+timedelta(minutes=1)); db.add(row)
        if row.reset<=now():
            row.count=0; row.reset=now()+timedelta(minutes=1)
        row.count+=1
        return row.count<=limit

@app.middleware("http")
async def headers(request, call_next):
    rid = uuid.uuid4().hex
    if request.url.path.startswith("/api/") and not await run_in_threadpool(
        rate_allowed, request.client.host if request.client else "unknown",
        request.cookies.get("lavzon_session",""), request.url.path.startswith("/api/v1/game/")):
        response=JSONResponse(status_code=429,content={"detail":"Слишком много запросов"})
    else:
        response = await call_next(request)
    response.headers["X-Request-ID"] = rid
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "same-origin"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    log.info(json.dumps({"request_id":rid,"method":request.method,"path":request.url.path,"status":response.status_code}))
    return response

@app.exception_handler(Exception)
async def unexpected(request, exc):
    log.exception("Unhandled request error")
    return JSONResponse(status_code=500, content={"detail":"Не удалось выполнить запрос"})

@contextmanager
def writing():
    with Session() as db:
        try:
            begin_write(db)
            yield db
            db.commit()
        except:
            db.rollback()
            raise

def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()

def csrf(token):
    return hmac.new(token.encode(), b"lavzon-csrf-v1", hashlib.sha256).hexdigest()

def current(request: Request):
    token = request.cookies.get("lavzon_session", "")
    with Session() as db:
        session = db.get(LoginSession, digest(token)) if token else None
        if not session or session.expires <= now():
            fail("Войди в профиль", 401)
        user = db.get(User, session.user_id)
        return {"id":user.id, "name":user.name, "email":user.email, "admin":user.admin, "balance":user.balance, "csrf":csrf(token)}

def mutation(request: Request, user=Depends(current)):
    if not hmac.compare_digest(request.headers.get("X-CSRF-Token", ""), user["csrf"]):
        fail("Обнови страницу и повтори действие", 403)
    origin = request.headers.get("origin")
    if origin and origin.rstrip("/") not in allowed_origins:
        fail("Недопустимый источник", 403)
    return user

def admin(user=Depends(current)):
    if not user["admin"]:
        fail("Доступ запрещён", 403)
    return user

def admin_write(user=Depends(mutation)):
    if not user["admin"]:
        fail("Доступ запрещён", 403)
    return user

def record(obj):
    return {c.key: getattr(obj, c.key) for c in inspect(obj).mapper.column_attrs if c.key not in {"password","token","key","event","search_name"}}

class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")
class Login(Strict):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=256)
class Key(Strict):
    key: str = Field(min_length=8, max_length=100, pattern=r"^[a-zA-Z0-9_-]+$")
class OrderInput(Key):
    product_id: int = Field(gt=0)
    coupon_id: int | None = Field(default=None, gt=0)

@app.get("/health")
def health():
    return {"status":"ok"}

@app.get("/ready")
def ready():
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1 FROM users LIMIT 1"))
        return {"status":"ready"}
    except Exception:
        raise HTTPException(503, "Not ready")

@app.post("/api/v1/auth/login")
def login(data: Login, request: Request, response: Response):
    origin = request.headers.get("origin")
    if origin and origin.rstrip("/") not in allowed_origins:
        fail("Недопустимый источник", 403)
    email = data.email.strip().lower()
    throttle_key = digest("login:" + (request.client.host if request.client else "unknown"))
    # Commit failed attempts as well as successful attempts.
    with writing() as db:
        if not str(engine.url).startswith("sqlite"):
            db.execute(text("SELECT pg_advisory_xact_lock(734191)"))
        throttle = db.get(Throttle, throttle_key)
        if not throttle or throttle.reset <= now():
            if not throttle:
                throttle = Throttle(key=throttle_key, count=0, reset=now()+timedelta(minutes=15))
                db.add(throttle)
            throttle.count = 0
            throttle.reset = now()+timedelta(minutes=15)
        if throttle.count >= 10:
            fail("Слишком много попыток. Попробуй позже", 429)
        throttle.count += 1
        user = db.scalar(select(User).where(User.email == email))
        valid = False
        if user:
            valid = ph.verify(user.password, data.password)
        if valid:
            throttle.count = 0
            token = secrets.token_urlsafe(32)
            db.add(LoginSession(token=digest(token), user_id=user.id, expires=now()+timedelta(days=14)))
    if not valid:
        fail("Неверная почта или пароль", 401)
    response.set_cookie("lavzon_session", token, httponly=True, secure=production, samesite="lax", max_age=1209600, path="/")
    return {"ok":True}

@app.get("/api/v1/me")
def me(user=Depends(current)):
    return user

@app.get("/api/v1/session")
def session_info(request:Request):
    try:
        return current(request)
    except HTTPException as exc:
        if exc.status_code==401: return None
        raise

@app.post("/api/v1/auth/logout")
def logout(request: Request, response: Response, user=Depends(mutation)):
    with writing() as db:
        obj = db.get(LoginSession, digest(request.cookies["lavzon_session"]))
        if obj: db.delete(obj)
    response.delete_cookie("lavzon_session", path="/")
    return {"ok":True}

@app.get("/api/v1/products")
def products(q: str = "", category: str = "", sort: Literal["default","asc","desc"] = "default", offset: int = 0, limit: int = 50, available_only: bool = False, favorite_only: bool = False, user=Depends(current)):
    with Session() as db:
        query = select(Product).where(Product.active == True)
        if q: query = query.where(Product.search_name.contains(q[:100].casefold(),autoescape=True))
        if category: query = query.where(Product.category == category[:40])
        if available_only: query = query.where(Product.available == True)
        if favorite_only: query = query.where(Product.id.in_(select(Favorite.product_id).where(Favorite.user_id==user["id"])))
        query = query.order_by(Product.price.asc() if sort=="asc" else Product.price.desc() if sort=="desc" else Product.id)
        fav = set(db.scalars(select(Favorite.product_id).where(Favorite.user_id == user["id"])))
        return [{**record(p), "favorite":p.id in fav} for p in db.scalars(query.offset(max(0,offset)).limit(max(1,min(100,limit))))]

@app.get("/api/v1/recommendations")
def recommendations(user=Depends(current)):
    with Session() as db:
        uid=user["id"]
        fav=set(db.scalars(select(Favorite.product_id).where(Favorite.user_id==uid)))
        scores={}
        for cat,n in db.execute(select(Product.category,func.count()).join(Favorite,Favorite.product_id==Product.id).where(Favorite.user_id==uid).group_by(Product.category)):
            scores[cat]=n*2
        for cat,n in db.execute(select(Product.category,func.count()).join(Order,Order.product_id==Product.id).where(Order.user_id==uid,Order.status!="Отменён").group_by(Product.category)):
            scores[cat]=scores.get(cat,0)+n
        query=select(Product).where(Product.active==True)
        if scores: query=query.order_by(case(scores,value=Product.category,else_=0).desc())
        query=query.order_by(Product.popular.asc(),Product.id)
        return [{**record(p),"favorite":p.id in fav} for p in db.scalars(query.limit(12))]

@app.get("/api/v1/products/{pid}")
def product(pid: int, user=Depends(current)):
    with Session() as db:
        p = db.get(Product, pid)
        if not p or not p.active: fail("Подарок не найден",404)
        return {**record(p), "favorite":bool(db.get(Favorite,(user["id"],pid)))}

@app.post("/api/v1/favorites/{pid}")
def favorite(pid: int, user=Depends(mutation)):
    with writing() as db:
        locked_user(db,user["id"])
        p = db.get(Product,pid)
        if not p or not p.active: fail("Подарок не найден",404)
        f = db.get(Favorite,(user["id"],pid))
        if f: db.delete(f)
        else: db.add(Favorite(user_id=user["id"],product_id=pid))
        return {"favorite":not bool(f)}

@app.post("/api/v1/orders")
def order(data: OrderInput, user=Depends(mutation)):
    with writing() as db:
        return record(create_order(db,user["id"],data.product_id,data.coupon_id,data.key))

@app.get("/api/v1/orders")
def orders(offset: int = 0, user=Depends(current)):
    with Session() as db:
        return [record(o) for o in db.scalars(select(Order).where(Order.user_id==user["id"]).order_by(Order.id.desc()).offset(max(0,offset)).limit(50))]

@app.get("/api/v1/orders/{oid}")
def order_detail(oid: int, user=Depends(current)):
    with Session() as db:
        obj = db.scalar(select(Order).where(Order.id==oid, Order.user_id==user["id"]))
        if not obj: fail("Заказ не найден",404)
        return record(obj)

@app.post("/api/v1/orders/{oid}/cancel")
def cancel(oid: int, user=Depends(mutation)):
    with writing() as db:
        obj = db.scalar(select(Order).where(Order.id==oid, Order.user_id==user["id"]))
        if not obj: fail("Заказ не найден",404)
        return record(set_status(db,oid,"Отменён"))

@app.get("/api/v1/profile")
def profile(user=Depends(current)):
    with Session() as db:
        uid=user["id"]
        return {"ledger":[record(x) for x in db.scalars(select(Ledger).where(Ledger.user_id==uid).order_by(Ledger.id.desc()).limit(100))],
          "coupons":[record(x) for x in db.scalars(select(Coupon).where(Coupon.user_id==uid).order_by(Coupon.id.desc()))],
          "spins":[record(x) for x in db.scalars(select(Spin).where(Spin.user_id==uid).order_by(Spin.id.desc()).limit(100))],
          "favorites":[x for x in db.scalars(select(Favorite.product_id).where(Favorite.user_id==uid))]}

@app.get("/api/v1/wheel")
def wheel(user=Depends(current)):
    with Session() as db:
        last=db.scalar(select(Spin).where(Spin.user_id==user["id"]).order_by(Spin.created.desc()).limit(1))
        return {"next_at":(last.created+timedelta(hours=24)).isoformat()+"Z" if last else None,
          "prizes":[{"id":p.id,"name":p.name} for p in db.scalars(select(Prize).where(Prize.active==True).order_by(Prize.position,Prize.id))]}

@app.post("/api/v1/wheel/spin")
def do_spin(data: Key, user=Depends(mutation)):
    with writing() as db:
        return record(spin(db,user["id"],data.key))

CATEGORIES = ("Отдых","Впечатления","Еда","Забота","Романтика","Сюрпризы","Премиум")
class ProductInput(Strict):
    name: str = Field(min_length=1,max_length=120)
    category: Literal["Отдых","Впечатления","Еда","Забота","Романтика","Сюрпризы","Премиум"]
    description: str = Field(min_length=1,max_length=3000)
    terms: str = Field(default="Согласуй получение с создателем подарка.",max_length=2000)
    price: int = Field(ge=0,le=1000000)
    old_price: int | None = Field(default=None,ge=0,le=1000000)
    image: str = Field(pattern=r"^/(art/[a-z0-9_-]+\.svg|uploads/[a-f0-9]{32}\.webp)$",max_length=250)
    active: bool = True
    available: bool = True
    popular: bool = False
    @model_validator(mode="after")
    def check_discount(self):
        if self.old_price is not None and self.old_price <= self.price:
            raise ValueError("Старая цена должна быть выше текущей")
        return self
class PrizeInput(Strict):
    name: str = Field(min_length=1,max_length=120)
    description: str = Field(min_length=1,max_length=3000)
    image: str = Field(default="/art/surprise.svg",pattern=r"^/(art/[a-z0-9_-]+\.svg|uploads/[a-f0-9]{32}\.webp)$")
    kind: Literal["coins","discount","gift","physical","surprise"]
    value: int = Field(default=0,ge=0,le=1000000)
    product_id: int | None = Field(default=None,gt=0)
    category: Literal["Отдых","Впечатления","Еда","Забота","Романтика","Сюрпризы","Премиум"] | None = None
    days: int = Field(default=7,ge=1,le=365)
    active: bool = True
    position: int = Field(default=0,ge=0)
class CouponInput(Strict):
    user_id: int = Field(gt=0)
    name: str = Field(min_length=1,max_length=120)
    percent: int = Field(ge=1,le=100)
    product_id: int | None = Field(default=None,gt=0)
    category: Literal["Отдых","Впечатления","Еда","Забота","Романтика","Сюрпризы","Премиум"] | None = None
    days: int = Field(default=7,ge=1,le=365)
    active: bool = True
class UserInput(Strict):
    name: str = Field(min_length=1,max_length=80)
    email: str = Field(min_length=3,max_length=254,pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    password: str = Field(min_length=12,max_length=256)
class Adjustment(Key):
    delta: int = Field(ge=-1000000,le=1000000)
    reason: str = Field(min_length=3,max_length=200)
class NameInput(Strict):
    name: str = Field(min_length=1,max_length=80)
class AssignInput(Strict):
    user_id: int = Field(gt=0)
    prize_id: int = Field(gt=0)
    sequence: int = Field(gt=0)
class StatusInput(Strict):
    status: Literal["Создан","Ожидает подтверждения","Подтверждён","Готов к получению","Получен","Отменён"]

@app.get("/api/v1/admin/{kind}")
def admin_list(kind: str, user=Depends(admin)):
    models={"products":Product,"users":User,"prizes":Prize,"assignments":Assignment,"orders":Order,"coupons":Coupon,"audit":Audit,"spins":Spin,"ledger":Ledger}
    if kind not in models: fail("Раздел не найден",404)
    model=models[kind]
    with Session() as db:
        return [record(o) for o in db.scalars(select(model).order_by(model.id.desc()).limit(200))]

def validate_refs(db, data):
    if getattr(data,"product_id",None) and not db.get(Product,data.product_id): fail("Товар не найден",404)
    if getattr(data,"user_id",None) and not db.get(User,data.user_id): fail("Пользователь не найден",404)

def save_entity(db, model, data, ident, actor):
    validate_refs(db,data)
    obj=db.get(model,ident) if ident else model()
    if ident and not obj: fail("Запись не найдена",404)
    for k,v in data.model_dump().items():
        if k != "days" or model != Coupon:
            setattr(obj,k,v)
    if model == Coupon: obj.expires=now()+timedelta(days=data.days)
    db.add(obj)
    db.flush()
    audit(db,actor,model.__tablename__+".save",obj.id)
    return record(obj)

@app.post("/api/v1/admin/products")
def add_product(data: ProductInput,user=Depends(admin_write)):
    with writing() as db: return save_entity(db,Product,data,None,user["id"])
@app.put("/api/v1/admin/products/{ident}")
def edit_product(ident:int,data: ProductInput,user=Depends(admin_write)):
    with writing() as db: return save_entity(db,Product,data,ident,user["id"])
@app.post("/api/v1/admin/prizes")
def add_prize(data: PrizeInput,user=Depends(admin_write)):
    if data.kind=="discount" and not 1<=data.value<=100: fail("Скидка должна быть от 1 до 100%")
    with writing() as db: return save_entity(db,Prize,data,None,user["id"])
@app.put("/api/v1/admin/prizes/{ident}")
def edit_prize(ident:int,data: PrizeInput,user=Depends(admin_write)):
    if data.kind=="discount" and not 1<=data.value<=100: fail("Скидка должна быть от 1 до 100%")
    with writing() as db: return save_entity(db,Prize,data,ident,user["id"])
@app.post("/api/v1/admin/coupons")
def add_coupon(data: CouponInput,user=Depends(admin_write)):
    with writing() as db: return save_entity(db,Coupon,data,None,user["id"])
@app.put("/api/v1/admin/coupons/{ident}")
def edit_coupon(ident:int,data: CouponInput,user=Depends(admin_write)):
    with writing() as db: return save_entity(db,Coupon,data,ident,user["id"])
@app.post("/api/v1/admin/users")
def add_user(data: UserInput,user=Depends(admin_write)):
    with writing() as db:
        email=data.email.strip().lower()
        if db.scalar(select(User).where(User.email==email)): fail("Почта уже используется",409)
        obj=User(name=data.name,email=email,password=ph.hash(data.password))
        db.add(obj); db.flush()
        change_wallet(db,obj.id,100,"Стартовый баланс","initial",f"initial:{obj.id}")
        audit(db,user["id"],"users.create",obj.id)
        return record(obj)
@app.put("/api/v1/admin/users/{ident}")
def edit_user(ident:int,data:NameInput,user=Depends(admin_write)):
    with writing() as db:
        obj=locked_user(db,ident); obj.name=data.name
        audit(db,user["id"],"users.rename",ident)
        return record(obj)
@app.post("/api/v1/admin/users/{ident}/wallet")
def adjust(ident:int,data:Adjustment,user=Depends(admin_write)):
    with writing() as db:
        result=change_wallet(db,ident,data.delta,data.reason,"admin",f"admin:{user['id']}:{data.key}")
        audit(db,user["id"],"wallet.adjust",result.id)
        return record(result)
@app.post("/api/v1/admin/assignments")
def assign(data:AssignInput,user=Depends(admin_write)):
    with writing() as db:
        validate_refs(db,data)
        locked_user(db,data.user_id)
        if not db.get(Prize,data.prize_id): fail("Приз не найден",404)
        old=db.scalar(select(Assignment).where(Assignment.user_id==data.user_id,Assignment.sequence==data.sequence))
        if old:
            if old.used: fail("Вращение уже использовано",409)
            old.prize_id=data.prize_id
        else:
            old=Assignment(**data.model_dump()); db.add(old)
        db.flush(); audit(db,user["id"],"wheel.assign",old.id)
        return record(old)
@app.put("/api/v1/admin/orders/{ident}")
def status(ident:int,data:StatusInput,user=Depends(admin_write)):
    with writing() as db:
        obj=set_status(db,ident,data.status); audit(db,user["id"],"orders.status",ident)
        return record(obj)

@app.post("/api/v1/admin/images")
def upload(file: UploadFile = File(...),user=Depends(admin_write)):
    content=file.file.read(5*1024*1024+1)
    if len(content)>5*1024*1024: fail("Изображение больше 5 МБ")
    try:
        with Image.open(io.BytesIO(content)) as img:
            if img.format not in ("JPEG","PNG","WEBP") or img.width*img.height>16000000:
                fail("Недопустимый формат или размер")
            img.load()
            clean=img.convert("RGB")
            clean.thumbnail((1800,1800))
            name=uuid.uuid4().hex+".webp"
            clean.save(uploads/name,"WEBP",quality=88)
    except (OSError,ValueError,Image.DecompressionBombError):
        fail("Некорректное изображение")
    with writing() as db: audit(db,user["id"],"images.upload",name)
    return {"image":"/uploads/"+name}

from .game_routes import install_game
install_game(app,current,mutation,admin,admin_write,writing)
