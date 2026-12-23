# Prompt para Claude no Chrome — Migração do modelo de cobrança misto

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute:

```sql
-- =============================================================
-- Migração: modelo de cobrança misto (por resgate, com faixas)
-- =============================================================

-- 1. Novos campos na tabela resgate
alter table resgate
  add column tipo text check (tipo in ('lead', 'recorrente')),
  add column faixa integer check (faixa between 1 and 4),
  add column valor_cobranca numeric(10,2) default 0,
  add column simulado boolean default false;

-- 2. Campo de_teste no anunciante para separar seeds
alter table anunciante
  add column de_teste boolean not null default false;

-- 3. Marcar os ~50 anunciantes de seed como de_teste
update anunciante set de_teste = true where auth_user_id is null;

-- 4. Função auxiliar para calcular faixa pelo preço do produto
create or replace function calcular_faixa(p_preco numeric)
returns integer language sql immutable as $$
  select case
    when p_preco <= 50 then 1
    when p_preco <= 150 then 2
    when p_preco <= 500 then 3
    else 4
  end;
$$;

-- 5. Função auxiliar para valor de cobrança pela faixa
create or replace function valor_por_faixa(p_faixa integer)
returns numeric language sql immutable as $$
  select case p_faixa
    when 1 then 2.00
    when 2 then 4.00
    when 3 then 7.00
    when 4 then 12.00
    else 0
  end;
$$;

-- 6. Reescrever resgatar_cupom para preencher os novos campos
create or replace function resgatar_cupom(p_codigo text, p_pin text)
returns jsonb language plpgsql security definer as $$
declare
  v_cupom record;
  v_pin_hash text;
  v_resgate_id uuid;
  v_tipo text;
  v_faixa integer;
  v_valor_cobranca numeric;
  v_simulado boolean;
  v_preco numeric;
  v_desconto_pct numeric;
  v_desconto_valor numeric;
  v_valor_final numeric;
  v_ja_resgatou boolean;
  v_anunciante record;
begin
  -- Buscar cupom
  select c.*, a.id as anunciante_id_ref
  into v_cupom
  from cupom c
  join anunciante a on a.id = c.anunciante_id
  where c.codigo = upper(p_codigo)
    and c.status = 'emitido';

  if not found then
    return jsonb_build_object('ok', false, 'erro', 'Cupom não encontrado ou já utilizado');
  end if;

  -- Verificar validade de 72h
  if v_cupom.emitido_em + interval '72 hours' < now() then
    update cupom set status = 'expirado' where id = v_cupom.id;
    return jsonb_build_object('ok', false, 'erro', 'Cupom expirado (passou de 72h)');
  end if;

  -- Verificar PIN
  select pin_hash into v_pin_hash
  from anunciante_pin
  where anunciante_id = v_cupom.anunciante_id;

  if not found then
    return jsonb_build_object('ok', false, 'erro', 'PIN não configurado para esta loja');
  end if;

  if not (v_pin_hash = crypt(p_pin, v_pin_hash)) then
    insert into tentativa_pin (anunciante_id, sucesso) values (v_cupom.anunciante_id, false);
    return jsonb_build_object('ok', false, 'erro', 'PIN incorreto');
  end if;

  insert into tentativa_pin (anunciante_id, sucesso) values (v_cupom.anunciante_id, true);

  -- Buscar dados do anunciante para verificar trial
  select plano, teste_inicio into v_anunciante
  from anunciante where id = v_cupom.anunciante_id;

  -- Calcular preço e desconto
  v_preco := coalesce(v_cupom.produto_preco, 0);
  v_desconto_pct := coalesce(v_cupom.percentual_desconto, 0);
  v_desconto_valor := round(v_preco * v_desconto_pct / 100, 2);
  v_valor_final := v_preco - v_desconto_valor;

  -- Determinar tipo: lead ou recorrente
  select exists(
    select 1 from resgate r
    join cupom c on c.id = r.cupom_id
    where c.anunciante_id = v_cupom.anunciante_id
      and c.cliente_id = v_cupom.cliente_id
  ) into v_ja_resgatou;

  v_tipo := case when v_ja_resgatou then 'recorrente' else 'lead' end;

  -- Calcular faixa e valor de cobrança
  v_faixa := calcular_faixa(v_preco);
  v_valor_cobranca := valor_por_faixa(v_faixa);

  -- Simulado = true se anunciante está em trial
  v_simulado := coalesce(v_anunciante.plano, 'trial') = 'trial';

  -- Criar resgate
  update cupom set status = 'resgatado' where id = v_cupom.id;

  insert into resgate (cupom_id, tipo, faixa, valor_cobranca, simulado)
  values (v_cupom.id, v_tipo, v_faixa, v_valor_cobranca, v_simulado)
  returning id into v_resgate_id;

  return jsonb_build_object(
    'ok', true,
    'resgate', jsonb_build_object(
      'id', v_resgate_id,
      'anunciante_id', v_cupom.anunciante_id
    ),
    'produto_nome', v_cupom.produto_nome,
    'produto_preco', v_preco,
    'desconto_percentual', v_desconto_pct,
    'desconto_valor', v_desconto_valor,
    'valor_final', v_valor_final,
    'tipo', v_tipo,
    'faixa', v_faixa,
    'valor_cobranca', v_valor_cobranca,
    'simulado', v_simulado
  );
end;
$$;

-- Reload schema
notify pgrst, 'reload schema';
```

Confirme que rodou sem erro.
