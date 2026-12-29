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
  const dir=resolve('..','docs','chapters','ch03','screenshots',device)
  mkdirSync(dir,{recursive:true})
  const toast=page.getByRole('button',{name:'Закрыть сообщение'})
  if(await toast.isVisible() && !await page.getByRole('dialog').count()) await toast.tap()
  await page.screenshot({path:resolve(dir,name+'.jpg'),quality:80,animations:'disabled'})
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
    await shot(page,device,'02-register')
    await page.locator('[data-drop="r12"]').tap()
    await page.locator('[data-drop="t09"]').tap()
    await button(page,'Подтвердить гипотезу')
    await expect(page.getByRole('status').last()).toContainText('Номер багажа')
    await page.locator('[data-drop="t07"]').tap()
    await shot(page,device,'03-match')
    await button(page,'Подтвердить гипотезу')
    await object(page,'ch03-counter-hall')
    await object(page,'ch03-to-promenade')
    await shot(page,device,'04-promenade')
    await object(page,'ch03-to-meeting')
    await shot(page,device,'05-meeting')
    await talk(page,'ch03-klara','Вы встречались с Рено?')
    await object(page,'ch03-letter')
    await expect(page.getByRole('dialog')).toContainText('Для печати оставьте фамилию Равель.')
    await shot(page,device,'06-letter')
    await button(page,'Убрать письмо')
    await object(page,'ch03-meeting-desk')
    await object(page,'ch03-proof')
    const dialog=page.getByRole('dialog')
    const add=(title:string)=>dialog.locator('.ch03-source').filter({hasText:title}).getByRole('button',{name:'Добавить в связь'})
    for(const title of ['Меню отеля','Запись № 12','Багаж № 7']) await add(title).tap()
    await button(page,'Рено публиковался под именем Равель')
    await button(page,'Проверить вывод')
    await expect(dialog.getByRole('alert')).toBeVisible()
    await dialog.locator('.ch03-source').filter({hasText:'Меню отеля'}).getByRole('button',{name:'Убрать из связи'}).tap()
    await add('Письмо редактору').tap()
    await dialog.locator('.ch03-source').filter({hasText:'Письмо редактору'}).getByRole('button',{name:'Письмо редактору'}).tap()
    await expect(dialog).toContainText('Мой багаж № 7')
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
    await shot(page,device,'08-complete')
    await button(page,'Продолжить осмотр')
    await expect(page.getByRole('timer',{name:'Время ожидания'})).toBeVisible()
    await page.reload()
    await expect(page.getByRole('timer',{name:'Время ожидания'})).toBeVisible()
    await object(page,'ch03-route')
    await page.getByRole('button',{name:'18:30',exact:true}).tap()
    await dialog.getByRole('button',{name:/Отель Поставить время/}).first().tap()
    for(const [time,index] of [['18:45',1],['19:10',2]] as const) {
      await dialog.getByRole('button',{name:time,exact:true}).tap()
      await dialog.locator('.ch03-route-map button').nth(index).tap()
    }
    await shot(page,device,'09-route')
    await button(page,'Проверить маршрут')
    await object(page,'ch03-meeting-desk')
    await object(page,'ch03-draft')
    await dialog.locator('[data-drop="d-b"]').tap()
    await dialog.locator('[data-drop="d-c"]').tap()
    await expect(dialog.getByRole('status')).toContainText('Края не совпадают')
    const tile=dialog.locator('[data-drop="d-a"]')
    await tile.scrollIntoViewIfNeeded()
    const box=(await tile.boundingBox())!
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2)
    await page.mouse.down()
    await page.mouse.move(box.x+box.width/2+12,box.y+box.height/2,{steps:3})
    await expect(dialog.locator('.ch03-ghost')).toBeVisible()
    await tile.dispatchEvent('pointercancel', {pointerId:1, pointerType:'mouse'})
    await expect(dialog.locator('.ch03-ghost')).toHaveCount(0)
    await page.mouse.up()
    await drag(page,'d-c','d-a')
    await button(page,'Отменить ход')
    for(const id of ['d-c','d-a','d-c','d-e','d-c','d-d','d-c','d-f','d-c','d-g','d-c','d-b'])
      await dialog.locator(`[data-drop="${id}"]`).tap()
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
