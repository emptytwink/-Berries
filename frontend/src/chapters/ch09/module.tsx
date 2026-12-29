import type { ChapterUI } from '../../chapter-ui'
import { EvidenceBoard } from './EvidenceBoard'
import './chapter.css'

const ui: ChapterUI = {
  slug: 'ch09', number: 9, header: 'Глава IX', mapTitle: 'Вилла и галерея',
  cover: { landscape: '/chapters/ch09/approach.webp', portrait: '/chapters/ch09/approach-portrait.webp', alt: 'Подход к вилле' },
  puzzles: { 'ch09-board': EvidenceBoard },
  sceneLists: ['ch09-approach','ch09-waiting','ch09-meeting','ch09-epilogue'],
  completion: { object: 'ch09-close', title: 'Расследование завершено', heading: 'Итоги расследования',
    text: 'Признание и собранные материалы переданы инспектору.' },
  results: { image: '/chapters/ch09/gallery.webp', alt: 'Галерея после встречи' },
  readingObjects: ['arrival','table','inventory','exhibit','receipt','letter','papers','claim',
    'morel','entrylog','note','clara','plan','renault','delorme','clara-card','alias','personal','copy',
    'silence','question','admission','fall','record','history-source','painting-end','renault-end','clara-end'].map(id=>'ch09-'+id),
  readyGoal: 'Расследование завершено. Дополнительные задания доступны у стола.',
}
export default ui
