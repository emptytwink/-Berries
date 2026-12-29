import { useState, type CSSProperties } from 'react'
import { ArrowRight, Check, LockKeyhole, MapPin } from 'lucide-react'
import type { GameState } from './game-types'
import { chapterUI, type ChapterAtlasProps } from './chapter-ui'
import './game-atlas.css'

type Point=[number,number]
type Position={wide:Point;portrait:Point;label:'left'|'right'}
const places:Record<string,Position>={
  train:{wide:[.12,.91],portrait:[.42,.87],label:'right'},
  station:{wide:[.25,.75],portrait:[.55,.70],label:'right'},
  hotel:{wide:[.59,.48],portrait:[.45,.42],label:'right'},
  room:{wide:[.69,.34],portrait:[.67,.31],label:'left'}
}

function position(id:string,index:number,count:number):Position {
  if(places[id])return places[id]
  const t=(index+1)/(count+1)
  return {wide:[.12+.72*t,.92-.64*t],portrait:[.35+.25*(index%2),.9-.76*t],
    label:index%2?'left':'right'}
}
function segment(a:Point,b:Point) {
  const x1=a[0]*1000,y1=a[1]*1000,x2=b[0]*1000,y2=b[1]*1000
  return 'M '+x1+' '+y1+' Q '+((x1+x2)/2+18)+' '+((y1+y2)/2-12)+' '+x2+' '+y2
}

type AtlasProps=ChapterAtlasProps

export function GameAtlas(props:AtlasProps) {
  const [mode,setMode]=useState<'chapters'|'places'>((props.game.chapter_route?.length||0)>1?'chapters':'places')
  const Atlas=chapterUI(props.game.chapter.slug)?.atlas
  if(Atlas&&Atlas!=='belmor')return <Atlas {...props}/>
  if(!Atlas)return <SceneListAtlas {...props}/>
  return <div className="atlas-views">
    {(props.game.chapter_route?.length||0)>1&&<nav className="atlas-tabs" aria-label="Вид карты">
      <button aria-pressed={mode==='chapters'} onClick={()=>setMode('chapters')}>Главы</button>
      <button aria-pressed={mode==='places'} onClick={()=>setMode('places')}>Места главы</button>
    </nav>}
    {mode==='chapters'&&props.game.chapter_route?.length
      ?<ChapterAtlas {...props}/>:<SceneAtlas {...props}/>}
  </div>
}

function SceneListAtlas({game,busy,onEnter}:AtlasProps) {
  const [selected,setSelected]=useState(game.scene.id)
  const stop=game.map.find(s=>s.id===selected)
  return <section className="scene-list-atlas" aria-label="Места главы">
    <div>
      {game.map.map((s,i)=><button key={s.id} type="button" className="game-plain"
        aria-pressed={s.id===selected} onClick={()=>setSelected(s.id)}>
        <span>{i+1}</span><b>{s.title}</b><small>{s.id===game.scene.id?'Сейчас здесь':s.visited?'Посещено':'Не посещено'}</small>
      </button>)}
    </div>
    <button className="game-action" disabled={busy||!stop?.available} onClick={()=>stop&&onEnter(stop.id)}>
      {stop?.available?'Перейти к месту':'Сначала дойди до места'}
    </button>
  </section>
}

const chapterPoints:Position[]=[
  {wide:[.12,.91],portrait:[.40,.88],label:'right'},
  {wide:[.28,.75],portrait:[.65,.78],label:'right'},
  {wide:[.54,.65],portrait:[.37,.65],label:'right'},
  {wide:[.72,.56],portrait:[.63,.54],label:'right'},
  {wide:[.88,.46],portrait:[.86,.44],label:'left'},
  {wide:[.57,.40],portrait:[.48,.36],label:'right'},
  {wide:[.27,.31],portrait:[.22,.27],label:'right'},
  {wide:[.53,.22],portrait:[.59,.17],label:'left'},
  {wide:[.22,.12],portrait:[.28,.08],label:'right'}
]

