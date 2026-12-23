import { lazy, Suspense, useEffect, useCallback, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { api, post, setSession, date } from './api'
import { Layout } from './layout'
import { Brand, Empty, Price, SectionHead, Modal } from './components'
import { Home, ProductDetail } from './market'
import { Admin } from './admin'
import type { User, Product, Profile, Order } from './types'
import './styles.css'
const Game=lazy(()=>import('./game'))

function Login({onLogin}:{onLogin:()=>void}) {
  const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
  async function submit(e:React.FormEvent) {
    e.preventDefault();setBusy(true);setError('')
    try {await post('/auth/login',{email,password});onLogin()}catch(e){setError((e as Error).message)}finally{setBusy(false)}
  }
  return <div className="login-page"><div className="login-card"><Brand/><h1>Вход в ЛавBerries</h1><p>Войди, чтобы выбрать подарок.</p><form onSubmit={submit}>
    <label>Электронная почта<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
    <label>Пароль<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>
    {error && <p role="alert" className="error">{error}</p>}<button className="primary" disabled={busy}>Войти</button></form></div></div>
}
function ProfilePage({user,profile,go,logout}:{user:User;profile:Profile|null;go:(p:string)=>void;logout:()=>void}) {
  return <><div className="profile-heading"><div className="avatar" aria-label="Аватар">{user.name.slice(0,1).toUpperCase()}</div><div><b>{user.name}</b><p>{user.email}</p></div></div>
    <div className="panel"><h2>Баланс ЛавКоинов</h2><Price value={user.balance}/></div>
    <div className="panel"><SectionHead title="Купоны"/>{profile?.coupons.filter(c=>c.active&&!c.used&&new Date(c.expires+'Z').getTime()>Date.now()).length?profile.coupons.filter(c=>c.active&&!c.used&&new Date(c.expires+'Z').getTime()>Date.now()).map(c=><p key={c.id}>{c.name} · {c.percent}% до {date(c.expires)}</p>):<Empty>Активных купонов пока нет.</Empty>}</div>
    <div className="panel"><SectionHead title="История ЛавКоинов"/>{profile?.ledger.map(l=><div className="list-row" key={l.id}><span>{l.reason}<small>{date(l.created)}</small></span><b>{l.delta>0?'+':''}{l.delta} ЛК</b></div>)}</div>
    <div className="panel"><SectionHead title="Полученные сюрпризы"/>{profile?.spins.length?profile.spins.map(s=><div className="list-row" key={s.id}><span>{s.name}<small>{date(s.created)}</small></span></div>):<Empty>Пока нет вращений.</Empty>}</div>
    <div className="panel"><button className="secondary" onClick={()=>go('favorites')}>Избранные подарки</button> <button className="secondary" onClick={()=>go('orders')}>Мои заказы</button> {user.admin && <button className="secondary" onClick={()=>go('admin')}>Административная панель</button>} <button className="secondary" onClick={logout}>Выйти</button></div></>
}
function OrdersPage({refresh,go}:{refresh:()=>void;go:(p:string)=>void}) {
  const [orders,setOrders]=useState<Order[]>([]),[error,setError]=useState('')
  const load=()=>api<Order[]>('/orders').then(setOrders).catch(e=>setError(e.message))
  useEffect(()=>{load()},[])
  async function cancel(id:number){try{await post('/orders/'+id+'/cancel');await load();refresh()}catch(e){setError((e as Error).message)}}
  return <><p className="muted">История полученных и ожидающих подарков</p>
    {error && <p role="alert" className="error">{error}</p>}
    {!orders.length?<Empty>У тебя пока нет заказов. <button className="text-link" onClick={()=>go('catalog')}>Заглянуть в каталог</button></Empty>:orders.map(o=><div className="panel" key={o.id}><div className="list-row"><span><b>{o.name}</b><small>Заказ №{o.id} · {date(o.created)}</small></span><Price value={o.total}/></div><p>{o.status}</p>{!['Получен','Отменён'].includes(o.status) && <button className="secondary" onClick={()=>cancel(o.id)}>Отменить заказ</button>}</div>)}</>
}
function App() {
  const [user,setUser]=useState<User|null>(null),[loaded,setLoaded]=useState(false),[page,setPage]=useState(location.hash.slice(1)||'home')
  const [profile,setProfile]=useState<Profile|null>(null),[selected,setSelected]=useState<Product|null>(null)
  const [favorites,setFavorites]=useState<Product[]>([]),[panel,setPanel]=useState<'profile'|'orders'|null>(null)
  const [catalogLoaded,setCatalogLoaded]=useState(false)
  const [catalog,setCatalog]=useState<Product[]>([]),[index,setIndex]=useState(0),[hasMore,setHasMore]=useState(false)
  const [search,setSearch]=useState(''),[category,setCategory]=useState(''),[sort,setSort]=useState('default'),[available,setAvailable]=useState(false),[error,setError]=useState('')
  const refresh=useCallback(()=>{api<User|null>('/session').then(u=>{setSession(u);setUser(u)}).catch(()=>{setUser(null);setSession(null)});},[])
  useEffect(()=>{refresh();setLoaded(true);const fn=()=>{setPage(location.hash.slice(1)||'home');setSelected(null);setPanel(null);window.scrollTo(0,0)};window.addEventListener('hashchange',fn);return()=>window.removeEventListener('hashchange',fn)},[refresh])
  const load=useCallback(()=>{
    if(!user)return
    api<Profile>('/profile').then(setProfile).catch(e=>setError(e.message))
    async function loadFavorites(){
      const all:Product[]=[]
      for(let offset=0;;offset+=100){
        const rows=await api<Product[]>('/products?favorite_only=true&limit=100&offset='+offset)
        all.push(...rows);if(rows.length<100)break
      }
      setFavorites(all)
    }
    loadFavorites().catch(e=>setError(e.message))
  },[user?.id])
  useEffect(()=>{load()},[load])
  useEffect(()=>{
    if(!user||!['wheel','catalog','favorites','profile','orders'].includes(page))return
    history.replaceState(null,'','#home');setPage('home')
    if(page==='profile'||page==='orders')setPanel(page)
    else requestAnimationFrame(()=>document.getElementById(page==='catalog'?'products':page)?.scrollIntoView({block:'start'}))
  },[page,user?.id])
  useEffect(()=>{
    if(!user||page!=='home')return
    const controller=new AbortController()
    if(index===0)setCatalogLoaded(false)
    const timer=setTimeout(()=>{
      const params=new URLSearchParams({q:search,category,sort,available_only:String(available),limit:'24',offset:String(index*24)})
      api<Product[]>('/products?'+params,{signal:controller.signal}).then(rows=>{setCatalog(old=>index===0?rows:[...old.filter(p=>!rows.some(r=>r.id===p.id)),...rows]);setHasMore(rows.length===24);setCatalogLoaded(true)}).catch(e=>{if(e.name!=='AbortError'){setError(e.message);setCatalogLoaded(true)}})
    },200)
    return()=>{clearTimeout(timer);controller.abort()}
  },[user?.id,page,search,category,sort,available,index])
  useEffect(()=>{setIndex(0)},[search,category,sort,available])
  useEffect(()=>{setIndex(0);setCatalog([]);setHasMore(false)},[page])
  function go(p:string){
    setSelected(null)
    if(p==='profile'||p==='orders'){setPanel(p);return}
    setPanel(null)
    if(['catalog','favorites','wheel'].includes(p)){
      if(page!=='home'){history.pushState(null,'','#home');setPage('home')}
      requestAnimationFrame(()=>document.getElementById(p==='catalog'?'products':p)?.scrollIntoView({block:'start'}))
      return
    }
    if(p==='home'){setSearch('');setCategory('');setSort('default');setAvailable(false)}
    if(page!==p){history.pushState(null,'','#'+p);setPage(p)}
    window.scrollTo(0,0)
  }
  async function favorite(id:number){try{
    const r=await post<{favorite:boolean}>('/favorites/'+id)
    setCatalog(old=>old.map(p=>p.id===id?{...p,favorite:r.favorite}:p))
    setSelected(old=>old?.id===id?{...old,favorite:r.favorite}:old);load()
  }catch(e){setError((e as Error).message)}}
  async function logout(){try{await post('/auth/logout');setSession(null);setUser(null);setProfile(null);setFavorites([]);setPanel(null);go('home')}catch(e){setError((e as Error).message)}}
  if(!loaded)return <p>Загрузка…</p>
  if(!user)return <Login onLogin={refresh}/>
  function open(id:number){setSelected([...catalog,...favorites].find(p=>p.id===id)??null)}
  if(page==='game'||(page==='game-test'&&user.admin))return <Suspense fallback={<p>Открываем дело…</p>}>
    <Game key={page} sandbox={page==='game-test'} isAdmin={user.admin}
      onExit={()=>{go('home');refresh();load()}} onTest={()=>go('game-test')} onWallet={refresh}/>
  </Suspense>
  return <Layout user={user} page={page} go={go} search={search} setSearch={setSearch} logout={logout}>
    {error && <div role="alert" className="error">{error} <button onClick={()=>setError('')}>Закрыть</button></div>}
    {['home','wheel','catalog','favorites','profile','orders'].includes(page)?<Home products={catalog} favorites={favorites} loaded={catalogLoaded} open={open} favorite={favorite} go={go} user={user} category={category} setCategory={setCategory} sort={sort} setSort={setSort} available={available} setAvailable={setAvailable} hasMore={hasMore} more={()=>setIndex(v=>v+1)} onSpin={()=>{refresh();load()}}/>:
    page==='admin'&&user.admin?<Admin go={go}/>:<Empty>Раздел не найден. <button onClick={()=>go('home')}>На главную</button></Empty>}
    {panel==='profile' && <Modal title="Профиль" onClose={()=>setPanel(null)}><ProfilePage user={user} profile={profile} go={p=>{setPanel(null);go(p)}} logout={logout}/></Modal>}
    {panel==='orders' && <Modal title="Мои заказы" onClose={()=>setPanel(null)}><OrdersPage refresh={refresh} go={p=>{setPanel(null);go(p)}}/></Modal>}
    {selected && <ProductDetail key={selected.id} product={selected} user={user} coupons={profile?.coupons??[]} onClose={()=>setSelected(null)} onFavorite={()=>favorite(selected.id)} onDone={()=>{setSelected(null);refresh();load();go('orders')}}/>}
  </Layout>
}
createRoot(document.getElementById('root')!).render(<App/>)
