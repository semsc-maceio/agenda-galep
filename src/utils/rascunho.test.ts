import { describe, expect, it } from 'vitest'
import type { TipoEspaco } from '@/types/catalogo'
import {
  celulaRascunho,
  eRemocao,
  emCaixaAlta,
  idDoCampo,
  mascararDataDigitada,
  mascararHorarioColunaDigitado,
  mascararHorarioDigitado,
  mascararMomentoDigitado,
  proximoCampo,
  tipoEspacoPrevisto,
} from './rascunho'

const CATALOGO: readonly TipoEspaco[] = [
  { id: '1', nome: 'RUA', palavrasChave: ['RUA', 'R.'] },
  { id: '2', nome: 'AVENIDA', palavrasChave: ['AVENIDA', 'AV.'] },
  { id: '3', nome: 'PRAÇA', palavrasChave: ['PRAÇA', 'PÇA'] },
  { id: '4', nome: 'ESCOLA', palavrasChave: ['ESCOLA'] },
  { id: '5', nome: 'ORLA', palavrasChave: ['ORLA'] },
]

describe('celulaRascunho', () => {
  it('mapeia a coluna Data para o texto de datas', () => {
    expect(celulaRascunho('data')).toEqual({
      campo: 'datasTexto',
      editor: 'TEXTO',
      caixaAlta: true,
      placeholder: 'DD/MM/AAAA',
    })
  })

  it('usa select para Natureza e data ISO para Solicitação', () => {
    expect(celulaRascunho('natureza')?.editor).toBe('NATUREZA')
    expect(celulaRascunho('solicitacao')?.editor).toBe('DATA')
  })

  it('não cria editor para coluna inexistente', () => {
    expect(celulaRascunho('status')).toBeNull()
  })
})

describe('emCaixaAlta', () => {
  it('converte texto livre durante a digitação', () => {
    expect(emCaixaAlta('nomeEvento', 'festa da cidade')).toBe('FESTA DA CIDADE')
    expect(emCaixaAlta('horarioTexto', '18:00 às 22:00')).toBe('18:00 ÀS 22:00')
  })

  it('preserva data, número e seleção', () => {
    expect(emCaixaAlta('solicitacao', '2026-11-01')).toBe('2026-11-01')
    expect(emCaixaAlta('publicoEstimado', '1a2')).toBe('1a2')
    expect(emCaixaAlta('naturezaId', 'abc')).toBe('abc')
  })
})

describe('proximoCampo', () => {
  it('segue a ordem visual, incluindo o status sob o nome', () => {
    expect(proximoCampo('nomeEvento')).toBe('status')
    expect(proximoCampo('status')).toBe('datasTexto')
    expect(proximoCampo('responsavel')).toBe('cpfCnpj')
    expect(proximoCampo('cpfCnpj')).toBe('endereco')
    expect(proximoCampo('endereco')).toBe('estrutura')
  })

  it('termina na última célula (interdicaoVia)', () => {
    expect(proximoCampo('observacoes')).toBe('interdicaoVia')
    expect(proximoCampo('interdicaoVia')).toBeNull()
  })
})

describe('tipoEspacoPrevisto', () => {
  it('mostra travessão enquanto o endereço está vazio', () => {
    expect(tipoEspacoPrevisto('   ', CATALOGO)).toBe('—')
  })

  it('reconhece o início do endereço como no banco', () => {
    expect(tipoEspacoPrevisto('Rua do Comércio, 100', CATALOGO)).toBe('RUA')
    expect(tipoEspacoPrevisto('AV. DA PAZ', CATALOGO)).toBe('AVENIDA')
    expect(tipoEspacoPrevisto('Praça dos Martírios', CATALOGO)).toBe('PRAÇA')
    expect(tipoEspacoPrevisto('Escola Municipal São José', CATALOGO)).toBe('ESCOLA')
  })

  it('sinaliza endereço sem tipo reconhecido', () => {
    expect(tipoEspacoPrevisto('Teatro Municipal', CATALOGO)).toBe('não identificado')
  })
})

