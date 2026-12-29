import { useState } from 'react'
import type { ChapterPuzzleProps } from '../../chapter-ui'

type Card = { id: string; title: string; source: string; text: string; time: string; place: string }
type Slot = { label: string; options: { id: string; label: string }[] }
type Data = { mode: 'origin' | 'motive' | 'opportunity' | 'meeting' | 'alias' | 'route' | 'folder'; cards: Card[]; slots: Slot[] }
const headings: Record<Data['mode'], string> = {
  origin: 'Сверка происхождения', motive: 'Доска мотива', opportunity: 'Время и место',
  meeting: 'Свидетельства о встрече', alias: 'Сетка имён', route: 'Маршрут конверта', folder: 'Три связки',
}
const categories = ['Мотив', 'Возможность', 'Обстоятельства']

export default function Board({ puzzle, busy, onSolve, onEdit }: ChapterPuzzleProps) {
  const data = puzzle.data as unknown as Data
  const [selected, setSelected] = useState<string[]>(() => data.slots.map(() => ''))
  const [open, setOpen] = useState(data.cards[0]?.id || '')
  const [attempted, setAttempted] = useState(false)
  const current = data.cards.find(c => c.id === open)
  const missing = selected.some(v => !v)
  function change(index: number, value: string) {
    setSelected(old => old.map((v, i) => i === index ? value : v))
    onEdit()
  }
  function submit() {
    setAttempted(true)
    if (!missing) onSolve(selected)
  }
  return <section className={'ch08-board ch08-'+data.mode} aria-label={headings[data.mode]}>
    <p>{puzzle.prompt}</p>
    <h3>{headings[data.mode]}</h3>
    {data.mode === 'opportunity' && <div className="ch08-timeline" aria-label="Время и место наблюдений">
      {data.cards.filter(c => c.time).map(c => <button key={c.id} type="button"
        aria-pressed={open===c.id} onClick={() => setOpen(c.id)}>
        <strong>{c.time}</strong><span>{c.place}</span><small>{c.title}</small>
      </button>)}
    </div>}
    {data.mode === 'meeting' && <div className="ch08-corridor" aria-label="План коридора">
      <span>Коридор</span><span>Поворот</span><span>Дверь галереи</span>
    </div>}
    {data.mode === 'route' && <ol className="ch08-route" aria-label="Сцены первой главы">
      <li><span>01</span>Просьба Верне</li><li><span>02</span>Купе поезда</li>
      <li><span>03</span>Гранд-отель</li>
    </ol>}
    <div className="ch08-cards" aria-label="Источники">
      {data.cards.map((c, i) => <button key={c.id} type="button" className="ch08-card"
        aria-pressed={open === c.id} onClick={() => setOpen(c.id)}>
        <span className="ch08-card-number">{String(i+1).padStart(2, '0')}</span>
        <span>{c.title}</span>
      </button>)}
    </div>
    {current && <article className="ch08-document" aria-label={'Крупный план · '+current.title}>
      <div className="ch08-document-head"><span className="ch08-seal" aria-hidden="true">{current.id==='reno' ? '«»' : data.mode === 'origin' ? '§' : 'Л'}</span>
        <div><h4>{current.title}</h4><small>{current.source}</small></div></div>
      <p>{current.text}</p>
      {(current.time || current.place) && <dl className="ch08-meta">
        {current.time && <div><dt>Время</dt><dd>{current.time}</dd></div>}
        {current.place && <div><dt>Место</dt><dd>{current.place}</dd></div>}
      </dl>}
    </article>}
    <div className="ch08-slots">
      {data.slots.map((slot, i) => <div key={slot.label}
        className={'ch08-slot'+(attempted && !selected[i] ? ' ch08-missing' : '')}>
        <span>{data.mode === 'folder' ? categories[i]+' · ' : ''}{slot.label}</span>
        {data.mode === 'alias' ? <span className="ch08-grid-options">
          {slot.options.map(o => <label className="ch08-grid-option" key={o.id}>
            <input type="radio" value={o.id} aria-label={slot.label+' · '+o.label} name={puzzle.id+'-'+i} checked={selected[i]===o.id}
              onChange={() => change(i,o.id)}/>{o.label}
          </label>)}
        </span> : <select aria-label={slot.label} value={selected[i]} aria-invalid={attempted && !selected[i]}
          onChange={e => change(i, e.target.value)}>
          <option value="">Выбери вариант</option>
          {slot.options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>}
        {attempted && !selected[i] && <small>Нужно заполнить эту категорию.</small>}
      </div>)}
    </div>
    {attempted && missing && <p role="status">Заполни выделенные поля. Остальные отметки сохранены.</p>}
    <button type="button" className="game-action" disabled={busy} onClick={submit}>
      {data.mode === 'folder' ? 'Проверить папку' : 'Проверить связку'}
    </button>
  </section>
}
