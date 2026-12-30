import JSZip from 'jszip'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DiretorAlvara } from '@/types/admin'
import type { Evento } from '@/types/evento'
import type { TipoDocumento } from '@/utils/documentos'
import { criarModeloDocumento } from '@/test/fixtures/documentos'
import { gerarAlvara, gerarDeclaracao } from './documentos'

const storageMock = vi.hoisted(() => ({
  from: vi.fn(),
  download: vi.fn(),
}))

vi.mock('./supabase', () => ({
  supabase: {
    storage: {
      from: storageMock.from,
    },
  },
}))

function eventoTeste(): Evento {
  return {
    id: 'e1',
    numeroProcesso: '13000/124543/2026',
    solicitacao: '2026-12-01',
    nomeEvento: 'FESTA & CULTURA',
    responsavel: 'JOÃO DA SILVA',
    cpfCnpj: '123.456.789-01',
    endereco: 'AVENIDA DUQUE DE CAXIAS, 100',
    estrutura: 'PALCO E TENDAS',
    bairroTexto: 'CENTRO',
    bairroNome: 'CENTRO',
    bairroId: null,
    montagemTexto: '',
    montagem: { texto: '', informado: false, data: '2026-12-29', minutos: 480 },
    datasTexto: '29/12/2026',
    blocosDatas: [{ tipo: 'UNICA', inicio: '2026-12-29', fim: '2026-12-29' }],
    horarioTexto: '16:00 ÀS 22:00',
    horarioPadrao: null,
    excecoesHorario: [],
    desmontagemTexto: '',
    desmontagem: { texto: '', informado: false, data: '2026-12-29', minutos: 1320 },
    naturezaId: 'n1',
    naturezaNome: 'SHOW',
    tipoEspacoNome: 'PRAÇA PÚBLICA',
    publicoEstimado: 1500,
    status: 'AUTORIZADO',
    observacoes: '',
    tipoEspacoId: null,
    localChave: '',
    grandePorte: true,
    buscaTexto: '',
    primeiraData: '2026-12-29',
    auditoria: {
      criadoPor: '',
      criadoEm: '2026-12-01T10:00:00Z',
      atualizadoPor: '',
      atualizadoEm: '2026-12-01T10:00:00Z',
    },
    interdicaoVia: false,
  }
}

const DIRETORES: readonly DiretorAlvara[] = [
  { ordem: 1, nome: 'MARIANA CALDAS TORRES', cargo: 'Gerente Técnica', matricula: '983004-9' },
  { ordem: 2, nome: 'DAYSE RAYANNE LORENTINO RAMOS', cargo: 'Diretora', matricula: '990159-0' },
  { ordem: 3, nome: 'ANA KARLA FERREIRA SOARES TENÓRIO', cargo: 'Coordenadora', matricula: '982995-4' },
  { ordem: 4, nome: 'MARCOS ANDRÉ DA SILVA', cargo: 'Subsecretário', matricula: '982968-7' },
]

async function simularModelo(tipo: TipoDocumento): Promise<Uint8Array> {
  const bytes = await criarModeloDocumento(tipo)
  storageMock.download.mockResolvedValue({
    data: new Blob([bytes as BlobPart]),
    error: null,
  })
  return bytes
}

async function xmlDoDocx(conteudo: Uint8Array): Promise<string> {
  const zip = await JSZip.loadAsync(conteudo)
  const arquivo = zip.file('word/document.xml')
  expect(arquivo).not.toBeNull()
  return (await arquivo?.async('string')) ?? ''
}

