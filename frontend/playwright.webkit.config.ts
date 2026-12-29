import { defineConfig, devices } from '@playwright/test'
export default defineConfig({
  testDir:'./tests',testMatch:'game.spec.ts',timeout:90000,fullyParallel:false,
  outputDir:process.env.E2E_ARTIFACT_DIR?process.env.E2E_ARTIFACT_DIR+'/webkit-results':undefined,
  use:{...devices['iPhone 13'],browserName:'webkit',baseURL:process.env.E2E_URL||'http://127.0.0.1:5173',trace:'retain-on-failure'}
})
