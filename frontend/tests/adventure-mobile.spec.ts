import { test, expect, devices } from '@playwright/test'
import { startGame, world, shot, dismissTips } from './adventure-helpers'

test('касания и поворот экрана на размерах iPhone и iPad',async ({browser})=>{
  test.skip(!process.env.E2E_ADMIN_EMAIL||!process.env.E2E_ADMIN_PASSWORD,'Нужен изолированный тестовый администратор')
  test.setTimeout(180000)
  const baseURL=process.env.E2E_URL||'http://127.0.0.1:5173'
  for(const [w,h,device] of [
    [375,812,'iPhone 13'],[393,852,'iPhone 13'],[430,932,'iPhone 13'],[852,393,'iPhone 13'],
    [820,1180,'iPad Pro 11'],[834,1194,'iPad Pro 11'],[1024,768,'iPad Pro 11'],[1194,834,'iPad Pro 11']
  ] as const){
    // Start with the device's portrait backing surface before rotating it.
    const context=await browser.newContext({...devices[device],viewport:{width:Math.min(w,h),height:Math.max(w,h)},hasTouch:true,baseURL})
    try {
      const page=await context.newPage()
      await page.setViewportSize({width:w,height:h})
      await startGame(page)
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(w)
      const scene=await page.locator('.scene-viewer').boundingBox()
      expect(scene?.width).toBe(w)
      if(w<=600&&h>w){
        const top=await page.locator('.game-hud-top').boundingBox()
        const bottom=await page.locator('.game-hud-bottom').boundingBox()
        expect(scene!.y).toBeGreaterThanOrEqual(top!.y+top!.height)
        expect(scene!.y+scene!.height).toBeLessThanOrEqual(bottom!.y+1)
      }else expect(scene?.height).toBe(h)
      const stage=await page.locator('.scene-stage').boundingBox()
      const picture=await page.locator('.scene-picture').boundingBox()
      expect(stage&&picture).toBeTruthy()
      expect(stage!.x).toBeGreaterThanOrEqual(0)
      expect(stage!.y).toBeGreaterThanOrEqual(0)
      expect(stage!.x+stage!.width).toBeLessThanOrEqual(w+1)
      expect(stage!.y+stage!.height).toBeLessThanOrEqual(h+1)
      const expectedAspect=w<=1000&&h>w?2/3:3/2
      expect(picture!.width/picture!.height).toBeCloseTo(expectedAspect,2)
      expect(picture!.width).toBeGreaterThan(0)
      expect(picture!.height).toBeGreaterThan(0)
      await expect(page.locator('.scene-beacon')).toHaveCount(0)
      await shot(page,'touch-'+w+'x'+h)
      await world(page,true)
      await world(page,true)
      await expect(page.getByRole('dialog').getByRole('heading',{name:'Чужой конверт'})).toBeVisible()
      if(w===390||w===834)await shot(page,'touch-letter-'+w)
      await page.setViewportSize({width:h,height:w})
      await expect(page.getByRole('dialog').getByRole('heading',{name:'Чужой конверт'})).toBeVisible()
      await page.getByRole('button',{name:'Открыть конверт'}).tap()
      await expect(page.getByRole('dialog').getByText('Запись сохранена в блокноте')).toBeVisible()
      await page.getByRole('button',{name:'Убрать письмо'}).tap()
      await page.reload()
      await expect(page.locator('.scene-viewer')).toBeVisible()
    } finally {await context.close()}
  }
})

test('конфликт двух устройств восстанавливает серверный прогресс',async ({browser})=>{
  test.skip(!process.env.E2E_ADMIN_EMAIL||!process.env.E2E_ADMIN_PASSWORD,'Нужен изолированный тестовый администратор')
  const baseURL=process.env.E2E_URL||'http://127.0.0.1:5173'
  const phone=await browser.newContext({...devices['iPhone 13'],baseURL})
  const tablet=await browser.newContext({...devices['iPad Pro 11'],baseURL})
  try {
    const a=await phone.newPage(),b=await tablet.newPage()
    await startGame(a)
    await b.goto('/#home')
    await b.getByLabel('Электронная почта').fill(process.env.E2E_ADMIN_EMAIL!)
    await b.getByLabel('Пароль',{exact:true}).fill(process.env.E2E_ADMIN_PASSWORD!)
    await b.getByRole('button',{name:'Войти'}).tap()
    await b.goto('/#game-test')
    await expect(b.locator('.scene-viewer')).toBeVisible()
    const snapshot=await b.evaluate(async()=>{
      const game=await (await fetch('/api/v1/game/belmor?sandbox=true')).json()
      const user=await (await fetch('/api/v1/me')).json()
      return {version:game.version,csrf:user.csrf}
    })
    await world(a,true)
    await expect(a.getByRole('button',{name:'Назад к сцене'})).toBeVisible()
    const conflict=await b.evaluate(async({version,csrf})=>{
      const r=await fetch('/api/v1/game/belmor/action?sandbox=true',{method:'POST',
        headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},
        body:JSON.stringify({kind:'interact',target:'train-table',version})})
      return {status:r.status,body:await r.json()}
    },snapshot)
    expect(conflict.status).toBe(409)
    expect(conflict.body.detail).toContain('другом устройстве')
    await b.reload()
    await expect(b.locator('.scene-viewer')).toBeVisible()
  } finally {await phone.close();await tablet.close()}
})

