import { test, expect, devices, type Page, type APIRequestContext } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const api = process.env.E2E_API_URL!
const headers = { 'X-Test-Token': process.env.E2E_CLOCK_TOKEN! }

async function player(page: Page, request: APIRequestContext) {
  const created = await request.post(api + '/__test__/user', { headers })
  expect(created.ok()).toBeTruthy()
  const user = await created.json()
  const prepared = await request.post(api + '/__test__/prepare-chapter', {
    headers, params: { email: user.email, number: 4 },
  })
  expect(prepared.ok()).toBeTruthy()
  await page.goto('/#home')
  await page.getByLabel('Электронная почта').fill(user.email)
  await page.getByLabel('Пароль', { exact: true }).fill(user.password)
  await page.getByRole('button', { name: 'Войти' }).click()
  await expect(page.getByLabel('Баланс 100 ЛК')).toBeVisible()
  await page.evaluate(() => sessionStorage.setItem('game-chapter-player', 'ch04'))
  await page.goto('/#game')
  await page.getByRole('button', { name: 'Начать главу' }).click()
  await expect(page.locator('.scene-viewer')).toBeVisible()
}

async function object(page: Page, id: string, touch: boolean) {
  const el = page.locator('[data-scene-object="' + id + '"], [data-travel-object="' + id + '"]')
  await expect(el).toBeVisible()
  if (touch) await el.tap()
  else { await el.focus(); await el.press('Enter') }
}
async function button(page: Page, name: string) {
  await page.getByRole('dialog').getByRole('button', { name, exact: true }).click()
}
async function shot(page: Page, device: string, name: string) {
  if (process.env.CH04_SCREENSHOTS !== '1') return
  const scenes: Record<string, string> = {
    '01-entrance': 'Вход в архив', '02-reading-room': 'Читальный зал',
    '03-table': 'Стол с документами', '11-catalogue': 'Каталожные шкафы',
  }
  if (scenes[name]) await expect(page.locator('.scene-viewer')).toHaveAttribute('aria-label', 'Сцена: ' + scenes[name])
  if (name === '12-exhibition-card') await expect(page.getByRole('dialog').getByRole('heading', { name: 'Карточка выставки' })).toBeVisible()
  const dir = resolve('..', 'docs', 'chapters', 'ch04', 'screenshots', device)
  mkdirSync(dir, { recursive: true })
  await page.locator('.scene-picture img').evaluate(async el => { await (el as HTMLImageElement).decode() })
  const toast = page.getByRole('button', { name: 'Закрыть сообщение' })
  if (await toast.isVisible() && !await page.getByRole('dialog').count()) await toast.click()
  await page.screenshot({ path: resolve(dir, name + '.jpg'), quality: 82, animations: 'disabled' })
}

