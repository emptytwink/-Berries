import { test, expect, devices, type Page, type APIRequestContext } from '@playwright/test'

const api = process.env.E2E_API_URL!
const headers = { 'X-Test-Token': process.env.E2E_CLOCK_TOKEN! }

test.skip(process.env.E2E_FIXTURE_INTEGRATION !== '1', 'Нужен изолированный запуск integration')

async function newPlayer(page: Page, request: APIRequestContext) {
  const created = await request.post(api + '/__test__/user', { headers })
  expect(created.ok()).toBeTruthy()
  const user = await created.json()
  await page.goto('/#home')
  await page.getByLabel('Электронная почта').fill(user.email)
  await page.getByLabel('Пароль', { exact: true }).fill(user.password)
  await page.getByRole('button', { name: 'Войти' }).click()
  await expect(page.getByLabel('Баланс 100 ЛК')).toBeVisible()
  return user.email as string
}

async function prepare(request: APIRequestContext, email: string, number: number) {
  const r = await request.post(api + '/__test__/prepare-chapter', { headers, params: { email, number } })
  expect(r.ok()).toBeTruthy()
}

async function open(page: Page, slug: string) {
  await page.evaluate(slug => sessionStorage.setItem('game-chapter-player', slug), slug)
  await page.goto('/#game')
  await page.getByRole('button', { name: /Начать главу|Продолжить/ }).click()
  await expect(page.locator('.scene-viewer')).toBeVisible()
}

async function inspect(page: Page, label: string) {
  const object = page.getByRole('button', { name: 'Осмотреть: ' + label })
  await object.focus()
  await object.press('Enter')
}

test('две главы регистрируются вместе и переходят через серверное ожидание', async ({ page, request }) => {
  const email = await newPlayer(page, request)
  await prepare(request, email, 3)
  expect((await page.request.get('/api/v1/game/ch04')).status()).toBe(403)
  await open(page, 'ch03')
  await inspect(page, 'Главная улика')
  await expect.poll(async () => (await (await page.request.get('/api/v1/game/ch03')).json()).earned).toBe(7)
  await inspect(page, 'Дополнительная улика')
  await expect.poll(async () => (await (await page.request.get('/api/v1/game/ch03')).json()).earned).toBe(12)
  const advance = async (seconds: number) => {
    expect((await request.post(api + '/__test__/advance', { headers, params: { seconds } })).ok()).toBeTruthy()
    await page.reload()
    await expect(page.locator('.scene-viewer')).toBeVisible()
  }
  await advance(16)
  expect((await page.request.get('/api/v1/game/ch04')).status()).toBe(403)
  await expect(page.getByRole('button', { name: 'Следующая глава' })).toHaveCount(0)
  await advance(15)
  await page.getByRole('button', { name: 'Следующая глава' }).click()
  await expect.poll(async () => (await (await page.request.get('/api/v1/game/ch04')).json()).chapter.id).toBe('ch04')
  await inspect(page, 'Главная улика')
  await expect.poll(async () => (await (await page.request.get('/api/v1/me')).json()).balance).toBe(119)
  await page.reload()
  await expect(page.locator('.scene-viewer')).toBeVisible()
  expect((await (await page.request.get('/api/v1/me')).json()).balance).toBe(119)
})

test('глава 04 проверяется с тестовым предшественником', async ({ page, request }) => {
  const email = await newPlayer(page, request)
  await prepare(request, email, 4)
  await open(page, 'ch04')
  await inspect(page, 'Главная улика')
  await expect.poll(async () => (await (await page.request.get('/api/v1/game/ch04')).json()).earned).toBe(7)
})

test('тестовая глава работает на мобильных размерах и при повороте', async ({ browser, request }, info) => {
  test.setTimeout(120000)
  for (const [width, height] of [[320,568],[375,667],[390,844],[430,932],[768,1024],[834,1194]]) {
    const device = width < 700 ? devices['iPhone 13'] : devices['iPad Pro 11']
    const context = await browser.newContext({ ...device, viewport: { width, height },
      baseURL: process.env.E2E_URL, deviceScaleFactor: 1 })
    try {
      const page = await context.newPage()
      const email = await newPlayer(page, request)
      await prepare(request, email, 3)
      await open(page, 'ch03')
      await expect(page.locator('.scene-picture img')).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      if (width === 390 || width === 834) await page.screenshot({ path: info.outputPath('chapter-'+width+'.png') })
      await page.setViewportSize({ width: height, height: width })
      await page.getByRole('button', { name: 'Осмотреть: Главная улика' }).tap()
      await expect.poll(async () => (await (await page.request.get('/api/v1/game/ch03')).json()).earned).toBe(7)
    } finally { await context.close() }
  }
})
