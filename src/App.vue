<script setup lang="ts">
import BarraSuperior from '@/components/layout/BarraSuperior.vue'
import { useAppShell } from '@/composables/useAppShell'

const { visaoAtiva, rotaPublica, usuarioEmail, trocarVisao, sair } = useAppShell()
</script>

<template>
  <BarraSuperior
    v-if="!rotaPublica"
    :visao-ativa="visaoAtiva"
    :usuario-email="usuarioEmail"
    @trocar-visao="trocarVisao"
    @sair="sair"
  />
  <RouterView />
</template>
