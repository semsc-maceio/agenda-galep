import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'
import pluginVue from 'eslint-plugin-vue'
import regraVueSemLogica from './eslint-rules/vue-no-logic.mjs'

export default defineConfigWithVueTs(
  { ignores: ['dist/**', 'node_modules/**', 'coverage/**', 'supabase/**'] },

  pluginVue.configs['flat/recommended'],
  vueTsConfigs.recommended,

  // Regra do projeto: .vue burros — toda lógica em composables .ts.
  {
    files: ['**/*.vue'],
    plugins: { local: { rules: { 'vue-no-logic': regraVueSemLogica } } },
    rules: {
      'local/vue-no-logic': 'error',
      'vue/multi-word-component-names': 'off',
      'vue/max-attributes-per-line': 'off',
      'vue/singleline-html-element-content-newline': 'off',
      'vue/html-self-closing': 'off',
      'vue/html-indent': ['error', 2],
    },
  },

  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      eqeqeq: ['error', 'smart'],
      'prefer-const': 'error',
    },
  },

  // Scripts de CLI rodam no Node e imprimem no stdout de propósito.
  {
    files: ['scripts/**/*.mjs'],
    rules: { 'no-console': 'off' },
  },
)
