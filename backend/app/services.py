from datetime import timedelta
from fastapi import HTTPException
from sqlalchemy import select, func
from .models import *

def fail(message, code=400):
    raise HTTPException(code, message)

def locked_user(db, uid):
    user = db.scalar(select(User).where(User.id == uid).with_for_update())
    if not user:
        fail("Пользователь не найден", 404)
    return user

def change_wallet(db, uid, delta, reason, source, event):
    user = locked_user(db, uid)
    old = db.scalar(select(Ledger).where(Ledger.event == event))
    if old:
        if (old.user_id, old.delta, old.source) != (uid, delta, source):
            fail("Идентификатор операции уже использован", 409)
        return old
    if user.balance + delta < 0:
        fail("Недостаточно ЛавКоинов", 409)
    user.balance += delta
    item = Ledger(user_id=uid, delta=delta, reason=reason, source=source, event=event)
    db.add(item)
    db.flush()
    return item

def create_order(db, uid, product_id, coupon_id, key):
    user = locked_user(db, uid)
    existing = db.scalar(select(Order).where(Order.user_id == uid, Order.key == key))
    if existing:
        if (existing.product_id, existing.coupon_id) != (product_id, coupon_id):
            fail("Ключ уже использован для другого заказа", 409)
        return existing
    product = db.scalar(select(Product).where(Product.id == product_id).with_for_update())
    if not product or not product.active or not product.available:
        fail("Подарок недоступен", 404)
    total = product.price
    if coupon_id is not None:
        coupon = db.scalar(select(Coupon).where(Coupon.id == coupon_id, Coupon.user_id == uid).with_for_update())
        if not coupon or not coupon.active or coupon.used or coupon.expires <= now():
            fail("Купон недоступен", 409)
        if coupon.product_id and coupon.product_id != product_id or coupon.category and coupon.category != product.category:
            fail("Купон не подходит к подарку", 400)
        total = (total * (100 - coupon.percent) + 99) // 100
        coupon.used = True
    order = Order(user_id=uid, product_id=product_id, name=product.name, original=product.price, total=total, coupon_id=coupon_id, key=key)
    db.add(order)
    db.flush()
    change_wallet(db, uid, -total, "Заказ: " + product.name, "order", f"order:{order.id}")
    return order

def set_status(db, order_id, status):
    order = db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if not order:
        fail("Заказ не найден", 404)
    locked_user(db, order.user_id)
    transitions = {"Создан": ["Ожидает подтверждения", "Подтверждён", "Отменён"],
      "Ожидает подтверждения": ["Подтверждён", "Отменён"], "Подтверждён": ["Готов к получению", "Отменён"],
      "Готов к получению": ["Получен", "Отменён"], "Получен": [], "Отменён": []}
    if status == order.status:
        return order
    if status not in transitions.get(order.status, []):
        fail("Недопустимый переход статуса", 409)
    if status == "Отменён":
        change_wallet(db, order.user_id, order.total, "Возврат: " + order.name, "refund", f"refund:{order.id}")
        if order.coupon_id:
            coupon = db.get(Coupon, order.coupon_id)
            if coupon and coupon.active and coupon.expires > now():
                coupon.used = False
    order.status = status
    return order

def spin(db, uid, key):
    locked_user(db, uid)
    previous = db.scalar(select(Spin).where(Spin.user_id == uid, Spin.key == key))
    if previous:
        return previous
    last = db.scalar(select(Spin).where(Spin.user_id == uid).order_by(Spin.created.desc()).limit(1))
    if last and last.created + timedelta(hours=24) > now():
        fail("Следующее вращение будет доступно через 24 часа после предыдущего", 409)
    count = db.scalar(select(func.count(Spin.id)).where(Spin.user_id == uid))
    assignment = db.scalar(select(Assignment).where(Assignment.user_id == uid, Assignment.sequence == count + 1, Assignment.used == False))
    if not assignment:
        fail("Новый сюрприз ещё не подготовлен", 409)
    prize = db.get(Prize, assignment.prize_id)
    if not prize or not prize.active:
        fail("Сюрприз временно недоступен", 409)
    assignment.used = True
    result = Spin(user_id=uid, prize_id=prize.id, name=prize.name, description=prize.description, key=key)
    db.add(result)
    db.flush()
    if prize.kind == "coins":
        change_wallet(db, uid, prize.value, "Колесо: " + prize.name, "wheel", f"spin:{result.id}")
    elif prize.kind in ("discount", "gift"):
        db.add(Coupon(user_id=uid, name=prize.name, percent=100 if prize.kind == "gift" else prize.value,
            product_id=prize.product_id, category=prize.category, expires=now()+timedelta(days=prize.days)))
    return result

def audit(db, actor, action, detail):
    db.add(Audit(actor=actor, action=action, detail=str(detail)[:2000]))
