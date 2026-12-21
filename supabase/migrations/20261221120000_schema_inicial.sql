create table comunidade (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  cidade text not null,
  criado_em timestamptz default now()
);

create table anunciante (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  categoria text not null,
  comunidade_id uuid references comunidade(id),
  percentual_desconto int not null check (percentual_desconto in (5,10,15)),
  ativo boolean default true,
  criado_em timestamptz default now()
);

create table cliente (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid references auth.users(id) unique,
  nome text not null,
  telefone text not null,
  email text,
  comunidade_id uuid references comunidade(id),
  criado_em timestamptz default now()
);

create table cupom (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references cliente(id),
  anunciante_id uuid references anunciante(id),
  codigo text unique not null,
  status text not null default 'ativo' check (status in ('ativo','validado','expirado')),
  mes_ref text not null,
  criado_em timestamptz default now(),
  unique (cliente_id, anunciante_id, mes_ref)
);

create table resgate (
  id uuid primary key default gen_random_uuid(),
  cupom_id uuid references cupom(id) unique,
  cliente_id uuid references cliente(id),
  anunciante_id uuid references anunciante(id),
  valor_informado numeric(10,2) not null,
  produto text,
  desconto_calculado numeric(10,2) not null,
  cliente_novo boolean not null,
  criado_em timestamptz default now()
);
