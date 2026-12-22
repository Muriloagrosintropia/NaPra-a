# Prompt para Claude no Chrome — Funções com suporte a múltiplos anunciantes

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute:

```sql
-- Dashboard aceita p_anunciante_id para escolher qual estabelecimento
create or replace function dashboard_anunciante(p_anunciante_id uuid default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_anunciante_id uuid;
  v_resultado jsonb;
begin
  if p_anunciante_id is not null then
    select id into v_anunciante_id from public.anunciante
     where id = p_anunciante_id and auth_user_id = auth.uid();
  else
    select id into v_anunciante_id from public.anunciante
     where auth_user_id = auth.uid() limit 1;
  end if;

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

-- Adicionar produto aceita p_anunciante_id para escolher qual estabelecimento
create or replace function adicionar_produto(
  p_nome text,
  p_descricao text default null,
  p_preco numeric default null,
  p_percentual_desconto int default null,
  p_anunciante_id uuid default null
)
returns public.anunciante_produto
language plpgsql security definer set search_path = '' as $$
declare
  v_anunciante_id uuid;
  v_produto public.anunciante_produto;
begin
  if p_anunciante_id is not null then
    select id into v_anunciante_id from public.anunciante
     where id = p_anunciante_id and auth_user_id = auth.uid();
  else
    select id into v_anunciante_id from public.anunciante
     where auth_user_id = auth.uid() limit 1;
  end if;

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

revoke all on function dashboard_anunciante(uuid) from public, anon;
grant execute on function dashboard_anunciante(uuid) to authenticated;

revoke all on function adicionar_produto(text, text, numeric, int, uuid) from public, anon;
grant execute on function adicionar_produto(text, text, numeric, int, uuid) to authenticated;
```

Confirme que rodou sem erro.
