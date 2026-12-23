import { useState } from 'react'
import { Coffee, Sparkles, Utensils, Flower2, Heart, Gift, Gem } from 'lucide-react'
import { ProductCard, SectionHead, Price, Modal, Empty } from './components'
import { WheelPage } from './wheel'
import { post, key } from './api'
import type { Product, User, Coupon } from './types'

export const categories = [
  ['Отдых',Coffee],['Впечатления',Sparkles],['Еда',Utensils],['Забота',Flower2],['Романтика',Heart],['Сюрпризы',Gift],['Премиум',Gem]
] as const
type MarketProps = {products:Product[];open:(id:number)=>void;favorite:(id:number)=>void;go:(page:string)=>void}
export function Cards({products,open,favorite}:Pick<MarketProps,'products'|'open'|'favorite'>) {
  return products.length?<div className="product-grid">{products.map(p=><ProductCard key={p.id} product={p} onOpen={()=>open(p.id)} onFavorite={()=>favorite(p.id)}/>)}</div>:<Empty>Подарков пока нет. Попробуй изменить фильтры.</Empty>
}
export function Home({products,favorites,loaded,open,favorite,user,category,setCategory,sort,setSort,available,setAvailable,more,hasMore,onSpin}:{
  user:User;favorites:Product[];loaded:boolean;category:string;setCategory:(s:string)=>void;sort:string;setSort:(s:string)=>void;available:boolean;setAvailable:(v:boolean)=>void;more:()=>void;hasMore:boolean;onSpin:()=>void
}&MarketProps) {
  return <>
    <div className="greeting"><h1>Привет, {user.name}!</h1></div>
    <WheelPage refresh={onSpin} userId={user.id}/>
    <section className="market-section"><SectionHead title="Категории"/><div className="category-grid">
      <button className={'category-chip '+(!category?'chosen':'')} aria-pressed={!category} onClick={()=>setCategory('')}>Все подарки</button>
      {categories.map(([name,Icon],i)=><button className={'category-chip tone-'+i+(category===name?' chosen':'')} aria-pressed={category===name} key={name} onClick={()=>setCategory(category===name?'':name)}><span><Icon size={20}/></span>{name}</button>)}
    </div></section>
    {!!favorites.length && <section className="market-section" id="favorites"><SectionHead title="Избранное"/>
      <Cards products={favorites} open={open} favorite={favorite}/>
    </section>}
    <section className="market-section" id="products"><SectionHead title="Подарки"/>
      <details className="catalog-filters"><summary>Фильтры</summary><div className="filters">
        <label>Сортировка<select value={sort} onChange={e=>setSort(e.target.value)}><option value="default">По умолчанию</option><option value="asc">Сначала дешевле</option><option value="desc">Сначала дороже</option></select></label>
        <label className="check"><input type="checkbox" checked={available} onChange={e=>setAvailable(e.target.checked)}/> Только в наличии</label>
      </div></details>
      {loaded?<Cards products={products} open={open} favorite={favorite}/>:<p role="status">Загружаем подарки…</p>}
      {hasMore && <button className="secondary load-more" onClick={more}>Показать ещё</button>}
    </section>
  </>
}
export function ProductDetail({product,user,coupons,onClose,onDone,onFavorite}:{product:Product;user:User;coupons:Coupon[];onClose:()=>void;onDone:()=>void;onFavorite:()=>void}) {
  const [confirm,setConfirm]=useState(false),[coupon,setCoupon]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[requestKey]=useState(key)
  const valid=coupons.filter(c=>c.active&&!c.used&&new Date(c.expires+'Z').getTime()>Date.now()&&(!c.product_id||c.product_id===product.id)&&(!c.category||c.category===product.category))
  const chosen=valid.find(c=>String(c.id)===coupon)
  const total=Math.ceil(product.price*(100-(chosen?.percent??0))/100)
  async function buy() {
    setBusy(true);setError('')
    try {await post('/orders',{product_id:product.id,coupon_id:chosen?.id??null,key:requestKey});onDone()}
    catch(e){setError((e as Error).message);setBusy(false)}
  }
  return <Modal title={confirm?'Подтверждение заказа':product.name} onClose={onClose}>
    {!confirm?<><img className="detail-art" src={product.image} alt=""/><span className="category-label">{product.category}</span><p>{product.description}</p><p><b>Условия получения</b><br/>{product.terms}</p><Price value={product.price}/><div className="modal-actions"><button className="primary" disabled={!product.available} onClick={()=>setConfirm(true)}>{product.available?'Получить подарок':'Недоступен'}</button><button className="secondary" onClick={onFavorite}>{product.favorite?'Убрать из избранного':'В избранное'}</button></div></>:
      <><h3>{product.name}</h3><label>Купон<select value={coupon} onChange={e=>setCoupon(e.target.value)}><option value="">Без купона</option>{valid.map(c=><option value={c.id} key={c.id}>{c.name} · {c.percent}%</option>)}</select></label>
      <dl className="summary"><div><dt>Стоимость</dt><dd>{product.price} ЛК</dd></div><div><dt>Скидка</dt><dd>{chosen?.percent??0}%</dd></div><div><dt>Итого</dt><dd><Price value={total}/></dd></div><div><dt>Остаток баланса</dt><dd>{user.balance-total} ЛК</dd></div></dl>
      {user.balance<total && <p className="error">Недостаточно ЛавКоинов</p>}{error && <p className="error" role="alert">{error}</p>}
      <div className="modal-actions"><button className="primary" disabled={busy||user.balance<total} onClick={buy}>Подтвердить заказ</button><button className="secondary" onClick={()=>setConfirm(false)}>Назад</button></div></>}
  </Modal>
}
