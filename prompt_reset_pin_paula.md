# Prompt para Claude no Chrome — Resetar PIN da Paula Pilates para 0000

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute:

```sql
update anunciante_pin
set pin_hash = extensions.crypt('0000', extensions.gen_salt('bf'))
where anunciante_id = (select id from anunciante where nome = 'Paula Pilates');
```

Confirme que rodou e atualizou 1 linha.
