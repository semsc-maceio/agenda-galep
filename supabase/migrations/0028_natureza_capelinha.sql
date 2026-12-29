insert into public.naturezas (nome)
values ('CAPELINHA')
on conflict (nome) do nothing;
