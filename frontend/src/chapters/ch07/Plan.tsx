import { useState } from 'react'
import type { ChapterPuzzleProps } from '../../chapter-ui'

const points = [
  {id:'hall',label:'Холл',x:60,y:53},
  {id:'entry',label:'Вход',x:60,y:207},
  {id:'bend',label:'За поворотом',x:150,y:179},
  {id:'front',label:'У двери галереи',x:190,y:91},
  {id:'gallery',label:'Галерея',x:285,y:86},
  {id:'niche',label:'Ниша',x:285,y:205},
]

export function Plan({busy,onSolve,onEdit}: ChapterPuzzleProps) {
  const [zoom,setZoom] = useState(false)
  const [step,setStep] = useState<'clara'|'sound'>('clara')
  const [clara,setClara] = useState('')
  const [sound,setSound] = useState('')
  const [hearing,setHearing] = useState('')
  const [sight,setSight] = useState('')
  const from = points.find(p=>p.id===clara)
  const to = points.find(p=>p.id===sound)
  function pick(id: string) {
    if (step==='clara') {setClara(id); setStep('sound')}
    else setSound(id)
    onEdit()
  }
  return <section className="ch07-puzzle">
    <p>Клара стояла за поворотом коридора. Отметь её положение и место, откуда донёсся спор. Проверь путь звука и прямую линию обзора.</p>
    <div className="ch07-actions">
      <button type="button" aria-pressed={step==='clara'} onClick={()=>setStep('clara')}>Положение Клары</button>
      <button type="button" aria-pressed={step==='sound'} onClick={()=>setStep('sound')}>Источник звука</button>
      <button type="button" onClick={()=>setZoom(v=>!v)}>{zoom?'Уменьшить план':'Приблизить план'}</button>
    </div>
    <div className="ch07-plan-window" tabIndex={0} aria-label="Прокручиваемый план виллы">
      <div className="ch07-plan" style={{width:zoom?'190%':'100%'}}>
        <svg viewBox="0 0 360 260" role="img" aria-label="План помещений с дверными проёмами и стеной за поворотом">
          <rect width="360" height="260" fill="#e7d4ae"/>
          <g fill="#f3e5c7" stroke="#745438" strokeWidth="5">
            <path d="M5 5 H115 V100 H5 Z M5 155 H115 V255 H5 Z"/>
            <path d="M125 5 H215 V73 M215 106 V255 H125 V5 M125 135 H180"/>
            <path d="M215 5 H355 V150 H215 M215 160 H355 V255 H215"/>
          </g>
          <g fill="#563d29" fontFamily="Georgia, serif" fontSize="12" textAnchor="middle">
            <text x="60" y="23">Холл</text><text x="60" y="175">Вход</text>
            <text x="165" y="23">Коридор</text><text x="285" y="23">Галерея</text>
            <text x="285" y="175">Ниша</text><text x="151" y="123" fontSize="10">Стена</text>
          </g>
          {from && to && sight && <line x1={from.x} y1={from.y} x2={to.x} y2={to.y}
            stroke={sight==='blocked'?'#9b3d2c':'#287253'} strokeWidth="3" strokeDasharray="6 4"/>}
          {from && to && hearing==='heard' && <polyline
            points={clara==='bend' && sound==='gallery'?'150,179 190,158 190,91 225,91 285,86':from.x+','+from.y+' '+to.x+','+to.y}
            fill="none" stroke="#276653" strokeWidth="3" strokeDasharray="3 4"/>}
        </svg>
        {points.map(p=><button key={p.id} type="button" className="ch07-point"
          style={{left:p.x/360*100+'%',top:p.y/260*100+'%'}}
          aria-label={'Точка: '+p.label} aria-pressed={step==='clara'?clara===p.id:sound===p.id}
          onClick={()=>pick(p.id)}>{clara===p.id?'К':sound===p.id?'З':'•'}</button>)}
      </div>
    </div>
    <p role="status">Клара · {from?.label || 'место не выбрано'} · Звук · {to?.label || 'место не выбрано'}</p>
    <label className="ch07-select">Как звук достиг Клары?
      <select value={hearing} onChange={e=>{setHearing(e.target.value);onEdit()}}>
        <option value="">Выбери вариант</option><option value="heard">Через открытый проём</option>
        <option value="silent">Звук не мог пройти</option>
      </select>
    </label>
    <label className="ch07-select">Прямая линия обзора
      <select value={sight} onChange={e=>{setSight(e.target.value);onEdit()}}>
        <option value="">Выбери вариант</option><option value="blocked">Закрыта стеной</option>
        <option value="clear">Открыта</option>
      </select>
    </label>
    <div className="ch07-actions">
      <button type="button" onClick={()=>{setClara('');setSound('');setHearing('');setSight('');setStep('clara');onEdit()}}>Сбросить</button>
      <button type="button" className="game-action" disabled={busy || !clara || !sound || !hearing || !sight}
        onClick={()=>onSolve([clara,sound,hearing,sight])}>Проверить план</button>
    </div>
  </section>
}
