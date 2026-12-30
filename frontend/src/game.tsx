import { useCallback, useEffect, useRef, useState } from 'react'
import { BookOpen, Backpack, Map as MapIcon, ArrowLeft, Clock, NotebookPen, RotateCcw, Search, ListChecks, Menu, CircleHelp, Settings, LogOut, Star,
  Ticket, KeyRound, Newspaper, BriefcaseBusiness, Mail, Tag, ScrollText } from 'lucide-react'
import { api, post } from './api'
import { Modal } from './components'
import { SceneViewer, SceneCrop, detailRect, portraitRect } from './game-scene'
import { GameAtlas } from './game-atlas'
import { PuzzleForm } from './game-puzzles'
import { ClassicGames, LockOpened } from './minigames/ClassicGames'
import { BrushReveal } from './minigames/BrushReveal'
import { RouteMap } from './minigames/RouteMap'
import { ArchiveDrawers, EvidenceDomino } from './minigames/InvestigationGames'
import { chapterUI, chapterPuzzle, firstChapterSlug } from './chapter-ui'
import type { GameAction, GameObject, GameResult, GameState } from './game-types'
import './game.css'

type Panel = 'inventory'|'notes'|'map'|'tasks'|'waits'|'test'|'menu'|'help'|'objects'|'settings'|'exit'|'item'|null
const formatTime=(seconds:number)=>{
  const n=Math.max(0,Math.ceil(seconds))
  return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(v=>String(v).padStart(2,'0')).join(':')
}
const itemIcons={ticket:Ticket,key:KeyRound,paper:Newspaper,case:BriefcaseBusiness,envelope:Mail,glass:Search,tag:Tag,invitation:ScrollText}
const portraitMedia='(max-width: 1000px) and (orientation: portrait)'
export default function Game({sandbox,onExit,onWallet}:{sandbox:boolean;onExit:()=>void;onWallet:()=>void}) {
  const slugKey='game-chapter-'+(sandbox?'test':'player')
  const [slug,setSlug]=useState(()=>{const saved=sessionStorage.getItem(slugKey);return saved&&chapterUI(saved)?saved:firstChapterSlug()})
  const [portrait,setPortrait]=useState(()=>window.matchMedia(portraitMedia).matches)
  useEffect(()=>{
    const media=window.matchMedia(portraitMedia),change=()=>setPortrait(media.matches)
    media.addEventListener('change',change);return()=>media.removeEventListener('change',change)
  },[])
  const [game,setGame]=useState<GameState|null>(null),[playing,setPlaying]=useState(false)
  const [panel,setPanel]=useState<Panel>(null),[selected,setSelected]=useState('')
  const [notice,setNotice]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
  const [lockOpened,setLockOpened]=useState(false)
  useEffect(()=>{
    if(!lockOpened)return
    const timer=setTimeout(()=>setLockOpened(false),650)
    return()=>clearTimeout(timer)
  },[lockOpened])
  const [hint,setHint]=useState(''),[answers,setAnswers]=useState<Record<string,string|string[]>|null>(null)
  const [finalNote,setFinalNote]=useState(''),[readNotes,setReadNotes]=useState(0)
  const [chapterComplete,setChapterComplete]=useState(false)
  const [detail,setDetail]=useState<GameObject|null>(null)
  const [useObject,setUseObject]=useState<GameObject|null>(null),[inspected,setInspected]=useState('')
  const [reply,setReply]=useState<{name:string;text:string}|null>(null)
  const [reading,setReading]=useState<{name:string;text:string}|null>(null)
  const [readingFromNotes,setReadingFromNotes]=useState(false)
  const [guideHint,setGuideHint]=useState(''),[idle,setIdle]=useState(false)
  const [reduced,setReduced]=useState(()=>localStorage.getItem('game-reduced-motion')==='true')
  const lastWaits=useRef<string[]|null>(null)
  const [clock,setClock]=useState(Date.now()/1000)
  const busyRef=useRef(false),offset=useRef(0),waitRefresh=useRef(0)
  const previewStarted=useRef(false)
  const opened=useRef(false)
  const returnFocus=useRef<string|null>(null)
  const suffix=sandbox?'?sandbox=true':''
  const accept=useCallback((g:GameState)=>{
    const receipt=chapterUI(g.chapter.slug)?.receipt
    if(receipt&&lastWaits.current?.includes(receipt.wait)&&!g.waits.some(w=>w.id===receipt.wait)&&g.notes.some(n=>n.id===receipt.readyNote))
      setNotice(receipt.notice)
    lastWaits.current=g.waits.map(w=>w.id)
    offset.current=g.server_now-Date.now()/1000;setClock(Date.now()/1000);setGame(g)
  },[])
  const reload=useCallback(()=>{
    api<GameState>('/game/'+slug+suffix).then(async g=>{
      if(!Array.isArray(g.tips)||!Array.isArray(g.learned)||!Array.isArray(g.waits))
        throw new Error('Сервер игры устарел. Перезапусти FastAPI и нажми «Повторить».')
      setError('')
      accept(g)
      if(!opened.current){opened.current=true;setPlaying(g.started)}
    }).catch(e=>{
      if(slug!==firstChapterSlug()&&e.message?.includes('недоступна')){sessionStorage.removeItem(slugKey);setSlug(firstChapterSlug());return}
      setError(e instanceof TypeError?'Нет связи с сервером. Проверь соединение и повтори попытку.':e.message)
    })
  },[sandbox,accept,suffix,slug,slugKey])
  useEffect(()=>{reload();const fn=()=>{if(document.visibilityState==='visible')reload()}
    document.addEventListener('visibilitychange',fn);return()=>document.removeEventListener('visibilitychange',fn)},[reload])
  useEffect(()=>{
    if(!notice)return
    const timer=setTimeout(()=>setNotice(''),4500)
    return()=>clearTimeout(timer)
  },[notice])
  useEffect(()=>{
    if((!game?.ends_at||game.ready)&&!game?.waits.length)return
    const timer=setInterval(()=>setClock(Date.now()/1000),1000)
    return()=>clearInterval(timer)
  },[game?.ends_at,game?.ready,game?.waits.length])
  const remaining=game?.ends_at?game.ends_at-(clock+offset.current):0
  const ready=!!game?.ready
  useEffect(()=>{
    if(game?.ends_at&&remaining<=0&&!game.ready)reload()
    if(game?.waits.some(w=>w.ends_at<=clock+offset.current)&&Date.now()-waitRefresh.current>10000){
      waitRefresh.current=Date.now();reload()
    }
  },[game?.ends_at,game?.ready,game?.waits,clock,remaining,reload])
  useEffect(()=>{
    setGuideHint('')
  },[game?.guide?.id,game?.scene.id,game?.focus])
  useEffect(()=>{
    setIdle(false)
    if(!playing||!game?.guide||panel||detail||useObject||game.active||finalNote)return
    const timer=setTimeout(()=>setIdle(true),75000)
    return()=>clearTimeout(timer)
  },[playing,game?.guide?.id,game?.version,panel,detail,useObject,game?.active,finalNote])
  useEffect(()=>{
    if(!returnFocus.current||busy||detail||useObject||reading||panel||reply||finalNote||chapterComplete||game?.active)return
    const source=document.querySelector<HTMLButtonElement>('[data-scene-object="'+CSS.escape(returnFocus.current)+'"]')
    returnFocus.current=null
    source?.focus({preventScroll:true})
  },[busy,detail,useObject,reading,panel,reply,finalNote,chapterComplete,game,playing])
  async function action(a:GameAction):Promise<GameResult|null> {
    if(!game||busyRef.current)return null
    busyRef.current=true;setBusy(true);setError('')
    try {
      const r=await post<GameResult>('/game/'+game.chapter.slug+'/action'+suffix,{...a,version:game.version})
      accept(r.game);if(r.game.stars.length!==game.stars.length&&!sandbox)onWallet()
      return r
    }catch(e){const msg=e instanceof TypeError?'Нет связи с сервером. Проверь соединение и повтори попытку.':(e as Error).message;setError(msg);if(msg.includes('другом устройстве'))reload();return null}
    finally{busyRef.current=false;setBusy(false)}
  }
  async function switchChapter(next:string) {
    if(busyRef.current)return
    busyRef.current=true;setBusy(true);setError('')
    try {
      const g=await api<GameState>('/game/'+next+suffix)
      sessionStorage.setItem(slugKey,next);setSlug(next);accept(g)
      opened.current=true;setPlaying(true);setPanel(null);setChapterComplete(false)
      setSelected('');setDetail(null);setNotice('');setHint('');setGuideHint('')
    }catch(e){setError((e as Error).message)}
    finally{busyRef.current=false;setBusy(false)}
  }
  async function interact(o:GameObject) {
    returnFocus.current=o.id
    setIdle(false);setError('');setGuideHint('')
    if(!o.available){setNotice(o.locked_hint||'Сначала осмотри связанные улики.');return}
    if(o.uses){
      if(!game?.items.some(i=>i.id===o.uses)){
        setNotice(o.id==='assemble'?'Шкатулка заперта. Ключ остался среди дорожных вещей.':'Для мелких записей понадобится лупа на вокзале.')
        return
      }
      setUseObject(o);return
    }
    if(o.detail&&!o.done){setDetail(o);return}
    await perform(o)
  }
  async function perform(o:GameObject) {
    setHint('');setError('')
    const r=await action({kind:'interact',target:o.id,item:o.uses||selected})
    if(r){setDetail(null);setUseObject(null)
      const ui=chapterUI(r.game.chapter.slug)
      if(o.id===ui?.completion?.object&&r.game.finished){setChapterComplete(true);setNotice('');return}
      if(ui?.readingObjects?.includes(o.id))setReading({name:o.label,text:o.detail_text||r.message})
      else if(r.message)setNotice(r.message)
      if(o.kind==='travel'||o.kind==='focus')setNotice('')
      if(o.kind==='travel'){setSelected('');setGuideHint('')}}
  }
  async function enter(id:string){
    const r=await action({kind:'scene',target:id})
    if(r){setPlaying(true);setPanel(null);setHint('');setSelected('');setNotice('');setDetail(null)}
  }
  async function closeActive(){setHint('');await action({kind:'close'})}
  async function getGuideHint(){
    if(!game?.guide)return
    const r=await action({kind:'guide_hint',target:game.guide.id})
    if(r)setGuideHint(r.message)
  }
  async function debug(kind:'reset'|'jump'|'solve'|'advance_time'|'advance_wait'|'answers',target='') {
    if(!game||!sandbox||busyRef.current)return
    busyRef.current=true;setBusy(true);setError('')
    try{
      const r=await post<GameResult & {answers?:Record<string,string|string[]>}>('/admin/game/'+game.chapter.slug+'/test',{kind,target,version:game.version})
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
  const ui=chapterUI(game.chapter.slug)
  const PuzzleComponent=active?.type==='puzzle'?chapterPuzzle(game.chapter.slug,active.puzzle.kind):undefined
  async function solve(answer:string|string[]) {
    if(active?.type!=='puzzle')return
    const r=await action({kind:'solve',target:active.id,answer})
    if(r){setHint('');setSelected('')
      if(r.game.active)return
      sessionStorage.removeItem('game-puzzle:'+game!.chapter.id+':'+active.id)
      sessionStorage.removeItem('game-puzzle:'+game!.chapter.id+':'+active.puzzle.id)
      if(active.puzzle.id==='villa-seating-puzzle')sessionStorage.removeItem('game-puzzle:belmor-2:villa-seating')
      if(active.puzzle.id==='villa-plan-puzzle')sessionStorage.removeItem('mini-plan:villa')
      if(active.puzzle.id==='ch03-route-p')sessionStorage.removeItem('game-puzzle:ch03:ch03-route')
      if(active.puzzle.id==='ch03-draft-p')sessionStorage.removeItem('game-puzzle:ch03:ch03-draft')
      sessionStorage.removeItem('ch04-draft:'+active.puzzle.id)
      sessionStorage.removeItem('mini-links:'+active.puzzle.id)
      sessionStorage.removeItem('mini-cargo:'+active.puzzle.id)
      if(game!.chapter.slug==='belmor'&&active.puzzle.id==='lock'){setNotice('');setLockOpened(true)}
      else if(active.puzzle.id===ui?.finalPuzzle?.id)setFinalNote(r.game.notes.find(n=>n.id===ui.finalPuzzle?.note)?.text||'')
      else setNotice(r.message)}
  }
  const item=game.items.find(i=>i.id===selected)
  const goal=game.departed&&ui?.departedGoal?ui.departedGoal
    :game.chapter.slug==='belmor'&&game.guide?.optional?game.guide.goal
    :ready?(ui?.readyGoal||'Глава завершена.')
    :game.guide?.goal||(game.ends_at?(ui?.waitingGoal||'Можно продолжить осмотр.')
      :'Продолжи расследование в доступных локациях.')
  const shortcut=ui?.guideShortcut
  const chronology=game.scene.objects.find(o=>o.id===shortcut?.object&&o.available&&!o.done)
  const guideObject=game.scene.objects.find(o=>o.id===game.guide?.target&&o.available&&!o.done)
  const guideTravel=guideObject?.kind==='travel'&&!game.focus&&
    !(portrait?guideObject.portrait_hud:guideObject.landscape_hud)?guideObject:null
  // Some objects share the same artwork, such as the station clock and
  // timetable. Offer the next action directly once the first was inspected.
  const guideOverlay=guideObject?.kind==='puzzle'&&game.scene.objects.some(o=>o.done&&o.kind==='inspect'&&
    o.parent===guideObject.parent&&o.rect.every((v,i)=>v===guideObject.rect[i]))?guideObject:null
  const receipt=game.notes.find(n=>n.id===ui?.receipt?.note)
  const readReceipt=()=>{
    if(!receipt)return
    setReadingFromNotes(false)
    setReading({name:ui?.receipt?.name||'Запись',text:receipt.text})
  }
  const useItem=game.items.find(i=>i.id===useObject?.uses)
  const focusArt=(o:GameObject)=>{
    const parent=game.scene.objects.find(p=>p.id===o.parent)
    const upright=window.matchMedia('(max-width: 1000px) and (orientation: portrait)').matches
    if(parent?.portrait_focus_image&&o.portrait_view_rect&&upright)
      return {image:parent.portrait_focus_image,rect:detailRect(o.portrait_view_rect,1.25)}
    if(game.scene.portrait_image&&o.portrait_rect&&upright)
      return {image:game.scene.portrait_image,rect:detailRect(o.portrait_rect)}
    return parent?.focus_image&&o.view_rect
      ?{image:parent.focus_image,rect:detailRect(o.view_rect,1.25)}
      :{image:game.scene.image,rect:detailRect(o.rect)}
  }
  const itemArt:Record<string,string> = Object.fromEntries(
    ['ticket','key','paper','case','envelope','glass','tag','invitation'].map(id=>[id,'/game-item-'+id+'-v1.webp'])
  )
  Object.assign(itemArt,ui?.itemArt)
  const noteSource=ui?.noteSources||{}
  const next=game.next_chapter
  const cover=ui?.cover||{landscape:game.scene.image,portrait:game.scene.portrait_image||undefined,alt:game.scene.title}
  return <div className={'game-shell chapter-ch'+String(game.chapter.number||1).padStart(2,'0')+(playing?' is-playing':'')+(reduced?' game-reduced':'')}>
    {!playing&&
    <header className="game-header">
      <button className="game-back" aria-label={playing?'Главы':'ЛавBerries'} onClick={()=>playing?setPlaying(false):onExit()}><ArrowLeft size={20}/><span>{playing?'Главы':'ЛавBerries'}</span></button>
      <div className="game-header-title"><b>Тайны Белки</b><span>{ui?.header||game.chapter.title}</span></div>
      {sandbox&&<button className="game-plain test-control" onClick={()=>setPanel('test')}>Тест</button>}
    </header>}
    {error&&!playing&&<div className="game-error" role="alert">{error} <button onClick={()=>{setError('');reload()}}>Обновить</button></div>}
    {!playing ? <main className="chapter-cover">
      <div className="chapter-cover-art"><picture>
        {cover.portrait&&<source media="(max-width: 1000px) and (orientation: portrait)" srcSet={cover.portrait}/>}
        <img src={cover.landscape} alt={cover.alt}/>
      </picture></div>
      <section className="chapter-cover-copy">
        <p className="chapter-kicker">Тайны Белки</p>
        <h1>{game.chapter.story}</h1>
        <h2>{game.chapter.title}</h2>
        <p>{game.chapter.description}</p>
        {game.started&&<div className="chapter-stars" aria-label={'Звёзд '+game.stars.length+' из 3'}>
          {[0,1,2].map(i=><Star key={i} size={20} fill={game.stars.includes(i)?'currentColor':'none'} aria-hidden="true"/>)}
          <span>{game.earned} ЛК</span>
        </div>}
        <button className="game-action" disabled={busy} onClick={()=>void enter(game.scene.id)}>{game.started?'Продолжить':'Начать главу'}</button>
        <div className="chapter-switcher" aria-label="Главы истории">
          {(game.chapter_route||[]).filter(c=>c.slug).map(c=><button key={c.number} className="game-plain"
            disabled={busy||!c.playable||c.slug===slug} onClick={()=>void switchChapter(c.slug!)}>
            {c.number===1?'I':c.number===2?'II':c.number} · {c.title}{!c.playable?' · Закрыта':''}
          </button>)}
        </div>
        {game.ends_at&&<p className="game-muted">{ready?'Глава завершена':(ui?.waitingLabel||'До продолжения')+' '+formatTime(remaining)}</p>}
      </section>
    </main> : <main className="game-play" onPointerDown={()=>setIdle(false)}>
      <SceneViewer key={game.scene.id+':'+(game.focus||'')} scene={game.scene} focus={game.focus}
        guideTarget={guideHint?game.guide?.target||null:null} nextTarget={game.guide?.target||null} onObject={interact} busy={busy}
        onPan={()=>{if(!game.learned.includes('pan')&&!busy)void action({kind:'dismiss_tip',target:'pan'})}}/>
      <div className="game-hud-top">
        <button className={'hud-icon'+(guideHint&&game.guide?.back?' hint-back':'')} aria-label={game.focus?'Назад к сцене':'Выйти из сцены'} disabled={busy} onClick={async()=>{
          if(game.focus){await action({kind:'close_focus'});setNotice('')}else setPanel('exit')
        }}><ArrowLeft size={22}/></button>
        <span className="game-location">{game.scene.objects.find(o=>o.id===game.focus)?.label||game.scene.title}</span>
        <button className="hud-icon" aria-label="Меню игры" onClick={()=>setPanel('menu')}><Menu size={22}/></button>
      </div>
      {!game.focus&&<div className="scene-travel-actions">
        {game.scene.objects.filter(o=>o.kind==='travel'&&(portrait?o.portrait_hud:o.landscape_hud)).map(o=>
          <button key={o.id} className={'scene-travel-button'+(guideHint&&game.guide?.target===o.id?' travel-hint':'')}
            data-travel-object={o.id}
            data-next-object={game.guide?.target===o.id?'true':undefined}
            onClick={()=>interact(o)} disabled={busy}><ArrowLeft size={17}/>{o.label}</button>)}
      </div>}
      <div className="game-hud-bottom">
        <div className="game-guidance">
          <div className="goal-copy">
            <p>{goal}</p>
            {game.ends_at&&!ready&&<small role="timer" aria-label="Время ожидания"><Clock size={14}/> {ui?.waitingLabel||'До продолжения'} {formatTime(remaining)}</small>}
            {game.guide?.waiting&&game.waits.map(w=><small key={w.id}><Clock size={14}/> {w.title} · {formatTime(w.ends_at-clock-offset.current)}</small>)}
            {guideHint&&guideHint!==goal&&<small role="status">{guideHint}</small>}
            {idle&&!guideHint&&<small>Нужна подсказка? Нажми знак вопроса.</small>}
          </div>
          {game.guide&&!game.guide.waiting&&<button className="hud-icon" aria-label="Подсказка к цели" disabled={busy} onClick={getGuideHint}><CircleHelp size={20}/></button>}
            {ui?.sceneLists?.includes(game.scene.id)&&<button className="game-plain" disabled={busy}
              onClick={()=>setPanel('objects')}>Материалы сцены</button>}
            {ui?.results&&game.finished&&<button className="game-plain" onClick={()=>setChapterComplete(true)}>Результаты</button>}
          {!game.focus&&shortcut&&game.guide?.id===shortcut.guide&&chronology&&<button className="chronology-action"
            disabled={busy} onClick={()=>interact(chronology)}>{shortcut.label}</button>}
          {(guideTravel||guideOverlay)&&<button className="scene-next-action" disabled={busy}
            onClick={()=>void interact((guideTravel||guideOverlay)!)}>
            {guideTravel?'Перейти · ':'Открыть · '}{(guideTravel||guideOverlay)!.label}
          </button>}
          {ready&&next?.slug&&<button className="villa-depart" disabled={busy} onClick={async()=>{
            if(!game.departed){const r=await action({kind:'depart'});if(!r)return}
            await switchChapter(next.slug!)
          }}><LogOut size={20}/><span>{ui?.departLabel||'Следующая глава'}</span></button>}
        </div>
        <nav className="game-dock" aria-label="Инструменты расследования">
          <button aria-label="Инвентарь" onClick={()=>setPanel('inventory')}><Backpack size={22}/><span>{item?item.name:'Инвентарь'}</span></button>
          <button aria-label="Блокнот" className={game.notes.length>readNotes?'has-notes':''} onClick={()=>{setReadNotes(game.notes.length);setPanel('notes')}}><NotebookPen size={22}/><span>Блокнот</span></button>
        </nav>
      </div>
    </main>}
    {playing&&lockOpened&&<LockOpened/>}
    {playing&&!active&&!panel&&notice&&<div className={'game-toast '+(ui?.themeClass||'')} role="status">{notice}<button onClick={()=>setNotice('')} aria-label="Закрыть сообщение">×</button></div>}
    {playing&&error&&!active&&!detail&&!panel&&<div className="game-toast game-toast-error" role="alert">{error}
      <button onClick={()=>{setError('');reload()}} aria-label="Закрыть ошибку">×</button></div>}
      {detail&&<Modal title={detail.label} onClose={()=>setDetail(null)}>
      {ui?.objectArt?.[detail.id]?<img className="document-art" src={ui.objectArt[detail.id]} alt={detail.label}/>:
        ui?.folderOpening?.includes(detail.id)?<div className="villa-folder-opening"><SceneCrop {...focusArt(detail)} label={detail.label}/></div>:
        <SceneCrop {...focusArt(detail)} label={detail.label}/>}
      {detail.detail_text&&<p className="detail-caption">{detail.detail_text}</p>}
      <button className="game-action" disabled={busy} onClick={()=>perform(detail)}>{ui?.objectLabels?.[detail.id]||(detail.kind==='pick'?'Подобрать':detail.kind==='puzzle'?'Изучить журнал':'Осмотреть')}</button>
      {error&&<p role="alert" className="game-error">{error}</p>}
    </Modal>}
    {reading&&<Modal title={reading.name} onClose={()=>{setReading(null);if(readingFromNotes)setPanel('notes');setReadingFromNotes(false)}}>
      {ui?.readingArt?.[reading.name]&&<img className="document-art" src={ui.readingArt[reading.name]} alt={reading.name}/>}
      <article className="letter-paper"><p>{reading.text}</p><small>Запись сохранена в блокноте</small></article>
      {reading.name===ui?.receipt?.name&&chronology&&<button className="game-action" disabled={busy} onClick={()=>{
        setReading(null);setReadingFromNotes(false);setPanel(null);void interact(chronology)
      }}>{shortcut?.label||'Продолжить'}</button>}
      <button className="game-action" onClick={()=>{setReading(null);if(readingFromNotes)setPanel('notes');setReadingFromNotes(false)}}>{readingFromNotes?'К блокноту':reading.name===ui?.receipt?.name?'Убрать квитанцию':'Убрать письмо'}</button>
    </Modal>}
    {useObject&&useItem&&<Modal title={useObject.label} onClose={()=>setUseObject(null)}>
      {ui?.objectArt?.[useObject.id]?<img className="document-art" src={ui.objectArt[useObject.id]} alt={useObject.label}/>:
        <SceneCrop {...focusArt(useObject)} label={useObject.label}/>}
      <p>Подходящий предмет найден. Применить «{useItem.name}»?</p>
      <button className="game-action" disabled={busy} onClick={()=>perform(useObject)}>Применить · {useItem.name}</button>
      {error&&<p role="alert" className="game-error">{error}</p>}
    </Modal>}
    {active?.type==='puzzle'&&!panel&&!reading&&<Modal title={active.puzzle.title} onClose={closeActive}>
      {active.puzzle.brush?<BrushReveal key={active.id} puzzle={active.puzzle} busy={busy} onSolve={solve}
        onBrush={async cells=>!!(await action({kind:'brush',target:active.puzzle.id,answer:cells}))}/>
        :game.chapter.slug==='belmor'&&['assemble','photo','lock','schedule','chronology'].includes(active.puzzle.id)
          &&(active.puzzle.id!=='schedule'||active.puzzle.kind==='timetable')
          ?<ClassicGames key={active.id} puzzle={active.puzzle} busy={busy} onSolve={solve} onEdit={()=>setError('')}/>
        :active.puzzle.id==='ch03-route-p'?<RouteMap key={active.id} puzzle={active.puzzle} busy={busy} onSolve={solve} onEdit={()=>setError('')}/>
        :active.puzzle.id==='ch08-origin'?<ArchiveDrawers key={active.id} puzzle={active.puzzle} busy={busy} onSolve={solve} onEdit={()=>setError('')}/>
        :active.puzzle.id==='ch08-motive'?<EvidenceDomino key={active.id} puzzle={active.puzzle} busy={busy} onSolve={solve} onEdit={()=>setError('')}/>
        :PuzzleComponent?<PuzzleComponent key={active.id} puzzle={active.puzzle} busy={busy} onSolve={solve} onEdit={()=>setError('')}/>
        :['order','code','choice','match','cipher','photo','timetable'].includes(active.puzzle.kind)
          ?<PuzzleForm key={active.id} puzzle={active.puzzle} busy={busy} draftKey={'game-puzzle:'+game.chapter.id+':'+active.id} onSolve={solve}/>
          :<p role="alert">Этот тип головоломки недоступен.</p>}
      <button className="game-plain" disabled={busy} onClick={async()=>{const r=await action({kind:'hint',target:active.id});if(r)setHint(r.message)}}>Получить подсказку</button>
      {active.id===ui?.receipt?.puzzle&&receipt&&<button className="game-plain" onClick={readReceipt}>Открыть квитанцию</button>}
      {game.notes.length>0&&active.id!==ui?.receipt?.puzzle&&<button className="game-plain" onClick={()=>setPanel('notes')}>Сверить блокнот</button>}
      {hint&&<p className="hint-note" role="status">{hint}</p>}{error&&<p className="game-error" role="alert">{error}</p>}
      {sandbox&&<button className="game-plain" onClick={()=>debug('solve')}>Решить в тесте</button>}
    </Modal>}
    {active?.type==='talk'&&!panel&&!reading&&<Modal title={active.title} onClose={closeActive}>
        <div className="dialogue-portrait">{ui?.dialogueArt?.[active.id]
          ?<img className="character-art" src={ui.dialogueArt[active.id]} alt={active.title}/>
          :<SceneCrop image={game.scene.portrait_image&&window.matchMedia('(max-width: 1000px) and (orientation: portrait)').matches?game.scene.portrait_image:game.scene.image}
          rect={portraitRect((window.matchMedia('(max-width: 1000px) and (orientation: portrait)').matches?game.scene.objects.find(o=>o.id===active.id)?.portrait_rect:null)||game.scene.objects.find(o=>o.id===active.id)?.rect||[0,0,1,1])} label={active.title}/>}</div>
      <p className="dialogue-prompt">О чём спросишь?</p>{active.choices.map(c=><button className="dialogue-choice" key={c.id} onClick={async()=>{
        const r=await action({kind:'talk',target:active.id,choice:c.id})
        if(r)setReply({name:ui?.dialogueNames?.[active.id]||active.title,text:r.message})
      }}>{c.text}</button>)}
      {error&&<p role="alert" className="game-error">{error}</p>}
    </Modal>}
    {reply&&<Modal title={reply.name} onClose={()=>setReply(null)}>
      <p className="dialogue-reply">«{reply.text}»</p>
      <button className="game-action" onClick={()=>setReply(null)}>Продолжить</button>
    </Modal>}
    {finalNote&&<Modal title="Записка Верне" onClose={()=>setFinalNote('')}>
      <p className="notebook-entry">{finalNote}</p><button className="game-action" onClick={()=>setFinalNote('')}>Убрать в блокнот</button>
    </Modal>}
    {chapterComplete&&<Modal title={ui?.completion?.title||'Глава завершена'} onClose={()=>setChapterComplete(false)}>
      <div className="villa-completion"><span>{ui?.completion?.heading||game.chapter.title}</span>
          {ui?.results&&<img className="chapter-result-art" src={ui.results.image} alt={ui.results.alt}/>}
        <p>{ui?.completion?.text}</p>
          {ui?.results&&<div className="chapter-stars" aria-label={'Звёзд '+game.stars.length+' из 3'}>
            {[0,1,2].map(i=><Star key={i} size={22} fill={game.stars.includes(i)?'currentColor':'none'} aria-hidden="true"/>)}
          </div>}
        <p>Получено звёзд · {game.stars.length} из 3</p>
          {ui?.results&&<><p>Начислено ЛавКоинов · {game.earned} ЛК</p>
            <p>Собрано улик · {game.notes.length}</p></>}
      </div>
        {ui?.results&&<button className="game-action" onClick={onExit}>Вернуться в маркетплейс</button>}
        <button className="game-action" onClick={()=>setChapterComplete(false)}>Продолжить осмотр</button>
    </Modal>}
    {panel==='inventory'&&<Modal title="Инвентарь" onClose={()=>setPanel(null)}>
      {game.items.length?game.items.map(i=>{const Icon=itemIcons[i.id as keyof typeof itemIcons]||Backpack
        return <div className="inventory-item inventory-entry" key={i.id}>
          {itemArt[i.id]?<img className="inventory-thumb" src={itemArt[i.id]} width={768} height={768} alt="" loading="lazy"/>:<span className="item-emblem"><Icon size={25}/></span>}
          <div><b>{i.name}</b><p>{i.description}</p>
          <div className="item-actions"><button className="game-plain" onClick={()=>{setInspected(i.id);setPanel('item')}}>Осмотреть</button>
          <button className="game-plain" onClick={()=>{setSelected(i.id);setPanel(null)}}>{selected===i.id?'Выбрано':'Выбрать'}</button></div></div></div>
      }):<p>Пока ничего не найдено.</p>}
    </Modal>}
    {panel==='item'&&<Modal title={game.items.find(i=>i.id===inspected)?.name||'Предмет'} onClose={()=>setPanel('inventory')}>
      {itemArt[inspected]&&<img className="inventory-art" src={itemArt[inspected]} width={768} height={768} alt={game.items.find(i=>i.id===inspected)?.name||'Предмет'}/>}
      <div className="inventory-item"><span className="item-emblem">{(()=>{
        const Icon=itemIcons[inspected as keyof typeof itemIcons]||Backpack;return <Icon size={28}/>
      })()}</span><p>{game.items.find(i=>i.id===inspected)?.description}</p></div>
      <button className="game-action" onClick={()=>{setSelected(inspected);setPanel(null)}}>Выбрать предмет</button>
      <button className="game-plain" onClick={()=>setPanel('inventory')}>К инвентарю</button>
    </Modal>}
    {panel==='notes'&&<Modal title="Блокнот расследования" onClose={()=>setPanel(null)}>
      {game.notes.length?game.notes.map(n=><article className="notebook-entry" key={n.id}>
        <small>{ui?.noteCategories?.[n.id]||'Наблюдения'}</small>
        <p>{n.text}</p>
        {game.items.some(i=>i.id===noteSource[n.id])&&<button className="game-plain" onClick={()=>{
          const source=game.items.find(i=>i.id===noteSource[n.id])!
          setPanel(null);setReadingFromNotes(true);setReading({name:source.name,text:source.description})
        }}>Открыть источник</button>}</article>):<p>Новые улики появятся здесь.</p>}
    </Modal>}
      {panel==='map'&&<Modal title={ui?.mapTitle||'Карта главы'} className="game-atlas-dialog" onClose={()=>setPanel(null)}>
        <GameAtlas game={game} busy={busy} onEnter={id=>void enter(id)} onChapter={id=>void switchChapter(id)}/>
    </Modal>}
    {panel==='tasks'&&<Modal title="Задания" onClose={()=>setPanel(null)}>
      {game.tasks.map(t=><div className="inventory-item" key={t.id}><b>{t.title}</b>
        {t.description&&<p>{t.description}</p>}<p>{t.optional?'Дополнительное · ':''}{t.status}</p>
        {t.reward!==null&&<small>Награда за звезду · {t.reward} ЛК</small>}</div>)}
    </Modal>}
    {panel==='menu'&&<Modal title="Меню игры" onClose={()=>setPanel(null)}>
      <div className="game-menu-list">
        <button onClick={()=>setPanel('map')}><MapIcon size={19}/> Карта</button>
        <button onClick={()=>setPanel('tasks')}><ListChecks size={19}/> Задания</button>
        <button onClick={()=>setPanel('settings')}><Settings size={19}/> Настройки</button>
        <button onClick={()=>setPanel('help')}><CircleHelp size={19}/> Помощь</button>
        {game.waits.length>0&&<button onClick={()=>setPanel('waits')}><Clock size={19}/> Ожидание</button>}
        {sandbox&&<button onClick={()=>setPanel('test')}>Тестовый режим</button>}
        <button onClick={()=>setPanel('exit')}><LogOut size={19}/> Выход</button>
      </div>
    </Modal>}
    {panel==='help'&&<Modal title="Помощь" onClose={()=>setPanel(null)}>
        <p>Касайся предметов в сцене. Двойное касание меняет масштаб, щипок приближает и отдаляет. Увеличенную сцену можно двигать пальцем.</p>
      {game.guide&&<button className="game-action" disabled={busy} onClick={async()=>{
        await getGuideHint();setPanel(null)
      }}>Подсказка к цели</button>}
      <button className="game-plain" onClick={()=>setPanel('objects')}>Доступные объекты сцены</button>
    </Modal>}
    {panel==='objects'&&<Modal title="Объекты сцены" onClose={()=>setPanel(null)}>
      {game.scene.objects.filter(o=>o.parent===(game.focus||'')&&(!o.done||['focus','talk','travel'].includes(o.kind))).map(o=>
        <button className="map-stop" key={o.id} onClick={()=>{setPanel(null);void interact(o)}}>{o.label}</button>)}
      <button className="game-plain" onClick={()=>setPanel('help')}>К помощи</button>
    </Modal>}
    {panel==='settings'&&<Modal title="Настройки" onClose={()=>setPanel(null)}>
      <label className="game-option"><input type="checkbox" checked={reduced} onChange={e=>{
        setReduced(e.target.checked);localStorage.setItem('game-reduced-motion',String(e.target.checked))
      }}/> Уменьшить движение</label>
      <button className="game-plain" onClick={()=>setPanel('menu')}>К меню</button>
    </Modal>}
    {panel==='exit'&&<Modal title="Выйти из сцены?" onClose={()=>setPanel(null)}>
      <p>Прогресс сохранён автоматически.</p>
      <button className="game-action" onClick={()=>{setPanel(null);setPlaying(false)}}>К списку глав</button>
      <button className="game-plain" onClick={()=>setPanel(null)}>Продолжить расследование</button>
    </Modal>}
    {panel==='waits'&&<Modal title="Сюжетные ожидания" onClose={()=>setPanel(null)}>
      {game.waits.map(w=><p className="notebook-entry" key={w.id}>{w.title} · {formatTime(w.ends_at-clock-offset.current)}</p>)}
      <p>Пока ждёшь, можно продолжать расследование.</p>
    </Modal>}
    {panel==='test'&&sandbox&&<Modal title="Управление тестом" onClose={()=>setPanel(null)}>
      <p>Изменения затрагивают только тестовое прохождение.</p>
      {game.map.map(s=><button className="game-plain" key={s.id} onClick={()=>debug('jump',s.id)}>Открыть · {s.title}</button>)}
      <button className="game-plain" onClick={()=>debug('advance_time')}><Clock size={18}/> Ускорить ожидание</button>
      {game.waits.map(w=><button className="game-plain" key={w.id} onClick={()=>debug('advance_wait',w.id)}>Ускорить · {w.title}</button>)}
      <button className="game-plain" onClick={()=>debug('answers')}><BookOpen size={18}/> Показать ответы</button>
      {answers&&Object.entries(answers).map(([id,a])=><p className="notebook-entry" key={id}>{id}: {Array.isArray(a)?a.join(' · '):a}</p>)}
      <button className="game-plain" onClick={()=>debug('reset')}><RotateCcw size={18}/> Сбросить тест</button>
    </Modal>}
  </div>
}
