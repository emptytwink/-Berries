import { useState } from 'react'
import type { ChapterPuzzleProps } from '../../chapter-ui'

type Doc = {id:string; number:string; date:string; title:string; author:string; section:string; receipt:string; recipient:string; signature:string}
type Docs = {mode:'ledger'|'issue'|'signature'|'similar'; reference:Doc; records:Doc[]; receipts:Doc[]; conclusions:string[]}
const labels:Record<string,string> = {number:'Номер',date:'Дата',title:'Название',author:'Художник',section:'Секция',receipt:'Квитанция'}
const traits:Record<string,string[]> = {
  'Henri Delorme':['right','wide','long'], 'J. Moreau':['left','narrow','none'],
  'L. Vallier':['right','narrow','short'], 'P. Morin':['upright','wide','none'],
  'L. Renaud':['left','wide','short'], 'M. Vallier':['upright','narrow','long'],
  'J. Faure':['left','narrow','short'], 'P. Moreau':['right','wide','none'],
}
const featureNames = ['Наклон', 'Петля', 'Подчёркивание']
const traitNames:Record<string,string> = {right:'вправо',left:'влево',upright:'прямой',wide:'широкая',narrow:'узкая',long:'длинное',short:'короткое',none:'нет'}

function Signature({name}:{name:string}) {
  const [slant,loop,line]=traits[name]||[]
  const description=[slant,loop,line].map(v=>traitNames[v]).join(' · ')
  return <div className="port-ink">
    <svg viewBox="0 0 160 48" role="img" aria-label={'Подпись '+name}>
      <g transform={'translate(12 0) skewX('+(({right:-14,left:12,upright:0} as Record<string,number>)[slant]||0)+')'} fill="none" stroke="#483b62" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M7 32 Q19 5 25 10 Q28 15 13 32 Q23 19 29 24 Q34 29 39 22 Q41 18 44 22 Q48 29 52 22 Q55 18 59 23 Q64 27 68 20 Q73 16 77 23 Q82 29 87 22 Q92 17 96 23 Q101 28 107 21"/>
        <path d={loop==='wide'?'M40 23 C20 1 70 0 52 24':'M40 23 C34 5 52 7 47 23'}/>
        {line!=='none'&&<path d={line==='long'?'M5 38 Q65 32 120 36':'M43 38 Q70 34 88 36'}/>}
      </g>
    </svg>
    <details><summary>Описание штрихов</summary><small>{description}</small></details>
  </div>
}

function Paper({doc,compact=false}:{doc:Doc;compact?:boolean}) {
  return <article className="port-paper">
    <header>{compact?'Документ':'Отправление'} № {doc.number}<small>Порт Бельмора · {doc.date}</small></header>
    {!compact&&<><strong>«{doc.title}»</strong><p>{doc.author} · Секция {doc.section}</p></>}
    <p>Квитанция {doc.receipt}</p>
    {doc.recipient&&<p>Получатель · {doc.recipient}</p>}
    {doc.signature&&<Signature name={doc.signature}/>}
  </article>
}