describe('idDoCampo', () => {
  it('gera um id estável para foco e erros', () => {
    expect(idDoCampo('numeroProcesso')).toBe('rascunho-numeroProcesso')
    expect(idDoCampo('status')).toBe('rascunho-status')
  })
})

describe('mascararDataDigitada', () => {
  it('formata os dígitos digitados progressivamente', () => {
    expect(mascararDataDigitada('3')).toBe('3')
    expect(mascararDataDigitada('30')).toBe('30')
    expect(mascararDataDigitada('301')).toBe('30/1')
    expect(mascararDataDigitada('3011')).toBe('30/11')
    expect(mascararDataDigitada('30112')).toBe('30/11/2')
    expect(mascararDataDigitada('30112026')).toBe('30/11/2026')
  })

  it('não mexe em datas já com barras', () => {
    expect(mascararDataDigitada('20/11/2026')).toBe('20/11/2026')
    expect(mascararDataDigitada('20/11/2026, 25/11/2026 A 27/11/2026')).toBe(
      '20/11/2026, 25/11/2026 A 27/11/2026',
    )
  })

  it('se autocorrige quando as barras saem no meio da digitação', () => {
    // Sequência com a primeira barra já inserida e dígitos soltos depois.
    expect(mascararDataDigitada('30/112026')).toBe('30/11/2026')
    expect(mascararDataDigitada('30/112')).toBe('30/11/2')
  })

  it('transforma sequências longas em listas de datas', () => {
    expect(mascararDataDigitada('3011202630112027')).toBe('30/11/2026, 30/11/2027')
    expect(mascararDataDigitada('3011202630112')).toBe('30/11/2026, 30/11/2')
    expect(mascararDataDigitada('20/11/2026,30112027')).toBe('20/11/2026,30/11/2027')
    expect(mascararDataDigitada('20/11/2026 E 30112027')).toBe('20/11/2026 E 30/11/2027')
  })

  it('preserva o texto quando não é data', () => {
    expect(mascararDataDigitada('30/11/2026 A 27')).toBe('30/11/2026 A 27')
    expect(mascararDataDigitada('30/11/2026 X')).toBe('30/11/2026 X')
    expect(mascararDataDigitada('')).toBe('')
  })
})

describe('mascararMomentoDigitado', () => {
  it('formata a hora progressivamente (3–4 dígitos)', () => {
    expect(mascararMomentoDigitado('1')).toBe('1')
    expect(mascararMomentoDigitado('18')).toBe('18')
    expect(mascararMomentoDigitado('915')).toBe('9:15')
    expect(mascararMomentoDigitado('121')).toBe('12:1')
    expect(mascararMomentoDigitado('1215')).toBe('12:15')
  })

  it('formata a data progressivamente (5–8 dígitos)', () => {
    expect(mascararMomentoDigitado('12122')).toBe('12/12/2')
    expect(mascararMomentoDigitado('12122026')).toBe('12/12/2026')
  })

  it('mantém o modo de data quando a pessoa digita as barras', () => {
    expect(mascararMomentoDigitado('31/')).toBe('31/')
    expect(mascararMomentoDigitado('31/1')).toBe('31/1')
    expect(mascararMomentoDigitado('31/12/2026')).toBe('31/12/2026')

    let valor = ''
    for (const caractere of '31/12/2026') {
      valor = mascararMomentoDigitado(valor + caractere)
    }
    expect(valor).toBe('31/12/2026')
  })

  it('formata data e hora (9–12 dígitos)', () => {
    expect(mascararMomentoDigitado('121220261')).toBe('12/12/2026 1')
    expect(mascararMomentoDigitado('1212202618')).toBe('12/12/2026 18')
    expect(mascararMomentoDigitado('12122026180')).toBe('12/12/2026 18:0')
    expect(mascararMomentoDigitado('121220261800')).toBe('12/12/2026 18:00')
  })

  it('é idempotente para valores já formatados', () => {
    expect(mascararMomentoDigitado('18:00')).toBe('18:00')
    expect(mascararMomentoDigitado('30/11/2026')).toBe('30/11/2026')
    expect(mascararMomentoDigitado('30/11/2026 18:00')).toBe('30/11/2026 18:00')
  })

  it('corta em 12 dígitos e limpa texto sem dígitos', () => {
    expect(mascararMomentoDigitado('12122026180099')).toBe('12/12/2026 18:00')
    expect(mascararMomentoDigitado('abc')).toBe('')
    expect(mascararMomentoDigitado('')).toBe('')
  })
})

