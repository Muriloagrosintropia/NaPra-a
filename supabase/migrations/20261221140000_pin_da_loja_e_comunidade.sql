-- PIN da loja na validação do cupom e cupom restrito à comunidade do cliente.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- 1. PIN fica fora de "anunciante", que é pública, e só o hash é guardado
create table anunciante_pin (
  anunciante_id uuid primary key references anunciante(id) on delete cascade,
  pin_hash text not null,
  atualizado_em timestamptz not null default now()
);

-- Erros de PIN, para limitar tentativas
create table tentativa_pin (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references cliente(id) on delete cascade,
  anunciante_id uuid not null references anunciante(id) on delete cascade,
  criado_em timestamptz not null default now()
);
create index tentativa_pin_cliente on tentativa_pin (cliente_id, criado_em);

-- Sem policies e sem permissões: o app não lê nem grava nestas tabelas
alter table anunciante_pin enable row level security;
alter table tentativa_pin enable row level security;
revoke all on anunciante_pin, tentativa_pin from anon, authenticated;

-- 2. Cadastrar ou trocar o PIN: só administração (SQL Editor ou service_role)
create function definir_pin_loja(p_anunciante_id uuid, p_pin text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_pin is null or p_pin !~ '^[0-9]{4}$' then
    raise exception 'O PIN deve ter 4 dígitos';
  end if;
  insert into public.anunciante_pin (anunciante_id, pin_hash)
  values (p_anunciante_id, extensions.crypt(p_pin, extensions.gen_salt('bf')))
  on conflict (anunciante_id)
  do update set pin_hash = excluded.pin_hash, atualizado_em = now();
end $$;

revoke all on function definir_pin_loja(uuid, text) from public, anon, authenticated;
grant execute on function definir_pin_loja(uuid, text) to service_role;

-- 3. Emissão: só loja da mesma comunidade e com PIN cadastrado
create or replace function emitir_cupom(p_anunciante_id uuid) returns cupom
language plpgsql security definer set search_path = '' as $$
declare
  v_cliente public.cliente;
  v_loja public.anunciante;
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

  insert into public.cupom (cliente_id, anunciante_id, codigo, mes_ref, percentual_desconto)
  values (v_cliente.id, v_loja.id,
          upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
          v_mes, v_loja.percentual_desconto)
  on conflict (cliente_id, anunciante_id, mes_ref) do nothing;

  select * into v_cupom from public.cupom
   where cliente_id = v_cliente.id and anunciante_id = v_loja.id and mes_ref = v_mes;
  return v_cupom;
end $$;

-- O cliente não troca de comunidade sozinho, senão contornaria a regra acima
revoke update (comunidade_id) on cliente from authenticated;

-- 4. Validação com PIN
-- Devolve {"ok": true, "resgate": {...}} ou {"ok": false, "erro": "..."}.
-- Não usa "raise exception" porque isso desfaria o registro da tentativa errada.
drop function resgatar_cupom(text, numeric, text);

create function resgatar_cupom(p_codigo text, p_pin text, p_valor numeric, p_produto text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_cliente_id uuid;
  v_cupom public.cupom;
  v_valor numeric(10,2) := round(p_valor, 2);
  v_pin_hash text;
  v_resgate public.resgate;
begin
  if v_valor is null or v_valor <= 0 then
    return jsonb_build_object('ok', false, 'erro', 'Valor da compra deve ser maior que zero');
  end if;

  -- "for update" põe em fila validações simultâneas do mesmo cliente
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
     or v_cupom.mes_ref <> date_trunc('month', now() at time zone 'America/Sao_Paulo')::date then
    return jsonb_build_object('ok', false, 'erro', 'Cupom expirado');
  end if;
  if not exists (select 1 from public.anunciante where id = v_cupom.anunciante_id and ativo) then
    return jsonb_build_object('ok', false, 'erro', 'Loja inativa');
  end if;

  -- Limite: 5 erros de PIN por cliente em 24 horas, somando todas as lojas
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

  insert into public.resgate
    (cupom_id, cliente_id, anunciante_id, valor_informado, produto, desconto_calculado, cliente_novo)
  values
    (v_cupom.id, v_cliente_id, v_cupom.anunciante_id, v_valor, p_produto,
     round(v_valor * v_cupom.percentual_desconto / 100, 2),
     not exists (select 1 from public.resgate
                  where cliente_id = v_cliente_id and anunciante_id = v_cupom.anunciante_id))
  returning * into v_resgate;

  update public.cupom set status = 'validado' where id = v_cupom.id;
  return jsonb_build_object('ok', true, 'resgate', to_jsonb(v_resgate));
end $$;

revoke all on function resgatar_cupom(text, text, numeric, text) from public, anon;
grant execute on function resgatar_cupom(text, text, numeric, text) to authenticated;