test('двойное касание, щипок и перемещение увеличенной сцены',async ({browser,browserName})=>{
  test.skip(browserName!=='chromium'||!process.env.E2E_ADMIN_EMAIL||!process.env.E2E_ADMIN_PASSWORD,'Нужен Chromium и тестовый администратор')
  const context=await browser.newContext({...devices['iPhone 13'],viewport:{width:393,height:852},baseURL:process.env.E2E_URL||'http://127.0.0.1:5173'})
  try {
    const page=await context.newPage();await startGame(page)
    const cdp=await context.newCDPSession(page)
    const stage=(await page.locator('.scene-stage').boundingBox())!
    const x=stage.x+stage.width*.65,y=stage.y+stage.height*.5
    const width=()=>page.locator('.scene-picture').evaluate(el=>el.getBoundingClientRect().width)
    const left=()=>page.locator('.scene-picture').evaluate(el=>(el as HTMLElement).style.left)
    const initial=await width()
    const reset=async()=>{await page.touchscreen.tap(x,y);await page.touchscreen.tap(x,y)}
    await page.touchscreen.tap(x,y)
    await page.touchscreen.tap(x,y)
    await expect.poll(width).toBeCloseTo(initial*2,0)
    await expect(page.getByRole('button',{name:'Вернуть исходный масштаб'})).toHaveCount(0)
    const before=await left()
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
    for(let i=1;i<=10;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-i*6,y}]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await expect.poll(left).not.toBe(before)
    await reset()
    await expect.poll(width).toBeCloseTo(initial,0)
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x-35,y,id:1},{x:x+35,y,id:2}]})
    for(let i=1;i<=5;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-35-i*4,y,id:1},{x:x+35+i*4,y,id:2}]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await expect.poll(width).toBeGreaterThan(initial*1.3)
    await reset()
    await expect.poll(width).toBeCloseTo(initial,0)
  } finally {await context.close()}
})

test('перетаскивание и сохранение записки при повороте',async ({browser,browserName})=>{
  test.skip(browserName!=='chromium'||!process.env.E2E_ADMIN_EMAIL||!process.env.E2E_ADMIN_PASSWORD,'Нужен Chromium и тестовый администратор')
  const context=await browser.newContext({...devices['iPhone 13'],baseURL:process.env.E2E_URL||'http://127.0.0.1:5173'})
  try {
    const page=await context.newPage();await startGame(page)
    await dismissTips(page);await world(page,true);await world(page,true)
    await page.getByRole('button',{name:'Открыть конверт'}).tap()
    await page.getByRole('button',{name:'Убрать письмо'}).tap();await dismissTips(page)
    await world(page,true);await page.getByRole('button',{name:'Подобрать'}).tap();await dismissTips(page)
    await world(page,true);await page.getByRole('button',{name:'Подобрать'}).tap();await dismissTips(page)
    await world(page,true);await world(page,true)
    await page.getByRole('button',{name:'Применить · Ключ'}).tap()
    const dialog=page.getByRole('dialog')
    const a=await dialog.getByRole('button',{name:'Для шкатулки нужны',exact:true}).boundingBox()
    const b=await dialog.getByRole('button',{name:'Место 1'}).boundingBox()
    expect(a&&b).toBeTruthy()
    const x=a!.x+a!.width/2,y=a!.y+a!.height/2,tx=b!.x+b!.width/2,ty=b!.y+b!.height/2
    const cdp=await context.newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
    for(let i=1;i<=10;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+(tx-x)*i/10,y:y+(ty-y)*i/10}]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await expect(dialog.getByRole('button',{name:'Место 1'})).toHaveText('Для шкатулки нужны')
    await page.setViewportSize({width:844,height:390})
    await expect(dialog.getByRole('button',{name:'Место 1'})).toHaveText('Для шкатулки нужны')
    await page.reload()
    await expect(dialog.getByRole('button',{name:'Место 1'})).toHaveText('Для шкатулки нужны')
  } finally {await context.close()}
})
