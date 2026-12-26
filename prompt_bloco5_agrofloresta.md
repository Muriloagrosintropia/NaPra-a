# Bloco 5 — Programa de Agrofloresta (SQL para rodar no Supabase)

> **Contexto:** o NaPraça já tem premium, pontos, cobrança por desempenho e destaques.
> Este bloco cria o programa "Cada compra, uma muda": a cada N resgates válidos,
> o sistema gera automaticamente uma muda de árvore que será plantada pela comunidade.
>
> **Regras de segurança:** todas as funções são `security definer`, usam
> `set search_path = ''` e qualificam tudo com `public.`.
> Nunca enfraquecer RLS existente. Usar `extensions.crypt()` para PIN.
> Usar `to_jsonb()` (não `row_to_jsonb()`).

```sql
-- =======================================================
-- BLOCO 5 — PROGRAMA DE AGROFLORESTA
-- =======================================================

-- -------------------------------------------------------
-- 1. Tabela config_agrofloresta (parametrizável)
-- -------------------------------------------------------
create table if not exists public.config_agrofloresta (
  chave text primary key,
  valor text not null,
  descricao text
);

insert into public.config_agrofloresta (chave, valor, descricao) values
  ('resgates_por_muda', '10', 'Quantos resgates válidos geram 1 muda'),
  ('meta_anual', '1000', 'Meta de mudas por ano'),
  ('especie_padrao', 'Nativa da Mata Atlântica', 'Espécie padrão quando não especificada'),
  ('programa_ativo', 'true', 'Se o programa está ativo')
on conflict (chave) do nothing;

alter table public.config_agrofloresta enable row level security;

drop policy if exists "admin_config_agrofloresta" on public.config_agrofloresta;
create policy "admin_config_agrofloresta" on public.config_agrofloresta
  for all using (
    exists (select 1 from public.cliente where auth_user_id = auth.uid() and papel = 'admin')
  );

drop policy if exists "leitura_config_agrofloresta" on public.config_agrofloresta;
create policy "leitura_config_agrofloresta" on public.config_agrofloresta
  for select using (true);

-- -------------------------------------------------------
-- 2. Coluna conta_para_mudas no resgate
-- -------------------------------------------------------
alter table public.resgate
  add column if not exists conta_para_mudas boolean not null default true;

comment on column public.resgate.conta_para_mudas is
  'Admin pode desmarcar para excluir resgate da contagem de mudas (ex: fraude)';

-- -------------------------------------------------------
-- 3. Tabela muda — cada muda gerada pelo programa
-- -------------------------------------------------------
create table if not exists public.muda (
  id uuid primary key default gen_random_uuid(),
  numero serial,
  resgate_gerador_id uuid references public.resgate(id),
  especie text not null default 'Nativa da Mata Atlântica',
  status text not null default 'pendente'
    check (status in ('pendente', 'plantada', 'cancelada')),
  plantio_id uuid,
  criado_em timestamptz not null default now()
);

create index if not exists idx_muda_status on public.muda(status);
create index if not exists idx_muda_plantio on public.muda(plantio_id);

alter table public.muda enable row level security;

drop policy if exists "leitura_muda" on public.muda;
create policy "leitura_muda" on public.muda
  for select using (true);

drop policy if exists "admin_muda" on public.muda;
create policy "admin_muda" on public.muda
  for all using (
    exists (select 1 from public.cliente where auth_user_id = auth.uid() and papel = 'admin')
  );

-- -------------------------------------------------------
-- 4. Tabela plantio — evento de plantio (mutirão)
-- -------------------------------------------------------
create table if not exists public.plantio (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  data_plantio date not null,
  local text,
  descricao text,
  foto_url text,
  mudas_plantadas int not null default 0,
  responsavel text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

alter table public.plantio enable row level security;

drop policy if exists "leitura_plantio" on public.plantio;
create policy "leitura_plantio" on public.plantio
  for select using (true);

drop policy if exists "admin_plantio" on public.plantio;
create policy "admin_plantio" on public.plantio
  for all using (
    exists (select 1 from public.cliente where auth_user_id = auth.uid() and papel = 'admin')
  );

-- FK de muda.plantio_id para plantio
alter table public.muda
  add constraint fk_muda_plantio foreign key (plantio_id) references public.plantio(id);

-- -------------------------------------------------------
-- 5. View contadores_agrofloresta (pública)
-- -------------------------------------------------------
create or replace view public.contadores_agrofloresta as
select
  (select count(*) from public.muda where status in ('pendente','plantada')) as total_mudas,
  (select count(*) from public.muda where status = 'plantada') as mudas_plantadas,
  (select count(*) from public.muda where status = 'pendente') as mudas_pendentes,
  (select count(*) from public.plantio) as total_plantios,
  (select coalesce(sum(mudas_plantadas),0) from public.plantio) as arvores_no_chao,
  (select valor::int from public.config_agrofloresta where chave = 'meta_anual') as meta_anual,
  (select count(*) from public.resgate where conta_para_mudas = true) as resgates_contabilizados,
  (select valor::int from public.config_agrofloresta where chave = 'resgates_por_muda') as resgates_por_muda;

grant select on public.contadores_agrofloresta to anon, authenticated;

-- -------------------------------------------------------
-- 6. Função gerar_mudas() — chamada internamente após resgate
--    Verifica se há mudas a gerar com base na contagem total
-- -------------------------------------------------------
create or replace function public.gerar_mudas_se_necessario()
returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_resgates_por_muda int;
  v_total_resgates bigint;
  v_total_mudas bigint;
  v_mudas_devidas int;
  v_novas int := 0;
  v_especie text;
  v_ativo boolean;
begin
  -- Verificar se programa está ativo
  select (valor = 'true') into v_ativo
    from public.config_agrofloresta where chave = 'programa_ativo';
  if not coalesce(v_ativo, false) then
    return 0;
  end if;

  select coalesce(valor::int, 10) into v_resgates_por_muda
    from public.config_agrofloresta where chave = 'resgates_por_muda';

  select coalesce(valor, 'Nativa da Mata Atlântica') into v_especie
    from public.config_agrofloresta where chave = 'especie_padrao';

  select count(*) into v_total_resgates
    from public.resgate where conta_para_mudas = true;

  select count(*) into v_total_mudas
    from public.muda where status in ('pendente', 'plantada');

  v_mudas_devidas := (v_total_resgates / v_resgates_por_muda) - v_total_mudas;

  while v_novas < v_mudas_devidas loop
    insert into public.muda (especie) values (v_especie);
    v_novas := v_novas + 1;
  end loop;

  return v_novas;
end $$;

-- -------------------------------------------------------
-- 7. Reescrever resgatar_cupom() — adiciona lógica de agrofloresta
--    Depois do crédito de pontos, chama gerar_mudas_se_necessario()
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
  v_mudas_geradas int;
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

  -- Inserir resgate (com conta_para_mudas = true por padrão)
  insert into public.resgate
    (cupom_id, cliente_id, anunciante_id, valor_informado, produto,
     desconto_calculado, cliente_novo, tipo, faixa, valor_cobranca,
     valor_desconto, simulado, conta_para_mudas)
  values
    (v_cupom.id, v_cliente_id, v_cupom.anunciante_id, v_preco_original,
     v_cupom.produto_nome, v_valor_desconto,
     v_tipo = 'lead_convertido',
     v_tipo, v_faixa_ordem, v_valor_cobranca,
     v_valor_desconto, v_simulado, true)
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

  -- Gerar mudas se necessário (programa de agrofloresta)
  v_mudas_geradas := public.gerar_mudas_se_necessario();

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
-- 8. admin_toggle_conta_mudas(p_resgate_id, p_valor)
--    Admin marca/desmarca resgate na contagem de mudas
-- -------------------------------------------------------
create or replace function admin_toggle_conta_mudas(p_resgate_id uuid, p_valor boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_admin boolean;
begin
  select (papel = 'admin') into v_admin from public.cliente where auth_user_id = auth.uid();
  if not coalesce(v_admin, false) then
    return jsonb_build_object('ok', false, 'erro', 'Apenas admin');
  end if;

  update public.resgate set conta_para_mudas = p_valor where id = p_resgate_id;
  if not found then
    return jsonb_build_object('ok', false, 'erro', 'Resgate não encontrado');
  end if;

  -- Recalcular mudas
  perform public.gerar_mudas_se_necessario();

  return jsonb_build_object('ok', true);
end $$;

grant execute on function admin_toggle_conta_mudas(uuid, boolean) to authenticated;

-- -------------------------------------------------------
-- 9. admin_criar_plantio(p_nome, p_data, p_local, p_descricao, p_responsavel)
-- -------------------------------------------------------
create or replace function admin_criar_plantio(
  p_nome text,
  p_data date,
  p_local text default null,
  p_descricao text default null,
  p_responsavel text default null
)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_admin boolean;
  v_plantio public.plantio;
begin
  select (papel = 'admin') into v_admin from public.cliente where auth_user_id = auth.uid();
  if not coalesce(v_admin, false) then
    return jsonb_build_object('ok', false, 'erro', 'Apenas admin');
  end if;

  insert into public.plantio (nome, data_plantio, local, descricao, responsavel)
  values (p_nome, p_data, p_local, p_descricao, p_responsavel)
  returning * into v_plantio;

  return jsonb_build_object('ok', true, 'plantio', to_jsonb(v_plantio));
end $$;

grant execute on function admin_criar_plantio(text, date, text, text, text) to authenticated;

-- -------------------------------------------------------
-- 10. admin_registrar_plantio(p_plantio_id, p_quantidade)
--     Vincula N mudas pendentes ao plantio e atualiza contadores
-- -------------------------------------------------------
create or replace function admin_registrar_plantio(p_plantio_id uuid, p_quantidade int)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_admin boolean;
  v_plantadas int;
begin
  select (papel = 'admin') into v_admin from public.cliente where auth_user_id = auth.uid();
  if not coalesce(v_admin, false) then
    return jsonb_build_object('ok', false, 'erro', 'Apenas admin');
  end if;

  if p_quantidade <= 0 then
    return jsonb_build_object('ok', false, 'erro', 'Quantidade deve ser positiva');
  end if;

  -- Verificar plantio existe
  if not exists (select 1 from public.plantio where id = p_plantio_id) then
    return jsonb_build_object('ok', false, 'erro', 'Plantio não encontrado');
  end if;

  -- Vincular mudas pendentes ao plantio (as mais antigas primeiro)
  with mudas_a_plantar as (
    select id from public.muda
    where status = 'pendente' and plantio_id is null
    order by criado_em
    limit p_quantidade
    for update
  )
  update public.muda
  set status = 'plantada', plantio_id = p_plantio_id
  where id in (select id from mudas_a_plantar);

  get diagnostics v_plantadas = row_count;

  -- Atualizar contador no plantio
  update public.plantio
  set mudas_plantadas = mudas_plantadas + v_plantadas,
      atualizado_em = now()
  where id = p_plantio_id;

  return jsonb_build_object(
    'ok', true,
    'mudas_plantadas', v_plantadas,
    'solicitadas', p_quantidade
  );
end $$;

grant execute on function admin_registrar_plantio(uuid, int) to authenticated;

-- -------------------------------------------------------
-- 11. admin_atualizar_plantio(p_id, p_dados)
--     Atualizar dados do plantio (nome, local, descrição, foto, responsável)
-- -------------------------------------------------------
create or replace function admin_atualizar_plantio(p_id uuid, p_dados jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_admin boolean;
  v_plantio public.plantio;
begin
  select (papel = 'admin') into v_admin from public.cliente where auth_user_id = auth.uid();
  if not coalesce(v_admin, false) then
    return jsonb_build_object('ok', false, 'erro', 'Apenas admin');
  end if;

  update public.plantio set
    nome = coalesce(p_dados->>'nome', nome),
    data_plantio = coalesce((p_dados->>'data_plantio')::date, data_plantio),
    local = coalesce(p_dados->>'local', local),
    descricao = coalesce(p_dados->>'descricao', descricao),
    foto_url = coalesce(p_dados->>'foto_url', foto_url),
    responsavel = coalesce(p_dados->>'responsavel', responsavel),
    atualizado_em = now()
  where id = p_id
  returning * into v_plantio;

  if not found then
    return jsonb_build_object('ok', false, 'erro', 'Plantio não encontrado');
  end if;

  return jsonb_build_object('ok', true, 'plantio', to_jsonb(v_plantio));
end $$;

grant execute on function admin_atualizar_plantio(uuid, jsonb) to authenticated;

-- -------------------------------------------------------
-- 12. admin_config_agrofloresta() — ler configuração
-- -------------------------------------------------------
create or replace function admin_config_agrofloresta()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_admin boolean;
  v_config jsonb;
begin
  select (papel = 'admin') into v_admin from public.cliente where auth_user_id = auth.uid();
  if not coalesce(v_admin, false) then
    return jsonb_build_object('ok', false, 'erro', 'Apenas admin');
  end if;

  select jsonb_object_agg(chave, valor) into v_config
    from public.config_agrofloresta;

  return jsonb_build_object('ok', true, 'config', v_config);
end $$;

grant execute on function admin_config_agrofloresta() to authenticated;

-- -------------------------------------------------------
-- 13. admin_atualizar_config_agrofloresta(p_chave, p_valor)
-- -------------------------------------------------------
create or replace function admin_atualizar_config_agrofloresta(p_chave text, p_valor text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_admin boolean;
begin
  select (papel = 'admin') into v_admin from public.cliente where auth_user_id = auth.uid();
  if not coalesce(v_admin, false) then
    return jsonb_build_object('ok', false, 'erro', 'Apenas admin');
  end if;

  update public.config_agrofloresta set valor = p_valor where chave = p_chave;
  if not found then
    return jsonb_build_object('ok', false, 'erro', 'Chave não encontrada');
  end if;

  return jsonb_build_object('ok', true);
end $$;

grant execute on function admin_atualizar_config_agrofloresta(text, text) to authenticated;

-- -------------------------------------------------------
-- 14. admin_plantios() — listar todos os plantios com contadores
-- -------------------------------------------------------
create or replace function admin_plantios()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_admin boolean;
  v_result jsonb;
begin
  select (papel = 'admin') into v_admin from public.cliente where auth_user_id = auth.uid();
  if not coalesce(v_admin, false) then
    return jsonb_build_object('ok', false, 'erro', 'Apenas admin');
  end if;

  select coalesce(jsonb_agg(to_jsonb(p) order by p.data_plantio desc), '[]'::jsonb)
  into v_result
  from public.plantio p;

  return jsonb_build_object('ok', true, 'plantios', v_result);
end $$;

grant execute on function admin_plantios() to authenticated;

-- -------------------------------------------------------
-- 15. admin_mudas(p_status) — listar mudas filtradas por status
-- -------------------------------------------------------
create or replace function admin_mudas(p_status text default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_admin boolean;
  v_result jsonb;
begin
  select (papel = 'admin') into v_admin from public.cliente where auth_user_id = auth.uid();
  if not coalesce(v_admin, false) then
    return jsonb_build_object('ok', false, 'erro', 'Apenas admin');
  end if;

  select coalesce(jsonb_agg(to_jsonb(m) order by m.criado_em desc), '[]'::jsonb)
  into v_result
  from public.muda m
  where (p_status is null or m.status = p_status);

  return jsonb_build_object('ok', true, 'mudas', v_result);
end $$;

grant execute on function admin_mudas(text) to authenticated;

-- -------------------------------------------------------
-- 16. contadores_agrofloresta_publico() — para uso anônimo (landing)
-- -------------------------------------------------------
create or replace function contadores_agrofloresta_publico()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_total_mudas bigint;
  v_plantadas bigint;
  v_pendentes bigint;
  v_total_plantios bigint;
  v_meta int;
  v_resgates bigint;
  v_por_muda int;
begin
  select count(*) into v_total_mudas from public.muda where status in ('pendente','plantada');
  select count(*) into v_plantadas from public.muda where status = 'plantada';
  v_pendentes := v_total_mudas - v_plantadas;
  select count(*) into v_total_plantios from public.plantio;
  select valor::int into v_meta from public.config_agrofloresta where chave = 'meta_anual';
  select count(*) into v_resgates from public.resgate where conta_para_mudas = true;
  select valor::int into v_por_muda from public.config_agrofloresta where chave = 'resgates_por_muda';

  return jsonb_build_object(
    'ok', true,
    'total_mudas', v_total_mudas,
    'mudas_plantadas', v_plantadas,
    'mudas_pendentes', v_pendentes,
    'total_plantios', v_total_plantios,
    'meta_anual', coalesce(v_meta, 1000),
    'resgates_contabilizados', v_resgates,
    'resgates_por_muda', coalesce(v_por_muda, 10),
    'progresso_proxima_muda', v_resgates % coalesce(v_por_muda, 10)
  );
end $$;

grant execute on function contadores_agrofloresta_publico() to anon, authenticated;

-- -------------------------------------------------------
-- 17. admin_cancelar_muda(p_muda_id, p_motivo)
-- -------------------------------------------------------
create or replace function admin_cancelar_muda(p_muda_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_admin boolean;
begin
  select (papel = 'admin') into v_admin from public.cliente where auth_user_id = auth.uid();
  if not coalesce(v_admin, false) then
    return jsonb_build_object('ok', false, 'erro', 'Apenas admin');
  end if;

  update public.muda set status = 'cancelada'
  where id = p_muda_id and status = 'pendente';

  if not found then
    return jsonb_build_object('ok', false, 'erro', 'Muda não encontrada ou já plantada');
  end if;

  return jsonb_build_object('ok', true);
end $$;

grant execute on function admin_cancelar_muda(uuid) to authenticated;

-- -------------------------------------------------------
-- 18. Grants e reload
-- -------------------------------------------------------
grant select on public.config_agrofloresta to anon, authenticated;
grant select on public.muda to anon, authenticated;
grant select on public.plantio to anon, authenticated;

grant execute on function resgatar_cupom(text, text) to authenticated;
grant execute on function public.gerar_mudas_se_necessario() to authenticated;

-- Recarregar schema do PostgREST
notify pgrst, 'reload schema';
```

