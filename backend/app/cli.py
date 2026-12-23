import argparse, getpass, os, secrets
from .passwords import PasswordHasher
from sqlalchemy import select
from .db import Session, begin_write
from .models import *
from .services import change_wallet

CATALOG = [
 ("Массаж 20 минут","Забота",40,"massage","Немного времени для расслабления и заботы о себе."),
 ("Кофе от любимого","Еда",15,"coffee","Твой любимый кофе, приготовленный с любовью."),
 ("Пицца на выбор","Еда",60,"pizza","Выбери любую пиццу для уютного вечера."),
 ("Вечер кино","Отдых",30,"cinema","Фильм на твой вкус, плед и вкусные закуски."),
 ("Букет цветов","Романтика",120,"flowers","Красивый букет, выбранный специально для тебя."),
 ("СПА для двоих","Премиум",250,"spa","День отдыха и восстановления вместе."),
 ("Любовное письмо","Романтика",10,"letter","Искренние слова в красивом письме."),
 ("Утро без домашних дел","Забота",35,"morning","Сегодня все домашние дела берёт на себя любимый."),
 ("Свидание на выбор","Впечатления",100,"date","Выбери место и формат нашего следующего свидания."),
 ("Секретный подарок","Сюрпризы",150,"surprise","Персональный сюрприз от создателя ЛавBerries."),
 ("Обнимашки","Романтика",0,"hug","Бесплатные обнимашки в любое удобное время.")
]

def catalog(db):
    if db.scalar(select(Product.id).limit(1)): return
    for i,(name,cat,price,art,desc) in enumerate(CATALOG):
        db.add(Product(name=name,category=cat,price=price,image=f"/art/{art}.svg",description=desc,popular=i<6))
    db.flush()
    for i,(name,kind,value,art) in enumerate([
      ("50 ЛавКоинов","coins",50,"coin"),("Скидка 50%","discount",50,"letter"),
      ("СПА для двоих","gift",0,"spa"),("Секретный сюрприз","surprise",0,"surprise")]):
        db.add(Prize(name=name,kind=kind,value=value,image=f"/art/{art}.svg",description="Условия получения согласуй с создателем подарков.",product_id=6 if kind=="gift" else None,position=i))

def main():
    parser=argparse.ArgumentParser()
    sub=parser.add_subparsers(dest="command",required=True)
    sub.add_parser("seed")
    sub.add_parser("demo")
    p=sub.add_parser("create-admin"); p.add_argument("--email",required=True); p.add_argument("--name",default="Администратор")
    args=parser.parse_args()
    if args.command=="demo" and os.getenv("ENVIRONMENT")=="production":
        raise SystemExit("Demo is disabled in production")
    password=None
    if args.command=="create-admin":
        password=getpass.getpass("Пароль (не менее 12 символов): ")
        if len(password)<12 or password!=getpass.getpass("Повтори пароль: "): raise SystemExit("Пароли не совпадают или слишком короткие")
    with Session.begin() as db:
        begin_write(db)
        if args.command in ("seed","demo"): catalog(db)
        if args.command=="create-admin":
            email=args.email.strip().lower()
            if db.scalar(select(User).where(User.email==email)): raise SystemExit("Пользователь уже существует")
            user=User(email=email,name=args.name,password=PasswordHasher().hash(password),admin=True)
            db.add(user); db.flush()
            change_wallet(db,user.id,100,"Стартовый баланс","initial",f"initial:{user.id}")
        if args.command=="demo":
            email="demo@lavzon.local"
            if db.scalar(select(User).where(User.email==email)): raise SystemExit("Демо-пользователь уже существует")
            password=secrets.token_urlsafe(18)
            user=User(email=email,name="Оля",password=PasswordHasher().hash(password),admin=True)
            db.add(user); db.flush()
            change_wallet(db,user.id,320,"Стартовый баланс","initial",f"initial:{user.id}")
            prizes=list(db.scalars(select(Prize).order_by(Prize.position)))
            for i,p in enumerate(prizes,1): db.add(Assignment(user_id=user.id,prize_id=p.id,sequence=i))
    if args.command=="demo": print(f"Локальный вход: {email}\nПароль: {password}")

if __name__=="__main__": main()
