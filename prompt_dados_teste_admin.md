# Prompt para Claude no Chrome — Dados de teste para o painel admin

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute:

```sql
-- =============================================================
-- Script de teste: simula cupons e resgates para validar o admin
-- Cria 3 meses de histórico (out, nov, dez 2026) com variação
-- =============================================================

do $$
declare
  v_clientes uuid[];
  v_anunciantes record;
  v_cliente_id uuid;
  v_cupom_id uuid;
  v_codigo text;
  v_mes_offset integer;
  v_data timestamptz;
  v_preco numeric;
  v_desconto_pct integer;
  v_faixa integer;
  v_valor_cobranca numeric;
  v_tipo text;
  v_simulado boolean;
  v_ja_resgatou boolean;
  v_i integer;
begin
  -- Pega os clientes reais (máximo 5)
  select array_agg(id) into v_clientes
  from (select id from cliente order by criado_em limit 5) sub;

  -- Se não tem clientes suficientes, cria alguns de teste
  if array_length(v_clientes, 1) is null or array_length(v_clientes, 1) < 2 then
    raise notice 'Poucos clientes encontrados. Criando clientes de teste...';
    
    insert into cliente (nome, telefone, email, comunidade_id)
    select
      'Cliente Teste ' || n,
      '7399900000' || n,
      'teste' || n || '@napraca.test',
      (select id from comunidade limit 1)
    from generate_series(1, 5) n
    on conflict do nothing;

    select array_agg(id) into v_clientes
    from (select id from cliente order by criado_em limit 5) sub;
  end if;

  -- Para cada mês (outubro, novembro, dezembro 2026)
  for v_mes_offset in 0..2 loop
    -- Para cada anunciante ativo (não de teste, limitado a 10)
    for v_anunciantes in
      select a.id as anunciante_id, a.percentual_desconto, a.plano,
             ap.id as produto_id, ap.nome as produto_nome,
             coalesce(ap.preco, 50) as produto_preco,
             coalesce(ap.percentual_desconto, a.percentual_desconto) as prod_desconto
      from anunciante a
      join anunciante_produto ap on ap.anunciante_id = a.id and ap.ativo
      where a.ativo and not a.de_teste
      limit 10
    loop
      -- Simula entre 1 e 4 cupons por produto por mês
      for v_i in 1..least(array_length(v_clientes, 1), 2 + v_mes_offset) loop
        v_cliente_id := v_clientes[v_i];
        v_data := ('2026-10-01'::date + (v_mes_offset || ' months')::interval
                   + (random() * 27 || ' days')::interval
                   + (random() * 23 || ' hours')::interval)::timestamptz;

        -- Gera código único
        v_codigo := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 10));

        v_preco := v_anunciantes.produto_preco;
        v_desconto_pct := v_anunciantes.prod_desconto;

        -- Emitir cupom
        insert into cupom (
          cliente_id, anunciante_id, codigo, status, mes_ref,
          percentual_desconto, emitido_em,
          produto_id, produto_nome, produto_preco
        ) values (
          v_cliente_id, v_anunciantes.anunciante_id, v_codigo, 'validado',
          to_char(v_data, 'YYYY-MM'),
          v_desconto_pct, v_data,
          v_anunciantes.produto_id, v_anunciantes.produto_nome, v_preco
        ) returning id into v_cupom_id;

        -- Determinar lead vs recorrente
        select exists(
          select 1 from resgate
          where cliente_id = v_cliente_id
            and anunciante_id = v_anunciantes.anunciante_id
        ) into v_ja_resgatou;

        v_tipo := case when v_ja_resgatou then 'recorrente' else 'lead' end;
        v_faixa := calcular_faixa(v_preco);
        v_valor_cobranca := valor_por_faixa(v_faixa);
        v_simulado := coalesce(v_anunciantes.plano, 'teste') = 'teste';

        -- Resgatar (80% dos cupons são resgatados, 20% expiram)
        if random() < 0.8 then
          insert into resgate (
            cupom_id, cliente_id, anunciante_id,
            valor_informado, produto, desconto_calculado, cliente_novo,
            tipo, faixa, valor_cobranca, simulado, criado_em
          ) values (
            v_cupom_id, v_cliente_id, v_anunciantes.anunciante_id,
            v_preco, v_anunciantes.produto_nome,
            round(v_preco * v_desconto_pct / 100, 2),
            not v_ja_resgatou,
            v_tipo, v_faixa, v_valor_cobranca, v_simulado,
            v_data + interval '2 hours'
          );
        else
          update cupom set status = 'expirado' where id = v_cupom_id;
        end if;

      end loop;
    end loop;
  end loop;

  raise notice 'Dados de teste inseridos com sucesso!';
end $$;

-- Verifica o resultado
select
  to_char(date_trunc('month', r.criado_em), 'YYYY-MM') as mes,
  count(*) as resgates,
  count(*) filter (where r.tipo = 'lead') as leads,
  count(*) filter (where r.tipo = 'recorrente') as recorrentes,
  sum(r.valor_cobranca) as receita_total,
  sum(r.valor_cobranca) filter (where r.simulado) as receita_simulada,
  sum(r.valor_cobranca) filter (where not r.simulado) as receita_real
from resgate r
join anunciante a on a.id = r.anunciante_id
where not a.de_teste
group by date_trunc('month', r.criado_em)
order by mes;
```

Confirme que rodou e cole o resultado da query final de verificação.
