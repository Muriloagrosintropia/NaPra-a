# Prompt para Claude no Chrome — Maior desconto dos produtos no card

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute:

```sql
-- =============================================================
-- Função que retorna anunciantes com o maior desconto dos produtos
-- Usada na landing page e na página de lojas
-- =============================================================
create or replace function listar_anunciantes()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return (
    select coalesce(jsonb_agg(to_jsonb(t) order by t.nota_media desc nulls last, t.total_avaliacoes desc), '[]'::jsonb)
    from (
      select
        a.id,
        a.nome,
        a.categoria,
        a.descricao,
        a.logo_url,
        a.nota_media,
        a.total_avaliacoes,
        a.destaque,
        coalesce(
          (select max(p.percentual_desconto) from public.anunciante_produto p where p.anunciante_id = a.id and p.ativo and p.percentual_desconto is not null),
          a.percentual_desconto
        ) as max_desconto,
        jsonb_build_object('nome', com.nome, 'cidade', com.cidade) as comunidade
      from public.anunciante a
      left join public.comunidade com on com.id = a.comunidade_id
      where a.ativo
      order by a.nota_media desc nulls last, a.total_avaliacoes desc
    ) t
  );
end $$;

grant execute on function listar_anunciantes() to anon, authenticated;

notify pgrst, 'reload schema';
```

Confirme que rodou sem erro.
