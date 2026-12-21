-- CARMAINTRACK — esquema Supabase
-- Corre este script no SQL Editor do teu projeto Supabase antes de usar a app.
-- Cada oficina só vê os seus próprios dados (Row Level Security). Uma oficina
-- tem um dono (quem paga a subscrição) e pode ter outros utilizadores (equipa).
-- O portal público do cliente lê os dados de UM veículo através da função
-- public_vehicle(token), que só devolve o necessário para essa página.

create extension if not exists pgcrypto;

-- Oficina (uma por conta) --------------------------------------------------
create table if not exists workshops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique default auth.uid() references auth.users on delete cascade,
  name text not null default 'A minha oficina',
  tagline text,
  logo_url text,
  primary_color text not null default '#0f766e',
  phone text,
  whatsapp text,
  address text,
  default_interval_km int not null default 15000,
  default_interval_months int not null default 12,
  warn_km int not null default 3000,
  warn_days int not null default 30,
  created_at timestamptz not null default now()
);

-- Paleta de cores do painel e do portal (ver src/lib/theme.js).
alter table workshops add column if not exists theme jsonb;
-- Tamanhos de etiqueta personalizados: [{ "w": 70, "h": 40, "name": "..." }] em mm.
alter table workshops add column if not exists label_sizes jsonb not null default '[]';

-- Lembretes automáticos (extra pago) e resumo semanal por email (api/cron.js).
alter table workshops add column if not exists auto_reminders boolean not null default false;
alter table workshops add column if not exists reminder_lang text not null default 'pt-PT';
alter table workshops add column if not exists weekly_digest boolean not null default true;

-- Equipa: quem pode usar cada oficina. O dono também está aqui (role 'owner').
-- Só o servidor escreve nesta tabela (api/team.js).
create table if not exists workshop_members (
  user_id uuid primary key references auth.users on delete cascade, -- cada pessoa pertence a uma só oficina
  workshop_id uuid not null references workshops on delete cascade,
  email text not null default '',
  role text not null default 'member' check (role in ('owner', 'member')),
  created_at timestamptz not null default now()
);
create index if not exists workshop_members_workshop_idx on workshop_members (workshop_id);

-- Donos das oficinas que já existiam (pode correr várias vezes).
insert into workshop_members (workshop_id, user_id, email, role)
select w.id, w.owner_id, coalesce(u.email, ''), 'owner'
from workshops w join auth.users u on u.id = w.owner_id
on conflict (user_id) do nothing;

-- Cada oficina nova junta logo o dono à equipa.
create or replace function add_owner_member() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into workshop_members (workshop_id, user_id, email, role)
  values (new.id, new.owner_id, coalesce((select email from auth.users where id = new.owner_id), ''), 'owner')
  on conflict (user_id) do nothing;
  return new;
end;
$$;
drop trigger if exists workshops_add_owner on workshops;
create trigger workshops_add_owner after insert on workshops
  for each row execute function add_owner_member();

-- Ninguém da equipa pode passar a dono a partir da app (o servidor pode).
create or replace function workshops_keep_owner() returns trigger
language plpgsql as $$
begin
  if new.owner_id is distinct from old.owner_id and auth.uid() is not null then
    raise exception 'O dono da oficina não pode ser alterado.';
  end if;
  return new;
end;
$$;
drop trigger if exists workshops_keep_owner on workshops;
create trigger workshops_keep_owner before update on workshops
  for each row execute function workshops_keep_owner();

-- Oficina da pessoa com sessão iniciada: aquela de que faz parte (ou é dona).
create or replace function my_workshop_id() returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select workshop_id from workshop_members where user_id = auth.uid()),
    (select id from workshops where owner_id = auth.uid())
  )
$$;

-- Clientes ----------------------------------------------------------------
create table if not exists clients (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null default my_workshop_id() references workshops on delete cascade,
  name text not null,
  phone text,
  email text,
  notes text,
  created_at timestamptz not null default now()
);

