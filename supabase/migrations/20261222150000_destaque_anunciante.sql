-- Coluna de destaque para anunciantes que pagam por publicidade no site.
-- Controle manual via Supabase; futuramente pode ter validade e níveis.
alter table anunciante add column destaque boolean not null default false;
