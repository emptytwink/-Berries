import type { ChapterUI, ChapterPuzzleProps } from '../../chapter-ui'
import { PlanPuzzle } from '../../game-plan'
import { SeatingPuzzle, EvidencePuzzle, DeductionPuzzle } from '../../game-villa-puzzles'
import { VillaAtlas } from './Atlas'
import '../../game-villa.css'

function Plan({ puzzle, busy, onSolve, onEdit }: ChapterPuzzleProps) {
  return puzzle.plan ? <PlanPuzzle plan={puzzle.plan} busy={busy} onSolve={onSolve} onEdit={onEdit}/> : <p role="alert">План недоступен.</p>
}
function Seating({ puzzle, busy, onSolve }: ChapterPuzzleProps) {
  return <SeatingPuzzle puzzle={puzzle} busy={busy} onSolve={onSolve}/>
}
function Evidence({ puzzle, busy, onSolve, onEdit }: ChapterPuzzleProps) {
  return <EvidencePuzzle puzzle={puzzle} busy={busy} onSolve={onSolve} onEdit={onEdit}/>
}

const ui: ChapterUI = {
  slug: 'villa',
  number: 2,
  cover: { landscape: '/game-villa-entrance.webp', portrait: '/game-villa-entrance-portrait.webp', alt: 'Вход на виллу Верне' },
  header: 'Глава II',
  mapTitle: 'Карта виллы',
  atlas: VillaAtlas,
  themeClass: 'villa-notice',
  waitingLabel: 'До продолжения',
  waitingGoal: 'Инспектор проверяет старую опись. Можно продолжить осмотр.',
  readyGoal: 'Расследование главы завершено. Следующая глава готовится.',
  completion: { object: 'villa-hand', title: 'Глава II завершена', heading: 'Ужин без хозяина',
    text: 'Инспектор получил записку Верне и проверит старую опись. Пока можешь вернуться в холл и завершить дополнительные задачи.' },
  readingObjects: ['villa-note'],
  objectArt: { 'villa-note': '/game-villa-note.webp', 'villa-hand': '/game-villa-note.webp' },
  readingArt: { 'Записка под клапаном': '/game-villa-note.webp' },
  folderOpening: ['villa-folder'],
  dialogueArt: { 'villa-inspector': '/game-villa-inspector.webp', 'villa-delorme': '/game-villa-delorme.webp' },
  itemArt: { 'v-note': '/game-villa-note.webp' },
  puzzles: { plan: Plan, seating: Seating, evidence: Evidence, deduction: DeductionPuzzle },
}
export default ui
