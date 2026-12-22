-- Fix: protege colunas sensíveis de cliente por trigger,
-- já que PostgREST não respeita column-level grants de forma confiável.
-- Com grant na tabela inteira + este trigger, o cliente autenticado
-- pode atualizar nome e email, mas não comunidade_id, auth_user_id,
-- telefone nem criado_em.

create or replace function proteger_cliente() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_setting('role', true) = 'authenticated' then
    if new.auth_user_id <> old.auth_user_id then
      raise exception 'Não é permitido alterar auth_user_id';
    end if;
    if new.comunidade_id <> old.comunidade_id then
      raise exception 'Não é permitido trocar de comunidade';
    end if;
    if new.telefone <> old.telefone then
      raise exception 'Não é permitido alterar o telefone por aqui';
    end if;
    if new.criado_em <> old.criado_em then
      raise exception 'Não é permitido alterar a data de criação';
    end if;
  end if;
  return new;
end $$;

create trigger cliente_proteger_colunas
  before update on cliente
  for each row execute function proteger_cliente();
