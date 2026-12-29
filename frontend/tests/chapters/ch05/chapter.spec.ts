import { test, expect, devices, type Page, type APIRequestContext } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const api = process.env.E2E_API_URL!
const headers = { 'X-Test-Token': process.env.E2E_CLOCK_TOKEN! }

async function openChapter(page: Page, request: APIRequestContext) {
  const created = await request.post(api+'/__test__/user', { headers })
  expect(created.ok()).toBeTruthy()
  const user = await created.json()
  expect((await request.post(api+'/__test__/prepare-chapter', {
    headers, params: { email: user.email, number: 5 }
  })).ok()).toBeTruthy()
  await page.goto('/#home')
  await page.getByLabel('Электронная почта').fill(user.email)
  await page.getByLabel('Пароль', { exact: true }).fill(user.password)
  await page.getByRole('button', { name: 'Войти' }).click()
  await expect(page.getByLabel('Баланс 100 ЛК')).toBeVisible()
  await page.evaluate(() => sessionStorage.setItem('game-chapter-player','ch05'))
  await page.goto('/#game')
  await page.getByRole('button', { name: /Начать главу|Продолжить/ }).click()
  await expect(page.locator('.scene-picture img')).toBeVisible()
}

async function object(page: Page, id: string, touch=false) {
  const button = page.locator('[data-scene-object="ch05-'+id+'"], [data-travel-object="ch05-'+id+'"]')
  await expect(button).toBeVisible()
  await expect(button).toBeEnabled()
  const response=page.waitForResponse(r=>{
    if(!r.url().includes('/game/ch05/action')||r.request().method()!=='POST')return false
    const body=r.request().postDataJSON()
    return body?.kind==='interact'&&body?.target==='ch05-'+id
  })
  if(touch)await button.tap()
  else {
    // Keyboard activation also exercises the accessible alternative to scene gestures.
    await button.focus()
    await button.press('Enter')
  }
  expect((await response).ok()).toBeTruthy()
  await expect(page.locator('.scene-viewer')).toHaveAttribute('aria-busy','false')
}
async function closeDialog(page: Page) {
  await page.getByRole('dialog').getByRole('button',{name:'Закрыть'}).click()
}
async function shot(page: Page, name: string, width: number) {
  const root = process.env.E2E_ARTIFACT_DIR
  if (!root || ![390,834].includes(width)) return
  const dir = join(root,'ch05-shots')
  mkdirSync(dir,{recursive:true})
  await page.locator('.scene-picture img').evaluate(async el => (el as HTMLImageElement).decode().catch(()=>{}))
  await page.screenshot({path:join(dir,width+'-'+name+'.png'),animations:'disabled'})
}
async function solveCargo(page: Page, width: number) {
  const d=page.getByRole('dialog'), hint=d.getByRole('button',{name:'Подсказка',exact:true})
  for(let level=0;level<3;level++){
    await shot(page,'cargo-'+level,width)
    await hint.click()
    await expect(d.getByRole('status').last()).toContainText('препятствия')
    await hint.click()
    await expect(d.getByRole('status').last()).toContainText('Начни с ящика')
    await hint.click()
    const text=await d.getByRole('status').last().textContent()
    const moves=[...(text||'').matchAll(/(\d+) → (\d+)/g)]
    expect(moves.length).toBeGreaterThanOrEqual(6)
    for(let i=0;i<moves.length;i++){
      const [,id,pos]=moves[i]
      await d.getByRole('button',{name:new RegExp('Ящик '+id+',')}).click()
      await d.getByRole('button',{name:new RegExp('Позиция '+pos+'$')}).click()
      if(level===0&&i===0){
        await d.getByRole('button',{name:'Отмена',exact:true}).click()
        await d.getByRole('button',{name:'Сброс',exact:true}).click()
        await d.getByRole('button',{name:new RegExp('Ящик '+id+',')}).click()
        await d.getByRole('button',{name:new RegExp('Позиция '+pos+'$')}).click()
      }
    }
    const finish=d.getByRole('button',{name:level===2?'Завершить схему':'Следующий участок'})
    await expect(finish).toBeEnabled()
    await shot(page,'cargo-solved-'+level,width)
    await finish.click()
  }
  await expect(d).toBeHidden()
}

