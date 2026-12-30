import { describe, expect, it } from 'vitest'
import type { Evento } from '@/types/evento'
import type { CamposEvento } from '@/types/formulario'
import { formatarDataBR } from './formatacao'
import { instante, hojeMaceio } from './datas'
import {
  camposDeEvento,
  camposNovoEvento,
  parsePublico,
  validarCampos,
} from './validacao-evento'

function campos(alteracoes: Partial<CamposEvento> = {}): CamposEvento {
  return {
    numeroProcesso: 'SEMSC 123/2026',
    solicitacao: '2026-11-01',
    nomeEvento: 'Festa da Cidade',
    responsavel: 'João da Silva',
    cpfCnpj: '123.456.789-01',
    endereco: 'Rua do Comércio, 100',
    estrutura: 'Palco e tendas',
    bairroTexto: 'Centro',
    datasTexto: '20/11/2026',
    horarioTexto: '18:00 ÀS 22:00',
    montagemTexto: '',
    desmontagemTexto: '',
    naturezaId: '00000000-0000-0000-0000-000000000001',
    publicoEstimado: '1500',
    status: 'PENDENTE',
    observacoes: '',
    interdicaoVia: false,
    ...alteracoes,
  }
}

describe('parsePublico', () => {
  it('trata vazio como não informado', () => {
    expect(parsePublico('')).toEqual({ valor: null, erro: null })
    expect(parsePublico('   ')).toEqual({ valor: null, erro: null })
  })

  it('lê inteiros', () => {
    expect(parsePublico('0')).toEqual({ valor: 0, erro: null })
    expect(parsePublico('1500')).toEqual({ valor: 1500, erro: null })
  })

  it('recusa texto e separadores de milhar', () => {
    expect(parsePublico('abc').erro).not.toBeNull()
    expect(parsePublico('1.500').erro).not.toBeNull()
    expect(parsePublico('-10').erro).not.toBeNull()
  })
})

describe('validarCampos', () => {
  it('aceita um evento completo e sem conflitos internos', () => {
    const resultado = validarCampos(campos())
    expect(resultado.valido).toBe(true)
    expect(resultado.erros).toEqual({})
    expect(resultado.primeiroErro).toBeNull()
    expect(resultado.publico).toBe(1500)
    expect(resultado.ocorrencias).toHaveLength(1)
    expect(resultado.ocorrencias[0]?.data).toBe('2026-11-20')
    expect(resultado.ocorrencias[0]?.horario).toEqual({ inicio: 1080, fim: 1320 })
    expect(resultado.ocupacao).toEqual([
      { inicio: instante('2026-11-20', 1080), fim: instante('2026-11-20', 1320) },
    ])
  })

  it('exige os campos obrigatórios', () => {
    const resultado = validarCampos(
      campos({
        numeroProcesso: '  ',
        nomeEvento: 'ab',
        responsavel: '',
        endereco: ' ',
        bairroTexto: '',
        naturezaId: '',
        datasTexto: '',
        horarioTexto: '',
        solicitacao: '',
      }),
    )
    expect(resultado.valido).toBe(false)
    expect(resultado.erros.numeroProcesso).toBeDefined()
    expect(resultado.erros.nomeEvento).toBeDefined()
    expect(resultado.erros.responsavel).toBeDefined()
    expect(resultado.erros.endereco).toBeDefined()
    expect(resultado.erros.bairroTexto).toBeDefined()
    expect(resultado.erros.naturezaId).toBeDefined()
    expect(resultado.erros.datasTexto).toBeDefined()
    expect(resultado.erros.horarioTexto).toBeDefined()
    expect(resultado.erros.solicitacao).toBeDefined()
    expect(resultado.primeiroErro).toBe('numeroProcesso')
  })

  it('recusa data de solicitação inexistente', () => {
    const resultado = validarCampos(campos({ solicitacao: '2026-02-30' }))
    expect(resultado.erros.solicitacao).toBeDefined()
  })

  it('aponta datas inválidas no campo Datas', () => {
    const resultado = validarCampos(campos({ datasTexto: '31/02/2026' }))
    expect(resultado.valido).toBe(false)
    expect(resultado.erros.datasTexto).toContain('31/02/2026')
    expect(resultado.ocorrencias).toHaveLength(0)
  })

  it('avisa sobre data repetida e mantém uma só ocorrência', () => {
    const resultado = validarCampos(campos({ datasTexto: '20/11/2026, 20/11/2026' }))
    expect(resultado.valido).toBe(true)
    expect(resultado.avisos).toHaveLength(1)
    expect(resultado.ocorrencias).toHaveLength(1)
  })

  it('exige horário para toda data sem horário padrão', () => {
    const resultado = validarCampos(
      campos({
        datasTexto: '20/11/2026, 21/11/2026',
        horarioTexto: '20/11/2026: 10:00 ÀS 12:00',
      }),
    )
    expect(resultado.valido).toBe(false)
    expect(resultado.erros.horarioTexto).toContain('21/11/2026')
  })

  it('recusa exceção de horário para data fora das Datas', () => {
    const resultado = validarCampos(
      campos({ horarioTexto: '18:00 ÀS 22:00; 25/11/2026: 10:00 ÀS 12:00' }),
    )
    expect(resultado.valido).toBe(false)
    expect(resultado.erros.horarioTexto).toContain('25/11/2026')
  })

  it('recusa montagem posterior ao início da primeira ocorrência', () => {
    const resultado = validarCampos(campos({ montagemTexto: '20/11/2026 19:00' }))
    expect(resultado.valido).toBe(false)
    expect(resultado.erros.montagemTexto).toContain('posterior')
  })

  it('aceita montagem no dia anterior informada só com a hora', () => {
    const resultado = validarCampos(campos({ montagemTexto: '20:00' }))
    expect(resultado.valido).toBe(true)
    expect(resultado.montagem.momento?.data).toBe('2026-11-19')
    expect(resultado.ocupacao[0]?.inicio).toBe(instante('2026-11-19', 1200))
  })

  it('recusa desmontagem anterior ao término da última ocorrência', () => {
    const resultado = validarCampos(campos({ desmontagemTexto: '20/11/2026 21:00' }))
    expect(resultado.valido).toBe(false)
    expect(resultado.erros.desmontagemTexto).toContain('anterior')
  })

  it('expande os intervalos com montagem e desmontagem', () => {
    const resultado = validarCampos(
      campos({ montagemTexto: '16:00', desmontagemTexto: '23:30' }),
    )
    expect(resultado.valido).toBe(true)
    expect(resultado.ocupacao).toEqual([
      { inicio: instante('2026-11-20', 960), fim: instante('2026-11-20', 1410) },
    ])
  })

  it('estende o término quando o horário cruza a meia-noite', () => {
    const resultado = validarCampos(campos({ horarioTexto: '22:00 ÀS 02:00' }))
    expect(resultado.valido).toBe(true)
    expect(resultado.ocupacao[0]?.fim).toBe(instante('2026-11-21', 120))
  })

  it('cria um intervalo por bloco de datas', () => {
    const resultado = validarCampos(
      campos({ datasTexto: '20/11/2026, 25/11/2026 A 27/11/2026' }),
    )
    expect(resultado.valido).toBe(true)
    expect(resultado.ocorrencias).toHaveLength(4)
    expect(resultado.ocupacao).toHaveLength(2)
    expect(resultado.ocupacao[1]).toEqual({
      inicio: instante('2026-11-25', 1080),
      fim: instante('2026-11-27', 1320),
    })
  })

  it('exige CPF/CNPJ e estrutura em novos eventos', () => {
    const resultado = validarCampos(campos({ cpfCnpj: ' ', estrutura: '' }))
    expect(resultado.valido).toBe(false)
    expect(resultado.erros.cpfCnpj).toBeDefined()
    expect(resultado.erros.estrutura).toBeDefined()
  })

  it('permite manter vazios CPF/CNPJ e estrutura ao editar processo antigo', () => {
    const resultado = validarCampos(
      campos({ cpfCnpj: '', estrutura: '' }),
      { exigirDocumentos: false },
    )
    expect(resultado.valido).toBe(true)
    expect(resultado.erros.cpfCnpj).toBeUndefined()
    expect(resultado.erros.estrutura).toBeUndefined()
  })

  it('recusa observações acima de 2000 caracteres', () => {
    const resultado = validarCampos(campos({ observacoes: 'x'.repeat(2001) }))
    expect(resultado.erros.observacoes).toBeDefined()
  })
})

