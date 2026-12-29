<script setup lang="ts">
import { useBarraSuperior } from '@/composables/useBarraSuperior'
import type { BarraSuperiorProps, BarraSuperiorEmits } from '@/composables/useBarraSuperior'

const props = defineProps<BarraSuperiorProps>()
const emit = defineEmits<BarraSuperiorEmits>()

const {
  visoes, nomeUsuario, papelUsuario, iniciais, menuAberto,
  alternarMenu, selecionarVisao, abrirAdmin, abrirPerfil, sair,
} = useBarraSuperior(props, emit)
</script>

<template>
  <header class="topo">
    <div class="topo__marca">
      <span class="topo__logo" aria-hidden="true">MACEIÓ</span>
      <span class="topo__titulos">
        <strong class="topo__nome">Agenda de Eventos</strong>
        <small class="topo__subtitulo">SEMSC · MACEIÓ</small>
      </span>
    </div>

    <nav class="topo__visoes" aria-label="Visualização">
      <span class="topo__rotulo">Visualização</span>
      <div class="topo__seg">
        <button
          v-for="visao in visoes"
          :key="visao.id"
          type="button"
          class="topo__visao"
          :class="{ 'topo__visao--ativa': visao.id === visaoAtiva }"
          :aria-current="visao.id === visaoAtiva ? 'page' : undefined"
          @click="selecionarVisao(visao.id)"
        >
          <svg class="topo__icone" viewBox="0 0 24 24" aria-hidden="true">
            <path :d="visao.icone" />
          </svg>
          {{ visao.rotulo }}
        </button>
      </div>
    </nav>

    <button
      v-if="eAdmin"
      type="button"
      class="topo__admin"
      :class="{ 'topo__admin--ativo': adminAtivo }"
      :aria-current="adminAtivo ? 'page' : undefined"
      @click="abrirAdmin"
    >
      <svg class="topo__icone" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z" />
      </svg>
      Administração
    </button>

    <div class="topo__usuario">
      <button
        type="button"
        class="topo__perfil"
        :aria-expanded="menuAberto"
        aria-haspopup="menu"
        @click="alternarMenu"
      >
        <span class="topo__avatar" aria-hidden="true">{{ iniciais }}</span>
        <span class="topo__identidade">
          <strong class="topo__pessoa">{{ nomeUsuario }}</strong>
          <small class="topo__papel">{{ papelUsuario }}</small>
        </span>
        <svg class="topo__chevron" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      <div v-if="menuAberto" class="topo__menu" role="menu">
        <span class="topo__menu-email">{{ usuarioEmail }}</span>
        <button type="button" role="menuitem" class="topo__menu-item" @click="abrirPerfil">
          Meus dados
        </button>
        <button type="button" role="menuitem" class="topo__menu-sair" @click="sair">Sair</button>
      </div>
    </div>
  </header>
</template>
