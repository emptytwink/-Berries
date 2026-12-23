import type { User } from './types'
let token = ''
export function setSession(user:User|null) { token = user?.csrf ?? '' }
export async function api<T>(path:string, options:RequestInit = {}):Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type','application/json')
  if (token) headers.set('X-CSRF-Token',token)
  const response = await fetch('/api/v1'+path,{...options,headers,credentials:'same-origin'})
  if (!response.ok) {
    const data = await response.json().catch(()=>({detail:'Ошибка соединения'}))
    throw new Error(typeof data.detail === 'string' ? data.detail : 'Проверь введённые данные')
  }
  return response.json() as Promise<T>
}
export const post = <T>(path:string, body?:unknown) => api<T>(path,{method:'POST',body:body===undefined?undefined:JSON.stringify(body)})
export const put = <T>(path:string, body:unknown) => api<T>(path,{method:'PUT',body:JSON.stringify(body)})
export const key = () => crypto.randomUUID()
export const date = (value:string) => new Date(value.endsWith('Z')?value:value+'Z').toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'})
