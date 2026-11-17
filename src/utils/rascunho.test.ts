import { describe, expect, it } from 'vitest'
import type { TipoEspaco } from '@/types/catalogo'
import {
  celulaRascunho,
  emCaixaAlta,
  idDoCampo,
  mascararDataDigitada,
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
  })

  it('termina na última célula', () => {
    expect(proximoCampo('observacoes')).toBeNull()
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

  it('formata só a última data digitada sem separadores', () => {
    expect(mascararDataDigitada('20/11/2026,30112027')).toBe('20/11/2026,30/11/2027')
    expect(mascararDataDigitada('20/11/2026 E 30112027')).toBe('20/11/2026 E 30/11/2027')
    expect(mascararDataDigitada('20/11/2026 A 27')).toBe('20/11/2026 A 27')
  })

  it('preserva o texto quando a cauda tem outro conteúdo', () => {
    expect(mascararDataDigitada('30/11/2026 X')).toBe('30/11/2026 X')
    expect(mascararDataDigitada('30112026X')).toBe('30112026X')
    expect(mascararDataDigitada('')).toBe('')
  })
})
