# Prompt para Claude no Chrome — Setup pg_cron (rotinas diárias)

## Pré-requisito: habilitar pg_cron

No dashboard do Supabase, vá em **Database → Extensions**, procure **pg_cron** e habilite. Ele precisa estar na schema `extensions` (padrão do Supabase).

Depois rode no SQL Editor:

```sql
-- =============================================================
-- ROTINAS DIÁRIAS via pg_cron
-- =============================================================

-- 1. Expirar assinaturas vencidas (todo dia às 03:00 UTC = 00:00 BRT)
select cron.schedule(
  'expirar_assinaturas',
  '0 3 * * *',
  $$select public.expirar_assinaturas()$$
);

-- 2. Expirar pontos por inatividade (todo dia às 03:05 UTC)
select cron.schedule(
  'expirar_pontos',
  '5 3 * * *',
  $$select public.expirar_pontos()$$
);

-- 3. Expirar destaques vencidos (todo dia às 03:10 UTC)
select cron.schedule(
  'expirar_destaques',
  '10 3 * * *',
  $$select public.expirar_destaques()$$
);
```

## Verificar se agendou

```sql
select jobid, jobname, schedule, command
from cron.job
order by jobname;
```

Deve retornar 3 linhas: `expirar_assinaturas`, `expirar_destaques`, `expirar_pontos`.

## Se precisar desagendar

```sql
select cron.unschedule('nome_do_job');
```

## Se pg_cron não estiver disponível

Se o plano do Supabase não inclui pg_cron, a alternativa é usar **Supabase Edge Functions** com um **cron trigger** do Supabase Dashboard (Database → Webhooks) ou **Vercel Cron Jobs**. Me avise que faço o setup da alternativa.
