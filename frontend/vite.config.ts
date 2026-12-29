import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
const apiOrigin=process.env.API_PROXY_TARGET||'http://127.0.0.1:8000'
export default defineConfig({plugins:[react()],cacheDir:process.env.VITE_CACHE_DIR||'node_modules/.vite',
  server:{strictPort:true,proxy:{'/api':apiOrigin,'/uploads':apiOrigin,'/health':apiOrigin}},
  preview:{strictPort:true,proxy:{'/api':apiOrigin,'/uploads':apiOrigin,'/health':apiOrigin}}})