for (const device of ['iphone', 'ipad'] as const) test('архивное расследование ' + device, async ({ browser, browserName, request }) => {
  test.setTimeout(180000)
  const phone = device === 'iphone'
  const context = await browser.newContext({
    ...(phone ? devices['iPhone 13'] : devices['iPad Pro 11']),
    viewport: phone ? { width: 390, height: 844 } : { width: 834, height: 1194 },
    baseURL: process.env.E2E_URL, deviceScaleFactor: 1,
  })
  try {
    const page = await context.newPage()
    await player(page, request)
    const obj = (id: string) => object(page, id, true)
    const dialog = page.getByRole('dialog')
    await shot(page, device, '01-entrance')
    for (const [width, height] of [[320,568],[375,667],[390,844],[430,932],[768,1024],[834,1194],[820,1180],[1024,1366],[1180,820],[1366,1024],
      [568,320],[667,375],[844,390],[932,430],[1024,768],[1194,834]]) {
      await page.setViewportSize({ width, height })
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      await expect(page.locator('[data-scene-object="ch04-case"]')).toBeVisible()
    }
    await page.setViewportSize(phone ? { width: 390, height: 844 } : { width: 834, height: 1194 })
    await obj('ch04-case')
    await obj('ch04-enter')
    await obj('ch04-russo')
    await button(page, 'Показать номер дела Рено')
    await button(page, 'Продолжить')
    await obj('ch04-desk-room')
    await shot(page, device, '02-reading-room')
    await obj('ch04-room-table')
    await shot(page, device, '03-table')
    await obj('ch04-read')
    for (const [width, height] of [[320,568],[375,667],[390,844],[430,932],[768,1024],[834,1194],[820,1180],[1024,1366],[1180,820],[1366,1024],
      [568,320],[667,375],[844,390],[932,430],[1024,768],[1194,834]]) {
      await page.setViewportSize({ width, height })
      await expect.poll(() => dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
      await dialog.evaluate(el => { el.scrollTop = el.scrollHeight })
      await expect(dialog.getByRole('button', { name: 'Закрыть' })).toBeVisible()
    }
    await page.setViewportSize(phone ? { width: 390, height: 844 } : { width: 834, height: 1194 })
    await dialog.evaluate(el => { el.scrollTop = 0 })
    await button(page, 'Опись')
    await shot(page, device, '04-inventory')
    await button(page, 'Квитанция')
    await button(page, 'Приблизить')
    await shot(page, device, '05-receipt')
    await button(page, 'Письмо семьи')
    await shot(page, device, '06-letter')
    await button(page, 'Расставить документы')
    await button(page, 'Квитанция')
    await button(page, 'Место 1')
    await button(page, 'Отменить ход')
    await button(page, 'Опись')
    await button(page, 'Место 1')
    await shot(page, device, '07-chronology')
    await button(page, 'Запись выставки')
    await button(page, 'Место 2')
    const handle = dialog.getByRole('button', { name: 'Перетащить Опись' })
    const target = dialog.locator('[data-order-id="exhibition"]')
    await handle.scrollIntoViewIfNeeded()
    const a = await handle.boundingBox(), b = await target.boundingBox()
    expect(a && b).toBeTruthy()
    await page.mouse.move(a!.x + a!.width / 2, a!.y + a!.height / 2)
    await page.mouse.down()
    await page.mouse.move(b!.x + b!.width / 2, b!.y + b!.height / 2, { steps: 8 })
    await page.mouse.up()
    await expect(dialog.locator('.archive-sort-slots li').first()).toHaveAttribute('data-order-id', 'exhibition')
    await button(page, 'Отменить ход')
    if (phone && browserName === 'chromium') {
      await handle.scrollIntoViewIfNeeded()
      const from = await handle.boundingBox(), to = await target.boundingBox()
      const cdp = await context.newCDPSession(page)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from!.x + from!.width / 2, y: from!.y + from!.height / 2, id: 1 }] })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: to!.x + to!.width / 2, y: to!.y + to!.height / 2, id: 1 }] })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await expect(dialog.locator('.archive-sort-slots li').first()).toHaveAttribute('data-order-id', 'exhibition')
      await button(page, 'Отменить ход')
      await cdp.detach()
    }
    await handle.evaluate(el => el.addEventListener('pointerdown', e => {
      el.setAttribute('data-pointer-id', String((e as PointerEvent).pointerId))
    }, { once: true }))
    await handle.scrollIntoViewIfNeeded()
    const c = await handle.boundingBox()
    await page.mouse.move(c!.x + c!.width / 2, c!.y + c!.height / 2)
    await page.mouse.down()
    await handle.evaluate(el => el.dispatchEvent(new PointerEvent('pointercancel', {
      bubbles: true, pointerId: Number(el.getAttribute('data-pointer-id')),
    })))
    await page.mouse.up()
    await expect(dialog.locator('.archive-sort-slots li').first()).toHaveAttribute('data-order-id', 'inventory')
    await button(page, 'Квитанция')
    await button(page, 'Место 3')
    await button(page, 'Проверить хронологию')
    await expect(dialog).toHaveCount(0)
    await obj('ch04-compare')
    await dialog.getByLabel('Сравнить с').selectOption({ label: 'Квитанция' })
    if (phone) await button(page, 'Показать второй источник')
    await shot(page, device, '08-comparison')
    for (const [title, text] of [
      ['Опись','№ 42 · «Вечерняя бухта», Л. Моро · метка Л-28-14 · собственник — семья Леклер'],
      ['Запись выставки','«Вечерняя бухта» · передана на временную выставку. Возврат после закрытия.'],
      ['Квитанция','Квитанция о продаже: семья Леклер продала «Вечернюю бухту» Верне.'],
      ['Письмо семьи','Мы не давали согласия на продажу и не подписывали квитанцию.'],
    ]) {
      await button(page, title)
      await button(page, text)
    }
    await button(page, 'Квитанция ↔ письмо семьи')
    await button(page, 'Опись ↔ запись выставки')
    await dialog.getByRole('radio', { name: 'Подпись автоматически доказывает вину' }).check()
    await button(page, 'Проверить связи и вывод')
    await expect(dialog.getByRole('alert')).toBeVisible()
    await dialog.getByRole('radio', { name: 'История перехода собственности требует дополнительной проверки' }).check()
    await button(page, 'Проверить связи и вывод')
    await expect(dialog).toHaveCount(0)
    await obj('ch04-table-room')
    await obj('ch04-room-desk')
    await obj('ch04-discuss')
    await button(page, 'Что означает расхождение?')
    await button(page, 'Продолжить')
    await obj('ch04-copy')
    await expect(dialog).toContainText('Глава IV завершена')
    await shot(page, device, '09-complete')
    await button(page, 'Продолжить осмотр')
    await expect(page.getByRole('timer', { name: 'Время ожидания' })).toBeVisible()
    await shot(page, device, '10-timer')
    await page.reload()
    await expect(page.getByRole('timer', { name: 'Время ожидания' })).toBeVisible()
    await obj('ch04-desk-room')
    await obj('ch04-room-cabinets')
    await shot(page, device, '11-catalogue')
    await obj('ch04-drawer')
    for (const [i, part] of ['М','А','1930','17'].entries()) {
      await button(page, part)
      await button(page, 'Место ' + (i + 1))
    }
    await button(page, 'Проверить номер и открыть ящик')
    await expect(dialog).toHaveCount(0)
    await obj('ch04-open-drawer')
    await obj('ch04-card')
    await shot(page, device, '12-exhibition-card')
    await dialog.getByRole('button', { name: /Вечерняя бухта/ }).click()
    await button(page, 'Название')
    await button(page, 'Номер дела')
    await button(page, 'Связать с записью выставки')
    await expect(dialog).toHaveCount(0)
    const state = await (await page.request.get('/api/v1/game/ch04')).json()
    expect(state.stars).toEqual([0,1,2])
    expect(state.earned).toBe(40)
    expect((await (await page.request.get('/api/v1/me')).json()).balance).toBe(140)
    const me = await (await page.request.get('/api/v1/me')).json()
    const conflict = await page.request.post('/api/v1/game/ch04/action', {
      headers: { 'X-CSRF-Token': me.csrf }, data: { kind: 'close', version: 0 },
    })
    expect(conflict.status()).toBe(409)
    await page.reload()
    expect((await (await page.request.get('/api/v1/me')).json()).balance).toBe(140)
  } finally { await context.close() }
})









