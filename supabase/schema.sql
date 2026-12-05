-- English buddy schema. Paste this whole file into Supabase > SQL Editor and click Run.

create table if not exists sentences (
  id          bigint generated always as identity primary key,  -- shown in the app as S0001, S0002, ...
  korean      text not null,
  english     text not null,
  tone        text not null default 'polite' check (tone in ('polite', 'casual')),
  note        text,
  created_at  timestamptz not null default now()
);

create table if not exists examples (
  id           bigint generated always as identity primary key,
  sentence_id  bigint not null references sentences(id) on delete cascade,
  english      text not null,
  korean       text not null,
  position     smallint not null default 0
);

create table if not exists expressions (
  id           bigint generated always as identity primary key,
  sentence_id  bigint not null references sentences(id) on delete cascade,  -- which sentence it came from
  text         text not null,
  meaning      text not null,
  type         text not null check (type in ('idiom', 'word')),
  position     smallint not null default 0,
  created_at   timestamptz not null default now()
);

create index if not exists examples_sentence_idx on examples (sentence_id);
create index if not exists expressions_sentence_idx on expressions (sentence_id);
create index if not exists expressions_text_idx on expressions (lower(text));

-- Give the server's secret key (service_role) access. Newer Supabase projects don't grant this automatically.
grant usage on schema public to service_role;
grant all on table sentences, examples, expressions to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Lock the tables: with RLS on and no policies, only the server (service role key) can read/write.
alter table sentences   enable row level security;
alter table examples    enable row level security;
alter table expressions enable row level security;
