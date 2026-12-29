<script setup lang="ts">
import AdminImportacao from '@/components/admin/ImportacoesAdmin.vue'
import BairrosAdmin from '@/components/admin/BairrosAdmin.vue'
import NaturezasAdmin from '@/components/admin/NaturezasAdmin.vue'
import TiposEspacoAdmin from '@/components/admin/TiposEspacoAdmin.vue'
import ExcecoesAdmin from '@/components/admin/ExcecoesAdmin.vue'
import AbreviacoesAdmin from '@/components/admin/AbreviacoesAdmin.vue'
import ImpedimentosAdmin from '@/components/admin/ImpedimentosAdmin.vue'
import DocumentosAdmin from '@/components/admin/DocumentosAdmin.vue'
import UsuariosAdmin from '@/components/admin/UsuariosAdmin.vue'
import { useAdmin } from '@/composables/useAdmin'

const { abas, abaAtiva, trocarAba } = useAdmin()
</script>

<template>
  <main id="conteudo-principal" tabindex="-1" class="admin-view">
    <header class="admin-view__cabecalho">
      <h1>Administração</h1>
      <p>Catálogos, impedimentos e usuários. Visível apenas para administradores.</p>
    </header>

    <div class="admin-abas" role="tablist" aria-label="Seções da administração">
      <button
        v-for="aba in abas"
        :id="`admin-aba-${aba.id}`"
        :key="aba.id"
        type="button"
        role="tab"
        class="admin-aba"
        :class="{ 'admin-aba--ativa': aba.id === abaAtiva }"
        :aria-selected="aba.id === abaAtiva"
        :aria-controls="`admin-painel-${aba.id}`"
        @click="trocarAba(aba.id)"
      >
        {{ aba.rotulo }}
      </button>
    </div>

    <div v-if="abaAtiva === 'importacao'" id="admin-painel-importacao" role="tabpanel" aria-labelledby="admin-aba-importacao">
      <AdminImportacao />
    </div>
    <div v-if="abaAtiva === 'bairros'" id="admin-painel-bairros" role="tabpanel" aria-labelledby="admin-aba-bairros">
      <BairrosAdmin />
    </div>
    <div v-if="abaAtiva === 'naturezas'" id="admin-painel-naturezas" role="tabpanel" aria-labelledby="admin-aba-naturezas">
      <NaturezasAdmin />
    </div>
    <div v-if="abaAtiva === 'tipos-espaco'" id="admin-painel-tipos-espaco" role="tabpanel" aria-labelledby="admin-aba-tipos-espaco">
      <TiposEspacoAdmin />
    </div>
    <div v-if="abaAtiva === 'excecoes'" id="admin-painel-excecoes" role="tabpanel" aria-labelledby="admin-aba-excecoes">
      <ExcecoesAdmin />
    </div>
    <div v-if="abaAtiva === 'abreviacoes'" id="admin-painel-abreviacoes" role="tabpanel" aria-labelledby="admin-aba-abreviacoes">
      <AbreviacoesAdmin />
    </div>
    <div v-if="abaAtiva === 'impedimentos'" id="admin-painel-impedimentos" role="tabpanel" aria-labelledby="admin-aba-impedimentos">
      <ImpedimentosAdmin />
    </div>
    <div v-if="abaAtiva === 'documentos'" id="admin-painel-documentos" role="tabpanel" aria-labelledby="admin-aba-documentos">
      <DocumentosAdmin />
    </div>
    <div v-if="abaAtiva === 'usuarios'" id="admin-painel-usuarios" role="tabpanel" aria-labelledby="admin-aba-usuarios">
      <UsuariosAdmin />
    </div>
  </main>
</template>
