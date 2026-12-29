import { useState } from 'react'
import type { ChapterPuzzleProps } from '../../chapter-ui'

type Data = { feature:string; reference:string; images:string[]; choices:string[] }
type Art = 'a'|'b'
const arts:Art[]=['a','b']
function shuffled<T>(items:T[]):T[] {
  const out=[...items]
  for(let i=out.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[out[i],out[j]]=[out[j],out[i]]}
  return out
}
export function Compare({puzzle,busy,onSolve,onEdit}:ChapterPuzzleProps) {
  const data=puzzle.data as unknown as Data
  const [order]=useState(()=>shuffled(arts)),[choices]=useState(()=>shuffled(data.choices))
  const [current,setCurrent]=useState<Art>(()=>order[0])
  const [visited,setVisited]=useState<Art[]>(()=>[order[0]])
  const [marks,setMarks]=useState<Partial<Record<Art,string>>>({})
  const [observations,setObservations]=useState<Partial<Record<Art,string>>>({})
  const [match,setMatch]=useState<Art|''>(''),[zoom,setZoom]=useState(false)
  const whole=data.feature==='painting'
  function switchArt(a:Art){setCurrent(a);setVisited(v=>[...new Set([...v,a])]);setZoom(false);onEdit()}
  function mark(x:number,y:number){
    setMarks(m=>({...m,[current]:current+':'+Math.min(2,Math.max(0,Math.floor(x*3)))+','+Math.min(2,Math.max(0,Math.floor(y*3)))}));onEdit()
  }
  const ready=visited.length===2 && !!match && (whole||arts.every(a=>marks[a]&&observations[a]))
  const point=marks[current]?.split(':')[1].split(',').map(Number)
  return <section className="ch06-puzzle">
    <p>{puzzle.prompt}</p>
    <p className="ch06-paper">{data.reference}</p>
    <div className="ch06-switch" aria-label="Выбор полотна">
      {order.map((a,i)=><button type="button" key={a} aria-label={'Полотно '+(i?'B':'A')} aria-pressed={current===a}
        onClick={()=>switchArt(a)}>Полотно {i?'B':'A'}{marks[a]?' ✓':''}</button>)}
    </div>
    <div className="ch06-image-window" key={current}>
      <div className="ch06-image-surface" style={{width:zoom?'200%':'100%'}}>
      <img src={data.images[arts.indexOf(current)]} alt={'Полотно '+(order.indexOf(current)?'B':'A')}
        draggable={false}
        onClick={e=>{if(whole)return;const r=e.currentTarget.getBoundingClientRect()
          mark((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)}}/>
      {!whole&&<span className="ch06-mark-grid" aria-hidden="true"/>}
      {point&&!whole&&<span className="ch06-selected-point" aria-hidden="true"
        style={{left:(point[0]+.5)*100/3+'%',top:(point[1]+.5)*100/3+'%'}}>+</span>}
      </div>
    </div>
    <div className="ch06-switch"><button type="button" aria-pressed={zoom} onClick={()=>setZoom(!zoom)}>
      {zoom?'Показать целиком':'Увеличить изображение'}</button></div>
    {!whole&&<>
      <p role="status">{marks[current]?'Область отмечена.':'Отметь клетку, где виден '+
        (({lighthouse:'маяк',shore:'берег',boat:'парусник'} as Record<string,string>)[data.feature]||'нужный фрагмент')+'.'}</p>
      <details className="ch06-paper"><summary>Выбрать область кнопками</summary>
        <div className="ch06-coordinate-grid">
          {['верхняя левая','верхняя средняя','верхняя правая','средняя левая','центр','средняя правая',
            'нижняя левая','нижняя средняя','нижняя правая'].map((label,i)=><button type="button" key={label}
            onClick={()=>mark((i%3+.5)/3,(Math.floor(i/3)+.5)/3)}>{label}</button>)}
        </div>
      </details>
      <fieldset><legend>Полотно {order.indexOf(current)?'B':'A'} · что видно?</legend>
        {choices.map(c=><label className="ch06-option" key={c}><input type="radio" name={puzzle.id+'-'+current}
          checked={observations[current]===c} onChange={()=>{setObservations(o=>({...o,[current]:c}));onEdit()}}/>{c}</label>)}
      </fieldset>
    </>}
    <fieldset><legend>Какое полотно соответствует описи?</legend>
      {order.map((a,i)=><label className="ch06-option" key={a}><input type="radio" name={puzzle.id+'-match'}
        checked={match===a} onChange={()=>{setMatch(a);onEdit()}}/>Полотно {i?'B':'A'}</label>)}
    </fieldset>
    <button type="button" className="game-action" disabled={busy||!ready}
      onClick={()=>onSolve(whole?[match]:[match,marks.a!,marks.b!,observations.a!,observations.b!])}>Проверить отметку</button>
  </section>
}
