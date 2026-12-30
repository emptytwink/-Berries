import { expect, type Page, type Locator } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

export async function solveRivieraPhoto(dialog:Locator) {
  for(const [index,slot] of [3,1,4,2].entries()){
    const i=index+1, turns=[3,2,1,0][index]
    for(let j=0;j<turns;j++)await dialog.getByRole('button',{name:'Повернуть фрагмент '+i,exact:true}).click()
    await dialog.getByRole('button',{name:'Фрагмент '+i,exact:true}).click()
    await dialog.getByRole('button',{name:'Место '+slot,exact:true}).click()
  }
  await expect(dialog.getByRole('img',{name:'Собранная фотография бухты'})).toBeVisible()
  if(process.env.GAME_SCREENSHOTS&&process.env.GAME_SCREENSHOT_DIR){
    const dir=process.env.GAME_SCREENSHOT_DIR
    mkdirSync(dir,{recursive:true})
    await dialog.getByRole('img',{name:'Собранная фотография бухты'}).scrollIntoViewIfNeeded()
    await dialog.page().screenshot({path:resolve(dir,'belmor-photo-assembled.png'),animations:'disabled'})
  }
  await dialog.getByRole('button',{name:'Проверить сборку'}).click()
}
import { fileURLToPath } from 'node:url'

export async function solvePlatformSchedule(dialog:Locator) {
  await dialog.getByRole('button',{name:'Убавить 5 минут'}).click()
  await expect(dialog.locator('output')).toHaveText('17:55')
  await dialog.getByRole('radio',{name:'Экспресс',exact:true}).check()
  await dialog.getByLabel('3. Сколько минут до прибытия?').fill('15')
  await dialog.getByRole('button',{name:'Проверить',exact:true}).click()
}

export async function solveGuestLedger(dialog:Locator) {
  for(const [i,entry] of ['№ 12 · В. Равель','№ 8 · К. Вальмон','№ 5 · А. Моро'].entries()){
    await dialog.getByRole('button',{name:entry,exact:true}).click()
    await dialog.getByRole('button',{name:'Место '+(i+1),exact:true}).click()
  }
  await dialog.getByRole('button',{name:'Проверить',exact:true}).click()
}

export async function startGame(page:Page) {
  await page.goto('/#home')
  await page.getByLabel('Электронная почта').fill(process.env.E2E_ADMIN_EMAIL!)
  await page.getByLabel('Пароль',{exact:true}).fill(process.env.E2E_ADMIN_PASSWORD!)
  await page.getByRole('button',{name:'Войти'}).click()
  await page.goto('/#game-test')
  const menu=page.getByRole('button',{name:'Меню игры'})
  const start=page.getByRole('button',{name:/^(Начать главу|Продолжить)$/})
  await expect(menu.or(start)).toBeVisible()
  if(await start.isVisible())await start.click()
  await expect(menu).toBeVisible()
  if(await menu.isVisible()){
    const dialog=page.getByRole('dialog')
    if(await dialog.isVisible()){
      await dialog.getByRole('button',{name:'Закрыть'}).click()
      await expect(dialog).toHaveCount(0)
    }
    await menu.click()
    await page.getByRole('button',{name:'Тестовый режим'}).click()
  }else await page.getByRole('button',{name:'Тест',exact:true}).click()
  await page.getByRole('button',{name:'Сбросить тест'}).click()
  if(process.env.GAME_SCREENSHOTS){
    const dir=process.env.GAME_SCREENSHOT_DIR||fileURLToPath(new URL('../../screenshots/',import.meta.url))
    await page.locator('.chapter-cover-art img').evaluate(async el=>{await (el as HTMLImageElement).decode()})
    mkdirSync(dir,{recursive:true});await page.screenshot({path:resolve(dir,'belmor-00-cover.png'),animations:'disabled'})
  }
  await page.getByRole('button',{name:'Начать главу'}).click()
  await expect(page.locator('.scene-picture img')).toBeVisible()
  await expect(page.locator('.scene-viewer')).toHaveAttribute('aria-busy','false')
}

export async function world(page:Page,touch=process.env.GAME_TOUCH==='1') {
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.scene-viewer')).toHaveAttribute('aria-busy','false')
  const marker=page.locator('[data-next-object="true"]')
  await expect(marker).toBeVisible()
  await expect(marker).toBeEnabled()
  if(await marker.evaluate(el=>el.classList.contains('scene-hit'))) {
    // ResizeObserver may still be applying the previous scene's dimensions.
    await expect.poll(()=>page.evaluate(()=>{
      const view=document.querySelector('.scene-viewer')!.getBoundingClientRect()
      const stage=document.querySelector('.scene-stage')!.getBoundingClientRect()
      return Math.abs(view.height-stage.height)<2&&stage.top>=view.top-1&&stage.bottom<=view.bottom+1
    })).toBeTruthy()
  }
  const box=await marker.boundingBox()
  if(!box)throw Error('Нет указателя цели')
  const x=box.x+box.width/2,y=box.y+box.height/2
  if(touch)await page.touchscreen.tap(x,y)
  else await page.mouse.click(x,y)
  await page.waitForTimeout(380)
}

export async function shot(page:Page,name:string) {
  if(!process.env.GAME_SCREENSHOTS)return
  const scenes:Record<string,string>={'01-train':'Купе поезда','03-table':'Купе поезда',
    '07-station':'Вокзал Бельмора','10-hotel':'Холл гранд-отеля','13-room':'Номер в отеле'}
  const dialogs:Record<string,string>={'04-envelope':'Чужой конверт','05-inventory':'Инвентарь',
    '05a-photo':'Фотография Ривьеры','06-note':'Разорванная записка','08-dialogue':'Пассажирка',
    '09-schedule':'Расписание поездов','11-ledger':'Имена в журнале','12-envelopes':'Четыре конверта',
    '14-lock':'Замок шкатулки','15-cipher':'Шифр Верне','17-chronology':'Хронология гостей','18-complete':'Путь на виллу',
    '04a-letter-open':'Чужой конверт','04b-ticket':'Билет'}
  if(scenes[name])await expect(page.locator('.scene-viewer')).toHaveAttribute('aria-label','Сцена: '+scenes[name])
  if(name==='03-table')await expect(page.locator('.scene-picture img')).toHaveAttribute('src',/game-train-table/)
  if(dialogs[name])await expect(page.getByRole('dialog').getByRole('heading',{name:dialogs[name],exact:true})).toBeVisible()
  await page.locator('.scene-picture img').evaluate(async el=>{
    const img=el as HTMLImageElement
    await img.decode().catch(()=>{})
    await new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))
  })
  const dir=process.env.GAME_SCREENSHOT_DIR||fileURLToPath(new URL('../../screenshots/',import.meta.url))
  mkdirSync(dir,{recursive:true})
  await page.screenshot({path:resolve(dir,'belmor-'+name+'.png'),animations:'disabled'})
}

export async function dismissTips(page:Page) {
  for(let i=0;i<5;i++){
    const b=page.getByRole('button',{name:'Понятно'})
    if(!await b.isVisible())return
    await b.click()
    await expect(b).toHaveCount(0).catch(()=>{})
  }
}

export async function menuItem(page:Page,name:string) {
  await page.getByRole('button',{name:'Меню игры'}).click()
  await page.getByRole('dialog').getByRole('button',{name,exact:true}).click()
}
