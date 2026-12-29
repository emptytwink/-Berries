import { useEffect, useState } from 'react'
import { api } from './api'
import type { GameObject } from './game-types'

type EditorObject = Omit<GameObject,'done'|'available'|'locked_hint'> & {locked_hint?:string;requires:string[];grants:string[];uses:string;puzzle:string;message:string;choices:unknown[]}
type EditorScene = {id:string;title:string;image:string;requires:string[];objects:EditorObject[];search:Record<string,string>}
type Draft = {id:string;story:string;title:string;description:string;published:boolean;wait_seconds:number;rewards:number[];scenes:EditorScene[];puzzles:unknown[];tasks:unknown[];items:unknown;notes:unknown;star_requirements:string[][];finish:string[]}
type CatalogEntry = {slug:string;number:number;title:string;published:boolean;can_publish:boolean;valid:boolean;previous_ready:boolean;needs_review:boolean}

export function GameEditor({onPreview}:{onPreview:(scene:string)=>void}) {
  const [catalog,setCatalog]=useState<CatalogEntry[]>([]),[slug,setSlug]=useState('belmor'),[error,setError]=useState('')
  const [dirty,setDirty]=useState(false)
  const refresh=()=>api<CatalogEntry[]>('/admin/game/catalog').then(setCatalog).catch(e=>setError(e.message))
  useEffect(()=>{void refresh()},[])
  return <section className="game-editor">
    <label>Глава<select value={slug} onChange={e=>{
      if(dirty&&!window.confirm('Перейти к другой главе без сохранения изменений?'))return
      setDirty(false);setSlug(e.target.value)
    }}>
      {catalog.map(c=><option key={c.slug} value={c.slug}>{c.number}. {c.title} · {c.published?'опубликована':'черновик'}</option>)}
    </select></label>
    {catalog.find(c=>c.slug===slug)&&<p role="status">{catalog.find(c=>c.slug===slug)!.needs_review?'Сверь сохранённый текст с новой версией главы перед публикацией.':
      !catalog.find(c=>c.slug===slug)!.valid?'Нужна проверка структуры.':
      !catalog.find(c=>c.slug===slug)!.previous_ready?'Для публикации сначала открой предыдущую главу.':'Структура проверена.'}</p>}
    {error&&<p role="alert">{error}</p>}
    <ChapterEditor key={slug} slug={slug} onDirty={setDirty} onSaved={()=>{setDirty(false);void refresh()}} onPreview={onPreview}/>
  </section>
}

