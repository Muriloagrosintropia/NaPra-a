# Prompt para Claude no Chrome — Cadastrar admin

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute:

```sql
-- Descobre o auth_user_id do Murilo
select id, email from auth.users order by created_at;
```

Copie o `id` da linha com o email do Murilo e rode:

```sql
-- Substitua pelo id encontrado acima
insert into administrador (auth_user_id)
values ('COLE-O-ID-AQUI');
```

Confirme que rodou sem erro e diga qual email foi cadastrado como admin.
