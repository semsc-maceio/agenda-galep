<script setup lang="ts">
import { useAdminUsuarios } from '@/composables/admin/useAdminUsuarios'

const {
  usuarios,
  carregando,
  erro,
  mensagem,
  salvandoId,
  editandoId,
  editandoNome,
  editandoCpf,
  editandoIdentificador,
  salvandoDadosId,
  ehProprio,
  ehAdministrador,
  papelExibido,
  rotuloPapelUsuario,
  podeAlterarPapel,
  cpfFormatado,
  iniciarEdicao,
  cancelarEdicao,
  salvarDados,
  aoMudarPapel,
} = useAdminUsuarios()
</script>

<template>
  <section class="admin-secao cartao" aria-labelledby="admin-usuarios-titulo">
    <div class="admin-secao__cabecalho">
      <div>
        <h2 id="admin-usuarios-titulo" class="admin-secao__titulo">Usuários e perfis</h2>
        <p class="admin-secao__dica">
          Quem acessa a agenda e com qual papel. <code>SUDO</code> tem todos os privilégios de
          <code>ADMIN</code> e é o único que pode alterar papéis; <code>ADMIN</code> importa o CSV
          e gerencia os catálogos; <code>EQUIPE</code> usa as visões e edita eventos;
          <code>LEITURA</code> apenas consulta, sem criar, editar, mover ou exportar. Contas são criadas e removidas no Supabase Dashboard
          (Authentication → Users); aqui você mantém o nome completo, o CPF usado na assinatura da
          declaração e o identificador de até 5 caracteres usado no título dos documentos emitidos
          pelo administrador. O seu próprio papel não pode ser alterado por esta tela.
        </p>
      </div>
    </div>

    <p v-if="mensagem.length > 0" class="admin-secao__mensagem" role="status">{{ mensagem }}</p>
    <p v-if="erro.length > 0" class="admin-secao__erro" role="alert">{{ erro }}</p>
    <p v-if="carregando" class="admin-secao__vazio" role="status">Carregando usuários…</p>

    <div v-else class="admin-tabela-wrap">
      <table class="tabela admin-tabela">
        <thead>
          <tr>
            <th class="tabela__celula" scope="col">E-mail</th>
            <th class="tabela__celula" scope="col">Nome completo</th>
            <th class="tabela__celula" scope="col">CPF</th>
            <th class="tabela__celula" scope="col">Identificador</th>
            <th class="tabela__celula" scope="col">Papel</th>
            <th class="tabela__celula" scope="col"><span class="admin-sr-only">Ações</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="usuario in usuarios" :key="usuario.id">
            <td class="tabela__celula">{{ usuario.email }}</td>
            <td class="tabela__celula">
              <input
                v-if="editandoId === usuario.id"
                v-model="editandoNome"
                class="admin-input admin-input--usuario"
                type="text"
                aria-label="Nome completo"
                autocomplete="off"
                required
              />
              <span v-else>{{ usuario.nomeCompleto.length > 0 ? usuario.nomeCompleto : '—' }}</span>
            </td>
            <td class="tabela__celula">
              <input
                v-if="editandoId === usuario.id"
                v-model="editandoCpf"
                class="admin-input admin-input--cpf"
                type="text"
                aria-label="CPF"
                placeholder="000.000.000-00"
                autocomplete="off"
                required
              />
              <span v-else>{{ cpfFormatado(usuario.cpf) }}</span>
            </td>
            <td class="tabela__celula">
              <template v-if="editandoId === usuario.id && ehAdministrador(usuario)">
                <input
                  v-model="editandoIdentificador"
                  class="admin-input admin-input--identificador"
                  type="text"
                  aria-label="Identificador de documentos"
                  placeholder="JH"
                  maxlength="5"
                  autocomplete="off"
                  required
                />
              </template>
              <span v-else>{{ usuario.identificadorDoc.length > 0 ? usuario.identificadorDoc : '—' }}</span>
            </td>
            <td class="tabela__celula">
              <span class="admin-badge" :class="ehAdministrador(usuario) ? 'admin-badge--ok' : ''">
                {{ rotuloPapelUsuario(usuario) }}
              </span>
            </td>
            <td class="tabela__celula">
              <template v-if="editandoId === usuario.id">
                <button
                  type="button"
                  class="botao botao--primario"
                  :disabled="salvandoDadosId === usuario.id"
                  @click="salvarDados(usuario)"
                >
                  {{ salvandoDadosId === usuario.id ? 'Salvando…' : 'Salvar dados' }}
                </button>
                <button type="button" class="botao botao--secundario" @click="cancelarEdicao">
                  Cancelar
                </button>
              </template>
              <template v-else>
                <button
                  type="button"
                  class="botao botao--secundario"
                  @click="iniciarEdicao(usuario)"
                >
                  Editar dados
                </button>
                <select
                  v-if="podeAlterarPapel(usuario)"
                  class="admin-input admin-input--papel"
                  aria-label="Alterar papel"
                  :value="papelExibido(usuario)"
                  :disabled="salvandoId === usuario.id"
                  @change="aoMudarPapel(usuario, $event)"
                >
                  <option value="EQUIPE">Equipe</option>
                  <option value="ADMIN">Administrador</option>
                  <option value="LEITURA">Leitura</option>
                </select>
                <span v-else-if="ehProprio(usuario)" class="admin-lista__vazio">você</span>
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
