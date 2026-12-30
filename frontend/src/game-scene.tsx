import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import type { GameObject, GameState, Rect } from './game-types'

const whole:Rect=[0,0,1,1]
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v))
export type Camera={x:number;y:number;zoom:number}
type Point={x:number;y:number}
type Pointer=Point&{sx:number;sy:number;object?:string}
type Pinch={distance:number;zoom:number;anchor:Point}

export function SceneCrop({image,rect=whole,label}:{image:string;rect?:Rect;label:string}) {
  const [x,y,w,h]=rect
  const [ratio,setRatio]=useState(1.5)
  return <div className="scene-crop" style={{aspectRatio:String(ratio*w/h)}}>
    <img src={image} alt={label} draggable={false} style={{
      width:100/w+'%',height:100/h+'%',left:-100*x/w+'%',top:-100*y/h+'%'
    }} onLoad={e=>{const i=e.currentTarget;if(i.naturalHeight)setRatio(i.naturalWidth/i.naturalHeight)}}/>
  </div>
}

export function detailRect(rect:Rect,scale=2.2):Rect {
  const [x,y,w,h]=rect
  const width=Math.min(1,Math.max(w*scale,.22)),height=Math.min(1,Math.max(h*scale,.18))
  return [clamp(x+w/2-width/2,0,1-width),clamp(y+h/2-height/2,0,1-height),width,height]
}

export function portraitRect(rect:Rect):Rect {
  const [x,y,w,h]=rect,width=.42,height=.42
  return [clamp(x+w/2-width/2,0,1-width),clamp(y+h/2-height/2,0,1-height),width,height]
}

