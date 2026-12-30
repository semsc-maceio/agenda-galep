import { describe, expect, it } from 'vitest'
import {
  ehPapelAdministrador,
  ehPapelSudo,
  normalizarPapel,
  podeAlterarPapel,
  rotuloPapel,
} from './papeis'

describe('papéis de usuário', () => {
  it('trata ADMIN e SUDO como administradores', () => {
    expect(ehPapelAdministrador('ADMIN')).toBe(true)
    expect(ehPapelAdministrador('SUDO')).toBe(true)
    expect(ehPapelAdministrador('EQUIPE')).toBe(false)
    expect(ehPapelAdministrador('')).toBe(false)
  })

  it('identifica SUDO isoladamente', () => {
    expect(ehPapelSudo('SUDO')).toBe(true)
    expect(ehPapelSudo('ADMIN')).toBe(false)
    expect(ehPapelSudo('EQUIPE')).toBe(false)
  })

  it('normaliza valores desconhecidos para EQUIPE', () => {
    expect(normalizarPapel('SUDO')).toBe('SUDO')
    expect(normalizarPapel('ADMIN')).toBe('ADMIN')
    expect(normalizarPapel('EQUIPE')).toBe('EQUIPE')
    expect(normalizarPapel('qualquer')).toBe('EQUIPE')
  })

  it('aplica os rótulos de exibição', () => {
    expect(rotuloPapel('SUDO')).toBe('Superusuário')
    expect(rotuloPapel('ADMIN')).toBe('Administrador')
    expect(rotuloPapel('EQUIPE')).toBe('Equipe')
  })

  it('permite alterar ADMIN/EQUIPE somente para SUDO e nunca o próprio SUDO', () => {
    expect(podeAlterarPapel('SUDO', 'EQUIPE')).toBe(true)
    expect(podeAlterarPapel('SUDO', 'ADMIN')).toBe(true)
    expect(podeAlterarPapel('SUDO', 'SUDO')).toBe(false)
    expect(podeAlterarPapel('ADMIN', 'EQUIPE')).toBe(false)
    expect(podeAlterarPapel('ADMIN', 'ADMIN')).toBe(false)
    expect(podeAlterarPapel('EQUIPE', 'ADMIN')).toBe(false)
  })
})
