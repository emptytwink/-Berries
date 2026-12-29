import type { ChapterUI } from '../../chapter-ui'
import { Ledger, Proof, Draft, Route, Archive } from './Puzzles'
import './chapter.css'

const base = '/chapters/ch03/'
const ui: ChapterUI = {
  slug: 'ch03', number: 3,
  cover: { landscape: base+'hall.webp', portrait: base+'hall-portrait.webp', alt: 'Холл гранд-отеля' },
  header: 'Глава III', mapTitle: 'Карта Бельмора',
  waitingLabel: 'Ответ архива',
  waitingGoal: 'Архив готовит дело МА-1930-17. Можно вернуться к дополнительным уликам.',
  readyGoal: 'Архивное дело готово к выдаче.',
  completion: { object: 'ch03-request', title: 'Глава III завершена', heading: 'Чужое имя',
    text: 'Рено подтвердил псевдоним. Запрос дела МА-1930-17 отправлен. Архив ответит через 24 часа.' },
  readingObjects: ['ch03-letter'],
  objectLabels: { 'ch03-letter': 'Прочитать письмо', 'ch03-request': 'Отправить запрос' },
  itemArt: { 'ch03-letter': base+'desk.webp' },
  puzzles: { 'ch03-ledger': Ledger, 'ch03-proof': Proof, 'ch03-draft': Draft, 'ch03-route': Route, 'ch03-archive-code': Archive },
}
export default ui
