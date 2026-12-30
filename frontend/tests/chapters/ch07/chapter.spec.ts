import { test, expect, devices, type Page, type APIRequestContext } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const api=process.env.E2E_API_URL!
const headers={'X-Test-Token':process.env.E2E_CLOCK_TOKEN!}

async function openChapter(page:Page,request:APIRequestContext) {
  const created=await request.post(api+'/__test__/user',{headers})
  expect(created.ok()).toBeTruthy()
  const user=await created.json()
  const prep=await request.post(api+'/__test__/prepare-chapter',{headers,params:{email:user.email,number:7}})
  expect(prep.ok()).toBeTruthy()
  await page.goto('/#home')
  await page.getByLabel('Электронная почта').fill(user.email)
  await page.getByLabel('Пароль',{exact:true}).fill(user.password)
  await page.getByRole('button',{name:'Войти'}).click()
  await expect(page.getByLabel('Баланс 100 ЛК')).toBeVisible()
  await page.evaluate(()=>sessionStorage.setItem('game-chapter-player','ch07'))
  await page.goto('/#game')
  await page.getByRole('button',{name:/Начать главу|Продолжить/}).click()
  await expect(page.locator('.scene-viewer')).toBeVisible()
}

async function object(page:Page,id:string,touch=false) {
  const target=page.locator('[data-scene-object="ch07-'+id+'"], [data-travel-object="ch07-'+id+'"]')
  await expect(page.locator('.scene-viewer')).toHaveAttribute('aria-busy','false')
  await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
  await expect(target).toBeVisible()
  const response=page.waitForResponse(r=>r.url().includes('/game/ch07/action') && r.request().postDataJSON()?.target==='ch07-'+id)
  if(touch) await target.tap()
  else await target.press('Enter')
  expect((await response).ok()).toBeTruthy()
  await expect(page.locator('.scene-viewer')).toHaveAttribute('aria-busy','false')
  await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
}
async function dialog(page:Page,title:string) {
  const d=page.getByRole('dialog')
  await expect(d.getByRole('heading',{name:title,exact:true})).toBeVisible()
  return d
}
async function shot(page:Page,name:string) {
  const dir=process.env.GAME_SCREENSHOT_DIR
  if(!dir) return
  const close=page.getByRole('button',{name:'Закрыть сообщение'})
  if(await close.isVisible()) await close.click()
  mkdirSync(dir,{recursive:true})
  await page.evaluate(async()=>{await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))})
  await page.screenshot({path:join(dir,'ch07-'+name+'.png'),animations:'disabled'})
}
async function selectRows(d:ReturnType<Page['getByRole']>,values:string[]) {
  const selects=d.locator('select')
  await expect(selects).toHaveCount(values.length)
  for(let i=0;i<values.length;i++) await selects.nth(i).selectOption(values[i])
}
async function journal(page:Page) {
  await object(page,'journal')
  const d=await dialog(page,'Журнал подготовки')
  for(const text of ['Объявлена готовность зала показа','Морель сообщил','Морель отметил','Героиня прибыла','Клара сообщила'])
    await d.getByRole('checkbox',{name:new RegExp(text)}).check()
  await page.reload()
  await expect(d.locator('[data-ch07-event]')).toHaveCount(5)
  const first=d.locator('[data-ch07-event]').first()
  await first.getByRole('button',{name:/Переместить:/}).scrollIntoViewIfNeeded()
  const handle=(await first.getByRole('button',{name:/Переместить:/}).boundingBox())!
  await page.mouse.move(handle.x+handle.width/2,handle.y+handle.height/2)
  await page.mouse.down()
  await page.mouse.move(handle.x+handle.width/2+12,handle.y+handle.height/2,{steps:4})
  await first.getByRole('button',{name:/Переместить:/}).dispatchEvent('pointercancel',{pointerId:1,pointerType:'mouse'})
  await page.mouse.up()
  await expect(d.locator('[data-pointer-dragging]')).toHaveCount(0)
  await d.getByRole('button',{name:'Раньше: Морель отметил Делорма возле галереи.'}).click()
  await d.getByRole('button',{name:'Позже: Морель сообщил, что вызвал инспектора.'}).click()
  await d.getByRole('button',{name:'Позже: Морель сообщил, что вызвал инспектора.'}).click()
  await d.getByRole('button',{name:'Проверить порядок'}).click()
  await expect(d).toHaveCount(0)
}
async function reachGallery(page:Page) {
  await object(page,'brief')
  await object(page,'to-entrance')
  await journal(page)
  await object(page,'arrival')
  await object(page,'entrance-hall')
  await object(page,'to-corridor')
  await object(page,'clara')
}

