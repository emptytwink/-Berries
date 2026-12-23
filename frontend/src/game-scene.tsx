import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { Minus, Plus, Scan } from 'lucide-react'
import type { GameObject, GameState, Rect } from './game-types'

const whole:Rect=[0,0,1,1]

export function SceneCrop({image,rect=whole,label}:{image:string;rect?:Rect;label:string}) {
  const [x,y,w,h]=rect
  const [ratio,setRatio]=useState(1.5)
  return <div className="scene-crop" style={{aspectRatio:String(ratio*w/h)}}>
    <img src={image} alt={label} draggable={false} style={{
      width:100/w+'%',height:100/h+'%',left:-100*x/w+'%',top:-100*y/h+'%'
    }} onLoad={e=>{const i=e.currentTarget;if(i.naturalHeight)setRatio(i.naturalWidth/i.naturalHeight)}}/>
  </div>
}

export function detailRect(rect:Rect):Rect {
  const [x,y,w,h]=rect
  const width=Math.min(1,Math.max(w*2.2,.22)),height=Math.min(1,Math.max(h*2.2,.18))
  return [Math.max(0,Math.min(1-width,x+w/2-width/2)),Math.max(0,Math.min(1-height,y+h/2-height/2)),width,height]
}

function focusCrop(rect:Rect):Rect {
  const [x,y,w,h]=rect,side=Math.max(w,h)
  return [Math.max(0,Math.min(1-side,x+w/2-side/2)),Math.max(0,Math.min(1-side,y+h/2-side/2)),side,side]
}

