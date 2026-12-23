-- =============================================================
-- Migração: painel administrativo (tabela, is_admin, funções)
-- =============================================================

-- 1. Tabela administrador
create table administrador (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique not null references auth.users on delete cascade,
  criado_em timestamptz not null default now()
);

alter table administrador enable row level security;

-- Sem policy de leitura geral — acesso só via security definer

-- 2. Função is_admin()
create or replace function is_admin()
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.administrador where auth_user_id = auth.uid()
  );
$$;

-- 3. admin_resumo(p_mes, p_excluir_teste)
-- Retorna métricas gerais do mês escolhido
create or replace function admin_resumo(p_mes text, p_excluir_teste boolean default true)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_inicio date;
  v_fim date;
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  v_inicio := (p_mes || '-01')::date;
  v_fim := v_inicio + interval '1 month';

  select jsonb_build_object(
    'receita_simulada', coalesce(sum(case when r.simulado then r.valor_cobranca else 0 end), 0),
    'receita_real', coalesce(sum(case when not r.simulado then r.valor_cobranca else 0 end), 0),
    'cupons_resgatados', count(*),
    'leads', count(*) filter (where r.tipo = 'lead'),
    'recorrentes', count(*) filter (where r.tipo = 'recorrente'),
    'valor_movimentado', coalesce(sum(r.valor_informado - r.desconto_calculado), 0)
  ) into v_result
  from public.resgate r
  join public.anunciante a on a.id = r.anunciante_id
  where r.criado_em >= v_inicio and r.criado_em < v_fim
    and (not p_excluir_teste or not a.de_teste);

  -- Cupons emitidos e expirados no mês
  v_result := v_result || (
    select jsonb_build_object(
      'cupons_emitidos', count(*),
      'cupons_expirados', count(*) filter (where c.status = 'expirado')
    )
    from public.cupom c
    join public.anunciante a on a.id = c.anunciante_id
    where c.emitido_em >= v_inicio and c.emitido_em < v_fim
      and (not p_excluir_teste or not a.de_teste)
  );

  -- Taxa de resgate
  v_result := v_result || jsonb_build_object(
    'taxa_resgate', case
      when (v_result->>'cupons_emitidos')::int > 0
      then round((v_result->>'cupons_resgatados')::numeric / (v_result->>'cupons_emitidos')::numeric * 100, 1)
      else 0
    end
  );

  -- Anunciantes ativos (geral, não do mês)
  v_result := v_result || (
    select jsonb_build_object(
      'anunciantes_ativos', count(*)
    )
    from public.anunciante a
    where a.ativo and (not p_excluir_teste or not a.de_teste)
  );

  -- Clientes total e que resgataram no mês
  v_result := v_result || jsonb_build_object(
    'clientes_total', (select count(*) from public.cliente)
  );

  v_result := v_result || (
    select jsonb_build_object(
      'clientes_resgataram', count(distinct r.cliente_id)
    )
    from public.resgate r
    join public.anunciante a on a.id = r.anunciante_id
    where r.criado_em >= v_inicio and r.criado_em < v_fim
      and (not p_excluir_teste or not a.de_teste)
  );

  return v_result;
end $$;

-- 4. admin_receita_mensal(p_excluir_teste)
-- Retorna array com receita simulada e real mês a mês
create or replace function admin_receita_mensal(p_excluir_teste boolean default true)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  return (
    select coalesce(jsonb_agg(row_to_jsonb(t) order by t.mes), '[]'::jsonb)
    from (
      select
        to_char(date_trunc('month', r.criado_em), 'YYYY-MM') as mes,
        coalesce(sum(case when r.simulado then r.valor_cobranca else 0 end), 0) as receita_simulada,
        coalesce(sum(case when not r.simulado then r.valor_cobranca else 0 end), 0) as receita_real,
        count(*) filter (where r.tipo = 'lead') as leads,
        count(*) filter (where r.tipo = 'recorrente') as recorrentes
      from public.resgate r
      join public.anunciante a on a.id = r.anunciante_id
      where not p_excluir_teste or not a.de_teste
      group by date_trunc('month', r.criado_em)
    ) t
  );
end $$;

