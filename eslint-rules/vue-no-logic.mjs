/**
 * Regra customizada do projeto: os arquivos .vue são "burros".
 *
 * Dentro de `<script setup>` só é permitido:
 *   - imports;
 *   - declarações de props/emits (defineProps, defineEmits, defineExpose,
 *     defineModel, withDefaults);
 *   - uma única chamada ao composable pareado, cujo nome começa com "use"
 *     (ex.: `const { linhas, abrirDetalhe } = useTabelaEventos(props, emit)`).
 *
 * Qualquer outra lógica (ref, computed, watch, funções inline, ifs, chamadas
 * soltas) deve morar no composable, nunca no .vue.
 */

const DIRETIVAS_COMPILER = new Set([
  'defineProps',
  'defineEmits',
  'defineExpose',
  'defineModel',
  'defineOptions',
  'defineSlots',
  'withDefaults',
])

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Proíbe lógica em <script setup>: apenas imports, props/emits e um composable "use*".',
    },
    schema: [
      {
        type: 'object',
        properties: {
          /** Nomes extras de chamadas permitidas na raiz do script setup. */
          allowedCalls: { type: 'array', items: { type: 'string' } },
          /** Nomes extras de variáveis raiz permitidas (ex.: constantes de rota). */
          allowedNames: { type: 'array', items: { type: 'string' } },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      semLogica:
        "{{ nome }} não é permitido em <script setup>. Mova para o composable pareado (composables/use*.ts) e importe o resultado aqui.",
      declaracaoDireta:
        "Declare '{{ nome }}' no composable pareado (composables/use*.ts) e exponha pelo retorno dele. O .vue deve conter apenas imports, props/emits e o composable.",
      chamadaSolta:
        "'{{ nome }}(...)' não é permitido em <script setup>. Chame dentro do composable pareado (composables/use*.ts).",
      multiComposables:
        'Um .vue deve chamar um único composable na raiz. Combine a lógica em um composable (ou um composable que orquestre os outros).',
    },
  },
  create(context) {
    const opcoes = context.options[0] ?? {}
    /** @type {Set<string>} */
    const chamadasPermitidas = new Set(opcoes.allowedCalls ?? [])
    /** @type {Set<string>} */
    const nomesPermitidos = new Set(opcoes.allowedNames ?? [])

    /**
     * Nome do callee, quando identificável.
     * @param {import('estree').Expression|null|undefined} callee
     */
    function nomeDoCallee(callee) {
      if (!callee) return undefined
      if (callee.type === 'Identifier') return callee.name
      if (callee.type === 'MemberExpression' && callee.property.type === 'Identifier') {
        return callee.property.name
      }
      return undefined
    }

    /** @param {import('estree').Node} no */
    function declaracaoDePropOuEmits(no) {
      return (
        no.type === 'CallExpression' &&
        ((no.callee.type === 'Identifier' && DIRETIVAS_COMPILER.has(no.callee.name)) ||
          (no.callee.type === 'CallExpression' &&
            no.callee.callee.type === 'Identifier' &&
            no.callee.callee.name === 'withDefaults'))
      )
    }

    /** @param {import('estree').Node} no */
    function nomeDeComposable(no) {
      const nome = nomeDoCallee(no.callee)
      return nome && /^use[A-Z0-9]/u.test(nome) ? nome : undefined
    }

    return {
      'Program:exit'(programa) {
        const scriptSetup = programa.parent
        if (!scriptSetup || scriptSetup.type !== 'VElement' || scriptSetup.name !== 'script') {
          return
        }
        const atributoSetup = scriptSetup.startTag.attributes.some(
          (a) => a.directive === false && a.key.name.name === 'setup',
        )
        if (!atributoSetup) return

        const corpo = programa.body ?? []
        const locaisPermitidos = new Set(['props', 'emit'])
        let composablesVistos = 0

        for (const instrucao of corpo) {
          if (instrucao.type === 'ImportDeclaration') continue

          if (instrucao.type === 'VariableDeclaration') {
            for (const declarador of instrucao.declarations) {
              const init = declarador.init
              if (!init || !declaracaoDePropOuEmits(init)) {
                const composable = init ? nomeDeComposable(init) : undefined
                if (composable) {
                  composablesVistos += 1
                  if (composablesVistos > 1) {
                    context.report({ node: declarador, messageId: 'multiComposables' })
                  }
                  // O composable pode receber props/emit: registra os nomes.
                  for (const argumento of (init.arguments ?? [])) {
                    if (argumento.type === 'Identifier') locaisPermitidos.add(argumento.name)
                  }
                  continue
                }
                const nomeChamada = init ? nomeDoCallee(init.callee) : undefined
                if (nomeChamada && chamadasPermitidas.has(nomeChamada)) continue
                if (nomeChamada) {
                  context.report({
                    node: declarador,
                    messageId: 'chamadaSolta',
                    data: { nome: nomeChamada },
                  })
                  continue
                }
                const nome = declarador.id.type === 'Identifier' ? declarador.id.name : 'valor'
                if (!nomesPermitidos.has(nome)) {
                  context.report({
                    node: declarador,
                    messageId: 'declaracaoDireta',
                    data: { nome },
                  })
                }
              }
            }
            continue
          }

          if (instrucao.type === 'ExpressionStatement') {
            const no = instrucao.expression
            if (declaracaoDePropOuEmits(no)) continue
            if (no.type === 'CallExpression') {
              const composable = nomeDeComposable(no)
              if (composable) {
                composablesVistos += 1
                if (composablesVistos > 1) {
                  context.report({ node: no, messageId: 'multiComposables' })
                }
                continue
              }
              const nome = nomeDoCallee(no.callee) ?? 'expressão'
              context.report({ node: no, messageId: 'chamadaSolta', data: { nome } })
              continue
            }
            const nome = nomeDoCallee(no.callee) ?? 'expressão'
            context.report({ node: no, messageId: 'semLogica', data: { nome } })
            continue
          }

          // Funções, classes, enums, ifs, fors, try/catch etc. no script setup.
          const nome =
            (instrucao.id && instrucao.id.type === 'Identifier' && instrucao.id.name) ||
            instrucao.type
          context.report({ node: instrucao, messageId: 'semLogica', data: { nome } })
        }
      },
    }
  },
}
