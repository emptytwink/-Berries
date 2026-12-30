import { test, expect, devices, type Page, type APIRequestContext } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const api = process.env.E2E_API_URL!
const headers = { 'X-Test-Token': process.env.E2E_CLOCK_TOKEN! }

async function openChapter(page: Page, request: APIRequestContext) {
  const created = await request.post(api+'/__test__/user', { headers })
  expect(created.ok()).toBeTruthy()
  const user = await created.json()
  const prep = await request.post(api+'/__test__/prepare-chapter', {
    headers, params: { email: user.email, number: 6 },
  })
  expect(prep.ok()).toBeTruthy()
  await page.goto('/#home')
  await page.getByLabel('Электронная почта').fill(user.email)
  await page.getByLabel('Пароль', { exact: true }).fill(user.password)
  await page.getByRole('button', { name: 'Войти' }).click()
  await expect(page.getByLabel('Баланс 100 ЛК')).toBeVisible()
  await page.evaluate(() => sessionStorage.setItem('game-chapter-player','ch06'))
  await page.goto('/#game')
  await page.getByRole('button', { name: /Начать главу|Продолжить/ }).click()
  await expect(page.locator('.scene-viewer')).toBeVisible()
}

async function object(page: Page, id: string, touch = false) {
  const target = page.locator('[data-scene-object="ch06-'+id+'"], [data-travel-object="ch06-'+id+'"]')
  await expect(page.locator('.scene-viewer')).toHaveAttribute('aria-busy','false')
  await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
  await expect(target).toBeVisible()
  const response=page.waitForResponse(r=>r.url().includes('/game/ch06/action') &&
    r.request().postDataJSON()?.target==='ch06-'+id)
  if (touch) await target.tap()
  else await target.press('Enter')
  expect((await response).ok()).toBeTruthy()
  await expect(page.locator('.scene-viewer')).toHaveAttribute('aria-busy','false')
  await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
}
async function dialog(page: Page, title: string) {
  const d=page.getByRole('dialog')
  await expect(d.getByRole('heading', { name: title, exact: true })).toBeVisible()
  return d
}
async function shot(page: Page, name: string) {
  const dir=process.env.GAME_SCREENSHOT_DIR
  if (!dir) return
  const scenes: Record<string,string> = {
    gallery:'Зал картин', 'gallery-390':'Зал картин', 'gallery-834':'Зал картин',
    painting:'Крупный план полотна', reverse:'Оборотная сторона',
    workshop:'Мастерская рамщика', photographs:'Стол со старыми фотографиями',
  }
  if(scenes[name]) await expect(page.locator('.scene-viewer')).toHaveAttribute('aria-label','Сцена: '+scenes[name])
  const close=page.getByRole('button',{name:'Закрыть сообщение'})
  if(await close.isVisible()) await close.click()
  mkdirSync(dir,{recursive:true})
  await page.evaluate(async()=>{ await Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))) })
  await page.screenshot({path:join(dir,'ch06-'+name+'.png'),animations:'disabled'})
}
async function closeReply(page: Page) {
  await page.getByRole('dialog').getByRole('button',{name:'Продолжить',exact:true}).click()
}
async function artLabel(d:ReturnType<Page['getByRole']>, canonical:'a'|'b') {
  const a=await d.getByRole('button',{name:'Полотно A',exact:true}).getAttribute('aria-pressed')
  const src=await d.locator('.ch06-image-window img').getAttribute('src')
  const active=src?.includes('bay-a')?'a':'b'
  const label=a==='true'?'A':'B'
  return active===canonical?label:(label==='A'?'B':'A')
}
async function observe(d:ReturnType<Page['getByRole']>, feature:string, a:string,b:string) {
  const points:Record<string,string[]>={lighthouse:['средняя левая','средняя правая'],
    shore:['центр','центр'],boat:['средняя правая','средняя левая']}
  for(const [i,art] of (['a','b'] as const).entries()){
    const label=await artLabel(d,art)
    await d.getByRole('button',{name:'Полотно '+label,exact:true}).click()
    if(!await d.locator('.ch06-puzzle details').evaluate(el=>(el as HTMLDetailsElement).open))
      await d.getByText('Выбрать область кнопками').click()
    await d.getByRole('button',{name:points[feature][i],exact:true}).click()
    await d.getByRole('radio',{name:i?b:a,exact:true}).check()
  }
}
async function compare(page: Page, id: string, a: string, b: string, title: string) {
  await object(page,id)
  const d=await dialog(page,title)
  await observe(d,id.replace('-object',''),a,b)
  const correct=await artLabel(d,'a')
  await d.getByRole('radio',{name:'Полотно '+correct,exact:true}).check()
  await d.getByRole('button',{name:'Проверить отметку'}).click()
  await expect(d).toHaveCount(0)
}

