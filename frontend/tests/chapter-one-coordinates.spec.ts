import { test, expect, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { startGame, dismissTips, menuItem, solvePlatformSchedule, solveGuestLedger, solveRivieraPhoto } from './adventure-helpers'

// Coordinates are measured on the artwork, independently of the hit rectangles.
async function tapArtwork(page:Page,x:number,y:number) {
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.scene-viewer')).toHaveAttribute('aria-busy','false')
  const image=page.locator('.scene-picture img')
  await image.evaluate(async el=>{await (el as HTMLImageElement).decode()})
  await expect.poll(()=>page.evaluate(()=>{
    const viewer=document.querySelector('.scene-viewer')!.getBoundingClientRect()
    const stage=document.querySelector('.scene-stage')!.getBoundingClientRect()
    return Math.abs(viewer.height-stage.height)<2&&stage.top>=viewer.top-1&&stage.bottom<=viewer.bottom+1
  })).toBeTruthy()
  const box=await image.boundingBox(),stage=await page.locator('.scene-stage').boundingBox()
  expect(box&&stage).toBeTruthy()
  const px=box!.x+box!.width*x,py=box!.y+box!.height*y
  expect(px).toBeGreaterThan(stage!.x);expect(px).toBeLessThan(stage!.x+stage!.width)
  expect(py).toBeGreaterThan(stage!.y);expect(py).toBeLessThan(stage!.y+stage!.height)
  await page.touchscreen.tap(px,py)
  await page.waitForTimeout(420)
}

async function guideShot(page:Page,name:string) {
  const dir=process.env.GAME_SCREENSHOT_DIR
  if(!process.env.GAME_SCREENSHOTS||!dir)return
  const close=page.getByRole('button',{name:'Закрыть сообщение'})
  if(await close.isVisible())await close.click()
  mkdirSync(dir,{recursive:true})
  await page.screenshot({path:join(dir,name+'.png'),animations:'disabled'})
}

for(const size of [{width:390,height:844},{width:834,height:1194}]) {
  test.describe(size.width+'×'+size.height,()=>{
    test.use({viewport:size,hasTouch:true,deviceScaleFactor:1})
    test('касания по иллюстрациям ведут через всю главу',async ({page})=>{
      test.skip(!process.env.E2E_ADMIN_EMAIL||!process.env.E2E_ADMIN_PASSWORD,'Нужен изолированный тестовый администратор')
      test.setTimeout(180000)
      const dialog=page.getByRole('dialog')
      const button=(name:string)=>dialog.getByRole('button',{name,exact:true})
      const click=async(name:string)=>{await button(name).click()}
      const tap=(phone:[number,number],tablet=phone)=>tapArtwork(page,...(size.width===390?phone:tablet))
      await startGame(page);await dismissTips(page)
      await tap([.73,.125]);await click('Подобрать');await dismissTips(page)
      await tap([.73,.125])
      await solveRivieraPhoto(dialog)
      await tap([.35,.65])
      await expect(page.locator('.scene-picture img')).toHaveAttribute('src',/train-table-portrait/)
      await tap([.72,.70]);await click('Подобрать');await dismissTips(page)
      await tap([.61,.44]);await click('Открыть конверт');await click('Убрать письмо');await dismissTips(page)
      await tap([.25,.615]);await click('Подобрать');await dismissTips(page)
      await expect(page.locator('.scene-picture img')).toHaveAttribute('src',/game-train-portrait/)
      await tap([.80,.76]);await click('Подобрать');await dismissTips(page)
      await expect(page.locator('.scene-picture img')).toHaveAttribute('src',/game-train-portrait/)
      await tap([.35,.65])
      await expect(page.locator('.scene-picture img')).toHaveAttribute('src',/train-table-portrait/)
      await tap([.25,.33]);await click('Применить · Ключ')
      for(const [i,t] of ['Для шкатулки нужны','три дорожных числа.','Сначала найди','номер вагона,','затем найди','номер места,','а последним возьми','номер багажа.'].entries()){
        await click(t);await click('Место '+(i+1))
      }
      await click('Проверить сборку');await dismissTips(page)
      // The visible train doorway leads to the bedroom. Platform travel uses
      // the labelled HUD action in both orientations.
      await expect(page.locator('[data-scene-object="train-exit"]')).toHaveCount(0)
      await page.getByRole('button',{name:'Выйти на платформу',exact:true}).click()
      await expect(page.locator('.scene-picture img')).toHaveAttribute('src',/station-portrait/)
      await tap([.76,.17]);await click('Осмотреть');await dismissTips(page)
      await tap([.23,.45]);await dialog.getByRole('button',{name:/гранд-отель/}).click()
      await click('Продолжить');await dismissTips(page)
      const timetable=page.getByRole('button',{name:'Открыть · Расписание',exact:true})
      await expect(timetable).toBeVisible()
      if(size.width===390)await guideShot(page,'ch01-timetable-action')
      if(size.width===390)await timetable.click();else await tap([.76,.17])
      await solvePlatformSchedule(dialog)
      await tap([.30,.815]);await click('Подобрать');await dismissTips(page)
      await tap([.69,.67]);await click('Подобрать');await dismissTips(page)
      await tap([.88,.43])
      await tap([.85,.28])
      await expect(page.locator('.scene-picture img')).toHaveAttribute('src',/hotel-portrait/)
      await tap([.60,.30]);await dialog.getByRole('button',{name:/оставил/}).click()
      await click('Продолжить');await dismissTips(page)
      await tap([.50,.47])
      await expect(page.locator('.scene-picture img')).toHaveAttribute('src',/hotel-counter-portrait/)
      await tap([.30,.42]);await click('Применить · Лупа')
      await solveGuestLedger(dialog)
      
      await tap([.50,.47])
      await expect(page.locator('.scene-picture img')).toHaveAttribute('src',/hotel-counter-portrait/)
      await tap([.76,.64])
      await dialog.getByRole('button',{name:/Зелёный/}).click()
      const room=page.getByRole('button',{name:'Перейти · Проход к номерам',exact:true})
      await expect(room).toBeVisible()
      if(size.width===390)await guideShot(page,'ch01-room-action')
      if(size.width===390)await room.click();else await tap([.14,.22])
      await expect(page.locator('.scene-picture img')).toHaveAttribute('src',/room-portrait/)
      await tap([.55,.45])
      await expect(page.locator('.scene-picture img')).toHaveAttribute('src',/room-desk-portrait/)
      await tap([.30,.48]);await click('Осмотреть');await click('Убрать письмо')
      await tap([.50,.85])
      await tap([.73,.43]);await dialog.getByLabel('Код',{exact:true}).fill('247');await click('Открыть замок')
      await expect(page.getByRole('status').filter({hasText:'Замок открыт'})).toBeVisible()
      await tap([.51,.62]);await dialog.getByLabel('Сдвиг кольца').fill('3');await click('Прочитать записку')
      await click('Убрать в блокнот')
      await tap([.13,.69]);await click('Осмотреть');await click('Убрать квитанцию');await dismissTips(page)
      await tap([.62,.23])
      for(const [i,t] of ['Прибыл издатель','Прибыла актриса','Лоран получил письмо','Передан ключ'].entries()){
        await click(t);await click('Место '+(i+1))
      }
      await click('Проверить сборку')
      await expect(page.getByRole('button',{name:'Отправиться на виллу'})).toBeVisible()
      await page.getByRole('button',{name:'Отправиться на виллу'}).click()
      await expect(page.locator('.scene-viewer')).toHaveAttribute('aria-label','Сцена: Вход на виллу')
    })
  })
}
