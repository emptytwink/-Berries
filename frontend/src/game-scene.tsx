import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Minus, Plus, Scan } from 'lucide-react'
import type { GameObject, GameState } from './game-types'

export function SceneViewer({scene,onObject,busy}:{scene:GameState['scene'];onObject:(o:GameObject)=>void;busy:boolean}) {
  const [zoom,setZoom]=useState(1),[miss,setMiss]=useState(false)
  const viewport=useRef<HTMLDivElement>(null),picture=useRef<HTMLDivElement>(null)
  const pointers=useRef(new Map<number,{x:number;y:number;startX:number;startY:number}>())
  const gesture=useRef({moved:false,distance:0,zoom:1})
  const zoomRef=useRef(1),lastTap=useRef(0),tapTimer=useRef<ReturnType<typeof setTimeout>|null>(null)
  useEffect(()=>()=>{if(tapTimer.current)clearTimeout(tapTimer.current)},[])
  function scale(value:number) {
    const next=Math.max(1,Math.min(3,value)),old=zoomRef.current
    const el=viewport.current
    const cx=el?(el.scrollLeft+el.clientWidth/2)/old:0,cy=el?(el.scrollTop+el.clientHeight/2)/old:0
    zoomRef.current=next;setZoom(next)
    requestAnimationFrame(()=>{if(el){el.scrollLeft=cx*next-el.clientWidth/2;el.scrollTop=cy*next-el.clientHeight/2}})
  }
  function down(e:PointerEvent<HTMLDivElement>) {
    if(e.button!==0)return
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
    if(Math.hypot(e.clientX-p.startX,e.clientY-p.startY)>8)gesture.current.moved=true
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
    const r=picture.current.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height
    if(x<0||x>1||y<0||y>1)return
    const now=Date.now()
    if(now-lastTap.current<280){
      if(tapTimer.current)clearTimeout(tapTimer.current)
      lastTap.current=0;scale(zoomRef.current>1?1:2);return
    }
    lastTap.current=now
    const candidates=scene.objects.filter(o=>!o.done||o.kind==='talk').map(o=>{
      const [a,b,w,h]=o.rect
      const dx=Math.max(a-x,0,x-a-w)*r.width,dy=Math.max(b-y,0,y-b-h)*r.height
      return {o,d:Math.hypot(dx,dy)}
    }).sort((a,b)=>a.d-b.d)
    const hit=candidates[0]?.d<=9?candidates[0].o:null
    tapTimer.current=setTimeout(()=>{
      if(hit)onObject(hit)
      else {setMiss(true);setTimeout(()=>setMiss(false),550)}
    },280)
  }
  return <div className="scene-viewer">
    <div className="scene-viewport" ref={viewport} aria-busy={busy} onPointerDown={down} onPointerMove={move} onPointerUp={up}
      onPointerCancel={e=>{pointers.current.delete(e.pointerId);gesture.current.moved=true}}>
      <div className="scene-picture" ref={picture} style={{width:zoom*100+'%'}}>
        <img src={scene.image} alt={'Иллюстрация сцены «'+scene.title+'»'} draggable={false}/>
        {scene.objects.map(o=><button key={o.id} className={'scene-hit '+(o.done&&o.kind==='pick'?'found':'')}
          style={{left:o.rect[0]*100+'%',top:o.rect[1]*100+'%',width:o.rect[2]*100+'%',height:o.rect[3]*100+'%'}}
          aria-label={'Осмотреть: '+o.label+(o.done?' · найдено':'')} disabled={busy}
          onClick={e=>{if(e.detail===0)onObject(o)}}/>)}
      </div>
    </div>
    <div className="scene-tools"><span><Scan size={16}/> Двойное касание или масштаб</span>
      <div><button aria-label="Уменьшить" disabled={zoom<=1} onClick={()=>scale(zoom-.5)}><Minus size={18}/></button>
      <b>{Math.round(zoom*100)}%</b><button aria-label="Увеличить" disabled={zoom>=3} onClick={()=>scale(zoom+.5)}><Plus size={18}/></button></div>
    </div>
    <div role="status" className="scene-feedback">{miss?'Здесь пока ничего примечательного.':''}</div>
    <details className="scene-access"><summary>Объекты сцены для клавиатуры</summary>
      <div>{scene.objects.map(o=><button key={o.id} disabled={busy} onClick={()=>onObject(o)}>{o.label}{o.done?' ✓':''}</button>)}</div>
    </details>
  </div>
}