## Resumo do que este bloco faz

**Tabelas novas:**
- `config_agrofloresta` — 4 chaves (resgates_por_muda, meta_anual, especie_padrao, programa_ativo)
- `muda` — cada muda gerada, com status (pendente → plantada | cancelada)
- `plantio` — eventos de plantio/mutirão

**Coluna nova:**
- `resgate.conta_para_mudas` (boolean, default true)

**View:**
- `contadores_agrofloresta` — contadores agregados

**Funções (12 novas + 1 reescrita):**
1. `gerar_mudas_se_necessario()` — gera mudas automaticamente baseado na proporção resgates/muda
2. `resgatar_cupom()` — **reescrita** com chamada a gerar_mudas + retorna mudas_geradas
3. `admin_toggle_conta_mudas()` — incluir/excluir resgate da contagem
4. `admin_criar_plantio()` — criar evento de plantio
5. `admin_registrar_plantio()` — vincular mudas pendentes a um plantio
6. `admin_atualizar_plantio()` — editar dados do plantio
7. `admin_config_agrofloresta()` — ler config
8. `admin_atualizar_config_agrofloresta()` — alterar config
9. `admin_plantios()` — listar plantios
10. `admin_mudas()` — listar mudas (filtro por status)
11. `contadores_agrofloresta_publico()` — contadores para landing/página pública
12. `admin_cancelar_muda()` — cancelar muda pendente

**Lógica central:** a cada 10 resgates válidos (configurável), 1 muda é gerada automaticamente. O admin organiza mutirões de plantio e vincula mudas pendentes. Contadores públicos alimentam a landing page e a página /agrofloresta.
