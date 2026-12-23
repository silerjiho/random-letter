import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { devApi } from './api/dev.ts'
import { supabaseApi } from './api/supabase.ts'
import { App } from './App.tsx'
import './styles/tokens.css'
import './styles/app.css'

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } = import.meta.env
// the dev fake is dropped from production builds
const api = url && key ? supabaseApi(url, key) : import.meta.env.DEV ? devApi : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>{api ? <App api={api} /> : <p>Supabase 설정이 없어요. README를 확인해 주세요.</p>}</StrictMode>,
)
