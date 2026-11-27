-- MobilPress DB 스키마 (Neon Postgres)
-- Neon 콘솔 SQL Editor 또는 psql 로 실행하세요. (여러 번 실행해도 안전)
-- 전제: Neon Auth 활성화 (사용자는 neon_auth 스키마에 저장됨),
--       Data API 활성화 (RLS 기반 접근).
--
-- 권한 모델:
--   admin — 데이터 입력/수정/삭제 + 조회
--   staff — 데이터 입력/수정 + 조회 (삭제 불가)
--   user  — 데이터 조회만 (신규 가입자 기본값)
-- 지점 범위(user_roles.branch_code, 2026-11-27 카드 3): null = 전 지점, 값이 있으면 그 지점의
--   실적·고객만 조회·입력·수정. admin 은 항상 전 지점. 감사 로그 조회는 admin 만.
-- 모든 입력/수정/삭제는 audit_logs 에 자동 기록됩니다.

-- ─────────────────────────────────────────────
-- 1. 고객 (customers)
-- ─────────────────────────────────────────────
create table if not exists public.customers (
  id                   uuid primary key default gen_random_uuid(),
  company_name         text not null,
  business_type        text not null default '',
  contact_name         text not null default '',
  area                 text not null default '',
  branch_info          text not null default '',
  monthly_demand       integer not null default 0,
  current_press_vendor text not null default '',
  market_price         text not null default '',
  insight              text not null default '',
  status               text not null default 'prospect' check (status in ('prospect', 'active')),
  last_visit_date      date,
  owner_id             text not null default (auth.user_id()),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

-- ─────────────────────────────────────────────
-- 1b. 지점·거점·서비스 차량 마스터 (sql/2026-11-27_branch_vehicle.sql 과 동일)
--     코드는 IATA 우선, 예외 JBD·KRG. JKT 는 본사(hq) 전용 — 실적 선택지에서 제외.
--     RLS: authenticated 읽기 전용, 쓰기 정책은 admin 만(5. RLS 참고, 카드 3 sql/2026-11-27_branch_scope.sql).
--     앱은 src/lib/branches.ts 상수를 씁니다(값은 아래 insert 와 같아야 함 — tests/mobile-cards.mjs 정적 검사).
-- ─────────────────────────────────────────────
create table if not exists public.branches (
  code       text primary key,
  name_ko    text not null,
  name_id    text not null,
  kind       text not null check (kind in ('branch', 'site', 'hq')),
  start_date date,
  active     boolean not null default true
);
insert into public.branches (code, name_ko, name_id, kind) values
  ('JBD', '자보데타벡', 'Jabodetabek', 'branch'),
  ('SUB', '수라바야', 'Surabaya', 'branch'),
  ('SRG', '스마랑', 'Semarang', 'branch'),
  ('TKG', '람풍', 'Lampung', 'branch'),
  ('BPN', '발릭파판', 'Balikpapan', 'branch'),
  ('JKT', '자카르타 본사', 'Jakarta (Kantor Pusat)', 'hq'),
  ('KRG', '까라왕', 'Karawang', 'site')
on conflict (code) do nothing;

create table if not exists public.vehicles (
  code        text primary key,
  branch_code text not null references public.branches (code),
  site_code   text references public.branches (code),
  label       text not null default '',   -- 번호판 미정 → '1호차'·'2호차'
  active      boolean not null default true
);
insert into public.vehicles (code, branch_code, site_code, label) values
  ('MP01', 'JBD', 'KRG', '1호차'),
  ('MP02', 'SRG', null, '2호차')
on conflict (code) do nothing;

-- 고객 지점 (null = 미배정). branches 보다 먼저 만들어지는 customers 라 여기서 컬럼을 붙인다.
-- 기존 고객 JBD 백필은 sql/2026-11-27_branch_scope.sql 에만 있습니다(새 설치에는 백필할 행이 없음).
alter table public.customers add column if not exists branch_code text references public.branches (code);

-- ─────────────────────────────────────────────
-- 2. 타이어 장착 실적 (installations)
-- ─────────────────────────────────────────────
create table if not exists public.installations (
  id               uuid primary key default gen_random_uuid(),
  work_date        date not null,
  distributor      text not null default '',
  customer_name    text not null,
  product          text not null default '',
  rim_size         text not null default '',
  qty              integer not null default 1,
  serial_numbers   text not null default '',
  work_time        text not null default '',
  odometer         text not null default '',   -- 주행거리계 (hr)
  install_area     text not null default '',   -- 장착 지역 (작업지시서 Lokasi)
  location_url     text not null default '',   -- 구글 위치 (lat,lng 또는 Maps 링크)
  worker           text not null default '',   -- 작업자
  entered_by       text not null default '',   -- 입력자 (앱이 로그인 사용자 이름으로 자동 기록)
  status           text not null default 'completed' check (status in ('completed', 'pending', 'cancelled')),
  note             text not null default '',
  odometer_file_id   text not null default '',   -- 주행거리계 사진 (Drive 파일 ID)
  odometer_file_name text not null default '',
  tire_price       bigint not null default 0,   -- 타이어 판매가 (건별 총액)
  service_fee      bigint not null default 0,
  mobilization_fee bigint not null default 0,
  discount_rate    integer not null default 0,
  received_amount  bigint not null default 0,   -- 청구·수령 예정액 (자동: service_fee × (100 − discount_rate)/100 + mobilization_fee)
  collected_amount bigint not null default 0,   -- 실제 수금액
  collected_date   date,                        -- 수금일 (null = 미기록)
  payment_status   text not null default 'unpaid' check (payment_status in ('unpaid', 'partial', 'paid', 'waived')),
  adjust_reason    text not null default '',    -- 차이 사유 / 수령 예정액 수동 조정 사유
  branch_code      text references public.branches (code),   -- 지점 (null = 미배정)
  site_code        text references public.branches (code),   -- 거점 (선택)
  vehicle_code     text references public.vehicles (code),   -- 서비스 차량 (선택)
  owner_id         text not null default (auth.user_id()),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- 기존 테이블에 작업자/입력자/주행거리계 컬럼 추가 (재실행 안전)
alter table public.installations add column if not exists worker text not null default '';
alter table public.installations add column if not exists entered_by text not null default '';
alter table public.installations add column if not exists odometer text not null default '';
-- 주행거리계 사진 / 타이어 판매가 컬럼 추가 (재실행 안전, sql/2026-09-01_odometer_photo.sql 과 동일)
alter table public.installations add column if not exists odometer_file_id text not null default '';
alter table public.installations add column if not exists odometer_file_name text not null default '';
alter table public.installations add column if not exists tire_price bigint not null default 0;
-- 장착 위치 컬럼 추가 (재실행 안전, sql/2026-09-10_installation_location.sql 과 동일)
alter table public.installations add column if not exists install_area text not null default '';
alter table public.installations add column if not exists location_url text not null default '';
-- 지점·거점·서비스 차량 컬럼 추가 (재실행 안전, sql/2026-11-27_branch_vehicle.sql 과 동일 — 기존 행 백필은 그 파일에만 있음)
alter table public.installations add column if not exists branch_code text references public.branches (code);
alter table public.installations add column if not exists site_code text references public.branches (code);
alter table public.installations add column if not exists vehicle_code text references public.vehicles (code);
-- 수금 컬럼 추가 (재실행 안전, sql/2026-11-27_collection.sql 과 동일 — 기존 행 백필(수금 완료·수금액 = 수령액)은 그 파일에만 있음)
alter table public.installations add column if not exists collected_amount bigint not null default 0;
alter table public.installations add column if not exists collected_date date;
alter table public.installations add column if not exists payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'partial', 'paid', 'waived'));
alter table public.installations add column if not exists adjust_reason text not null default '';

