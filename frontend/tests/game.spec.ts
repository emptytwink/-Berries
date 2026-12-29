import { test, expect } from '@playwright/test'
import { startGame, world, shot, dismissTips, menuItem, solvePlatformSchedule, solveGuestLedger } from './adventure-helpers'

if(process.env.GAME_VIEWPORT){
  const [width,height]=process.env.GAME_VIEWPORT.split('x').map(Number)
  test.use({viewport:{width,height},hasTouch:true,deviceScaleFactor:1})
}

test('после сброса игра показывает обложку главы',async ({page})=>{
  test.skip(!process.env.E2E_ADMIN_EMAIL||!process.env.E2E_ADMIN_PASSWORD,'Нужен изолированный тестовый администратор')
  await startGame(page)
  await menuItem(page,'Тестовый режим')
  await page.getByRole('button',{name:'Сбросить тест'}).click()
  await expect(page.locator('.chapter-cover')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button',{name:'Начать главу'})).toBeVisible()
  await page.getByRole('button',{name:'Начать главу'}).click()
  await expect(page.locator('.scene-viewer')).toBeVisible()
})

test('после перезагрузки крупный план и прогресс восстановлены',async ({page})=>{
  test.skip(!process.env.E2E_ADMIN_EMAIL||!process.env.E2E_ADMIN_PASSWORD,'Нужен изолированный тестовый администратор')
  await startGame(page)
  await dismissTips(page)
  await world(page)
  await expect(page.getByRole('button',{name:'Назад к сцене'})).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button',{name:'Назад к сцене'})).toBeVisible()
})

test('после потери связи осмотр можно повторить',async ({page})=>{
  test.skip(!process.env.E2E_ADMIN_EMAIL||!process.env.E2E_ADMIN_PASSWORD,'Нужен изолированный тестовый администратор')
  await startGame(page)
  await page.route('**/api/v1/game/belmor/action*',route=>route.abort('failed'),{times:1})
  await world(page)
  await expect(page.getByRole('alert')).toContainText('Нет связи с сервером')
  await world(page)
  await expect(page.getByRole('button',{name:'Назад к сцене'})).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button',{name:'Назад к сцене'})).toBeVisible()
})

test('при ошибке загрузки сцены изображение можно загрузить повторно',async ({page})=>{
  test.skip(!process.env.E2E_ADMIN_EMAIL||!process.env.E2E_ADMIN_PASSWORD,'Нужен изолированный тестовый администратор')
  let failing=true
  await page.route('**/game-train-table-v1.webp*',route=>failing?route.abort('failed'):route.continue())
  await startGame(page)
  await world(page)
  const alert=page.getByRole('alert')
  await expect(alert).toContainText('Не удалось загрузить сцену')
  await expect(page.locator('.scene-hit').first()).toBeDisabled()
  failing=false
  await alert.getByRole('button',{name:'Повторить'}).click()
  await expect(alert).toHaveCount(0)
  await expect(page.locator('.scene-viewer')).toHaveAttribute('aria-busy','false')
  await expect(page.locator('.scene-hit').first()).toBeEnabled()
})

test('после закрытия документа фокус возвращается к предмету',async ({page})=>{
  test.skip(!process.env.E2E_ADMIN_EMAIL||!process.env.E2E_ADMIN_PASSWORD,'Нужен изолированный тестовый администратор')
  await startGame(page)
  await world(page)
  const envelope=page.getByRole('button',{name:'Осмотреть: Чужой конверт'})
  await envelope.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(envelope).toBeFocused()
})

for(const optional of [true,false])test('первая глава через объекты мира '+(optional?'с дополнительной линией':'без дополнительных задач'),async ({page})=>{
  test.skip(!process.env.E2E_ADMIN_EMAIL||!process.env.E2E_ADMIN_PASSWORD,'Нужен изолированный тестовый администратор')
  test.setTimeout(180000)
  await startGame(page)
  const dialog=page.getByRole('dialog')
  const button=(name:string)=>dialog.getByRole('button',{name,exact:true})
  const click=async(name:string)=>{await button(name).click();await page.waitForTimeout(120)}
  await shot(page,'01-train');await shot(page,'01a-first-tip');await dismissTips(page)
  await expect(page.locator('[data-guide-target="true"]')).toHaveCount(0)
  await page.getByRole('button',{name:'Подсказка к цели'}).click()
  await expect(page.getByText('На столике что-то оставили.')).toBeVisible()
  await expect(page.locator('[data-guide-target="true"]')).toHaveCount(1)
  await page.emulateMedia({reducedMotion:'reduce'})
  await expect.poll(()=>page.locator('[data-guide-target="true"]').evaluate(el=>getComputedStyle(el,'::after').animationName)).toBe('none')
  await page.emulateMedia({reducedMotion:'no-preference'})
  await shot(page,'02-hint')
  await world(page);await shot(page,'03-table')
  await world(page);await expect(dialog.getByRole('heading',{name:'Чужой конверт'})).toBeVisible()
  await shot(page,'04-envelope');await click('Открыть конверт')
  await expect(dialog.getByText('Запись сохранена в блокноте')).toBeVisible()
  await shot(page,'04a-letter-open')
  await click('Убрать письмо');await dismissTips(page)
  await world(page);await shot(page,'04b-ticket');await click('Подобрать');await dismissTips(page)
  await world(page);await click('Подобрать');await dismissTips(page)
  await page.getByRole('button',{name:'Инвентарь'}).click();await shot(page,'05-inventory')
  await expect(dialog.locator('.inventory-thumb').first()).toBeVisible()
  await expect.poll(()=>dialog.locator('.inventory-thumb').first().evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  await dialog.getByRole('button',{name:'Осмотреть',exact:true}).first().click()
  await expect(dialog.locator('.inventory-art')).toBeVisible()
  await click('К инвентарю')
  await click('Закрыть')
  await menuItem(page,'Помощь');await click('Доступные объекты сцены')
  await click('Дорожный футляр');await click('Подобрать');await dismissTips(page)
  if(optional){
    await menuItem(page,'Помощь');await click('Доступные объекты сцены')
    await click('Фотография Ривьеры');await shot(page,'05a-photo')
    for(let i=1;i<=4;i++){await click(String(i));await click('Место '+i)}
    await click('Проверить сборку')
  }
  await world(page);await world(page)
  await expect(dialog.getByRole('heading',{name:'Шкатулка с обрывками'})).toBeVisible()
  await click('Применить · Ключ')
  await expect(dialog.getByRole('heading',{name:'Разорванная записка'})).toBeVisible()
  await shot(page,'06-note')
  await click('Для шкатулки нужны');await click('Место 1')
  await click('Закрыть');await world(page);await click('Применить · Ключ')
  await expect(dialog.getByRole('button',{name:'Место 1'})).toHaveText('Для шкатулки нужны')
  for(const [i,t] of ['три дорожных числа.','Сначала найди','номер вагона,','затем найди','номер места,','а последним возьми','номер багажа.'].entries()){await click(t);await click('Место '+(i+2))}
  await click('Проверить сборку');await dismissTips(page)
  await world(page);await shot(page,'07-station')
  await world(page);await click('Осмотреть');await dismissTips(page)
  await world(page);await shot(page,'08-dialogue')
  await dialog.getByRole('button',{name:/гранд-отель/}).click()
  await expect(dialog.getByRole('heading',{name:'Клара Вальмон'})).toBeVisible()
  await click('Продолжить');await dismissTips(page)
  await world(page);await shot(page,'09-schedule')
  await solvePlatformSchedule(dialog)
  await world(page);await click('Подобрать');await dismissTips(page)
  await world(page);await click('Подобрать');await dismissTips(page)
  await world(page);await shot(page,'10-hotel')
  await world(page)
  await dialog.getByRole('button',{name:/оставил/}).click()
  await click('Продолжить');await dismissTips(page)
  await world(page);await world(page);await click('Применить · Лупа')
  await shot(page,'11-ledger')
  await solveGuestLedger(dialog)

  await world(page);await shot(page,'12-envelopes')
  await dialog.getByRole('button',{name:/Синий/}).click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await dialog.getByRole('button',{name:/Зелёный/}).click()
  await world(page);await shot(page,'13-room')
  await world(page);await world(page);await click('Осмотреть');await click('Убрать письмо')
  await world(page)
  await expect(dialog.getByRole('heading',{name:'Замок шкатулки'})).toBeVisible()
  await shot(page,'14-lock')
  const disc=await dialog.locator('.lock-disc').first().boundingBox()
  expect(disc).toBeTruthy()
  const cx=disc!.x+disc!.width/2,cy=disc!.y+disc!.height/2,r=disc!.width*0.35
  await page.mouse.move(cx,cy-r);await page.mouse.down()
  for(let i=1;i<=10;i++){
    const a=-Math.PI/2+i*0.09
    await page.mouse.move(cx+Math.cos(a)*r,cy+Math.sin(a)*r)
  }
  await page.mouse.up()
  await expect(dialog.getByLabel('Код',{exact:true})).toHaveValue('100')
  await dialog.getByLabel('Код',{exact:true}).fill('111');await click('Открыть замок')
  await expect(dialog.getByRole('alert')).toBeVisible()
  await dialog.getByLabel('Код',{exact:true}).fill('247');await click('Открыть замок')
  await world(page);await shot(page,'15-cipher')
  await page.emulateMedia({reducedMotion:'reduce'})
  for(let shift=0;shift<26;shift++){
    await dialog.getByLabel('Сдвиг кольца').fill(String(shift))
    await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
    const result=await dialog.locator('.cipher-dial').evaluate(dial=>{
      const center=dial.getBoundingClientRect(),cx=center.left+center.width/2,cy=center.top+center.height/2
      const angle=(el:Element)=>{const r=el.getBoundingClientRect();return Math.atan2(r.top+r.height/2-cy,r.left+r.width/2-cx)}
      const outer=Array.from(dial.querySelectorAll('.cipher-outer span'))
      const inner=Array.from(dial.querySelectorAll('.cipher-ring span'))
      return outer.map((el,i)=>{
        const nearest=inner.map(n=>({letter:n.textContent,delta:Math.abs(Math.atan2(Math.sin(angle(n)-angle(el)),Math.cos(angle(n)-angle(el))))}))
          .sort((a,b)=>a.delta-b.delta)[0]
        return {outer:el.textContent,inner:nearest.letter,delta:nearest.delta,index:i}
      })
    })
    for(const row of result){
      expect(row.inner).toBe(String.fromCharCode(65+(row.index-shift+26)%26))
      expect(row.delta).toBeLessThan(.035)
    }
    await expect(dialog.locator('.cipher-pair b:nth-of-type(2)')).toHaveText(
      Array.from('YLOOD',c=>String.fromCharCode(65+(c.charCodeAt(0)-65-shift+26)%26)))
  }
  await dialog.getByLabel('Сдвиг кольца').fill('3')
  await click('Прочитать записку')
  await expect(dialog.getByRole('heading',{name:'Записка Верне'})).toBeVisible()
  await click('Убрать в блокнот')
  await expect(page.getByRole('timer',{name:'Время ожидания'})).toContainText('До выезда на виллу')
  await expect(page.getByText('Лоран ищет квитанцию с отметками о гостях и передаче ключа. Пока осмотри номер.')).toBeVisible()
  await shot(page,'16-wait')
  if(optional){
    await menuItem(page,'Тестовый режим')
    await dialog.getByRole('button',{name:/Ускорить · Лоран/}).click()
    await page.getByRole('button',{name:'Осмотреть: Карман чемодана'}).click()
    await expect(dialog.getByRole('heading',{name:'Карман чемодана'})).toBeVisible()
    if(await button('Осмотреть').isVisible())await click('Осмотреть')
    await click('Убрать квитанцию')
    await page.getByRole('button',{name:'Восстановить хронологию'}).click()
    await expect(dialog.getByRole('heading',{name:'Хронология гостей'})).toBeVisible()
    await click('Открыть квитанцию')
    await expect(dialog.getByText(/Сначала прибыл издатель/)).toBeVisible()
    await click('Убрать квитанцию');await shot(page,'17-chronology')
    for(const [i,t] of ['Прибыл издатель','Прибыла актриса','Лоран получил письмо','Передан ключ'].entries()){
      await click(t);await click('Место '+(i+1))
    }
    await click('Проверить сборку')
    await expect(page.getByText('Дождись ужина на вилле. Можно остаться в любой локации.')).toBeVisible()
    await menuItem(page,'Тестовый режим')
    await dialog.getByRole('button',{name:'Открыть · Вокзал Бельмора'}).click()
    await expect(page.locator('.scene-viewer')).toHaveAttribute('aria-label','Сцена: Вокзал Бельмора')
    await expect(page.getByRole('timer',{name:'Время ожидания'})).toContainText('До выезда на виллу')
  }
  await menuItem(page,'Тестовый режим')
  await dialog.getByRole('button',{name:'Ускорить ожидание'}).click()
  await page.getByRole('button',{name:'Отправиться на виллу'}).click()
  await expect(page.locator('.scene-viewer')).toHaveAttribute('aria-label','Сцена: Вход на виллу')
  await page.getByRole('button',{name:'Выйти из сцены'}).click()
  await click('К списку глав')
  await page.getByRole('button',{name:/I · Прибытие в Бельмор/}).click()
  await page.getByRole('button',{name:'Выйти из сцены'}).click()
  await click('К списку глав')
  await expect(page.getByLabel('Звёзд '+(optional?3:1)+' из 3')).toBeVisible()
})
