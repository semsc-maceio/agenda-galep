<script setup lang="ts">
import { computed } from 'vue'
import AttentionToast from '@/components/AttentionToast.vue'
import BarraSuperior from '@/components/layout/BarraSuperior.vue'
import RodapeApp from '@/components/layout/RodapeApp.vue'
import MeuPerfilModal from '@/components/ui/MeuPerfilModal.vue'
import { useAppShell } from '@/composables/useAppShell'

const {
  visaoAtiva, adminAtivo, rotaPublica, usuarioEmail, eAdmin, eSudo, eLeitura,
  perfilAberto, trocarVisao, abrirAdmin, abrirPerfil, fecharPerfil, sair,
} = useAppShell()

const mostrarAlertaAtencao = computed(() => !rotaPublica.value && usuarioEmail.value.length > 0)
</script>

<template>
  <a class="pular-conteudo" href="#conteudo-principal">Pular para o conteúdo principal</a>
  <BarraSuperior
    v-if="!rotaPublica"
    :visao-ativa="visaoAtiva"
    :admin-ativo="adminAtivo"
    :usuario-email="usuarioEmail"
    :e-admin="eAdmin"
    :e-sudo="eSudo"
    :e-leitura="eLeitura"
    @trocar-visao="trocarVisao"
    @abrir-admin="abrirAdmin"
    @abrir-perfil="abrirPerfil"
    @sair="sair"
  />
  <AttentionToast v-if="mostrarAlertaAtencao" />
  <RouterView />
  <RodapeApp v-if="!rotaPublica" />
  <MeuPerfilModal v-if="perfilAberto" @fechar="fecharPerfil" />
</template>
