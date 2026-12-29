// Used exclusively by the isolated chapter test runner.
import { defineConfig, type Plugin } from 'vite'
import { createReadStream } from 'node:fs'
import { fileURLToPath } from 'node:url'
import base from './vite.config.ts'

const numbers = (process.env.E2E_FIXTURE_CHAPTERS || '').split(',').filter(Boolean)
const integration = process.env.E2E_FIXTURE_INTEGRATION === '1'
const image = fileURLToPath(new URL('./public/game-train.webp', import.meta.url))
const plugin: Plugin = {
  name: 'isolated-chapter-fixtures',
  enforce: 'pre',
  transform(source, id) {
    if (!id.split('?')[0].replaceAll(String.fromCharCode(92), '/').endsWith('/src/chapter-ui.ts')) return
    const declaration = "const files = import.meta.glob<{ default: ChapterUI }>('./chapters/ch[0-9][0-9]/module.tsx', { eager: true })"
    if (!source.includes(declaration)) throw new Error('Chapter registry declaration changed')
    return source.replace(declaration, `
const real = import.meta.glob<{ default: ChapterUI }>('./chapters/ch[0-9][0-9]/module.tsx', { eager: true })
const fixtures = import.meta.glob<{ default: ChapterUI }>('../tests/fixtures/chapters/ch[0-9][0-9]/module.tsx', { eager: true })
const selected = ${JSON.stringify(numbers)}
const planned = ['ch03','ch04','ch05','ch06','ch07','ch08','ch09']
const files = {
  ...Object.fromEntries(Object.entries(real).filter(([path]) =>
    !selected.some(n => path.includes('/ch'+n+'/')) && !(${integration} && planned.some(n => path.includes('/'+n+'/'))))),
  ...Object.fromEntries(Object.entries(fixtures).filter(([path]) => selected.some(n => path.includes('/ch'+n+'/'))))
}`)
  },
  configurePreviewServer(server) {
    server.middlewares.use((req, res, next) => {
      const parts = (req.url || '').split('?')[0].split('/')
      if (parts.length !== 4 || parts[1] !== 'chapters' || !numbers.includes(parts[2]?.slice(2)) ||
          parts[2] !== 'ch'+parts[2]?.slice(2) || parts[3] !== 'scene.webp') return next()
      res.setHeader('Content-Type', 'image/webp')
      createReadStream(image).pipe(res)
    })
  },
}
export default defineConfig({ ...base, plugins: [...(base.plugins || []), plugin] })
