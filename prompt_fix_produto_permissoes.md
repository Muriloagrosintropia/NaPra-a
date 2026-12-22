# Prompt para Claude no Chrome — Fix permissões anunciante_produto

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute:

```sql
-- Grants na tabela anunciante_produto
grant select, insert, update on anunciante_produto to authenticated;
grant select, insert, update on anunciante_produto to anon;

-- Garante que anunciante também pode ser lido
grant select on anunciante to authenticated;
grant select on anunciante to anon;

-- Verifica se RLS está ativado
alter table anunciante_produto enable row level security;

-- Remove policies duplicadas se existirem
drop policy if exists "anunciante insere produto" on anunciante_produto;
drop policy if exists "anunciante atualiza produto" on anunciante_produto;

-- Recria policies
create policy "anunciante insere produto" on anunciante_produto
  for insert to authenticated
  with check (
    anunciante_id in (select id from anunciante where auth_user_id = auth.uid())
  );

create policy "anunciante atualiza produto" on anunciante_produto
  for update to authenticated
  using (
    anunciante_id in (select id from anunciante where auth_user_id = auth.uid())
  );

-- Reload schema
notify pgrst, 'reload schema';
```

Confirme que rodou sem erro.
