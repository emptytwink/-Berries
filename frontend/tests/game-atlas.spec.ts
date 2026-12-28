import { test, expect, devices } from '@playwright/test'
import { resolve } from 'node:path'
import { startGame, menuItem } from './adventure-helpers'

test('карта Бельмора показывает маршрут и ограничения на разных экранах',async ({browser})=>{
  test.skip(!process.env.E2E_ADMIN_EMAIL||!process.env.E2E_ADMIN_PASSWORD,'Нужен изолированный тестовый администратор')
  test.setTimeout(180000)
  for(const [name,viewport,device] of [
    ['iphone',{width:393,height:852},'iPhone 13'],
    ['iphone-landscape',{width:852,height:393},'iPhone 13'],
    ['ipad',{width:834,height:1194},'iPad Pro 11'],
    ['desktop',{width:1440,height:900},'Desktop Chrome']
  ] as const){
    const context=await browser.newContext({...devices[device],viewport,
      baseURL:process.env.E2E_URL||'http://127.0.0.1:5173'})
    try {
      const page=await context.newPage()
      await startGame(page)
      await menuItem(page,'Тестовый режим')
      await page.getByRole('button',{name:'Сбросить тест'}).click()
      await page.getByRole('button',{name:'Начать главу'}).click()
      await menuItem(page,'Карта')
      await expect(page.getByRole('heading',{name:'Главы истории'})).toBeVisible()
      const art=page.locator('.atlas-art')
      await expect(art.locator('img')).toBeVisible()
      await art.locator('img').evaluate(async el=>{await (el as HTMLImageElement).decode()})
      await expect(art.locator('.atlas-marker')).toHaveCount(9)
      await page.getByRole('button',{name:'Глава 2, Ужин без хозяина, в планах'}).click()
      await expect(page.getByRole('button',{name:'Глава недоступна'})).toBeDisabled()
      await page.getByRole('button',{name:'Глава 1, Прибытие в Бельмор'}).click()
      if(process.env.ATLAS_SCREENSHOTS)await page.screenshot({path:resolve('../screenshots','belmor-map-'+name+'.png'),fullPage:true})
      await page.getByRole('button',{name:'Места главы'}).click()
      await expect(art.locator('.atlas-marker')).toHaveCount(4)
      await page.getByRole('button',{name:'Перейти к сцене'}).click()
      await menuItem(page,'Карта')
      const dialog=page.getByRole('dialog',{name:'Карта Бельмора'})
      await expect(dialog).toBeVisible()
      await expect(dialog.getByRole('button',{name:'Глава 1, Прибытие в Бельмор'})).toBeVisible()
      if(process.env.ATLAS_SCREENSHOTS)await page.screenshot({path:resolve('../screenshots','belmor-map-in-game-'+name+'.png'),fullPage:true})
      await dialog.getByRole('button',{name:'Места главы'}).click()
      await dialog.getByRole('button',{name:'Вокзал Бельмора, Закрыто'}).click()
      await expect(dialog.getByRole('button',{name:'Сцена закрыта'})).toBeDisabled()
      await dialog.getByRole('button',{name:'Купе поезда, Сейчас здесь'}).click()
      await expect(dialog.getByRole('button',{name:'Перейти к сцене'})).toBeEnabled()
      await dialog.getByRole('button',{name:'Закрыть'}).click()
      await expect(page.locator('.scene-viewer')).toBeVisible()
    } finally {await context.close()}
  }
})