test('полная глава, ошибки, ожидание и дополнительные звёзды', async ({page,request}) => {
  test.setTimeout(180000)
  await openChapter(page,request)
  await object(page,'journal')
  await object(page,'enter')
  await shot(page,'gallery')
  await object(page,'curator')
  await (await dialog(page,'Хранитель галереи')).getByRole('button',{name:'Осмотреть полотно вместе'}).click()
  await closeReply(page)
  await object(page,'inventory')
  await object(page,'gallery-paint')
  await shot(page,'painting')
  await object(page,'lighthouse-object')
  let d=await dialog(page,'Маяк на мысе')
  await observe(d,'lighthouse','На левом мысе','На правом мысе')
  const correct=await artLabel(d,'a')
  await d.getByRole('radio',{name:'Полотно '+(correct==='A'?'B':'A'),exact:true}).check()
  await d.getByRole('button',{name:'Проверить отметку'}).click()
  await expect(d.getByRole('alert')).toBeVisible()
  await d.getByRole('radio',{name:'Полотно '+correct,exact:true}).check()
  await d.evaluate(el=>{el.scrollTop=0})
  await shot(page,'comparison')
  await d.getByRole('button',{name:'Проверить отметку'}).click()
  await expect(d).toHaveCount(0)
  await compare(page,'shore-object','Плавная дуга','Прямой берег','Очертание берега')
  await compare(page,'boat-object','Справа','Слева','Парусник в бухте')
  await object(page,'painting-object')
  d=await dialog(page,'Выбор полотна')
  await d.getByRole('button',{name:'Полотно B',exact:true}).click()
  const other=await artLabel(d,'a')
  await d.getByRole('radio',{name:'Полотно '+other,exact:true}).check()
  await d.getByRole('button',{name:'Проверить отметку'}).click()
  await expect(d).toHaveCount(0)
  await object(page,'painting-back')
  await shot(page,'reverse')
  await object(page,'plate')
  // Count global interaction listeners installed after this point. Closing and
  // reopening the brush must not accumulate handlers.
  await page.evaluate(()=>{
    const tracked=new Set(['pointerdown','resize','orientationchange','scroll','blur','visibilitychange'])
    const entries: {target:EventTarget;type:string;listener:EventListenerOrEventListenerObject;capture:boolean}[]=[]
    const add=EventTarget.prototype.addEventListener, remove=EventTarget.prototype.removeEventListener
    const capture=(options?:boolean|AddEventListenerOptions|EventListenerOptions)=>typeof options==='boolean'?options:!!options?.capture
    EventTarget.prototype.addEventListener=function(type,listener,options){
      if((this===window||this===document)&&tracked.has(type)&&listener&&
        !entries.some(e=>e.target===this&&e.type===type&&e.listener===listener&&e.capture===capture(options)))
        entries.push({target:this,type,listener,capture:capture(options)})
      return add.call(this,type,listener,options)
    }
    EventTarget.prototype.removeEventListener=function(type,listener,options){
      const i=entries.findIndex(e=>e.target===this&&e.type===type&&e.listener===listener&&e.capture===capture(options))
      if(i>=0)entries.splice(i,1)
      return remove.call(this,type,listener,options)
    }
    ;(window as unknown as {interactionListenerCount:()=>number}).interactionListenerCount=()=>entries.length
  })
  const listenerCount=()=>page.evaluate(()=>(window as unknown as {interactionListenerCount:()=>number}).interactionListenerCount())
  for(let i=0;i<3;i++){
    await object(page,'mark-object')
    const brush=await dialog(page,'Инвентарная метка')
    await expect.poll(listenerCount).toBeGreaterThanOrEqual(6)
    await brush.getByRole('button',{name:'Закрыть',exact:true}).click()
    await expect(brush).toHaveCount(0)
    await expect.poll(listenerCount).toBe(0)
  }
  await object(page,'mark-object')
  d=await dialog(page,'Инвентарная метка')
  await shot(page,'inventory-mark')
  const brushBoard=d.locator('.mini-brush-board')
  await brushBoard.scrollIntoViewIfNeeded()
  const brushBox=(await brushBoard.boundingBox())!
  for(const event of ['pointercancel','lostpointercapture','resize','orientationchange','blur','scroll']) {
    await page.mouse.move(brushBox.x+brushBox.width*.25,brushBox.y+brushBox.height*.25)
    await page.mouse.down()
    await page.mouse.move(brushBox.x+brushBox.width*.55,brushBox.y+brushBox.height*.25,{steps:4})
    await expect(brushBoard.locator('mask > g > rect').first()).toHaveCount(1)
    if(event==='pointercancel'||event==='lostpointercapture')
      await brushBoard.dispatchEvent(event,{pointerId:1,pointerType:'mouse'})
    else await page.evaluate(name=>window.dispatchEvent(new Event(name)),event)
    await page.mouse.up()
    await expect(brushBoard.locator('mask > g > rect')).toHaveCount(0)
    await expect(d.getByRole('status')).toContainText('0 из 20')
  }
  await d.getByText('Очистить кнопками').click()
  await page.route('**/api/v1/game/ch06/action*',route=>route.abort('failed'),{times:1})
  await d.getByRole('button',{name:'Ряд 1',exact:true}).click()
  await expect(d.getByRole('alert')).toContainText('Нет связи с сервером')
  await expect(d.getByRole('status')).toContainText('0 из 20')
  for(let row=1;row<=3;row++){
    if(!await d.getByRole('button',{name:'Ряд '+row,exact:true}).isVisible())
      await d.getByText('Очистить кнопками').click()
    const response=page.waitForResponse(r=>r.url().includes('/game/ch06/action')&&r.request().postDataJSON()?.kind==='brush')
    await d.getByRole('button',{name:'Ряд '+row,exact:true}).click()
    expect((await response).ok()).toBeTruthy()
    if(row===2) await shot(page,'brush-partial')
    if(row===1) {
      await page.reload()
      await expect(d.getByRole('status')).toContainText('5 из 20')
    }
  }
  await shot(page,'brush-revealed')
  await d.getByRole('button',{name:'Л-28-14',exact:true}).click()
  await d.getByRole('button',{name:'Сверить метку'}).click()
  await expect(d).toHaveCount(0)
  await object(page,'reverse-gallery')
  await object(page,'gallery-work')
  await shot(page,'workshop')
  await object(page,'receipts')
  d=await dialog(page,'Квитанции рамщика')
  await d.getByRole('radio',{name:/1931 · Л-28-14/}).check()
  await d.getByRole('radio',{name:'Замена рамы',exact:true}).check()
  await d.getByRole('button',{name:'Проверить вывод'}).click()
  await expect(d).toHaveCount(0)
  await object(page,'work-gallery')
  await object(page,'curator')
  await (await dialog(page,'Хранитель галереи')).getByRole('button',{name:/Запросить копию/}).click()
  await closeReply(page)
  await expect(page.locator('[data-scene-object="ch06-gallery-photo"], [data-travel-object="ch06-gallery-photo"]')).toHaveCount(0)
  await page.getByRole('button',{name:'Меню игры'}).click()
  await page.getByRole('button',{name:'Ожидание',exact:true}).click()
  await shot(page,'waiting')
  await page.getByRole('dialog').getByRole('button',{name:'Закрыть'}).click()
  await page.reload()
  await expect(page.locator('.scene-viewer')).toBeVisible()
  expect((await request.post(api+'/__test__/advance',{headers,params:{seconds:86400}})).ok()).toBeTruthy()
  await page.reload()
  await object(page,'gallery-photo')
  await shot(page,'photographs')
  await object(page,'photo')
  await object(page,'frame-object')
  d=await dialog(page,'Собрать старую раму')
  await shot(page,'frame')
  const originalViewport=page.viewportSize()
  await page.setViewportSize({width:390,height:664})
  await d.locator('.ch06-tray').scrollIntoViewIfNeeded()
  async function checkFramePreviews() {
    const previews=await d.locator('.ch06-tray button').evaluateAll(buttons=>buttons.map(button=>{
      const art=button.querySelector('svg')!.getBoundingClientRect()
      const drawing=button.querySelector('svg > g > path')!.getBoundingClientRect()
      const label=button.querySelector('span')!.getBoundingClientRect()
      return {contained:drawing.left>=art.left-1&&drawing.right<=art.right+1&&drawing.top>=art.top-1&&drawing.bottom<=art.bottom+1,
        separated:drawing.bottom<=label.top+1}
    }))
    expect(previews).toHaveLength(4)
    for(const preview of previews)expect(preview).toEqual({contained:true,separated:true})
  }
  await checkFramePreviews()
  await shot(page,'frame-phone')
  await d.getByRole('button',{name:'Фрагмент 1',exact:true}).click()
  await d.getByRole('button',{name:'Повернуть на 90°'}).click()
  await checkFramePreviews()
  await d.getByRole('button',{name:'Сброс'}).click()
  if(originalViewport)await page.setViewportSize(originalViewport)
  const fragment= d.getByRole('button',{name:'Фрагмент 1',exact:true})
  const slot=d.getByRole('button',{name:'Место: нижнее правое'})
  await fragment.scrollIntoViewIfNeeded()
  const from=await fragment.boundingBox(), to=await slot.boundingBox()
  expect(from&&to).toBeTruthy()
  await page.mouse.move(from!.x+from!.width/2,from!.y+from!.height/2)
  await page.mouse.down()
  await page.mouse.move(to!.x+to!.width/2,to!.y+to!.height/2,{steps:8})
  await page.mouse.up()
  await expect(slot.locator('svg')).toHaveCount(1)
  await d.getByRole('button',{name:'Отменить ход'}).click()
  for(const [id,slot,turns] of [[2,'верхнее левое',3],[4,'верхнее правое',2],[3,'нижнее левое',1],[1,'нижнее правое',3]] as const){
    await d.getByRole('button',{name:'Фрагмент '+id,exact:true}).click()
    for(let j=0;j<turns;j++)await d.getByRole('button',{name:'Повернуть на 90°'}).click()
    await d.getByRole('button',{name:'Место: '+slot}).click()
  }
  await d.getByRole('button',{name:'Отменить ход'}).click()
  await d.getByRole('button',{name:'Фрагмент 1',exact:true}).click()
  await d.getByRole('button',{name:'Место: нижнее правое'}).click()
  await d.getByRole('button',{name:'Проверить раму'}).click()
  await expect(d).toHaveCount(0)
  await object(page,'old-mark')
  await object(page,'proof-object')
  d=await dialog(page,'Сверка фотопластинки')
  await shot(page,'proof')
  for(const name of ['Изображение и три детали','Метка на современной раме','Метка на старой фотографии','Запись описи 1928 года'])
    await d.getByRole('checkbox',{name:new RegExp(name)}).check()
  await d.getByRole('radio',{name:/Это одно полотно/}).check()
  await d.getByRole('button',{name:'Проверить вывод'}).click()
  await expect(d).toHaveCount(0)
  await expect.poll(async()=> (await (await page.request.get('/api/v1/game/ch06')).json()).stars).toEqual([0,1,2])
  await page.reload()
  await expect(page.locator('.scene-viewer')).toBeVisible()
  const me=await (await page.request.get('/api/v1/me')).json()
  expect(me.balance).toBe(140)
})

