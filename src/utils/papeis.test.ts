import { describe, expect, it } from 'vitest'
import {
  ehPapelAdministrador,
  ehPapelLeitura,
  ehPapelSudo,
  normalizarPapel,
  papelExibicao,
  podeAlterarPapel,
  podeEscrever,
  rotuloPapel,
} from './papeis'

describe('papéis de usuário', () => {
  it('trata ADMIN e SUDO como administradores', () => {
    expect(ehPapelAdministrador('ADMIN')).toBe(true)
    expect(ehPapelAdministrador('SUDO')).toBe(true)
    expect(ehPapelAdministrador('EQUIPE')).toBe(false)
    expect(ehPapelAdministrador('LEITURA')).toBe(false)
    expect(ehPapelAdministrador('')).toBe(false)
  })

  it('identifica SUDO e LEITURA isoladamente', () => {
    expect(ehPapelSudo('SUDO')).toBe(true)
    expect(ehPapelSudo('ADMIN')).toBe(false)
    expect(ehPapelSudo('EQUIPE')).toBe(false)
    expect(ehPapelLeitura('LEITURA')).toBe(true)
    expect(ehPapelLeitura('EQUIPE')).toBe(false)
  })

  it('bloqueia escrita apenas para LEITURA', () => {
    expect(podeEscrever('EQUIPE')).toBe(true)
    expect(podeEscrever('ADMIN')).toBe(true)
    expect(podeEscrever('SUDO')).toBe(true)
    expect(podeEscrever('LEITURA')).toBe(false)
    expect(podeEscrever('')).toBe(false)
  })

  it('normaliza valores desconhecidos para EQUIPE', () => {
    expect(normalizarPapel('SUDO')).toBe('SUDO')
    expect(normalizarPapel('ADMIN')).toBe('ADMIN')
    expect(normalizarPapel('EQUIPE')).toBe('EQUIPE')
    expect(normalizarPapel('LEITURA')).toBe('LEITURA')
    expect(normalizarPapel('qualquer')).toBe('EQUIPE')
  })

  it('mascara SUDO como ADMIN para atores que não são SUDO', () => {
    expect(papelExibicao('SUDO', false)).toBe('ADMIN')
    expect(papelExibicao('SUDO', true)).toBe('SUDO')
    expect(papelExibicao('LEITURA', false)).toBe('LEITURA')
    expect(papelExibicao('ADMIN', true)).toBe('ADMIN')
  })

  it('aplica os rótulos de exibição', () => {
    expect(rotuloPapel('SUDO')).toBe('Superusuário')
    expect(rotuloPapel('ADMIN')).toBe('Administrador')
    expect(rotuloPapel('EQUIPE')).toBe('Equipe')
    expect(rotuloPapel('LEITURA')).toBe('Leitura')
  })

  it('permite alterar EQUIPE/ADMIN/LEITURA somente para SUDO e nunca o próprio SUDO', () => {
    expect(podeAlterarPapel('SUDO', 'EQUIPE')).toBe(true)
    expect(podeAlterarPapel('SUDO', 'ADMIN')).toBe(true)
    expect(podeAlterarPapel('SUDO', 'LEITURA')).toBe(true)
    expect(podeAlterarPapel('SUDO', 'SUDO')).toBe(false)
    expect(podeAlterarPapel('ADMIN', 'EQUIPE')).toBe(false)
    expect(podeAlterarPapel('ADMIN', 'ADMIN')).toBe(false)
    expect(podeAlterarPapel('ADMIN', 'LEITURA')).toBe(false)
    expect(podeAlterarPapel('EQUIPE', 'ADMIN')).toBe(false)
  })
})
