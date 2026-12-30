import { test, expect, devices, type Page, type APIRequestContext } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const api = process.env.E2E_API_URL!
const headers = { 'X-Test-Token': process.env.E2E_CLOCK_TOKEN! }
async function player(page: Page, request: APIRequestContext) {
  const created = await request.post(api+'/__test__/user', { headers })
  expect(created.ok()).toBeTruthy()
  const user = await created.json()
  const prepared = await request.post(api+'/__test__/prepare-chapter', {
    headers, params: { email: user.email, number: 3 },
  })
  expect(prepared.ok()).toBeTruthy()
  await page.goto('/#home')
  await page.getByLabel('Электронная почта').fill(user.email)
  await page.getByLabel('Пароль', {exact:true}).fill(user.password)
  await page.getByRole('button',{name:'Войти'}).tap()
  await expect(page.getByLabel('Баланс 100 ЛК')).toBeVisible()
  await page.evaluate(()=>sessionStorage.setItem('game-chapter-player','ch03'))
  await page.goto('/#game')
  await page.getByRole('button',{name:'Начать главу'}).tap()
  await expect(page.locator('.scene-viewer')).toBeVisible()
}
async function object(page: Page, id: string, touch = true) {
  await expect(page.getByRole("dialog")).toHaveCount(0)
  const el=page.locator(`[data-scene-object="${id}"],[data-travel-object="${id}"]`)
  await expect(el).toBeVisible()
  const response=page.waitForResponse(r=>r.url().includes('/game/ch03/action') && r.request().method()==='POST' && r.request().postDataJSON()?.target===id)
  if(touch) await el.tap()
  else { await el.focus(); await el.press('Enter') }
  expect((await response).ok()).toBeTruthy()
}
async function button(page: Page, name: string) {
  await page.getByRole('dialog').getByRole('button',{name,exact:true}).tap()
}
async function talk(page: Page, id: string, text: string) {
  await object(page,id)
  await button(page,text)
  await button(page,'Продолжить')
}
async function shot(page: Page, device: string, name: string) {
  if(process.env.CH03_SCREENSHOTS!=='1') return
  const dir=process.env.E2E_ARTIFACT_DIR
    ? resolve(process.env.E2E_ARTIFACT_DIR,'ch03-screenshots',device)
    : resolve('..','docs','chapters','ch03','screenshots',device)
  mkdirSync(dir,{recursive:true})
  const toast=page.getByRole('button',{name:'Закрыть сообщение'})
  if(await toast.isVisible() && !await page.getByRole('dialog').count()) await toast.tap()
  await page.screenshot({path:resolve(dir,name+'.jpg'),quality:80,animations:'disabled'})
}

// Exercise the actual modal at both orientations, including narrow phones.
async function auditDialog(page: Page) {
  const initial=page.viewportSize()!
  const dialog=page.getByRole('dialog')
  for(const [w,h] of [[320,568],[375,667],[390,844],[430,932],[768,1024],[834,1194],[1024,768]]) {
    for(const viewport of [{width:w,height:h},{width:h,height:w}]) {
      await page.setViewportSize(viewport)
      await expect(dialog).toBeVisible()
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width)
      const size=await dialog.evaluate(el=>({scroll:el.scrollWidth,client:el.clientWidth}))
      expect(size.scroll).toBeLessThanOrEqual(size.client+1)
      const ledger=dialog.locator('.ch03-ledger')
      if(await ledger.count()) {
        const lists=await ledger.locator('.ch03-list').evaluateAll(els=>els.map(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length))
        expect(lists).toEqual([1,1])
        const narrowest=await ledger.locator('.ch03-drag-label').evaluateAll(els=>Math.min(...els.map(el=>el.getBoundingClientRect().width)))
        expect(narrowest).toBeGreaterThan(65)
      }
    }
  }
  await page.setViewportSize(initial)
}
async function waitForDialogScroll(dialog: ReturnType<Page['getByRole']>) {
  await dialog.evaluate(el=>new Promise<void>(resolve=>{
    let last=el.scrollTop, stable=0, frames=0
    function tick(){
      const next=el.scrollTop
      stable=next===last?stable+1:0
      last=next
      if(stable>=12||++frames>180) resolve()
      else requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }))
}

// Swipe the card body. Chromium sends real touch input through DevTools.
async function scrollCards(page: Page, selector: string) {
  const dialog=page.getByRole('dialog')
  const card=dialog.locator(selector).first()
  await card.scrollIntoViewIfNeeded()
  await expect(card).toBeVisible()
  expect(await card.evaluate(el=>getComputedStyle(el).touchAction)).toContain('pan-y')
  expect(await card.locator('.ch03-grip').evaluate(el=>getComputedStyle(el).touchAction)).toBe('none')
  const box=(await card.boundingBox())!
  const x=box.x+Math.min(16,box.width/4), y=box.y+box.height/2
  const before=await dialog.evaluate(el=>el.scrollTop)
  const browser=page.context().browser()?.browserType().name()
  if(browser==='chromium') {
    const cdp=await page.context().newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
    for(let i=1;i<=5;i++) {
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-i*12}]})
      await page.waitForTimeout(20)
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await cdp.detach()
  } else {
    // Mobile WebKit exposes no wheel or swipe API in Playwright.
    await dialog.evaluate(el=>el.scrollBy({top:120,behavior:'instant'}))
  }
  await expect.poll(()=>dialog.evaluate(el=>el.scrollTop)).toBeGreaterThan(before)
  await waitForDialogScroll(dialog)
}

