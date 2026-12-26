# Prompt para Claude no Chrome — Destaque no carrossel (venda + cortesia)

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute **tudo de uma vez**:

```sql
-- =============================================================
-- DESTAQUE NO CARROSSEL: tabela, config, funções
-- =============================================================

-- -------------------------------------------------------
-- 1. Configuração editável
-- -------------------------------------------------------
create table if not exists config_destaque (
  chave text primary key,
  valor numeric(10,2) not null
);

alter table config_destaque enable row level security;

insert into config_destaque (chave, valor) values
  ('preco', 150.00),
  ('dias', 30),
  ('vagas', 5),
  ('horas_reserva', 48)
on conflict (chave) do nothing;

-- -------------------------------------------------------
-- 2. Tabela destaque
-- -------------------------------------------------------
create table if not exists destaque (
  id uuid primary key default gen_random_uuid(),
  anunciante_id uuid not null references anunciante(id) on delete cascade,
  origem text not null check (origem in ('pago', 'cortesia')),
  valor numeric(10,2) not null default 0,
  status text not null default 'pendente' check (status in ('pendente', 'ativo', 'expirado', 'cancelado')),
  solicitado_em timestamptz not null default now(),
  inicio timestamptz,
  fim timestamptz,
  confirmado_por uuid references auth.users(id),
  criado_em timestamptz not null default now()
);

alter table destaque enable row level security;

create index if not exists idx_destaque_status on destaque (status);
create index if not exists idx_destaque_anunciante on destaque (anunciante_id);

-- -------------------------------------------------------
-- 3. Migrar anunciantes com destaque = true para cortesia
-- -------------------------------------------------------
insert into destaque (anunciante_id, origem, valor, status, inicio, fim)
select id, 'cortesia', 0, 'ativo', now(), now() + interval '30 days'
from anunciante
where destaque = true
  and not exists (
    select 1 from destaque d where d.anunciante_id = anunciante.id and d.status = 'ativo'
  );

-- -------------------------------------------------------
-- 4. Função auxiliar: contar vagas ocupadas (ativo + pendente)
-- -------------------------------------------------------
create or replace function vagas_destaque_ocupadas()
returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.destaque
  where status in ('ativo', 'pendente');
$$;

-- -------------------------------------------------------
-- 5. Função auxiliar: próxima vaga disponível
-- -------------------------------------------------------
create or replace function proxima_vaga_destaque()
returns timestamptz
language sql stable security definer set search_path = '' as $$
  select min(fim) from public.destaque
  where status = 'ativo';
$$;

-- -------------------------------------------------------
-- 6. solicitar_destaque(p_anunciante_id)
-- O anunciante pede uma vaga. Status pendente, reserva por horas_reserva.
-- -------------------------------------------------------
create or replace function solicitar_destaque(p_anunciante_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_vagas int;
  v_max_vagas int;
  v_preco numeric;
  v_horas int;
  v_destaque_id uuid;
  v_proxima timestamptz;
begin
  -- Verificar que o anunciante pertence ao usuário
  if not exists (
    select 1 from public.anunciante
    where id = p_anunciante_id and auth_user_id = auth.uid() and ativo
  ) then
    return jsonb_build_object('ok', false, 'erro', 'Anunciante não encontrado');
  end if;

  -- Verificar se já tem destaque ativo ou pendente
  if exists (
    select 1 from public.destaque
    where anunciante_id = p_anunciante_id and status in ('ativo', 'pendente')
  ) then
    return jsonb_build_object('ok', false, 'erro', 'Você já tem um destaque ativo ou pendente');
  end if;

  -- Buscar config
  select valor into v_max_vagas from public.config_destaque where chave = 'vagas';
  select valor into v_preco from public.config_destaque where chave = 'preco';
  select valor into v_horas from public.config_destaque where chave = 'horas_reserva';
  v_max_vagas := coalesce(v_max_vagas, 5);
  v_preco := coalesce(v_preco, 150);
  v_horas := coalesce(v_horas, 48);

  -- Checar vagas
  v_vagas := public.vagas_destaque_ocupadas();
  if v_vagas >= v_max_vagas then
    v_proxima := public.proxima_vaga_destaque();
    return jsonb_build_object(
      'ok', false,
      'erro', 'Todas as vagas estão ocupadas',
      'proxima_vaga', v_proxima
    );
  end if;

  -- Criar solicitação pendente
  insert into public.destaque (anunciante_id, origem, valor, status)
  values (p_anunciante_id, 'pago', v_preco, 'pendente')
  returning id into v_destaque_id;

  return jsonb_build_object(
    'ok', true,
    'destaque_id', v_destaque_id,
    'valor', v_preco,
    'reserva_ate', now() + (v_horas || ' hours')::interval,
    'mensagem', 'Solicitação registrada. Faça o Pix de R$ ' || v_preco || ' e aguarde a confirmação.'
  );
end $$;

grant execute on function solicitar_destaque(uuid) to authenticated;

-- -------------------------------------------------------
-- 7. admin_confirmar_destaque(p_destaque_id)
-- Admin ativa por 30 dias a partir da confirmação.
-- -------------------------------------------------------
create or replace function admin_confirmar_destaque(p_destaque_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_dias int;
  v_dest public.destaque;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  select * into v_dest from public.destaque where id = p_destaque_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'erro', 'Destaque não encontrado');
  end if;
  if v_dest.status <> 'pendente' then
    return jsonb_build_object('ok', false, 'erro', 'Destaque não está pendente');
  end if;

  select valor into v_dias from public.config_destaque where chave = 'dias';
  v_dias := coalesce(v_dias, 30);

  update public.destaque
  set status = 'ativo',
      inicio = now(),
      fim = now() + (v_dias || ' days')::interval,
      confirmado_por = auth.uid()
  where id = p_destaque_id;

  -- Atualizar o campo boolean no anunciante
  update public.anunciante set destaque = true where id = v_dest.anunciante_id;

  return jsonb_build_object('ok', true, 'mensagem', 'Destaque ativado por ' || v_dias || ' dias');
end $$;

grant execute on function admin_confirmar_destaque(uuid) to authenticated;

-- -------------------------------------------------------
-- 8. admin_conceder_cortesia(p_anunciante_id)
-- Admin dá destaque gratuito por 30 dias.
-- -------------------------------------------------------
create or replace function admin_conceder_cortesia(p_anunciante_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_vagas int;
  v_max_vagas int;
  v_dias int;
  v_destaque_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  if not exists (select 1 from public.anunciante where id = p_anunciante_id and ativo) then
    return jsonb_build_object('ok', false, 'erro', 'Anunciante não encontrado');
  end if;

  -- Verificar se já tem destaque ativo
  if exists (
    select 1 from public.destaque
    where anunciante_id = p_anunciante_id and status in ('ativo', 'pendente')
  ) then
    return jsonb_build_object('ok', false, 'erro', 'Anunciante já tem destaque ativo ou pendente');
  end if;

  select valor into v_max_vagas from public.config_destaque where chave = 'vagas';
  select valor into v_dias from public.config_destaque where chave = 'dias';
  v_max_vagas := coalesce(v_max_vagas, 5);
  v_dias := coalesce(v_dias, 30);

  v_vagas := public.vagas_destaque_ocupadas();
  if v_vagas >= v_max_vagas then
    return jsonb_build_object('ok', false, 'erro', 'Todas as vagas estão ocupadas');
  end if;

  insert into public.destaque (anunciante_id, origem, valor, status, inicio, fim, confirmado_por)
  values (p_anunciante_id, 'cortesia', 0, 'ativo', now(), now() + (v_dias || ' days')::interval, auth.uid())
  returning id into v_destaque_id;

  update public.anunciante set destaque = true where id = p_anunciante_id;

  return jsonb_build_object('ok', true, 'destaque_id', v_destaque_id, 'mensagem', 'Cortesia ativada por ' || v_dias || ' dias');
end $$;

grant execute on function admin_conceder_cortesia(uuid) to authenticated;

-- -------------------------------------------------------
-- 9. renovar_destaque(p_anunciante_id)
-- Estende +30 dias a partir do fim atual.
-- -------------------------------------------------------
create or replace function renovar_destaque(p_anunciante_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_dest public.destaque;
  v_dias int;
  v_preco numeric;
begin
  -- Verificar que o anunciante pertence ao usuário
  if not exists (
    select 1 from public.anunciante
    where id = p_anunciante_id and auth_user_id = auth.uid() and ativo
  ) then
    return jsonb_build_object('ok', false, 'erro', 'Anunciante não encontrado');
  end if;

  select * into v_dest from public.destaque
  where anunciante_id = p_anunciante_id and status = 'ativo'
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'erro', 'Nenhum destaque ativo para renovar');
  end if;

  select valor into v_dias from public.config_destaque where chave = 'dias';
  select valor into v_preco from public.config_destaque where chave = 'preco';
  v_dias := coalesce(v_dias, 30);
  v_preco := coalesce(v_preco, 150);

  -- Criar nova solicitação de renovação (pendente, pago)
  insert into public.destaque (anunciante_id, origem, valor, status)
  values (p_anunciante_id, 'pago', v_preco, 'pendente');

  return jsonb_build_object(
    'ok', true,
    'valor', v_preco,
    'mensagem', 'Renovação solicitada. Faça o Pix de R$ ' || v_preco || ' e aguarde confirmação. O destaque atual continua até o fim.'
  );
end $$;

grant execute on function renovar_destaque(uuid) to authenticated;

-- -------------------------------------------------------
-- 10. admin_renovar_destaque(p_destaque_id)
-- Admin confirma renovação: estende fim do ativo + ativa o pendente
-- -------------------------------------------------------
create or replace function admin_renovar_destaque(p_destaque_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_dest public.destaque;
  v_ativo public.destaque;
  v_dias int;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  select * into v_dest from public.destaque where id = p_destaque_id for update;
  if not found or v_dest.status <> 'pendente' then
    return jsonb_build_object('ok', false, 'erro', 'Solicitação pendente não encontrada');
  end if;

  select valor into v_dias from public.config_destaque where chave = 'dias';
  v_dias := coalesce(v_dias, 30);

  -- Verificar se tem destaque ativo do mesmo anunciante
  select * into v_ativo from public.destaque
  where anunciante_id = v_dest.anunciante_id and status = 'ativo';

  if found then
    -- Estender o ativo e marcar o pendente como ativo (registro de pagamento)
    update public.destaque
    set fim = v_ativo.fim + (v_dias || ' days')::interval
    where id = v_ativo.id;

    update public.destaque
    set status = 'ativo',
        inicio = v_ativo.fim,
        fim = v_ativo.fim + (v_dias || ' days')::interval,
        confirmado_por = auth.uid()
    where id = p_destaque_id;
  else
    -- Sem ativo: ativar como novo
    update public.destaque
    set status = 'ativo',
        inicio = now(),
        fim = now() + (v_dias || ' days')::interval,
        confirmado_por = auth.uid()
    where id = p_destaque_id;

    update public.anunciante set destaque = true where id = v_dest.anunciante_id;
  end if;

  return jsonb_build_object('ok', true, 'mensagem', 'Renovação confirmada');
end $$;

grant execute on function admin_renovar_destaque(uuid) to authenticated;

-- -------------------------------------------------------
-- 11. expirar_destaques()
-- Rotina: expira vencidos e reservas >48h, atualiza anunciante.destaque
-- -------------------------------------------------------
create or replace function expirar_destaques()
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_expirados int;
  v_reservas int;
  v_horas int;
begin
  select valor into v_horas from public.config_destaque where chave = 'horas_reserva';
  v_horas := coalesce(v_horas, 48);

  -- Expirar destaques vencidos
  with expired as (
    update public.destaque
    set status = 'expirado'
    where status = 'ativo' and fim < now()
    returning anunciante_id
  )
  select count(*) into v_expirados from expired;

  -- Cancelar reservas pendentes expiradas
  with cancelled as (
    update public.destaque
    set status = 'cancelado'
    where status = 'pendente'
      and solicitado_em + (v_horas || ' hours')::interval < now()
    returning anunciante_id
  )
  select count(*) into v_reservas from cancelled;

  -- Atualizar anunciante.destaque
  update public.anunciante a
  set destaque = exists (
    select 1 from public.destaque d
    where d.anunciante_id = a.id and d.status = 'ativo'
  )
  where a.destaque = true;

  return jsonb_build_object(
    'expirados', v_expirados,
    'reservas_canceladas', v_reservas
  );
end $$;

-- -------------------------------------------------------
-- 12. destaques_ativos() — para o carrossel público
-- Retorna até N destaques ativos em ordem aleatória
-- -------------------------------------------------------
create or replace function destaques_ativos()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_max int;
begin
  select valor into v_max from public.config_destaque where chave = 'vagas';
  v_max := coalesce(v_max, 5);

  return (
    select coalesce(jsonb_agg(to_jsonb(t) order by t.rand), '[]'::jsonb)
    from (
      select
        a.id,
        a.nome,
        a.categoria,
        a.descricao,
        a.nota_media,
        a.total_avaliacoes,
        d.origem,
        coalesce(
          (select max(p.percentual_desconto) from public.anunciante_produto p
           where p.anunciante_id = a.id and p.ativo and p.percentual_desconto is not null),
          a.percentual_desconto
        ) as max_desconto,
        random() as rand
      from public.destaque d
      join public.anunciante a on a.id = d.anunciante_id
      where d.status = 'ativo' and a.ativo
      limit v_max
    ) t
  );
end $$;

grant execute on function destaques_ativos() to anon, authenticated;
grant execute on function vagas_destaque_ocupadas() to authenticated;
grant execute on function proxima_vaga_destaque() to authenticated;
grant execute on function expirar_destaques() to authenticated;

-- -------------------------------------------------------
-- 13. info_destaque_anunciante(p_anunciante_id)
-- Info para o painel do anunciante
-- -------------------------------------------------------
create or replace function info_destaque_anunciante(p_anunciante_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_result jsonb;
  v_vagas int;
  v_max_vagas int;
  v_preco numeric;
  v_dest public.destaque;
  v_proxima timestamptz;
  v_aviso_dias int := 5;
begin
  -- Verificar que o anunciante pertence ao usuário
  if not exists (
    select 1 from public.anunciante
    where id = p_anunciante_id and auth_user_id = auth.uid()
  ) and not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  select valor into v_max_vagas from public.config_destaque where chave = 'vagas';
  select valor into v_preco from public.config_destaque where chave = 'preco';
  v_max_vagas := coalesce(v_max_vagas, 5);
  v_preco := coalesce(v_preco, 150);

  v_vagas := public.vagas_destaque_ocupadas();

  -- Buscar destaque ativo ou pendente do anunciante
  select * into v_dest from public.destaque
  where anunciante_id = p_anunciante_id and status in ('ativo', 'pendente')
  order by status = 'ativo' desc
  limit 1;

  v_proxima := public.proxima_vaga_destaque();

  v_result := jsonb_build_object(
    'vagas_total', v_max_vagas,
    'vagas_ocupadas', v_vagas,
    'vagas_livres', greatest(0, v_max_vagas - v_vagas),
    'preco', v_preco,
    'proxima_vaga', v_proxima
  );

  if found then
    v_result := v_result || jsonb_build_object(
      'meu_destaque', jsonb_build_object(
        'id', v_dest.id,
        'status', v_dest.status,
        'origem', v_dest.origem,
        'inicio', v_dest.inicio,
        'fim', v_dest.fim,
        'valor', v_dest.valor,
        'expirando_em_breve', v_dest.status = 'ativo' and v_dest.fim < now() + interval '5 days'
      )
    );
  else
    v_result := v_result || jsonb_build_object('meu_destaque', null);
  end if;

  return v_result;
end $$;

grant execute on function info_destaque_anunciante(uuid) to authenticated;

-- -------------------------------------------------------
-- 14. admin_destaques() — painel admin
-- -------------------------------------------------------
create or replace function admin_destaques()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_result jsonb;
  v_max_vagas int;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  select valor into v_max_vagas from public.config_destaque where chave = 'vagas';
  v_max_vagas := coalesce(v_max_vagas, 5);

  v_result := jsonb_build_object(
    'vagas_total', v_max_vagas,
    'vagas_ocupadas', public.vagas_destaque_ocupadas(),
    'ativos', (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.fim), '[]'::jsonb)
      from (
        select d.id, d.anunciante_id, a.nome, d.origem, d.valor, d.inicio, d.fim,
               extract(day from d.fim - now())::int as dias_restantes
        from public.destaque d
        join public.anunciante a on a.id = d.anunciante_id
        where d.status = 'ativo'
      ) t
    ),
    'pendentes', (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.solicitado_em), '[]'::jsonb)
      from (
        select d.id, d.anunciante_id, a.nome, d.valor, d.solicitado_em,
               d.solicitado_em + interval '48 hours' as reserva_ate
        from public.destaque d
        join public.anunciante a on a.id = d.anunciante_id
        where d.status = 'pendente'
      ) t
    ),
    'receita_mes', (
      select coalesce(sum(d.valor), 0)
      from public.destaque d
      where d.status = 'ativo' and d.origem = 'pago'
        and d.inicio >= date_trunc('month', now())
    ),
    'historico', (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.solicitado_em desc), '[]'::jsonb)
      from (
        select d.id, d.anunciante_id, a.nome, d.origem, d.valor, d.status,
               d.solicitado_em, d.inicio, d.fim
        from public.destaque d
        join public.anunciante a on a.id = d.anunciante_id
        order by d.solicitado_em desc
        limit 50
      ) t
    )
  );

  return v_result;
end $$;

grant execute on function admin_destaques() to authenticated;

-- -------------------------------------------------------
-- 15. Reload
-- -------------------------------------------------------
notify pgrst, 'reload schema';
```

Confirme que rodou sem erro.
