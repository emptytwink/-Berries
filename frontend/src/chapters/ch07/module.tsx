import type { ChapterUI } from '../../chapter-ui'
import { Investigation } from './Investigation'
import './chapter.css'

const ui: ChapterUI = {
  slug: 'ch07', number: 7, header: 'Глава VII', mapTitle: 'Вилла Верне',
  cover: { landscape: '/chapters/ch07/hall.webp', alt: 'Вечерний холл виллы Верне' },
  puzzles: { 'ch07-investigation': Investigation },
  waitingLabel: 'До готовности заверенных копий',
  readyGoal: 'Хронология передана. Материалы готовы к сбору доказательств.',
}
export default ui
