import { useState } from 'react'

export type Entry = { id: string; text: string }
export type Document = { id: string; title: string; date: string; type: string; lines: Entry[]; columns?: Entry[] }
export type Card = { id: string; title: string; artist: string; year: string; file: string }
export type ArchiveData = {
  mode: string; documents: Document[]; links: Entry[]; conclusions: Entry[]
  fragments: Entry[]; cards: Card[]; reference: string
}

export function Paper({ doc, selected, onSelect, selectable = false }: {
  doc: Document; selected: string[]; onSelect: (id: string) => void; selectable?: boolean
}) {
  const [zoom, setZoom] = useState(false)
  return <section className="archive-paper-wrap" aria-label={doc.title}>
    <div className="archive-paper-tools">
      <button type="button" onClick={() => setZoom(!zoom)} aria-pressed={zoom}>{zoom ? 'Уменьшить' : 'Приблизить'}</button>
    </div>
    <article className={'archive-paper archive-paper-' + doc.type + (zoom ? ' archive-zoom' : '')}>
      <div className="archive-paper-heading">Муниципальный архив</div>
      <h3>{doc.title}</h3>
      <p className="archive-date">{doc.date}</p>
      {doc.type === 'inventory' ? <table>
        <thead><tr>{(doc.columns || []).map(c => <th key={c.id}>{c.id}</th>)}</tr></thead>
        <tbody><tr>{(doc.columns || []).map(c => <td key={c.id}>{c.text}</td>)}</tr></tbody>
      </table> : doc.lines.map(line => <Line key={line.id} line={line}
        selected={selected.includes(line.id)} onSelect={onSelect} selectable={selectable}/>)}
      {doc.type === 'inventory' && doc.lines.map(line => <Line key={line.id} line={line}
        selected={selected.includes(line.id)} onSelect={onSelect} selectable={selectable}/>)}
      <div className="archive-seal" aria-hidden="true">А</div>
    </article>
  </section>
}

function Line({ line, selected, onSelect, selectable }: {
  line: Entry; selected: boolean; onSelect: (id: string) => void; selectable: boolean
}) {
  return selectable
    ? <button type="button" className="archive-line" aria-pressed={selected} onClick={() => onSelect(line.id)}>{line.text}</button>
    : <p className="archive-line-text">{line.text}</p>
}

export function DocumentDesk({ documents, selected, onSelect, selectable }: {
  documents: Document[]; selected: string[]; onSelect: (id: string) => void; selectable: boolean
}) {
  const [current, setCurrent] = useState(documents[0]?.id || '')
  const [other, setOther] = useState('')
  const [showSecond, setShowSecond] = useState(false)
  const doc = documents.find(d => d.id === current) || documents[0]
  const second = documents.find(d => d.id === other && d.id !== doc?.id)
  if (!doc) return null
  return <div className="archive-desk">
    <nav className="archive-tabs" aria-label="Источники">
      {documents.map(d => <button key={d.id} type="button" aria-pressed={doc.id === d.id}
        onClick={() => { setCurrent(d.id); setShowSecond(false); if (other === d.id) setOther('') }}>{d.title}</button>)}
    </nav>
    <label className="archive-compare">Сравнить с
      <select value={second?.id || ''} onChange={e => { setOther(e.target.value); setShowSecond(false) }}>
        <option value="">Другой документ</option>
        {documents.filter(d => d.id !== doc.id).map(d => <option key={d.id} value={d.id}>{d.title}</option>)}
      </select>
    </label>
    {second && <button type="button" className="archive-mobile-switch" onClick={() => setShowSecond(!showSecond)}>
      {showSecond ? 'Показать первый источник' : 'Показать второй источник'}
    </button>}
    {second && <p className="archive-mobile-source" aria-live="polite">
      {showSecond ? second.title : doc.title}
    </p>}
    <div className={'archive-papers' + (second ? ' archive-papers-pair' : '') + (showSecond ? ' archive-show-second' : '')}>
      <Paper doc={doc} selected={selected} onSelect={onSelect} selectable={selectable}/>
      {second && <Paper doc={second} selected={selected} onSelect={onSelect} selectable={selectable}/>}
    </div>
  </div>
}