test('семь механик, ошибки, ожидание и награды',async({page,request})=>{
  test.setTimeout(240000)
  await openChapter(page,request)
  await reachGallery(page)
  await object(page,'plan')
  let d=await dialog(page,'План виллы')
  await d.getByRole('button',{name:'Приблизить план'}).click()
  await d.getByRole('button',{name:'Точка: За поворотом'}).click()
  await d.getByRole('button',{name:'Точка: Галерея'}).click()
  await selectRows(d,['heard','blocked'])
  await shot(page,'plan')
  await d.getByRole('button',{name:'Проверить план'}).click()
  await expect(d).toHaveCount(0)
  await object(page,'corridor-gallery')
  await shot(page,'gallery-desktop')
  await object(page,'morel')
  await object(page,'alibi-statement')
  await object(page,'porter-log')
  await object(page,'alibi')
  d=await dialog(page,'Проверка алиби')
  for (const name of ['Морель','Клара','Вызов']) await d.getByRole('button',{name:'Наложить на шкалу · '+name}).click()
  await d.getByRole('radio').first().check()
  await selectRows(d,['conflict','proof'])
  await d.getByRole('button',{name:'Проверить алиби'}).click()
  await expect(d.getByRole('alert')).toContainText('Отдели противоречие')
  await d.locator('select').nth(1).selectOption('limited')
  await d.getByRole('button',{name:'Проверить алиби'}).click()
  await expect(d).toHaveCount(0)
  await object(page,'gallery-niche')
  await object(page,'paper')
  await object(page,'note')
  d=await dialog(page,'Обрывок записки')
  const piece=d.getByRole('button',{name:'Фрагмент: Делорму.'})
  const slot=d.getByRole('button',{name:/Место 1/})
  const a=(await piece.boundingBox())!, b=(await slot.boundingBox())!
  await page.mouse.move(a.x+a.width/2,a.y+a.height/2)
  await page.mouse.down()
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:10})
  await page.mouse.up()
  await d.getByRole('button',{name:'Отменить ход'}).click()
  for(const [text,position] of [['Делорму.',1],['Встретимся в нише',2],['у галереи',3],['перед картиной',4],['«Вечерняя бухта».',5],['Артур Верне',6]]) {
    await d.getByRole('button',{name:'Фрагмент: '+text,exact:true}).click()
    await d.getByRole('button',{name:new RegExp('Место '+position)}).click()
  }
  await shot(page,'note')
  await d.getByRole('button',{name:'Проверить записку'}).click()
  await expect(d).toHaveCount(0)
  await object(page,'niche-inspector')
  await object(page,'timeline')
  d=await dialog(page,'Хронология последних минут')
  for(const text of ['Объявлена готовность зала показа','Морель видел','Героиня прибыла','Клара услышала','Морель вызвал'])
    await d.getByRole('checkbox',{name:new RegExp(text)}).check()
  await selectRows(d,['porter','morel','arrival','clara','call'])
  await d.locator('ol').scrollIntoViewIfNeeded()
  await shot(page,'timeline')
  await d.getByRole('button',{name:'Проверить порядок'}).click()
  await expect(d).toHaveCount(0)
  await object(page,'transfer')
  d=await dialog(page,'Передача хронологии')
  await selectRows(d,['porter','ready','morel','location','arrival','arrived','clara','sound','call','called','note','intent'])
  await d.getByRole('button',{name:'Передать материалы'}).click()
  await expect(d).toHaveCount(0)
  let state=await (await page.request.get('/api/v1/game/ch07')).json()
  expect(state.finished).toBeTruthy()
  expect(state.waits[0].id).toBe('ch07-copies')
  await object(page,'classify')
  d=await dialog(page,'Кто что знает')
  await selectRows(d,['reported','seen','guess','heard','seen','reported','heard','guess','reported','seen'])
  await d.getByRole('button',{name:'Проверить классификацию'}).click()
  await expect(d).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.scene-viewer')).toBeVisible()
  state=await (await page.request.get('/api/v1/game/ch07')).json()
  expect(state.stars).toEqual([0,1,2])
  expect((await (await page.request.get('/api/v1/me')).json()).balance).toBe(140)
  expect((await request.post(api+'/__test__/advance',{headers,params:{seconds:86400}})).ok()).toBeTruthy()
  await page.reload()
  await expect.poll(async()=> (await (await page.request.get('/api/v1/game/ch07')).json()).ready).toBeTruthy()
})

test('портретные сцены и сенсорное управление',async({browser,request})=>{
  test.setTimeout(240000)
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
      await object(page,'brief',true)
      await object(page,'to-entrance',true)
      await journal(page)
      await object(page,'arrival',true)
      await object(page,'entrance-hall',true)
      await object(page,'to-corridor',true)
      if(w===390 || w===834) await shot(page,'corridor-'+w)
      await object(page,'clara',true)
      if(w===390) {
        await object(page,'plan',true)
        let d=await dialog(page,'План виллы')
        await shot(page,'plan-390')
        await d.getByRole('button',{name:'Точка: За поворотом'}).tap()
        await d.getByRole('button',{name:'Точка: Галерея'}).tap()
        await page.keyboard.press('Escape')
        await object(page,'corridor-gallery',true)
        await shot(page,'gallery-390')
        await object(page,'morel',true)
        await object(page,'alibi-statement',true)
        await object(page,'porter-log',true)
        await object(page,'alibi',true)
        d=await dialog(page,'Проверка алиби')
        for (const name of ['Морель','Клара','Вызов']) await d.getByRole('button',{name:'Наложить на шкалу · '+name}).tap()
        await d.getByRole('radio').first().check()
        await selectRows(d,['conflict','limited'])
        await d.getByRole('button',{name:'Проверить алиби'}).tap()
        await object(page,'gallery-niche',true)
        await object(page,'paper',true)
        await object(page,'note',true)
        d=await dialog(page,'Обрывок записки')
        for(const [text,position] of [['Делорму.',1],['Встретимся в нише',2],['у галереи',3],['перед картиной',4],['«Вечерняя бухта».',5],['Артур Верне',6]]) {
          await d.getByRole('button',{name:'Фрагмент: '+text,exact:true}).tap()
          await d.getByRole('button',{name:new RegExp('Место '+position)}).tap()
        }
        await d.locator('.ch07-note-board').scrollIntoViewIfNeeded()
        await shot(page,'note-390')
        await d.getByRole('button',{name:'Проверить записку'}).tap()
      }
    } finally {await context.close()}
  }
})
