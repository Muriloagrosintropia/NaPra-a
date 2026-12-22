-- Fix: PostgREST precisa de grant na tabela, não em colunas.
-- O RLS já garante que o cliente só cria/edita o próprio registro.

revoke insert, update on cliente from authenticated;
grant insert on cliente to authenticated;
grant update on cliente to authenticated;
