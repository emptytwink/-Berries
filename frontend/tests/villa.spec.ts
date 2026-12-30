import { test, expect, type Page, type APIRequestContext } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { world } from './adventure-helpers'

const api=process.env.E2E_API_URL||'http://127.0.0.1:18761'
const headers={'X-Test-Token':process.env.E2E_CLOCK_TOKEN||'local-villa-test-clock-2026'}
async function click(page:Page,name:string) {
  await page.getByRole('dialog').getByRole('button',{name,exact:true}).tap()
}
async function object(page:Page,id:string) {
  if(id==='villa-gallery-corridor'){
    await page.getByRole('button',{name:'В коридор',exact:true}).tap()
    await page.waitForTimeout(380)
    return
  }
  const el=page.locator(`[data-scene-object="${id}"], [data-travel-object="${id}"]`)
  await expect(el).toBeVisible()
  await el.tap()
  await page.waitForTimeout(380)
}
async function deduction(page:Page,answers:string[]) {
  const dialog=page.getByRole('dialog')
  await expect(dialog.locator('.deduction-question')).toBeVisible()
  for(const [i,answer] of answers.entries()){
    await expect(dialog.getByRole('button',{name:'Вопрос '+(i+1),exact:true})).toHaveAttribute('aria-current','step')
    const field=dialog.locator('.deduction-input')
    if(await field.count())await field.fill(answer)
    else await dialog.getByRole('radio',{name:answer,exact:true}).check()
    await click(page,i===answers.length-1?'Проверить выводы':'Дальше')
  }
  await expect(dialog).toHaveCount(0)
}
async function shot(page:Page,name:string,project:string) {
  if(process.env.VILLA_SCREENSHOTS!=='1')return
  if(process.env.VILLA_SHOT_FILTER&&!process.env.VILLA_SHOT_FILTER.split(',').some(s=>name.includes(s)))return
  const toast=page.getByRole('button',{name:'Закрыть сообщение'})
  if(await toast.isVisible()&&await page.getByRole('dialog').count()===0)
    await toast.tap({timeout:1000}).catch(()=>{})
  const dir=resolve(process.env.VILLA_SCREENSHOT_DIR||fileURLToPath(new URL('../../docs/screenshots/chapter-2/',import.meta.url)),project)
  mkdirSync(dir,{recursive:true})
  await expect.poll(()=>page.locator('.scene-picture img').evaluate((i:HTMLImageElement)=>i.complete&&i.naturalWidth>0)).toBe(true)
  await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
  await page.waitForTimeout(550)
  await page.screenshot({path:resolve(dir,name+'.png'),scale:name==='03-plan-desktop'?'css':'device'})
}
async function firstChapter(page:Page,request:APIRequestContext) {
  const user=await (await request.post(api+'/__test__/user',{headers})).json()
  await page.goto('/#home')
  await page.getByLabel('Электронная почта').fill(user.email)
  await page.getByLabel('Пароль',{exact:true}).fill(user.password)
  await page.getByRole('button',{name:'Войти'}).tap()
  await page.goto('/#game')
  await page.getByRole('button',{name:'Начать главу'}).tap()
  const next=()=>world(page,true)
  await next();await next()
  await click(page,'Открыть конверт');await click(page,'Убрать письмо')
  await next();await click(page,'Подобрать')
  await next();await click(page,'Подобрать')
  await next();await next();await click(page,'Применить · Ключ')
  for(const [i,t] of ['Для шкатулки нужны','три дорожных числа.','Сначала найди','номер вагона,',
    'затем найди','номер места,','а последним возьми','номер багажа.'].entries()){
    await click(page,t);await click(page,'Место '+(i+1))
  }
  await click(page,'Проверить сборку')
  await next()
  await next();await click(page,'Осмотреть')
  await next()
  await page.getByRole('dialog').getByRole('button',{name:/гранд-отель/}).tap()
  await click(page,'Продолжить')
  await next()
  const dialog=page.getByRole('dialog')
  await dialog.getByRole('button',{name:'Убавить 5 минут'}).tap()
  await dialog.getByRole('radio',{name:'Экспресс',exact:true}).check()
  await dialog.getByLabel('3. Сколько минут до прибытия?').fill('15')
  await click(page,'Проверить')
  await next();await click(page,'Подобрать')
  await next();await click(page,'Подобрать')
  await next();await next()
  await dialog.getByRole('button',{name:/оставил/}).tap();await click(page,'Продолжить')
  await next();await next();await click(page,'Применить · Лупа')
  for(const [i,entry] of ['№ 12 · В. Равель','№ 8 · К. Вальмон','№ 5 · А. Моро'].entries()){
    await click(page,entry);await click(page,'Место '+(i+1))
  }
  await click(page,'Проверить')
  await next();await dialog.getByRole('button',{name:/Зелёный/}).tap()
  await next();await next();await next();await click(page,'Осмотреть');await click(page,'Убрать письмо')
  await next()
  await dialog.getByLabel('Код',{exact:true}).fill('247');await click(page,'Открыть замок')
  await next()
  await dialog.getByLabel('Сдвиг кольца').fill('3')
  await click(page,'Прочитать записку');await click(page,'Убрать в блокнот')
  await request.post(api+'/__test__/advance?seconds=18000',{headers})
  await page.reload()
  await page.getByRole('button',{name:'Отправиться на виллу'}).tap()
  await expect(page.locator('.scene-viewer')).toHaveAttribute('aria-label','Сцена: Вход на виллу')
}