test('сюжет, документы, склад и награды на телефоне и планшете',async({browser,request})=>{
  test.setTimeout(240000)
  for(const [width,height] of [[390,844],[834,1194]]){
    const device=width===390?devices['iPhone 13']:devices['iPad Pro 11']
    const context=await browser.newContext({...device,viewport:{width,height},baseURL:process.env.E2E_URL})
    try {
      const page=await context.newPage()
      await openChapter(page,request)
      await shot(page,'quay',width)
      await object(page,'copy')
      await object(page,'to-gate')
      await shot(page,'gate',width)
      await object(page,'clerk')
      await page.getByRole('button',{name:'Что помните о ящике с картиной?'}).click()
      await page.getByRole('button',{name:'Продолжить',exact:true}).click()
      await object(page,'into')
      await shot(page,'warehouse',width)
      await object(page,'cargo')
      await solveCargo(page,width)
      await object(page,'desk')
      await shot(page,'desk',width)
      await object(page,'ledger')
      const dialog=page.getByRole('dialog')
      await shot(page,'ledger',width)
      await dialog.getByRole('button',{name:'Далее →'}).click()
      await dialog.getByRole('button',{name:/№ 47 · Вечерняя бухта/}).click()
      await shot(page,'find',width)
      for(const field of ['Номер','Дата','Название'])await dialog.getByLabel(field,{exact:true}).check()
      await dialog.getByRole('button',{name:'Проверить документы'}).click()
      await expect(dialog).toBeHidden()
      await object(page,'order')
      await shot(page,'order',width)
      await page.getByRole('button',{name:'Заказать копию журнала выдачи',exact:true}).click()
      await page.getByRole('button',{name:'Продолжить',exact:true}).click()
      await shot(page,'waiting',width)
      expect((await request.post(api+'/__test__/advance',{headers,params:{seconds:86400}})).ok()).toBeTruthy()
      await page.reload()
      await expect(page.locator('.scene-picture img')).toBeVisible()
      await object(page,'to-archive')
      await shot(page,'archive',width)
      await object(page,'issue')
      await dialog.getByRole('button',{name:/№ 47 · Вечерняя бухта/}).click()
      for(const field of ['Номер','Дата','Квитанция'])await dialog.getByLabel(field,{exact:true}).check()
      await dialog.getByLabel('Анри Делорм',{exact:true}).check()
      await dialog.getByRole('button',{name:'Проверить документы'}).click()
      await expect(dialog).toBeHidden()
      await object(page,'signature')
      await dialog.getByRole('button',{name:/№ 47 · Вечерняя бухта/}).click()
      await dialog.getByRole('button',{name:/Квитанция К-47/}).click()
      for(const name of ['Наклон подписей','Петля подписей','Подчёркивание подписей'])
        await dialog.getByRole('group',{name}).getByLabel('Совпадает',{exact:true}).check()
      await dialog.getByLabel(/Делорм связан с оформлением/).check()
      await shot(page,'signature',width)
      await dialog.getByRole('button',{name:'Проверить документы'}).click()
      await expect(dialog).toBeHidden()
      await object(page,'summary')
      await expect(page.getByRole('dialog').getByRole('heading',{name:'Глава V завершена'})).toBeVisible()
      await shot(page,'complete',width)
      await page.getByRole('button',{name:'Продолжить осмотр'}).click()
      await object(page,'back-desk')
      await object(page,'back-warehouse')
      await object(page,'similar')
      await dialog.getByRole('button',{name:/№ 74 · Утро в порту/}).click()
      for(const field of ['Номер','Название','Художник','Секция','Квитанция'])await dialog.getByLabel(field,{exact:true}).check()
      await dialog.getByRole('button',{name:'Проверить документы'}).click()
      await expect.poll(async()=> (await (await page.request.get('/api/v1/game/ch05')).json()).stars).toEqual([0,1,2])
    } finally {await context.close()}
  }
})

