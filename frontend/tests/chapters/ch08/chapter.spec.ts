import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { test, expect, devices, type Page, type APIRequestContext } from '@playwright/test'

const api = process.env.E2E_API_URL!
const headers = { 'X-Test-Token': process.env.E2E_CLOCK_TOKEN! }

async function openChapter(page: Page, request: APIRequestContext) {
  const created = await request.post(api+'/__test__/user', { headers })
  expect(created.ok()).toBeTruthy()
  const user = await created.json()
  const prep = await request.post(api+'/__test__/prepare-chapter', {
    headers, params: { email: user.email, number: 8 },
  })
  expect(prep.ok()).toBeTruthy()
  await page.goto('/#home')
  await page.getByLabel('Электронная почта').fill(user.email)
  await page.getByLabel('Пароль', { exact: true }).fill(user.password)
  await page.getByRole('button', { name: 'Войти' }).click()
  await expect(page.getByLabel('Баланс 100 ЛК')).toBeVisible()
  await page.evaluate(() => sessionStorage.setItem('game-chapter-player','ch08'))
  await page.goto('/#game')
  await page.getByRole('button', { name: /Начать главу|Продолжить/ }).click()
  await expect(page.locator('.scene-viewer')).toBeVisible()
}
async function object(page: Page, id: string, touch = false) {
  const close=page.getByRole('button',{name:'Закрыть сообщение'})
  if (await close.isVisible()) {
    await close.click({timeout:1000}).catch(async error=>{if(await close.isVisible())throw error})
  }
  const target=page.locator('[data-scene-object="ch08-'+id+'"], [data-travel-object="ch08-'+id+'"]')
  await expect(page.locator('.scene-viewer')).toHaveAttribute('aria-busy','false')
  await expect(target).toBeVisible()
  const response=page.waitForResponse(r=>r.url().includes('/game/ch08/action') &&
    r.request().postDataJSON()?.target==='ch08-'+id)
  if (touch) await target.tap()
  else await target.press('Enter')
  expect((await response).ok()).toBeTruthy()
  await expect(page.locator('.scene-viewer')).toHaveAttribute('aria-busy','false')
}
async function talk(page: Page, id: string, choice: string) {
  await object(page,id)
  await page.getByRole('dialog').getByRole('button',{name:choice}).click()
  await page.getByRole('dialog').getByRole('button',{name:'Продолжить',exact:true}).click()
}
async function board(page: Page, id: string, values: string[], title: string) {
  await object(page,id+'-board')
  const d=page.getByRole('dialog')
  await expect(d.getByRole('heading',{name:title,exact:true})).toBeVisible()
  if(id==='origin') {
    for(let i=0;i<4;i++) {
      await d.locator('.mini-doc-card').nth(i).click()
      await d.locator('[data-drawer="'+values[i]+'"]').click()
      if(i===0) {
        await d.getByRole('button',{name:'Отменить ход'}).click()
        await expect(d.locator('[data-drawer="'+values[i]+'"]')).toContainText('Пусто')
        await d.locator('.mini-doc-card').nth(i).click()
        await d.locator('[data-drawer="'+values[i]+'"]').click()
        await page.reload()
        await expect(d.getByRole('heading',{name:title,exact:true})).toBeVisible()
        await expect(d.locator('[data-drawer="'+values[i]+'"]')).not.toContainText('Пусто')
      }
    }
    for(let i=4;i<values.length;i++) await d.locator('.game-field select').nth(i-4).selectOption(values[i])
    await page.route('**/api/v1/game/ch08/action*',route=>route.abort('failed'),{times:1})
    await d.getByRole('button',{name:'Проверить сортировку'}).click()
    await expect(d.getByRole('alert')).toContainText('Нет связи с сервером')
    await d.getByRole('button',{name:'Проверить сортировку'}).click()
    await expect(d).toHaveCount(0)
    return
  }
  if(id==='motive') {
    for(let i=0;i<4;i++) {
      await d.locator('[data-doc-id="'+values[i]+'"]').click()
      await d.locator('[data-link-slot="'+i+'"]').click()
    }
    await d.locator('.game-field select').selectOption(values[4])
    await d.getByRole('button',{name:'Проверить связи'}).click()
    await expect(d).toHaveCount(0)
    return
  }
  const fields=d.locator('.ch08-slot select')
  if(id==='meeting') {
    const options=()=>fields.evaluateAll(selects=>selects.map(s=>Array.from((s as HTMLSelectElement).options).map(o=>o.value)))
    const before=await options()
    await page.reload()
    await expect(d.getByRole('heading',{name:title,exact:true})).toBeVisible()
    expect(await options()).toEqual(before)
  }
  if(id==='alias') await expect(d.getByRole('radio')).toHaveCount(12)
  else await expect(fields).toHaveCount(values.length)
  if(id==='folder') {
    await d.getByRole('button',{name:'Проверить папку'}).click()
    await expect(d.locator('.ch08-missing')).toHaveCount(3)
  }
  await d.locator('.ch08-card').last().click()
  if(id==='motive' && process.env.GAME_SCREENSHOT_DIR) {
    mkdirSync(process.env.GAME_SCREENSHOT_DIR,{recursive:true})
    await page.screenshot({path:join(process.env.GAME_SCREENSHOT_DIR,'ch08-motive.png'),animations:'disabled'})
  }
  if(id==='alias') {
    for(let i=0;i<values.length;i++) await d.locator('.ch08-slot').nth(i).locator('input[value="'+values[i]+'"]').check()
  } else {
    for(let i=0;i<values.length;i++) await fields.nth(i).selectOption(values[i])
  }
  if(id==='folder') {
    await fields.nth(1).selectOption('alibi')
    await d.getByRole('button',{name:'Проверить папку'}).click()
    await expect(d.getByRole('alert')).toBeVisible()
    await expect(fields.nth(0)).toHaveValue('m')
    await expect(fields.nth(2)).toHaveValue('c')
    await fields.nth(1).selectOption('o')
  }
  await d.getByRole('button',{name:id==='folder'?'Проверить папку':'Проверить связку'}).click()
  await expect(d).toHaveCount(0)
}

