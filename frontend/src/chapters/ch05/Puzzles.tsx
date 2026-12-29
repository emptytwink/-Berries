import { useMemo, useRef, useState, type PointerEvent } from 'react'
import type { ChapterPuzzleProps } from '../../chapter-ui'

type Doc = {id:string; number:string; date:string; title:string; author:string; section:string; receipt:string; recipient:string; signature:string}
type Docs = {mode:'ledger'|'issue'|'signature'|'similar'; reference:Doc; records:Doc[]; receipts:Doc[]; conclusions:string[]}
const labels:Record<string,string> = {number:'Номер',date:'Дата',title:'Название',author:'Художник',section:'Секция',receipt:'Квитанция',recipient:'Получатель'}
const value = (d:Doc,k:string) => d[k as keyof Doc]

function Paper({doc, receipt=false, compact=false}:{doc:Doc;receipt?:boolean;compact?:boolean}) {
  return <article className="port-paper">
    <header>{compact?(receipt?doc.receipt:'№ '+doc.number):(receipt?'Квитанция':'Отправление')+' № '+doc.number}
      <small>{compact?doc.date:'Порт Бельмора · '+doc.date}</small></header>
    {!compact&&<><strong>«{doc.title}»</strong>
      <p>{doc.author} · Секция {doc.section}</p><p>Документы: {doc.receipt}</p></>}
    {doc.recipient&&<p>Получатель · {doc.recipient}</p>}
    {doc.signature&&<p className="port-signature" data-hand={doc.number} aria-label={'Подпись: '+doc.signature}>{doc.signature}</p>}
  </article>
}

function PaintingCard({doc}:{doc:Doc}) {
  const morning=doc.number==='74'
  return <article className="port-painting">
    <svg viewBox="0 0 160 72" role="img" aria-label={morning?'Утренний порт':'Бухта в вечернем свете'}>
      <rect width="160" height="72" fill={morning?'#d8c99e':'#c68970'}/>
      <circle cx={morning?38:123} cy="23" r="10" fill="#f3d9a2"/>
      <path d="M0 43 23 25 43 39 67 22 89 40 112 32 160 45V72H0Z" fill={morning?'#728c86':'#675f73'}/>
      <path d="M0 45Q45 40 80 46T160 43V72H0Z" fill={morning?'#7eabb0':'#526c83'}/>
      <path d="M0 55h45m18 7h43m-5-11h47" stroke="#e5c494" strokeWidth="2" opacity=".8"/>
    </svg>
    <b>Карточка картины</b><span>«{doc.title}» · {doc.author}</span>
  </article>
}

