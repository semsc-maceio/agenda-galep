<script setup lang="ts">
import BarraSuperior from '@/components/layout/BarraSuperior.vue'
import RodapeApp from '@/components/layout/RodapeApp.vue'
import MeuPerfilModal from '@/components/ui/MeuPerfilModal.vue'
import { useAppShell } from '@/composables/useAppShell'

const {
  visaoAtiva, adminAtivo, rotaPublica, usuarioEmail, eAdmin, eSudo,
  perfilAberto, trocarVisao, abrirAdmin, abrirPerfil, fecharPerfil, sair,
} = useAppShell()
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
    @trocar-visao="trocarVisao"
    @abrir-admin="abrirAdmin"
    @abrir-perfil="abrirPerfil"
    @sair="sair"
  />
  <RouterView />
  <RodapeApp v-if="!rotaPublica" />
  <MeuPerfilModal v-if="perfilAberto" @fechar="fecharPerfil" />
</template>
