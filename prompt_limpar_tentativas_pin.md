# Prompt para Claude no Chrome — Limpar tentativas de PIN bloqueadas

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute:

```sql
-- Limpa todas as tentativas de PIN das últimas 24h (desbloqueia todos)
delete from tentativa_pin where criado_em > now() - interval '24 hours';
```

Confirme que rodou sem erro.
