# Prompt para Claude no Chrome — Grant na tabela administrador

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute:

```sql
-- Permite o middleware checar se o usuário é admin
grant select on administrador to authenticated;

-- Policy de leitura: só o próprio admin vê sua linha
create policy "admin ve proprio registro" on administrador
  for select to authenticated
  using (auth_user_id = auth.uid());

notify pgrst, 'reload schema';
```

Confirme que rodou sem erro.
