import { useState } from 'react'
import type { ChapterPuzzleProps } from '../../chapter-ui'
import { Frame } from './Frame'
export { Compare } from './Compare'
type ProofData = { mode:string; rows:{id:string;text:string}[]; options:string[]; image:string }

function PhotoViewer({ image }: { image: string }) {
  const [large,setLarge]=useState(false)
  return <>
    <div className="ch06-photo-window" tabIndex={large?0:undefined} aria-label="Архивная фотография">
      <img className="ch06-photo" src={image} alt="Полотно в старой деревянной раме с металлической меткой"
        style={{width:large?'200%':'100%',maxWidth:'none'}}/>
    </div>
    <button type="button" className="ch06-photo-zoom" onClick={()=>setLarge(v=>!v)} aria-pressed={large}>
      {large?'Показать снимок целиком':'Увеличить снимок'}
    </button>
  </>
}

export function Proof(props: ChapterPuzzleProps) {
  const { puzzle, busy, onSolve, onEdit }=props
  const data=puzzle.data as unknown as ProofData
  const [checked,setChecked]=useState<string[]>([])
  const [choice,setChoice]=useState('')
  const [record,setRecord]=useState('')
  if (data.mode==='frame') return <Frame {...props}/>
  const proof=data.mode==='proof'
  function toggle(id: string) {
    setChecked(c=>c.includes(id)?c.filter(v=>v!==id):[...c,id]); onEdit()
  }
  return <section className="ch06-puzzle">
    <p>{puzzle.prompt}</p>
    {proof&&<PhotoViewer image={data.image}/>}
    <fieldset><legend>{proof?'Отметь каждый сверенный источник':'Выбери запись о работе'}</legend>
      {data.rows.map(r=><label key={r.id} className="ch06-option">
        <input type={proof?'checkbox':'radio'} name={puzzle.id+'-record'}
          checked={proof?checked.includes(r.id):record===r.id}
          onChange={()=>{if(proof)toggle(r.id);else {setRecord(r.id);onEdit()}}}/>{r.text}
      </label>)}
    </fieldset>
    <fieldset><legend>{proof?'Вывод':'Вид работы'}</legend>
      {data.options.map((o)=><label className="ch06-option" key={o}>
        <input type="radio" name={puzzle.id+'-choice'} checked={choice===o}
          onChange={()=>{setChoice(o);onEdit()}}/>{o}
      </label>)}
    </fieldset>
    <button type="button" className="game-action" disabled={busy||!choice||(proof?checked.length===0:!record)}
      onClick={()=>onSolve(proof?[...data.rows.filter(r=>checked.includes(r.id)).map(r=>r.id),
        ['title','same','replaced','unknown'][data.options.indexOf(choice)]]:[record,['replacement','move','owner'][data.options.indexOf(choice)]])}>
      Проверить вывод</button>
  </section>
}