-- Veículos ----------------------------------------------------------------
create table if not exists vehicles (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null default my_workshop_id() references workshops on delete cascade,
  client_id uuid references clients on delete set null,
  plate text not null,
  make text,
  model text,
  year int,
  photo_url text,
  current_km int not null default 0,
  reminders_enabled boolean not null default true,
  -- 96 bits aleatórios: o link do portal não é adivinhável
  public_token text not null unique default encode(gen_random_bytes(12), 'hex'),
  created_at timestamptz not null default now()
);

-- Serviços / revisões -------------------------------------------------------
create table if not exists services (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null default my_workshop_id() references workshops on delete cascade,
  vehicle_id uuid not null references vehicles on delete cascade,
  date date not null default current_date,
  km int,
  title text not null default 'Revisão',
  oil text,
  filters text[] not null default '{}',
  extras jsonb not null default '[]', -- [{ "name": "...", "note": "..." }]
  notes text,
  next_km int,
  next_date date,
  created_at timestamptz not null default now()
);

-- Nomes antigos dos filtros -> nomes atuais (pode correr várias vezes).
update services set filters = array(
  select case f
    when 'Óleo' then 'Filtro de óleo'
    when 'Ar do motor' then 'Filtro de ar'
    when 'Ar da cabine' then 'Filtro de habitáculo'
    when 'Combustível' then 'Filtro de combustível'
    else f end
  from unnest(filters) as f
)
where filters && array['Óleo', 'Ar do motor', 'Ar da cabine', 'Combustível'];

create index if not exists vehicles_workshop_idx on vehicles (workshop_id);
create index if not exists services_vehicle_idx on services (vehicle_id, date desc);

