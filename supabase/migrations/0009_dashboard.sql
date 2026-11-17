-- ---------------------------------------------------------------------------
-- Marco 6 — Agregações do dashboard (Feature 3, RF-3.1, RF-3.2, RF-3.5)
--
-- Uma única chamada devolve TUDO que a tela precisa, já contado no servidor:
-- o navegador nunca recebe linhas de evento (RF-3.5).
--
-- Regras:
--   Filtros (RF-3.4) — bairro (chaves, seleção múltipla), Status e Natureza
--   combinam por E lógico. O período do seletor é ano e mês; p_ano null
--   significa "Todos os anos", p_mes null (com ano) significa todos os meses
--   do ano.
--   Cartões (RF-3.1) — independentes do seletor de período: "Próximos 7
--   dias" conta hoje e os 6 dias seguintes; "Eventos no mês" conta o mês
--   corrente. Ambos respeitam os demais filtros (bairro/status/natureza).
--   Contam eventos DISTINTOS com alguma ocorrência no período (regra 6.6).
--   Mapa (RF-3.2) — eventos distintos com ocorrência no período selecionado,
--   agrupados pelo bairro vinculado; cada evento conta uma vez. Eventos sem
--   bairro reconhecido vão para `semBairro` e não são distribuídos no mapa.
--   catalogoSemPoligono (RF-3.6) — bairros do catálogo sem polígono, para o
--   relatório de conferência do administrador.
--
-- Segurança: stable + security definer; só authenticated pode executar.
-- ---------------------------------------------------------------------------

begin;

create index if not exists idx_ocorrencias_data on public.evento_ocorrencias (data);

create or replace function public.dashboard_agregados(
  p_ano int default null,
  p_mes int default null,
  p_bairros text[] default null,
  p_status public.status_evento default null,
  p_natureza uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_hoje date := (now() at time zone 'America/Maceio')::date;
  v_inicio date;
  v_fim date; -- exclusivo
begin
  if p_mes is not null and (p_mes < 1 or p_mes > 12) then
    raise exception 'MÊS_INVÁLIDO: %', p_mes using errcode = '22023';
  end if;
  if p_ano is not null and (p_ano < 1900 or p_ano > 2200) then
    raise exception 'ANO_INVÁLIDO: %', p_ano using errcode = '22023';
  end if;

  v_inicio := case when p_ano is null then null
                   else make_date(p_ano, coalesce(p_mes, 1), 1) end;
  v_fim := case when p_ano is null then null
                when p_mes is null then (make_date(p_ano, 1, 1) + interval '1 year')::date
                else (make_date(p_ano, p_mes, 1) + interval '1 month')::date end;

  return (
    with base as (
      select e.id, e.status, e.bairro_id
        from public.eventos e
       where e.excluido_em is null
         and (p_status is null or e.status = p_status)
         and (p_natureza is null or e.natureza_id = p_natureza)
         and (
               p_bairros is null
               or cardinality(p_bairros) = 0
               or exists (
                    select 1 from public.bairros b
                     where b.id = e.bairro_id and b.chave = any (p_bairros)
                  )
             )
    ),
    no_periodo as (
      select distinct b.id, b.status, b.bairro_id
        from base b
        join public.evento_ocorrencias o on o.evento_id = b.id
       where v_inicio is null
          or (o.data >= v_inicio and o.data < v_fim)
    ),
    mapa_grupos as (
      select b.chave, b.nome, count(*)::int as total
        from no_periodo n
        join public.bairros b on b.id = n.bairro_id
       group by b.chave, b.nome
    ),
    mapa_sem as (
      select count(*)::int as total from no_periodo where bairro_id is null
    ),
    proximos7 as (
      select b.status, count(distinct b.id)::int as total
        from base b
        join public.evento_ocorrencias o on o.evento_id = b.id
       where o.data >= v_hoje and o.data < v_hoje + 7
       group by b.status
    ),
    no_mes as (
      select b.status, count(distinct b.id)::int as total
        from base b
        join public.evento_ocorrencias o on o.evento_id = b.id
       where o.data >= date_trunc('month', v_hoje)::date
         and o.data < (date_trunc('month', v_hoje) + interval '1 month')::date
       group by b.status
    ),
    ordem_status(status, ord) as (
      values ('PENDENTE'::public.status_evento, 1),
             ('AUTORIZADO'::public.status_evento, 2),
             ('INDEFERIDO'::public.status_evento, 3),
             ('DESISTENTE'::public.status_evento, 4),
             ('IRREGULAR'::public.status_evento, 5)
    )
    select jsonb_build_object(
      'geradoEm', to_char(now() at time zone 'America/Maceio', 'YYYY-MM-DD HH24:MI'),
      'hoje', v_hoje,
      'proximos7Dias', jsonb_build_object(
        'inicio', v_hoje,
        'fim', v_hoje + 6,
        'total', coalesce((select sum(total) from proximos7), 0),
        'porStatus', (
          select jsonb_agg(
            jsonb_build_object('status', o.status::text, 'total', coalesce(p.total, 0))
            order by o.ord
          )
            from ordem_status o
            left join proximos7 p on p.status = o.status
        )
      ),
      'noMes', jsonb_build_object(
        'ano', extract(year from v_hoje)::int,
        'mes', extract(month from v_hoje)::int,
        'total', coalesce((select sum(total) from no_mes), 0),
        'porStatus', (
          select jsonb_agg(
            jsonb_build_object('status', o.status::text, 'total', coalesce(p.total, 0))
            order by o.ord
          )
            from ordem_status o
            left join no_mes p on p.status = o.status
        )
      ),
      'mapa', jsonb_build_object(
        'ano', p_ano,
        'mes', p_mes,
        'total', (select coalesce(sum(total), 0) from mapa_grupos) + (select total from mapa_sem),
        'porBairro', coalesce((
          select jsonb_agg(
            jsonb_build_object('chave', chave, 'nome', nome, 'total', total)
            order by total desc, chave
          )
            from mapa_grupos
        ), '[]'::jsonb),
        'semBairro', (select total from mapa_sem)
      ),
      'catalogoSemPoligono', coalesce((
        select jsonb_agg(b.nome order by b.nome)
          from public.bairros b
         where not b.poligono_vinculado
      ), '[]'::jsonb)
    )
  );
end;
$$;

revoke all on function public.dashboard_agregados(int, int, text[], public.status_evento, uuid) from public;
grant execute on function public.dashboard_agregados(int, int, text[], public.status_evento, uuid) to authenticated;

commit;
