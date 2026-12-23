import { useState } from 'react'
import type { GamePuzzle } from './game-types'

export function PuzzleForm({puzzle,onSolve,busy}:{puzzle:GamePuzzle;onSolve:(answer:string|string[])=>void;busy:boolean}) {
  const [slots,setSlots]=useState<(string|null)[]>(Array(puzzle.options.length).fill(null))
  const [selected,setSelected]=useState<string|null>(null)
  const [answer,setAnswer]=useState('')
  const [matches,setMatches]=useState<string[]>(puzzle.rows.map(()=>''))
  const [shift,setShift]=useState(0)
  const codeLength=puzzle.code_length||3
  function place(index:number,tile=selected) {
    if(!tile)return
    setSlots(old=>old.map((v,i)=>i===index?tile:v===tile?null:v));setSelected(null)
  }
  function digit(index:number,delta:number) {
    const digits=(answer+'0'.repeat(codeLength)).slice(0,codeLength).split('')
    digits[index]=String((Number(digits[index])+delta+10)%10);setAnswer(digits.join(''))
  }
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ'
  return <div className="game-puzzle">
    <p>{puzzle.prompt}</p>
    {puzzle.kind==='order' && <>
      <p className="game-muted">Выбери фрагмент, затем место в записке. Можно перетащить мышью.</p>
      <div className="fragment-tray">{puzzle.options.map(t=><button key={t} draggable={!slots.includes(t)}
        onDragStart={e=>e.dataTransfer.setData('text/plain',t)} disabled={slots.includes(t)}
        aria-pressed={selected===t} className={selected===t?'chosen':''} onClick={()=>setSelected(t)}>{t}</button>)}</div>
      <div className="fragment-slots">{slots.map((t,i)=><button key={i} onDragOver={e=>e.preventDefault()}
        onDrop={e=>{e.preventDefault();const v=e.dataTransfer.getData('text/plain');if(puzzle.options.includes(v))place(i,v)}}
        onClick={()=>{if(selected)place(i);else if(t){setSlots(old=>old.map((v,j)=>j===i?null:v));setSelected(t)}}}>
        {t||'Место '+(i+1)}</button>)}</div>
      <button className="game-action" disabled={busy||slots.some(v=>!v)} onClick={()=>onSolve(slots as string[])}>Проверить сборку</button>
    </>}
    {puzzle.kind==='choice' && <fieldset><legend>Твой ответ</legend>{puzzle.options.map(o=><label className="game-option" key={o}>
      <input type="radio" name={puzzle.id} checked={answer===o} onChange={()=>setAnswer(o)}/>{o}</label>)}
      <button className="game-action" disabled={busy||!answer} onClick={()=>onSolve(answer)}>Проверить</button></fieldset>}
    {puzzle.kind==='match' && <>{puzzle.rows.map((r,i)=><label className="game-field" key={r}>{r}
      <select value={matches[i]} onChange={e=>setMatches(old=>old.map((v,j)=>i===j?e.target.value:v))}>
        <option value="">Выбери запись</option>{puzzle.options.map(o=><option key={o}>{o}</option>)}</select></label>)}
      <button className="game-action" disabled={busy||matches.some(v=>!v)} onClick={()=>onSolve(matches)}>Проверить</button></>}
    {puzzle.kind==='code' && <>
      <div className="code-dials">{Array.from({length:codeLength},(_,i)=>i).map(i=><div key={i}>
        <button aria-label={'Увеличить цифру '+(i+1)} onClick={()=>digit(i,1)}>＋</button>
        <b>{(answer+'000')[i]}</b><button aria-label={'Уменьшить цифру '+(i+1)} onClick={()=>digit(i,-1)}>−</button>
      </div>)}</div>
      <label className="game-field">Код<input inputMode="numeric" pattern="[0-9]*" maxLength={codeLength} value={answer} onChange={e=>setAnswer(e.target.value.replace(/\D/g,''))}/></label>
      <button className="game-action" disabled={busy||answer.length!==codeLength} onClick={()=>onSolve(answer)}>Открыть замок</button>
    </>}
    {puzzle.kind==='cipher' && <>
      <div className="cipher-ring" style={{transform:'rotate('+shift*360/26+'deg)'}} aria-hidden="true">
        {alphabet.split('').map((l,i)=><span key={l} style={{transform:'rotate('+i*360/26+'deg) translateY(-76px)'}}>{l}</span>)}
      </div>
      <label className="game-field">Сдвиг кольца
        <input type="range" min="0" max="25" value={shift} onChange={e=>setShift(Number(e.target.value))}/></label>
      <p className="cipher-pair">Y → {alphabet[(24-shift+26)%26]}</p>
      <label className="game-field">Расшифрованное слово<input autoCapitalize="characters" spellCheck={false} value={answer} maxLength={12} onChange={e=>setAnswer(e.target.value.toUpperCase())}/></label>
      <button className="game-action" disabled={busy||!answer} onClick={()=>onSolve(answer)}>Прочитать записку</button>
    </>}
  </div>
}