-- Subscrições (Stripe) -------------------------------------------------------
-- Escrita só pelo servidor (service role, em api/*.js). Cada conta só lê a sua.
create table if not exists subscriptions (
  user_id uuid primary key references auth.users on delete cascade,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  status text not null,
  plan text,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  updated_at timestamptz not null default now()
);
-- Extra "lembretes automáticos": é outra subscrição no Stripe (pode ser mensal
-- com o plano anual), guardada na mesma linha.
alter table subscriptions add column if not exists addon_subscription_id text unique;
alter table subscriptions add column if not exists addon_status text;
alter table subscriptions add column if not exists addon_period_end timestamptz;

-- 'past_due' dá alguns dias de tolerância enquanto o Stripe tenta cobrar de novo.
-- Vale a subscrição do dono da oficina (para toda a equipa) ou a da própria conta
-- (dono que ainda não tem oficina criada).
create or replace function has_active_subscription() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from subscriptions
    where status in ('active', 'trialing', 'past_due')
      and user_id in (auth.uid(), (select owner_id from workshops where id = my_workshop_id()))
  )
$$;

-- Subscrição que vale para quem tem sessão iniciada (a do dono, para a equipa),
-- sem os ids do Stripe. Usada pela app em vez de ler a tabela diretamente.
create or replace function my_subscription() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'status', s.status,
    'plan', s.plan,
    'current_period_end', s.current_period_end,
    'cancel_at_period_end', s.cancel_at_period_end,
    'addon_status', s.addon_status,
    'addon_period_end', s.addon_period_end,
    'has_stripe', s.stripe_customer_id is not null,
    'is_owner', s.user_id = auth.uid()
  )
  from subscriptions s
  where s.user_id = coalesce((select owner_id from workshops where id = my_workshop_id()), auth.uid())
$$;
revoke all on function my_subscription() from public;
grant execute on function my_subscription() to authenticated;

-- Fotografias dos veículos -------------------------------------------------
-- Os ficheiros ficam no Supabase Storage (bucket privado "vehicle-photos"),
-- numa pasta por oficina: <workshop_id>/<vehicle_id>/<id>.jpg
create table if not exists vehicle_photos (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null default my_workshop_id() references workshops on delete cascade,
  vehicle_id uuid not null references vehicles on delete cascade,
  path text not null,
  created_at timestamptz not null default now()
);
create index if not exists vehicle_photos_vehicle_idx on vehicle_photos (vehicle_id, created_at);

insert into storage.buckets (id, name, public)
values ('vehicle-photos', 'vehicle-photos', false)
on conflict (id) do nothing;

-- Lembretes enviados ------------------------------------------------------
-- Automáticos (SMS, api/cron.js, escritos pelo servidor) e os enviados à mão
-- pelo WhatsApp (escritos pela app). Partilhados por toda a equipa.
create table if not exists reminder_log (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null default my_workshop_id() references workshops on delete cascade,
  vehicle_id uuid not null references vehicles on delete cascade,
  service_id uuid references services on delete cascade, -- revisão a que o lembrete se refere
  kind text not null check (kind in ('soon', 'overdue')),
  channel text not null check (channel in ('sms', 'whatsapp')),
  status text not null default 'sent' check (status in ('sent', 'failed')),
  phone text,
  segments int not null default 0, -- partes de SMS cobradas
  error text,
  provider_id text,
  sent_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists reminder_log_workshop_idx on reminder_log (workshop_id, created_at desc);
-- Um lembrete de cada tipo por revisão.
create unique index if not exists reminder_log_once on reminder_log (vehicle_id, service_id, kind) where status = 'sent';

-- Mensagens das oficinas para a equipa do Carmaintrack -----------------------
-- Sugestões, problemas, reclamações... (página "Ajuda e contacto", api/feedback.js).
-- Escritas só pelo servidor, que também as envia por email (FEEDBACK_EMAIL).
-- Quem as escreveu pode lê-las (histórico na mesma página). Para acompanhar,
-- muda o estado no Table Editor: nova -> lida -> respondida -> resolvida.
create table if not exists feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete set null,
  workshop_id uuid references workshops on delete set null,
  email text not null default '',
  kind text not null check (kind in ('sugestao', 'problema', 'reclamacao', 'elogio', 'outro')),
  message text not null check (char_length(message) between 1 and 5000),
  status text not null default 'nova' check (status in ('nova', 'lida', 'respondida', 'resolvida')),
  context jsonb, -- língua, página, plano, browser
  created_at timestamptz not null default now()
);
create index if not exists feedback_created_idx on feedback (created_at desc);
create index if not exists feedback_user_idx on feedback (user_id, created_at desc);

-- Identificação pela matrícula (api/plate-lookup.js) ------------------------
-- Cache partilhada das consultas ao serviço de matrículas; só o servidor
-- (service role) lê e escreve, por isso tem RLS sem políticas.
create table if not exists plate_lookups (
  plate text primary key,
  data jsonb not null,
  fetched_at timestamptz not null default now()
);
alter table plate_lookups enable row level security;

-- Row Level Security ------------------------------------------------------
alter table workshops enable row level security;
alter table clients enable row level security;
alter table vehicles enable row level security;
alter table services enable row level security;
alter table subscriptions enable row level security;
alter table vehicle_photos enable row level security;
alter table workshop_members enable row level security;
alter table reminder_log enable row level security;
alter table feedback enable row level security;

-- Sem subscrição ativa, a conta deixa de ler e escrever os dados da oficina.

-- A equipa lê e altera a oficina; só o dono a cria (uma vez) ou apaga.
drop policy if exists workshops_owner on workshops;
drop policy if exists workshops_team_read on workshops;
-- (owner_id = auth.uid(): o dono vê a oficina que acabou de criar, no mesmo
-- pedido em que a cria, antes de my_workshop_id() a conhecer.)
create policy workshops_team_read on workshops for select
  using ((id = my_workshop_id() or owner_id = auth.uid()) and has_active_subscription());
drop policy if exists workshops_team_update on workshops;
create policy workshops_team_update on workshops for update
  using (id = my_workshop_id() and has_active_subscription())
  with check (id = my_workshop_id() and has_active_subscription());
drop policy if exists workshops_owner_insert on workshops;
create policy workshops_owner_insert on workshops for insert
  with check (
    owner_id = auth.uid() and has_active_subscription()
    and not exists (select 1 from workshop_members where user_id = auth.uid())
  );
drop policy if exists workshops_owner_delete on workshops;
create policy workshops_owner_delete on workshops for delete
  using (owner_id = auth.uid());

drop policy if exists workshop_members_team on workshop_members;
create policy workshop_members_team on workshop_members for select
  using (workshop_id = my_workshop_id() and has_active_subscription());

-- A equipa vê todos os lembretes e regista os que envia pelo WhatsApp.
drop policy if exists reminder_log_team_read on reminder_log;
create policy reminder_log_team_read on reminder_log for select
  using (workshop_id = my_workshop_id() and has_active_subscription());
drop policy if exists reminder_log_team_insert on reminder_log;
create policy reminder_log_team_insert on reminder_log for insert
  with check (workshop_id = my_workshop_id() and has_active_subscription() and channel = 'whatsapp' and status = 'sent');

-- Cada pessoa lê as mensagens que enviou (só o servidor as escreve).
drop policy if exists feedback_read_own on feedback;
create policy feedback_read_own on feedback for select
  using (user_id = auth.uid());

drop policy if exists clients_owner on clients;
create policy clients_owner on clients for all
  using (workshop_id = my_workshop_id() and has_active_subscription())
  with check (workshop_id = my_workshop_id() and has_active_subscription());

drop policy if exists vehicles_owner on vehicles;
create policy vehicles_owner on vehicles for all
  using (workshop_id = my_workshop_id() and has_active_subscription())
  with check (workshop_id = my_workshop_id() and has_active_subscription());

drop policy if exists services_owner on services;
create policy services_owner on services for all
  using (workshop_id = my_workshop_id() and has_active_subscription())
  with check (workshop_id = my_workshop_id() and has_active_subscription());

drop policy if exists vehicle_photos_owner on vehicle_photos;
create policy vehicle_photos_owner on vehicle_photos for all
  using (workshop_id = my_workshop_id() and has_active_subscription())
  with check (workshop_id = my_workshop_id() and has_active_subscription());

-- Ficheiros: cada oficina só lê e escreve na sua pasta do bucket.
drop policy if exists vehicle_photos_files on storage.objects;
create policy vehicle_photos_files on storage.objects for all to authenticated
  using (
    bucket_id = 'vehicle-photos'
    and (storage.foldername(name))[1] = public.my_workshop_id()::text
    and public.has_active_subscription()
  )
  with check (
    bucket_id = 'vehicle-photos'
    and (storage.foldername(name))[1] = public.my_workshop_id()::text
    and public.has_active_subscription()
  );

drop policy if exists subscriptions_read_own on subscriptions;
create policy subscriptions_read_own on subscriptions for select
  using (user_id = auth.uid());

-- Portal público ----------------------------------------------------------
create or replace function public_vehicle(p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
declare
  v vehicles;
  w workshops;
  owner_name text;
begin
  select * into v from vehicles where public_token = p_token;
  if not found then
    return null;
  end if;
  select * into w from workshops where id = v.workshop_id;
  -- Com a subscrição da oficina cancelada, o portal deixa de mostrar dados.
  if not exists (
    select 1 from subscriptions
    where user_id = w.owner_id and status in ('active', 'trialing', 'past_due')
  ) then
    return null;
  end if;
  select name into owner_name from clients where id = v.client_id;

  return json_build_object(
    'vehicle', json_build_object(
      'plate', v.plate, 'make', v.make, 'model', v.model, 'year', v.year,
      'photo_url', v.photo_url, 'current_km', v.current_km),
    'owner_name', owner_name,
    'workshop', json_build_object(
      'name', w.name, 'tagline', w.tagline, 'logo_url', w.logo_url,
      'primary_color', w.primary_color, 'theme', w.theme, 'phone', w.phone, 'whatsapp', w.whatsapp,
      'address', w.address, 'warn_km', w.warn_km, 'warn_days', w.warn_days),
    'services', coalesce((
      select json_agg(json_build_object(
        'id', s.id, 'date', s.date, 'km', s.km, 'title', s.title, 'oil', s.oil,
        'filters', s.filters, 'extras', s.extras, 'notes', s.notes,
        'next_km', s.next_km, 'next_date', s.next_date, 'created_at', s.created_at)
        order by s.date desc, s.created_at desc)
      from services s where s.vehicle_id = v.id), '[]'::json)
  );
end;
$$;

revoke all on function public_vehicle(text) from public;
grant execute on function public_vehicle(text) to anon, authenticated;
