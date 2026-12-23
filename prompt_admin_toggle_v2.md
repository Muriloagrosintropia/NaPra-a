# Prompt para Claude no Chrome — Toggle clientes + email no cadastro do anunciante

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute:

```sql
-- =============================================================
-- 1. Adicionar coluna ativo na tabela cliente (se não existir)
-- =============================================================
alter table cliente add column if not exists ativo boolean not null default true;

-- =============================================================
-- 2. Função para ativar/desativar cliente
-- =============================================================
create or replace function admin_toggle_cliente(
  p_cliente_id uuid,
  p_ativo boolean
)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  update public.cliente
  set ativo = p_ativo
  where id = p_cliente_id;
end $$;

-- =============================================================
-- 3. Atualizar admin_clientes para retornar campo ativo
-- =============================================================
create or replace function admin_clientes(p_excluir_teste boolean default true)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  return (
    select coalesce(jsonb_agg(to_jsonb(t) order by t.criado_em desc), '[]'::jsonb)
    from (
      select
        c.id,
        c.nome,
        c.telefone,
        c.email,
        c.criado_em,
        c.ativo,
        com.nome as comunidade,
        coalesce(cp.total_cupons, 0) as cupons_emitidos,
        coalesce(cp.cupons_resgatados, 0) as cupons_resgatados,
        coalesce(cp.ultimo_cupom, c.criado_em) as ultima_atividade
      from public.cliente c
      left join public.comunidade com on com.id = c.comunidade_id
      left join lateral (
        select
          count(*) as total_cupons,
          count(*) filter (where cu.status = 'validado') as cupons_resgatados,
          max(cu.emitido_em) as ultimo_cupom
        from public.cupom cu
        where cu.cliente_id = c.id
      ) cp on true
    ) t
  );
end $$;

-- =============================================================
-- 4. Atualizar cadastrar_anunciante para gravar email do Auth
-- =============================================================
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
  v_user_email text;
  v_comunidade_id uuid;
  v_anunciante public.anunciante;
  v_pin text;
begin
  if v_user_id is null then
    raise exception 'Não autenticado';
  end if;

  -- Pega o email do usuário autenticado
  select email into v_user_email from auth.users where id = v_user_id;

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
    plano, teste_inicio, ativo, email
  ) values (
    v_comunidade_id, v_user_id, p_nome, p_categoria, p_descricao,
    p_telefone, p_instagram, p_endereco, 10,
    'teste', now(), true, v_user_email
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

-- =============================================================
-- 5. Garantir que admin_toggle_anunciante existe
-- =============================================================
create or replace function admin_toggle_anunciante(
  p_anunciante_id uuid,
  p_ativo boolean
)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  update public.anunciante
  set ativo = p_ativo
  where id = p_anunciante_id;
end $$;

notify pgrst, 'reload schema';
```

Confirme que rodou sem erro.