function ChapterEditor({slug,onDirty,onSaved,onPreview}:{slug:string;onDirty:(dirty:boolean)=>void;onSaved:()=>void;onPreview:(scene:string)=>void}) {
  const [draft,setDraft]=useState<Draft|null>(null),[sceneIndex,setSceneIndex]=useState(0),[objectIndex,setObjectIndex]=useState(0)
  const [error,setError]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false)
  const [json,setJson]=useState(''),[advanced,setAdvanced]=useState(false)
  const [etag,setEtag]=useState('')
  useEffect(()=>{
    let active=true
    fetch('/api/v1/admin/game/'+slug,{credentials:'same-origin'}).then(async response=>{
      if(!response.ok)throw new Error('Не удалось загрузить историю')
      const d=await response.json() as Draft
      if(active){setEtag(response.headers.get('ETag')||'');setDraft(d);setJson(JSON.stringify(d,null,2))}
    }).catch(e=>{if(active)setError(e.message)})
    return()=>{active=false}
  },[slug])
  if(!draft)return <p role={error?'alert':'status'}>{error||'Загружаем историю…'}</p>
  const scene=draft.scenes[sceneIndex],obj=scene?.objects[objectIndex]
  function change(p:Partial<Draft>) {setDraft(d=>d?{...d,...p}:d);setStatus('');onDirty(true)}
  function changeScene(p:Partial<EditorScene>) {
    change({scenes:draft!.scenes.map((s,i)=>i===sceneIndex?{...s,...p}:s)})
  }
  function changeObject(p:Partial<EditorObject>) {
    changeScene({objects:scene.objects.map((o,i)=>i===objectIndex?{...o,...p}:o)})
  }
  function addScene() {
    const id='scene-'+Date.now()
    change({scenes:[...draft!.scenes,{id,title:'Новая сцена',image:scene.image,requires:[],objects:[],search:{}}]})
    setSceneIndex(draft!.scenes.length);setObjectIndex(0)
  }
  function addObject() {
    const o:EditorObject={id:'object-'+Date.now(),label:'Новый объект',rect:[.4,.4,.12,.12],kind:'inspect',
      requires:[],grants:[],uses:'',puzzle:'',message:'',choices:[],parent:'',focus_rect:null,detail:false,destination:''}
    changeScene({objects:[...scene.objects,o]});setObjectIndex(scene.objects.length)
  }
  async function upload(file?:File) {
    if(!file)return
    const body=new FormData();body.append('file',file)
    try {const r=await api<{image:string}>('/admin/images',{method:'POST',body});changeScene({image:r.image})}
    catch(e){setError((e as Error).message)}
  }
  async function save(preview=false) {
    setBusy(true);setError('');setStatus('')
    try {
      const value=advanced?JSON.parse(json) as Draft:draft!
      const result=await api<{etag:string}>('/admin/game/'+slug,{method:'PUT',
        headers:etag?{'If-Match':etag}:{},body:JSON.stringify(value)})
      setEtag(result.etag)
      setDraft(value);setJson(JSON.stringify(value,null,2));setStatus('История сохранена')
      onSaved()
      if(preview){sessionStorage.setItem('game-chapter-test',slug);onPreview(value.scenes[sceneIndex].id)}
    }catch(e){setError((e as Error).message)}finally{setBusy(false)}
  }
  return <section className="game-editor">
    <h2>Игровые истории</h2>
    <div className="filters">
      <label>Название главы<input value={draft.title} onChange={e=>change({title:e.target.value})}/></label>
      <label>Описание<textarea value={draft.description} onChange={e=>change({description:e.target.value})}/></label>
      <label>Ожидание, часов<input type="number" min="0" max="168" step=".25" value={draft.wait_seconds/3600} onChange={e=>change({wait_seconds:Math.round(Number(e.target.value)*3600)})}/></label>
      {draft.rewards.map((v,i)=><label key={i}>Награда за звезду {i+1}, ЛК<input type="number" min="0" value={v} onChange={e=>change({rewards:draft.rewards.map((n,j)=>j===i?Number(e.target.value):n)})}/></label>)}
      <label className="check"><input type="checkbox" checked={draft.published} onChange={e=>change({published:e.target.checked})}/>Опубликовано</label>
    </div>
    <div className="filters"><label>Сцена<select value={sceneIndex} onChange={e=>{setSceneIndex(Number(e.target.value));setObjectIndex(0)}}>
      {draft.scenes.map((s,i)=><option key={s.id} value={i}>{s.title}</option>)}</select></label>
      <button className="secondary" onClick={addScene}>Добавить сцену</button>
      <button className="secondary" disabled={busy} onClick={()=>save(true)}>Сохранить и открыть в тесте</button></div>
    <div className="filters"><label>Название сцены<input value={scene.title} onChange={e=>changeScene({title:e.target.value})}/></label>
      <label>Изображение<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>upload(e.target.files?.[0])}/></label>
      <label>Объект<select value={objectIndex} onChange={e=>setObjectIndex(Number(e.target.value))}>
        {scene.objects.map((o,i)=><option key={o.id} value={i}>{o.label}</option>)}</select></label>
      <button className="secondary" onClick={addObject}>Добавить объект</button></div>
    <p>Выбери объект и нажми на изображение, чтобы переместить его область.</p>
    <div className="editor-picture" onClick={e=>{
      if(!obj)return
      const r=e.currentTarget.getBoundingClientRect(),w=obj.rect[2],h=obj.rect[3]
      changeObject({rect:[Math.max(0,Math.min(1-w,(e.clientX-r.left)/r.width-w/2)),
        Math.max(0,Math.min(1-h,(e.clientY-r.top)/r.height-h/2)),w,h]})
    }}><img src={scene.image} alt={scene.title}/>
      {scene.objects.map((o,i)=><span key={o.id} className={i===objectIndex?'active':''} style={{
        left:o.rect[0]*100+'%',top:o.rect[1]*100+'%',width:o.rect[2]*100+'%',height:o.rect[3]*100+'%'}}>{o.label}</span>)}
    </div>
    {obj&&<div className="filters">
      <label>Подпись<input value={obj.label} onChange={e=>changeObject({label:e.target.value})}/></label>
      <label>Действие<select value={obj.kind} onChange={e=>changeObject({kind:e.target.value as EditorObject['kind'],focus_rect:e.target.value==='focus'?(obj.focus_rect||obj.rect):obj.focus_rect})}>
        {Object.entries({inspect:'Осмотреть',pick:'Подобрать',puzzle:'Головоломка',talk:'Разговор',use:'Использовать предмет',focus:'Крупный план',travel:'Переход'}).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
      <label>Родительский крупный план<select value={obj.parent||''} onChange={e=>changeObject({parent:e.target.value})}><option value="">Основная сцена</option>
        {scene.objects.filter(o=>o.kind==='focus'&&o.id!==obj.id).map(o=><option key={o.id} value={o.id}>{o.label}</option>)}</select></label>
      {obj.kind==='travel'&&<label>Сцена назначения<select value={obj.destination||''} onChange={e=>changeObject({destination:e.target.value})}>
        <option value="">Выбери сцену</option>{draft.scenes.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select></label>}
      {obj.kind==='focus'&&(['X','Y','Ширина','Высота'] as const).map((label,i)=><label key={label}>Крупный план · {label}
        <input type="number" min="0" max="1" step=".01" value={(obj.focus_rect||obj.rect)[i]} onChange={e=>{
          const focus_rect=[...(obj.focus_rect||obj.rect)] as EditorObject['rect'];focus_rect[i]=Number(e.target.value);changeObject({focus_rect})
        }}/></label>)}
      <label className="check"><input type="checkbox" checked={!!obj.detail} onChange={e=>changeObject({detail:e.target.checked})}/>Показывать крупный план перед действием</label>
      {(['X','Y','Ширина','Высота'] as const).map((label,i)=><label key={label}>{label}<input type="number" min="0" max="1" step=".01" value={obj.rect[i]}
        onChange={e=>{const rect=[...obj.rect] as EditorObject['rect'];rect[i]=Number(e.target.value);changeObject({rect})}}/></label>)}
      <label>Сообщение<textarea value={obj.message} onChange={e=>changeObject({message:e.target.value})}/></label>
      <label>Предмет для применения<input value={obj.uses} onChange={e=>changeObject({uses:e.target.value})}/></label>
      <label>Головоломка<select value={obj.puzzle} onChange={e=>changeObject({puzzle:e.target.value})}><option value="">Нет</option>
        {(draft.puzzles as {id:string;title:string}[]).map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
      <button className="secondary" onClick={()=>{changeScene({objects:scene.objects.filter((_,i)=>i!==objectIndex)});setObjectIndex(0)}}>Удалить объект</button>
    </div>}
    <button className="secondary" onClick={()=>{
      if(!advanced)setJson(JSON.stringify(draft,null,2))
      else {try {setDraft(JSON.parse(json));setSceneIndex(0);setObjectIndex(0)}catch(e){setError((e as Error).message);return}}
      setAdvanced(!advanced)
    }}>{advanced?'Вернуться к визуальному редактору':'Редактировать диалоги, задания и головоломки в JSON'}</button>
    {advanced&&<textarea className="editor-json" value={json} onChange={e=>{setJson(e.target.value);onDirty(true);setStatus('')}} spellCheck={false}/>}
    {error&&<p role="alert" className="error">{error}</p>}{status&&<p role="status">{status}</p>}
    <button className="primary" disabled={busy} onClick={()=>save()}>Сохранить историю</button>
  </section>
}
