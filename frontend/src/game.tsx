import { useCallback, useEffect, useRef, useState } from 'react'
import { BookOpen, Backpack, Map, ArrowLeft, ChevronRight, Clock, NotebookPen, RotateCcw, Sparkles } from 'lucide-react'
import { api, post } from './api'
import { Modal } from './components'
import { SceneViewer } from './game-scene'
import { PuzzleForm } from './game-puzzles'
import type { GameAction, GameObject, GameResult, GameState } from './game-types'
import './game.css'

type Panel = 'inventory'|'notes'|'map'|'tasks'|'test'|null
const formatTime=(seconds:number)=>{
  const n=Math.max(0,Math.ceil(seconds))
  return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(v=>String(v).padStart(2,'0')).join(':')
}
export default function Game({sandbox,isAdmin,onExit,onTest,onWallet}:{sandbox:boolean;isAdmin:boolean;onExit:()=>void;onTest:()=>void;onWallet:()=>void}) {
  const [game,setGame]=useState<GameState|null>(null),[playing,setPlaying]=useState(false)
  const [panel,setPanel]=useState<Panel>(null),[selected,setSelected]=useState('')
  const [notice,setNotice]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
  const [hint,setHint]=useState(''),[answers,setAnswers]=useState<Record<string,string|string[]>|null>(null)
  const [finalNote,setFinalNote]=useState(''),[readNotes,setReadNotes]=useState(0)
  const [villaNote,setVillaNote]=useState(false)
  const [clock,setClock]=useState(Date.now()/1000)
  const busyRef=useRef(false),offset=useRef(0)
  const previewStarted=useRef(false)
  const suffix=sandbox?'?sandbox=true':''
  const accept=useCallback((g:GameState)=>{offset.current=g.server_now-Date.now()/1000;setClock(Date.now()/1000);setGame(g)},[])
  const reload=useCallback(()=>{
    api<GameState>('/game/belmor'+(sandbox?'?sandbox=true':'')).then(accept).catch(e=>setError(e.message))
  },[sandbox,accept])
  useEffect(()=>{reload();const fn=()=>{if(document.visibilityState==='visible')reload()}
    document.addEventListener('visibilitychange',fn);return()=>document.removeEventListener('visibilitychange',fn)},[reload])
  useEffect(()=>{
    if(!notice)return
    const timer=setTimeout(()=>setNotice(''),4500)
    return()=>clearTimeout(timer)
  },[notice])
  useEffect(()=>{
    if(!game?.ends_at||game.ready)return
    const timer=setInterval(()=>setClock(Date.now()/1000),1000)
    return()=>clearInterval(timer)
  },[game?.ends_at,game?.ready])
  const remaining=game?.ends_at?game.ends_at-(clock+offset.current):0
  const ready=!!game?.ready
  useEffect(()=>{
    if(game?.ends_at&&remaining<=0&&!game.ready)reload()
  },[game?.ends_at,game?.ready,remaining,reload])
  async function action(a:GameAction):Promise<GameResult|null> {
    if(!game||busyRef.current)return null
    busyRef.current=true;setBusy(true);setError('')
    try {
      const r=await post<GameResult>('/game/belmor/action'+suffix,{...a,version:game.version})
      accept(r.game);if(r.game.stars.length!==game.stars.length&&!sandbox)onWallet()
      return r
    }catch(e){const msg=(e as Error).message;setError(msg);if(msg.includes('другом устройстве'))reload();return null}
    finally{busyRef.current=false;setBusy(false)}
  }
  async function interact(o:GameObject) {
    setHint('');setError('')
    const r=await action({kind:'interact',target:o.id,item:selected})
    if(r?.message){if(o.kind==='inspect')setNotice(r.message);else setNotice(r.message)}
    if(r&&o.kind!=='talk'&&o.kind!=='puzzle'&&o.kind!=='pick')setSelected('')
  }
  async function enter(id:string){
    const r=await action({kind:'scene',target:id})
    if(r){setPlaying(true);setPanel(null);setHint('');setSelected('');setNotice('')}
  }
  async function closeActive(){setHint('');await action({kind:'close'})}
  async function debug(kind:'reset'|'jump'|'solve'|'advance_time'|'answers',target='') {
    if(!game||!sandbox||busyRef.current)return
    busyRef.current=true;setBusy(true);setError('')
    try{
      const r=await post<GameResult & {answers?:Record<string,string|string[]>}>('/admin/game/belmor/test',{kind,target,version:game.version})
      if(r.answers){setAnswers(r.answers);return}
      accept(r.game);setHint('');setSelected('');setPanel(null)
      if(kind==='reset'){setPlaying(false);setAnswers(null)}
      if(kind==='jump')setPlaying(true)
    }catch(e){setError((e as Error).message);reload()}
    finally{busyRef.current=false;setBusy(false)}
  }
  useEffect(()=>{
    if(!game||!sandbox||previewStarted.current)return
    previewStarted.current=true
    const scene=sessionStorage.getItem('game-preview-scene')
    if(scene){sessionStorage.removeItem('game-preview-scene');void debug('jump',scene)}
  },[game,sandbox])
  if(!game)return <div className="game-shell"><button className="game-plain" onClick={onExit}><ArrowLeft size={18}/> В ЛавBerries</button>
    <p role={error?'alert':'status'}>{error||'Открываем дело…'}</p>{error&&<button onClick={reload}>Повторить</button>}</div>
  const active=playing?game.active:null
  const item=game.items.find(i=>i.id===selected)
  const goal=game.tasks.find(t=>!t.optional&&['доступно','в процессе'].includes(t.status))?.title||'Исследуй доступные сцены'
  return <div className="game-shell">
    <header className="game-header">
      <button className="game-back" onClick={()=>playing?setPlaying(false):onExit()}><ArrowLeft size={20}/><span>{playing?'Главы':'ЛавBerries'}</span></button>
      <div className="game-header-title"><b>Тайны Белки</b><span>{playing?game.scene.title:'Убийство на Ривьере'}</span></div>
      {playing&&<div className="game-header-actions">
        <button aria-label="Блокнот" className={game.notes.length>readNotes?'has-notes':''} onClick={()=>{setReadNotes(game.notes.length);setPanel('notes')}}><NotebookPen size={21}/></button>
        <button aria-label="Инвентарь" onClick={()=>setPanel('inventory')}><Backpack size={21}/></button>
        <button aria-label="Карта сцен" onClick={()=>setPanel('map')}><Map size={21}/></button>
      </div>}
    </header>
    {sandbox&&<div className="sandbox-bar"><span>Тестовое прохождение</span><button onClick={()=>setPanel('test')}>Управление тестом</button></div>}
    {error&&<div className="game-error" role="alert">{error} <button onClick={()=>{setError('');reload()}}>Обновить</button></div>}
    {!playing ? <main className="game-menu">
      <div className="game-cover"><img src="/game-train.webp" alt="Купе поезда на Французской Ривьере"/><div><span>Французская Ривьера · 1932</span><h1>{game.chapter.story}</h1></div></div>
      <section className="game-chapter"><div className="chapter-number">Глава I</div><h2>{game.chapter.title}</h2><p>{game.chapter.description}</p>
        <div className="game-stars" aria-label={'Звёзд '+game.stars.length+' из 3'}>{[0,1,2].map(i=><span key={i} className={game.stars.includes(i)?'earned':''}>★</span>)}</div>
        <p>Заработано {game.earned} ЛК{sandbox?' в тесте':''}</p>
        <button className="game-action" disabled={busy} onClick={()=>enter(game.scene.id)}>{game.started?'Продолжить':'Начать главу'} <ChevronRight size={19}/></button>
        {game.ends_at&&<p className="game-muted">{ready?'Глава завершена':'До ужина '+formatTime(remaining)}</p>}
        {isAdmin&&!sandbox&&<button className="game-plain" onClick={onTest}>Открыть тестовое прохождение</button>}
      </section>
    </main> : <main className="game-play">
      <div className="game-scene-heading"><div><span>Глава I</span><h1>{game.scene.title}</h1>
        <p className="game-current-goal">{goal}</p></div>
        <button className="game-plain" onClick={()=>setPanel('tasks')}>Задания</button></div>
      {game.ends_at&&<section className="dinner-note" role={ready?'status':undefined}><Clock size={23}/><div>
        <h2>{ready?'Глава завершена':'До начала ужина'}</h2>
        <p>{ready?'Лоран передал весть от Верне. Можно отправляться на виллу.':formatTime(remaining)+' · Лоран сообщит, когда можно отправиться на виллу.'}</p>
        {ready&&<button className="game-action" disabled={busy} onClick={async()=>{
          const r=await action({kind:'depart'});if(r)setVillaNote(true)
        }}>{game.departed?'Перечитать записку':'Отправиться на виллу'}</button>}
        {remaining<=0&&!game.ready&&<button onClick={reload}>Обновить состояние</button>}
      </div></section>}
      <div className="game-play-grid"><div className="game-stage-column">
        <SceneViewer key={game.scene.id} scene={game.scene} onObject={interact} busy={busy}/>
        {item&&<div className="selected-item"><Backpack size={17}/> Выбрано · {item.name}
          <button onClick={()=>setSelected('')}>Убрать</button></div>}
      </div><aside className="game-side">
        {game.scene.search.length>0&&<section><h2>Поиск предметов</h2><ul className="search-list">
          {game.scene.search.map(s=><li key={s.id} className={s.found?'found':''}><span>{s.found?'✓':'○'}</span>{s.text}</li>)}</ul>
          {game.scene.search.some(s=>!s.found)&&<button className="game-plain" disabled={busy} onClick={async()=>{
            const next=game.scene.search.find(s=>!s.found)
            if(next){const r=await action({kind:'hint',target:next.id});if(r)setNotice(next.text+' · '+r.message)}
          }}>Подсказка к поиску</button>}</section>}
        <section><h2>Текущая цель</h2><p>{goal}</p>
          <button className="game-plain" onClick={()=>setPanel('map')}>Карта сцен <ChevronRight size={17}/></button></section>
        <section><h2>Блокнот</h2><p>{game.notes.length?'Записей · '+game.notes.length:'Пока нет улик'}</p>
          <button className="game-plain" onClick={()=>{setReadNotes(game.notes.length);setPanel('notes')}}>Открыть блокнот</button></section>
      </aside></div>
    </main>}
    {playing&&!active&&!panel&&notice&&<div className="game-toast" role="status">{notice}<button onClick={()=>setNotice('')} aria-label="Закрыть сообщение">×</button></div>}
    {active?.type==='puzzle'&&<Modal title={active.puzzle.title} onClose={closeActive}>
      <PuzzleForm key={active.id} puzzle={active.puzzle} busy={busy} onSolve={async answer=>{
        const r=await action({kind:'solve',target:active.id,answer});if(r){setHint('')
          if(active.puzzle.id==='cipher')setFinalNote(r.game.notes.find(n=>n.id==='final')?.text||'')
          else setNotice(r.message)}
      }}/>
      <button className="game-plain" disabled={busy} onClick={async()=>{const r=await action({kind:'hint',target:active.id});if(r)setHint(r.message)}}>Получить подсказку</button>
      {hint&&<p className="hint-note" role="status">{hint}</p>}{error&&<p className="game-error" role="alert">{error}</p>}
      {sandbox&&<button className="game-plain" onClick={()=>debug('solve')}>Решить в тесте</button>}
    </Modal>}
    {active?.type==='talk'&&<Modal title={active.title} onClose={closeActive}>
      <p>О чём спросишь?</p>{active.choices.map(c=><button className="game-option" key={c.id} onClick={async()=>{
        const r=await action({kind:'talk',target:active.id,choice:c.id});if(r)setNotice(r.message)
      }}>{c.text}</button>)}
      {error&&<p role="alert" className="game-error">{error}</p>}
    </Modal>}
    {finalNote&&<Modal title="Записка Верне" onClose={()=>setFinalNote('')}>
      <p className="notebook-entry">{finalNote}</p><button className="game-action" onClick={()=>setFinalNote('')}>Убрать в блокнот</button>
    </Modal>}
    {villaNote&&<Modal title="Путь на виллу" onClose={()=>setVillaNote(false)}>
      <div className="villa-completion"><span>Глава I завершена</span>
        <p>Лоран передаёт последнюю записку. За окнами темнеет море, и на набережной зажигаются огни. На вилле Верне ждёт тебя для разговора.</p>
        <p>Продолжение расследования готовится.</p>
      </div>
      <button className="game-action" onClick={()=>setVillaNote(false)}>Вернуться к расследованию</button>
    </Modal>}
    {panel==='inventory'&&<Modal title="Инвентарь" onClose={()=>setPanel(null)}>
      {game.items.length?game.items.map(i=><div className="inventory-item" key={i.id}><b>{i.name}</b><p>{i.description}</p>
        <button className="game-plain" onClick={()=>{setSelected(i.id);setPanel(null)}}>{selected===i.id?'Выбрано':'Выбрать предмет'}</button></div>):<p>Пока ничего не найдено.</p>}
    </Modal>}
    {panel==='notes'&&<Modal title="Блокнот расследования" onClose={()=>setPanel(null)}>
      {game.notes.length?game.notes.map(n=><p className="notebook-entry" key={n.id}>{n.text}</p>):<p>Новые улики появятся здесь.</p>}
    </Modal>}
    {panel==='map'&&<Modal title="Карта сцен" onClose={()=>setPanel(null)}>
      {game.map.map((s,i)=><button className="map-stop" key={s.id} disabled={!s.available||busy} onClick={()=>enter(s.id)}>
        <span>{i+1}</span><b>{s.title}</b><small>{s.id===game.scene.id?'Сейчас':s.available?(s.visited?'Посещено':'Доступно'):'Закрыто'}</small></button>)}
    </Modal>}
    {panel==='tasks'&&<Modal title="Задания" onClose={()=>setPanel(null)}>
      {game.tasks.map(t=><div className="inventory-item" key={t.id}><b>{t.title}</b>
        {t.description&&<p>{t.description}</p>}<p>{t.optional?'Дополнительное · ':''}{t.status}</p>
        {t.reward!==null&&<small>Награда за звезду · {t.reward} ЛК</small>}</div>)}
    </Modal>}
    {panel==='test'&&sandbox&&<Modal title="Управление тестом" onClose={()=>setPanel(null)}>
      <p>Изменения затрагивают только тестовое прохождение.</p>
      {game.map.map(s=><button className="game-plain" key={s.id} onClick={()=>debug('jump',s.id)}>Открыть · {s.title}</button>)}
      <button className="game-plain" onClick={()=>debug('advance_time')}><Clock size={18}/> Ускорить ожидание</button>
      <button className="game-plain" onClick={()=>debug('answers')}><BookOpen size={18}/> Показать ответы</button>
      {answers&&Object.entries(answers).map(([id,a])=><p className="notebook-entry" key={id}>{id}: {Array.isArray(a)?a.join(' · '):a}</p>)}
      <button className="game-plain" onClick={()=>debug('reset')}><RotateCcw size={18}/> Сбросить тест</button>
    </Modal>}
  </div>
}
