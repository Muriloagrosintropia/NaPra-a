# Prompt para Claude no Chrome — Bloco 1: Cobrança por desempenho

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute **tudo de uma vez**:

```sql
-- =============================================================
-- BLOCO 1: Cobrança por desempenho
-- Tabela faixa_cobranca, config, valor_desconto, teto 10%,
-- reescrita de resgatar_cupom(), extrato_mensal()
-- =============================================================

-- -------------------------------------------------------
-- 1. Tabela de faixas editável (sem deploy para mudar)
-- -------------------------------------------------------
create table if not exists faixa_cobranca (
  id serial primary key,
  preco_ate numeric(10,2),          -- null = sem teto (última faixa)
  valor_lead_convertido numeric(10,2) not null,
  valor_recorrente numeric(10,2) not null,
  ordem int not null unique
);

alter table faixa_cobranca enable row level security;

insert into faixa_cobranca (preco_ate, valor_lead_convertido, valor_recorrente, ordem) values
  (100.00,  5.00,  2.50, 1),
  (300.00, 10.00,  5.00, 2),
  (null,   15.00,  7.50, 3);

-- -------------------------------------------------------
-- 2. Configuração do teto (editável)
-- -------------------------------------------------------
create table if not exists config_cobranca (
  chave text primary key,
  valor numeric(10,4) not null
);

alter table config_cobranca enable row level security;

insert into config_cobranca (chave, valor) values
  ('teto_percentual', 10);

-- -------------------------------------------------------
-- 3. Novo campo valor_desconto no resgate
-- -------------------------------------------------------
alter table resgate
  add column if not exists valor_desconto numeric(10,2);

-- -------------------------------------------------------
-- 4. Mudar tipo 'lead' para 'lead_convertido'
-- -------------------------------------------------------
-- Remover constraint antiga se existir
alter table resgate drop constraint if exists resgate_tipo_check;

-- Atualizar dados existentes
update resgate set tipo = 'lead_convertido' where tipo = 'lead';

-- Nova constraint
alter table resgate add constraint resgate_tipo_check
  check (tipo in ('lead_convertido', 'recorrente'));

-- -------------------------------------------------------
-- 5. Preencher valor_desconto nos resgates existentes
-- -------------------------------------------------------
update resgate
  set valor_desconto = desconto_calculado
  where valor_desconto is null;

-- -------------------------------------------------------
-- 6. Função auxiliar: buscar valor de cobrança pela faixa
-- -------------------------------------------------------
create or replace function buscar_valor_cobranca(
  p_preco_com_desconto numeric,
  p_tipo text
)
returns numeric
language plpgsql stable security definer set search_path = '' as $$
declare
  v_valor numeric;
  v_teto_pct numeric;
  v_teto numeric;
begin
  select
    case p_tipo
      when 'lead_convertido' then f.valor_lead_convertido
      else f.valor_recorrente
    end
  into v_valor
  from public.faixa_cobranca f
  where f.preco_ate is null or p_preco_com_desconto <= f.preco_ate
  order by f.ordem
  limit 1;

  v_valor := coalesce(v_valor, 0);

  -- Aplicar teto
  select valor into v_teto_pct from public.config_cobranca where chave = 'teto_percentual';
  v_teto_pct := coalesce(v_teto_pct, 10);
  v_teto := round(p_preco_com_desconto * v_teto_pct / 100, 2);

  if v_valor > v_teto then
    v_valor := v_teto;
  end if;

  return v_valor;
end $$;

-- -------------------------------------------------------
-- 7. Reclassificar resgates existentes com novas faixas
-- -------------------------------------------------------
update resgate r
set
  faixa = (
    select f.ordem from public.faixa_cobranca f
    where f.preco_ate is null or (r.valor_informado - r.desconto_calculado) <= f.preco_ate
    order by f.ordem limit 1
  ),
  valor_cobranca = public.buscar_valor_cobranca(
    r.valor_informado - r.desconto_calculado,
    r.tipo
  );

-- -------------------------------------------------------
-- 8. Reescrever resgatar_cupom() com novo modelo
-- -------------------------------------------------------
create or replace function resgatar_cupom(p_codigo text, p_pin text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_cliente_id uuid;
  v_cupom public.cupom;
  v_pin_hash text;
  v_preco_original numeric(10,2);
  v_percentual int;
  v_preco_com_desconto numeric(10,2);
  v_valor_desconto numeric(10,2);
  v_resgate public.resgate;
  v_tipo text;
  v_faixa_ordem int;
  v_valor_cobranca numeric(10,2);
  v_simulado boolean;
  v_plano_anunciante text;
  v_teste_inicio timestamptz;
begin
  -- Buscar cliente
  select id into v_cliente_id from public.cliente
   where auth_user_id = auth.uid() for update;
  if not found then
    return jsonb_build_object('ok', false, 'erro', 'Cadastro de cliente não encontrado');
  end if;

  -- Buscar cupom
  select * into v_cupom from public.cupom
   where codigo = upper(trim(p_codigo)) and cliente_id = v_cliente_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'erro', 'Cupom não encontrado');
  end if;
  if v_cupom.status = 'validado' then
    return jsonb_build_object('ok', false, 'erro', 'Cupom já utilizado');
  end if;
  if v_cupom.status = 'expirado'
     or v_cupom.emitido_em + interval '72 hours' < now() then
    update public.cupom set status = 'expirado' where id = v_cupom.id and status <> 'expirado';
    return jsonb_build_object('ok', false, 'erro', 'Cupom expirado (validade de 72 horas)');
  end if;

  -- Buscar anunciante
  select plano, teste_inicio into v_plano_anunciante, v_teste_inicio
    from public.anunciante
   where id = v_cupom.anunciante_id and ativo;
  if not found then
    return jsonb_build_object('ok', false, 'erro', 'Loja inativa');
  end if;

  -- Rate limit de PIN
  if (select count(*) from public.tentativa_pin
       where cliente_id = v_cliente_id
         and criado_em > clock_timestamp() - interval '24 hours') >= 5 then
    return jsonb_build_object('ok', false, 'erro', 'Muitas tentativas de PIN. Tente novamente em 24 horas');
  end if;

  -- Validar PIN
  select pin_hash into v_pin_hash from public.anunciante_pin
   where anunciante_id = v_cupom.anunciante_id;
  if not found then
    return jsonb_build_object('ok', false, 'erro', 'Loja ainda não habilitada para cupons');
  end if;
  if p_pin is null or extensions.crypt(p_pin, v_pin_hash) <> v_pin_hash then
    insert into public.tentativa_pin (cliente_id, anunciante_id)
    values (v_cliente_id, v_cupom.anunciante_id);
    return jsonb_build_object('ok', false, 'erro', 'PIN incorreto');
  end if;

  -- Calcular valores
  v_preco_original := coalesce(v_cupom.produto_preco, 0);
  v_percentual := v_cupom.percentual_desconto;
  v_valor_desconto := round(v_preco_original * v_percentual / 100, 2);
  v_preco_com_desconto := v_preco_original - v_valor_desconto;

  -- Determinar tipo (com proteção contra dois leads simultâneos via unique index)
  -- O index resgate_cliente_novo_unico já garante unicidade, mas usamos
  -- a consulta para classificar corretamente
  if not exists (
    select 1 from public.resgate
     where cliente_id = v_cliente_id
       and anunciante_id = v_cupom.anunciante_id
  ) then
    v_tipo := 'lead_convertido';
  else
    v_tipo := 'recorrente';
  end if;

  -- Buscar faixa
  select f.ordem into v_faixa_ordem
    from public.faixa_cobranca f
   where f.preco_ate is null or v_preco_com_desconto <= f.preco_ate
   order by f.ordem limit 1;

  -- Calcular cobrança (com teto)
  v_valor_cobranca := public.buscar_valor_cobranca(v_preco_com_desconto, v_tipo);

  -- Simulado: dentro dos 3 meses de teste
  v_simulado := (
    coalesce(v_plano_anunciante, 'teste') = 'teste'
    and v_teste_inicio is not null
    and now() < v_teste_inicio + interval '3 months'
  ) or coalesce(v_plano_anunciante, 'teste') = 'teste';

  -- Inserir resgate
  insert into public.resgate
    (cupom_id, cliente_id, anunciante_id, valor_informado, produto,
     desconto_calculado, cliente_novo, tipo, faixa, valor_cobranca,
     valor_desconto, simulado)
  values
    (v_cupom.id, v_cliente_id, v_cupom.anunciante_id, v_preco_original,
     v_cupom.produto_nome, v_valor_desconto,
     v_tipo = 'lead_convertido',
     v_tipo, v_faixa_ordem, v_valor_cobranca,
     v_valor_desconto, v_simulado)
  returning * into v_resgate;

  update public.cupom set status = 'validado' where id = v_cupom.id;

  return jsonb_build_object(
    'ok', true,
    'resgate', to_jsonb(v_resgate),
    'produto_nome', v_cupom.produto_nome,
    'produto_preco', v_preco_original,
    'desconto_percentual', v_percentual,
    'desconto_valor', v_valor_desconto,
    'preco_com_desconto', v_preco_com_desconto,
    'valor_final', v_preco_com_desconto,
    'tipo', v_tipo,
    'faixa', v_faixa_ordem,
    'valor_cobranca', v_valor_cobranca,
    'simulado', v_simulado
  );
end $$;

-- -------------------------------------------------------
-- 9. extrato_mensal(anunciante, mês)
-- Devolve só os dados do próprio anunciante
-- -------------------------------------------------------
create or replace function extrato_mensal(p_anunciante_id uuid, p_mes text)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_inicio date;
  v_fim date;
  v_result jsonb;
  v_auth_uid uuid;
begin
  v_auth_uid := auth.uid();

  -- Checar que o anunciante pertence ao usuário logado ou é admin
  if not exists (
    select 1 from public.anunciante
     where id = p_anunciante_id and auth_user_id = v_auth_uid
  ) and not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  v_inicio := (p_mes || '-01')::date;
  v_fim := v_inicio + interval '1 month';

  -- Resumo
  select jsonb_build_object(
    'mes', p_mes,
    'anunciante_id', p_anunciante_id,
    'leads_convertidos', count(*) filter (where r.tipo = 'lead_convertido'),
    'recorrentes', count(*) filter (where r.tipo = 'recorrente'),
    'total_resgates', count(*),
    'valor_total_cobranca', coalesce(sum(r.valor_cobranca), 0),
    'valor_total_desconto', coalesce(sum(r.valor_desconto), 0),
    'simulado', bool_or(r.simulado),
    'detalhes', coalesce(jsonb_agg(
      jsonb_build_object(
        'data', to_char(r.criado_em, 'DD/MM/YYYY HH24:MI'),
        'produto', r.produto,
        'preco_original', r.valor_informado,
        'desconto', r.desconto_calculado,
        'preco_com_desconto', r.valor_informado - r.desconto_calculado,
        'tipo', r.tipo,
        'faixa', r.faixa,
        'valor_cobranca', r.valor_cobranca,
        'simulado', r.simulado
      ) order by r.criado_em
    ), '[]'::jsonb)
  ) into v_result
  from public.resgate r
  where r.anunciante_id = p_anunciante_id
    and r.criado_em >= v_inicio
    and r.criado_em < v_fim;

  -- Adicionar resumo por tipo
  v_result := v_result || jsonb_build_object(
    'resumo_por_tipo', (
      select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
      from (
        select
          r.tipo,
          count(*) as quantidade,
          coalesce(sum(r.valor_cobranca), 0) as total_cobranca
        from public.resgate r
        where r.anunciante_id = p_anunciante_id
          and r.criado_em >= v_inicio and r.criado_em < v_fim
        group by r.tipo
      ) t
    )
  );

  return v_result;
end $$;

grant execute on function extrato_mensal(uuid, text) to authenticated;
grant execute on function buscar_valor_cobranca(numeric, text) to authenticated;

-- -------------------------------------------------------
-- 10. Atualizar admin_resumo para usar 'lead_convertido'
-- -------------------------------------------------------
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
    'leads', count(*) filter (where r.tipo = 'lead_convertido'),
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

-- -------------------------------------------------------
-- 11. Atualizar admin_receita_mensal para 'lead_convertido'
-- e corrigir row_to_jsonb -> to_jsonb
-- -------------------------------------------------------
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
        count(*) filter (where r.tipo = 'lead_convertido') as leads,
        count(*) filter (where r.tipo = 'recorrente') as recorrentes
      from public.resgate r
      join public.anunciante a on a.id = r.anunciante_id
      where not p_excluir_teste or not a.de_teste
      group by date_trunc('month', r.criado_em)
    ) t
  );
end $$;

-- -------------------------------------------------------
-- 12. Atualizar admin_anunciantes para 'lead_convertido'
-- -------------------------------------------------------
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
    select coalesce(jsonb_agg(to_jsonb(t) order by t.nome), '[]'::jsonb)
    from (
      select
        a.id,
        a.nome,
        a.categoria,
        a.email,
        a.telefone,
        a.nota_media,
        a.plano,
        a.ativo,
        a.de_teste,
        case
          when a.plano = 'teste' and a.teste_inicio is not null
          then greatest(0, extract(day from (a.teste_inicio + interval '3 months') - current_date))::int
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
          count(*) filter (where r.tipo = 'lead_convertido') as total_leads,
          count(*) filter (where r.tipo = 'recorrente') as total_recorrentes,
          coalesce(sum(r.valor_cobranca), 0) as receita
        from public.resgate r
        where r.anunciante_id = a.id
          and r.criado_em >= v_inicio and r.criado_em < v_fim
      ) rs on true
      where not p_excluir_teste or not a.de_teste
    ) t
  );
end $$;

-- -------------------------------------------------------
-- 13. Atualizar admin_financeiro para 'lead_convertido'
-- e novas faixas dinâmicas
-- -------------------------------------------------------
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

  -- Receita por faixa (dinâmica da tabela faixa_cobranca)
  v_result := v_result || jsonb_build_object('por_faixa', (
    select coalesce(jsonb_agg(to_jsonb(t) order by t.faixa), '[]'::jsonb)
    from (
      select
        r.faixa,
        coalesce(
          (select case
            when f.preco_ate is null then 'Acima de R$ ' || (
              select max(f2.preco_ate)::text from public.faixa_cobranca f2 where f2.preco_ate is not null
            )
            when f.ordem = 1 then 'Ate R$ ' || f.preco_ate::text
            else 'R$ ' || (
              select (f3.preco_ate + 0.01)::text from public.faixa_cobranca f3 where f3.ordem = f.ordem - 1
            ) || ' a R$ ' || f.preco_ate::text
          end
          from public.faixa_cobranca f where f.ordem = r.faixa),
          'Faixa ' || r.faixa
        ) as faixa_label,
        coalesce(sum(r.valor_cobranca), 0) as receita,
        count(*) as resgates,
        count(*) filter (where r.tipo = 'lead_convertido') as leads,
        count(*) filter (where r.tipo = 'recorrente') as recorrentes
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
    select coalesce(jsonb_agg(to_jsonb(t) order by t.dias_restantes), '[]'::jsonb)
    from (
      select
        a.id,
        a.nome,
        a.categoria,
        extract(day from (a.teste_inicio + interval '3 months') - current_date)::int as dias_restantes,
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
        and (a.teste_inicio + interval '3 months')::date between current_date and current_date + 30
        and (not p_excluir_teste or not a.de_teste)
    ) t
  ));

  -- Evolução mensal
  v_result := v_result || jsonb_build_object('evolucao_mensal',
    public.admin_receita_mensal(p_excluir_teste)
  );

  return v_result;
end $$;

-- -------------------------------------------------------
-- 14. Reescrever dashboard_anunciante com leads/recorrentes
-- -------------------------------------------------------
create or replace function dashboard_anunciante(p_anunciante_id uuid default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_anunciante_id uuid;
  v_resultado jsonb;
begin
  if p_anunciante_id is not null then
    select id into v_anunciante_id from public.anunciante
     where id = p_anunciante_id and auth_user_id = auth.uid();
  else
    select id into v_anunciante_id from public.anunciante
     where auth_user_id = auth.uid() limit 1;
  end if;

  if not found then
    return jsonb_build_object('ok', false, 'erro', 'Estabelecimento não encontrado');
  end if;

  select jsonb_build_object(
    'ok', true,
    'total_cupons_emitidos', (select count(*) from public.cupom where anunciante_id = v_anunciante_id),
    'cupons_ativos', (select count(*) from public.cupom where anunciante_id = v_anunciante_id and status = 'ativo'),
    'total_resgates', (select count(*) from public.resgate where anunciante_id = v_anunciante_id),
    'leads_convertidos', (select count(*) from public.resgate where anunciante_id = v_anunciante_id and tipo = 'lead_convertido'),
    'recorrentes', (select count(*) from public.resgate where anunciante_id = v_anunciante_id and tipo = 'recorrente'),
    'valor_total_vendas', (select coalesce(sum(valor_informado), 0) from public.resgate where anunciante_id = v_anunciante_id),
    'valor_total_descontos', (select coalesce(sum(desconto_calculado), 0) from public.resgate where anunciante_id = v_anunciante_id),
    'nota_media', (select nota_media from public.anunciante where id = v_anunciante_id),
    'total_avaliacoes', (select total_avaliacoes from public.anunciante where id = v_anunciante_id),
    'clientes_novos', (select count(*) from public.resgate where anunciante_id = v_anunciante_id and cliente_novo = true),
    'valor_a_pagar_total', (select coalesce(sum(valor_cobranca), 0) from public.resgate where anunciante_id = v_anunciante_id and not simulado),
    'valor_a_pagar_simulado', (select coalesce(sum(valor_cobranca), 0) from public.resgate where anunciante_id = v_anunciante_id and simulado),
    'valor_a_pagar_mes', (
      select coalesce(sum(valor_cobranca), 0) from public.resgate
      where anunciante_id = v_anunciante_id
        and to_char(criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM') =
            to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM')
    ),
    'plano', (select plano from public.anunciante where id = v_anunciante_id),
    'resgates_por_mes', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'mes', mes, 'total', total, 'leads', leads, 'recorrentes', recorr,
        'valor', valor, 'cobranca', cobranca
      )), '[]'::jsonb)
      from (
        select to_char(r.criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM') as mes,
               count(*) as total,
               count(*) filter (where r.tipo = 'lead_convertido') as leads,
               count(*) filter (where r.tipo = 'recorrente') as recorr,
               sum(r.valor_informado) as valor,
               sum(r.valor_cobranca) as cobranca
        from public.resgate r
        where r.anunciante_id = v_anunciante_id
        group by to_char(r.criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM')
        order by mes desc
        limit 12
      ) sub
    )
  ) into v_resultado;

  return v_resultado;
end $$;

-- -------------------------------------------------------
-- 15. Remover funções antigas hardcoded
-- -------------------------------------------------------
drop function if exists calcular_faixa(numeric);
drop function if exists valor_por_faixa(integer);

-- -------------------------------------------------------
-- 15. Grants e reload
-- -------------------------------------------------------
grant select on faixa_cobranca to anon, authenticated;
-- config_cobranca: só via security definer, sem grant direto

notify pgrst, 'reload schema';
```

Confirme que rodou sem erro. Se der erro de constraint (tipo check), pode ser que a constraint antiga tenha outro nome. Nesse caso, rode:
```sql
select conname from pg_constraint where conrelid = 'resgate'::regclass and conname like '%tipo%';
```
E me diga o nome que apareceu.
