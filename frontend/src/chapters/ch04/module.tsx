import type { ChapterUI } from '../../chapter-ui'
import { ArchivePuzzle } from './ArchivePuzzle'
import './chapter.css'

const ui: ChapterUI = {
  slug: 'ch04', number: 4, header: 'Глава IV', mapTitle: 'Карта архива',
  cover: { landscape: '/chapters/ch04/entrance.webp', portrait: '/chapters/ch04/entrance-portrait.webp', alt: 'Вход в муниципальный архив' },
  waitingLabel: 'До готовности копии',
  waitingGoal: 'Руссо готовит копию описи. Можно изучить каталог.',
  readyGoal: 'Копия описи готова. Можно продолжить расследование.',
  completion: { object: 'ch04-copy', title: 'Глава IV завершена', heading: 'Запись в архиве',
    text: 'Копия описи заказана. Пока копия готовится, можно проверить каталожный указатель.' },
  dialogueArt: { 'ch04-russo': '/chapters/ch04/desk.webp', 'ch04-discuss': '/chapters/ch04/desk.webp' },
  dialogueNames: { 'ch04-russo': 'Руссо', 'ch04-discuss': 'Руссо' },
  puzzles: { 'ch04-archive': ArchivePuzzle },
}
export default ui

