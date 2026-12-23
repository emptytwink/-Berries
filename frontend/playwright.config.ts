import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir:'./tests', timeout:30000, fullyParallel:false,
  use:{baseURL:process.env.E2E_URL||'http://127.0.0.1:5173',browserName:process.env.E2E_BROWSER==='webkit'?'webkit':'chromium',trace:'retain-on-failure',
    launchOptions:process.env.E2E_BROWSER!=='webkit'&&process.env.E2E_CHROMIUM_PATH?{executablePath:process.env.E2E_CHROMIUM_PATH}:undefined},
})
