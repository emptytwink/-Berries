import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir:'./tests', timeout:30000, fullyParallel:false,workers:1,
  outputDir:process.env.E2E_ARTIFACT_DIR?process.env.E2E_ARTIFACT_DIR+'/results':undefined,
  use:{baseURL:process.env.E2E_URL||'http://127.0.0.1:5173',browserName:process.env.E2E_BROWSER==='webkit'?'webkit':'chromium',trace:'retain-on-failure',actionTimeout:10000,
    launchOptions:process.env.E2E_BROWSER!=='webkit'&&process.env.E2E_CHROMIUM_PATH?{executablePath:process.env.E2E_CHROMIUM_PATH}:undefined},
})