-- 5. admin_anunciantes(p_mes, p_excluir_teste)
-- Retorna tabela de anunciantes com métricas do mês
create or replace function admin_anunciantes(p_mes text, p_excluir_teste boolean default true)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_inicio date;
  v_fim date;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  v_inicio := (p_mes || '-01')::date;
  v_fim := v_inicio + interval '1 month';

  return (
    select coalesce(jsonb_agg(row_to_jsonb(t) order by t.nome), '[]'::jsonb)
    from (
      select
        a.id,
        a.nome,
        a.categoria,
        a.nota_media,
        a.plano,
        a.de_teste,
        case
          when a.plano = 'teste' and a.teste_inicio is not null
          then greatest(0, (a.teste_inicio + interval '90 days')::date - current_date)
          else null
        end as dias_restantes_teste,
        coalesce(rs.total_resgates, 0) as resgates,
        coalesce(rs.total_leads, 0) as leads,
        coalesce(rs.total_recorrentes, 0) as recorrentes,
        coalesce(rs.receita, 0) as receita,
        coalesce(rs.total_resgates, 0) = 0 as zero_resgates
      from public.anunciante a
      left join lateral (
        select
          count(*) as total_resgates,
          count(*) filter (where r.tipo = 'lead') as total_leads,
          count(*) filter (where r.tipo = 'recorrente') as total_recorrentes,
          coalesce(sum(r.valor_cobranca), 0) as receita
        from public.resgate r
        where r.anunciante_id = a.id
          and r.criado_em >= v_inicio and r.criado_em < v_fim
      ) rs on true
      where a.ativo and (not p_excluir_teste or not a.de_teste)
    ) t
  );
end $$;

-- 6. admin_financeiro(p_mes, p_excluir_teste)
-- Receita por categoria, por faixa, saídas de teste, evolução leads/recorrentes
create or replace function admin_financeiro(p_mes text, p_excluir_teste boolean default true)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_inicio date;
  v_fim date;
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  v_inicio := (p_mes || '-01')::date;
  v_fim := v_inicio + interval '1 month';

  -- Receita por categoria
  v_result := jsonb_build_object('por_categoria', (
    select coalesce(jsonb_agg(row_to_jsonb(t) order by t.receita desc), '[]'::jsonb)
    from (
      select
        a.categoria,
        coalesce(sum(r.valor_cobranca), 0) as receita,
        count(*) as resgates
      from public.resgate r
      join public.anunciante a on a.id = r.anunciante_id
      where r.criado_em >= v_inicio and r.criado_em < v_fim
        and (not p_excluir_teste or not a.de_teste)
      group by a.categoria
    ) t
  ));

  -- Receita por faixa
  v_result := v_result || jsonb_build_object('por_faixa', (
    select coalesce(jsonb_agg(row_to_jsonb(t) order by t.faixa), '[]'::jsonb)
    from (
      select
        r.faixa,
        case r.faixa
          when 1 then 'Até R$ 50'
          when 2 then 'R$ 50 a R$ 150'
          when 3 then 'R$ 150 a R$ 500'
          when 4 then 'Acima de R$ 500'
        end as faixa_label,
        coalesce(sum(r.valor_cobranca), 0) as receita,
        count(*) as resgates
      from public.resgate r
      join public.anunciante a on a.id = r.anunciante_id
      where r.criado_em >= v_inicio and r.criado_em < v_fim
        and r.faixa is not null
        and (not p_excluir_teste or not a.de_teste)
      group by r.faixa
    ) t
  ));

  -- Anunciantes saindo do teste nos próximos 30 dias
  v_result := v_result || jsonb_build_object('saindo_teste', (
    select coalesce(jsonb_agg(row_to_jsonb(t) order by t.dias_restantes), '[]'::jsonb)
    from (
      select
        a.id,
        a.nome,
        a.categoria,
        (a.teste_inicio + interval '90 days')::date - current_date as dias_restantes,
        coalesce(rs.receita_simulada, 0) as receita_simulada_ultimo_mes
      from public.anunciante a
      left join lateral (
        select coalesce(sum(r.valor_cobranca), 0) as receita_simulada
        from public.resgate r
        where r.anunciante_id = a.id
          and r.simulado
          and r.criado_em >= v_inicio and r.criado_em < v_fim
      ) rs on true
      where a.ativo
        and a.plano = 'teste'
        and a.teste_inicio is not null
        and (a.teste_inicio + interval '90 days')::date between current_date and current_date + 30
        and (not p_excluir_teste or not a.de_teste)
    ) t
  ));

  -- Evolução mensal leads/recorrentes (reutiliza admin_receita_mensal)
  v_result := v_result || jsonb_build_object('evolucao_mensal',
    public.admin_receita_mensal(p_excluir_teste)
  );

  return v_result;
end $$;

-- Reload schema
notify pgrst, 'reload schema';
