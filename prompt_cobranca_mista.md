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

-- 6. resgatar_cupom: mantém a lógica validada em produção e acrescenta
-- tipo/faixa/valor_cobranca/simulado
create or replace function resgatar_cupom(p_codigo text, p_pin text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_cliente_id uuid;
  v_cupom public.cupom;
  v_pin_hash text;
  v_valor numeric(10,2);
  v_desconto numeric(10,2);
  v_resgate public.resgate;
  v_cliente_novo boolean;
  v_tipo text;
  v_faixa integer;
  v_valor_cobranca numeric(10,2);
  v_simulado boolean;
  v_plano_anunciante text;
begin
  select id into v_cliente_id from public.cliente
   where auth_user_id = auth.uid() for update;
  if not found then
    return jsonb_build_object('ok', false, 'erro', 'Cadastro de cliente não encontrado');
  end if;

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

  select plano into v_plano_anunciante from public.anunciante
   where id = v_cupom.anunciante_id and ativo;
  if not found then
    return jsonb_build_object('ok', false, 'erro', 'Loja inativa');
  end if;

  if (select count(*) from public.tentativa_pin
       where cliente_id = v_cliente_id
         and criado_em > clock_timestamp() - interval '24 hours') >= 5 then
    return jsonb_build_object('ok', false, 'erro', 'Muitas tentativas de PIN. Tente novamente em 24 horas');
  end if;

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

  v_valor := coalesce(v_cupom.produto_preco, 0);
  v_desconto := round(v_valor * v_cupom.percentual_desconto / 100, 2);

  v_cliente_novo := not exists (select 1 from public.resgate
                  where cliente_id = v_cliente_id and anunciante_id = v_cupom.anunciante_id);
  v_tipo := case when v_cliente_novo then 'lead' else 'recorrente' end;
  v_faixa := public.calcular_faixa(v_valor);
  v_valor_cobranca := public.valor_por_faixa(v_faixa);
  v_simulado := coalesce(v_plano_anunciante, 'teste') = 'teste';

  insert into public.resgate
    (cupom_id, cliente_id, anunciante_id, valor_informado, produto, desconto_calculado, cliente_novo,
     tipo, faixa, valor_cobranca, simulado)
  values
    (v_cupom.id, v_cliente_id, v_cupom.anunciante_id, v_valor, v_cupom.produto_nome,
     v_desconto, v_cliente_novo,
     v_tipo, v_faixa, v_valor_cobranca, v_simulado)
  returning * into v_resgate;

  update public.cupom set status = 'validado' where id = v_cupom.id;

  return jsonb_build_object(
    'ok', true,
    'resgate', to_jsonb(v_resgate),
    'produto_nome', v_cupom.produto_nome,
    'produto_preco', v_cupom.produto_preco,
    'desconto_percentual', v_cupom.percentual_desconto,
    'desconto_valor', v_desconto,
    'valor_final', v_valor - v_desconto,
    'tipo', v_tipo,
    'faixa', v_faixa,
    'valor_cobranca', v_valor_cobranca,
    'simulado', v_simulado
  );
end $$;

-- Reload schema
notify pgrst, 'reload schema';
```

Confirme que rodou sem erro.