export function SceneViewer({scene,focus,guideTarget,nextTarget,onObject,busy,onPan}:{scene:GameState['scene'];focus:string|null;
  guideTarget:string|null;nextTarget:string|null;onObject:(o:GameObject)=>void;busy:boolean;onPan:()=>void}) {
  const [camera,setCamera]=useState<Camera>({x:.5,y:.5,zoom:1})
  const cameraRef=useRef(camera)
  const [ratio,setRatio]=useState(1.5),[size,setSize]=useState(()=>({w:window.innerWidth,h:window.innerHeight}))
  const [loadedImage,setLoadedImage]=useState('')
  const [failedImage,setFailedImage]=useState(''),[imageAttempt,setImageAttempt]=useState(0)
  const [miss,setMiss]=useState(false)
  const viewport=useRef<HTMLDivElement>(null),stage=useRef<HTMLDivElement>(null)
  const pointers=useRef(new Map<number,Pointer>())
  const moved=useRef(false),pinch=useRef<Pinch|null>(null)
  const pending=useRef<{point:Point;object?:string;time:number;timer:ReturnType<typeof setTimeout>}|null>(null)
  const missTimer=useRef<ReturnType<typeof setTimeout>|null>(null)
  const focused=scene.objects.find(o=>o.id===focus&&o.kind==='focus')
  const upright=size.w<=1000&&size.h>size.w
  const portrait=!!scene.portrait_image&&!focus&&upright
  const portraitFocus=!!focused?.portrait_focus_image&&upright
  const separate=!!focused?.focus_image||portraitFocus
  const image=(portraitFocus?focused!.portrait_focus_image:focused?.focus_image)||(portrait?scene.portrait_image!:scene.image)
  const crop=separate||portrait?whole:focused?.focus_rect||whole
  const [cx,cy,cw,ch]=crop
  const visible=scene.objects.filter(o=>(focus?o.parent===focus:!o.parent)
    &&(!o.done||['talk','focus','travel'].includes(o.kind))
    &&!(upright?o.portrait_hud:o.landscape_hud))
  const rectFor=(o:GameObject)=>portraitFocus?(o.portrait_view_rect||o.view_rect||o.rect):separate?(o.view_rect||o.rect):portrait?(o.portrait_rect||o.rect):o.rect
  const visibleTarget=(id:string|null)=>{
    const target=scene.objects.find(o=>o.id===id)
    return target&&(target.parent===(focus||'')?target:
      !focus&&target.parent?visible.find(o=>o.id===target.parent):undefined)
  }
  const mark=visibleTarget(guideTarget),next=visibleTarget(nextTarget)

  // Fill the viewport as far as the visible objects allow. Any remaining
  // space uses the same scene as a soft background.
  const aspect=(portrait||portraitFocus?2/3:separate?1.5:ratio)*cw/ch
  const stageWidth=Math.max(1,size.w),stageHeight=Math.max(1,size.h)
  const frame=portrait?scene.portrait_frame:scene.frame
  const bounds=frame&&!focus?[[
    frame[0],frame[1],frame[0]+frame[2],frame[1]+frame[3]
  ]]:visible.map(o=>{
    const [x,y,w,h]=rectFor(o)
    return [clamp((x-cx)/cw,0,1),clamp((y-cy)/ch,0,1),
      clamp((x+w-cx)/cw,0,1),clamp((y+h-cy)/ch,0,1)]
  }).filter(([x,y,r,b])=>r>x&&b>y)
  const minX=bounds.length?Math.min(...bounds.map(b=>b[0])):0
  const minY=bounds.length?Math.min(...bounds.map(b=>b[1])):0
  const maxX=bounds.length?Math.max(...bounds.map(b=>b[2])):1
  const maxY=bounds.length?Math.max(...bounds.map(b=>b[3])):1
  const coverWidth=Math.max(stageWidth,stageHeight*aspect)
  const baseWidth=Math.min(coverWidth,stageWidth/Math.max(.01,maxX-minX),
    stageHeight*aspect/Math.max(.01,maxY-minY))
  const baseHeight=baseWidth/aspect
  const baseLeft=baseWidth<=stageWidth?(stageWidth-baseWidth)/2:
    clamp((stageWidth-baseWidth)/2,-minX*baseWidth,stageWidth-maxX*baseWidth)
  const baseTop=baseHeight<=stageHeight?(stageHeight-baseHeight)/2:
    clamp((stageHeight-baseHeight)/2,-minY*baseHeight,stageHeight-maxY*baseHeight)
  function geometry(c:Camera) {
    if(c.zoom===1)return {w:baseWidth,h:baseHeight,l:baseLeft,t:baseTop}
    const w=baseWidth*c.zoom,h=baseHeight*c.zoom
    const l=w<=stageWidth?(stageWidth-w)/2:clamp(stageWidth/2-c.x*w,stageWidth-w,0)
    const t=h<=stageHeight?(stageHeight-h)/2:clamp(stageHeight/2-c.y*h,stageHeight-h,0)
    return {w,h,l,t}
  }
  const {w:width,h:height,l:left,t:top}=geometry(camera)

  function update(next:Camera) {
    const zoom=clamp(next.zoom,1,3)
    const value=zoom===1?{x:.5,y:.5,zoom}:{
      x:baseWidth*zoom<=stageWidth ? .5 : clamp(next.x,stageWidth/(2*baseWidth*zoom),1-stageWidth/(2*baseWidth*zoom)),
      y:baseHeight*zoom<=stageHeight ? .5 : clamp(next.y,stageHeight/(2*baseHeight*zoom),1-stageHeight/(2*baseHeight*zoom)),zoom
    }
    cameraRef.current=value;setCamera(value)
  }
  function local(x:number,y:number):Point {
    const r=stage.current!.getBoundingClientRect()
    return {x:x-r.left,y:y-r.top}
  }
  function contentAt(p:Point):Point {
    const g=geometry(cameraRef.current)
    return {x:(p.x-g.l)/g.w,y:(p.y-g.t)/g.h}
  }
  function zoomAt(zoom:number,anchor:Point,content:Point) {
    const z=clamp(zoom,1,3),w=baseWidth*z,h=baseHeight*z
    const l=w<=stageWidth?(stageWidth-w)/2:clamp(anchor.x-content.x*w,stageWidth-w,0)
    const t=h<=stageHeight?(stageHeight-h)/2:clamp(anchor.y-content.y*h,stageHeight-h,0)
    update({zoom:z,x:(stageWidth/2-l)/w,y:(stageHeight/2-t)/h})
  }
  function cancelTap() {
    if(pending.current){clearTimeout(pending.current.timer);pending.current=null}
  }
  useLayoutEffect(()=>{
    const el=viewport.current;if(!el)return
    // Measure before the first paint. The portrait HUD can make the scene
    // smaller than the window, including immediately after a scene change.
    const measure=(w:number,h:number)=>setSize(old=>old.w===w&&old.h===h?old:{w,h})
    const rect=el.getBoundingClientRect();measure(rect.width,rect.height)
    const observer=new ResizeObserver(([e])=>measure(e.contentRect.width,e.contentRect.height))
    observer.observe(el);return()=>observer.disconnect()
  },[])
  useEffect(()=>()=>{cancelTap();if(missTimer.current)clearTimeout(missTimer.current)},[])

  function down(e:PointerEvent<HTMLDivElement>) {
    if(e.button!==0||busy||loadedImage!==image)return
    e.currentTarget.setPointerCapture(e.pointerId)
    const object=(e.target as HTMLElement).closest<HTMLElement>('[data-scene-object]')?.dataset.sceneObject
    pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,object})
    if(pointers.current.size===1){moved.current=false;pinch.current=null}
    if(pointers.current.size===2){
      const [a,b]=Array.from(pointers.current.values())
      const midpoint=local((a.x+b.x)/2,(a.y+b.y)/2)
      pinch.current={distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),zoom:cameraRef.current.zoom,anchor:contentAt(midpoint)}
      moved.current=true;cancelTap()
    }
  }
  function move(e:PointerEvent<HTMLDivElement>) {
    const p=pointers.current.get(e.pointerId);if(!p)return
    const dx=e.clientX-p.x,dy=e.clientY-p.y
    if(Math.hypot(e.clientX-p.sx,e.clientY-p.sy)>8){moved.current=true;cancelTap()}
    p.x=e.clientX;p.y=e.clientY
    const c=cameraRef.current
    if(pointers.current.size===2&&pinch.current){
      const [a,b]=Array.from(pointers.current.values()),g=pinch.current
      zoomAt(g.zoom*Math.hypot(a.x-b.x,a.y-b.y)/g.distance,
        local((a.x+b.x)/2,(a.y+b.y)/2),g.anchor)
    }else if(pointers.current.size===1&&moved.current&&c.zoom>1){
      const g=geometry(c)
      const l=g.w<=stageWidth?g.l:clamp(g.l+dx,stageWidth-g.w,0)
      const t=g.h<=stageHeight?g.t:clamp(g.t+dy,stageHeight-g.h,0)
      update({...c,x:(stageWidth/2-l)/g.w,y:(stageHeight/2-t)/g.h})
    }
  }
  function activate(p:Point,object?:string) {
    const g=geometry(cameraRef.current)
    const x=cx+(p.x-g.l)/g.w*cw,y=cy+(p.y-g.t)/g.h*ch
    const hit=visible.map(o=>{
      const [a,b,w,h]=rectFor(o)
      return {o,d:Math.hypot(Math.max(a-x,0,x-a-w)*g.w/cw,Math.max(b-y,0,y-b-h)*g.h/ch),
        center:Math.hypot((a+w/2-x)*g.w/cw,(b+h/2-y)*g.h/ch)}
    }).sort((a,b)=>a.d-b.d||a.center-b.center)[0]
    // The accessible hit area has a 44px minimum. Honor it when a small
    // object's artwork is farther than the scene's proximity threshold.
    const direct=visible.find(o=>o.id===object)
    if(hit&&hit.d<=12)onObject(hit.o)
    else if(direct)onObject(direct)
    else {
      setMiss(true)
      if(missTimer.current)clearTimeout(missTimer.current)
      missTimer.current=setTimeout(()=>setMiss(false),650)
    }
  }
  function up(e:PointerEvent<HTMLDivElement>) {
    if(!pointers.current.has(e.pointerId))return
    const pointer=pointers.current.get(e.pointerId)
    const tap=!moved.current&&pointers.current.size===1
    pointers.current.delete(e.pointerId)
    if(!tap){
      if(pointers.current.size===0){pinch.current=null;onPan()}
      return
    }
    const p=local(e.clientX,e.clientY),now=Date.now(),previous=pending.current
    if(previous&&now-previous.time<320&&Math.hypot(p.x-previous.point.x,p.y-previous.point.y)<32){
      cancelTap()
      zoomAt(cameraRef.current.zoom>1?1:2,p,contentAt(p))
      onPan();return
    }
    if(previous){clearTimeout(previous.timer);pending.current=null;activate(previous.point,previous.object)}
    const timer=setTimeout(()=>{pending.current=null;activate(p,pointer?.object)},320)
    pending.current={point:p,object:pointer?.object,time:now,timer}
  }
  function cancel(e:PointerEvent<HTMLDivElement>) {
    if(!pointers.current.has(e.pointerId))return
    pointers.current.delete(e.pointerId);moved.current=true
    if(!pointers.current.size)pinch.current=null
  }

  return <div className="scene-viewer" ref={viewport} aria-label={'Сцена: '+scene.title} aria-busy={busy||(loadedImage!==image&&failedImage!==image)}>
    <div className="scene-atmosphere" aria-hidden="true" style={{backgroundImage:'url("'+image+'")'}}/>
    <div className="scene-stage" ref={stage} style={{width:stageWidth,height:stageHeight}}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}
      onLostPointerCapture={cancel}>
      <div className="scene-picture" style={{width,height,left,top}}>
        <img key={image+':'+imageAttempt} src={imageAttempt?image+(image.includes('?')?'&':'?')+'retry='+imageAttempt:image}
          alt={'Иллюстрация сцены «'+(focused?.label||scene.title)+'»'} draggable={false}
          onError={()=>setFailedImage(image)}
          onLoad={e=>{const i=e.currentTarget;if(i.naturalHeight)setRatio(i.naturalWidth/i.naturalHeight);setFailedImage('');setLoadedImage(image)}}
          style={{width:100/cw+'%',height:100/ch+'%',left:-100*cx/cw+'%',top:-100*cy/ch+'%'}}/>
        {frame&&!focus&&scene.objects.filter(o=>o.done&&['inspect','pick','puzzle'].includes(o.kind)
          &&o.show_found!==false).map(o=>{
          const [x,y,w,h]=rectFor(o)
          return <span key={o.id} className="scene-found-mark" aria-hidden="true"
            style={{left:(x+w)*100+'%',top:(y+h*.2)*100+'%'}}>✓</span>
        })}
        {visible.map(o=>{
          const [x,y,w,h]=rectFor(o)
          const x0=Math.max(0,left),x1=Math.min(stageWidth,left+width)
          const y0=Math.max(0,top),y1=Math.min(stageHeight,top+height)
          const hitWidth=Math.min(x1-x0,Math.max(44,w/cw*width))
          const hitHeight=Math.min(y1-y0,Math.max(44,h/ch*height))
          const hitX=clamp(left+(x+w/2-cx)/cw*width,x0+hitWidth/2,x1-hitWidth/2)-left
          const hitY=clamp(top+(y+h/2-cy)/ch*height,y0+hitHeight/2,y1-hitHeight/2)-top
          return <button key={o.id} className="scene-hit" data-scene-object={o.id} disabled={busy||loadedImage!==image} aria-label={'Осмотреть: '+o.label}
            data-guide-target={mark?.id===o.id?'true':undefined}
            data-next-object={next?.id===o.id?'true':undefined}
            style={{left:hitX,top:hitY,width:hitWidth,height:hitHeight}}
            onClick={e=>{if(e.detail===0)onObject(o)}}><span>{o.label}</span></button>
        })}
      </div>
    </div>
    {failedImage===image&&<div className="scene-load-error" role="alert">
      Не удалось загрузить сцену. <button className="game-plain" onClick={()=>{setFailedImage('');setLoadedImage('');setImageAttempt(n=>n+1)}}>Повторить</button>
    </div>}
    {miss&&<span className="scene-miss" role="status">Здесь ничего примечательного</span>}
  </div>
}