describe('mascararHorarioDigitado', () => {
  it('formata a hora progressivamente (3–4 dígitos)', () => {
    expect(mascararHorarioDigitado('1')).toBe('1')
    expect(mascararHorarioDigitado('18')).toBe('18')
    expect(mascararHorarioDigitado('183')).toBe('18:3')
    expect(mascararHorarioDigitado('1830')).toBe('18:30')
    expect(mascararHorarioDigitado('930')).toBe('9:30')
    expect(mascararHorarioDigitado('0000')).toBe('00:00')
  })

  it('corrige o caso do print e mantém o ÀS como foi digitado', () => {
    expect(mascararHorarioDigitado('1830 ÀS 0000')).toBe('18:30 ÀS 00:00')
    expect(mascararHorarioDigitado('18:00 ÀS 22:00')).toBe('18:00 ÀS 22:00')
  })

  it('formata a data de exceção (5–8 dígitos) e preserva os dois-pontos', () => {
    expect(mascararHorarioDigitado('21112026: 1400 ÀS 2000')).toBe(
      '21/11/2026: 14:00 ÀS 20:00',
    )
    expect(mascararHorarioDigitado('21:00 ÀS 22:00; 21112026: 1400')).toBe(
      '21:00 ÀS 22:00; 21/11/2026: 14:00',
    )
    expect(mascararHorarioDigitado('; 21112')).toBe('; 21/11/2')
  })

  it('não mexe em datas já com barras', () => {
    expect(mascararHorarioDigitado('21/11/2026: 14:00 ÀS 20:00')).toBe(
      '21/11/2026: 14:00 ÀS 20:00',
    )
    expect(mascararHorarioDigitado('21/11/202')).toBe('21/11/202')
  })

  it('é idempotente para o horário completo da especificação', () => {
    expect(mascararHorarioDigitado('18:00 ÀS 22:00; 21/11/2026: 14:00 ÀS 20:00')).toBe(
      '18:00 ÀS 22:00; 21/11/2026: 14:00 ÀS 20:00',
    )
    expect(mascararHorarioDigitado('')).toBe('')
  })
})

describe('mascararHorarioColunaDigitado', () => {
  it('insere os dois-pontos e completa ÀS ao terminar a primeira hora', () => {
    expect(mascararHorarioColunaDigitado('183')).toBe('18:3')
    expect(mascararHorarioColunaDigitado('1830')).toBe('18:30 ÀS ')
    expect(mascararHorarioColunaDigitado('18:30 ÀS 2200')).toBe('18:30 ÀS 22:00')
  })

  it('não aceita datas nem exceções na célula de horário', () => {
    expect(mascararHorarioColunaDigitado('11/11/2026')).toBeNull()
    expect(mascararHorarioColunaDigitado('18:00 ÀS 22:00; 21/11/2026')).toBeNull()
  })
})

describe('eRemocao', () => {
  it('reconhece remoção pelo inputType e ignora outros eventos', () => {
    const remocao = { inputType: 'deleteContentBackward' } as unknown as Event
    const insercao = { inputType: 'insertText' } as unknown as Event
    expect(eRemocao(remocao)).toBe(true)
    expect(eRemocao(insercao)).toBe(false)
    expect(eRemocao(new Event('input'))).toBe(false)
  })
})