describe('geração dos documentos .docx', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    storageMock.from.mockReturnValue({ download: storageMock.download })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('gera o alvará preenchido preservando o pacote do modelo', async () => {
    const modelo = await simularModelo('ALVARA')
    const documento = await gerarAlvara(
      eventoTeste(),
      DIRETORES,
      '1520',
      'JH',
      '2026-12-29',
    )
    expect(documento.nomeArquivo).toBe('ALVARÁ JH N°1520 - 124543/2026.docx')
    expect(storageMock.from).toHaveBeenCalledWith('confeccao_docs')

    const origem = await JSZip.loadAsync(modelo)
    const gerado = await JSZip.loadAsync(documento.conteudo)
    const arquivos = (zip: JSZip): string[] =>
      Object.keys(zip.files)
        .filter((nome) => !nome.endsWith('/'))
        .sort()
    expect(arquivos(gerado)).toEqual(arquivos(origem))

    const xml = await xmlDoDocx(documento.conteudo)
    expect(xml).not.toMatch(/\{\{[A-Z0-9_]+\}\}/u)
    expect(xml).toContain('FESTA &amp; CULTURA')
    expect(xml).toContain('123.456.789-01')
    expect(xml).toContain('PALCO E TENDAS')
    expect(xml).toContain('1520/2026')
    expect(xml).toContain('ALVARÁ DE AUTORIZAÇÃO Nº1520/2026')
    expect(xml).toContain('13000.124543.2026')
    expect(xml).not.toContain('13000/124543/2026')
    expect(xml).not.toContain('ALVARÁ JH')
    expect(xml).toContain('MARCOS ANDRÉ DA SILVA')
    expect(xml).toContain('982968-7')
    expect(xml).toContain('Maceió, 29/12/2026')
    expect(xml).toContain('____/____/2026')
    expect(xml).toContain('Válido até 29/12/2026')
    expect(xml).toMatch(/<w:tab\b[^>]*w:val="right"[^>]*w:pos="9636"/u)
    expect(xml.match(/<w:pageBreakBefore\b/g) ?? []).toHaveLength(1)
  })

  it('gera a declaração com o assinante logado e recusa dados incompletos', async () => {
    await simularModelo('DECLARACAO')
    const documento = await gerarDeclaracao(
      eventoTeste(),
      { nomeCompleto: 'JOANA MARIA DE SOUZA', cpf: '12345678901', identificadorDoc: 'JH' },
      '2026-12-29',
    )
    expect(documento.nomeArquivo).toBe('DECLARAÇÃO JH - 124543.docx')

    const xml = await xmlDoDocx(documento.conteudo)
    expect(xml).not.toMatch(/\{\{[A-Z0-9_]+\}\}/u)
    expect(xml).toMatch(/>DECLARAÇÃO<\/w:t>/u)
    expect(xml).not.toContain('DECLARAÇÃO JH')
    expect(xml).toContain('13000.124543.2026')
    expect(xml).not.toContain('13000/124543/2026')
    expect(xml).toContain('JOANA MARIA DE SOUZA')
    expect(xml).toContain('123.456.789-01')
    expect(xml).toContain('PALCO E TENDAS')
    expect(xml).toContain('CPF: 123.456.789-01')
    expect(xml).toContain('Maceió/AL, ____/____/2026.')
    expect(xml).not.toContain('Maceió/AL, 29 de Dezembro de 2026')
    expect(xml).toContain('Recebido em: 29/12/2026')
    expect(xml.match(/<w:pageBreakBefore\b/g) ?? []).toHaveLength(1)
    const indiceDesde = xml.indexOf('Desde já, fica o requerente')
    const inicioParagrafo = xml.lastIndexOf('<w:p ', indiceDesde)
    expect(xml.slice(inicioParagrafo, indiceDesde)).toContain('<w:pageBreakBefore')

    await expect(
      gerarDeclaracao(
        eventoTeste(),
        { nomeCompleto: '', cpf: '12345678901', identificadorDoc: 'JH' },
        '2026-12-29',
      ),
    ).rejects.toThrow('nome completo')
  })

  it('recusa gerar o alvará sem os quatro diretores configurados', async () => {
    await expect(
      gerarAlvara(eventoTeste(), DIRETORES.slice(0, 2), '13000/125494/2026', 'JH', '2026-12-29'),
    ).rejects.toThrow('quatro diretores')
    expect(storageMock.download).not.toHaveBeenCalled()
  })

  it('recusa gerar o alvará sem o número informado', async () => {
    await expect(
      gerarAlvara(eventoTeste(), DIRETORES, '   ', 'JH', '2026-12-29'),
    ).rejects.toThrow('Informe o número do alvará')
    expect(storageMock.download).not.toHaveBeenCalled()
  })

  it('exige o identificador do administrador nos dois documentos', async () => {
    await expect(
      gerarAlvara(eventoTeste(), DIRETORES, '1419', '', '2026-12-29'),
    ).rejects.toThrow('identificador de documentos')
    await expect(
      gerarDeclaracao(
        eventoTeste(),
        { nomeCompleto: 'JOANA MARIA DE SOUZA', cpf: '12345678901', identificadorDoc: '' },
        '2026-12-29',
      ),
    ).rejects.toThrow('identificador de documentos')
    expect(storageMock.download).not.toHaveBeenCalled()
  })

  it('mostra erro específico quando o bucket não entrega o modelo', async () => {
    storageMock.download.mockResolvedValue({
      data: null,
      error: { message: 'Object not found' },
    })
    await expect(
      gerarDeclaracao(
        eventoTeste(),
        { nomeCompleto: 'JOANA MARIA DE SOUZA', cpf: '12345678901', identificadorDoc: 'JH' },
        '2026-12-29',
      ),
    ).rejects.toThrow('Modelo do documento não encontrado')
  })
})
