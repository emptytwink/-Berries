import type { ChapterUI } from '../../chapter-ui'
import { Compare, Proof } from './Puzzles'
import './chapter.css'

const ui: ChapterUI = {
  slug: 'ch06', number: 6, header: 'Глава VI', mapTitle: 'Галерея виллы',
  cover: { landscape: '/chapters/ch06/entrance.webp', alt: 'Вход в галерею виллы' },
  puzzles: { 'ch06-compare': Compare, 'ch06-proof': Proof },
  waitingLabel: 'До готовности копии',
  readyGoal: 'Полотно сопоставлено с архивной описью.',
}
export default ui
