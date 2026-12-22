-- Perfil rico do anunciante, avaliação pós-resgate e validade de 72h.

-- 1. Perfil do anunciante: novos campos
alter table anunciante
  add column descricao text,
  add column logo_url text,
  add column telefone text,
  add column instagram text,
  add column endereco text;

-- Fotos do anunciante (galeria)
create table anunciante_foto (
  id uuid primary key default gen_random_uuid(),
  anunciante_id uuid not null references anunciante(id) on delete cascade,
  url text not null,
  legenda text,
  ordem int not null default 0,
  criado_em timestamptz not null default now()
);

-- Produtos/serviços do anunciante
create table anunciante_produto (
  id uuid primary key default gen_random_uuid(),
  anunciante_id uuid not null references anunciante(id) on delete cascade,
  nome text not null,
  descricao text,
  preco numeric(10,2),
  foto_url text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

-- 2. Avaliação pós-resgate (uma por resgate)
create table avaliacao (
  id uuid primary key default gen_random_uuid(),
  resgate_id uuid not null references resgate(id) unique,
  cliente_id uuid not null references cliente(id),
  anunciante_id uuid not null references anunciante(id),
  nota int not null check (nota between 1 and 5),
  comentario text,
  criado_em timestamptz not null default now()
);

create index avaliacao_anunciante on avaliacao (anunciante_id, criado_em desc);

-- Nota média materializada no anunciante (atualizada por trigger)
alter table anunciante
  add column nota_media numeric(2,1) default 0,
  add column total_avaliacoes int default 0;

create or replace function atualizar_nota_anunciante() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.anunciante set
    nota_media = (select round(avg(nota), 1) from public.avaliacao
                   where anunciante_id = coalesce(new.anunciante_id, old.anunciante_id)),
    total_avaliacoes = (select count(*) from public.avaliacao
                         where anunciante_id = coalesce(new.anunciante_id, old.anunciante_id))
  where id = coalesce(new.anunciante_id, old.anunciante_id);
  return null;
end $$;

create trigger avaliacao_atualizar_nota
  after insert or update or delete on avaliacao
  for each row execute function atualizar_nota_anunciante();

-- 3. Validade de 72h: campo emitido_em e ajuste no resgate
alter table cupom add column emitido_em timestamptz not null default now();

-- Recriar emitir_cupom para registrar emitido_em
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

  -- Verifica se já existe cupom ativo e ainda válido (< 72h) no mês
  select * into v_cupom from public.cupom
   where cliente_id = v_cliente.id and anunciante_id = v_loja.id and mes_ref = v_mes
     and status = 'ativo';

  if found then
    -- Se passou 72h, expira e permite novo
    if v_cupom.emitido_em + interval '72 hours' < now() then
      update public.cupom set status = 'expirado' where id = v_cupom.id;
      v_cupom := null;
    else
      return v_cupom;
    end if;
  end if;

  -- Verifica se já usou cupom neste mês (validado)
  if exists (select 1 from public.cupom
              where cliente_id = v_cliente.id and anunciante_id = v_loja.id
                and mes_ref = v_mes and status = 'validado') then
    raise exception 'Você já usou o cupom desta loja neste mês';
  end if;

  -- Remove cupom expirado do mês para liberar a constraint unique
  delete from public.cupom
   where cliente_id = v_cliente.id and anunciante_id = v_loja.id
     and mes_ref = v_mes and status = 'expirado'
     and not exists (select 1 from public.resgate where cupom_id = cupom.id);

  insert into public.cupom (cliente_id, anunciante_id, codigo, mes_ref, percentual_desconto, emitido_em)
  values (v_cliente.id, v_loja.id,
          upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
          v_mes, v_loja.percentual_desconto, now())
  on conflict (cliente_id, anunciante_id, mes_ref) do nothing;

  select * into v_cupom from public.cupom
   where cliente_id = v_cliente.id and anunciante_id = v_loja.id
     and mes_ref = v_mes and status = 'ativo';
  return v_cupom;
end $$;

-- Recriar resgatar_cupom com checagem de 72h
drop function resgatar_cupom(text, text, numeric, text);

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
    -- Marca como expirado se ainda não estava
    update public.cupom set status = 'expirado' where id = v_cupom.id and status <> 'expirado';
    return jsonb_build_object('ok', false, 'erro', 'Cupom expirado (validade de 72 horas)');
  end if;
  if not exists (select 1 from public.anunciante where id = v_cupom.anunciante_id and ativo) then
    return jsonb_build_object('ok', false, 'erro', 'Loja inativa');
  end if;

  -- Limite: 5 erros de PIN por cliente em 24 horas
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

-- Função para avaliar após resgate
create function avaliar_resgate(p_resgate_id uuid, p_nota int, p_comentario text default null)
returns avaliacao
language plpgsql security definer set search_path = '' as $$
declare
  v_cliente_id uuid;
  v_resgate public.resgate;
  v_avaliacao public.avaliacao;
begin
  select id into v_cliente_id from public.cliente where auth_user_id = auth.uid();
  if not found then
    raise exception 'Cadastro de cliente não encontrado';
  end if;

  select * into v_resgate from public.resgate
   where id = p_resgate_id and cliente_id = v_cliente_id;
  if not found then
    raise exception 'Resgate não encontrado';
  end if;

  if p_nota < 1 or p_nota > 5 then
    raise exception 'Nota deve ser entre 1 e 5';
  end if;

  insert into public.avaliacao (resgate_id, cliente_id, anunciante_id, nota, comentario)
  values (v_resgate.id, v_cliente_id, v_resgate.anunciante_id, p_nota, p_comentario)
  on conflict (resgate_id) do update set nota = excluded.nota, comentario = excluded.comentario
  returning * into v_avaliacao;

  return v_avaliacao;
end $$;

revoke all on function avaliar_resgate(uuid, int, text) from public, anon;
grant execute on function avaliar_resgate(uuid, int, text) to authenticated;

-- 4. Permissões e RLS

-- Fotos e produtos: leitura pública
alter table anunciante_foto enable row level security;
alter table anunciante_produto enable row level security;
alter table avaliacao enable row level security;

revoke all on anunciante_foto, anunciante_produto, avaliacao from anon, authenticated;
grant select on anunciante_foto, anunciante_produto to anon, authenticated;
grant select on avaliacao to anon, authenticated;

create policy "fotos são públicas" on anunciante_foto
  for select to anon, authenticated using (true);
create policy "produtos são públicos" on anunciante_produto
  for select to anon, authenticated using (true);
create policy "avaliações são públicas" on avaliacao
  for select to anon, authenticated using (true);
