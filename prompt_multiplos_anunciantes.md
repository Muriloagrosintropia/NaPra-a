# Prompt para Claude no Chrome — Permitir múltiplos anunciantes por conta

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute:

```sql
-- Remove restrição de 1 anunciante por usuário (período de testes)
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

  select id into v_comunidade_id from public.comunidade limit 1;
  if not found then
    raise exception 'Nenhuma comunidade cadastrada';
  end if;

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

  insert into public.anunciante_pin (anunciante_id, pin_hash)
  values (v_anunciante.id, extensions.crypt('0000', extensions.gen_salt('bf')));

  return jsonb_build_object(
    'ok', true,
    'anunciante_id', v_anunciante.id,
    'pin', '0000',
    'mensagem', 'Estabelecimento cadastrado! PIN de teste: 0000'
  );
end $$;
```

Confirme que rodou sem erro.
