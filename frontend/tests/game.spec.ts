import { test, expect } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

test('полная глава в изолированном тестовом режиме',async ({page})=>{
  test.skip(!process.env.E2E_ADMIN_EMAIL||!process.env.E2E_ADMIN_PASSWORD,'Нужен отдельный тестовый администратор')
  test.setTimeout(90000)
  async function shot(name:string) {
    if(!process.env.GAME_SCREENSHOTS)return
    await page.mouse.move(0,0)
    if(await page.locator('.scene-picture').count()){
      await page.waitForFunction(()=>{const p=document.querySelector('.scene-picture') as HTMLElement|null
        const i=p?.querySelector('img');return !!p&&p.clientWidth>100&&!!i?.complete&&i.naturalWidth>0})
      await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
    }
    const dir=fileURLToPath(new URL('../../screenshots/',import.meta.url))
    mkdirSync(dir,{recursive:true})
    await page.screenshot({path:resolve(dir,'adventure-'+name+'.png'),animations:'disabled'})
  }
  await page.goto('/#home')
  await page.getByLabel('Электронная почта').fill(process.env.E2E_ADMIN_EMAIL!)
  await page.getByLabel('Пароль',{exact:true}).fill(process.env.E2E_ADMIN_PASSWORD!)
  await page.getByRole('button',{name:'Войти'}).click()
  await page.goto('/#game-test')
  async function response(action:()=>Promise<unknown>,path='/game/belmor/action') {
    const [r]=await Promise.all([page.waitForResponse(r=>r.url().includes(path)&&r.request().method()==='POST'),action()])
    expect(r.ok(),await r.text()).toBeTruthy()
    await expect(page.locator('.scene-viewport[aria-busy="true"]')).toHaveCount(0)
  }
  async function object(name:string) {
    const parents:Record<string,string>={'Билет':'Столик','Газета':'Столик','Чужой конверт':'Столик','Шкатулка с обрывками':'Столик',
      'Журнал регистрации':'Стойка регистрации','Конверты на стойке':'Стойка регистрации',
      'Приглашение':'Письменный стол','Замок шкатулки':'Письменный стол','Записка коллекционера':'Письменный стол'}
    const parent=parents[name]
    if(!parent&&!await page.getByRole('button',{name:'Осмотреть: '+name,exact:true}).count()
      &&await page.getByRole('button',{name:'Назад',exact:true}).isVisible()){
      await response(()=>page.getByRole('button',{name:'Назад',exact:true}).click())
    }
    if(parent&&!await page.getByRole('heading',{name:parent,exact:true}).isVisible()){
      await response(async()=>{const b=page.getByRole('button',{name:'Осмотреть: '+parent,exact:true});await b.focus();await b.press('Enter')})
      await expect(page.getByRole('heading',{name:parent,exact:true})).toBeVisible()
      if(parent==='Столик')await shot('train-table')
    }
    if(['Билет','Ключ','Газета','Чужой конверт','Дорожный футляр','Журнал регистрации','Приглашение','Лупа','Багажная бирка','Часы'].includes(name)){
      const b=page.getByRole('button',{name:'Осмотреть: '+name,exact:true});await b.focus();await b.press('Enter')
      await expect(page.getByRole('dialog').getByRole('heading',{name,exact:true})).toBeVisible()
      if(name==='Билет')await shot('ticket-detail')
      await response(()=>page.getByRole('dialog').getByRole('button',{name:name==='Журнал регистрации'?'Изучить журнал':name==='Приглашение'||name==='Часы'?'Осмотреть':'Подобрать',exact:true}).click())
      return
    }
    await response(async()=>{const b=page.getByRole('button',{name:'Осмотреть: '+name,exact:true});await b.focus();await b.press('Enter')})
  }
  async function item(name:string) {
    await page.getByLabel('Инвентарь').click()
    await page.locator('.inventory-item').filter({hasText:name}).getByRole('button',{name:'Выбрать предмет'}).click()
  }
  async function scene(name:string) {
    await page.getByLabel('Карта сцен').click()
    await response(()=>page.getByRole('dialog').getByRole('button',{name:new RegExp(name)}).click())
    await expect(page.getByRole('heading',{name,exact:true})).toBeVisible()
    await shot(({ 'Вокзал Бельмора':'station','Холл гранд-отеля':'hotel','Номер в отеле':'room' } as Record<string,string>)[name])
  }
  await page.getByRole('button',{name:'Тест',exact:true}).click()
  await response(()=>page.getByRole('button',{name:'Сбросить тест'}).click(),'/admin/game/belmor/test')
  await shot('menu')
  await page.getByRole('button',{name:'Начать главу'}).click()
  for(const [width,height] of [[375,812],[390,844],[430,932],[768,1024],[820,1180],[1024,768],[1440,900],[844,390]]) {
    await page.setViewportSize({width,height})
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    if([[375,812],[844,390],[820,1180],[1024,768]].some(([w,h])=>w===width&&h===height))await shot('train-'+width+'x'+height)
  }
  await page.setViewportSize({width:1280,height:720})
  await shot('train')
  for(const name of ['Билет','Ключ']) await object(name)
  await page.getByRole('button',{name:/Поиск/}).click()
  await shot('search')
  await page.getByRole('dialog').getByRole('button',{name:'Закрыть'}).click()
  for(const name of ['Газета','Дорожный футляр','Чужой конверт']) await object(name)
  await object('Фотография Ривьеры');await shot('photo')
  for(let i=1;i<=4;i++){
    await page.getByRole('dialog').getByRole('button',{name:String(i),exact:true}).click()
    await page.getByRole('dialog').getByRole('button',{name:'Место '+i}).click()
  }
  await response(()=>page.getByRole('button',{name:'Проверить сборку'}).click())
  await page.getByLabel('Инвентарь').click()
  await shot('inventory')
  await page.getByRole('dialog').getByRole('button',{name:'Закрыть'}).click()
  await item('Ключ');await object('Шкатулка с обрывками')
  await shot('document')
  for(const [i,t] of ['Для шкатулки:','вагон.','место.','багаж.'].entries()){
    await page.getByRole('dialog').getByRole('button',{name:t,exact:true}).click()
    await page.getByRole('dialog').getByRole('button',{name:'Место '+(i+1),exact:true}).click()
  }
  await response(()=>page.getByRole('button',{name:'Проверить сборку'}).click())
  await page.getByLabel('Блокнот').click()
  await shot('notebook')
  await page.getByRole('dialog').getByRole('button',{name:'Закрыть'}).click()
  await page.getByLabel('Карта сцен').click();await shot('map')
  await page.getByRole('dialog').getByRole('button',{name:'Закрыть'}).click()
  await page.getByLabel('Задания').click();await shot('tasks')
  await page.getByRole('dialog').getByRole('button',{name:'Закрыть'}).click()
  await scene('Вокзал Бельмора')
  for(const name of ['Лупа','Часы','Багажная бирка','Незнакомец']) await object(name)
  await object('Пассажирка')
  await shot('dialogue')
  await response(()=>page.getByRole('dialog').getByRole('button',{name:/гранд-отель/}).click())
  await object('Расписание');await page.getByRole('radio',{name:'Экспресс, 18:10'}).check()
  await response(()=>page.getByRole('dialog').getByRole('button',{name:'Проверить',exact:true}).click())
  await scene('Холл гранд-отеля');await object('Администратор')
  await response(()=>page.getByRole('dialog').getByRole('button',{name:/оставил/}).click())
  await item('Лупа');await object('Журнал регистрации')
  await shot('clue-match')
  await page.getByRole('dialog').getByRole('button',{name:'№ 12 · В. Равель · издатель',exact:true}).click()
  await page.getByRole('dialog').getByRole('button',{name:'Место 1'}).click()
  await page.getByRole('dialog').getByRole('button',{name:'№ 8 · К. Вальмон · актриса',exact:true}).click()
  await page.getByRole('dialog').getByRole('button',{name:'Место 2'}).click()
  await response(()=>page.getByRole('dialog').getByRole('button',{name:'Проверить',exact:true}).click())
  await object('Конверты на стойке');await shot('envelopes');await page.getByRole('radio',{name:'Красный'}).check()
  await response(()=>page.getByRole('dialog').getByRole('button',{name:'Проверить',exact:true}).click())
  await scene('Номер в отеле');await object('Приглашение');await object('Замок шкатулки')
  await shot('lock')
  await page.reload();await page.getByRole('button',{name:'Продолжить'}).click()
  await expect(page.getByRole('dialog').getByRole('heading',{name:'Замок шкатулки'})).toBeVisible()
  await page.getByLabel('Код',{exact:true}).fill('111')
  await page.getByRole('button',{name:'Открыть замок'}).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  await page.getByLabel('Код',{exact:true}).fill('247')
  await response(()=>page.getByRole('button',{name:'Открыть замок'}).click())
  await object('Записка коллекционера');await shot('cipher');await page.getByLabel('Расшифрованное слово').fill('VILLA')
  await response(()=>page.getByRole('button',{name:'Прочитать записку'}).click())
  await expect(page.getByRole('heading',{name:'Записка Верне'})).toBeVisible()
  await page.getByRole('button',{name:'Убрать в блокнот'}).click()
  await expect(page.getByRole('heading',{name:'До начала ужина'})).toBeVisible()
  await shot('timer')
  await page.getByRole('button',{name:'Тест',exact:true}).click()
  await response(()=>page.getByRole('button',{name:'Ускорить ожидание'}).click(),'/admin/game/belmor/test')
  await expect(page.getByRole('heading',{name:'Глава завершена'})).toBeVisible()
  await response(()=>page.getByRole('button',{name:'Отправиться на виллу'}).click())
  await expect(page.getByRole('dialog').getByRole('heading',{name:'Путь на виллу'})).toBeVisible()
  await shot('complete')
  await page.getByRole('button',{name:'Вернуться к расследованию'}).click()
  await expect(page.getByRole('button',{name:'Перечитать записку'})).toBeVisible()
  await page.goto('/#admin')
  await page.getByRole('button',{name:'Игровые истории',exact:true}).click()
  await expect(page.getByLabel('Название главы')).toHaveValue('Прибытие в Бельмор')
  const x=page.getByLabel('X',{exact:true})
  const before=await x.inputValue()
  await page.locator('.editor-picture').click({position:{x:40,y:40}})
  await expect(x).not.toHaveValue(before)
})
