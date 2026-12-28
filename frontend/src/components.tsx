import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Heart, X, Coins, Gift, ArrowUpRight } from 'lucide-react'
import type { Product } from './types'

export function Brand() {
  return <span className="brand"><svg viewBox="0 0 42 42" aria-hidden="true"><path d="M21 36C16 31 4 23 4 14c0-10 12-13 17-4 5-9 17-6 17 4 0 9-12 17-17 22Z" fill="currentColor"/><path d="M10 19c5-7 11 8 21-4M13 25c7-6 13 3 19-4" stroke="#fff4e9" strokeWidth="2.4" fill="none" strokeLinecap="round"/></svg><span>ЛавBerries</span></span>
}
export function Coin({size=20}:{size?:number}) {
  return <span className="coin" style={{width:size,height:size}} aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 17S5 13 5 9c0-4 5-5 7-1 2-4 7-3 7 1 0 4-7 8-7 8Z" fill="currentColor"/></svg></span>
}
export function Price({value}:{value:number}) { return <span className="price"><Coin size={19}/>{value.toLocaleString('ru-RU')} <small>ЛК</small></span> }
export function ProductCard({product,onOpen,onFavorite}:{product:Product;onOpen:()=>void;onFavorite:()=>void}) {
  return <article className="product-card">
    <div className="product-art"><button className="art-open" onClick={onOpen} aria-label={'Открыть '+product.name}><img src={product.image} alt="" decoding="async"/></button>
      <button className={'favorite '+(product.favorite?'selected':'')} onClick={onFavorite} aria-label={product.favorite?'Убрать из избранного':'В избранное'} aria-pressed={product.favorite}><Heart size={19} fill={product.favorite?'currentColor':'none'}/></button>
      {product.price===0 && <span className="art-badge">Бесплатно</span>}
      {product.old_price && <span className="art-badge">−{Math.round((1-product.price/product.old_price)*100)}%</span>}
    </div>
    <div className="product-info"><span className="category-label">{product.category}</span><button className="product-name" onClick={onOpen}>{product.name}</button><p>{product.description}</p><div className="card-bottom"><Price value={product.price}/>{product.old_price && <del>{product.old_price} ЛК</del>}<span className="available"><i/>{product.available?'В наличии':'Недоступен'}</span></div></div>
  </article>
}
export function Modal({title,children,onClose,className=''}:{title:string;children:ReactNode;onClose:()=>void;className?:string}) {
  const headingId=useId()
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{const d=ref.current; d?.showModal(); return ()=>d?.close()},[])
  return <dialog ref={ref} aria-labelledby={headingId} className={'modal '+className} onCancel={onClose} onClick={e=>{if(e.target===e.currentTarget) onClose()}}><div className="modal-inner"><div className="modal-heading"><h2 id={headingId}>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Закрыть"><X size={20}/></button></div>{children}</div></dialog>
}
export function Empty({children}:{children:ReactNode}) {return <div className="empty"><Gift size={26}/><p>{children}</p></div>}
export function SectionHead({title,action,onAction}:{title:string;action?:string;onAction?:()=>void}) {
  return <div className="section-head"><h2>{title}</h2>{action && <button className="text-link" onClick={onAction}>{action}<ArrowUpRight size={16}/></button>}</div>
}
