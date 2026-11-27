-- 지점 범위 권한(RLS) — 지점 계정은 자기 지점 실적·고객만 (2026-11-27, 카드 mp-smg-03)
--
-- ※ 이 파일은 작성만 했습니다. 운영 DB 에 바로 실행하지 말고, 테스트 환경(Neon 브랜치)에서 먼저 실행해 확인하세요.
--   선행 조건 : sql/2026-11-27_branch_vehicle.sql(카드 2) 적용 — branches·vehicles 테이블과 installations.branch_code 가 있어야 합니다.
--   실행 뒤 Neon 콘솔 Data API 의 'Refresh schema cache' 를 눌러야 앱이 새 컬럼(user_roles.branch_code·customers.branch_code)을 읽습니다.
--   배포 순서 : 이 SQL 적용 → 앱 배포.
--     (앱이 먼저 나가도 역할 조회는 branch_code 없이 재시도하므로 로그인은 됩니다. 다만 고객 저장이 branch_code 컬럼 없음으로 실패합니다.)
--
-- 규칙
--   user_roles.branch_code : null = 전 지점(기존 계정 전부 그대로 동작), 값이 있으면 그 지점만.
--   can_access_branch(b)   : admin 이거나 branch_code 가 null 이면 모든 지점, 아니면 b = 본인 지점일 때만 true.
--                            user_roles 행이 없는 계정(= user 역할)도 지점 미지정으로 보아 전 지점 조회(쓰기는 is_staff 가 막음).
--                            지점이 정해진 계정에는 지점 미배정(null) 행이 보이지 않습니다.
--   installations·customers : 조회 = can_access_branch / 입력·수정 = is_staff() AND can_access_branch
--                            (수정은 USING·WITH CHECK 양쪽 — 다른 지점 행 수정, 다른 지점으로 옮기기 모두 차단) / 삭제 = is_admin() 유지.
--   audit_logs 조회        : 전원 → is_admin() 만. (지점 계정이 감사 로그로 다른 지점 데이터를 보는 것을 막음)
--   user_accounts 뷰       : branch_code 컬럼 추가. is_admin() 게이트·grant 유지.
--   branches·vehicles      : RLS 켬. authenticated 읽기 전용(using true), 쓰기 정책은 admin 만.
--                            grant 는 select 만 줍니다 — 마스터 변경은 SQL Editor 에서.
--   budget_entries         : 이 파일에서 건드리지 않습니다.
--
-- UPDATE 사용 : 3) 기존 고객 백필 1건(문장 1개)
--   사유 : 지금까지 등록된 고객은 모두 까라왕 1호차 운영(JBD 지점) 고객입니다.
--          customers 에 지점 정책을 걸면 지점이 null 인 고객은 지점 계정에 보이지 않으므로 JBD 로 채웁니다.
--   범위 : public.customers 중 branch_code 가 null 인 행만(= 이 SQL 이전에 있던 행). 다른 컬럼은 바꾸지 않습니다.
--   부수 효과 : customers_set_updated_at 트리거로 updated_at 이 갱신되고,
--              customers_audit 트리거로 audit_logs 에 행마다 update 기록이 남습니다.
--   기존 계정·역할 데이터(user_roles 행)는 바꾸지 않습니다 — branch_code 는 새 컬럼이라 전부 null(전 지점)로 시작합니다.
-- DROP 사용 :
--   drop policy if exists — 바꿀 정책을 같은 이름으로 다시 만들기 위해(재실행 안전). 대상 : installations·customers 의
--     select/insert/update/delete, audit_logs_select, branches·vehicles 의 select/write_admin. 데이터 영향 없음.
--   drop view if exists public.user_accounts — 뷰에 컬럼을 끼워 넣으면 create or replace 가 실패하므로 지우고 다시 만듭니다.
--     뷰는 데이터를 갖지 않으며, 바로 아래에서 같은 is_admin() 게이트와 grant 로 재생성합니다.
-- DELETE : 없습니다.

begin;

-- 1) 역할에 담당 지점 (null = 전 지점)
alter table public.user_roles add column if not exists branch_code text references public.branches (code);
comment on column public.user_roles.branch_code is '담당 지점 (branches.code) — null 은 전 지점';

-- 2) 지점 접근 판정 — security definer: user_roles 의 RLS 와 무관하게 본인 행을 읽어야 하므로.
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