async function touchDrag(page: Page, from: string, to: string) {
  const a=page.locator('[data-drop="'+from+'"] .ch03-grip')
  const b=page.locator('[data-drop="'+to+'"]')
  await a.scrollIntoViewIfNeeded()
  const x=(await a.boundingBox())!, y=(await b.boundingBox())!
  const start={x:x.x+x.width/2,y:x.y+x.height/2}
  const end={x:y.x+12,y:y.y+y.height/2}
  const cdp=await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]})
  for(let i=1;i<=8;i++) {
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{
      x:start.x+(end.x-start.x)*i/8,y:start.y+(end.y-start.y)*i/8
    }]})
  }
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await cdp.detach()
}

async function drag(page: Page, from: string, to: string) {
  const a=page.locator(`[data-drop="${from}"]`), b=page.locator(`[data-drop="${to}"]`)
  await a.scrollIntoViewIfNeeded()
  const x=await a.boundingBox(), y=await b.boundingBox()
  expect(x&&y).toBeTruthy()
  await page.mouse.move(x!.x+x!.width/2,x!.y+x!.height/2)
  await page.mouse.down()
  await page.mouse.move(y!.x+y!.width/2,y!.y+y!.height/2,{steps:10})
  await expect(page.locator('.ch03-ghost')).toBeVisible()
  await page.mouse.up()
}

