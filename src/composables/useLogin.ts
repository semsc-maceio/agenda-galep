import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

/** Lógica da tela de login (seção 4): e-mail/senha, validação e redirecionamento. */
export function useLogin() {
  const roteador = useRouter()
  const auth = useAuthStore()

  const email = ref<string>('')
  const senha = ref<string>('')
  const carregando = ref<boolean>(false)
  const erro = ref<string>('')
  const mostrarAviso = ref<boolean>(false)

  const podeEnviar = computed<boolean>(
    () => email.value.includes('@') && senha.value.length > 0 && !carregando.value,
  )

  async function entrar(): Promise<void> {
    erro.value = ''
    carregando.value = true
    try {
      const mensagemErro = await auth.entrar(email.value.trim(), senha.value)
      if (mensagemErro !== null) {
        erro.value = mensagemErro
        return
      }
      const destino = typeof roteador.currentRoute.value.query.de === 'string'
        ? roteador.currentRoute.value.query.de
        : '/calendario'
      await roteador.push(destino)
    } finally {
      carregando.value = false
    }
  }

  function abrirAviso(): void {
    mostrarAviso.value = true
  }

  function fecharAviso(): void {
    mostrarAviso.value = false
  }

  return {
    email, senha, carregando, erro, podeEnviar, entrar,
    mostrarAviso, abrirAviso, fecharAviso,
  }
}