-- ─────────────────────────────────────────────
-- 2b. 예산 집행 (budget_entries) — 인도네시아어 정본
-- ─────────────────────────────────────────────
create table if not exists public.budget_entries (
  id          uuid primary key default gen_random_uuid(),
  category    text not null default '',   -- 구분 (Kendaraan & Mesin / Tools & Perlengkapan / Anggaran Operasional)
  entry_date  date,                        -- 날짜 (없을 수 있음)
  item        text not null default '',    -- 항목
  amount      bigint not null default 0,   -- 금액 (Rp)
  note        text not null default '',    -- 비고
  entered_by  text not null default '',    -- 입력자 (앱이 로그인 사용자 이름으로 자동 기록)
  owner_id    text not null default (auth.user_id()),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- updated_at 자동 갱신 트리거
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists customers_set_updated_at on public.customers;
create trigger customers_set_updated_at
  before update on public.customers
  for each row execute function public.set_updated_at();

drop trigger if exists installations_set_updated_at on public.installations;
create trigger installations_set_updated_at
  before update on public.installations
  for each row execute function public.set_updated_at();

drop trigger if exists budget_entries_set_updated_at on public.budget_entries;
create trigger budget_entries_set_updated_at
  before update on public.budget_entries
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────
-- 3. 역할 (user_roles) — admin / staff / user
--    가입만 하면 기본 'user'(조회 전용)이며, 행이 없어도 user 로 취급됩니다.
--    승격은 콘솔 SQL Editor 에서 (USER_ID 는 콘솔 Auth → Users 에서 확인):
--      insert into public.user_roles (user_id, role) values ('<USER_ID>', 'admin')  -- 또는 'staff'
--        on conflict (user_id) do update set role = excluded.role;
-- ─────────────────────────────────────────────
create table if not exists public.user_roles (
  user_id     text primary key,
  role        text not null default 'user' check (role in ('admin', 'staff', 'user')),
  branch_code text references public.branches (code),   -- 담당 지점 (null = 전 지점)
  created_at  timestamptz not null default now()
);
alter table public.user_roles add column if not exists branch_code text references public.branches (code);

-- 기존 테이블에 admin 역할 허용 (재실행 안전)
alter table public.user_roles drop constraint if exists user_roles_role_check;
alter table public.user_roles add constraint user_roles_role_check
  check (role in ('admin', 'staff', 'user'));

-- 현재 요청 사용자가 입력/수정 가능(staff 이상)인지 검사 (RLS 정책에서 사용).
-- security definer: user_roles 의 RLS 와 무관하게 조회 가능해야 하므로.
create or replace function public.is_staff()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.user_id() and role in ('admin', 'staff')
  )