export function Documents({puzzle,busy,onSolve,onEdit}:ChapterPuzzleProps) {
  const data=puzzle.data as unknown as Docs
  const [page,setPage]=useState(0),[selected,setSelected]=useState(''),[receipt,setReceipt]=useState('')
  const [fields,setFields]=useState<string[]>([]),[person,setPerson]=useState(''),[conclusion,setConclusion]=useState('')
  const [error,setError]=useState('')
  const pages=Math.ceil(data.records.length/3)
  const record=data.records.find(d=>d.id===selected)
  const required=data.mode==='similar'?['number','title','author','section']:data.mode==='issue'?['number','date','receipt']:['number','date','title']
  function edit(){setError('');onEdit()}
  function choose(id:string){setSelected(id);setFields([]);setPerson('');edit()}
  function check(){
    if(!record)return
    const ref=data.reference
    if(data.mode==='signature'){
      const r=data.receipts.find(d=>d.id===receipt)
      if(!r)return
      for(const k of ['number','date','recipient','receipt']){
        if(value(record,k)!==value(r,k)){setError('Не совпадает признак «'+labels[k]+'» у записи и квитанции.');return}
      }
      if(record.number!==ref.number){setError('Эти документы относятся к другому отправлению. Сверь номер с описью.');return}
      if(conclusion!=='0'){setError('Документы подтверждают участие в оформлении. Для вывода о вине нужны другие сведения.');return}
      onSolve([selected,receipt,conclusion]);return
    }
    if(data.mode==='similar'){
      if(record.number!=='74'){setError('Открой бирку 74.');return}
      onSolve([selected,...fields]);return
    }
    for(const k of (data.mode==='issue'?['number','date','receipt']:['number','date','title'])){
      if(value(record,k)!==value(ref,k)){setError('Не совпадает признак «'+labels[k]+'». Сверь запись с копией описи.');return}
    }
    if(data.mode==='issue'){
      if(person!==record.recipient){setError('Имя получателя отличается от записи выдачи.');return}
      onSolve([selected,'number','date','receipt',person])
    }else onSolve([selected,...fields])
  }
  return <section className="port-docs">
    <p>{puzzle.prompt}</p>
    <details open className="port-reference"><summary>Копия описи</summary><Paper doc={data.reference}/>
      {data.mode==='similar'&&<PaintingCard doc={data.reference}/>}</details>
    <div className="port-book">
      <header>{data.mode==='similar'?'Бирка груза':data.mode==='signature'?'Журнал выдачи':'Складской журнал'} <small>Страница {page+1} из {pages}</small></header>
      {data.records.slice(page*3,page*3+3).map(d=><button type="button" className="port-entry" key={d.id}
        aria-pressed={selected===d.id} onClick={()=>choose(d.id)}>
        <b>№ {d.number} · {d.title}</b><span>{d.date} · {d.author} · {d.section}</span>
      </button>)}
      <nav aria-label="Страницы журнала">
        <button type="button" disabled={!page} onClick={()=>setPage(page-1)}>← Назад</button>
        <button type="button" disabled={page+1>=pages} onClick={()=>setPage(page+1)}>Далее →</button>
      </nav>
    </div>
    {record&&data.mode!=='signature'&&<>
      {data.mode==='similar'&&<p className="port-caption">Бирка ящика</p>}
      <Paper doc={record}/>
      {data.mode==='similar'&&<PaintingCard doc={record}/>}
    </>}
    {record&&data.mode!=='signature'&&<fieldset>
      <legend>{data.mode==='similar'?'Какие признаки отличаются от описи?':'Отметь совпадающие признаки'}</legend>
      {required.map(k=><label key={k}><input type="checkbox" checked={fields.includes(k)}
        onChange={e=>{setFields(e.target.checked?[...fields,k]:fields.filter(f=>f!==k));edit()}}/>{labels[k]}</label>)}
    </fieldset>}
    {record&&data.mode==='issue'&&<fieldset><legend>Кому выдали документы?</legend>
      {data.records.map(d=><label key={d.id}><input type="radio" name="recipient" checked={person===d.recipient}
        onChange={()=>{setPerson(d.recipient);edit()}}/>{d.recipient}</label>)}
    </fieldset>}
    {data.mode==='signature'&&<>
      <div className="port-book"><header>Квитанции</header>
        {data.receipts.map(d=><button type="button" key={d.id} className="port-entry" aria-pressed={receipt===d.id}
          onClick={()=>{setReceipt(d.id);edit()}}>Квитанция {d.receipt} · {d.date}</button>)}
      </div>
      {(record||receipt)&&<div className="port-pair">
        {record&&<div><p className="port-caption">Запись выдачи</p><Paper doc={record} compact/></div>}
        {receipt&&<div><p className="port-caption">Квитанция</p><Paper doc={data.receipts.find(d=>d.id===receipt)!} receipt compact/></div>}
      </div>}
      {record&&receipt&&<fieldset><legend>Какой вывод следует из документов?</legend>
        {data.conclusions.map((c,i)=><label key={c}><input type="radio" name="conclusion" checked={conclusion===String(i)}
          onChange={()=>{setConclusion(String(i));edit()}}/>{c}</label>)}
      </fieldset>}
    </>}
    {error&&<p role="status" className="port-feedback">{error}</p>}
    <button type="button" className="game-action" disabled={busy||!record||
      (data.mode==='signature'? !receipt||!conclusion : fields.length!==required.length||(data.mode==='issue'&&!person))}
      onClick={check}>Проверить документы</button>
  </section>
}

