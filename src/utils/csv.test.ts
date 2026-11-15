import { describe, expect, it } from 'vitest'
import { decodificarCsv, detectarSeparador, parseCsv } from './csv'

function buffer(texto: string): ArrayBuffer {
  return new TextEncoder().encode(texto).buffer as ArrayBuffer
}

describe('decodificarCsv', () => {
  it('detecta UTF-8 com BOM', () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('A;B\n1;2')])
    const r = decodificarCsv(bytes.buffer as ArrayBuffer)
    expect(r.codificacao).toBe('UTF-8-BOM')
    expect(r.texto.startsWith('A;B')).toBe(true)
  })

  it('detecta UTF-8 sem BOM', () => {
    expect(decodificarCsv(buffer('A;B')).codificacao).toBe('UTF-8')
  })

  it('recai em Windows-1252 quando o UTF-8 é inválido', () => {
    // "ç" em cp1252 = 0xE7, que é inválido como UTF-8 isolado.
    const bytes = new Uint8Array([0x41, 0xe7, 0x41]) // "AçA"
    const r = decodificarCsv(bytes.buffer as ArrayBuffer)
    expect(r.codificacao).toBe('WINDOWS-1252')
    expect(r.texto).toBe('AçA')
  })
})

describe('detectarSeparador', () => {
  it('prefere ponto e vírgula quando há mais campos com ele', () => {
    expect(detectarSeparador('A;B;C\n1;2;3')).toBe(';')
  })

  it('detecta vírgula', () => {
    expect(detectarSeparador('A,B,C\n1,2,3')).toBe(',')
  })

  it('detecta tabulação', () => {
    expect(detectarSeparador('A\tB\tC\n1\t2\t3')).toBe('\t')
  })
})

describe('parseCsv', () => {
  it('lê campos simples e descarta linhas vazias', () => {
    const r = parseCsv('A;B;C\n1;2;3\n\n4;5;6', ';')
    expect(r.cabecalho).toEqual(['A', 'B', 'C'])
    expect(r.linhas).toEqual([['1', '2', '3'], ['4', '5', '6']])
  })

  it('lê campo com vírgula dentro de aspas', () => {
    const r = parseCsv('A;B\n"1.500";"CASA 10, FUNDOS"', ';')
    expect(r.linhas[0]).toEqual(['1.500', 'CASA 10, FUNDOS'])
  })

  it('lê aspas escapadas e quebra de linha dentro de aspas', () => {
    const r = parseCsv('A;B\n"ele disse ""oi""";"linha1\nlinha2"', ';')
    expect(r.linhas[0]).toEqual(['ele disse "oi"', 'linha1\nlinha2'])
  })
})