export function SceneViewer({scene,focus,onObject,busy}:{scene:GameState['scene'];focus:string|null;onObject:(o:GameObject)=>void;busy:boolean}) {
  const [zoom,setZoom]=useState(1),[miss,setMiss]=useState(false),[overview,setOverview]=useState(false)
  const [movedScene,setMovedScene]=useState(false)
  const [imageRatio,setImageRatio]=useState(1.5)
  const [size,setSize]=useState({width:0,height:0})
  const viewport=useRef<HTMLDivElement>(null),picture=useRef<HTMLDivElement>(null)
  const pointers=useRef(new Map<number,{x:number;y:number;startX:number;startY:number}>())
  const gesture=useRef({moved:false,distance:0,zoom:1})
  const zoomRef=useRef(1),lastTap=useRef(0),tapTimer=useRef<ReturnType<typeof setTimeout>|null>(null)
  const focused=scene.objects.find(o=>o.id===focus&&o.kind==='focus')
  const crop=focused?.focus_rect?focusCrop(focused.focus_rect):whole
  const [cx,cy,cw,ch]=crop
  const ratio=imageRatio*cw/ch
  const baseWidth=overview?Math.min(size.width,size.height*ratio):Math.max(size.width,size.height*ratio)
  const objects=scene.objects.filter(o=>focus?o.parent===focus:!o.parent)
  const visible=objects.filter(o=>!o.done||o.kind==='talk'||o.kind==='focus'||o.kind==='travel')
  useEffect(()=>{
    const el=viewport.current;if(!el)return
    const observer=new ResizeObserver(([entry])=>setSize({width:entry.contentRect.width,height:entry.contentRect.height}))
    observer.observe(el);return()=>observer.disconnect()
  },[])
  useLayoutEffect(()=>{
    const el=viewport.current
    if(el){el.scrollLeft=(el.scrollWidth-el.clientWidth)/2
      const verticalBias=!focus&&!overview&&size.width>size.height*1.9 ? .64 : .5
      el.scrollTop=(el.scrollHeight-el.clientHeight)*verticalBias}
  },[size.width,size.height,focus,overview,ratio])
  useEffect(()=>()=>{if(tapTimer.current)clearTimeout(tapTimer.current)},[])
  function scale(value:number) {
    const next=Math.max(1,Math.min(3,value)),old=zoomRef.current,el=viewport.current
    const x=el?(el.scrollLeft+el.clientWidth/2)/old:0,y=el?(el.scrollTop+el.clientHeight/2)/old:0
    zoomRef.current=next;setZoom(next)
    requestAnimationFrame(()=>{if(el){el.scrollLeft=x*next-el.clientWidth/2;el.scrollTop=y*next-el.clientHeight/2}})
  }
  function down(e:PointerEvent<HTMLDivElement>) {
    if(e.button!==0||busy)return
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY})
    if(pointers.current.size===1)gesture.current.moved=false
    if(pointers.current.size===2){
      const [a,b]=Array.from(pointers.current.values())
      gesture.current={moved:true,distance:Math.hypot(a.x-b.x,a.y-b.y),zoom:zoomRef.current}
      if(tapTimer.current)clearTimeout(tapTimer.current)
    }
  }
  function move(e:PointerEvent<HTMLDivElement>) {
    const p=pointers.current.get(e.pointerId);if(!p)return
    const dx=e.clientX-p.x,dy=e.clientY-p.y
    if(Math.hypot(e.clientX-p.startX,e.clientY-p.startY)>8){gesture.current.moved=true;if(!movedScene)setMovedScene(true)}
    p.x=e.clientX;p.y=e.clientY
    if(pointers.current.size===2){
      const [a,b]=Array.from(pointers.current.values())
      if(gesture.current.distance>0)scale(gesture.current.zoom*Math.hypot(a.x-b.x,a.y-b.y)/gesture.current.distance)
    }else if(gesture.current.moved&&viewport.current){
      viewport.current.scrollLeft-=dx;viewport.current.scrollTop-=dy
    }
  }
  function up(e:PointerEvent<HTMLDivElement>) {
    if(!pointers.current.has(e.pointerId))return
    const tap=!gesture.current.moved&&pointers.current.size===1
    pointers.current.delete(e.pointerId)
    if(!tap||!picture.current)return
    const r=picture.current.getBoundingClientRect()
    const x=cx+(e.clientX-r.left)/r.width*cw,y=cy+(e.clientY-r.top)/r.height*ch
    if(x<cx||x>cx+cw||y<cy||y>cy+ch)return
    const now=Date.now()
    if(now-lastTap.current<280){
      if(tapTimer.current)clearTimeout(tapTimer.current)
      lastTap.current=0;scale(zoomRef.current>1?1:2);return
    }
    lastTap.current=now
    const candidates=visible.map(o=>{
      const [a,b,w,h]=o.rect
      return {o,d:Math.hypot(Math.max(a-x,0,x-a-w)*r.width/cw,Math.max(b-y,0,y-b-h)*r.height/ch),
        center:Math.hypot((a+w/2-x)*r.width/cw,(b+h/2-y)*r.height/ch)}
    }).sort((a,b)=>a.d-b.d||a.center-b.center)
    const hit=candidates[0]?.d<=22?candidates[0].o:null
    tapTimer.current=setTimeout(()=>{
      if(hit)onObject(hit)
      else {setMiss(true);setTimeout(()=>setMiss(false),550)}
    },280)
  }
  return <div className="scene-viewer">
    <div className={'scene-viewport '+(overview?'is-overview':'')} ref={viewport} style={{touchAction:zoom>1?'none':'pan-y',aspectRatio:overview?String(ratio):undefined}} aria-busy={busy} onPointerDown={down} onPointerMove={move} onPointerUp={up}
      onPointerCancel={e=>{pointers.current.delete(e.pointerId);gesture.current.moved=true}}>
      <div className="scene-surface"><div className="scene-picture" ref={picture} style={{width:Math.max(baseWidth,1)*zoom,aspectRatio:String(ratio)}}>
        <img src={scene.image} alt={'Иллюстрация сцены «'+scene.title+'»'} draggable={false}
          onLoad={e=>{const i=e.currentTarget;if(i.naturalHeight)setImageRatio(i.naturalWidth/i.naturalHeight)}}
          style={{width:100/cw+'%',height:100/ch+'%',left:-100*cx/cw+'%',top:-100*cy/ch+'%'}}/>
        {visible.map(o=>{
          const [x,y,w,h]=o.rect
          return <button key={o.id} className={'scene-hit '+(o.kind==='travel'?'travel-hit':o.kind==='focus'?'focus-hit':'')+(o.id==='room-exit'?' travel-back':'')}
            style={{left:(x+w/2-cx)/cw*100+'%',top:(y+h/2-cy)/ch*100+'%',
              width:'max(44px, '+w/cw*100+'%)',height:'max(44px, '+h/ch*100+'%)'}}
            aria-label={'Осмотреть: '+o.label} disabled={busy}
            onClick={e=>{if(e.detail===0)onObject(o)}}/>
        })}
      </div></div>
    </div>
    {!overview&&!movedScene&&size.width>0&&(baseWidth>size.width+3||baseWidth/ratio>size.height+3)&&
      <div className="scene-pan-hint" aria-hidden="true">{baseWidth>size.width+3?'↔':'↕'} Двигай сцену</div>}
    <div className="scene-tools"><div className="scene-help"><span><Scan size={16}/> Осматривай предметы и двигай сцену</span>
      <details className="scene-access"><summary>Объекты</summary>
        <div>{visible.map(o=><button key={o.id} disabled={busy} onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');onObject(o)}}>{o.label}</button>)}</div>
      </details></div>
      <div><button className="scene-fit" aria-label={overview?'Крупный план сцены':'Вся сцена'} aria-pressed={overview} onClick={()=>{zoomRef.current=1;setZoom(1);setOverview(!overview)}}>{overview?'Крупнее':'Вся сцена'}</button>
      <button aria-label="Уменьшить" disabled={zoom<=1} onClick={()=>scale(zoom-.5)}><Minus size={18}/></button>
      <b>{Math.round(zoom*100)}%</b><button aria-label="Увеличить" disabled={zoom>=3} onClick={()=>scale(zoom+.5)}><Plus size={18}/></button></div>
    </div>
    {miss&&<p role="status" className="scene-feedback">Здесь пока ничего примечательного.</p>}
  </div>
}
