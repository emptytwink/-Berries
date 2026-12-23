import { useEffect, useState } from 'react'
import { Plus, Pencil, Upload } from 'lucide-react'
import { api, post, put, key, date } from './api'
import { Modal, Empty } from './components'
import { categories } from './market'
import { GameEditor } from './game-editor'
type Row = Record<string, string|number|boolean|null>
type Field = {name:string;label:string;type?:'number'|'check'|'select'|'password'|'image'|'text';options?:string[]}
const cats=categories.map(([n])=>n)
const optionNames:Record<string,string>={coins:'ЛавКоины',discount:'Скидка',gift:'Подарок из каталога',physical:'Физический подарок',surprise:'Персональный сюрприз'}
const fields:Record<string,Field[]> = {
  products:[{name:'name',label:'Название'},{name:'category',label:'Категория',type:'select',options:cats},{name:'description',label:'Описание',type:'text'},{name:'terms',label:'Условия получения',type:'text'},{name:'price',label:'Цена в ЛК',type:'number'},{name:'old_price',label:'Цена до скидки (необязательно)',type:'number'},{name:'image',label:'Изображение',type:'image'},{name:'active',label:'Показывать в каталоге',type:'check'},{name:'available',label:'В наличии',type:'check'},{name:'popular',label:'Популярный',type:'check'}],
  prizes:[{name:'name',label:'Название'},{name:'description',label:'Описание и условия выдачи',type:'text'},{name:'image',label:'Изображение',type:'image'},{name:'kind',label:'Тип',type:'select',options:['coins','discount','gift','physical','surprise']},{name:'value',label:'Количество ЛК или процент',type:'number'},{name:'product_id',label:'ID подарка (необязательно)',type:'number'},{name:'category',label:'Категория (необязательно)',type:'select',options:['',...cats]},{name:'days',label:'Срок купона в днях',type:'number'},{name:'position',label:'Порядок',type:'number'},{name:'active',label:'Включён',type:'check'}],
  users:[{name:'name',label:'Имя'},{name:'email',label:'Почта'},{name:'password',label:'Пароль',type:'password'}],
  assignments:[{name:'user_id',label:'ID пользователя',type:'number'},{name:'prize_id',label:'ID приза',type:'number'},{name:'sequence',label:'Номер вращения',type:'number'}],
  coupons:[{name:'user_id',label:'ID пользователя',type:'number'},{name:'name',label:'Название'},{name:'percent',label:'Скидка, %',type:'number'},{name:'product_id',label:'ID товара (необязательно)',type:'number'},{name:'category',label:'Категория',type:'select',options:['',...cats]},{name:'days',label:'Срок в днях',type:'number'},{name:'active',label:'Активен',type:'check'}]
}
const tabs:Record<string,string>={products:'Товары',users:'Пользователи',prizes:'Призы',assignments:'Очередь',orders:'Заказы',coupons:'Купоны',spins:'Вращения',ledger:'ЛавКоины',audit:'Аудит',stories:'Игровые истории'}
const statusOptions=['Создан','Ожидает подтверждения','Подтверждён','Готов к получению','Получен','Отменён']
export function Admin({go}:{go:(page:string)=>void}) {
  const [tab,setTab]=useState('products'),[rows,setRows]=useState<Row[]>([]),[err,setErr]=useState(''),[edit,setEdit]=useState<Row|null>(null),[form,setForm]=useState<Row>({}),[mode,setMode]=useState(''),[busy,setBusy]=useState(false)
  const reload=()=>api<Row[]>('/admin/'+tab).then(setRows).catch(e=>setErr(e.message))
  useEffect(()=>{setRows([]);setErr('');if(tab!=='stories')reload()},[tab])
  function start(row:Row|null) {
    setEdit(row??{});setMode('edit')
    const initial:Row={}
    for(const f of fields[tab]??[]) initial[f.name]=row?.[f.name]??(f.type==='check'?true:f.type==='number'?0:f.type==='image'?'/art/surprise.svg':f.options?.[0]??'')
    if(row && tab==='coupons') initial.days=Math.max(1,Math.ceil((new Date(String(row.expires)+'Z').getTime()-Date.now())/86400000))
    setForm(initial);setErr('')
  }
  function change(name:string,value:string|number|boolean|null){setForm(v=>({...v,[name]:value}))}
  async function save() {
    setBusy(true);setErr('')
    try {
      if(mode==='wallet') await post('/admin/users/'+edit?.id+'/wallet',{delta:Number(form.delta),reason:form.reason,key:key()})
      else if(mode==='status') await put('/admin/orders/'+edit?.id,{status:form.status})
      else {
        const body={...form}
        for(const n of ['product_id','category','old_price']) if(body[n]===0||body[n]==='') body[n]=null
        if(tab==='users' && edit?.id) {await put('/admin/users/'+edit.id,{name:body.name})}
        else if(edit?.id) await put('/admin/'+tab+'/'+edit.id,body)
        else await post('/admin/'+tab,body)
      }
      setEdit(null);await reload()
    } catch(e){setErr((e as Error).message)} finally{setBusy(false)}
  }
  async function upload(file?:File) {
    if(!file)return
    const body=new FormData();body.append('file',file)
    try {const r=await api<{image:string}>('/admin/images',{method:'POST',body});change('image',r.image)}catch(e){setErr((e as Error).message)}
  }
  return <><div className="page-title"><h1>Административная панель</h1><p>Управление подарками и выдачей</p></div>
    <div className="admin-tabs">{Object.entries(tabs).map(([id,label])=><button key={id} className={tab===id?'active':''} onClick={()=>setTab(id)}>{label}</button>)}</div>
    {tab==='stories'?<GameEditor onPreview={id=>{sessionStorage.setItem('game-preview-scene',id);go('game-test')}}/>:<>
    <div className="section-head"><h2>{tabs[tab]}</h2>{fields[tab] && <button className="primary" onClick={()=>start(null)}><Plus size={17}/>Добавить</button>}</div>
    {err&&!edit && <p role="alert" className="error">{err}</p>}
    {!rows.length?<Empty>Записей пока нет.</Empty>:<div className="admin-list">{rows.map(row=><div className="admin-row" key={String(row.id)}><div><b>{String(row.name??row.action??(tab==='assignments'?'Вращение '+row.sequence:'#'+row.id))}</b>
      <p>{tab==='products'?String(row.category)+' · '+row.price+' ЛК':tab==='users'?String(row.email)+' · '+row.balance+' ЛК':tab==='orders'?String(row.status)+' · '+row.total+' ЛК':row.created?date(String(row.created)):tab==='assignments'?'Пользователь '+row.user_id+' · Приз '+row.prize_id:String(row.kind??row.percent??row.detail??'')}</p></div>
      <div className="row-actions">{fields[tab] && tab!=='assignments' && <button className="icon-btn" aria-label="Редактировать" onClick={()=>start(row)}><Pencil size={17}/></button>}
      {tab==='users' && <button className="secondary" onClick={()=>{setEdit(row);setMode('wallet');setForm({delta:0,reason:''});setErr('')}}>Баланс</button>}
      {tab==='orders' && <button className="secondary" onClick={()=>{setEdit(row);setMode('status');setForm({status:row.status});setErr('')}}>Статус</button>}</div></div>)}</div>}
    {edit && <Modal title={mode==='wallet'?'Корректировка баланса':mode==='status'?'Статус заказа':edit.id?'Редактирование':'Новая запись'} onClose={()=>setEdit(null)}>
      {mode==='wallet'?<><label>Изменение ЛК<input type="number" value={String(form.delta)} onChange={e=>change('delta',Number(e.target.value))}/></label><label>Причина<input required value={String(form.reason??'')} onChange={e=>change('reason',e.target.value)}/></label></>:mode==='status'?<label>Статус<select value={String(form.status)} onChange={e=>change('status',e.target.value)}>{statusOptions.map(s=><option key={s}>{s}</option>)}</select></label>:
      (fields[tab]??[]).filter(f=>!(tab==='users'&&edit.id&&f.name!=='name')).map(f=><label key={f.name}>{f.label}
        {f.type==='check'?<input type="checkbox" checked={Boolean(form[f.name])} onChange={e=>change(f.name,e.target.checked)}/>:
        f.type==='select'?<select value={String(form[f.name]??'')} onChange={e=>change(f.name,e.target.value)}>{f.options?.map(o=><option key={o} value={o}>{optionNames[o]||o||'Все'}</option>)}</select>:
        f.type==='text'?<textarea value={String(form[f.name]??'')} onChange={e=>change(f.name,e.target.value)}/>:
        <input type={f.type==='number'?'number':f.type==='password'?'password':'text'} value={String(form[f.name]??'')} onChange={e=>change(f.name,f.type==='number'?Number(e.target.value):e.target.value)}/>}
        {f.type==='image' && <span className="upload"><Upload size={16}/> Загрузить файл<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>upload(e.target.files?.[0])}/></span>}
      </label>)}
      {err && <p className="error" role="alert">{err}</p>}<button className="primary" disabled={busy} onClick={save}>Сохранить</button>
    </Modal>}</>}
  </>
}