for(const device of ['iphone','ipad'] as const) test('прохождение и мобильные сцены '+device, async({browser,request})=>{
  test.setTimeout(180000)
  const width=device==='iphone'?390:834, height=device==='iphone'?844:1194
  const context=await browser.newContext({
    ...(device==='iphone'?devices['iPhone 13']:devices['iPad Pro 11']),
    viewport:{width,height},baseURL:process.env.E2E_URL,deviceScaleFactor:1,
  })
  try {
    const page=await context.newPage()
    await player(page,request)
    if(device==='iphone') {
      for(const name of ['Инвентарь','Блокнот']) {
        await page.getByRole('button',{name,exact:true}).tap()
        await auditDialog(page)
        await page.getByRole('dialog').getByRole('button',{name:'Закрыть'}).tap()
      }
      await page.getByRole('button',{name:'Меню игры'}).tap()
      await page.getByRole('button',{name:'Карта',exact:true}).tap()
      await auditDialog(page)
      await page.getByRole('dialog').getByRole('button',{name:'Закрыть'}).tap()
    }
    await shot(page,device,'01-hall')
    for(const [w,h] of [[320,568],[375,667],[390,844],[430,932],[768,1024],[834,1194],[568,320],[667,375],[844,390],[932,430],[1024,768],[1194,834]]) {
      await page.setViewportSize({width:w,height:h})
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(w)
      await expect(page.locator('[data-scene-object="ch03-inspector"]')).toBeVisible()
    }
    await page.setViewportSize({width:1440,height:900})
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440)
    if(device==='ipad') await shot(page,'desktop','01-hall')
    await page.setViewportSize({width,height})
    await object(page,'ch03-inspector',true)
    await talk(page,'ch03-laurent','Можно взглянуть на журнал?')
    await object(page,'ch03-to-counter')
    await object(page,'ch03-ledger')
    await button(page,'Открыть журнал')
    if(device==='iphone') await auditDialog(page)
    await shot(page,device,'02-register')
    await scrollCards(page,'[data-drop="r04"]')
    await page.locator('[data-drop="r12"]').tap()
    await page.locator('[data-drop="t09"]').tap()
    await button(page,'Подтвердить гипотезу')
    await expect(page.getByRole('status').last()).toContainText('Номер багажа')
    await page.locator('[data-drop="t07"]').tap()
    await shot(page,device,'03-match')
    await button(page,'Подтвердить гипотезу')
    await expect(page.locator('.goal-copy')).toContainText('Вернись в холл гранд-отеля.')
    await expect(page.locator('[data-travel-object="ch03-counter-hall"]')).toHaveAttribute('data-next-object','true')
    await page.getByRole('button',{name:'Меню игры'}).tap()
    await page.getByRole('dialog').getByRole('button',{name:'Карта',exact:true}).tap()
    const map=page.getByRole('dialog')
    const selectedPlace=map.locator('.scene-list-atlas .game-plain[aria-pressed="true"]')
    await expect(selectedPlace).toBeVisible()
    expect(await selectedPlace.evaluate(el=>getComputedStyle(el).color)).toBe('rgb(247, 233, 209)')
    if(device==='iphone'&&process.env.GAME_SCREENSHOT_DIR) {
      mkdirSync(process.env.GAME_SCREENSHOT_DIR,{recursive:true})
      await page.screenshot({path:resolve(process.env.GAME_SCREENSHOT_DIR,'ch03-map-list-after.png')})
    }
    await map.getByRole('button',{name:'Закрыть'}).tap()
    await object(page,'ch03-counter-hall')
    await object(page,'ch03-to-promenade')
    await shot(page,device,'04-promenade')
    await object(page,'ch03-to-meeting')
    await shot(page,device,'05-meeting')
    await talk(page,'ch03-klara','О чём была встреча?')
    await object(page,'ch03-letter')
    await expect(page.getByRole('dialog')).toContainText('Для «Вечерней бухты» оставьте имя из записи № 12.')
    await shot(page,device,'06-letter')
    await button(page,'Убрать письмо')
    if(device==='iphone') {
      for(const [name,filename] of [['Инвентарь','12-inventory'],['Блокнот','13-notebook']]) {
        await page.getByRole('button',{name,exact:true}).tap()
        await auditDialog(page)
        await shot(page,device,filename)
        await page.getByRole('dialog').getByRole('button',{name:'Закрыть'}).tap()
      }
    }
    await object(page,'ch03-meeting-desk')
    await object(page,'ch03-proof')
    if(device==='iphone') await auditDialog(page)
    const dialog=page.getByRole('dialog')
    const add=(title:string)=>dialog.locator('.ch03-source').filter({hasText:title}).getByRole('button',{name:'Добавить в связь'})
    for(const title of ['Меню отеля','Запись № 12','Багаж № 7','Квитанция на корректуру']) await add(title).tap()
    await button(page,'Рено публиковался под именем Равель')
    await button(page,'Проверить вывод')
    await expect(dialog.getByRole('alert')).toBeVisible()
    await dialog.locator('.ch03-source').filter({hasText:'Меню отеля'}).getByRole('button',{name:'Убрать из связи'}).tap()
    await add('Письмо редактору').tap()
    await dialog.locator('.ch03-source').filter({hasText:'Письмо редактору'}).getByRole('button',{name:'Письмо редактору'}).tap()
    await expect(dialog).toContainText('Для «Вечерней бухты» оставьте имя из записи № 12.')
    await shot(page,device,'07-proof')
    await button(page,'Проверить вывод')
    await object(page,'ch03-back-promenade')
    await talk(page,'ch03-reno','Что хотел показать Верне?')
    await object(page,'ch03-archive-code')
    for(const text of ['МП','1931','18']) await dialog.getByRole('button',{name:text,exact:true}).tap()
    await button(page,'Проверить архивный номер')
    await expect(dialog.getByRole('alert')).toBeVisible()
    for(let i=1;i<=3;i++) await dialog.getByRole('button',{name:'Убрать часть 1'}).tap()
    for(const text of ['МА','1930','17']) await dialog.getByRole('button',{name:text,exact:true}).tap()
    await shot(page,device,'11-archive')
    await button(page,'Проверить архивный номер')
    await object(page,'ch03-request')
    await expect(dialog).toContainText('Глава III завершена')
    if(device==='iphone') await auditDialog(page)
    await shot(page,device,'08-complete')
    await button(page,'Продолжить осмотр')
    await expect(page.getByRole('timer',{name:'Время ожидания'})).toBeVisible()
    if(device==='iphone') {
      await shot(page,device,'14-waiting')
      await expect(page.getByRole('timer',{name:'Время ожидания'})).toContainText('Ответ архива')
    }
    await page.reload()
    await expect(page.getByRole('timer',{name:'Время ожидания'})).toBeVisible()
    await object(page,'ch03-route')
    if(device==='iphone') await auditDialog(page)
    await page.getByRole('button',{name:'18:30',exact:true}).tap()
    await dialog.locator('.route-map-node--place').nth(0).tap()
    for(const [time,index] of [['18:45',1],['19:10',2]] as const) {
      await dialog.getByRole('button',{name:time,exact:true}).tap()
      await dialog.locator('.route-map-node--place').nth(index).tap()
    }
    await shot(page,device,'09-route')
    await button(page,'Проверить маршрут')
    await object(page,'ch03-meeting-desk')
    await object(page,'ch03-draft')
    if(device==='iphone') await auditDialog(page)
    await page.setViewportSize({width:device==='iphone'?390:768,height:568})
    await dialog.evaluate(el=>el.scrollBy({top:120,behavior:'instant'}))
    await page.setViewportSize({width,height})
    await waitForDialogScroll(dialog)
    await dialog.locator('[data-scrap-group="d-b"]').tap()
    await expect(dialog.locator('[data-scrap-group="d-b"]')).toHaveAttribute('aria-pressed','true')
    await dialog.locator('[data-scrap-group="d-c"]').tap()
    await expect(dialog.getByRole('status')).toContainText('Края не совпадают')
    await dialog.locator('[data-scrap-group="d-b"]').tap()
    const tile=dialog.locator('[data-scrap-group="d-a"]')
    await tile.scrollIntoViewIfNeeded()
    const box=(await tile.boundingBox())!
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2)
    await page.mouse.down()
    await page.mouse.move(box.x+box.width/2+12,box.y+box.height/2,{steps:3})
    await expect(dialog.locator('[data-pointer-dragging="true"]')).toBeVisible()
    await tile.dispatchEvent('pointercancel', {pointerId:1, pointerType:'mouse'})
    await expect(dialog.locator('[data-pointer-dragging="true"]')).toHaveCount(0)
    await page.mouse.up()
    const first=dialog.locator('[data-scrap-group="d-c"]'), second=dialog.locator('[data-scrap-group="d-a"]')
    await first.scrollIntoViewIfNeeded()
    const a=(await first.boundingBox())!,b=(await second.boundingBox())!
    await page.mouse.move(a.x+a.width/2,a.y+a.height/2)
    await page.mouse.down()
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:10})
    await expect(dialog.locator('[data-pointer-dragging="true"]')).toBeVisible()
    await page.mouse.up()
    await button(page,'Отменить ход')
    for(const id of ['d-c','d-a','d-c','d-e','d-c','d-d','d-c','d-f','d-c','d-g','d-c','d-b'])
      await dialog.locator(`[data-scrap-group="${id}"]`).tap()
    await shot(page,device,'10-draft')
    await button(page,'Проверить сборку')
    await expect(dialog).toHaveCount(0)
    const state=await (await page.request.get('/api/v1/game/ch03')).json()
    expect(state.stars).toEqual([0,1,2])
    expect(state.earned).toBe(40)
    expect((await (await page.request.get('/api/v1/me')).json()).balance).toBe(140)
    await page.reload()
    expect((await (await page.request.get('/api/v1/me')).json()).balance).toBe(140)
  } finally { await context.close() }
})
