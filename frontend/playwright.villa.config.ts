import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir:'./tests',testMatch:'villa.spec.ts',timeout:240000,workers:1,fullyParallel:false,
  use:{baseURL:process.env.E2E_URL||'http://127.0.0.1:15174',browserName:'webkit',trace:'retain-on-failure',actionTimeout:10000},
  projects:[
    {name:'iphone',use:{...devices['iPhone 13'],viewport:{width:390,height:844},deviceScaleFactor:1}},
    {name:'ipad',use:{...devices['iPad Pro 11'],viewport:{width:834,height:1194},deviceScaleFactor:1}}
  ]
})
