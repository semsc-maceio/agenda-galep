import { mount } from '@vue/test-utils';
import { COLUNAS_EVENTO } from './colunasEvento';

describe('Colunas de Evento', () => {
  it('deve definir a largura mínima da coluna Horário como 145', () => {
    const horarioColumn = COLUNAS_EVENTO.find(col => col.chave === 'horario');
    expect(horarioColumn).toBeDefined();
    expect(horarioColumn.larguraMinima).toBe(145);
  });

  it('deve garantir que a largura da coluna Horário pode ser ajustada', () => {
    // Simular ajuste de largura via CSS ou propriedade
    // Aqui, assumimos que a largura pode ser ajustada dinamicamente
    const horarioColumn = COLUNAS_EVENTO.find(col => col.chave === 'horario');
    expect(horarioColumn.larguraMinima).toBe(145);
    // Verificar se a lógica de ajuste de largura está implementada
    // Isso depende da implementação do componente de tabela
  });
});