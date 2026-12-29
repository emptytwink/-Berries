/// <reference types="vite/client" />
import type { ComponentType } from 'react'
import type { GamePuzzle, GameState } from './game-types'

export type ChapterAtlasProps = {
  game: GameState
  busy: boolean
  onEnter: (id: string) => void
  onChapter?: (slug: string) => void
  lobby?: boolean
}

export type ChapterPuzzleProps = {
  puzzle: GamePuzzle
  busy: boolean
  onSolve: (answer: string | string[]) => void
  onEdit: () => void
}

export type ChapterUI = {
  slug: string
  number: number
  cover: { landscape: string; portrait?: string; alt: string }
  header: string
  mapTitle: string
  atlas?: 'belmor' | ComponentType<ChapterAtlasProps>
  themeClass?: string
  waitingLabel?: string
  waitingGoal?: string
  readyGoal?: string
  departedGoal?: string
  departLabel?: string
  completion?: { object: string; title: string; heading: string; text: string }
  results?: { image: string; alt: string }
  sceneLists?: string[]
  readingObjects?: string[]
  objectArt?: Record<string, string>
  readingArt?: Record<string, string>
  folderOpening?: string[]
  objectLabels?: Record<string, string>
  dialogueArt?: Record<string, string>
  dialogueNames?: Record<string, string>
  itemArt?: Record<string, string>
  noteSources?: Record<string, string>
  noteCategories?: Record<string, string>
  finalPuzzle?: { id: string; note: string }
  guideShortcut?: { guide: string; object: string; label: string }
  receipt?: { note: string; name: string; puzzle: string; wait: string; readyNote: string; notice: string }
  puzzles?: Record<string, ComponentType<ChapterPuzzleProps>>
}

// Vite resolves these imports at build time. Folder names and exports are trusted source code.
const files = import.meta.glob<{ default: ChapterUI }>('./chapters/ch[0-9][0-9]/module.tsx', { eager: true })
const modules = new Map<string, ChapterUI>()
const numbers = new Set<number>()
for (const [path, file] of Object.entries(files)) {
  const ui = file.default
  if (!ui || !/^[a-z][a-z0-9-]*$/.test(ui.slug) || modules.has(ui.slug) || numbers.has(ui.number) ||
      !Number.isInteger(ui.number) || !path.includes('/ch'+String(ui.number).padStart(2,'0')+'/') ||
      (ui.number >= 3 && ui.number <= 9 && ui.slug !== 'ch0'+ui.number)) {
    throw new Error('Неверный или повторяющийся модуль главы: ' + path)
  }
  modules.set(ui.slug, ui)
  numbers.add(ui.number)
}

export function firstChapterSlug(): string {
  const first = [...modules.values()].sort((a,b)=>a.number-b.number)[0]
  if (!first) throw new Error('Нет зарегистрированных глав')
  return first.slug
}

export function chapterUI(slug: string): ChapterUI | undefined {
  return modules.get(slug)
}

export function chapterPuzzle(slug: string, kind: string): ComponentType<ChapterPuzzleProps> | undefined {
  return modules.get(slug)?.puzzles?.[kind]
}