$$;

-- 현재 요청 사용자가 삭제 가능(admin)인지 검사.
create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.user_id() and role = 'admin'
  )
$$;

-- 현재 요청 사용자가 지점 b 의 행에 접근 가능한지 (RLS 정책에서 사용).
-- admin 이거나 담당 지점이 null(또는 user_roles 행 없음)이면 전 지점, 아니면 b = 본인 지점일 때만.
-- 지점이 정해진 계정에는 지점 미배정(null) 행이 보이지 않는다.
create or replace function public.can_access_branch(b text)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select public.is_admin()
      or coalesce(
           (select r.branch_code is null or coalesce(r.branch_code = b, false)
              from public.user_roles r
             where r.user_id = auth.user_id()),
           true)
$$;
grant execute on function public.can_access_branch(text) to authenticated;

-- ─────────────────────────────────────────────
-- 4. 감사 로그 (audit_logs) — 입력/수정/삭제 자동 기록
--    Data API 로는 조회만 가능하며, 기록은 트리거가 담당합니다.
-- ─────────────────────────────────────────────
create table if not exists public.audit_logs (
  id         bigint generated always as identity primary key,
  table_name text not null,
  record_id  uuid,
  action     text not null check (action in ('insert', 'update', 'delete')),
  changed_by text not null,          -- Neon Auth user id (SQL Editor 직접 수정 시 'console')
  old_data   jsonb,
  new_data   jsonb,
  changed_at timestamptz not null default now()
);

