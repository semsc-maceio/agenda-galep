import type { DadosPessoais, DiretorAlvara } from '@/types/admin'
import type { Evento } from '@/types/evento'
import type { DataISO } from '@/types/tempo'
import { supabase } from './supabase'
import {
  MIME_DOCX,
  montarDadosAlvara,
  montarDadosDeclaracao,
  nomeArquivoDocumento,
  prepararXmlAlvara,
  prepararXmlDeclaracao,
  substituirPlaceholders,
  validarAssinante,
  validarDiretoresAlvara,
  validarIdentificadorDoc,
  validarNumeroAlvara,
  type TipoDocumento,
} from '@/utils/documentos'

/**
 * Geração dos documentos `.docx` a partir dos modelos originais no bucket
 * privado `confeccao_docs` do Supabase Storage (RLS restringe a leitura a
 * ADMIN/SUDO via `pode_escrever()`). O JSZip é importado dinamicamente para só
 * descer no clique de exportação; apenas `word/document.xml` é alterado,
 * preservando estilos, cabeçalhos, imagens e configurações de página.
 */

export interface DocumentoGerado {
  readonly nomeArquivo: string
  readonly conteudo: Uint8Array
}

const BUCKET_MODELOS = 'confeccao_docs'

const MODELOS: Readonly<Record<TipoDocumento, string>> = {
  ALVARA: 'alvara.docx',
  DECLARACAO: 'declaracao.docx',
}

async function baixarModelo(tipo: TipoDocumento): Promise<ArrayBuffer> {
  let resultado: Awaited<ReturnType<ReturnType<typeof supabase.storage.from>['download']>>
  try {
    resultado = await supabase.storage.from(BUCKET_MODELOS).download(MODELOS[tipo])
  } catch {
    throw new Error('Não foi possível carregar o modelo do documento. Tente novamente.')
  }
  if (resultado.error !== null || resultado.data === null) {
    throw new Error('Modelo do documento não encontrado. Verifique a publicação dos arquivos.')
  }
  return resultado.data.arrayBuffer()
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
  const xmlPreparado =
    tipo === 'ALVARA'
      ? prepararXmlAlvara(xml, valores.DATA_EMISSAO ?? '')
      : prepararXmlDeclaracao(xml, valores.DATA_EMISSAO ?? '')
  zip.file('word/document.xml', substituirPlaceholders(xmlPreparado, valores))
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
