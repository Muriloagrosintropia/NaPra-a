# Prompt para Claude no Chrome — Bloco 5: Programa de Agrofloresta

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute **tudo de uma vez**:

```sql
-- =============================================================
-- BLOCO 5: Programa "Cada compra, uma muda"
-- R$500 em descontos acumulados = 1 muda garantida (R$15/muda)
-- =============================================================

-- -------------------------------------------------------
-- 1. Configuração do programa
-- -------------------------------------------------------
create table if not exists config_agrofloresta (
  chave text primary key,
  valor text not null
);
alter table config_agrofloresta enable row level security;

insert into config_agrofloresta (chave, valor) values
  ('desconto_por_muda', '500.00'),
  ('custo_por_muda', '15.00'),
  ('parceiro', 'Fazenda Kaypora'),
  ('programa_ativo', 'true')
on conflict (chave) do nothing;

grant select on config_agrofloresta to authenticated;
grant select on config_agrofloresta to anon;

-- -------------------------------------------------------
-- 2. Estado global do programa (1 linha)
-- -------------------------------------------------------
create table if not exists agrofloresta_estado (
  id int primary key default 1 check (id = 1),
  saldo_desconto_acumulado numeric(12,2) not null default 0,
  total_desconto_contado numeric(12,2) not null default 0
);
alter table agrofloresta_estado enable row level security;

insert into agrofloresta_estado (id) values (1) on conflict do nothing;

-- Nenhuma policy = ninguém acessa diretamente. Só via security definer.

-- -------------------------------------------------------
-- 3. Coluna conta_para_mudas no resgate
-- -------------------------------------------------------
alter table resgate
  add column if not exists conta_para_mudas boolean;

-- Backfill: resgates não simulados contam para mudas
update resgate set conta_para_mudas = not coalesce(simulado, false)
where conta_para_mudas is null;

alter table resgate alter column conta_para_mudas set default false;

-- -------------------------------------------------------
-- 4. Tabela muda_garantida
-- -------------------------------------------------------
create table if not exists muda_garantida (
  id uuid primary key default gen_random_uuid(),
  data timestamptz not null default now(),
  resgate_id uuid references resgate(id),
  valor_por_muda_na_epoca numeric(10,2) not null,
  custo_por_muda_na_epoca numeric(10,2) not null,
  status text not null default 'pendente' check (status in ('pendente', 'plantada', 'cancelada')),
  plantio_id uuid,
  criado_em timestamptz not null default now()
);
alter table muda_garantida enable row level security;

create policy "muda_leitura_publica" on muda_garantida
  for select using (true);

-- -------------------------------------------------------
-- 5. Tabela plantio
-- -------------------------------------------------------
create table if not exists plantio (
  id uuid primary key default gen_random_uuid(),
  data date not null,
  local text not null,
  parceiro text,
  quantidade_mudas int not null default 0,
  custo_total numeric(10,2) not null default 0,
  latitude numeric(10,7),
  longitude numeric(10,7),
  observacoes text,
  link_relatorio text,
  criado_por uuid references auth.users(id),
  criado_em timestamptz not null default now()
);
alter table plantio enable row level security;

create policy "plantio_leitura_publica" on plantio
  for select using (true);

-- -------------------------------------------------------
-- 6. Tabela plantio_foto
-- -------------------------------------------------------
create table if not exists plantio_foto (
  id uuid primary key default gen_random_uuid(),
  plantio_id uuid not null references plantio(id) on delete cascade,
  caminho text not null,
  legenda text,
  criado_em timestamptz not null default now()
);
alter table plantio_foto enable row level security;

create policy "foto_leitura_publica" on plantio_foto
  for select using (true);

-- -------------------------------------------------------
-- 7. Storage bucket 'plantios' (público leitura, admin escrita)
-- -------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('plantios', 'plantios', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- -------------------------------------------------------
-- 8. Reescrever resgatar_cupom() com lógica de agrofloresta
--    (já inclui pontos do Bloco 4)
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
  v_conta_mudas boolean;
  v_desconto_por_muda numeric;
  v_custo_por_muda numeric;
  v_estado public.agrofloresta_estado;
  v_mudas_geradas int := 0;
  v_programa_ativo boolean;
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

  -- Conta para mudas? Só resgates não simulados
  v_conta_mudas := not v_simulado;

  -- Inserir resgate
  insert into public.resgate
    (cupom_id, cliente_id, anunciante_id, valor_informado, produto,
     desconto_calculado, cliente_novo, tipo, faixa, valor_cobranca,
     valor_desconto, simulado, conta_para_mudas)
  values
    (v_cupom.id, v_cliente_id, v_cupom.anunciante_id, v_preco_original,
     v_cupom.produto_nome, v_valor_desconto,
     v_tipo = 'lead_convertido',
     v_tipo, v_faixa_ordem, v_valor_cobranca,
     v_valor_desconto, v_simulado, v_conta_mudas)
  returning * into v_resgate;

  update public.cupom set status = 'validado' where id = v_cupom.id;

  -- Creditar pontos (Bloco 4)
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

  -- Lógica de agrofloresta (Bloco 5)
  select (valor)::boolean into v_programa_ativo
    from public.config_agrofloresta where chave = 'programa_ativo';

  if coalesce(v_programa_ativo, false) and v_conta_mudas and v_valor_desconto > 0 then
    select (valor)::numeric into v_desconto_por_muda
      from public.config_agrofloresta where chave = 'desconto_por_muda';
    select (valor)::numeric into v_custo_por_muda
      from public.config_agrofloresta where chave = 'custo_por_muda';
    v_desconto_por_muda := coalesce(v_desconto_por_muda, 500.00);
    v_custo_por_muda := coalesce(v_custo_por_muda, 15.00);

    -- Lock na linha do estado para evitar race condition
    select * into v_estado from public.agrofloresta_estado where id = 1 for update;

    -- Acumular desconto
    v_estado.saldo_desconto_acumulado := v_estado.saldo_desconto_acumulado + v_valor_desconto;
    v_estado.total_desconto_contado := v_estado.total_desconto_contado + v_valor_desconto;

    -- Gerar mudas enquanto o saldo permitir
    while v_estado.saldo_desconto_acumulado >= v_desconto_por_muda loop
      insert into public.muda_garantida
        (resgate_id, valor_por_muda_na_epoca, custo_por_muda_na_epoca, status)
      values
        (v_resgate.id, v_desconto_por_muda, v_custo_por_muda, 'pendente');
      v_estado.saldo_desconto_acumulado := v_estado.saldo_desconto_acumulado - v_desconto_por_muda;
      v_mudas_geradas := v_mudas_geradas + 1;
    end loop;

    update public.agrofloresta_estado
    set saldo_desconto_acumulado = v_estado.saldo_desconto_acumulado,
        total_desconto_contado = v_estado.total_desconto_contado
    where id = 1;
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
    'pontos_ganhos', v_pontos_ganhos,
    'mudas_geradas', v_mudas_geradas
  );
end $$;

-- -------------------------------------------------------
-- 9. Backfill: processar resgates existentes na ordem
-- -------------------------------------------------------
do $$
declare
  r record;
  v_desconto_por_muda numeric;
  v_custo_por_muda numeric;
  v_saldo numeric := 0;
  v_total numeric := 0;
begin
  select (valor)::numeric into v_desconto_por_muda
    from public.config_agrofloresta where chave = 'desconto_por_muda';
  select (valor)::numeric into v_custo_por_muda
    from public.config_agrofloresta where chave = 'custo_por_muda';
  v_desconto_por_muda := coalesce(v_desconto_por_muda, 500.00);
  v_custo_por_muda := coalesce(v_custo_por_muda, 15.00);

  for r in
    select id, valor_desconto
    from public.resgate
    where conta_para_mudas = true
      and coalesce(valor_desconto, 0) > 0
    order by criado_em asc
  loop
    v_saldo := v_saldo + r.valor_desconto;
    v_total := v_total + r.valor_desconto;

    while v_saldo >= v_desconto_por_muda loop
      insert into public.muda_garantida
        (resgate_id, valor_por_muda_na_epoca, custo_por_muda_na_epoca, status)
      values
        (r.id, v_desconto_por_muda, v_custo_por_muda, 'pendente');
      v_saldo := v_saldo - v_desconto_por_muda;
    end loop;
  end loop;

  update public.agrofloresta_estado
  set saldo_desconto_acumulado = v_saldo,
      total_desconto_contado = v_total
  where id = 1;
end $$;

-- -------------------------------------------------------
-- 10. agrofloresta_resumo() — contadores públicos
-- -------------------------------------------------------
create or replace function agrofloresta_resumo()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_desconto_por_muda numeric;
  v_estado public.agrofloresta_estado;
begin
  select (valor)::numeric into v_desconto_por_muda
    from public.config_agrofloresta where chave = 'desconto_por_muda';
  v_desconto_por_muda := coalesce(v_desconto_por_muda, 500.00);

  select * into v_estado from public.agrofloresta_estado where id = 1;

  return jsonb_build_object(
    'total_descontos', coalesce(v_estado.total_desconto_contado, 0),
    'mudas_garantidas', (select count(*) from public.muda_garantida where status in ('pendente', 'plantada')),
    'mudas_plantadas', (select count(*) from public.muda_garantida where status = 'plantada'),
    'mudas_a_plantar', (select count(*) from public.muda_garantida where status = 'pendente'),
    'falta_para_proxima', greatest(0, round(v_desconto_por_muda - coalesce(v_estado.saldo_desconto_acumulado, 0), 2)),
    'progresso_proxima', round(coalesce(v_estado.saldo_desconto_acumulado, 0) / v_desconto_por_muda * 100, 1),
    'numero_plantios', (select count(*) from public.plantio),
    'parceiro', (select valor from public.config_agrofloresta where chave = 'parceiro'),
    'desconto_por_muda', v_desconto_por_muda
  );
end $$;

grant execute on function agrofloresta_resumo() to authenticated;
grant execute on function agrofloresta_resumo() to anon;

-- -------------------------------------------------------
-- 11. admin_registrar_plantio(...)
-- -------------------------------------------------------
create or replace function admin_registrar_plantio(
  p_data date,
  p_local text,
  p_parceiro text default null,
  p_quantidade int default 0,
  p_latitude numeric default null,
  p_longitude numeric default null,
  p_observacoes text default null,
  p_link_relatorio text default null
)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_plantio_id uuid;
  v_custo_por_muda numeric;
  v_pendentes int;
  v_vinculadas int;
  v_aviso text;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  select (valor)::numeric into v_custo_por_muda
    from public.config_agrofloresta where chave = 'custo_por_muda';
  v_custo_por_muda := coalesce(v_custo_por_muda, 15.00);

  insert into public.plantio
    (data, local, parceiro, quantidade_mudas, custo_total, latitude, longitude, observacoes, link_relatorio, criado_por)
  values
    (p_data, p_local, p_parceiro, p_quantidade, p_quantidade * v_custo_por_muda,
     p_latitude, p_longitude, p_observacoes, p_link_relatorio, auth.uid())
  returning id into v_plantio_id;

  -- Vincular mudas pendentes ao plantio
  select count(*) into v_pendentes from public.muda_garantida where status = 'pendente';

  if p_quantidade > 0 then
    with mudas_a_vincular as (
      select id from public.muda_garantida
      where status = 'pendente'
      order by criado_em
      limit p_quantidade
    )
    update public.muda_garantida mg
    set status = 'plantada', plantio_id = v_plantio_id
    from mudas_a_vincular mv
    where mg.id = mv.id;

    get diagnostics v_vinculadas = row_count;
  else
    v_vinculadas := 0;
  end if;

  v_aviso := null;
  if p_quantidade > v_pendentes then
    v_aviso := format('Atenção: plantou %s mudas mas só havia %s pendentes. %s extras não estão vinculadas ao programa.',
      p_quantidade, v_pendentes, p_quantidade - v_pendentes);
  end if;

  return jsonb_build_object(
    'ok', true,
    'plantio_id', v_plantio_id,
    'mudas_vinculadas', v_vinculadas,
    'custo_total', p_quantidade * v_custo_por_muda,
    'aviso', v_aviso
  );
end $$;

grant execute on function admin_registrar_plantio(date, text, text, int, numeric, numeric, text, text) to authenticated;

-- -------------------------------------------------------
-- 12. admin_plantios() — listar plantios com fotos
-- -------------------------------------------------------
create or replace function admin_plantios()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  return jsonb_build_object(
    'ok', true,
    'plantios', (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.data desc), '[]'::jsonb)
      from (
        select
          p.id, p.data, p.local, p.parceiro, p.quantidade_mudas, p.custo_total,
          p.latitude, p.longitude, p.observacoes, p.link_relatorio, p.criado_em,
          (select coalesce(jsonb_agg(jsonb_build_object(
            'id', pf.id, 'caminho', pf.caminho, 'legenda', pf.legenda
          )), '[]'::jsonb) from public.plantio_foto pf where pf.plantio_id = p.id) as fotos
        from public.plantio p
      ) t
    ),
    'totais', jsonb_build_object(
      'total_plantios', (select count(*) from public.plantio),
      'total_mudas_plantadas', (select coalesce(sum(quantidade_mudas), 0) from public.plantio),
      'custo_total', (select coalesce(sum(custo_total), 0) from public.plantio),
      'mudas_pendentes', (select count(*) from public.muda_garantida where status = 'pendente')
    )
  );
end $$;

grant execute on function admin_plantios() to authenticated;

-- -------------------------------------------------------
-- 13. admin_ajustar_conta_mudas() — toggle em resgate
-- -------------------------------------------------------
create or replace function admin_toggle_conta_mudas(p_resgate_id uuid, p_conta boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  update public.resgate set conta_para_mudas = p_conta where id = p_resgate_id;
  if not found then
    return jsonb_build_object('ok', false, 'erro', 'Resgate não encontrado');
  end if;

  return jsonb_build_object('ok', true);
end $$;

grant execute on function admin_toggle_conta_mudas(uuid, boolean) to authenticated;

-- -------------------------------------------------------
-- 14. admin_config_agrofloresta() — ler/atualizar config
-- -------------------------------------------------------
create or replace function admin_config_agrofloresta()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;
  return (select jsonb_object_agg(chave, valor) from public.config_agrofloresta);
end $$;

create or replace function admin_atualizar_config_agrofloresta(p_chave text, p_valor text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;
  if not exists (select 1 from public.config_agrofloresta where chave = p_chave) then
    return jsonb_build_object('ok', false, 'erro', 'Chave não encontrada');
  end if;
  update public.config_agrofloresta set valor = p_valor where chave = p_chave;
  return jsonb_build_object('ok', true);
end $$;

grant execute on function admin_config_agrofloresta() to authenticated;
grant execute on function admin_atualizar_config_agrofloresta(text, text) to authenticated;

-- -------------------------------------------------------
-- 15. admin_cancelar_muda()
-- -------------------------------------------------------
create or replace function admin_cancelar_muda(p_muda_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  update public.muda_garantida
  set status = 'cancelada'
  where id = p_muda_id and status = 'pendente';

  if not found then
    return jsonb_build_object('ok', false, 'erro', 'Muda não encontrada ou já plantada');
  end if;

  return jsonb_build_object('ok', true);
end $$;

grant execute on function admin_cancelar_muda(uuid) to authenticated;

-- -------------------------------------------------------
-- 16. Grants e reload
-- -------------------------------------------------------
grant select on plantio to anon;
grant select on plantio to authenticated;
grant select on plantio_foto to anon;
grant select on plantio_foto to authenticated;
grant select on muda_garantida to anon;
grant select on muda_garantida to authenticated;

notify pgrst, 'reload schema';
```

Confirme que rodou sem erro. Se der problema na coluna `conta_para_mudas` (já existir ou conflito de tipo), me avise.

**Observação sobre a resgatar_cupom:** esta versão substitui a do Bloco 4, adicionando a lógica de agrofloresta (acúmulo de desconto e geração de mudas) após a creditação de pontos. Tudo na mesma transação.
