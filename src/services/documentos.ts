import type { DadosPessoais, DiretorAlvara } from '@/types/admin'
import type { Evento } from '@/types/evento'
import type { DataISO } from '@/types/tempo'
import {
  MIME_DOCX,
  montarDadosAlvara,
  montarDadosDeclaracao,
  nomeArquivoDocumento,
  substituirPlaceholders,
  validarAssinante,
  validarDiretoresAlvara,
  validarIdentificadorDoc,
  validarNumeroAlvara,
  type TipoDocumento,
} from '@/utils/documentos'

/**
 * Geração dos documentos `.docx` a partir dos modelos originais em
 * `public/documentos/`. O JSZip é importado dinamicamente para só descer no
 * clique de exportação; apenas `word/document.xml` é alterado, preservando
 * estilos, cabeçalhos, imagens e configurações de página.
 */

export interface DocumentoGerado {
  readonly nomeArquivo: string
  readonly conteudo: Uint8Array
}

const MODELOS: Readonly<Record<TipoDocumento, string>> = {
  ALVARA: 'documentos/alvara.docx',
  DECLARACAO: 'documentos/declaracao.docx',
}

function urlModelo(caminho: string): string {
  const base = import.meta.env.BASE_URL.length > 0 ? import.meta.env.BASE_URL : '/'
  const prefixo = base.endsWith('/') ? base : `${base}/`
  return `${prefixo}${caminho}`
}

async function baixarModelo(tipo: TipoDocumento): Promise<ArrayBuffer> {
  let resposta: Response
  try {
    resposta = await fetch(urlModelo(MODELOS[tipo]))
  } catch {
    throw new Error('Não foi possível carregar o modelo do documento. Tente novamente.')
  }
  if (!resposta.ok) {
    throw new Error('Modelo do documento não encontrado. Verifique a publicação dos arquivos.')
  }
  return resposta.arrayBuffer()
}

async function gerarDocx(
  tipo: TipoDocumento,
  valores: Readonly<Record<string, string>>,
  nomeArquivo: string,
): Promise<DocumentoGerado> {
  const [modelo, { default: JSZip }] = await Promise.all([
    baixarModelo(tipo),
    import('jszip'),
  ])
  let zip: InstanceType<typeof JSZip>
  try {
    zip = await JSZip.loadAsync(modelo)
  } catch {
    throw new Error('Modelo do documento inválido. Tente novamente.')
  }
  const documento = zip.file('word/document.xml')
  if (documento === null) {
    throw new Error('Modelo do documento sem conteúdo principal. Tente novamente.')
  }
  const xml = await documento.async('string')
  zip.file('word/document.xml', substituirPlaceholders(xml, valores))
  const conteudo = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  })
  return { nomeArquivo, conteudo }
}

export async function gerarAlvara(
  evento: Evento,
  diretores: readonly DiretorAlvara[],
  numeroAlvara: string,
  identificadorDoc: string,
  hoje?: DataISO,
): Promise<DocumentoGerado> {
  const erro = validarDiretoresAlvara(diretores)
  if (erro !== null) throw new Error(erro)
  const erroNumero = validarNumeroAlvara(numeroAlvara)
  if (erroNumero !== null) throw new Error(erroNumero)
  const erroIdentificador = validarIdentificadorDoc(identificadorDoc, true)
  if (erroIdentificador !== null) throw new Error(erroIdentificador)
  const valores = montarDadosAlvara(evento, diretores, numeroAlvara, identificadorDoc, hoje)
  return gerarDocx(
    'ALVARA',
    valores,
    nomeArquivoDocumento('ALVARA', evento, identificadorDoc, valores.ALVARA_NUMERO),
  )
}

export async function gerarDeclaracao(
  evento: Evento,
  assinante: DadosPessoais,
  hoje?: DataISO,
): Promise<DocumentoGerado> {
  const erro = validarAssinante(assinante)
  if (erro !== null) throw new Error(erro)
  return gerarDocx(
    'DECLARACAO',
    montarDadosDeclaracao(evento, assinante, hoje),
    nomeArquivoDocumento('DECLARACAO', evento, assinante.identificadorDoc),
  )
}

/** Dispara o download do `.docx` gerado no navegador. */
export function baixarDocumento(documento: DocumentoGerado): void {
  const blob = new Blob([documento.conteudo as BlobPart], { type: MIME_DOCX })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = documento.nomeArquivo
  document.body.appendChild(link)
  link.click()
  link.remove()
  globalThis.setTimeout(() => URL.revokeObjectURL(url), 0)
}
