# Prompt para Claude no Chrome — Fix row_to_jsonb

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute:

```sql
-- Fix: row_to_jsonb não existe, trocar por to_jsonb

-- 1. admin_anunciantes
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
    select coalesce(jsonb_agg(to_jsonb(t) order by t.nome), '[]'::jsonb)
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

-- 2. admin_financeiro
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

  v_result := jsonb_build_object('por_categoria', (
    select coalesce(jsonb_agg(to_jsonb(t) order by t.receita desc), '[]'::jsonb)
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

  v_result := v_result || jsonb_build_object('por_faixa', (
    select coalesce(jsonb_agg(to_jsonb(t) order by t.faixa), '[]'::jsonb)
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

  v_result := v_result || jsonb_build_object('saindo_teste', (
    select coalesce(jsonb_agg(to_jsonb(t) order by t.dias_restantes), '[]'::jsonb)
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

  v_result := v_result || jsonb_build_object('evolucao_mensal',
    public.admin_receita_mensal(p_excluir_teste)
  );

  return v_result;
end $$;

-- 3. admin_receita_mensal
create or replace function admin_receita_mensal(p_excluir_teste boolean default true)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  return (
    select coalesce(jsonb_agg(to_jsonb(t) order by t.mes), '[]'::jsonb)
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

-- 4. admin_clientes
create or replace function admin_clientes(p_excluir_teste boolean default true)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  return (
    select coalesce(jsonb_agg(to_jsonb(t) order by t.criado_em desc), '[]'::jsonb)
    from (
      select
        c.id,
        c.nome,
        c.telefone,
        c.email,
        c.criado_em,
        com.nome as comunidade,
        coalesce(cp.total_cupons, 0) as cupons_emitidos,
        coalesce(cp.cupons_resgatados, 0) as cupons_resgatados,
        coalesce(cp.ultimo_cupom, c.criado_em) as ultima_atividade
      from public.cliente c
      left join public.comunidade com on com.id = c.comunidade_id
      left join lateral (
        select
          count(*) as total_cupons,
          count(*) filter (where cu.status = 'validado') as cupons_resgatados,
          max(cu.emitido_em) as ultimo_cupom
        from public.cupom cu
        where cu.cliente_id = c.id
      ) cp on true
    ) t
  );
end $$;

notify pgrst, 'reload schema';
```

Confirme que rodou sem erro.