function ChapterAtlas({game,busy,onEnter,onChapter,lobby=false}:AtlasProps) {
  const chapters=game.chapter_route||[]
  const [selected,setSelected]=useState(1)
  const chosen=chapters.find(c=>c.number===selected)||chapters[0]
  if(!chosen)return null
  const points=chapters.map((_,i)=>chapterPoints[i]||chapterPoints[chapterPoints.length-1])
  return <section className="game-atlas chapter-atlas" aria-label="Маршрут глав">
    <div className="atlas-chapter">
      <h2>Главы истории</h2>
      <span className="atlas-count">Предварительный маршрут</span>
    </div>
    <div className="atlas-art">
      <picture>
        <source media="(max-width: 700px) and (orientation: portrait)" srcSet="/game-map-belmor-portrait.webp"/>
        <img src="/game-map-belmor.webp" alt="Бельмор на Ривьере" draggable={false}/>
      </picture>
      {(['wide','portrait'] as const).map(mode=><svg key={mode} className={'atlas-route atlas-route-'+mode}
        viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
        {points.slice(1).map((p,i)=><g key={chapters[i+1].number}>
          <path d={segment(points[i][mode],p[mode])} className="atlas-route-shadow" vectorEffect="non-scaling-stroke"/>
          <path d={segment(points[i][mode],p[mode])} className="atlas-route-locked" vectorEffect="non-scaling-stroke"/>
        </g>)}
      </svg>)}
      {chapters.map((c,i)=><div key={c.number} className={'atlas-stop'+(c.number===selected?' is-selected':'')+(c.playable?' is-current':'')}
        data-label={points[i].wide[0]>.55?'left':'right'} data-portrait-label={points[i].portrait[0]>.55?'left':'right'}
        data-locked={!c.playable||undefined} style={{
          '--wide-x':points[i].wide[0]*100+'%','--wide-y':points[i].wide[1]*100+'%',
          '--portrait-x':points[i].portrait[0]*100+'%','--portrait-y':points[i].portrait[1]*100+'%'
        } as CSSProperties}>
        <button type="button" className="atlas-marker" aria-label={'Глава '+c.number+', '+c.title+(c.playable?'':', в планах')}
          aria-pressed={selected===c.number} onClick={()=>setSelected(c.number)}>
          <span className="atlas-marker-core">{c.number}</span>
          <span className="atlas-stop-label" aria-hidden="true">{c.title}</span>
        </button>
      </div>)}
    </div>
    <div className="atlas-selection" aria-live="polite">
      <div className="atlas-selection-copy">
        <span className="atlas-status">Глава {chosen.number} · {chosen.playable?'Доступна':'В планах'}</span>
        <h3>{chosen.title}</h3>
        <p>{chosen.locations}</p>
      </div>
      <button className="game-action" disabled={!chosen.playable||busy} onClick={()=>{
        if(chosen.slug&&chosen.slug!==game.chapter.slug&&onChapter)onChapter(chosen.slug)
        else onEnter(game.scene.id)
      }}>
        {chosen.playable?(lobby?(game.started?'Продолжить':'Начать главу'):'Вернуться к сцене'):'Глава недоступна'}
        {chosen.playable&&<ArrowRight size={18}/>}
      </button>
    </div>
  </section>
}

function SceneAtlas({game,busy,onEnter,lobby=false}:AtlasProps) {
  const [selected,setSelected]=useState(game.scene.id)
  const stops=game.map
  const chosen=stops.find(s=>s.id===selected)||stops.find(s=>s.id===game.scene.id)||stops[0]
  if(!chosen)return null
  const points=stops.map((s,i)=>position(s.id,i,stops.length))
  const status=(s:typeof chosen)=>s.id===game.scene.id?'Сейчас здесь':!s.available?'Закрыто':s.visited?'Посещено':'Доступно'
  const action=lobby&&chosen.id===game.scene.id?(game.started?'Продолжить':'Начать главу'):'Перейти к сцене'
  return <section className="game-atlas" aria-label="Маршрут главы">
    <div className="atlas-chapter">
      <span className="atlas-chapter-number">Глава I</span>
      <h2>{game.chapter.title}</h2>
      <span className="atlas-count">{stops.filter(s=>s.visited).length} из {stops.length} посещено</span>
    </div>
    <div className="atlas-art">
      <picture>
        <source media="(max-width: 700px) and (orientation: portrait)" srcSet="/game-map-belmor-portrait.webp"/>
        <img src="/game-map-belmor.webp" alt="Бельмор на Ривьере, вокзал у моря и гранд-отель" draggable={false}/>
      </picture>
      {(['wide','portrait'] as const).map(mode=><svg key={mode} className={'atlas-route atlas-route-'+mode}
        viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
        {points.slice(1).map((p,i)=>{
          const d=segment(points[i][mode],p[mode])
          return <g key={stops[i+1].id}>
            <path d={d} className="atlas-route-shadow" vectorEffect="non-scaling-stroke"/>
            <path d={d} className={stops[i+1].available?'atlas-route-open':'atlas-route-locked'} vectorEffect="non-scaling-stroke"/>
          </g>
        })}
      </svg>)}
      {stops.map((s,i)=><div className={'atlas-stop'+(s.id===selected?' is-selected':'')+(s.id===game.scene.id?' is-current':'')}
        key={s.id} data-locked={!s.available||undefined} data-label={points[i].label} style={{
          '--wide-x':points[i].wide[0]*100+'%','--wide-y':points[i].wide[1]*100+'%',
          '--portrait-x':points[i].portrait[0]*100+'%','--portrait-y':points[i].portrait[1]*100+'%'
        } as CSSProperties}>
        <button type="button" className="atlas-marker" aria-label={s.title+', '+status(s)}
          aria-pressed={s.id===selected} onClick={()=>setSelected(s.id)}>
          <span className="atlas-marker-core">{!s.available?<LockKeyhole size={15}/>:s.visited&&s.id!==game.scene.id?<Check size={17}/>:i+1}</span>
          <span className="atlas-stop-label" aria-hidden="true">{s.title}</span>
        </button>
      </div>)}
    </div>
    <div className="atlas-selection" aria-live="polite">
      <div className="atlas-selection-copy">
        <span className="atlas-status"><MapPin size={15}/> {status(chosen)}</span>
        <h3>{chosen.title}</h3>
        {lobby&&chosen.id===game.scene.id&&<p>{game.chapter.description}</p>}
      </div>
      <button className="game-action" disabled={!chosen.available||busy} onClick={()=>onEnter(chosen.id)}>
        {chosen.available?action:'Сцена закрыта'} {chosen.available&&<ArrowRight size={18}/>}
      </button>
    </div>
  </section>
}

