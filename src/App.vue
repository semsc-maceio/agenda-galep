<script setup lang="ts">
import BarraSuperior from '@/components/layout/BarraSuperior.vue'
import RodapeApp from '@/components/layout/RodapeApp.vue'
import { useAppShell } from '@/composables/useAppShell'

const { visaoAtiva, rotaPublica, usuarioEmail, eAdmin, trocarVisao, sair } = useAppShell()
</script>

<template>
  <a class="pular-conteudo" href="#conteudo-principal">Pular para o conteúdo principal</a>
  <BarraSuperior
    v-if="!rotaPublica"
    :visao-ativa="visaoAtiva"
    :usuario-email="usuarioEmail"
    :e-admin="eAdmin"
    @trocar-visao="trocarVisao"
    @sair="sair"
  />
  <RouterView />
  <RodapeApp v-if="!rotaPublica" />
</template>