create index if not exists audit_logs_record_idx on public.audit_logs (table_name, record_id);
create index if not exists audit_logs_changed_at_idx on public.audit_logs (changed_at desc);

-- security definer: authenticated 역할에 insert 권한을 주지 않아도 기록되도록.
create or replace function public.log_changes()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    insert into public.audit_logs (table_name, record_id, action, changed_by, old_data, new_data)
    values (tg_table_name, old.id, 'delete', coalesce(auth.user_id(), 'console'), to_jsonb(old), null);
    return old;
  elsif tg_op = 'UPDATE' then
    insert into public.audit_logs (table_name, record_id, action, changed_by, old_data, new_data)
    values (tg_table_name, new.id, 'update', coalesce(auth.user_id(), 'console'), to_jsonb(old), to_jsonb(new));
    return new;
  else
    insert into public.audit_logs (table_name, record_id, action, changed_by, old_data, new_data)
    values (tg_table_name, new.id, 'insert', coalesce(auth.user_id(), 'console'), null, to_jsonb(new));
    return new;
  end if;
end $$;

drop trigger if exists customers_audit on public.customers;
create trigger customers_audit
  after insert or update or delete on public.customers
  for each row execute function public.log_changes();

drop trigger if exists installations_audit on public.installations;
create trigger installations_audit
  after insert or update or delete on public.installations
  for each row execute function public.log_changes();

drop trigger if exists budget_entries_audit on public.budget_entries;
create trigger budget_entries_audit
  after insert or update or delete on public.budget_entries
  for each row execute function public.log_changes();

-- ─────────────────────────────────────────────
-- 4b. 접속 기록 (access_logs) — 로그인 시 자동 기록
--     neon_auth."session" 은 로그아웃/만료 시 행이 삭제되므로
--     영구 이력 보관을 위해 별도 테이블에 복사한다.
-- ─────────────────────────────────────────────
create table if not exists public.access_logs (
  id          bigint generated always as identity primary key,
  user_id     text not null,
  email       text not null default '',
  user_name   text not null default '',
  event       text not null default 'login' check (event in ('login', 'logout')),
  ip_address  text not null default '',
  user_agent  text not null default '',
  occurred_at timestamptz not null default now(),
  -- 같은 세션의 login/logout 행을 짝지어 체류시간을 계산하기 위한 식별자.
  -- neon_auth."session" 은 PK 컬럼명이 확실치 않아, 항상 존재가 보장되는
  -- userId + createdAt 조합으로 세션마다 고유한 값을 만든다.
  session_id  text not null default ''
);

create index if not exists access_logs_user_idx on public.access_logs (user_id, occurred_at desc);
create index if not exists access_logs_time_idx on public.access_logs (occurred_at desc);
create index if not exists access_logs_session_idx on public.access_logs (session_id);

-- security definer: authenticated 에 insert 권한을 주지 않아도 기록되도록.
create or replace function public.log_login()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  v_email text;
  v_name  text;
begin
  select email, name into v_email, v_name from neon_auth."user" where id = new."userId";
  insert into public.access_logs (user_id, email, user_name, event, ip_address, user_agent, occurred_at, session_id)
  values (new."userId", coalesce(v_email, ''), coalesce(v_name, ''), 'login',
          coalesce(new."ipAddress", ''), coalesce(new."userAgent", ''),
          coalesce(new."createdAt", now()), new."userId" || ':' || new."createdAt"::text);
  return new;
end $$;

