# Prompt para Claude no Chrome — Aplicar 2 migrations pendentes no Supabase

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute os dois blocos SQL abaixo, **nessa ordem exata**. Execute um de cada vez.

---

## Migration 1: Cupom vinculado a produto

```sql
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
```

Confirme que rodou sem erro antes de prosseguir.

---

## Migration 2: Anunciante self-service

```sql
-- Anunciante self-service: cadastro próprio, desconto por produto, dashboard.

-- 1. Desconto por produto (sobrepõe o desconto da loja quando definido)
alter table anunciante_produto
  add column percentual_desconto int check (percentual_desconto between 1 and 50);

-- 2. Anunciante vinculado a auth user (self-service)
alter table anunciante
  add column auth_user_id uuid references auth.users(id),
  add column plano text not null default 'teste' check (plano in ('teste', 'ativo', 'inativo')),
  add column teste_inicio timestamptz;

-- 3. Função de cadastro do anunciante (self-service)
create or replace function cadastrar_anunciante(
  p_nome text,
  p_categoria text,
  p_descricao text,
  p_telefone text default null,
  p_instagram text default null,
  p_endereco text default null
)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user_id uuid := auth.uid();
  v_comunidade_id uuid;
  v_anunciante public.anunciante;
  v_pin text;
begin
  if v_user_id is null then
    raise exception 'Não autenticado';
  end if;

  if exists (select 1 from public.anunciante where auth_user_id = v_user_id) then
    raise exception 'Você já tem um estabelecimento cadastrado';
  end if;

  -- Pega a primeira comunidade (Serra Grande por enquanto)
  select id into v_comunidade_id from public.comunidade limit 1;
  if not found then
    raise exception 'Nenhuma comunidade cadastrada';
  end if;

  -- Gera PIN aleatório de 4 dígitos
  v_pin := lpad((floor(random() * 9000) + 1000)::text, 4, '0');

  insert into public.anunciante (
    comunidade_id, auth_user_id, nome, categoria, descricao,
    telefone, instagram, endereco, percentual_desconto,
    plano, teste_inicio, ativo
  ) values (
    v_comunidade_id, v_user_id, p_nome, p_categoria, p_descricao,
    p_telefone, p_instagram, p_endereco, 10,
    'teste', now(), true
  ) returning * into v_anunciante;

  -- Cria PIN
  insert into public.anunciante_pin (anunciante_id, pin_hash)
  values (v_anunciante.id, extensions.crypt(v_pin, extensions.gen_salt('bf')));

  return jsonb_build_object(
    'ok', true,
    'anunciante_id', v_anunciante.id,
    'pin', v_pin,
    'mensagem', 'Estabelecimento cadastrado! Guarde seu PIN: ' || v_pin
  );
end $$;

revoke all on function cadastrar_anunciante(text, text, text, text, text, text) from public, anon;
grant execute on function cadastrar_anunciante(text, text, text, text, text, text) to authenticated;

-- 4. Função para anunciante adicionar produto
create or replace function adicionar_produto(
  p_nome text,
  p_descricao text default null,
  p_preco numeric default null,
  p_percentual_desconto int default null
)
returns public.anunciante_produto
language plpgsql security definer set search_path = '' as $$
declare
  v_anunciante_id uuid;
  v_produto public.anunciante_produto;
begin
  select id into v_anunciante_id from public.anunciante
   where auth_user_id = auth.uid();
  if not found then
    raise exception 'Estabelecimento não encontrado';
  end if;

  if p_percentual_desconto is not null and (p_percentual_desconto < 1 or p_percentual_desconto > 50) then
    raise exception 'Desconto deve ser entre 1%% e 50%%';
  end if;

  insert into public.anunciante_produto (anunciante_id, nome, descricao, preco, percentual_desconto)
  values (v_anunciante_id, p_nome, p_descricao, p_preco, p_percentual_desconto)
  returning * into v_produto;

  return v_produto;
end $$;

revoke all on function adicionar_produto(text, text, numeric, int) from public, anon;
grant execute on function adicionar_produto(text, text, numeric, int) to authenticated;

-- 5. Função para anunciante remover produto
create or replace function remover_produto(p_produto_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_anunciante_id uuid;
begin
  select id into v_anunciante_id from public.anunciante
   where auth_user_id = auth.uid();
  if not found then
    raise exception 'Estabelecimento não encontrado';
  end if;

  update public.anunciante_produto set ativo = false
   where id = p_produto_id and anunciante_id = v_anunciante_id;
end $$;

revoke all on function remover_produto(uuid) from public, anon;
grant execute on function remover_produto(uuid) to authenticated;

-- 6. Função para anunciante atualizar perfil
create or replace function atualizar_perfil_anunciante(
  p_nome text default null,
  p_descricao text default null,
  p_telefone text default null,
  p_instagram text default null,
  p_endereco text default null,
  p_logo_url text default null
)
returns public.anunciante
language plpgsql security definer set search_path = '' as $$
declare
  v_anunciante public.anunciante;
begin
  select * into v_anunciante from public.anunciante
   where auth_user_id = auth.uid();
  if not found then
    raise exception 'Estabelecimento não encontrado';
  end if;

  update public.anunciante set
    nome = coalesce(p_nome, nome),
    descricao = coalesce(p_descricao, descricao),
    telefone = coalesce(p_telefone, telefone),
    instagram = coalesce(p_instagram, instagram),
    endereco = coalesce(p_endereco, endereco),
    logo_url = coalesce(p_logo_url, logo_url)
  where id = v_anunciante.id
  returning * into v_anunciante;

  return v_anunciante;
end $$;

revoke all on function atualizar_perfil_anunciante(text, text, text, text, text, text) from public, anon;
grant execute on function atualizar_perfil_anunciante(text, text, text, text, text, text) to authenticated;

-- 7. View de dashboard do anunciante
create or replace function dashboard_anunciante()
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_anunciante_id uuid;
  v_resultado jsonb;
begin
  select id into v_anunciante_id from public.anunciante
   where auth_user_id = auth.uid();
  if not found then
    return jsonb_build_object('ok', false, 'erro', 'Estabelecimento não encontrado');
  end if;

  select jsonb_build_object(
    'ok', true,
    'total_cupons_emitidos', (select count(*) from public.cupom where anunciante_id = v_anunciante_id),
    'cupons_ativos', (select count(*) from public.cupom where anunciante_id = v_anunciante_id and status = 'ativo'),
    'total_resgates', (select count(*) from public.resgate where anunciante_id = v_anunciante_id),
    'valor_total_vendas', (select coalesce(sum(valor_informado), 0) from public.resgate where anunciante_id = v_anunciante_id),
    'valor_total_descontos', (select coalesce(sum(desconto_calculado), 0) from public.resgate where anunciante_id = v_anunciante_id),
    'nota_media', (select nota_media from public.anunciante where id = v_anunciante_id),
    'total_avaliacoes', (select total_avaliacoes from public.anunciante where id = v_anunciante_id),
    'clientes_novos', (select count(*) from public.resgate where anunciante_id = v_anunciante_id and cliente_novo = true),
    'resgates_por_mes', (
      select coalesce(jsonb_agg(jsonb_build_object('mes', mes, 'total', total, 'valor', valor)), '[]'::jsonb)
      from (
        select to_char(resgatado_em, 'YYYY-MM') as mes,
               count(*) as total,
               sum(valor_informado) as valor
        from public.resgate
        where anunciante_id = v_anunciante_id
        group by to_char(resgatado_em, 'YYYY-MM')
        order by mes desc
        limit 12
      ) sub
    )
  ) into v_resultado;

  return v_resultado;
end $$;

revoke all on function dashboard_anunciante() from public, anon;
grant execute on function dashboard_anunciante() to authenticated;

-- 8. Atualizar emitir_cupom para usar desconto do produto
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

  -- Desconto padrão da loja
  v_desconto := v_loja.percentual_desconto;

  if p_produto_id is not null then
    select * into v_produto from public.anunciante_produto
     where id = p_produto_id and anunciante_id = v_loja.id and ativo;
    if not found then
      raise exception 'Produto não encontrado ou inativo';
    end if;
    -- Usa desconto do produto se definido
    if v_produto.percentual_desconto is not null then
      v_desconto := v_produto.percentual_desconto;
    end if;
  end if;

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
          v_mes, v_desconto, now(),
          v_produto.id, v_produto.nome, v_produto.preco)
  on conflict (cliente_id, anunciante_id, mes_ref) do nothing;

  select * into v_cupom from public.cupom
   where cliente_id = v_cliente.id and anunciante_id = v_loja.id
     and mes_ref = v_mes and status = 'ativo';
  return v_cupom;
end $$;
```

Confirme que rodou sem erro.

---

## Verificação final

Depois de rodar os dois blocos, execute esta query para confirmar que tudo está no lugar:

```sql
select column_name from information_schema.columns where table_name = 'cupom' and column_name in ('produto_id', 'produto_nome', 'produto_preco')
union all
select column_name from information_schema.columns where table_name = 'anunciante' and column_name in ('auth_user_id', 'plano', 'teste_inicio')
union all
select column_name from information_schema.columns where table_name = 'anunciante_produto' and column_name = 'percentual_desconto'
union all
select routine_name from information_schema.routines where routine_name in ('cadastrar_anunciante', 'adicionar_produto', 'remover_produto', 'atualizar_perfil_anunciante', 'dashboard_anunciante') and routine_schema = 'public';
```

Deve retornar pelo menos 12 linhas (3 colunas de cupom + 3 de anunciante + 1 de anunciante_produto + 5 funções).