test('касания и поворот на размерах iPhone и iPad', async ({browser,request}) => {
  test.setTimeout(180000)
  for(const [w,h] of [[320,568],[375,667],[390,844],[430,932],[768,1024],[834,1194],[820,1180],[1024,1366]]) {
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
      await object(page,'journal',true)
      await object(page,'enter',true)
      await expect(page.locator('.scene-viewer')).toHaveAttribute('aria-label','Сцена: Зал картин')
      if(w===390||w===834) await shot(page,'gallery-'+w)
      if(w===390) {
        await object(page,'curator',true)
        await (await dialog(page,'Хранитель галереи')).getByRole('button',{name:'Осмотреть полотно вместе'}).tap()
        await closeReply(page)
        await object(page,'inventory',true)
        await object(page,'gallery-paint',true)
        await object(page,'lighthouse-object',true)
        const d=await dialog(page,'Маяк на мысе')
        const view=d.locator('.ch06-image-window img')
        await view.scrollIntoViewIfNeeded()
        const box=(await view.boundingBox())!
        await page.touchscreen.tap(box.x+box.width*.18,box.y+box.height*.30)
        await expect(d.getByRole('status')).toContainText('Область отмечена')
        await d.getByRole('button',{name:'Увеличить изображение'}).tap()
        await d.evaluate(el=>{el.scrollTop=0})
        await shot(page,'comparison-390')
      }
    } finally { await context.close() }
  }
})