type Piece = {id:string;axis:'h'|'v';length:number;x:number;y:number}
type Board = {size:number;pieces:Piece[];target:string}
type Pos = number[]
const start=(b:Board)=>b.pieces.map(p=>p.axis==='h'?p.x:p.y)
function area(p:Piece,n:number):[number,number][] {
  return Array.from({length:p.length},(_,i)=>p.axis==='h'?[n+i,p.y]:[p.x,n+i])
}
function valid(b:Board,s:Pos) {
  const used=new Set<string>()
  for(let i=0;i<s.length;i++)for(const [x,y] of area(b.pieces[i],s[i])){
    const k=x+','+y
    if(x<0||y<0||x>=b.size||y>=b.size||used.has(k))return false
    used.add(k)
  }
  return true
}
function advance(b:Board,s:Pos,i:number,n:number):Pos|null {
  if(n===s[i]||n<0||n>=b.size)return null
  const step=n>s[i]?1:-1
  for(let v=s[i]+step;v!==n+step;v+=step){
    const next=[...s];next[i]=v
    if(!valid(b,next))return null
  }
  const next=[...s];next[i]=n;return next
}
function solved(b:Board,s:Pos) {
  const i=b.pieces.findIndex(p=>p.id===b.target)
  return i>=0&&s[i]+b.pieces[i].length===b.size
}
function hint(b:Board,s:Pos):string {
  const queue:{s:Pos;first:string}[]=[{s,first:''}],seen=new Set([s.join(',')])
  for(let q=0;q<queue.length;q++){
    const cur=queue[q]
    if(solved(b,cur.s))return cur.first
    for(let i=0;i<s.length;i++)for(let n=0;n<b.size;n++){
      const next=advance(b,cur.s,i,n)
      if(!next||seen.has(next.join(',')))continue
      seen.add(next.join(','));queue.push({s:next,first:cur.first||b.pieces[i].id+':'+n})
    }
  }
  return ''
}

