import type { ChapterUI } from '../../chapter-ui'
import { Documents, CargoGrid } from './Puzzles'
import './chapter.css'

const base = '/chapters/ch05/'
const ui: ChapterUI = {
  slug: 'ch05', number: 5,
  cover: { landscape: base+'quay.webp', portrait: base+'quay-portrait.webp', alt: 'Порт Бельмора' },
  header: 'Глава V', mapTitle: 'Карта порта',
  waitingLabel: 'Доставка копии',
  waitingGoal: 'Копию журнала везут из хранилища. Пока можно осмотреть склад.',
  readyGoal: 'Глава завершена. Можно продолжить расследование в галерее.',
  completion: { object: 'ch05-summary', title: 'Глава V завершена', heading: 'Посылка из порта',
    text: 'Документы связывают Делорма с оформлением отправления 47. Историю картины предстоит проверить в галерее.' },
  dialogueNames: { 'ch05-clerk': 'Кладовщик', 'ch05-order': 'Кладовщик' },
  dialogueArt: { 'ch05-clerk': base+'clerk.webp', 'ch05-order': base+'order.webp' },
  noteSources: { 'ch05-copy': 'ch05-copy' },
  noteCategories: {
    'ch05-copy': 'Документы', 'ch05-clerk': 'Свидетельства', 'ch05-ledger': 'Документы',
    'ch05-order': 'Ход расследования', 'ch05-recipient': 'Документы',
    'ch05-conclusion': 'Вывод и предположение', 'ch05-cargo': 'Наблюдения',
    'ch05-excluded': 'Исключённая версия',
  },
  puzzles: { 'ch05-documents': Documents, 'ch05-cargo-grid': CargoGrid },
}
export default ui