-- 3) 고객에 지점 + 기존 고객 JBD 백필 — 위 'UPDATE 사용' 참고
alter table public.customers add column if not exists branch_code text references public.branches (code);
comment on column public.customers.branch_code is '지점 코드 (branches.code) — null 은 미배정';

update public.customers set branch_code = 'JBD' where branch_code is null;

-- 4) installations 정책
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

-- 5) customers 정책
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

-- 6) 감사 로그 조회는 admin 만
drop policy if exists audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs
  for select to authenticated using (public.is_admin());

-- 7) 회원관리 뷰에 담당 지점 추가 (게이트·grant 유지)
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

grant select on public.user_accounts to authenticated;

-- 8) 지점·차량 마스터 — 읽기 전용 노출, 쓰기는 admin 만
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

grant select on public.branches, public.vehicles to authenticated;

commit;

-- 확인
-- select user_id, role, branch_code from public.user_roles order by role, user_id;
-- select branch_code, count(*) from public.customers group by 1 order by 1;
-- select tablename, policyname, cmd, qual, with_check from pg_policies
--  where schemaname = 'public' and tablename in ('installations', 'customers', 'audit_logs', 'branches', 'vehicles')
--  order by 1, 2;

-- 지점 계정 지정 예시(콘솔 SQL Editor, 테스트 환경에서 먼저) — 앱의 회원관리 탭에서도 바꿀 수 있습니다.
-- update public.user_roles set branch_code = 'SRG' where user_id = '<USER_ID>';

-- ─────────────────────────────────────────────
-- 되돌리기 (필요할 때만, 테스트 환경에서 먼저)
--   정책을 카드 3 이전(조회 전원 / 쓰기 staff / 삭제 admin)으로 되돌리고 새 컬럼·함수를 지웁니다.
--   customers.branch_code 를 지우면 백필값과 앱에서 입력한 고객 지점이 함께 사라집니다.
--   user_roles.branch_code 를 지우면 회원관리에서 지정한 담당 지점이 사라집니다(역할은 그대로).
-- ─────────────────────────────────────────────
-- begin;
-- drop policy if exists installations_select on public.installations;
-- create policy installations_select on public.installations for select to authenticated using (true);
-- drop policy if exists installations_insert on public.installations;
-- create policy installations_insert on public.installations for insert to authenticated with check (public.is_staff());
-- drop policy if exists installations_update on public.installations;
-- create policy installations_update on public.installations for update to authenticated
--   using (public.is_staff()) with check (public.is_staff());
-- drop policy if exists customers_select on public.customers;
-- create policy customers_select on public.customers for select to authenticated using (true);
-- drop policy if exists customers_insert on public.customers;
-- create policy customers_insert on public.customers for insert to authenticated with check (public.is_staff());
-- drop policy if exists customers_update on public.customers;
-- create policy customers_update on public.customers for update to authenticated
--   using (public.is_staff()) with check (public.is_staff());
-- drop policy if exists audit_logs_select on public.audit_logs;
-- create policy audit_logs_select on public.audit_logs for select to authenticated using (true);
-- drop policy if exists branches_select on public.branches;
-- drop policy if exists branches_write_admin on public.branches;
-- drop policy if exists vehicles_select on public.vehicles;
-- drop policy if exists vehicles_write_admin on public.vehicles;
-- revoke select on public.branches, public.vehicles from authenticated;
-- alter table public.branches disable row level security;
-- alter table public.vehicles disable row level security;
-- drop view if exists public.user_accounts;
-- create view public.user_accounts as
--   select u.id::text as user_id, u.email, u.name, coalesce(r.role, 'user') as role,
--          u."createdAt" as created_at,
--          (select max(l.occurred_at) from public.access_logs l
--            where l.user_id = u.id::text and l.event = 'login') as last_login_at
--     from neon_auth."user" u
--     left join public.user_roles r on r.user_id = u.id::text
--    where public.is_admin();
-- grant select on public.user_accounts to authenticated;
-- drop function if exists public.can_access_branch(text);
-- alter table public.customers drop column if exists branch_code;
-- alter table public.user_roles drop column if exists branch_code;
-- commit;
--
-- 컬럼은 남기고 고객 백필만 되돌리려면(이 SQL 이후 앱에서 JBD 로 입력한 고객도 함께 비워지므로 주의):
-- update public.customers set branch_code = null where branch_code = 'JBD';
