import { useEffect, useState } from 'react'
import { api, post, key } from './api'
import { Modal } from './components'
import type { Spin, Wheel } from './types'

export function WheelDisc({rotation=0,small=false,count=6,labels=[]}:{rotation?:number;small?:boolean;count?:number;labels?:string[]}) {
  const colors=['#a74470','#e9a1b7','#794263','#f4ce91','#b96488','#e5b7cd']
  const point=(a:number,r:number)=>[100+r*Math.sin(a*Math.PI/180),100-r*Math.cos(a*Math.PI/180)]
  const n=Math.max(2,count), angle=360/n
  return <div className={'disc-wrap '+(small?'small':'')}><span className="pointer"/><svg viewBox="0 0 200 200" style={{transform:'rotate('+rotation+'deg)'}} aria-hidden="true">
    {Array.from({length:n},(_,i)=>{const c=colors[i%colors.length],a=point(i*angle,88),b=point((i+1)*angle,88),m=point(i*angle+angle/2,59);return <g key={i}><path d={`M100 100 L${a[0]} ${a[1]} A88 88 0 0 1 ${b[0]} ${b[1]}Z`} fill={c} stroke="#f8dab0" strokeWidth="1.2"/>{!small&&labels[i]&&n<=8?<text x={m[0]} y={m[1]} textAnchor="middle" dominantBaseline="middle" transform={`rotate(${i*angle+angle/2} ${m[0]} ${m[1]})`} fontSize="7.5" fontWeight="700" fill={i%colors.length===0||i%colors.length===2||i%colors.length===4?'#fff5e8':'#40233a'}>{labels[i].length>12?labels[i].slice(0,11)+'…':labels[i]}</text>:<path d={`M${m[0]} ${m[1]-7} l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2Z`} fill="#fff1d3" opacity=".9"/>}</g>})}
    <circle cx="100" cy="100" r="92" fill="none" stroke="#b37c48" strokeWidth="7"/><circle cx="100" cy="100" r="94" fill="none" stroke="#f5d69c" strokeWidth="2"/>
    {Array.from({length:24},(_,i)=>{const p=point(i*15,92);return <circle key={i} cx={p[0]} cy={p[1]} r="1.6" fill="#fff0b5"/>})}
    <circle cx="100" cy="100" r="17" fill="#eac783" stroke="#a77743" strokeWidth="2"/><path d="M100 108s-10-6-10-12c0-6 7-7 10-1 3-6 10-5 10 1 0 6-10 12-10 12" fill="#873858"/>
  </svg></div>
}
export function WheelPage({refresh,userId}:{refresh:()=>void;userId:number}) {
  const [data,setData]=useState<Wheel|null>(null),[error,setError]=useState(''),[rotation,setRotation]=useState(0),[busy,setBusy]=useState(false),[result,setResult]=useState<Spin|null>(null),[clock,setClock]=useState(Date.now())
  useEffect(()=>{api<Wheel>('/wheel').then(setData).catch(e=>setError(e.message));const t=setInterval(()=>setClock(Date.now()),1000);return()=>clearInterval(t)},[])
  const remaining=data?.next_at?Math.max(0,Math.ceil((new Date(data.next_at).getTime()-clock)/1000)):0
  const storageKey='lavzon:spin:v1:'+userId
  const [pendingKey,setPendingKey]=useState(()=>sessionStorage.getItem(storageKey)||'')
  async function spin() {
    if(busy)return
    const requestKey=pendingKey||key();sessionStorage.setItem(storageKey,requestKey);setPendingKey(requestKey);setBusy(true);setError('')
    try {
      const r=await post<Spin & {prize_id:number}>('/wheel/spin',{key:requestKey})
      const i=Math.max(0,data?.prizes.findIndex(p=>p.id===r.prize_id)??0)
      const angle=360/Math.max(2,data?.prizes.length??6)
      setRotation(v=>v+1800+((360-(i*angle+angle/2)-(v%360)+360)%360))
      setTimeout(()=>{setResult(r);setBusy(false);sessionStorage.removeItem(storageKey);setPendingKey('');api<Wheel>('/wheel').then(setData).catch(e=>setError(e.message));refresh()},matchMedia('(prefers-reduced-motion: reduce)').matches?100:4200)
    } catch(e) {setError((e as Error).message);setBusy(false)}
  }
  return <section className="wheel-embedded" id="wheel" aria-labelledby="wheel-title">
    <div className="wheel-stage"><WheelDisc rotation={rotation} count={data?.prizes.length||6}/><div className="wheel-controls"><h2 id="wheel-title">Колесо фортуны</h2><p>Каждые 24 часа тебя ждёт новый сюрприз.</p>
      {remaining>0 && <p className="wheel-countdown">До вращения { [Math.floor(remaining/3600),Math.floor(remaining/60)%60,remaining%60].map(n=>String(n).padStart(2,'0')).join(':')}</p>}
      <button className="primary" disabled={!data||busy||(remaining>0&&!pendingKey)} onClick={spin}>{busy?'Колесо вращается':pendingKey?'Проверить результат':'Крутить колесо'}</button>
      {error && <p role="alert" className="error">{error}</p>}</div></div>
    {result && <Modal title="Твой сюрприз" onClose={()=>setResult(null)}><div className="result-celebrate" aria-hidden="true">{Array.from({length:12},(_,i)=><i key={i} style={{'--i':i} as React.CSSProperties}>✦</i>)}♡</div><h3>{result.name}</h3><p>{result.description}</p><button className="primary" onClick={()=>setResult(null)}>Готово</button></Modal>}
  </section>
}
