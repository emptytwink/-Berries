import { useEffect, useState } from 'react'
import type { ChapterPuzzleProps } from '../../chapter-ui'
import { DocumentDesk, type ArchiveData } from './DocumentDesk'
import { SortCards } from './SortCards'

type Draft = { order: string[]; lines: string[]; links: string[]; conclusion: string; card: string; features: string[] }
const empty: Draft = { order: [], lines: [], links: [], conclusion: '', card: '', features: [] }
function toggle(list: string[], id: string) { return list.includes(id) ? list.filter(x => x !== id) : [...list, id] }

export function ArchivePuzzle({ puzzle, busy, onSolve, onEdit }: ChapterPuzzleProps) {
  const data = puzzle.data as unknown as ArchiveData
  const key = 'ch04-draft:' + puzzle.id
  const [draft, setDraft] = useState<Draft>(() => {
    try { return { ...empty, ...JSON.parse(sessionStorage.getItem(key) || '{}') } } catch { return empty }
  })
  const [submitted, setSubmitted] = useState(false)
  const [stage, setStage] = useState(0)
  useEffect(() => { try { sessionStorage.setItem(key, JSON.stringify(draft)) } catch { /* storage unavailable */ } }, [draft, key])
  const edit = (patch: Partial<Draft>) => { setDraft(d => ({ ...d, ...patch })); setSubmitted(false); onEdit() }
  const submit = (answer: string[]) => { setSubmitted(true); onSolve(answer) }
  const mode = data.mode
  const docs = data.documents || []
  const entries = mode === 'chronology'
    ? docs.filter(d => d.id !== 'letter').map(d => ({ id: d.id, text: d.title }))
    : data.fragments || []
  const pickLine = (id: string) => {
    const doc = docs.find(d => d.lines.some(l => l.id === id))
    if (!doc) return
    const others = draft.lines.filter(l => !doc.lines.some(x => x.id === l))
    edit({ lines: draft.lines.includes(id) ? others : [...others, id] })
  }
  return <div className="archive-work">
    <p className="archive-instruction">{puzzle.prompt}</p>
    {mode === 'chronology' && <>
      {stage === 0 ? <><DocumentDesk documents={docs} selected={[]} onSelect={() => {}} selectable={false}/>
        <button type="button" className="archive-primary" onClick={() => setStage(1)}>Расставить документы</button></>
        : <><button type="button" onClick={() => setStage(0)}>Вернуться к документам</button>
          <SortCards entries={entries} order={draft.order} busy={busy} onChange={order => edit({ order })}/></>}
      {stage === 1 && <button type="button" className="archive-primary" disabled={busy || draft.order.length !== 3}
        onClick={() => submit(draft.order)}>Проверить хронологию</button>}
    </>}
    {mode === 'evidence' && <>
      <p>Выбери по одной существенной строке в каждом документе.</p>
      <DocumentDesk documents={docs} selected={draft.lines} onSelect={pickLine} selectable/>
      <p role="status">Строки документов {draft.lines.length} из 4</p>
      <fieldset><legend>Выбери две связи между источниками</legend>
        {data.links.map(l => <button type="button" key={l.id} aria-pressed={draft.links.includes(l.id)}
          onClick={() => edit({ links: toggle(draft.links, l.id) })}>{l.text}</button>)}
      </fieldset>
      <p role="status">Связи {draft.links.length} из 2</p>
      <fieldset><legend>Какой вывод следует из записей?</legend>
        {data.conclusions.map(c => <label className="archive-radio" key={c.id}>
          <input type="radio" name="ch04-conclusion" checked={draft.conclusion === c.id}
            onChange={() => edit({ conclusion: c.id })}/>{c.text}</label>)}
      </fieldset>
      <button type="button" className="archive-primary" disabled={busy || draft.lines.length !== 4 || !draft.conclusion || draft.links.length !== 2}
        onClick={() => submit([...draft.lines, ...draft.links, draft.conclusion])}>Проверить связи и вывод</button>
    </>}
    {mode === 'index' && <>
      <p className="archive-reference">{data.reference}</p>
      <SortCards entries={entries} order={draft.order} busy={busy} onChange={order => edit({ order })}/>
      <button type="button" className="archive-primary" disabled={busy || draft.order.length !== 4}
        onClick={() => submit(draft.order)}>Проверить номер и открыть ящик</button>
    </>}
    {mode === 'exhibit' && <>
      <p className="archive-reference">{data.reference}</p>
      <fieldset><legend>Карточки каталога</legend>
        <div className="archive-cards">{data.cards.map(c => <button type="button" key={c.id}
          className="archive-catalogue-card" aria-pressed={draft.card === c.id}
          onClick={() => edit({ card: c.id })}><strong>{c.title}</strong><span>{c.artist} · {c.year}</span><span>{c.file}</span></button>)}</div>
      </fieldset>
      <fieldset><legend>Отметь два совпадающих признака</legend>
        {data.links.map(l => <button type="button" key={l.id} aria-pressed={draft.features.includes(l.id)}
          onClick={() => edit({ features: toggle(draft.features, l.id) })}>{l.text}</button>)}
      </fieldset>
      <button type="button" className="archive-primary" disabled={busy || !draft.card || draft.features.length !== 2}
        onClick={() => submit([draft.card, ...data.links.filter(l => draft.features.includes(l.id)).map(l => l.id)])}>Связать с записью выставки</button>
    </>}
    {submitted && mode !== 'evidence' && <p role="status">Можно изменить выбор и повторить проверку.</p>}
  </div>
}


