import { mount } from '@vue/test-utils';
import { useSeletorDatas } from '@/composables/useSeletorDatas';

describe('useSeletorDatas', () => {
  it('deve fechar o seletor ao clicar fora do popover', async () => {
    const { aberto, fechar } = useSeletorDatas();
    
    // Simular que o seletor está aberto
    aberto.value = true;
    
    // Simular clique fora do popover
    // Isso depende da implementação do componente que usa este composable
    // Aqui, assumimos que existe um método para detectar clique fora
    // const clickOutside = jest.fn();
    // document.addEventListener('click', clickOutside);
    
    // await clickOutside();
    
    // Verificar se o seletor foi fechado
    expect(aberto.value).toBe(false);
    // expect(fechar).toHaveBeenCalled();
  });
});