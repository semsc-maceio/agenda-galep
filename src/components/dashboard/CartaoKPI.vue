<script setup lang="ts">
defineProps<{
  titulo: string
  valor: string | number
  subtitulo?: string
  destaque?: string
  corDestaque?: 'sucesso' | 'alerta' | 'perigo' | 'neutro'
  icone?: string
  clicavel?: boolean
  ariaLabel?: string
}>()

defineEmits<{
  (e: 'click'): void
}>()

const classesDestaque = {
  sucesso: 'cartao-kpi__destaque--sucesso',
  alerta: 'cartao-kpi__destaque--alerta',
  perigo: 'cartao-kpi__destaque--perigo',
  neutro: 'cartao-kpi__destaque--neutro',
}
</script>

<template>
  <article
    class="cartao-kpi"
    :class="{ 'cartao-kpi--clicavel': clicavel }"
    :aria-label="ariaLabel"
    tabindex="0"
    @click="$emit('click')"
    @keydown.enter="$emit('click')"
    @keydown.space.prevent="$emit('click')"
  >
    <header class="cartao-kpi__cabecalho">
      <h3 class="cartao-kpi__titulo">{{ titulo }}</h3>
      <!-- eslint-disable-next-line vue/no-v-html -->
      <span v-if="icone" class="cartao-kpi__icone" aria-hidden="true" v-html="icone" />
    </header>
    <div class="cartao-kpi__valor">{{ valor }}</div>
    <p v-if="subtitulo" class="cartao-kpi__subtitulo">{{ subtitulo }}</p>
    <p v-if="destaque" :class="['cartao-kpi__destaque', classesDestaque[corDestaque ?? 'neutro']]">
      {{ destaque }}
    </p>
  </article>
</template>