drop trigger if exists session_access_log on neon_auth."session";
create trigger session_access_log
  after insert on neon_auth."session"
  for each row execute function public.log_login();

-- 로그아웃(세션 종료) 기록 — neon_auth."session" 행은 로그아웃/만료 시 삭제되므로
-- AFTER DELETE 트리거로 종료 시점을 남겨 체류시간(로그인~로그아웃) 계산에 사용한다.
create or replace function public.log_logout()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  v_email text;
  v_name  text;
begin
  select email, name into v_email, v_name from neon_auth."user" where id = old."userId";
  insert into public.access_logs (user_id, email, user_name, event, ip_address, user_agent, occurred_at, session_id)
  values (old."userId", coalesce(v_email, ''), coalesce(v_name, ''), 'logout',
          coalesce(old."ipAddress", ''), coalesce(old."userAgent", ''),
          now(), old."userId" || ':' || old."createdAt"::text);
  return old;
end $$;

drop trigger if exists session_access_logout on neon_auth."session";
create trigger session_access_logout
  after delete on neon_auth."session"
  for each row execute function public.log_logout();

-- ─────────────────────────────────────────────
-- 4c. 사용자 디렉터리 뷰 — audit_logs.changed_by(UUID) → 이메일 표시용
-- ─────────────────────────────────────────────
create or replace view public.user_directory as
  select id as user_id, email, name from neon_auth."user";

-- ─────────────────────────────────────────────
-- 4d. 회원관리 뷰 — 앱의 "회원관리" 탭(admin 전용) 목록
--     뷰는 소유자 권한으로 동작하므로 user_roles 의 RLS 를 우회해 전체 역할을 읽을 수 있다.
--     대신 where 절의 is_admin() 게이트가 admin 이 아닌 계정에는 0행을 돌려준다.
-- ─────────────────────────────────────────────
-- neon_auth."user".id 는 uuid, user_roles/access_logs 의 user_id 는 text(auth.user_id() 반환형)
-- 이므로 조인·비교 전에 u.id 를 text 로 캐스팅한다. 뷰가 돌려주는 user_id 도 text 로 통일.
-- (컬럼 타입이 바뀌면 create or replace 가 실패하므로 먼저 drop 한다 — 재실행 안전용.)
drop view if exists public.user_accounts;
create view public.user_accounts as
  select
    u.id::text               as user_id,
    u.email,
    u.name,
    coalesce(r.role, 'user') as role,
    r.branch_code,
    u."createdAt"            as created_at,
    (select max(l.occurred_at)
       from public.access_logs l
      where l.user_id = u.id::text and l.event = 'login') as last_login_at
  from neon_auth."user" u
  left join public.user_roles r on r.user_id = u.id::text
  where public.is_admin();

-- ─────────────────────────────────────────────
-- 5. RLS (Row Level Security)
--    조회: 로그인 사용자 전원(customers·installations 는 담당 지점 범위) / 입력·수정: staff 이상 / 삭제: admin 만
-- ─────────────────────────────────────────────
alter table public.customers enable row level security;
alter table public.installations enable row level security;
alter table public.budget_entries enable row level security;
alter table public.user_roles enable row level security;
alter table public.audit_logs enable row level security;

-- 예전 전원-쓰기 정책 제거 (재실행 안전)
drop policy if exists customers_all on public.customers;
drop policy if exists installations_all on public.installations;

-- customers: 조회는 담당 지점 범위, 쓰기는 staff + 담당 지점(USING·WITH CHECK — 다른 지점으로 옮기기도 차단)
drop policy if exists customers_select on public.customers;
create policy customers_select on public.customers
  for select to authenticated using (public.can_access_branch(branch_code));

drop policy if exists customers_insert on public.customers;
create policy customers_insert on public.customers
  for insert to authenticated with check (public.is_staff() and public.can_access_branch(branch_code));