describe('camposDeEvento e camposNovoEvento', () => {
  it('começa em branco com a data de hoje e status Pendente', () => {
    const novo = camposNovoEvento()
    expect(novo.solicitacao).toBe(hojeMaceio())
    expect(novo.status).toBe('PENDENTE')
    expect(novo.numeroProcesso).toBe('')
    expect(novo.datasTexto).toBe('')
  })

  it('pré-preenche as datas com a data inicial do calendário', () => {
    const novo = camposNovoEvento('2026-11-16')
    expect(novo.datasTexto).toBe('16/11/2026')
  })

  it('converte um evento existente de volta ao formulário', () => {
    const evento = {
      numeroProcesso: 'SEMSC 9/2026',
      solicitacao: '2026-10-02',
      nomeEvento: 'Feira',
      responsavel: 'Maria',
      cpfCnpj: '123.456.789-01',
      endereco: 'Praça Central',
      estrutura: 'Tenda',
      bairroTexto: 'Pajuçara',
      datasTexto: '05/10/2026',
      horarioTexto: '08:00 ÀS 12:00',
      montagemTexto: '07:00',
      desmontagemTexto: '',
      naturezaId: 'n1',
      publicoEstimado: 800,
      status: 'AUTORIZADO',
      observacoes: 'Levar grades',
    } as unknown as Evento
    const camposEvento = camposDeEvento(evento)
    expect(camposEvento.publicoEstimado).toBe('800')
    expect(camposEvento.status).toBe('AUTORIZADO')
    expect(formatarDataBR(camposEvento.solicitacao)).toBe('02/10/2026')
    expect(validarCampos(camposEvento).valido).toBe(true)
    expect(camposEvento.cpfCnpj).toBe('123.456.789-01')
    expect(camposEvento.estrutura).toBe('Tenda')
  })

  it('preserva campos documentais vazios de processos antigos', () => {
    const evento = {
      numeroProcesso: 'SEMSC 9/2026',
      solicitacao: '2026-10-02',
      nomeEvento: 'Feira',
      responsavel: 'Maria',
      endereco: 'Praça Central',
      bairroTexto: 'Pajuçara',
      datasTexto: '05/10/2026',
      horarioTexto: '08:00 ÀS 12:00',
      montagemTexto: '07:00',
      desmontagemTexto: '',
      naturezaId: 'n1',
      publicoEstimado: 800,
      status: 'AUTORIZADO',
      observacoes: '',
    } as unknown as Evento
    const camposEvento = camposDeEvento(evento)
    expect(camposEvento.cpfCnpj).toBe('')
    expect(camposEvento.estrutura).toBe('')
    expect(validarCampos(camposEvento, { exigirDocumentos: false }).valido).toBe(true)
  })
})