export function Documents({puzzle,busy,onSolve,onEdit}:ChapterPuzzleProps) {
  const data=puzzle.data as unknown as Docs
  const [page,setPage]=useState(0),[selected,setSelected]=useState(''),[receipt,setReceipt]=useState('')
  const [fields,setFields]=useState<string[]>([]),[person,setPerson]=useState(''),[conclusion,setConclusion]=useState('')
  const [observed,setObserved]=useState<Record<number,string>>({})
  const [showPair,setShowPair]=useState<'record'|'receipt'>('record')
  const pages=Math.ceil(data.records.length/3)
  const record=data.records.find(d=>d.id===selected), slip=data.receipts.find(d=>d.id===receipt)
  const required=data.mode==='similar'?['number','title','author','section','receipt']:data.mode==='issue'?['number','date','receipt']:['number','date','title']
  function edit(){onEdit()}
  function choose(id:string){setSelected(id);setFields([]);setPerson('');setObserved({});edit()}
  function check(){
    if(!record)return
    if(data.mode==='signature') {
      onSolve([selected,receipt,...[0,1,2].map(i=>observed[i]||''),conclusion]);return
    }
    onSolve(data.mode==='issue'?[selected,...fields,person]:[selected,...fields])
  }
  return <section className="port-docs">
    <p>{puzzle.prompt}</p>
    <details open className="port-reference"><summary>Копия описи</summary><Paper doc={data.reference}/></details>
    <div className="port-book">
      <header>{data.mode==='similar'?'Бирки груза':data.mode==='signature'?'Журнал выдачи':'Складской журнал'} <small>Страница {page+1} из {pages}</small></header>
      {data.records.slice(page*3,page*3+3).map(d=><button type="button" className="port-entry" key={d.id}
        aria-pressed={selected===d.id} onClick={()=>choose(d.id)}>
        <b>№ {d.number} · {d.title}</b><span>{d.date} · {d.author} · {d.section} · {d.receipt}</span>
      </button>)}
      <nav aria-label="Страницы журнала">
        <button type="button" disabled={!page} onClick={()=>setPage(page-1)}>← Назад</button>
        <button type="button" disabled={page+1>=pages} onClick={()=>setPage(page+1)}>Далее →</button>
      </nav>
    </div>
    {record&&data.mode!=='signature'&&<>
      <Paper doc={record}/>
      <fieldset><legend>{data.mode==='similar'?'Какие признаки отличаются от описи?':'Отметь совпадающие признаки'}</legend>
        {required.map(k=><label key={k}><input type="checkbox" checked={fields.includes(k)}
          onChange={e=>{setFields(e.target.checked?[...fields,k]:fields.filter(f=>f!==k));edit()}}/>{labels[k]}</label>)}
      </fieldset>
      {data.mode==='issue'&&<fieldset><legend>Кому выдали документы?</legend>
        {data.records.map(d=><label key={d.id}><input type="radio" name="recipient" checked={person===d.recipient}
          onChange={()=>{setPerson(d.recipient);edit()}}/>{d.recipient}</label>)}
      </fieldset>}
    </>}
    {data.mode==='signature'&&<>
      <div className="port-book"><header>Квитанции</header>
        {data.receipts.map(d=><button type="button" key={d.id} className="port-entry" aria-pressed={receipt===d.id}
          onClick={()=>{setReceipt(d.id);setObserved({});edit()}}>Квитанция {d.receipt} · {d.date}</button>)}
      </div>
      {record&&slip&&
        <div className="port-pair-switch">{(['record','receipt'] as const).map(v=><button key={v} type="button"
          aria-pressed={showPair===v} onClick={()=>setShowPair(v)}>{v==='record'?'Запись выдачи':'Квитанция'}</button>)}</div>
      }
      {(record||slip)&&<div className="port-pair">
        {record&&<div className={showPair==='record'?'port-pair-current':''}><p>Запись выдачи</p><Paper doc={record} compact/></div>}
        {slip&&<div className={showPair==='receipt'?'port-pair-current':''}><p>Квитанция</p><Paper doc={slip} compact/></div>}
      </div>}
      {record&&slip&&<>
        {featureNames.map((name,i)=><fieldset key={name}><legend>{name} подписей</legend>
          {['same','different'].map(v=><label key={v}><input type="radio" name={'trait-'+i} checked={observed[i]===v}
            onChange={()=>{setObserved(o=>({...o,[i]:v}));edit()}}/>{v==='same'?'Совпадает':'Различается'}</label>)}
        </fieldset>)}
        <fieldset><legend>Какой вывод следует из документов?</legend>
          {data.conclusions.map((c,i)=><label key={c}><input type="radio" name="conclusion" checked={conclusion===String(i)}
            onChange={()=>{setConclusion(String(i));edit()}}/>{c}</label>)}
        </fieldset>
      </>}
    </>}
    <button type="button" className="game-action" disabled={busy||!record||
      (data.mode==='signature'? !slip||Object.keys(observed).length!==3||!conclusion : fields.length!==required.length||(data.mode==='issue'&&!person))}
      onClick={check}>Проверить документы</button>
  </section>
}