drop policy if exists customers_update on public.customers;
create policy customers_update on public.customers
  for update to authenticated
  using (public.is_staff() and public.can_access_branch(branch_code))
  with check (public.is_staff() and public.can_access_branch(branch_code));

drop policy if exists customers_delete on public.customers;
create policy customers_delete on public.customers
  for delete to authenticated using (public.is_admin());

-- installations: 조회는 담당 지점 범위, 쓰기는 staff + 담당 지점(USING·WITH CHECK — 다른 지점으로 옮기기도 차단)
drop policy if exists installations_select on public.installations;
create policy installations_select on public.installations
  for select to authenticated using (public.can_access_branch(branch_code));

drop policy if exists installations_insert on public.installations;
create policy installations_insert on public.installations
  for insert to authenticated with check (public.is_staff() and public.can_access_branch(branch_code));

drop policy if exists installations_update on public.installations;
create policy installations_update on public.installations
  for update to authenticated
  using (public.is_staff() and public.can_access_branch(branch_code))
  with check (public.is_staff() and public.can_access_branch(branch_code));

drop policy if exists installations_delete on public.installations;
create policy installations_delete on public.installations
  for delete to authenticated using (public.is_admin());

-- budget_entries: 조회는 전원, 쓰기는 staff, 삭제는 admin
drop policy if exists budget_entries_select on public.budget_entries;
create policy budget_entries_select on public.budget_entries
  for select to authenticated using (true);

drop policy if exists budget_entries_insert on public.budget_entries;
create policy budget_entries_insert on public.budget_entries
  for insert to authenticated with check (public.is_staff());

drop policy if exists budget_entries_update on public.budget_entries;
create policy budget_entries_update on public.budget_entries
  for update to authenticated using (public.is_staff()) with check (public.is_staff());

drop policy if exists budget_entries_delete on public.budget_entries;
create policy budget_entries_delete on public.budget_entries
  for delete to authenticated using (public.is_admin());

-- user_roles: 본인 역할은 누구나 조회, 전체 조회·변경은 admin 만(앱의 회원관리 탭).
-- 본인 역할 변경은 정책에서 막는다 — 마지막 admin 이 스스로 권한을 잃고 아무도 되돌릴 수
-- 없게 되는 사고를 방지하기 위함(그 경우의 복구 수단은 SQL Editor).
drop policy if exists user_roles_select_own on public.user_roles;
create policy user_roles_select_own on public.user_roles
  for select to authenticated using (user_id = auth.user_id());

drop policy if exists user_roles_select_admin on public.user_roles;
create policy user_roles_select_admin on public.user_roles
  for select to authenticated using (public.is_admin());

drop policy if exists user_roles_insert_admin on public.user_roles;
create policy user_roles_insert_admin on public.user_roles
  for insert to authenticated
  with check (public.is_admin() and user_id <> auth.user_id());

drop policy if exists user_roles_update_admin on public.user_roles;
create policy user_roles_update_admin on public.user_roles
  for update to authenticated
  using (public.is_admin() and user_id <> auth.user_id())
  with check (public.is_admin() and user_id <> auth.user_id());

-- audit_logs: 조회는 admin 만(지점 계정이 다른 지점 데이터를 보지 않도록), API 로는 쓰기 불가 (트리거가 기록)
drop policy if exists audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs
  for select to authenticated using (public.is_admin());

-- branches·vehicles: 로그인 사용자 읽기 전용, 쓰기 정책은 admin 만(grant 는 select 만 — 변경은 SQL Editor)
alter table public.branches enable row level security;
alter table public.vehicles enable row level security;

drop policy if exists branches_select on public.branches;
create policy branches_select on public.branches
  for select to authenticated using (true);

drop policy if exists branches_write_admin on public.branches;
create policy branches_write_admin on public.branches
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists vehicles_select on public.vehicles;
create policy vehicles_select on public.vehicles
  for select to authenticated using (true);

