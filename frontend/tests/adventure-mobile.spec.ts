import { test, expect, devices } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

test('касания и ориентации iPhone и iPad в WebKit',async ({browser})=>{
  test.skip(process.env.E2E_BROWSER!=='webkit'||!process.env.E2E_ADMIN_EMAIL||!process.env.E2E_ADMIN_PASSWORD,'Нужен WebKit и тестовый администратор')
  test.setTimeout(120000)
  const baseURL=process.env.E2E_URL||'http://127.0.0.1:5173'
  for(const [name,device,viewport] of [
    ['iphone-portrait','iPhone 13',{width:390,height:844}],
    ['iphone-landscape','iPhone 13',{width:844,height:390}],
    ['ipad-portrait','iPad Pro 11',{width:834,height:1194}],
    ['ipad-landscape','iPad Pro 11',{width:1194,height:834}],
  ] as const){
    const context=await browser.newContext({...devices[device],viewport,baseURL})
    const page=await context.newPage()
    try {
      await page.goto('/#home')
      await page.getByLabel('Электронная почта').fill(process.env.E2E_ADMIN_EMAIL!)
      await page.getByLabel('Пароль',{exact:true}).fill(process.env.E2E_ADMIN_PASSWORD!)
      await page.getByRole('button',{name:'Войти'}).tap()
      await page.goto('/#game-test')
      await page.getByRole('button',{name:'Тест',exact:true}).tap()
      await page.getByRole('button',{name:'Сбросить тест'}).tap()
      await page.getByRole('button',{name:'Начать главу'}).tap()
      await expect(page.getByRole('heading',{name:'Купе поезда'})).toBeVisible()
      await page.waitForFunction(()=>{const p=document.querySelector('.scene-picture') as HTMLElement|null
        const i=p?.querySelector('img');return !!p&&p.clientWidth>100&&!!i?.complete&&i.naturalWidth>0})
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width)
      if(process.env.GAME_SCREENSHOTS){
        const dir=fileURLToPath(new URL('../../screenshots/',import.meta.url));mkdirSync(dir,{recursive:true})
        await page.screenshot({path:resolve(dir,'adventure-webkit-'+name+'.png'),animations:'disabled'})
      }
      await page.getByRole('button',{name:'Вся сцена'}).tap()
      await page.getByRole('button',{name:'Осмотреть: Столик',exact:true}).tap()
      await expect(page.getByRole('heading',{name:'Столик',exact:true})).toBeVisible()
      await page.getByRole('button',{name:'Вся сцена'}).tap()
      await page.getByRole('button',{name:'Осмотреть: Билет',exact:true}).tap()
      await expect(page.getByRole('dialog').getByRole('heading',{name:'Билет'})).toBeVisible()
      if(process.env.GAME_SCREENSHOTS){
        const dir=fileURLToPath(new URL('../../screenshots/',import.meta.url))
        await page.screenshot({path:resolve(dir,'adventure-webkit-'+name+'-detail.png'),animations:'disabled'})
      }
      await page.getByRole('button',{name:'Подобрать'}).tap()
      await page.getByRole('button',{name:'Увеличить'}).tap()
      await expect(page.getByText('150%',{exact:true})).toBeVisible()
      await page.getByRole('button',{name:'Назад',exact:true}).tap()
      await page.getByRole('button',{name:'Инвентарь'}).tap()
      await expect(page.getByRole('dialog').getByText('Билет',{exact:true})).toBeVisible()
    } finally {await context.close()}
  }
})

