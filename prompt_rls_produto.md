# Prompt para Claude no Chrome — RLS para insert/update em anunciante_produto

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute:

```sql
-- Permitir anunciante inserir e atualizar seus próprios produtos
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

-- Reload do schema cache do PostgREST
notify pgrst, 'reload schema';
```

Confirme que rodou sem erro. Se der "policy already exists", ignore e siga.
