# Prompt para Claude no Chrome — Fix: dashboard do anunciante

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute:

```sql
-- =============================================================
-- Corrige dashboard_anunciante:
-- 1. Aceita p_anunciante_id como parâmetro (seletor de múltiplos)
-- 2. Troca resgatado_em por criado_em (coluna correta)
-- 3. Adiciona valor a pagar (soma de valor_cobranca dos resgates)
-- =============================================================

create or replace function dashboard_anunciante(p_anunciante_id uuid default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_anunciante_id uuid;
  v_resultado jsonb;
begin
  -- Se recebeu ID, verifica se pertence ao usuário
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
    'valor_a_pagar_total', (select coalesce(sum(valor_cobranca), 0) from public.resgate where anunciante_id = v_anunciante_id and not simulado),
    'valor_a_pagar_simulado', (select coalesce(sum(valor_cobranca), 0) from public.resgate where anunciante_id = v_anunciante_id and simulado),
    'valor_a_pagar_mes', (
      select coalesce(sum(valor_cobranca), 0) from public.resgate
      where anunciante_id = v_anunciante_id
        and to_char(criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM') =
            to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM')
    ),
    'plano', (select plano from public.anunciante where id = v_anunciante_id),
    'resgates_por_mes', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'mes', mes, 'total', total, 'valor', valor, 'cobranca', cobranca
      )), '[]'::jsonb)
      from (
        select to_char(r.criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM') as mes,
               count(*) as total,
               sum(r.valor_informado) as valor,
               sum(r.valor_cobranca) as cobranca
        from public.resgate r
        where r.anunciante_id = v_anunciante_id
        group by to_char(r.criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM')
        order by mes desc
        limit 12
      ) sub
    )
  ) into v_resultado;

  return v_resultado;
end $$;

notify pgrst, 'reload schema';
```

Confirme que rodou sem erro.
