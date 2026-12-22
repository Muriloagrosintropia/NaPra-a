# Prompt para Claude no Chrome — Atualizar todos os PINs para 0000

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute:

```sql
-- Atualiza todos os PINs de anunciantes para 0000 (período de testes)
update anunciante_pin
set pin_hash = extensions.crypt('0000', extensions.gen_salt('bf'));
```

Confirme que rodou sem erro e quantas linhas foram afetadas.
