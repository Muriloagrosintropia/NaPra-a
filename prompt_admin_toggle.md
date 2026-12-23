# Prompt para Claude no Chrome — Funções admin de toggle + campos extras

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute:

```sql
-- =============================================================
-- 1. Função para ativar/desativar anunciante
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

-- =============================================================
-- 2. Atualizar admin_anunciantes para incluir email e telefone
-- =============================================================
create or replace function admin_anunciantes(
  p_mes_inicio text default null,
  p_mes_fim text default null,
  p_excluir_teste boolean default true,
  p_mes text default null
)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_inicio date;
  v_fim date;
  v_mi text;
  v_mf text;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado';
  end if;

  v_mi := coalesce(p_mes_inicio, p_mes, to_char(now(), 'YYYY-MM'));
  v_mf := coalesce(p_mes_fim, p_mes, v_mi);

  v_inicio := (v_mi || '-01')::date;
  v_fim := ((v_mf || '-01')::date + interval '1 month');

  return (
    select coalesce(jsonb_agg(to_jsonb(t) order by t.nome), '[]'::jsonb)
    from (
      select
        a.id,
        a.nome,
        a.categoria,
        a.email,
        a.telefone,
        a.nota_media,
        a.plano,
        a.de_teste,
        a.ativo,
        case
          when a.plano = 'teste' and a.teste_inicio is not null
          then greatest(0, (a.teste_inicio + interval '90 days')::date - current_date)
          else null
        end as dias_restantes_teste,
        coalesce(rs.total_resgates, 0) as resgates,
        coalesce(rs.total_leads, 0) as leads,
        coalesce(rs.total_recorrentes, 0) as recorrentes,
        coalesce(rs.receita, 0) as receita,
        coalesce(rs.total_resgates, 0) = 0 as zero_resgates
      from public.anunciante a
      left join lateral (
        select
          count(*) as total_resgates,
          count(*) filter (where r.tipo = 'lead') as total_leads,
          count(*) filter (where r.tipo = 'recorrente') as total_recorrentes,
          coalesce(sum(r.valor_cobranca), 0) as receita
        from public.resgate r
        where r.anunciante_id = a.id
          and r.criado_em >= v_inicio and r.criado_em < v_fim
      ) rs on true
      where (not p_excluir_teste or not a.de_teste)
    ) t
  );
end $$;

notify pgrst, 'reload schema';
```

**Importante**: a função `admin_anunciantes` agora mostra TODOS os anunciantes (ativos e inativos) quando "excluir teste" está desmarcado, para o admin poder reativar os que desativou. O filtro `a.ativo` foi removido da query.

Confirme que rodou sem erro.
