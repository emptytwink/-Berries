import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir:'./tests',testMatch:'villa.spec.ts',timeout:240000,workers:1,fullyParallel:false,
  outputDir:process.env.E2E_ARTIFACT_DIR?process.env.E2E_ARTIFACT_DIR+'/villa-results':undefined,
  use:{baseURL:process.env.E2E_URL||'http://127.0.0.1:15174',browserName:process.env.E2E_BROWSER==='chromium'?'chromium':'webkit',trace:'retain-on-failure',actionTimeout:10000,
    launchOptions:process.env.E2E_BROWSER==='chromium'&&process.env.E2E_CHROMIUM_PATH?{executablePath:process.env.E2E_CHROMIUM_PATH}:undefined},
  projects:[
    {name:'iphone',use:{...devices['iPhone 13'],viewport:{width:390,height:844},deviceScaleFactor:1}},
    {name:'ipad',use:{...devices['iPad Pro 11'],viewport:{width:834,height:1194},deviceScaleFactor:1}}
  ]
})