for(const optional of [false,true])test('вилла '+(optional?'с тремя звёздами':'основной маршрут'),async({page,request},info)=>{
  test.skip(process.env.VILLA_E2E!=='1','Нужен изолированный сервер backend/tests/e2e_server.py')
  await firstChapter(page,request)
  const capture=(name:string)=>optional?shot(page,name,info.project.name):Promise.resolve()
  await capture('01-entrance')
  if(optional){
    for(const [width,height] of [[320,568],[375,667],[430,932],[768,1024],[844,390],[1194,834]]){
      await page.setViewportSize({width,height})
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      await expect.poll(async()=>{
        const box=await page.locator('[data-scene-object="villa-invite"]').boundingBox()
        return !!box&&box.x>=-1&&box.x+box.width<=width+1
      }).toBe(true)
    }
    await page.setViewportSize({width:info.project.name==='iphone'?390:834,height:info.project.name==='iphone'?844:1194})
  }
  await object(page,'villa-invite');await click(page,'Осмотреть')
  await object(page,'villa-enter')
  await capture('02-hall')
  await object(page,'villa-morel')
  await click(page,'Где состоится показ картины?');await click(page,'Продолжить')
  await object(page,'villa-plan')
  await expect(page.getByRole('dialog').getByRole('heading',{name:'План виллы'})).toBeVisible()
  await expect(page.getByRole('dialog')).toContainText('Одинаковые по рисунку фрагменты можно менять местами.')
  await capture('03-plan-empty')
  const dialog=page.getByRole('dialog'),cell=(x:number,y:number)=>dialog.getByRole('button',{name:`Клетка ${x+1}, ${y+1}`,exact:true})
  const tile=(id:string)=>dialog.getByRole('button',{name:'Фрагмент '+id.toUpperCase(),exact:true})
  if(optional&&info.project.name==='iphone') {
    const original=page.viewportSize()!
    await page.setViewportSize({width:1440,height:900})
    await expect.poll(()=>dialog.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(1)
    await capture('03-plan-desktop')
    await page.setViewportSize(original)
  }
  // Real pointer drag, with an on-board preview.
  await tile('c').scrollIntoViewIfNeeded()
  const a=(await tile('c').boundingBox())!,b=(await cell(1,1).boundingBox())!
  await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down()
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:10})
  await expect(dialog.locator('.plan-preview')).toBeVisible()
  await capture('04-drag')
  await page.mouse.up()
  await expect(dialog.getByRole('status')).toContainText('Установлено 1 из 7')
  await click(page,'Отменить ход')
  // A fragment may be placed on any free cells, even with mismatched walls.
  await tile('a').tap();await cell(2,1).tap()
  await expect(dialog.getByRole('status')).toContainText('Установлено 1 из 7')
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await click(page,'Отменить ход')
  if(optional){
    // Swapping the two equally sized fragments fills the grid but breaks the plan.
    for(const [id,x,y] of [['a',0,0],['b',3,2],['c',1,1],['d',1,2],['e',0,2],['f',3,0],['g',2,3]] as const){
      await tile(id).tap();await cell(x,y).tap()
    }
    await click(page,'Проверить план')
    await expect(dialog.getByRole('alert')).toBeVisible()
    await click(page,'Сбросить');await click(page,'Очистить')
    await expect(dialog.getByRole('status')).toContainText('Установлено 0 из 7')
    await expect(dialog.getByRole('alert')).toHaveCount(0)
  }
  for(const [id,x,y] of [['a',0,0],['b',3,0],['c',1,1],['d',1,2],['e',0,2],['f',3,2],['g',2,3]] as const){
    await tile(id).tap()
    await cell(x,y).tap()
    if(id==='c'){
      await capture('05-plan-partial')
      await page.reload()
      await expect(dialog.getByRole('status')).toContainText('Установлено 3 из 7')
    }
  }
  await capture('06-plan-complete')
  await page.setViewportSize({width:info.project.name==='iphone'?844:1194,height:info.project.name==='iphone'?390:834})
  await expect(dialog.getByRole('button',{name:'Проверить план'})).toBeEnabled()
  await page.setViewportSize({width:info.project.name==='iphone'?390:834,height:info.project.name==='iphone'?844:1194})
  await click(page,'Проверить план')
  await object(page,'villa-hall-corridor')
  await expect(page.locator('.scene-viewer')).toHaveAttribute('aria-label','Сцена: Коридор виллы')
  await capture('07-corridor')
  await object(page,'villa-corridor-gallery')
  await expect(page.locator('.scene-viewer')).toHaveAttribute('aria-label','Сцена: Галерея Верне')
  await capture('08-gallery')
  await object(page,'villa-gallery-fall');await click(page,'Осмотреть')
  if(optional){
    await page.setViewportSize({width:info.project.name==='iphone'?844:1194,height:info.project.name==='iphone'?390:834})
    await expect(page.locator('[data-scene-object="villa-inspector"]')).toBeVisible()
    await capture('19-gallery-landscape')
    await page.setViewportSize({width:info.project.name==='iphone'?390:834,height:info.project.name==='iphone'?844:1194})
  }
  await object(page,'villa-inspector');await click(page,'Сообщить о падении');await click(page,'Продолжить')
  await object(page,'villa-folder')
  await expect(dialog.getByRole('heading',{name:'Папка картины'})).toBeVisible()
  await capture('09-folder');await click(page,'Осмотреть')
  await object(page,'villa-note');await click(page,'Подобрать')
  await expect(dialog.getByText('Запись сохранена в блокноте')).toBeVisible()
  await capture('10-note');await click(page,'Убрать письмо')
  await object(page,'villa-mark');await click(page,'Осмотреть')
  await object(page,'villa-gallery-corridor');await object(page,'villa-corridor-hall')
  await object(page,'villa-archive');await capture('16-archive');await deduction(page,['60','40','R-12'])
  await object(page,'villa-hall-corridor');await object(page,'villa-corridor-gallery')
  await object(page,'villa-filecheck');await capture('17-filecheck');await deduction(page,['G-4','21:28','16','После объявления готовности'])
  await object(page,'villa-delorme')
  await expect(dialog.getByRole('heading',{name:'Позвать Делорма'})).toBeVisible()
  await capture('11-delorme')
  await click(page,'Где вы были во время показа?');await click(page,'Продолжить')
  await object(page,'villa-alibi');await capture('18-alibi');await deduction(page,['21:42','21:52','21:47 — Делорм в галерее','Присутствие не доказывает причину падения'])
  await object(page,'villa-hand');await click(page,'Применить · Записка Верне')
  await expect(dialog.getByRole('heading',{name:'Глава II завершена'})).toBeVisible()
  await capture('14-complete');await click(page,'Продолжить осмотр')
  await expect(page.getByRole('timer',{name:'Время ожидания'})).toContainText('До продолжения')
  await capture('15-wait')
  if(optional){
    await page.getByRole('button',{name:'В коридор',exact:true}).tap()
    await page.waitForTimeout(450);await object(page,'villa-corridor-hall')
    await object(page,'villa-seating')
    await expect(dialog.getByRole('heading',{name:'Рассадка гостей'})).toBeVisible()
    await capture('12-seating')
    const seat=(i:number)=>dialog.locator(`[data-seat="${i}"]`)
    for(const [name,i] of [['Верне',0],['Клара',1],['Рено',2]] as const){
      await dialog.getByRole('button',{name,exact:true}).tap();await seat(i).tap()
      if(i===1)await capture('12-seating-placed')
    }
    await click(page,'Проверить рассадку')
    await expect(dialog).toHaveCount(0)
    await object(page,'villa-log')
    await expect(dialog.getByRole('heading',{name:'Журнал подготовки'})).toBeVisible()
    await capture('13-journal')
    await expect(dialog.getByText(/Зал показа я объявил готовым/)).toBeVisible()
    await dialog.getByRole('button',{name:'21:50 — объявлена готовность столовой'}).tap()
    await dialog.getByRole('button',{name:'21:45 — проверен свет в столовой'}).tap()
    await dialog.getByRole('radio',{name:'К объявлению свет уже проверили, напитки подали позже.'}).check()
    await click(page,'Проверить улику')
    await expect(dialog.getByRole('alert')).toBeVisible()
    await dialog.getByRole('button',{name:/1\. Объявление/}).tap()
    await dialog.getByRole('button',{name:'21:40 — объявлена готовность зала показа'}).tap()
    await dialog.getByRole('button',{name:'21:35 — проверен свет над «Вечерней бухтой»'}).tap()
    await dialog.getByRole('radio',{name:'К объявлению свет уже проверили, напитки подали позже.'}).check()
    await click(page,'Проверить улику')
    await expect(dialog).toHaveCount(0)
  }
  await page.reload()
  await expect(page.getByRole('timer',{name:'Время ожидания'})).toBeVisible()
  const state=await page.evaluate(async()=>await (await fetch('/api/v1/game/villa')).json())
  expect(state.stars).toEqual(optional?[0,1,2]:[0])
  await request.post(api+'/__test__/advance?seconds=72001',{headers})
  await page.reload()
  await expect(page.getByText('Расследование главы завершено. Следующая глава готовится.')).toBeVisible()
})