test('три связки, дополнительные задачи и ожидание', async ({page,request}) => {
  test.setTimeout(180000)
  await openChapter(page,request)
  await object(page,'go-counter')
  await talk(page,'laurent','Получить заверенную выписку')
  for(const id of ['ledger','red','tag','train','request']) await object(page,id)
  await talk(page,'reno','Принять письмо и выслушать объяснение')
  await object(page,'go-hotel-counter'); await object(page,'go-archive')
  await talk(page,'russo','Получить копию описи')
  for(const id of ['inventory','receipt','family','signature','exhibit','other']) await object(page,id)
  await object(page,'go-hotel-archive'); await object(page,'go-office')
  for(const id of ['claim','morel','log','plan','otherWitness']) await object(page,id)
  await object(page,'go-hotel-office'); await object(page,'go-gallery')
  for(const id of ['note','clara','hall','delorme']) await object(page,id)
  await object(page,'go-hotel-gallery'); await object(page,'go-desk'); await object(page,'editor')
  await board(page,'meeting',['note','clara','limits'],'Обстоятельства встречи')
  await board(page,'motive',['inventory','family','receipt','signature','limits'],'Собери мотив')
  await board(page,'opportunity',['claim','log','interval','gallery'],'Собери возможность')
  await board(page,'origin',['extract','certified','original','oral','laurent','russo'],'Оригинал или копия')
  await board(page,'alias',['reno','reno','letter','alias'],'Псевдоним Равеля')
  await board(page,'route',['laurent','train','hotel','red'],'Путь конверта')
  await board(page,'folder',['m','o','c'],'Финальная проверка папки')
  await object(page,'go-hotel-desk'); await object(page,'go-office'); await object(page,'transfer')
  await expect.poll(async()=> (await (await page.request.get('/api/v1/game/ch08')).json()).stars).toEqual([0,1,2])
  const game=await (await page.request.get('/api/v1/game/ch08')).json()
  expect(game.ends_at-game.server_now).toBeGreaterThan(86390)
  await page.reload()
  expect((await request.post(api+'/__test__/advance',{headers,params:{seconds:86400}})).ok()).toBeTruthy()
  await page.reload()
  await expect.poll(async()=> (await (await page.request.get('/api/v1/game/ch08')).json()).ready).toBeTruthy()
})

test('мобильные размеры и крупный план документа', async ({browser,request}) => {
  test.setTimeout(180000)
  for(const [w,h] of [[320,568],[375,667],[390,844],[430,932],[768,1024],[834,1194],[1024,768],[1440,900]]) {
    const context=await browser.newContext({...devices[w<700?'iPhone 13':'iPad Pro 11'],
      viewport:{width:w,height:h},deviceScaleFactor:1,baseURL:process.env.E2E_URL})
    try {
      const page=await context.newPage()
      await openChapter(page,request)
      for(const [width,height] of [[w,h],[h,w]]) {
        await page.setViewportSize({width,height})
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      }
      await page.setViewportSize({width:w,height:h})
      await object(page,'go-desk')
      const board=page.locator('[data-scene-object="ch08-motive-board"]')
      await expect(board).toBeVisible()
      if(w===390) {
        await object(page,'go-hotel-desk',true); await object(page,'go-archive',true)
        await talk(page,'russo','Получить копию описи')
        for(const id of ['inventory','receipt','family','signature','exhibit','other']) await object(page,id,true)
        await object(page,'go-hotel-archive',true); await object(page,'go-desk',true)
        await object(page,'motive-board',true)
        const d=page.getByRole('dialog')
        await expect(d.getByRole('heading',{name:'Собери мотив'})).toBeVisible()
        await d.locator('.mini-doc-card').last().tap()
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(w)
        if(process.env.GAME_SCREENSHOT_DIR) {
          mkdirSync(process.env.GAME_SCREENSHOT_DIR,{recursive:true})
          await page.screenshot({path:join(process.env.GAME_SCREENSHOT_DIR,'ch08-mobile.png'),animations:'disabled'})
        }
      }
    } finally { await context.close() }
  }
})