export function CargoGrid({puzzle,busy,onSolve,onEdit}:ChapterPuzzleProps) {
  const levels=(puzzle.data as unknown as {levels:Board[]}).levels
  const [level,setLevel]=useState(0),[state,setState]=useState(()=>start(levels[0]))
  const [history,setHistory]=useState<string[]>([]),[past,setPast]=useState<string[][]>([])
  const [selected,setSelected]=useState<number|null>(null),[preview,setPreview]=useState<Pos|null>(null)
  const [notice,setNotice]=useState('')
  const board=levels[level], boardRef=useRef<HTMLDivElement>(null)
  const drag=useRef<{i:number;x:number;y:number;position:number;moved:boolean}|null>(null)
  const positions=useMemo(()=>selected===null?[]:Array.from({length:board.size},(_,n)=>n)
    .filter(n=>!!advance(board,state,selected,n)),[board,state,selected])
  function commit(i:number,n:number){
    const next=advance(board,state,i,n)
    if(!next)return
    setState(next);setHistory(h=>[...h,board.pieces[i].id+':'+n]);setNotice('');onEdit()
  }
  function down(e:PointerEvent<HTMLButtonElement>,i:number){
    if(busy||e.button!==0)return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current={i,x:e.clientX,y:e.clientY,position:state[i],moved:false}
    setSelected(i);setNotice('')
  }
  function dragPosition(e:PointerEvent<HTMLButtonElement>):Pos|null {
    const d=drag.current,el=boardRef.current;if(!d||!el)return null
    const p=board.pieces[d.i],delta=p.axis==='h'?e.clientX-d.x:e.clientY-d.y
    if(Math.abs(delta)>6)d.moved=true
    if(!d.moved)return null
    const cell=el.getBoundingClientRect().width/board.size
    const target=Math.round(d.position+delta/cell)
    let n=d.position
    const step=target>n?1:-1
    while(n!==target&&advance(board,state,d.i,n+step))n+=step
    const next=[...state];next[d.i]=n;return next
  }
  function moving(e:PointerEvent<HTMLButtonElement>){
    const next=dragPosition(e)
    if(next)setPreview(next)
  }
  function up(e:PointerEvent<HTMLButtonElement>){
    const d=drag.current,next=dragPosition(e)
    drag.current=null
    if(d&&next)commit(d.i,next[d.i])
    setPreview(null)
  }
  function undo(){
    if(!history.length)return
    const next=start(board)
    for(const entry of history.slice(0,-1)){
      const [name,n]=entry.split(':');next[board.pieces.findIndex(p=>p.id===name)]=Number(n)
    }
    setState(next);setHistory(h=>h.slice(0,-1));setNotice('Ход отменён.');setSelected(null);onEdit()
  }
  function reset(){setState(start(board));setHistory([]);setSelected(null);setNotice('Участок сброшен.');onEdit()}
  function nextLevel(){
    if(level===levels.length-1){onSolve([...past,history].flatMap((g,i)=>i?['|',...g]:g));return}
    setPast(p=>[...p,history]);setLevel(level+1);setState(start(levels[level+1]))
    setHistory([]);setSelected(null);setNotice('');onEdit()
  }
  const display=preview||state
  return <section className="port-cargo">
    <p>{puzzle.prompt}</p><p className="port-caption">Участок {level+1} из {levels.length} · Ходов {history.length}</p>
    <div className={'port-grid'+(preview?' dragging':'')} ref={boardRef} style={{'--size':board.size} as React.CSSProperties}>
      <span className="port-exit">Выход →</span>
      {board.pieces.map((p,i)=>{
        const x=p.axis==='h'?display[i]:p.x,y=p.axis==='v'?display[i]:p.y
        return <button type="button" key={p.id} className={'port-crate '+(p.id===board.target?'target ':'')+(selected===i?'selected':'')}
          aria-label={'Ящик '+p.id+', '+(p.axis==='h'?'горизонтально':'вертикально')} aria-pressed={selected===i}
          style={{left:x*100/board.size+'%',top:y*100/board.size+'%',
            width:(p.axis==='h'?p.length:1)*100/board.size+'%',height:(p.axis==='v'?p.length:1)*100/board.size+'%'}}
          onPointerDown={e=>down(e,i)} onPointerMove={moving} onPointerUp={up}
          onPointerCancel={()=>{drag.current=null;setPreview(null)}}
          onClick={e=>{if(e.detail===0)setSelected(i)}}>
          <span>{p.id}</span><small>{p.axis==='h'?'↔':'↕'}</small>
        </button>
      })}
    </div>
    <p className="port-caption" aria-live="polite">{preview&&selected!==null?'Ящик '+board.pieces[selected].id+' · позиция '+(preview[selected]+1):
      selected!==null?'Выбран ящик '+board.pieces[selected].id+'. Выбери позицию или перетащи.':'Выбери ящик и направление движения.'}</p>
    {selected!==null&&<div className="port-positions" aria-label="Допустимые позиции">
      {positions.length?positions.map(n=><button type="button" key={n} onClick={()=>commit(selected,n)}>
        {board.pieces[selected].axis==='v'?(n<state[selected]?'↑ Вверх ':'↓ Вниз '):(n<state[selected]?'← ':'→ ')}Позиция {n+1}
      </button>):<span>Движение заблокировано.</span>}
    </div>}
    <div className="port-tools">
      <button type="button" disabled={!history.length} onClick={undo}>Отмена</button>
      <button type="button" onClick={reset}>Сброс</button>
      <button type="button" onClick={()=>{
        const h=hint(board,state),[id,n]=h.split(':')
        setSelected(board.pieces.findIndex(p=>p.id===id)>=0?board.pieces.findIndex(p=>p.id===id):null)
        setNotice(h?'Попробуй переместить ящик '+id+' в позицию '+(Number(n)+1)+'.':'Проход свободен.')
      }}>Подсказка</button>
    </div>
    {notice&&<p role="status">{notice}</p>}
    {solved(board,state)&&<p role="status">Проход свободен. На бирке указан номер 47.</p>}
    <button type="button" className="game-action" disabled={busy||!solved(board,state)} onClick={nextLevel}>
      {level===levels.length-1?'Завершить схему':'Следующий участок'}
    </button>
  </section>
}
