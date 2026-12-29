import { test, expect, devices } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const slugs = ['belmor','villa','ch03','ch04','ch05','ch06','ch07','ch08','ch09']

for (const device of ['iPhone 13','iPad Pro 11'] as const) {
  test.describe(device, () => {
    const { defaultBrowserType: _browserType, ...profile } = devices[device]
    test.use(profile)
    test('все главы в административном предпросмотре', async ({page,request}) => {
      test.setTimeout(180000)
      test.skip(!process.env.E2E_ADMIN_EMAIL || !process.env.E2E_ADMIN_PASSWORD, 'Нужен тестовый администратор')
      const login = await request.post('/api/v1/auth/login', { data: {
        email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_ADMIN_PASSWORD
      }})
      expect(login.ok()).toBeTruthy()
      // Share the authenticated request context with the browser.
      await page.context().addCookies(await request.storageState().then(s=>s.cookies))
      const catalog = await request.get('/api/v1/admin/game/catalog')
      expect(catalog.ok()).toBeTruthy()
      expect((await catalog.json()).map((c:{slug:string})=>c.slug)).toEqual(slugs)
      const dir = process.env.GAME_SCREENSHOT_DIR
      if (dir) mkdirSync(dir,{recursive:true})
      for (const [index,slug] of slugs.entries()) {
        await page.goto('/#game-test')
        await page.evaluate(s=>sessionStorage.setItem('game-chapter-test',s),slug)
        const [loaded] = await Promise.all([
          page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/game/'+slug &&
            new URL(r.url()).searchParams.get('sandbox')==='true'),
          page.reload(),
        ])
        expect(loaded.ok()).toBeTruthy()
        expect((await loaded.json()).chapter.slug).toBe(slug)
        const scene=page.locator('.scene-viewer')
        const start=page.getByRole('button',{name:/Начать главу|Продолжить/})
        await expect(page.locator('.scene-viewer, .chapter-cover')).toBeVisible()
        // Wait for the game request and the chapter landing screen to load.
        if (await start.isVisible()) await start.click()
        await expect(scene).toBeVisible()
        await expect.poll(()=>scene.locator('img').evaluate((i:HTMLImageElement)=>i.complete && i.naturalWidth>0)).toBeTruthy()
        const initial=page.viewportSize()!
        const resized=()=>scene.evaluate(el=>{
          const stage=el.querySelector<HTMLElement>('.scene-stage')!
          return Math.abs(stage.clientWidth-el.clientWidth)<=1 && Math.abs(stage.clientHeight-el.clientHeight)<=1
        })
        for (const orientation of ['portrait','landscape'] as const) {
          await page.setViewportSize(orientation==='portrait'?initial:{width:initial.height,height:initial.width})
          await expect.poll(resized).toBeTruthy()
          await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
          if (dir) await page.screenshot({path:join(dir,device.replaceAll(' ','-')+'-ch'+String(index+1).padStart(2,'0')+'-'+orientation+'.jpg'),quality:75})
        }
        await page.setViewportSize(initial)
        await expect.poll(resized).toBeTruthy()
        if (index===0) {
          const box=await scene.boundingBox()
          const picture=page.locator('.scene-picture')
          const before=(await picture.boundingBox())!.width
          const x=box!.x+box!.width/2, y=box!.y+box!.height/2
          await page.touchscreen.tap(x,y); await page.touchscreen.tap(x,y)
          await expect.poll(async()=> (await picture.boundingBox())!.width).toBeGreaterThan(before*1.5)
          // Separate the two double taps by more than the viewer's 320 ms window.
          await page.waitForTimeout(400)
          await expect(scene).toHaveAttribute('aria-busy','false')
          await page.touchscreen.tap(x,y); await page.touchscreen.tap(x,y)
          await expect.poll(async()=> (await picture.boundingBox())!.width).toBeLessThan(before*1.1)
          await page.getByRole('button',{name:'Меню игры'}).click()
          await page.getByRole('button',{name:'Помощь'}).click()
          await page.getByRole('button',{name:'Доступные объекты сцены'}).click()
          const dialog=page.getByRole('dialog')
          await expect(dialog).toBeVisible()
          await dialog.evaluate(el=>{el.scrollTop=el.scrollHeight})
          await dialog.getByRole('button',{name:'Закрыть'}).click()
          await page.getByRole('button',{name:'Выйти из сцены'}).click()
          await page.getByRole('button',{name:'К списку глав'}).click()
          await expect(page.getByRole('button',{name:/II ·/})).toBeEnabled()
        }
      }
    })
  })
}
