-- 장착 실적에 지점(branch)·거점(site)·서비스 차량(vehicle) 구분 추가 (2026-11-27, 카드 mp-smg-02)
--
-- ※ 이 파일은 작성만 했습니다. 운영 DB 에 바로 실행하지 말고, 테스트 환경(Neon 브랜치)에서 먼저 실행해 확인하세요.
--   실행 뒤 Neon 콘솔 Data API 의 'Refresh schema cache' 를 눌러야 앱이 새 컬럼을 읽고 씁니다.
--   배포 순서 : 이 SQL 적용 → 앱 배포. (앱이 먼저 나가면 branch_code 등 없는 컬럼을 보내 저장이 실패합니다.)
--
-- 코드 규칙 : IATA 공항 코드 우선. 예외 JBD(Jabodetabek)·KRG(Karawang).
--             JKT 는 본사(hq) 전용이라 지점 실적 선택지에서 뺍니다(앱이 kind='branch' 만 보여줌).
-- 권한     : 새 테이블에 RLS·grant 를 두지 않습니다(권한 정책은 카드 3 범위).
--             앱은 지점·차량 목록을 코드 상수(src/lib/branches.ts)로 갖고 있어 두 테이블을 직접 읽지 않습니다.
--             FK 검사는 테이블 SELECT 권한 없이도 동작합니다.
--             단, Neon 기본 권한(default privileges)으로 authenticated 에 자동 grant 가 붙는 환경이면
--             RLS 없이 노출될 수 있으니 카드 3 에서 RLS 를 켜 주세요.
--
-- UPDATE 사용 : 4) 기존 장착 실적 백필 1건(문장 1개)
--   사유 : 지금까지의 실적은 모두 까라왕 1호차 운영(JBD 지점·KRG 거점) 실적이라 지점을 채웁니다.
--          어느 차량이었는지는 기록이 없어 vehicle_code 는 null(미배정)로 둡니다.
--   범위 : public.installations 중 branch_code 가 null 인 행만(= 이 SQL 이전에 있던 행). 다른 컬럼은 바꾸지 않습니다.
--   부수 효과 : installations_set_updated_at 트리거로 updated_at 이 갱신되고,
--              installations_audit 트리거로 audit_logs 에 행마다 update 기록이 남습니다.
-- DELETE·DROP : 본문에는 없습니다. 맨 아래 '되돌리기' 주석에만 있습니다.

begin;

-- 1) 지점·거점 마스터
create table if not exists public.branches (
  code       text primary key,
  name_ko    text not null,
  name_id    text not null,
  kind       text not null check (kind in ('branch', 'site', 'hq')),
  start_date date,                       -- 운영 시작일 (미정이면 null)
  active     boolean not null default true
);

comment on table public.branches is '지점(branch)·거점(site)·본사(hq) — 코드는 IATA 우선, 예외 JBD·KRG';

insert into public.branches (code, name_ko, name_id, kind) values
  ('JBD', '자보데타벡',     'Jabodetabek',            'branch'),
  ('SUB', '수라바야',       'Surabaya',               'branch'),
  ('SRG', '스마랑',         'Semarang',               'branch'),
  ('TKG', '람풍',           'Lampung',                'branch'),
  ('BPN', '발릭파판',       'Balikpapan',             'branch'),
  ('JKT', '자카르타 본사',  'Jakarta (Kantor Pusat)', 'hq'),
  ('KRG', '까라왕',         'Karawang',               'site')
on conflict (code) do nothing;

-- 2) 서비스 차량 마스터 — 번호판 미정이라 라벨은 '1호차'·'2호차'
create table if not exists public.vehicles (
  code        text primary key,
  branch_code text not null references public.branches (code),
  site_code   text references public.branches (code),
  label       text not null default '',
  active      boolean not null default true
);

comment on table public.vehicles is '서비스 차량 — 소속 지점(branch_code)·거점(site_code, 선택)';

insert into public.vehicles (code, branch_code, site_code, label) values
  ('MP01', 'JBD', 'KRG', '1호차'),   -- 까라왕 1호차
  ('MP02', 'SRG', null,  '2호차')    -- 스마랑 2호차
on conflict (code) do nothing;

-- 3) 장착 실적에 지점·거점·차량 컬럼 (값이 없으면 null = 미배정)
alter table public.installations
  add column if not exists branch_code  text references public.branches (code),
  add column if not exists site_code    text references public.branches (code),
  add column if not exists vehicle_code text references public.vehicles (code);

comment on column public.installations.branch_code  is '지점 코드 (branches.code, kind=branch) — null 은 미배정';
comment on column public.installations.site_code    is '거점 코드 (branches.code, kind=site) — 선택';
comment on column public.installations.vehicle_code is '서비스 차량 코드 (vehicles.code) — 선택';

-- 4) 기존 실적 백필 — 위 'UPDATE 사용' 참고
update public.installations
   set branch_code = 'JBD',
       site_code   = 'KRG'
 where branch_code is null;

commit;

-- 확인
-- select branch_code, site_code, vehicle_code, count(*) from public.installations group by 1, 2, 3 order by 1, 2, 3;

-- (선택, 나중에) 모든 실적에 지점을 필수로 하려면 — 앱이 지점을 필수 입력으로 바뀐 뒤에 실행
-- alter table public.installations alter column branch_code set not null;

-- ─────────────────────────────────────────────
-- 되돌리기 (필요할 때만, 테스트 환경에서 먼저)
--   백필한 branch_code·site_code 는 컬럼 삭제로 함께 사라집니다(앱 입력분 포함).
--   set not null 을 실행했다면 컬럼 삭제 전에 풀 필요는 없습니다.
-- ─────────────────────────────────────────────
-- begin;
-- alter table public.installations
--   drop column if exists vehicle_code,
--   drop column if exists site_code,
--   drop column if exists branch_code;
-- drop table if exists public.vehicles;
-- drop table if exists public.branches;
-- commit;
--
-- 컬럼은 남기고 백필만 되돌리려면(이 SQL 이후 앱에서 입력한 JBD·KRG 실적도 함께 비워지므로 주의):
-- update public.installations set branch_code = null, site_code = null
--  where branch_code = 'JBD' and site_code = 'KRG' and vehicle_code is null;
