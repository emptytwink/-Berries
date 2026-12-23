from concurrent.futures import ThreadPoolExecutor
from sqlalchemy import select, func
from app.db import Session
from app.models import User, Order, Spin, Ledger, Assignment
from app.services import change_wallet
from app.main import writing
from conftest import client_for

def test_auth_roles_and_ownership(seed):
    c=client_for(1)
    assert c.get("/api/v1/admin/users").status_code==403
    assert c.post("/api/v1/orders",json={"product_id":1,"key":"order-123"},headers={"X-CSRF-Token":"bad"}).status_code==403
    order=c.post("/api/v1/orders",json={"product_id":1,"key":"order-123"}).json()
    other=client_for(2)
    assert other.get(f"/api/v1/orders/{order['id']}").status_code==404
    assert other.post(f"/api/v1/orders/{order['id']}/cancel").status_code==404
    assert c.post("/api/v1/auth/logout").status_code==200
    assert c.get("/api/v1/me").status_code==401

def test_order_idempotency_refund_and_balance(seed):
    c=client_for(1)
    assert c.get("/api/v1/me").json()["balance"]==100
    assert c.post("/api/v1/orders",json={"product_id":2,"key":"too-much"}).status_code==409
    payload={"product_id":1,"key":"order-123"}
    first=c.post("/api/v1/orders",json=payload).json()
    assert c.post("/api/v1/orders",json=payload).json()["id"]==first["id"]
    assert c.get("/api/v1/me").json()["balance"]==60
    assert c.post(f"/api/v1/orders/{first['id']}/cancel").status_code==200
    assert c.post(f"/api/v1/orders/{first['id']}/cancel").status_code==200
    assert c.get("/api/v1/me").json()["balance"]==100
    assert len(c.get("/api/v1/profile").json()["ledger"])==3

def test_coupon(seed):
    c=client_for(1)
    coupon=c.get("/api/v1/profile").json()["coupons"][0]["id"]
    payload={"product_id":1,"coupon_id":coupon,"key":"coupon-123"}
    order=c.post("/api/v1/orders",json=payload).json()
    assert order["total"]==20
    assert c.post("/api/v1/orders",json={**payload,"key":"coupon-456"}).status_code==409
    c.post(f"/api/v1/orders/{order['id']}/cancel")
    assert c.post("/api/v1/orders",json={**payload,"key":"coupon-789"}).status_code==200

def test_spin_assignment_retry_and_cooldown(seed):
    c=client_for(1)
    assert "assignments" not in c.get("/api/v1/wheel").json()
    first=c.post("/api/v1/wheel/spin",json={"key":"spin-1234"}).json()
    assert first["name"]=="СПА для двоих"
    assert c.post("/api/v1/wheel/spin",json={"key":"spin-1234"}).json()["id"]==first["id"]
    assert c.post("/api/v1/wheel/spin",json={"key":"spin-5678"}).status_code==409
    assert c.get("/api/v1/profile").json()["coupons"][0]["percent"]==100

def test_concurrent_spins_and_orders(seed):
    c=client_for(1)
    def request(i):
        return c.post("/api/v1/wheel/spin",json={"key":f"spin-{i:04d}"}).status_code
    with ThreadPoolExecutor(max_workers=6) as pool:
        statuses=list(pool.map(request,range(6)))
    assert statuses.count(200)==1 and statuses.count(409)==5
    def order(i):
        return c.post("/api/v1/orders",json={"product_id":1,"key":f"order-{i:04d}"}).status_code
    with ThreadPoolExecutor(max_workers=5) as pool:
        statuses=list(pool.map(order,range(5)))
    assert statuses.count(200)==2 and statuses.count(409)==3
    with Session() as db:
        assert db.get(User,1).balance==20
        assert db.scalar(select(func.count(Spin.id)))==1

def test_admin_wallet_and_catalog(seed):
    c=client_for(3)
    data={"delta":25,"reason":"Подарок","key":"adjust-123"}
    assert c.post("/api/v1/admin/users/1/wallet",json=data).status_code==200
    assert c.post("/api/v1/admin/users/1/wallet",json=data).status_code==200
    assert client_for(1).get("/api/v1/me").json()["balance"]==125
    p=c.get("/api/v1/admin/products").json()[0]
    body={k:p[k] for k in ("name","category","description","terms","price","image","active","available","popular","old_price")}
    body["price"]=55
    assert c.put(f"/api/v1/admin/products/{p['id']}",json=body).status_code==200
    assert c.post("/api/v1/admin/assignments",json={"user_id":1,"prize_id":2,"sequence":2}).status_code==200
    assert client_for(1).get("/api/v1/wheel").json()["prizes"][0].keys()=={"id","name"}

def test_recommendations_and_price_snapshot(seed):
    c=client_for(1)
    assert c.get("/api/v1/products",params={"q":"массаж"}).json()[0]["id"]==1
    assert c.post("/api/v1/favorites/1").json()["favorite"]
    assert c.get("/api/v1/products?favorite_only=true").json()[0]["id"]==1
    assert c.get("/api/v1/recommendations").json()[0]["category"]=="Забота"
    assert c.post("/api/v1/orders",json={"product_id":1,"key":"order-extra","price":0}).status_code==422
    order=c.post("/api/v1/orders",json={"product_id":1,"key":"order-snapshot"}).json()
    a=client_for(3)
    p=next(x for x in a.get("/api/v1/admin/products").json() if x["id"]==1)
    body={k:p[k] for k in ("name","category","description","terms","price","image","active","available","popular","old_price")}
    assert a.put("/api/v1/admin/products/1",json={**body,"price":90}).status_code==200
    assert c.get("/api/v1/orders/"+str(order["id"])).json()["total"]==40
