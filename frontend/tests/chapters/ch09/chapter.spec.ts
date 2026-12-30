import { test, expect, devices, type Page, type APIRequestContext } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const api = process.env.E2E_API_URL!
const headers = { 'X-Test-Token': process.env.E2E_CLOCK_TOKEN! }

async function open(page: Page, request: APIRequestContext) {
  const user = await (await request.post(api+'/__test__/user',{headers})).json()
  const prep = await request.post(api+'/__test__/prepare-chapter',{headers,params:{email:user.email,number:9}})
  expect(prep.ok()).toBeTruthy()
  await page.goto('/#home')
  await page.getByLabel('Электронная почта').fill(user.email)
  await page.getByLabel('Пароль',{exact:true}).fill(user.password)
  await page.getByRole('button',{name:'Войти'}).click()
  await expect(page.getByLabel('Баланс 100 ЛК')).toBeVisible()
  await page.evaluate(()=>sessionStorage.setItem('game-chapter-player','ch09'))
  await page.goto('/#game')
  await page.getByRole('button',{name:/Начать главу|Продолжить/}).click()
  await expect(page.locator('.scene-viewer')).toBeVisible()
}

async function pick(page: Page, name: string) {
  await page.getByRole('button',{name:'Материалы сцены'}).click()
  const dialog=page.getByRole('dialog')
  await dialog.getByRole('button',{name,exact:true}).click()
  await expect(page.locator('.scene-viewer')).toHaveAttribute('aria-busy','false')
}

async function read(page: Page, name: string) {
  await pick(page,name)
  const d=page.getByRole('dialog')
  await expect(d.getByRole('heading',{name,exact:true})).toBeVisible()
  await d.getByRole('button',{name:'Убрать письмо'}).click()
}

async function solve(page: Page, name: string, values: string[]) {
  await pick(page,name)
  const d=page.getByRole('dialog')
  await expect(d.getByRole('heading',{name,exact:true})).toBeVisible()
  if(name==='Ложные следы') {
    for (const [person,source] of [['Рено','Редакция'],['Клара','Письмо'],['Лоран','Журнал']]) {
      const row=d.getByRole('row').filter({has:page.getByRole('rowheader',{name:person,exact:true})})
      const id=({Редакция:'alias',Письмо:'personal',Журнал:'copy'} as Record<string,string>)[source]
      await row.locator('input[value="'+id+'"]').check()
    }
  } else for (const [i,v] of values.entries()) await d.locator('select').nth(i).selectOption(v)
  await d.getByRole('button',{name:'Проверить связи'}).click()
  await expect(d).toHaveCount(0)
}

async function shot(page: Page, name: string) {
  const dir=process.env.GAME_SCREENSHOT_DIR
  if (!dir) return
  mkdirSync(dir,{recursive:true})
  await page.evaluate(async()=>{await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))})
  await page.screenshot({path:join(dir,'ch09-'+name+'.png'),animations:'disabled'})
}

test.describe('указатель и касания сцены',()=>{
  test.use({hasTouch:true})
  for (const viewport of [{width:1366,height:900},{width:390,height:844},{width:390,height:664}]) {
    test('объекты стола открываются касанием '+viewport.width+'×'+viewport.height,async({page,request})=>{
    test.setTimeout(120000)
    await page.setViewportSize(viewport)
    await open(page,request)
    for (const [id,label] of [['arrival','Слова инспектора'],['table','Стол с документами']]) {
      const object=page.locator('[data-scene-object="ch09-'+id+'"]')
      if(viewport.width===390)await object.tap();else await object.click()
      const d=page.getByRole('dialog')
      await expect(d.getByRole('heading',{name:label,exact:true})).toBeVisible()
      await d.getByRole('button',{name:'Убрать письмо'}).click()
      await page.getByRole('button',{name:id==='arrival'?'Войти на виллу':'Начать встречу'}).click()
    }
    for (const [id,label] of [['inventory','Опись 1928 года'],['exhibit','Выставочная запись 1930 года'],
      ['receipt','Квитанция 1931 года'],['letter','Письмо семьи Леклер'],['papers','Документы Делорма'],
      ['claim','Заявление Делорма'],['morel','Показание Мореля'],['entrylog','Журнал швейцара'],['plan','План коридора']]) {
      const object=page.locator('[data-scene-object="ch09-'+id+'"]')
      if(id==='plan') {
        const scene=page.locator('.scene-viewer')
        await expect.poll(async()=>{
          const [target,view]=await Promise.all([object.boundingBox(),scene.boundingBox()])
          return !!target&&!!view&&target.x>=view.x-1&&target.y>=view.y-1&&
            target.x+target.width<=view.x+view.width+1&&target.y+target.height<=view.y+view.height+1
        }).toBeTruthy()
      }
      if(viewport.width===390)await object.tap();else await object.click()
      const d=page.getByRole('dialog')
      await expect(d.getByRole('heading',{name:label,exact:true})).toBeVisible()
      await d.getByRole('button',{name:'Убрать письмо'}).click()
    }
    })
  }
})

