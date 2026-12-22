-- Cupom vinculado a produto específico do anunciante.
-- O cliente escolhe o produto na página da loja; o cupom já carrega nome, preço e desconto.

-- 1. Novas colunas no cupom
alter table cupom
  add column produto_id uuid references anunciante_produto(id),
  add column produto_nome text,
  add column produto_preco numeric(10,2);

-- 2. Recriar emitir_cupom: agora recebe produto
create or replace function emitir_cupom(p_anunciante_id uuid, p_produto_id uuid default null)
returns cupom
language plpgsql security definer set search_path = '' as $$
declare
  v_cliente public.cliente;
  v_loja public.anunciante;
  v_produto public.anunciante_produto;
  v_mes date := date_trunc('month', now() at time zone 'America/Sao_Paulo')::date;
  v_cupom public.cupom;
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

  if p_produto_id is not null then
    select * into v_produto from public.anunciante_produto
     where id = p_produto_id and anunciante_id = v_loja.id and ativo;
    if not found then
      raise exception 'Produto não encontrado ou inativo';
    end if;
  end if;

  -- Checar cupom ativo existente
  select * into v_cupom from public.cupom
   where cliente_id = v_cliente.id and anunciante_id = v_loja.id and mes_ref = v_mes
     and status = 'ativo';

  if found then
    if v_cupom.emitido_em + interval '72 hours' < now() then
      update public.cupom set status = 'expirado' where id = v_cupom.id;
      v_cupom := null;
    else
      return v_cupom;
    end if;
  end if;

  if exists (select 1 from public.cupom
              where cliente_id = v_cliente.id and anunciante_id = v_loja.id
                and mes_ref = v_mes and status = 'validado') then
    raise exception 'Você já usou o cupom desta loja neste mês';
  end if;

  delete from public.cupom
   where cliente_id = v_cliente.id and anunciante_id = v_loja.id
     and mes_ref = v_mes and status = 'expirado'
     and not exists (select 1 from public.resgate where cupom_id = cupom.id);

  insert into public.cupom (cliente_id, anunciante_id, codigo, mes_ref, percentual_desconto, emitido_em,
                             produto_id, produto_nome, produto_preco)
  values (v_cliente.id, v_loja.id,
          upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
          v_mes, v_loja.percentual_desconto, now(),
          v_produto.id, v_produto.nome, v_produto.preco)
  on conflict (cliente_id, anunciante_id, mes_ref) do nothing;

  select * into v_cupom from public.cupom
   where cliente_id = v_cliente.id and anunciante_id = v_loja.id
     and mes_ref = v_mes and status = 'ativo';
  return v_cupom;
end $$;

-- 3. Recriar resgatar_cupom: só código + PIN (valor vem do cupom)
drop function if exists resgatar_cupom(text, text, numeric, text);

create function resgatar_cupom(p_codigo text, p_pin text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_cliente_id uuid;
  v_cupom public.cupom;
  v_pin_hash text;
  v_valor numeric(10,2);
  v_desconto numeric(10,2);
  v_resgate public.resgate;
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
  if not exists (select 1 from public.anunciante where id = v_cupom.anunciante_id and ativo) then
    return jsonb_build_object('ok', false, 'erro', 'Loja inativa');
  end if;

  -- Rate limit de PIN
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

  insert into public.resgate
    (cupom_id, cliente_id, anunciante_id, valor_informado, produto, desconto_calculado, cliente_novo)
  values
    (v_cupom.id, v_cliente_id, v_cupom.anunciante_id, v_valor, v_cupom.produto_nome,
     v_desconto,
     not exists (select 1 from public.resgate
                  where cliente_id = v_cliente_id and anunciante_id = v_cupom.anunciante_id))
  returning * into v_resgate;

  update public.cupom set status = 'validado' where id = v_cupom.id;

  return jsonb_build_object(
    'ok', true,
    'resgate', to_jsonb(v_resgate),
    'produto_nome', v_cupom.produto_nome,
    'produto_preco', v_cupom.produto_preco,
    'desconto_percentual', v_cupom.percentual_desconto,
    'desconto_valor', v_desconto,
    'valor_final', v_valor - v_desconto
  );
end $$;

revoke all on function resgatar_cupom(text, text) from public, anon;
grant execute on function resgatar_cupom(text, text) to authenticated;
