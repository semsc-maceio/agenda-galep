-- Marco 2, parte 2: coluna derivada primeira_data (primeira ocorrência do
-- evento). Usada pela ordenação padrão (RT-3), pela busca em Todos (8.3) e
-- pelas contagens do mapa e dos totais anuais (seção 6.6).

alter table public.eventos add column primeira_data date;

create index idx_eventos_primeira_data on public.eventos (primeira_data);

-- Recalculada junto com as ocorrências: roda como AFTER trigger, depois do
-- recalcular_evento (BEFORE), e só nos campos que alteram as datas.
create function public.atualizar_primeira_data() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.eventos
  set primeira_data = (select min(data) from public.evento_ocorrencias where evento_id = new.id)
  where id = new.id;
  return new;
end;
$$;

create trigger primeira_data_trigger
  after insert or update of datas_texto on public.eventos
  for each row execute function public.atualizar_primeira_data();