for (const device of ['iPhone 13','iPad Pro 11'] as const) {
  test.describe(device,()=>{
    const { defaultBrowserType: _browserType, ...profile } = devices[device]
    test.use(profile)
    test('финал, частичная проверка и дополнительные звёзды',async({page,request})=>{
      test.setTimeout(180000)
      await open(page,request)
      await shot(page,device+'-approach')
      await read(page,'Слова инспектора')
      await page.getByRole('button',{name:'Войти на виллу'}).click()
      await read(page,'Стол с документами')
      await page.getByRole('button',{name:'Начать встречу'}).click()
      await expect(page.locator('.scene-viewer')).toHaveAttribute('aria-label','Сцена: Стол с доказательствами')
      await shot(page,device+'-meeting')
      for (const name of ['Опись 1928 года','Выставочная запись 1930 года','Квитанция 1931 года',
        'Письмо семьи Леклер','Документы Делорма','Заявление Делорма','Показание Мореля','Журнал швейцара',
        'Записка Верне','Показание Клары','План коридора','Карточка Рено','Карточка Делорма','Карточка Клары'])
        await read(page,name)
      await pick(page,'Выбор подозреваемого')
      let d=page.getByRole('dialog')
      const options=()=>d.locator('select').evaluateAll(selects=>selects.map(s=>Array.from((s as HTMLSelectElement).options).map(o=>o.value)))
      const before=await options()
      await page.reload()
      await expect(d.getByRole('heading',{name:'Выбор подозреваемого',exact:true})).toBeVisible()
      expect(await options()).toEqual(before)
      await d.locator('select').nth(0).selectOption('delorme')
      await d.locator('select').nth(1).selectOption('alias')
      await d.getByRole('button',{name:'Проверить связи'}).click()
      await expect(d.getByText('✓ Связь подтверждена')).toHaveCount(1)
      await d.getByRole('button',{name:'Закрыть'}).click()
      await pick(page,'Выбор подозреваемого')
      d=page.getByRole('dialog')
      await expect(d.locator('select').nth(0)).toBeDisabled()
      await d.locator('select').nth(1).selectOption('records')
      await d.getByRole('button',{name:'Проверить связи'}).click()
      await expect(d).toHaveCount(0)
      await solve(page,'Доказательство мотива',['inventory','consent','delorme','sale'])
      await solve(page,'Разрушение алиби',['t1','entrance','s1','gallery','conflict'])
      await solve(page,'Что произошло в галерее',['meet','heard','found','cause'])
      await pick(page,'Финальная доска')
      await shot(page,device+'-board')
      d=page.getByRole('dialog')
      const firstLink=d.locator('[data-link-row]').first()
      await firstLink.locator('summary').click()
      const card=firstLink.locator('.ch09-chips button').first()
      await card.scrollIntoViewIfNeeded()
      const box=(await card.boundingBox())!
      const firstValue=await firstLink.locator('select option').nth(1).getAttribute('value')
      await page.mouse.move(box.x+box.width/2,box.y+box.height/2)
      await page.mouse.down()
      await page.mouse.move(box.x+box.width/2+12,box.y+box.height/2,{steps:4})
      await page.mouse.up()
      await expect(firstLink.locator('select')).toHaveValue(firstValue!)
      await page.reload()
      await expect(firstLink.locator('select')).toHaveValue(firstValue!)
      for (const [i,v] of ['sale','papers','morel','claim','sources','sequence'].entries())
        await d.locator('select').nth(i).selectOption(v)
      for (const [w,h] of [[320,568],[375,667],[390,844],[430,932],[768,1024],[820,1180],[1024,768],[1440,900],[844,390],[1194,834]]) {
        await page.setViewportSize({width:w,height:h})
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(w)
        const bounds=await d.boundingBox()
        expect(bounds!.width).toBeLessThanOrEqual(w)
      }
      await page.setViewportSize(devices[device].viewport)
      await d.getByRole('button',{name:'Проверить связи'}).click()
      await expect(d).toHaveCount(0)
      await shot(page,device+'-interview')
      await read(page,'Пауза')
      await pick(page,'Предъявление доказательств')
      d=page.getByRole('dialog')
      await shot(page,device+'-evidence-interrogation')
      await d.locator('input[value="garden"]').check()
      await d.getByRole('button',{name:'Предъявить доказательство'}).click()
      await expect(d.getByText('Шаг 1 из 3')).toBeVisible()
      await expect(d.getByRole('status')).toContainText('Проверь, какое свидетельство')
      for (const id of ['log','letter','papers']) {
        await d.locator('input[value="'+id+'"]').check()
        await d.getByRole('button',{name:'Предъявить доказательство'}).click()
        if(id!=='papers') await expect(d.getByText('Шаг '+(id==='log'?2:3)+' из 3')).toBeVisible()
        if(id==='log') await expect(d.getByText(/Делорм отводит взгляд/)).toBeVisible()
      }
      await expect(d).toHaveCount(0)
      for (const name of ['Вопрос инспектора','Ответ Делорма','Продолжение признания','Запись инспектора'])
        await read(page,name)
      await page.getByRole('button',{name:'К заключительной сцене'}).click()
      for (const name of ['Судьба картины','Слова Рено','Слова Клары']) await read(page,name)
      await pick(page,'Вернуть письмо в архив')
      await expect(page.getByRole('heading',{name:'Расследование завершено'})).toBeVisible()
      await shot(page,device+'-results')
      await page.getByRole('button',{name:'Продолжить осмотр'}).click()
      await page.getByRole('button',{name:'Вернуться к столу'}).click()
      for (const name of ['Письмо редакции','Личное письмо Клары','Журнал выдачи копий']) await read(page,name)
      await solve(page,'Ложные следы',['alias','personal','copy'])
      await read(page,'Сводка расследования')
      await solve(page,'История расследования',['train','invite','villa','found','inventory','receipt','painting','alibi'])
      const state=await (await page.request.get('/api/v1/game/ch09')).json()
      expect(state.stars).toEqual([0,1,2])
      expect((await (await page.request.get('/api/v1/me')).json()).balance).toBe(140)
      await page.reload()
      await expect(page.locator('.scene-viewer')).toBeVisible()
      expect((await (await page.request.get('/api/v1/me')).json()).balance).toBe(140)
    })
  })
}
