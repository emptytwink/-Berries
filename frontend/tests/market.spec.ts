import { test, expect } from '@playwright/test'

test.beforeEach(async ({page})=>{
  const email=process.env.E2E_EMAIL, password=process.env.E2E_PASSWORD
  test.skip(!email||!password,'Set E2E_EMAIL and E2E_PASSWORD for a dedicated test user')
  await page.goto('/')
  await page.getByLabel('Электронная почта').fill(email!)
  await page.getByLabel('Пароль',{exact:true}).fill(password!)
  await page.getByRole('button',{name:'Войти'}).click()
  await expect(page.getByRole('heading',{name:'Подарки',exact:true})).toBeVisible()
})

test('search, favorite and order',async ({page})=>{
  await page.getByLabel('Поиск подарков').fill('Кофе')
  await page.getByLabel('Поиск подарков').press('Enter')
  await expect(page.getByRole('button',{name:'Кофе от любимого',exact:true})).toBeVisible()
  if(await page.getByRole('button',{name:'Убрать из избранного'}).count()) await page.getByRole('button',{name:'Убрать из избранного'}).first().click()
  await page.getByRole('button',{name:'В избранное'}).first().click()
  await expect(page.getByRole('button',{name:'Убрать из избранного'}).first()).toBeVisible()
  await page.getByRole('button',{name:'Убрать из избранного'}).first().click()
  await page.locator('#products').getByRole('button',{name:'Кофе от любимого',exact:true}).click()
  await page.getByRole('button',{name:'Получить подарок'}).click()
  await expect(page.getByText('Остаток баланса')).toBeVisible()
  await page.getByRole('button',{name:'Подтвердить заказ'}).click()
  await expect(page.getByRole('dialog').getByRole('heading',{name:'Мои заказы'})).toBeVisible()
  await expect(page.getByText('Кофе от любимого').first()).toBeVisible()
  await page.getByRole('button',{name:'Отменить заказ'}).first().click()
  await expect(page.getByText('Отменён').first()).toBeVisible()
})

test('responsive widths and account dialogs',async ({page})=>{
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  for (const width of [320,375,390,430,768,1024,1440]) {
    await page.setViewportSize({width,height:900})
    await page.goto('/#home')
    await expect(page.locator('main h1')).toBeVisible()
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth),{message:String(width)}).toBeLessThanOrEqual(0)
    await page.getByRole('button',{name:'Меню пользователя'}).click()
    await page.getByRole('button',{name:'Профиль',exact:true}).click()
    await expect(page.getByRole('dialog').getByRole('heading',{name:'Профиль'})).toBeVisible()
    await page.getByRole('button',{name:'Закрыть',exact:true}).click()
  }
  expect(errors).toEqual([])
})

test('single storefront with wheel, favorites and account menu',async ({page})=>{
  await expect(page.getByRole('heading',{name:'Колесо фортуны'})).toBeVisible()
  await expect(page.getByRole('button',{name:'Крутить колесо'})).toBeVisible()
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await page.route('**/api/v1/products?favorite_only=true*',route=>route.fulfill({json:[]}))
  await page.reload()
  await page.locator('#products .product-card').first().waitFor()
  await expect(page.getByRole('heading',{name:'Избранное',exact:true})).toHaveCount(0)
  await page.getByRole('button',{name:'Меню пользователя'}).click()
  await page.getByRole('button',{name:'Мои заказы'}).click()
  await expect(page.getByRole('dialog').getByRole('heading',{name:'Мои заказы'})).toBeVisible()
  await page.getByRole('button',{name:'Закрыть',exact:true}).click()
  await expect(page.getByText('Возможные сюрпризы')).toHaveCount(0)
  await page.goto('/#wheel')
  await expect(page).toHaveURL(/#home$/)
  await expect(page.getByRole('heading',{name:'Колесо фортуны'})).toBeVisible()
})

test('wheel shows the confirmed result on the storefront',async ({page})=>{
  let spun=false
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.route('**/api/v1/wheel',route=>route.fulfill({json:{
    next_at:spun?new Date(Date.now()+86400000).toISOString():null,
    prizes:[{id:1,name:'ЛавКоины'},{id:2,name:'Сюрприз'}]
  }}))
  await page.route('**/api/v1/wheel/spin',route=>{
    spun=true
    return route.fulfill({json:{id:1,prize_id:2,name:'Сюрприз',description:'Подарок для тебя',created:new Date().toISOString()}})
  })
  await page.reload()
  await page.getByRole('button',{name:'Крутить колесо'}).click()
  await expect(page.getByRole('dialog').getByText('Сюрприз',{exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Готово'}).click()
  await expect(page.getByText(/До вращения/)).toBeVisible()
  await expect(page.getByRole('button',{name:'Крутить колесо'})).toBeDisabled()
})