test('размеры, поворот и сенсорное управление',async({browser,request})=>{
  test.setTimeout(240000)
  for(const [width,height] of [[320,568],[375,667],[390,844],[430,932],[768,1024],[834,1194],[820,1180],[1024,1366]]){
    const context=await browser.newContext({...devices[width<700?'iPhone 13':'iPad Pro 11'],
      viewport:{width,height},baseURL:process.env.E2E_URL,reducedMotion:'reduce'})
    try{
      const page=await context.newPage()
      await openChapter(page,request)
      for(const viewport of [{width,height},{width:height,height:width}]){
        await page.setViewportSize(viewport)
        await expect(page.locator('.scene-picture img')).toBeVisible()
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width)
      }
      await page.setViewportSize({width,height})
      await object(page,'copy',true)
      await object(page,'to-gate',true)
      await object(page,'clerk',true)
      await page.getByRole('button',{name:'Что помните о ящике с картиной?'}).tap()
      await page.getByRole('button',{name:'Продолжить',exact:true}).tap()
      await object(page,'into',true)
      await object(page,'cargo',true)
      const dialog=page.getByRole('dialog')
      await expect(dialog.locator('.port-grid')).toBeVisible()
      expect(await dialog.locator('.port-grid').evaluate(el=>el.getBoundingClientRect().width)).toBeGreaterThan(200)
      for(let i=0;i<3;i++)await dialog.getByRole('button',{name:'Подсказка',exact:true}).tap()
      await expect(dialog.getByLabel('Допустимые позиции')).toBeVisible()
      await closeDialog(page)
    }finally{await context.close()}
  }
})

test('перетаскивание и отмена указателя',async({browser,request})=>{
  test.setTimeout(120000)
  const context=await browser.newContext({viewport:{width:834,height:1194},baseURL:process.env.E2E_URL})
  try{
    const page=await context.newPage()
    await openChapter(page,request)
    await object(page,'copy')
    await object(page,'to-gate')
    await object(page,'clerk')
    await page.getByRole('button',{name:'Что помните о ящике с картиной?'}).click()
    await page.getByRole('button',{name:'Продолжить',exact:true}).click()
    await object(page,'into')
    await object(page,'cargo')
    const dialog=page.getByRole('dialog')
    for(let i=0;i<3;i++)await dialog.getByRole('button',{name:'Подсказка',exact:true}).click()
    const hint=(await dialog.getByRole('status').last().textContent())!.match(/Решение: (\d+) → (\d+)/)!
    const crate=dialog.getByRole('button',{name:new RegExp('Ящик '+hint[1]+',')})
    await crate.scrollIntoViewIfNeeded()
    const grid=await dialog.locator('.port-grid').boundingBox(),box=await crate.boundingBox()
    expect(grid&&box).toBeTruthy()
    const horizontal=(await crate.getAttribute('aria-label'))!.includes('горизонтально')
    const cell=grid!.width/6
    const current=Math.round(horizontal?(box!.x-grid!.x)/cell:(box!.y-grid!.y)/cell)
    const delta=(Number(hint[2])-1-current)*cell
    const x=box!.x+box!.width/2,y=box!.y+box!.height/2
    await page.mouse.move(x,y)
    await page.mouse.down()
    await crate.dispatchEvent('pointercancel',{pointerId:1,pointerType:'mouse'})
    await page.mouse.up()
    await expect(dialog.getByRole('button',{name:'Отмена',exact:true})).toBeDisabled()
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x+(horizontal?delta:0),y+(horizontal?0:delta),{steps:8})
    await page.mouse.up()
    await expect(dialog.getByRole('button',{name:'Отмена',exact:true})).toBeEnabled()
    await dialog.getByRole('button',{name:'Отмена',exact:true}).click()
    await expect(dialog.getByText('Ход отменён.')).toBeVisible()
  }finally{await context.close()}
})
