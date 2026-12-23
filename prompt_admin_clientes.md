# Prompt para Claude no Chrome — Função admin_clientes

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute:

```sql
-- Função para listar clientes com métricas
create or replace function admin_clientes(p_excluir_teste boolean default true)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  return (
    select coalesce(jsonb_agg(row_to_jsonb(t) order by t.criado_em desc), '[]'::jsonb)
    from (
      select
        c.id,
        c.nome,
        c.telefone,
        c.email,
        c.criado_em,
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

notify pgrst, 'reload schema';
```

Confirme que rodou sem erro.