test('оба порядка полотен сохраняют проверку', async ({browser,request}) => {
  for(const [random,expected] of [[0,'bay-b'],[0.99,'bay-a']] as const){
    const context=await browser.newContext({baseURL:process.env.E2E_URL})
    try {
      const page=await context.newPage()
      await page.addInitScript(value=>{Math.random=()=>value},random)
      await openChapter(page,request)
      await object(page,'journal');await object(page,'enter');await object(page,'curator')
      await (await dialog(page,'Хранитель галереи')).getByRole('button',{name:'Осмотреть полотно вместе'}).click()
      await closeReply(page);await object(page,'inventory');await object(page,'gallery-paint')
      await object(page,'lighthouse-object')
      const d=await dialog(page,'Маяк на мысе')
      await expect(d.locator('.ch06-image-window img')).toHaveAttribute('src',new RegExp(expected))
      await observe(d,'lighthouse','На левом мысе','На правом мысе')
      const label=await artLabel(d,'a')
      await d.getByRole('radio',{name:'Полотно '+label,exact:true}).check()
      await d.getByRole('button',{name:'Проверить отметку'}).click()
      await expect(d).toHaveCount(0)
    } finally {await context.close()}
  }
})

test('профиль кадров Brush Reveal', async ({browser,request}) => {
  test.skip(process.env.MINIGAME_PROFILE!=='1','Измерение запускается отдельно')
  test.setTimeout(180000)
  const results: unknown[]=[]
  for(const device of ['iPhone 13','iPad Pro 11'] as const) {
    const context=await browser.newContext({...devices[device],baseURL:process.env.E2E_URL})
    try {
      const page=await context.newPage()
      await openChapter(page,request)
      await object(page,'journal');await object(page,'enter');await object(page,'curator')
      await (await dialog(page,'Хранитель галереи')).getByRole('button',{name:'Осмотреть полотно вместе'}).click()
      await closeReply(page);await object(page,'inventory');await object(page,'gallery-paint')
      await compare(page,'lighthouse-object','На левом мысе','На правом мысе','Маяк на мысе')
      await compare(page,'shore-object','Плавная дуга','Прямой берег','Очертание берега')
      await compare(page,'boat-object','Справа','Слева','Парусник в бухте')
      await object(page,'painting-object')
      const painting=await dialog(page,'Выбор полотна')
      await painting.getByRole('button',{name:'Полотно B',exact:true}).click()
      const correct=await artLabel(painting,'a')
      await painting.getByRole('radio',{name:'Полотно '+correct,exact:true}).check()
      await painting.getByRole('button',{name:'Проверить отметку'}).click()
      await object(page,'painting-back');await object(page,'plate');await object(page,'mark-object')
      const board=page.locator('.mini-brush-board')
      await board.scrollIntoViewIfNeeded()
      const box=(await board.boundingBox())!
      await page.evaluate(()=>{
        const w=window as unknown as {frameTimes:number[];profileOn:boolean}
        w.frameTimes=[];w.profileOn=true
        let last=0
        const tick=(t:number)=>{if(!w.profileOn)return;if(last)w.frameTimes.push(t-last);last=t;requestAnimationFrame(tick)}
        requestAnimationFrame(tick)
      })
      const x=box.x+box.width*.15,y=box.y+box.height*.2
      await page.mouse.move(x,y);await page.mouse.down()
      const start=Date.now()
      for(let i=0;i<120;i++){
        await page.mouse.move(box.x+box.width*(.1+.8*Math.abs((i%40)/20-1)),box.y+box.height*(.2+.6*Math.floor(i/40)/2))
        await page.waitForTimeout(16)
      }
      await page.mouse.up()
      const elapsed=Date.now()-start
      const times=await page.evaluate(()=>{
        const w=window as unknown as {frameTimes:number[];profileOn:boolean}
        w.profileOn=false;return w.frameTimes
      })
      const sorted=[...times].sort((a,b)=>a-b)
      const percentile=(p:number)=>Number((sorted[Math.min(sorted.length-1,Math.floor(sorted.length*p))]||0).toFixed(2))
      results.push({device,browser:browser.browserType().name(),viewport:page.viewportSize(),elapsedMs:elapsed,
        frames:times.length,p50Ms:percentile(.5),p95Ms:percentile(.95),maxMs:percentile(1),
        over33Ms:times.filter(t=>t>33).length,input:'Playwright mouse on emulated device'})
    } finally { await context.close() }
  }
  const dir=process.env.E2E_ARTIFACT_DIR!
  mkdirSync(dir,{recursive:true})
  writeFileSync(join(dir,'frame-profile.json'),JSON.stringify(results,null,2))
})
