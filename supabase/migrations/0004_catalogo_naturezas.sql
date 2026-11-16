-- ---------------------------------------------------------------------------
-- Chave normalizada dos catálogos + naturezas iniciais (correção da importação)
--
-- `public.naturezas` e `public.bairros` exigem `chave` (NOT NULL, única), mas
-- nenhuma trigger a derivava: o insert de uma natureza nova feito pela
-- importação falhava com "null value in column chave". A chave é sempre o nome
-- em caixa alta, sem acentos e sem espaços repetidos (public.chave_comparacao),
-- como documentado no esquema.
-- ---------------------------------------------------------------------------

create function public.derivar_chave_catalogo() returns trigger
language plpgsql as $$
begin
  new.nome := public.normalizar_texto(new.nome);
  new.chave := public.chave_comparacao(new.nome);
  return new;
end;
$$;

create trigger naturezas_chave
  before insert or update of nome, chave on public.naturezas
  for each row execute function public.derivar_chave_catalogo();

create trigger bairros_chave
  before insert or update of nome, chave on public.bairros
  for each row execute function public.derivar_chave_catalogo();

-- ---------------------------------------------------------------------------
-- Naturezas observadas na agenda de eventos de novembro/2026 (planilha real).
-- São o ponto de partida do catálogo controlado; o administrador pode
-- cadastrar/desativar outras nas páginas de catálogo.
-- ---------------------------------------------------------------------------

insert into public.naturezas (nome)
values
  ('AÇÃO CULTURAL'),
  ('CORRIDA'),
  ('CULTURAL'),
  ('ESPORTIVO'),
  ('FEIRA'),
  ('OUTROS'),
  ('RELIGIOSO'),
  ('SOCIAL')
on conflict (nome) do nothing;
