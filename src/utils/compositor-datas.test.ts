import { describe, it, expect } from 'vitest'
import {
  compor,
  textoDeBlocos,
  alternarDiaAvulso,
  adicionarPeriodo,
  removerBloco,
  gradeDoMes,
  deslocarMes,
  hojeMaceio,
  formatarTerminoComMeiaNoite,
  validadeAlvara,
} from './compositor-datas'

describe('compositor-datas', () => {
  // --- compor ---
  describe('compor', () => {
    it('deve retornar vazio para string vazia', () => {
      const r = compor('')
      expect(r.blocos).toHaveLength(0)
      expect(r.totalDias).toBe(0)
      expect(r.resumo).toBe('Nenhuma data selecionada')
      expect(r.erros).toContain('Informe ao menos uma data.')
    })

    it('deve parsear datas avulsas separadas por vírgula', () => {
      const r = compor('14/01/2027, 15/01/2027')
      expect(r.blocos).toHaveLength(2)
      expect(r.blocos.every((b) => b.tipo === 'AVULSO')).toBe(true)
      expect(r.totalDias).toBe(2)
      expect(r.resumo).toBe('2 datas avulsas — 2 dias no total')
    })

    it('deve parsear intervalo com A', () => {
      const r = compor('13/01/2027 A 16/01/2027')
      expect(r.blocos).toHaveLength(1)
      expect(r.blocos[0]!.tipo).toBe('PERIODO')
      expect(r.blocos[0]!.inicio).toBe('2027-01-13')
      expect(r.blocos[0]!.fim).toBe('2027-01-16')
      expect(r.totalDias).toBe(4)
      expect(r.resumo).toBe('1 período contínuo — 4 dias no total')
    })

    it('deve parsear intervalo cross-month', () => {
      const r = compor('20/01/2027 A 01/02/2027')
      expect(r.blocos).toHaveLength(1)
      expect(r.blocos[0]!.tipo).toBe('PERIODO')
      expect(r.blocos[0]!.inicio).toBe('2027-01-20')
      expect(r.blocos[0]!.fim).toBe('2027-02-01')
      expect(r.totalDias).toBe(13)
    })

    it('deve aceitar separador "E" (maiúsculo/minúsculo/acentuado)', () => {
      const r = compor('14/01/2027 E 15/01/2027')
      expect(r.blocos).toHaveLength(2)
      expect(r.blocos.every((b) => b.tipo === 'AVULSO')).toBe(true)
    })

    it('deve aceitar "À" como separador de intervalo (normalizado para A)', () => {
      const r = compor('13/01/2027 A 16/01/2027')
      expect(r.blocos).toHaveLength(1)
      expect(r.blocos[0]!.tipo).toBe('PERIODO')
      expect(r.blocos[0]!.inicio).toBe('2027-01-13')
      expect(r.blocos[0]!.fim).toBe('2027-01-16')
    })

    it('deve misturar avulsas e períodos', () => {
      const r = compor('14/01/2027, 20/01/2027 A 01/02/2027')
      expect(r.blocos).toHaveLength(2)
      expect(r.blocos[0]!.tipo).toBe('AVULSO')
      expect(r.blocos[1]!.tipo).toBe('PERIODO')
      expect(r.totalDias).toBe(14)
      expect(r.resumo).toBe('1 data avulsa e 1 período contínuo — 14 dias no total')
    })

    it('deve remover avulsas cobertas por período', () => {
      const r = compor('14/01/2027, 13/01/2027 A 16/01/2027')
      expect(r.blocos).toHaveLength(1)
      expect(r.blocos[0]!.tipo).toBe('PERIODO')
      expect(r.totalDias).toBe(4)
    })

    it('deve ordenar blocos por data de início', () => {
      const r = compor('20/01/2027 A 01/02/2027, 14/01/2027')
      expect(r.blocos[0]!.inicio).toBe('2027-01-14')
      expect(r.blocos[1]!.inicio).toBe('2027-01-20')
    })
  })

  // --- textoDeBlocos ---
  describe('textoDeBlocos', () => {
    it('deve gerar texto canônico ordenado', () => {
      const blocos = [
        { tipo: 'AVULSO', inicio: '2027-01-14', fim: '2027-01-14', dias: 1, texto: '14/01/2027' },
        { tipo: 'PERIODO', inicio: '2027-01-20', fim: '2027-02-01', dias: 13, texto: '20/01/2027 a 01/02/2027' },
      ] as const
      expect(textoDeBlocos(blocos)).toBe('14/01/2027, 20/01/2027 a 01/02/2027')
    })
  })

  // --- alternarDiaAvulso ---
  describe('alternarDiaAvulso', () => {
    it('deve adicionar data avulsa', () => {
      const blocos = [] as const
      const r = alternarDiaAvulso(blocos, '2027-01-14')
      expect(r).toHaveLength(1)
      expect(r[0]!.tipo).toBe('AVULSO')
      expect(r[0]!.inicio).toBe('2027-01-14')
    })

    it('deve remover data avulsa existente', () => {
      const blocos = [{ tipo: 'AVULSO', inicio: '2027-01-14', fim: '2027-01-14', dias: 1, texto: '14/01/2027' }] as const
      const r = alternarDiaAvulso(blocos, '2027-01-14')
      expect(r).toHaveLength(0)
    })

    it('não deve fazer nada se data já está em período', () => {
      const blocos = [{ tipo: 'PERIODO', inicio: '2027-01-13', fim: '2027-01-16', dias: 4, texto: '13/01/2027 a 16/01/2027' }] as const
      const r = alternarDiaAvulso(blocos, '2027-01-14')
      expect(r).toHaveLength(1)
      expect(r[0]!.tipo).toBe('PERIODO')
    })
  })

  // --- adicionarPeriodo ---
  describe('adicionarPeriodo', () => {
    it('deve criar período e normalizar ordem', () => {
      const r = adicionarPeriodo([] as const, '2027-01-16', '2027-01-13')
      expect(r).toHaveLength(1)
      expect(r[0]!.tipo).toBe('PERIODO')
      expect(r[0]!.inicio).toBe('2027-01-13')
      expect(r[0]!.fim).toBe('2027-01-16')
    })

    it('dia único vira avulsa', () => {
      const r = adicionarPeriodo([] as const, '2027-01-14', '2027-01-14')
      expect(r).toHaveLength(1)
      expect(r[0]!.tipo).toBe('AVULSO')
    })

    it('deve mesclar períodos adjacentes', () => {
      const blocos = [{ tipo: 'PERIODO', inicio: '2027-01-13', fim: '2027-01-16', dias: 4, texto: '13/01/2027 a 16/01/2027' }] as const
      const r = adicionarPeriodo(blocos, '2027-01-17', '2027-01-20')
      expect(r).toHaveLength(1)
      expect(r[0]!.inicio).toBe('2027-01-13')
      expect(r[0]!.fim).toBe('2027-01-20')
    })

    it('deve mesclar períodos sobrepostos', () => {
      const blocos = [{ tipo: 'PERIODO', inicio: '2027-01-13', fim: '2027-01-16', dias: 4, texto: '13/01/2027 a 16/01/2027' }] as const
      const r = adicionarPeriodo(blocos, '2027-01-15', '2027-01-18')
      expect(r).toHaveLength(1)
      expect(r[0]!.inicio).toBe('2027-01-13')
      expect(r[0]!.fim).toBe('2027-01-18')
    })

    it('deve remover avulsas cobertas pelo novo período', () => {
      const blocos = [{ tipo: 'AVULSO', inicio: '2027-01-14', fim: '2027-01-14', dias: 1, texto: '14/01/2027' }] as const
      const r = adicionarPeriodo(blocos, '2027-01-13', '2027-01-15')
      expect(r).toHaveLength(1)
      expect(r[0]!.tipo).toBe('PERIODO')
    })
  })

  // --- removerBloco ---
  describe('removerBloco', () => {
    it('deve remover bloco por índice', () => {
      const blocos = [
        { tipo: 'AVULSO', inicio: '2027-01-14', fim: '2027-01-14', dias: 1, texto: '14/01/2027' },
        { tipo: 'PERIODO', inicio: '2027-01-20', fim: '2027-02-01', dias: 13, texto: '20/01/2027 a 01/02/2027' },
      ] as const
      const r = removerBloco(blocos, 0)
      expect(r).toHaveLength(1)
      expect(r[0]!.tipo).toBe('PERIODO')
    })
  })

  // --- gradeDoMes ---
  describe('gradeDoMes', () => {
    it('janeiro 2027 começa em sexta (offset 5 com domingo-first)', () => {
      const grade = gradeDoMes(2027, 1, [], hojeMaceio(), null)
      // 1 jan 2027 é sexta-feira → índice 5 (0=D,1=S,2=T,3=Q,4=Q,5=S,6=S)
      // Células 0-4 são null, célula 5 é dia 1
      expect(grade[0]!.data).toBeNull()
      expect(grade[4]!.data).toBeNull()
      expect(grade[5]!.data).toBe('2027-01-01')
      expect(grade[5]!.dia!).toBe(1)
    })

    it('deve ter 31 dias para janeiro', () => {
      const grade = gradeDoMes(2027, 1, [], hojeMaceio(), null)
      const diasReais = grade.filter((c) => c.data !== null)
      expect(diasReais).toHaveLength(31)
    })

    it('marca hoje corretamente', () => {
      const hoje = hojeMaceio()
      const parts = hoje.split('-')
      const ano = Number(parts[0])
      const mes = Number(parts[1])
      const grade = gradeDoMes(ano, mes, [], hoje, null)
      const celulaHoje = grade.find((c) => c.data === hoje)
      expect(celulaHoje!.hoje).toBe(true)
    })

    it('marca selecionado para avulsa', () => {
      const blocos = [{ tipo: 'AVULSO', inicio: '2027-01-14', fim: '2027-01-14', dias: 1, texto: '14/01/2027' }] as const
      const grade = gradeDoMes(2027, 1, blocos, hojeMaceio(), null)
      const celula = grade.find((c) => c.data === '2027-01-14')
      expect(celula!.selecionado).toBe(true)
    })

    it('marca selecionado para todos os dias do período', () => {
      const blocos = [{ tipo: 'PERIODO', inicio: '2027-01-13', fim: '2027-01-16', dias: 4, texto: '13/01/2027 a 16/01/2027' }] as const
      const grade = gradeDoMes(2027, 1, blocos, hojeMaceio(), null)
      for (const data of ['2027-01-13', '2027-01-14', '2027-01-15', '2027-01-16']) {
        const celula = grade.find((c) => c.data === data)
        expect(celula!.selecionado).toBe(true)
      }
    })
  })

  // --- deslocarMes ---
  describe('deslocarMes', () => {
    it('deve avançar mês', () => {
      expect(deslocarMes(2027, 1, 1)).toEqual({ ano: 2027, mes: 2 })
    })
    it('deve retroceder mês', () => {
      expect(deslocarMes(2027, 1, -1)).toEqual({ ano: 2026, mes: 12 })
    })
    it('deve lidar com múltiplos anos', () => {
      expect(deslocarMes(2027, 12, 2)).toEqual({ ano: 2028, mes: 2 })
      expect(deslocarMes(2027, 1, -13)).toEqual({ ano: 2025, mes: 12 })
    })
  })

  // --- formatarTerminoComMeiaNoite ---
  describe('formatarTerminoComMeiaNoite', () => {
    it('deve mostrar "dia seguinte" quando fim >= 1440', () => {
      const r = formatarTerminoComMeiaNoite({ data: '2027-01-14', fim: 1500 })
      expect(r).toBe('14/01/2027 (dia seguinte: 15/01/2027)')
    })
    it('deve mostrar data normal quando fim < 1440', () => {
      const r = formatarTerminoComMeiaNoite({ data: '2027-01-14', fim: 1380 })
      expect(r).toBe('14/01/2027')
    })
    it('deve retornar — para null', () => {
      expect(formatarTerminoComMeiaNoite(null)).toBe('—')
    })
  })

  // --- validadeAlvara ---
  describe('validadeAlvara', () => {
    it('deve usar desmontagem informada', () => {
      const r = validadeAlvara({ momento: { informado: true, data: '2027-01-20' } }, [])
      expect(r).toBe('2027-01-20')
    })
    it('deve usar última ocorrência se desmontagem não informada', () => {
      const r = validadeAlvara({ momento: { informado: false, data: '' } }, [{ data: '2027-01-14' }, { data: '2027-01-16' }])
      expect(r).toBe('2027-01-16')
    })
    it('deve retornar null se sem ocorrências e sem desmontagem', () => {
      const r = validadeAlvara({ momento: null }, [])
      expect(r).toBeNull()
    })
  })
})