test('устаревший прогресс на втором устройстве обновляется',async ({browser})=>{
  test.skip(process.env.E2E_BROWSER!=='webkit'||!process.env.E2E_ADMIN_EMAIL||!process.env.E2E_ADMIN_PASSWORD,'Нужен WebKit и тестовый администратор')
  const baseURL=process.env.E2E_URL||'http://127.0.0.1:5173'
  const phone=await browser.newContext({...devices['iPhone 13'],baseURL})
  const tablet=await browser.newContext({...devices['iPad Pro 11'],baseURL})
  try {
    const a=await phone.newPage(),b=await tablet.newPage()
    for(const page of [a,b]){
      await page.goto('/#home')
      await page.getByLabel('Электронная почта').fill(process.env.E2E_ADMIN_EMAIL!)
      await page.getByLabel('Пароль',{exact:true}).fill(process.env.E2E_ADMIN_PASSWORD!)
      await page.getByRole('button',{name:'Войти'}).tap()
      await page.goto('/#game-test')
    }
    await a.getByRole('button',{name:'Тест',exact:true}).tap()
    await a.getByRole('button',{name:'Сбросить тест'}).tap()
    await a.getByRole('button',{name:'Начать главу'}).tap()
    await b.reload()
    await b.getByRole('button',{name:'Продолжить'}).tap()
    await expect(b.getByRole('heading',{name:'Купе поезда'})).toBeVisible()
    await b.getByRole('button',{name:'Вся сцена'}).tap()
    await b.getByRole('button',{name:'Осмотреть: Столик',exact:true}).tap()
    await expect(b.getByRole('heading',{name:'Столик',exact:true})).toBeVisible()
    await a.getByRole('button',{name:'Вся сцена'}).tap()
    await a.getByRole('button',{name:'Осмотреть: Столик',exact:true}).tap()
    await expect(a.getByRole('alert')).toContainText('другом устройстве')
    await expect(a.getByRole('heading',{name:'Столик',exact:true})).toBeVisible()
  } finally {await phone.close();await tablet.close()}
})

test('перетаскивание фотографии касанием',async ({browser,browserName})=>{
  test.skip(browserName!=='chromium'||!process.env.E2E_ADMIN_EMAIL||!process.env.E2E_ADMIN_PASSWORD,'Нужен Chromium и тестовый администратор')
  const context=await browser.newContext({...devices['iPhone 13'],baseURL:process.env.E2E_URL||'http://127.0.0.1:5173'})
  try {
    const page=await context.newPage()
    await page.goto('/#home')
    await page.getByLabel('Электронная почта').fill(process.env.E2E_ADMIN_EMAIL!)
    await page.getByLabel('Пароль',{exact:true}).fill(process.env.E2E_ADMIN_PASSWORD!)
    await page.getByRole('button',{name:'Войти'}).tap()
    await page.goto('/#game-test')
    await page.getByRole('button',{name:'Тест',exact:true}).tap()
    await page.getByRole('button',{name:'Сбросить тест'}).tap()
    const me=await (await page.request.get('/api/v1/me')).json()
    const state=await (await page.request.get('/api/v1/game/belmor?sandbox=true')).json()
    let version=state.version
    for(const target of ['case','photo']){
      const r=await page.request.post('/api/v1/game/belmor/action?sandbox=true',{
        headers:{'X-CSRF-Token':me.csrf},data:{kind:'interact',target,version}})
      expect(r.ok(),await r.text()).toBeTruthy();version=(await r.json()).game.version
    }
    await page.reload()
    await page.getByRole('button',{name:'Продолжить'}).tap()
    const dialog=page.getByRole('dialog')
    await expect(dialog.getByRole('heading',{name:'Фотография Ривьеры'})).toBeVisible()
    const source=await dialog.getByRole('button',{name:'1',exact:true}).boundingBox()
    const target=await dialog.getByRole('button',{name:'Место 1'}).boundingBox()
    expect(source).toBeTruthy();expect(target).toBeTruthy()
    const x=source!.x+source!.width/2,y=source!.y+source!.height/2
    const tx=target!.x+target!.width/2,ty=target!.y+target!.height/2
    const cdp=await context.newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
    for(let i=1;i<=10;i++)await cdp.send('Input.dispatchTouchEvent',{
      type:'touchMove',touchPoints:[{x:x+(tx-x)*i/10,y:y+(ty-y)*i/10}]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await expect(dialog.getByRole('button',{name:'Место 1'}).locator('img')).toHaveCount(1)
  } finally {await context.close()}
})
