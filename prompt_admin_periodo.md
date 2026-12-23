# Prompt para Claude no Chrome — Funções admin com período

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute:

```sql
-- =============================================================
-- Atualiza funções admin para aceitar range de meses
-- p_mes_inicio e p_mes_fim no formato 'YYYY-MM'
-- =============================================================

-- 1. admin_resumo com range
create or replace function admin_resumo(
  p_mes_inicio text default null,
  p_mes_fim text default null,
  p_excluir_teste boolean default true,
  p_mes text default null
)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_inicio date;
  v_fim date;
  v_result jsonb;
  v_mi text;
  v_mf text;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  v_mi := coalesce(p_mes_inicio, p_mes, to_char(now(), 'YYYY-MM'));
  v_mf := coalesce(p_mes_fim, p_mes, v_mi);

  v_inicio := (v_mi || '-01')::date;
  v_fim := ((v_mf || '-01')::date + interval '1 month');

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

  v_result := v_result || jsonb_build_object(
    'taxa_resgate', case
      when (v_result->>'cupons_emitidos')::int > 0
      then round((v_result->>'cupons_resgatados')::numeric / (v_result->>'cupons_emitidos')::numeric * 100, 1)
      else 0
    end
  );

  v_result := v_result || (
    select jsonb_build_object('anunciantes_ativos', count(*))
    from public.anunciante a
    where a.ativo and (not p_excluir_teste or not a.de_teste)
  );

  v_result := v_result || jsonb_build_object(
    'clientes_total', (select count(*) from public.cliente)
  );

  v_result := v_result || (
    select jsonb_build_object('clientes_resgataram', count(distinct r.cliente_id))
    from public.resgate r
    join public.anunciante a on a.id = r.anunciante_id
    where r.criado_em >= v_inicio and r.criado_em < v_fim
      and (not p_excluir_teste or not a.de_teste)
  );

  return v_result;
end $$;

-- 2. admin_anunciantes com range
create or replace function admin_anunciantes(
  p_mes_inicio text default null,
  p_mes_fim text default null,
  p_excluir_teste boolean default true,
  p_mes text default null
)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_inicio date;
  v_fim date;
  v_mi text;
  v_mf text;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  v_mi := coalesce(p_mes_inicio, p_mes, to_char(now(), 'YYYY-MM'));
  v_mf := coalesce(p_mes_fim, p_mes, v_mi);

  v_inicio := (v_mi || '-01')::date;
  v_fim := ((v_mf || '-01')::date + interval '1 month');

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

-- 3. admin_financeiro com range
create or replace function admin_financeiro(
  p_mes_inicio text default null,
  p_mes_fim text default null,
  p_excluir_teste boolean default true,
  p_mes text default null
)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_inicio date;
  v_fim date;
  v_result jsonb;
  v_mi text;
  v_mf text;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  v_mi := coalesce(p_mes_inicio, p_mes, to_char(now(), 'YYYY-MM'));
  v_mf := coalesce(p_mes_fim, p_mes, v_mi);

  v_inicio := (v_mi || '-01')::date;
  v_fim := ((v_mf || '-01')::date + interval '1 month');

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

  -- Evolução mensal
  v_result := v_result || jsonb_build_object('evolucao_mensal',
    public.admin_receita_mensal(p_excluir_teste)
  );

  return v_result;
end $$;

notify pgrst, 'reload schema';
```

Confirme que rodou sem erro.