drop policy if exists vehicles_write_admin on public.vehicles;
create policy vehicles_write_admin on public.vehicles
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

alter table public.access_logs enable row level security;

-- access_logs: 본인 기록은 누구나, 전체 조회는 admin 만. API 로는 쓰기 불가(트리거가 기록).
drop policy if exists access_logs_select on public.access_logs;
create policy access_logs_select on public.access_logs
  for select to authenticated
  using (user_id = auth.user_id() or public.is_admin());

grant select on public.access_logs, public.user_directory, public.user_accounts to authenticated;

-- 익명(anonymous) 접근은 정책을 만들지 않음 → 기본 차단.

grant usage on schema public to authenticated;
grant all on public.customers, public.installations, public.budget_entries to authenticated;
grant select on public.user_roles, public.audit_logs to authenticated;
grant select on public.branches, public.vehicles to authenticated;
-- 회원관리 탭의 역할 변경용 — 실제 허용 여부는 위 user_roles_*_admin 정책이 판단한다.
grant insert, update on public.user_roles to authenticated;

-- ─────────────────────────────────────────────
-- 6. 계정 삭제 (회원관리 탭, admin 전용)
--    계정 원본은 Neon Auth 가 관리하는 neon_auth."user" 에 있고 Data API 는 public
--    스키마만 노출하므로, security definer 함수 안에서 권한을 재검증한 뒤 지운다.
--    본인 계정은 막는다 — 마지막 admin 이 스스로 사라지는 사고 방지(역할 변경과 동일).
--    접속 기록·감사 로그는 남긴다 — 계정이 사라져도 이력은 보존되어야 하므로.
-- ─────────────────────────────────────────────
create or replace function public.delete_member(target_user_id text)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_uuid  uuid;
  v_email text;
  v_name  text;
begin
  if not public.is_admin() then
    raise exception '관리자만 계정을 삭제할 수 있습니다.' using errcode = '42501';
  end if;

  if target_user_id = auth.user_id() then
    raise exception '본인 계정은 삭제할 수 없습니다.' using errcode = '42501';
  end if;

  -- user_roles/access_logs 의 user_id 는 text, neon_auth."user".id 는 uuid 라 캐스팅한다.
  begin
    v_uuid := target_user_id::uuid;
  exception when invalid_text_representation then
    raise exception '잘못된 계정 식별자입니다.' using errcode = '22P02';
  end;

  select email, name into v_email, v_name from neon_auth."user" where id = v_uuid;
  if not found then
    raise exception '계정을 찾을 수 없습니다.' using errcode = 'P0002';
  end if;

  -- 삭제 사실을 감사 로그에 남긴다 (계정 행 자체는 곧 사라지므로 스냅샷을 함께 저장).
  insert into public.audit_logs (table_name, record_id, action, changed_by, old_data, new_data)
  values ('user_accounts', v_uuid, 'delete', coalesce(auth.user_id(), 'console'),
          jsonb_build_object('user_id', target_user_id, 'email', v_email, 'name', v_name), null);

  delete from public.user_roles where user_id = target_user_id;

  -- Better Auth 부속 테이블 — FK 가 cascade 라는 보장이 없어 먼저 지운다.
  -- (session 삭제는 로그아웃 트리거를 태워 access_logs 에 세션 종료 기록을 남긴다 — 의도된 동작.)
  if to_regclass('neon_auth.session') is not null then
    execute 'delete from neon_auth."session" where "userId" = $1' using v_uuid;
  end if;
  if to_regclass('neon_auth.account') is not null then
    execute 'delete from neon_auth."account" where "userId" = $1' using v_uuid;
  end if;

  delete from neon_auth."user" where id = v_uuid;
end $$;

-- 실행 권한은 로그인 사용자에게만 — 실제 허용 여부는 함수 안의 is_admin() 이 판단한다.
revoke all on function public.delete_member(text) from public;
grant execute on function public.delete_member(text) to authenticated;
