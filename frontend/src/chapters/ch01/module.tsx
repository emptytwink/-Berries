import type { ChapterUI } from '../../chapter-ui'

const ui: ChapterUI = {
  slug: 'belmor',
  number: 1,
  cover: { landscape: '/game-train.webp', portrait: '/game-train-portrait-v1.webp', alt: 'Купе поезда на Французской Ривьере' },
  header: 'Убийство на Ривьере',
  mapTitle: 'Карта Бельмора',
  atlas: 'belmor',
  waitingLabel: 'До выезда на виллу',
  waitingGoal: 'Дождись ужина на вилле. Можно остаться в любой локации.',
  readyGoal: 'Пора отправляться на виллу.',
  departedGoal: 'Первая глава завершена. Можно отправиться на виллу.',
  departLabel: 'Отправиться на виллу',
  readingObjects: ['envelope', 'roomletter', 'secret'],
  objectLabels: { envelope: 'Открыть конверт' },
  dialogueNames: { klara: 'Клара Вальмон', laurent: 'Лоран' },
  noteSources: { envelope: 'envelope', cipher: 'invitation' },
  noteCategories: { laurent:'Персонажи', klara:'Персонажи', station:'Персонажи', route:'Документы',
    cipher:'Документы', lock:'Документы', final:'Документы', register:'Документы', secret:'Документы' },
  finalPuzzle: { id: 'cipher', note: 'final' },
  guideShortcut: { guide: 'chronology', object: 'chronology', label: 'Восстановить хронологию' },
  receipt: { note: 'secret', name: 'Карман чемодана', puzzle: 'chronology', wait: 'receipt',
    readyNote: 'receipt-ready', notice: 'Лоран нашёл квитанцию. Запись добавлена в блокнот.' },
}
export default ui
