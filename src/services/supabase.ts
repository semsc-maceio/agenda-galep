import { createClient } from '@supabase/supabase-js'

/**
 * Cliente Supabase com a chave pública (anon). Todo acesso exige sessão
 * autenticada: as políticas de Row Level Security (supabase/migrations) negam
 * leitura e escrita sem usuário logado.
 */

const url = import.meta.env.VITE_SUPABASE_URL
const chaveAnon = import.meta.env.VITE_SUPABASE_ANON_KEY

if (url.length === 0 || chaveAnon.length === 0) {
  throw new Error(
    'Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY. Copie .env.example para .env.local e preencha com o projeto Supabase do ambiente.',
  )
}

export const supabase = createClient(url, chaveAnon, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
})
