-- Regras de negócio e segurança. Pressupõe as tabelas do schema inicial ainda vazias.
-- O cliente logado emite e valida o próprio cupom, sempre pelas funções
-- emitir_cupom e resgatar_cupom. O app não grava direto em cupom nem em resgate.

-- 1. Campos obrigatórios
alter table comunidade alter column criado_em set not null;

alter table anunciante
  alter column comunidade_id set not null,
  alter column ativo set not null,
  alter column criado_em set not null;

alter table cliente
  alter column auth_user_id set default auth.uid(),
  alter column auth_user_id set not null,
  alter column comunidade_id set not null,
  alter column criado_em set not null;

alter table cupom
  alter column cliente_id set not null,
  alter column anunciante_id set not null,
  alter column criado_em set not null;

alter table resgate
  alter column cupom_id set not null,
  alter column cliente_id set not null,
  alter column anunciante_id set not null,
  alter column criado_em set not null;

-- 2. Telefone: celular brasileiro, só dígitos, com 55 e DDD (ex.: 5573999990000)
create function normalizar_telefone() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.telefone := ltrim(regexp_replace(new.telefone, '[^0-9]', '', 'g'), '0');
  if length(new.telefone) = 11 then
    new.telefone := '55' || new.telefone;
  end if;
  return new;
end $$;

create trigger cliente_normalizar_telefone
  before insert or update of telefone on cliente
  for each row execute function normalizar_telefone();

alter table cliente
  add constraint cliente_telefone_formato check (telefone ~ '^55[1-9]{2}9[0-9]{8}$'),
  add constraint cliente_telefone_unico unique (telefone);

-- 3. Cupom: mês como data (sempre dia 1º) e percentual congelado na emissão
alter table cupom
  alter column mes_ref type date using to_date(mes_ref || '-01', 'YYYY-MM-DD'),
  add constraint cupom_mes_ref_dia_1 check (extract(day from mes_ref) = 1),
  add column percentual_desconto int not null check (percentual_desconto in (5,10,15)),
  add constraint cupom_id_cliente_anunciante unique (id, cliente_id, anunciante_id);

-- 4. Resgate: valores coerentes, e cliente e loja iguais aos do cupom
alter table resgate
  add constraint resgate_valor_positivo check (valor_informado > 0),
  add constraint resgate_desconto_valido
    check (desconto_calculado >= 0 and desconto_calculado <= valor_informado),
  add constraint resgate_confere_com_cupom
    foreign key (cupom_id, cliente_id, anunciante_id)
    references cupom (id, cliente_id, anunciante_id);

create index resgate_cliente_anunciante on resgate (cliente_id, anunciante_id);
-- Um cliente só pode ser "novo" uma vez em cada loja
create unique index resgate_cliente_novo_unico
  on resgate (cliente_id, anunciante_id) where cliente_novo;

-- 5. Emitir cupom do mês. Se já existir, devolve o mesmo.
create function emitir_cupom(p_anunciante_id uuid) returns cupom
language plpgsql security definer set search_path = '' as $$
declare
  v_cliente_id uuid;
  v_percentual int;
  v_mes date := date_trunc('month', now() at time zone 'America/Sao_Paulo')::date;
  v_cupom public.cupom;
begin
  select id into v_cliente_id from public.cliente where auth_user_id = auth.uid();
  if not found then
    raise exception 'Cadastro de cliente não encontrado';
  end if;

  select percentual_desconto into v_percentual
    from public.anunciante where id = p_anunciante_id and ativo;
  if not found then
    raise exception 'Loja não encontrada ou inativa';
  end if;

  insert into public.cupom (cliente_id, anunciante_id, codigo, mes_ref, percentual_desconto)
  values (v_cliente_id, p_anunciante_id,
          upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
          v_mes, v_percentual)
  on conflict (cliente_id, anunciante_id, mes_ref) do nothing;

  select * into v_cupom from public.cupom
   where cliente_id = v_cliente_id and anunciante_id = p_anunciante_id and mes_ref = v_mes;
  return v_cupom;
end $$;

-- 6. Validar cupom. O cliente informa código, valor e produto; o banco faz o resto.
create function resgatar_cupom(p_codigo text, p_valor numeric, p_produto text default null)
returns resgate
language plpgsql security definer set search_path = '' as $$
declare
  v_cliente_id uuid;
  v_cupom public.cupom;
  v_valor numeric(10,2) := round(p_valor, 2);
  v_resgate public.resgate;
begin
  if v_valor is null or v_valor <= 0 then
    raise exception 'Valor da compra deve ser maior que zero';
  end if;

  -- "for update" põe em fila validações simultâneas do mesmo cliente
  select id into v_cliente_id from public.cliente
   where auth_user_id = auth.uid() for update;
  if not found then
    raise exception 'Cadastro de cliente não encontrado';
  end if;

  select * into v_cupom from public.cupom
   where codigo = upper(trim(p_codigo)) and cliente_id = v_cliente_id for update;
  if not found then
    raise exception 'Cupom não encontrado';
  end if;
  if v_cupom.status = 'validado' then
    raise exception 'Cupom já utilizado';
  end if;
  if v_cupom.status = 'expirado'
     or v_cupom.mes_ref <> date_trunc('month', now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'Cupom expirado';
  end if;
  if not exists (select 1 from public.anunciante where id = v_cupom.anunciante_id and ativo) then
    raise exception 'Loja inativa';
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
  return v_resgate;
end $$;

-- 7. Permissões: retira tudo e libera só o necessário
revoke all on comunidade, anunciante, cliente, cupom, resgate from anon, authenticated;
grant select on comunidade, anunciante to anon, authenticated;
grant select on cliente, cupom, resgate to authenticated;
grant insert (nome, telefone, email, comunidade_id) on cliente to authenticated;
grant update (nome, email, comunidade_id) on cliente to authenticated;

revoke all on function emitir_cupom(uuid) from public, anon;
revoke all on function resgatar_cupom(text, numeric, text) from public, anon;
grant execute on function emitir_cupom(uuid) to authenticated;
grant execute on function resgatar_cupom(text, numeric, text) to authenticated;

-- 8. RLS: cada cliente enxerga só o que é seu
alter table comunidade enable row level security;
alter table anunciante enable row level security;
alter table cliente enable row level security;
alter table cupom enable row level security;
alter table resgate enable row level security;

create policy "comunidades são públicas" on comunidade
  for select to anon, authenticated using (true);
create policy "lojas ativas são públicas" on anunciante
  for select to anon, authenticated using (ativo);
create policy "cliente vê o próprio cadastro" on cliente
  for select to authenticated using (auth_user_id = (select auth.uid()));
create policy "cliente cria o próprio cadastro" on cliente
  for insert to authenticated with check (auth_user_id = (select auth.uid()));
create policy "cliente edita o próprio cadastro" on cliente
  for update to authenticated using (auth_user_id = (select auth.uid()))
  with check (auth_user_id = (select auth.uid()));
create policy "cliente vê os próprios cupons" on cupom
  for select to authenticated
  using (cliente_id in (select id from cliente where auth_user_id = (select auth.uid())));
create policy "cliente vê os próprios resgates" on resgate
  for select to authenticated
  using (cliente_id in (select id from cliente where auth_user_id = (select auth.uid())));
