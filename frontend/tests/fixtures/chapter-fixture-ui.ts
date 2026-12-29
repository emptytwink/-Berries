import type { ChapterUI } from '../../src/chapter-ui'

export function fixtureUI(number: number): ChapterUI {
  const slug = 'ch' + String(number).padStart(2, '0')
  return { slug, number, cover: { landscape: '/chapters/'+slug+'/scene.webp', alt: 'Тестовая сцена' },
    header: 'Тестовая глава '+number, mapTitle: 'Тестовая карта' }
}
