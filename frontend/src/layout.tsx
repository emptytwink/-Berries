import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Search, UserRound, ShoppingBag, Shield, LogOut, BookOpen } from 'lucide-react'
import { Brand, Coin } from './components'
import type { User } from './types'
export function Layout({user,page,go,search,setSearch,children,logout}:{user:User;page:string;go:(p:string)=>void;search:string;setSearch:(s:string)=>void;children:ReactNode;logout:()=>void}) {
  const [menu,setMenu]=useState(false)
  const accountRef=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(!menu)return
    const pointer=(e:PointerEvent)=>{if(!accountRef.current?.contains(e.target as Node))setMenu(false)}
    const keyboard=(e:KeyboardEvent)=>{if(e.key==='Escape'){setMenu(false);accountRef.current?.querySelector('button')?.focus()}}
    document.addEventListener('pointerdown',pointer);document.addEventListener('keydown',keyboard)
    return()=>{document.removeEventListener('pointerdown',pointer);document.removeEventListener('keydown',keyboard)}
  },[menu])
  function select(p:string){setMenu(false);go(p)}
  return <>
    <header className="topbar"><div className="top-inner">
      <button className="brand-button" onClick={()=>select('home')} aria-label="ЛавBerries, главная"><Brand/></button>
      <form className="search" role="search" onSubmit={e=>{e.preventDefault();go('catalog')}}><button type="submit" className="search-icon" aria-label="Найти"><Search size={20}/></button><input aria-label="Поиск подарков" placeholder="Найти подарок" value={search} onChange={e=>setSearch(e.target.value)}/><button type="submit" className="search-submit">Найти</button></form>
      <button className="game-entry" onClick={()=>select('game')} aria-label="Тайны Белки"><BookOpen size={20}/><span>Тайны Белки</span></button>
      <div className="header-actions"><span className="balance" aria-label={'Баланс '+user.balance+' ЛК'}><Coin size={24}/><b>{user.balance} <small>ЛК</small></b></span>
      <div className="account-wrap" ref={accountRef}><button className="account" onClick={()=>setMenu(!menu)} aria-expanded={menu} aria-label="Меню пользователя"><UserRound size={20}/><span>{user.name}</span></button>
      {menu && <div className="account-menu"><button onClick={()=>select('profile')}><UserRound size={17}/> Профиль</button><button onClick={()=>select('orders')}><ShoppingBag size={17}/> Мои заказы</button>{user.admin && <button onClick={()=>select('admin')}><Shield size={17}/> Админка</button>}<button onClick={()=>{setMenu(false);logout()}}><LogOut size={17}/> Выйти</button></div>}</div></div>
    </div></header>
    <main className="main">{children}</main>
    {page==='admin' && <div className="admin-home"><button className="secondary" onClick={()=>select('home')}>На главную</button></div>}
  </>
}
