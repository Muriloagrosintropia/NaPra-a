# Prompt para Claude no Chrome — Fix: adicionar email/telefone ao anunciante

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute:

```sql
-- Adicionar colunas de contato na tabela anunciante
alter table anunciante add column if not exists email text;
alter table anunciante add column if not exists telefone text;

notify pgrst, 'reload schema';
```

Confirme que rodou sem erro.
