# Prompt para Claude no Chrome — Bloco 4: Plano Premium e Programa de Pontos

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute **tudo de uma vez**:

```sql
-- =============================================================
-- BLOCO 4: Plano Premium e Programa de Pontos
-- Tabelas, funções, RLS, reescrita de emitir_cupom/resgatar_cupom
-- =============================================================

-- -------------------------------------------------------
-- 1. Configuração do plano premium (chave/valor texto)
-- -------------------------------------------------------
create table if not exists config_premium (
  chave text primary key,
  valor text not null
);
alter table config_premium enable row level security;

insert into config_premium (chave, valor) values
  ('mensalidade', '9.90'),
  ('pix_chave', ''),
  ('pix_nome_recebedor', ''),
  ('dias_duracao', '30')
on conflict (chave) do nothing;

-- -------------------------------------------------------
-- 2. Configuração de pontos
-- -------------------------------------------------------
create table if not exists config_pontos (
  chave text primary key,
  valor text not null
);
alter table config_pontos enable row level security;

insert into config_pontos (chave, valor) values
  ('pontos_por_real', '0.5'),
  ('valor_do_ponto', '0.02'),
  ('meses_inatividade_para_expirar', '12'),
  ('dias_aviso_expiracao', '30'),
  ('nome_da_moeda', 'pontos')
on conflict (chave) do nothing;

-- -------------------------------------------------------
-- 3. Tabela assinatura (1 por cliente, via unique index)
-- -------------------------------------------------------
create table if not exists assinatura (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references cliente(id) on delete cascade,
  plano text not null default 'premium' check (plano = 'premium'),
  status text not null default 'ativa' check (status in ('ativa', 'vencida')),
  inicio timestamptz not null default now(),
  vencimento timestamptz not null,
  usar_pontos boolean not null default false,
  criado_em timestamptz not null default now()
);
alter table assinatura enable row level security;
create unique index if not exists idx_assinatura_cliente on assinatura (cliente_id);

create policy "cliente_le_propria_assinatura" on assinatura
  for select using (
    cliente_id = (select c.id from public.cliente c where c.auth_user_id = auth.uid())
  );

-- -------------------------------------------------------
-- 4. Tabela assinatura_pagamento
-- -------------------------------------------------------
create table if not exists assinatura_pagamento (
  id uuid primary key default gen_random_uuid(),
  assinatura_id uuid not null references assinatura(id) on delete cascade,
  data timestamptz not null default now(),
  valor_bruto numeric(10,2) not null,
  pontos_usados int not null default 0,
  abatimento numeric(10,2) not null default 0,
  valor_pix numeric(10,2) not null,
  confirmado_por uuid references auth.users(id),
  criado_em timestamptz not null default now()
);
alter table assinatura_pagamento enable row level security;

create policy "cliente_le_proprios_pagamentos" on assinatura_pagamento
  for select using (
    assinatura_id in (
      select a.id from public.assinatura a
      where a.cliente_id = (select c.id from public.cliente c where c.auth_user_id = auth.uid())
    )
  );

-- -------------------------------------------------------
-- 5. Tabela pontos_movimento (livro-razão)
-- -------------------------------------------------------
create table if not exists pontos_movimento (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references cliente(id) on delete cascade,
  tipo text not null check (tipo in ('credito', 'debito', 'expiracao', 'ajuste')),
  quantidade int not null,
  origem text not null check (origem in ('resgate', 'mensalidade', 'expiracao', 'admin')),
  referencia_id uuid,
  motivo text,
  criado_em timestamptz not null default now(),
  constraint pontos_ajuste_motivo check (origem <> 'admin' or motivo is not null)
);
alter table pontos_movimento enable row level security;
create index if not exists idx_pontos_cliente on pontos_movimento (cliente_id);
create index if not exists idx_pontos_criado on pontos_movimento (criado_em);

create policy "cliente_le_proprios_pontos" on pontos_movimento
  for select using (
    cliente_id = (select c.id from public.cliente c where c.auth_user_id = auth.uid())
  );

-- -------------------------------------------------------
-- 6. View saldo_pontos (RLS herdada de pontos_movimento)
-- -------------------------------------------------------
create or replace view saldo_pontos as
select
  pm.cliente_id,
  coalesce(sum(pm.quantidade), 0)::int as saldo
from pontos_movimento pm
group by pm.cliente_id;

grant select on saldo_pontos to authenticated;

-- -------------------------------------------------------
-- 7. Coluna limite_cupons_premium no anunciante
-- -------------------------------------------------------
alter table anunciante
  add column if not exists limite_cupons_premium int default 4;

-- Adicionar constraint separadamente (ADD COLUMN IF NOT EXISTS + constraint inline falha se a coluna já existir)
do $$ begin
  alter table anunciante add constraint limite_cupons_premium_range
    check (limite_cupons_premium between 1 and 30);
exception when duplicate_object then null;
end $$;

update anunciante set limite_cupons_premium = 4 where limite_cupons_premium is null;
alter table anunciante alter column limite_cupons_premium set not null;
alter table anunciante alter column limite_cupons_premium set default 4;

-- -------------------------------------------------------
-- 8. Coluna exclusivo_premium no anunciante_produto
-- -------------------------------------------------------
alter table anunciante_produto
  add column if not exists exclusivo_premium boolean not null default false;

-- -------------------------------------------------------
-- 9. Remover constraint unique de cupom que impede
--    múltiplos cupons por loja/mês (necessário para premium)
-- -------------------------------------------------------
do $$
declare
  v_name text;
begin
  -- Buscar unique constraint que inclui mes_ref
  select con.conname into v_name
  from pg_constraint con
  where con.conrelid = 'public.cupom'::regclass
    and con.contype = 'u'
    and exists (
      select 1 from pg_attribute a
      where a.attrelid = con.conrelid and a.attnum = any(con.conkey) and a.attname = 'mes_ref'
    );
  if v_name is not null then
    execute format('alter table public.cupom drop constraint %I', v_name);
  end if;

  -- Buscar unique index que inclui mes_ref (caso tenha sido criado como index)
  select indexname into v_name
  from pg_indexes
  where schemaname = 'public' and tablename = 'cupom'
    and indexdef ilike '%unique%' and indexdef ilike '%mes_ref%';
  if v_name is not null then
    execute format('drop index if exists public.%I', v_name);
  end if;
end $$;

-- -------------------------------------------------------
-- 10. cliente_e_premium(p_cliente_id)
-- -------------------------------------------------------
create or replace function cliente_e_premium(p_cliente_id uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.assinatura
    where cliente_id = p_cliente_id
      and status = 'ativa'
      and vencimento >= now()
  );
$$;

-- -------------------------------------------------------
-- 11. Reescrever emitir_cupom() com suporte a premium
-- -------------------------------------------------------
create or replace function emitir_cupom(p_anunciante_id uuid, p_produto_id uuid default null)
returns cupom
language plpgsql security definer set search_path = '' as $$
declare
  v_cliente public.cliente;
  v_loja public.anunciante;
  v_produto public.anunciante_produto;
  v_desconto int;
  v_mes date := date_trunc('month', now() at time zone 'America/Sao_Paulo')::date;
  v_cupom public.cupom;
  v_premium boolean;
  v_limite int;
  v_count int;
  v_proximo_mes date;
begin
  select * into v_cliente from public.cliente where auth_user_id = auth.uid();
  if not found then
    raise exception 'Cadastro de cliente não encontrado';
  end if;

  select * into v_loja from public.anunciante where id = p_anunciante_id and ativo;
  if not found then
    raise exception 'Loja não encontrada ou inativa';
  end if;
  if v_loja.comunidade_id <> v_cliente.comunidade_id then
    raise exception 'Esta loja é de outra comunidade';
  end if;
  if not exists (select 1 from public.anunciante_pin where anunciante_id = v_loja.id) then
    raise exception 'Loja ainda não habilitada para cupons';
  end if;

  -- Verificar plano do cliente
  v_premium := public.cliente_e_premium(v_cliente.id);
  v_limite := case when v_premium then v_loja.limite_cupons_premium else 1 end;

  -- Desconto padrão da loja
  v_desconto := v_loja.percentual_desconto;

  if p_produto_id is not null then
    select * into v_produto from public.anunciante_produto
     where id = p_produto_id and anunciante_id = v_loja.id and ativo;
    if not found then
      raise exception 'Produto não encontrado ou inativo';
    end if;
    -- Produto exclusivo premium
    if v_produto.exclusivo_premium and not v_premium then
      raise exception 'Este produto é exclusivo para assinantes premium';
    end if;
    if v_produto.percentual_desconto is not null then
      v_desconto := v_produto.percentual_desconto;
    end if;
  end if;

  -- Lock para evitar duplicatas concorrentes
  perform pg_advisory_xact_lock(
    hashtext(v_cliente.id::text || v_loja.id::text || v_mes::text)
  );

  -- Expirar cupons antigos deste cliente/loja/mês
  update public.cupom
  set status = 'expirado'
  where cliente_id = v_cliente.id and anunciante_id = v_loja.id
    and mes_ref = v_mes and status = 'ativo'
    and emitido_em + interval '72 hours' < now();

  -- Se já existe cupom ativo para o mesmo produto, devolver
  select * into v_cupom from public.cupom
  where cliente_id = v_cliente.id and anunciante_id = v_loja.id
    and mes_ref = v_mes and status = 'ativo'
    and coalesce(produto_id, '00000000-0000-0000-0000-000000000000') =
        coalesce(p_produto_id, '00000000-0000-0000-0000-000000000000');
  if found then
    return v_cupom;
  end if;

  -- Contar cupons ativos + validados neste mês para esta loja
  select count(*) into v_count from public.cupom
  where cliente_id = v_cliente.id and anunciante_id = v_loja.id
    and mes_ref = v_mes and status in ('ativo', 'validado');

  if v_count >= v_limite then
    if v_premium then
      v_proximo_mes := (v_mes + interval '1 month')::date;
      raise exception 'Você atingiu o limite de % cupons nesta loja este mês. Novo cupom disponível a partir de %.',
        v_limite, to_char(v_proximo_mes, 'DD/MM/YYYY');
    else
      raise exception 'Você já usou o cupom desta loja neste mês';
    end if;
  end if;

  -- Limpar cupons expirados sem resgate (do mesmo produto, se houver)
  delete from public.cupom
  where cliente_id = v_cliente.id and anunciante_id = v_loja.id
    and mes_ref = v_mes and status = 'expirado'
    and coalesce(produto_id, '00000000-0000-0000-0000-000000000000') =
        coalesce(p_produto_id, '00000000-0000-0000-0000-000000000000')
    and not exists (select 1 from public.resgate where cupom_id = cupom.id);

  insert into public.cupom (cliente_id, anunciante_id, codigo, mes_ref, percentual_desconto, emitido_em,
                             produto_id, produto_nome, produto_preco)
  values (v_cliente.id, v_loja.id,
          upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
          v_mes, v_desconto, now(),
          v_produto.id, v_produto.nome, v_produto.preco);

  select * into v_cupom from public.cupom
  where cliente_id = v_cliente.id and anunciante_id = v_loja.id
    and mes_ref = v_mes and status = 'ativo'
    and coalesce(produto_id, '00000000-0000-0000-0000-000000000000') =
        coalesce(p_produto_id, '00000000-0000-0000-0000-000000000000')
  order by emitido_em desc limit 1;

  return v_cupom;
end $$;

-- -------------------------------------------------------
-- 12. Reescrever resgatar_cupom() com creditação de pontos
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
  v_pontos_por_real numeric;
  v_pontos_ganhos int;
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

  -- Determinar tipo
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

  -- Simulado: plano teste e dentro dos 3 meses
  v_simulado := (
    coalesce(v_plano_anunciante, 'teste') = 'teste'
    and (v_teste_inicio is null or now() < v_teste_inicio + interval '3 months')
  );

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

  -- Creditar pontos
  select (valor)::numeric into v_pontos_por_real
    from public.config_pontos where chave = 'pontos_por_real';
  v_pontos_por_real := coalesce(v_pontos_por_real, 0.5);
  v_pontos_ganhos := floor(v_preco_com_desconto * v_pontos_por_real)::int;

  if v_pontos_ganhos > 0 then
    insert into public.pontos_movimento
      (cliente_id, tipo, quantidade, origem, referencia_id)
    values
      (v_cliente_id, 'credito', v_pontos_ganhos, 'resgate', v_resgate.id);
  end if;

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
    'simulado', v_simulado,
    'pontos_ganhos', v_pontos_ganhos
  );
end $$;

-- -------------------------------------------------------
-- 13. toggle_usar_pontos(p_usar) — cliente liga/desliga
-- -------------------------------------------------------
create or replace function toggle_usar_pontos(p_usar boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_cliente_id uuid;
begin
  select id into v_cliente_id from public.cliente where auth_user_id = auth.uid();
  if not found then
    return jsonb_build_object('ok', false, 'erro', 'Cliente não encontrado');
  end if;

  update public.assinatura
  set usar_pontos = p_usar
  where cliente_id = v_cliente_id and status = 'ativa';

  if not found then
    return jsonb_build_object('ok', false, 'erro', 'Assinatura ativa não encontrada');
  end if;

  return jsonb_build_object('ok', true);
end $$;

grant execute on function toggle_usar_pontos(boolean) to authenticated;

-- -------------------------------------------------------
-- 14. meu_premium() — info do plano e pontos para o cliente
-- -------------------------------------------------------
create or replace function meu_premium()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_cliente_id uuid;
  v_assinatura public.assinatura;
  v_saldo int;
  v_valor_do_ponto numeric;
  v_mensalidade numeric;
  v_nome_moeda text;
  v_ultimo_resgate timestamptz;
  v_meses_exp int;
  v_dias_aviso int;
  v_data_expiracao_pontos timestamptz;
  v_pix_chave text;
  v_pix_nome text;
begin
  select id into v_cliente_id from public.cliente where auth_user_id = auth.uid();
  if not found then
    return jsonb_build_object('ok', false, 'erro', 'Cliente não encontrado');
  end if;

  -- Config
  select (valor)::numeric into v_valor_do_ponto from public.config_pontos where chave = 'valor_do_ponto';
  select (valor)::numeric into v_mensalidade from public.config_premium where chave = 'mensalidade';
  select valor into v_nome_moeda from public.config_pontos where chave = 'nome_da_moeda';
  select (valor)::int into v_meses_exp from public.config_pontos where chave = 'meses_inatividade_para_expirar';
  select (valor)::int into v_dias_aviso from public.config_pontos where chave = 'dias_aviso_expiracao';
  select valor into v_pix_chave from public.config_premium where chave = 'pix_chave';
  select valor into v_pix_nome from public.config_premium where chave = 'pix_nome_recebedor';
  v_valor_do_ponto := coalesce(v_valor_do_ponto, 0.02);
  v_mensalidade := coalesce(v_mensalidade, 9.90);
  v_nome_moeda := coalesce(v_nome_moeda, 'pontos');
  v_meses_exp := coalesce(v_meses_exp, 12);
  v_dias_aviso := coalesce(v_dias_aviso, 30);

  -- Assinatura
  select * into v_assinatura from public.assinatura where cliente_id = v_cliente_id;

  -- Saldo
  select coalesce(sum(quantidade), 0)::int into v_saldo
    from public.pontos_movimento where cliente_id = v_cliente_id;

  -- Último resgate
  select max(criado_em) into v_ultimo_resgate
    from public.resgate where cliente_id = v_cliente_id;

  -- Data de expiração dos pontos
  if v_ultimo_resgate is not null then
    v_data_expiracao_pontos := v_ultimo_resgate + (v_meses_exp || ' months')::interval;
  end if;

  return jsonb_build_object(
    'ok', true,
    'premium', v_assinatura.status = 'ativa' and v_assinatura.vencimento >= now(),
    'assinatura', case when v_assinatura.id is not null then jsonb_build_object(
      'id', v_assinatura.id,
      'status', v_assinatura.status,
      'inicio', v_assinatura.inicio,
      'vencimento', v_assinatura.vencimento,
      'usar_pontos', v_assinatura.usar_pontos,
      'dias_restantes', greatest(0, extract(day from v_assinatura.vencimento - now())::int)
    ) else null end,
    'pontos', jsonb_build_object(
      'saldo', v_saldo,
      'valor_em_reais', round(v_saldo * v_valor_do_ponto, 2),
      'nome_moeda', v_nome_moeda,
      'ultimo_resgate', v_ultimo_resgate,
      'expiracao_pontos', v_data_expiracao_pontos,
      'expiracao_proxima', v_data_expiracao_pontos is not null
        and v_data_expiracao_pontos < now() + (v_dias_aviso || ' days')::interval
        and v_saldo > 0
    ),
    'abatimento_preview', case
      when v_assinatura.usar_pontos and v_saldo > 0 then
        jsonb_build_object(
          'pontos_usados', least(v_saldo, ceil(v_mensalidade / v_valor_do_ponto)::int),
          'abatimento', round(least(v_saldo, ceil(v_mensalidade / v_valor_do_ponto)::int) * v_valor_do_ponto, 2),
          'valor_pix', greatest(0, round(v_mensalidade - least(v_saldo, ceil(v_mensalidade / v_valor_do_ponto)::int) * v_valor_do_ponto, 2))
        )
      else null
    end,
    'mensalidade', v_mensalidade,
    'pix_chave', v_pix_chave,
    'pix_nome_recebedor', v_pix_nome,
    'pix_configurado', coalesce(v_pix_chave, '') <> ''
  );
end $$;

grant execute on function meu_premium() to authenticated;

-- -------------------------------------------------------
-- 15. meus_pontos() — extrato do cliente
-- -------------------------------------------------------
create or replace function meus_pontos(p_limite int default 50, p_offset int default 0)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_cliente_id uuid;
  v_saldo int;
  v_nome_moeda text;
  v_valor_do_ponto numeric;
begin
  select id into v_cliente_id from public.cliente where auth_user_id = auth.uid();
  if not found then
    return jsonb_build_object('ok', false, 'erro', 'Cliente não encontrado');
  end if;

  select coalesce(sum(quantidade), 0)::int into v_saldo
    from public.pontos_movimento where cliente_id = v_cliente_id;

  select valor into v_nome_moeda from public.config_pontos where chave = 'nome_da_moeda';
  select (valor)::numeric into v_valor_do_ponto from public.config_pontos where chave = 'valor_do_ponto';
  v_nome_moeda := coalesce(v_nome_moeda, 'pontos');
  v_valor_do_ponto := coalesce(v_valor_do_ponto, 0.02);

  return jsonb_build_object(
    'ok', true,
    'saldo', v_saldo,
    'valor_em_reais', round(v_saldo * v_valor_do_ponto, 2),
    'nome_moeda', v_nome_moeda,
    'movimentos', (
      select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
      from (
        select pm.id, pm.tipo, pm.quantidade, pm.origem, pm.motivo,
               pm.criado_em
        from public.pontos_movimento pm
        where pm.cliente_id = v_cliente_id
        order by pm.criado_em desc
        limit p_limite offset p_offset
      ) t
    ),
    'total_movimentos', (
      select count(*) from public.pontos_movimento where cliente_id = v_cliente_id
    )
  );
end $$;

grant execute on function meus_pontos(int, int) to authenticated;

-- -------------------------------------------------------
-- 16. admin_simular_renovacao(p_cliente_id)
-- -------------------------------------------------------
create or replace function admin_simular_renovacao(p_cliente_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_assinatura public.assinatura;
  v_saldo int;
  v_mensalidade numeric;
  v_valor_do_ponto numeric;
  v_pontos_max int;
  v_pontos_usados int;
  v_abatimento numeric;
  v_valor_pix numeric;
  v_novo_vencimento timestamptz;
  v_dias int;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  select (valor)::numeric into v_mensalidade from public.config_premium where chave = 'mensalidade';
  select (valor)::numeric into v_valor_do_ponto from public.config_pontos where chave = 'valor_do_ponto';
  select (valor)::int into v_dias from public.config_premium where chave = 'dias_duracao';
  v_mensalidade := coalesce(v_mensalidade, 9.90);
  v_valor_do_ponto := coalesce(v_valor_do_ponto, 0.02);
  v_dias := coalesce(v_dias, 30);

  select * into v_assinatura from public.assinatura where cliente_id = p_cliente_id;

  select coalesce(sum(quantidade), 0)::int into v_saldo
    from public.pontos_movimento where cliente_id = p_cliente_id;

  -- Calcular novo vencimento
  if v_assinatura.id is not null and v_assinatura.vencimento >= now() then
    v_novo_vencimento := v_assinatura.vencimento + (v_dias || ' days')::interval;
  else
    v_novo_vencimento := now() + (v_dias || ' days')::interval;
  end if;

  -- Calcular abatimento
  v_pontos_max := ceil(v_mensalidade / v_valor_do_ponto)::int;
  if coalesce(v_assinatura.usar_pontos, false) and v_saldo > 0 then
    v_pontos_usados := least(v_saldo, v_pontos_max);
    v_abatimento := round(v_pontos_usados * v_valor_do_ponto, 2);
    v_valor_pix := greatest(0, round(v_mensalidade - v_abatimento, 2));
  else
    v_pontos_usados := 0;
    v_abatimento := 0;
    v_valor_pix := v_mensalidade;
  end if;

  return jsonb_build_object(
    'ok', true,
    'cliente_id', p_cliente_id,
    'cliente_nome', (select nome from public.cliente where id = p_cliente_id),
    'saldo_pontos', v_saldo,
    'usar_pontos', coalesce(v_assinatura.usar_pontos, false),
    'pontos_usados', v_pontos_usados,
    'abatimento', v_abatimento,
    'valor_bruto', v_mensalidade,
    'valor_pix', v_valor_pix,
    'vencimento_atual', v_assinatura.vencimento,
    'novo_vencimento', v_novo_vencimento,
    'assinatura_existente', v_assinatura.id is not null
  );
end $$;

grant execute on function admin_simular_renovacao(uuid) to authenticated;

-- -------------------------------------------------------
-- 17. admin_renovar_assinatura(p_cliente_id)
-- -------------------------------------------------------
create or replace function admin_renovar_assinatura(p_cliente_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_assinatura public.assinatura;
  v_saldo int;
  v_mensalidade numeric;
  v_valor_do_ponto numeric;
  v_pontos_max int;
  v_pontos_usados int;
  v_abatimento numeric;
  v_valor_pix numeric;
  v_novo_vencimento timestamptz;
  v_dias int;
  v_assinatura_id uuid;
  v_pagamento_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  if not exists (select 1 from public.cliente where id = p_cliente_id) then
    return jsonb_build_object('ok', false, 'erro', 'Cliente não encontrado');
  end if;

  select (valor)::numeric into v_mensalidade from public.config_premium where chave = 'mensalidade';
  select (valor)::numeric into v_valor_do_ponto from public.config_pontos where chave = 'valor_do_ponto';
  select (valor)::int into v_dias from public.config_premium where chave = 'dias_duracao';
  v_mensalidade := coalesce(v_mensalidade, 9.90);
  v_valor_do_ponto := coalesce(v_valor_do_ponto, 0.02);
  v_dias := coalesce(v_dias, 30);

  select * into v_assinatura from public.assinatura where cliente_id = p_cliente_id for update;

  select coalesce(sum(quantidade), 0)::int into v_saldo
    from public.pontos_movimento where cliente_id = p_cliente_id;

  -- Calcular vencimento
  if v_assinatura.id is not null and v_assinatura.vencimento >= now() then
    v_novo_vencimento := v_assinatura.vencimento + (v_dias || ' days')::interval;
  else
    v_novo_vencimento := now() + (v_dias || ' days')::interval;
  end if;

  -- Calcular abatimento
  v_pontos_max := ceil(v_mensalidade / v_valor_do_ponto)::int;
  if coalesce(v_assinatura.usar_pontos, false) and v_saldo > 0 then
    v_pontos_usados := least(v_saldo, v_pontos_max);
    v_abatimento := round(v_pontos_usados * v_valor_do_ponto, 2);
    v_valor_pix := greatest(0, round(v_mensalidade - v_abatimento, 2));
  else
    v_pontos_usados := 0;
    v_abatimento := 0;
    v_valor_pix := v_mensalidade;
  end if;

  -- Criar ou atualizar assinatura
  if v_assinatura.id is null then
    insert into public.assinatura (cliente_id, plano, status, inicio, vencimento)
    values (p_cliente_id, 'premium', 'ativa', now(), v_novo_vencimento)
    returning id into v_assinatura_id;
  else
    update public.assinatura
    set status = 'ativa',
        vencimento = v_novo_vencimento
    where id = v_assinatura.id;
    v_assinatura_id := v_assinatura.id;
  end if;

  -- Gravar pagamento
  insert into public.assinatura_pagamento
    (assinatura_id, valor_bruto, pontos_usados, abatimento, valor_pix, confirmado_por)
  values
    (v_assinatura_id, v_mensalidade, v_pontos_usados, v_abatimento, v_valor_pix, auth.uid())
  returning id into v_pagamento_id;

  -- Debitar pontos
  if v_pontos_usados > 0 then
    insert into public.pontos_movimento
      (cliente_id, tipo, quantidade, origem, referencia_id)
    values
      (p_cliente_id, 'debito', -v_pontos_usados, 'mensalidade', v_pagamento_id);
  end if;

  return jsonb_build_object(
    'ok', true,
    'assinatura_id', v_assinatura_id,
    'vencimento', v_novo_vencimento,
    'pontos_usados', v_pontos_usados,
    'abatimento', v_abatimento,
    'valor_pix', v_valor_pix
  );
end $$;

grant execute on function admin_renovar_assinatura(uuid) to authenticated;

-- -------------------------------------------------------
-- 18. admin_ajustar_pontos(p_cliente_id, p_quantidade, p_motivo)
-- -------------------------------------------------------
create or replace function admin_ajustar_pontos(p_cliente_id uuid, p_quantidade int, p_motivo text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_novo_saldo int;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  if not exists (select 1 from public.cliente where id = p_cliente_id) then
    return jsonb_build_object('ok', false, 'erro', 'Cliente não encontrado');
  end if;

  if p_motivo is null or trim(p_motivo) = '' then
    return jsonb_build_object('ok', false, 'erro', 'Motivo é obrigatório');
  end if;

  if p_quantidade = 0 then
    return jsonb_build_object('ok', false, 'erro', 'Quantidade não pode ser zero');
  end if;

  insert into public.pontos_movimento
    (cliente_id, tipo, quantidade, origem, motivo)
  values
    (p_cliente_id, 'ajuste', p_quantidade, 'admin', trim(p_motivo));

  select coalesce(sum(quantidade), 0)::int into v_novo_saldo
    from public.pontos_movimento where cliente_id = p_cliente_id;

  return jsonb_build_object('ok', true, 'novo_saldo', v_novo_saldo);
end $$;

grant execute on function admin_ajustar_pontos(uuid, int, text) to authenticated;

-- -------------------------------------------------------
-- 19. admin_assinantes() — painel admin de assinaturas
-- -------------------------------------------------------
create or replace function admin_assinantes()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_result jsonb;
  v_nome_moeda text;
  v_valor_do_ponto numeric;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  select valor into v_nome_moeda from public.config_pontos where chave = 'nome_da_moeda';
  select (valor)::numeric into v_valor_do_ponto from public.config_pontos where chave = 'valor_do_ponto';
  v_nome_moeda := coalesce(v_nome_moeda, 'pontos');
  v_valor_do_ponto := coalesce(v_valor_do_ponto, 0.02);

  v_result := jsonb_build_object(
    'nome_moeda', v_nome_moeda,
    'assinantes', (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.vencimento), '[]'::jsonb)
      from (
        select
          c.id as cliente_id,
          c.nome,
          c.telefone,
          a.status,
          a.vencimento,
          a.usar_pontos,
          extract(day from a.vencimento - now())::int as dias_restantes,
          coalesce(sp.saldo, 0) as saldo_pontos,
          round(coalesce(sp.saldo, 0) * v_valor_do_ponto, 2) as saldo_reais
        from public.assinatura a
        join public.cliente c on c.id = a.cliente_id
        left join public.saldo_pontos sp on sp.cliente_id = c.id
        order by a.vencimento
      ) t
    ),
    'vencendo_7_dias', (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.vencimento), '[]'::jsonb)
      from (
        select
          c.id as cliente_id,
          c.nome,
          c.telefone,
          a.vencimento,
          extract(day from a.vencimento - now())::int as dias_restantes
        from public.assinatura a
        join public.cliente c on c.id = a.cliente_id
        where a.status = 'ativa'
          and a.vencimento between now() and now() + interval '7 days'
        order by a.vencimento
      ) t
    ),
    'numeros_mes', (
      select jsonb_build_object(
        'assinantes_ativos', (
          select count(*) from public.assinatura where status = 'ativa' and vencimento >= now()
        ),
        'receita_assinaturas', (
          select coalesce(sum(ap.valor_pix), 0)
          from public.assinatura_pagamento ap
          where ap.data >= date_trunc('month', now())
        ),
        'total_abatido', (
          select coalesce(sum(ap.abatimento), 0)
          from public.assinatura_pagamento ap
          where ap.data >= date_trunc('month', now())
        ),
        'pontos_emitidos_mes', (
          select coalesce(sum(pm.quantidade), 0)
          from public.pontos_movimento pm
          where pm.tipo = 'credito' and pm.criado_em >= date_trunc('month', now())
        ),
        'pontos_usados_mes', (
          select coalesce(abs(sum(pm.quantidade)), 0)
          from public.pontos_movimento pm
          where pm.tipo = 'debito' and pm.criado_em >= date_trunc('month', now())
        ),
        'pontos_expirados_mes', (
          select coalesce(abs(sum(pm.quantidade)), 0)
          from public.pontos_movimento pm
          where pm.tipo = 'expiracao' and pm.criado_em >= date_trunc('month', now())
        )
      )
    ),
    'saldo_total_pontos', (
      select jsonb_build_object(
        'pontos', coalesce(sum(pm.quantidade), 0),
        'reais', round(coalesce(sum(pm.quantidade), 0) * v_valor_do_ponto, 2)
      )
      from public.pontos_movimento pm
    ),
    'pix_configurado', (
      select coalesce(valor, '') <> '' from public.config_premium where chave = 'pix_chave'
    )
  );

  return v_result;
end $$;

grant execute on function admin_assinantes() to authenticated;

-- -------------------------------------------------------
-- 20. admin_config_premium() — ler/atualizar config
-- -------------------------------------------------------
create or replace function admin_config_premium()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  return (
    select jsonb_object_agg(chave, valor)
    from public.config_premium
  );
end $$;

create or replace function admin_atualizar_config_premium(p_chave text, p_valor text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  if not exists (select 1 from public.config_premium where chave = p_chave) then
    return jsonb_build_object('ok', false, 'erro', 'Chave não encontrada');
  end if;

  update public.config_premium set valor = p_valor where chave = p_chave;
  return jsonb_build_object('ok', true);
end $$;

grant execute on function admin_config_premium() to authenticated;
grant execute on function admin_atualizar_config_premium(text, text) to authenticated;

-- -------------------------------------------------------
-- 21. Funções do anunciante para premium
-- -------------------------------------------------------
create or replace function atualizar_limite_premium(p_anunciante_id uuid, p_limite int)
returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_limite < 1 or p_limite > 30 then
    return jsonb_build_object('ok', false, 'erro', 'Limite deve ser entre 1 e 30');
  end if;

  update public.anunciante
  set limite_cupons_premium = p_limite
  where id = p_anunciante_id and auth_user_id = auth.uid();

  if not found then
    return jsonb_build_object('ok', false, 'erro', 'Anunciante não encontrado');
  end if;

  return jsonb_build_object('ok', true, 'limite', p_limite);
end $$;

create or replace function toggle_exclusivo_premium(p_produto_id uuid, p_exclusivo boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update public.anunciante_produto ap
  set exclusivo_premium = p_exclusivo
  where ap.id = p_produto_id
    and exists (
      select 1 from public.anunciante a
      where a.id = ap.anunciante_id and a.auth_user_id = auth.uid()
    );

  if not found then
    return jsonb_build_object('ok', false, 'erro', 'Produto não encontrado');
  end if;

  return jsonb_build_object('ok', true);
end $$;

grant execute on function atualizar_limite_premium(uuid, int) to authenticated;
grant execute on function toggle_exclusivo_premium(uuid, boolean) to authenticated;

-- -------------------------------------------------------
-- 22. expirar_assinaturas() — rotina diária
-- -------------------------------------------------------
create or replace function expirar_assinaturas()
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_expiradas int;
begin
  update public.assinatura
  set status = 'vencida'
  where status = 'ativa' and vencimento < now();

  get diagnostics v_expiradas = row_count;

  return jsonb_build_object('expiradas', v_expiradas);
end $$;

-- -------------------------------------------------------
-- 23. expirar_pontos() — rotina diária
-- -------------------------------------------------------
create or replace function expirar_pontos()
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_meses int;
  v_expirados int := 0;
  r record;
begin
  select (valor)::int into v_meses from public.config_pontos
    where chave = 'meses_inatividade_para_expirar';
  v_meses := coalesce(v_meses, 12);

  for r in
    select
      c.id as cliente_id,
      coalesce(sp.saldo, 0) as saldo,
      (select max(re.criado_em) from public.resgate re where re.cliente_id = c.id) as ultimo_resgate
    from public.cliente c
    left join public.saldo_pontos sp on sp.cliente_id = c.id
    where coalesce(sp.saldo, 0) > 0
  loop
    if r.ultimo_resgate is not null
       and r.ultimo_resgate + (v_meses || ' months')::interval < now() then
      insert into public.pontos_movimento
        (cliente_id, tipo, quantidade, origem, motivo)
      values
        (r.cliente_id, 'expiracao', -r.saldo, 'expiracao',
         'Inatividade de ' || v_meses || ' meses sem resgate');
      v_expirados := v_expirados + 1;
    end if;
  end loop;

  return jsonb_build_object('clientes_expirados', v_expirados);
end $$;

grant execute on function expirar_assinaturas() to authenticated;
grant execute on function expirar_pontos() to authenticated;
grant execute on function cliente_e_premium(uuid) to authenticated;

-- -------------------------------------------------------
-- 24. Grants e reload
-- -------------------------------------------------------
grant select on config_pontos to authenticated;
grant select on config_premium to authenticated;

notify pgrst, 'reload schema';
```

Confirme que rodou sem erro. Se der erro de constraint (unique index no cupom), rode:
```sql
select indexname, indexdef from pg_indexes
where schemaname = 'public' and tablename = 'cupom'
  and indexdef ilike '%unique%';
```
E me diga o que apareceu.
