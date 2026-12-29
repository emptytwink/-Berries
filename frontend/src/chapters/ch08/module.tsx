import type { ChapterUI } from '../../chapter-ui'
import Board from './Board'
import './chapter.css'

const ui: ChapterUI = {
  slug: 'ch08', number: 8, header: 'Глава VIII', mapTitle: 'Подготовка к встрече',
  cover: { landscape: '/chapters/ch08/hotel.webp', portrait: '/chapters/ch08/hotel-portrait.webp', alt: 'Холл гранд-отеля' },
  puzzles: { 'ch08-board': Board },
  waitingLabel: 'До встречи на вилле',
  waitingGoal: 'Инспектор принял папку. Встреча назначена через сутки.',
  readyGoal: 'Пора отправляться на встречу на вилле.',
  departedGoal: 'Встреча на вилле началась.',
  departLabel: 'Отправиться на виллу',
}
export default ui
