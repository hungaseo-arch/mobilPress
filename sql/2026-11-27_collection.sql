-- 장착 실적 수금 관리 컬럼 추가 (2026-11-27, 카드 mp-smg-04)
--
-- ※ 이 파일은 작성만 했습니다. 운영 DB 에 바로 실행하지 말고, 테스트 환경(Neon 브랜치)에서 먼저 실행해 확인하세요.
--   실행 뒤 Neon 콘솔 Data API 의 'Refresh schema cache' 를 눌러야 앱이 새 컬럼을 읽고 씁니다.
--   배포 순서 : 이 SQL 적용 → 앱 배포. (앱이 먼저 나가면 collected_amount 등 없는 컬럼을 보내 저장이 실패합니다.)
--
-- 추가 컬럼 (public.installations)
--   collected_amount : 실제 수금액 (기본 0)
--   collected_date   : 수금일 (null = 미기록)
--   payment_status   : 수금 상태 unpaid(미수)·partial(부분 수금)·paid(수금 완료)·waived(면제), 기본 unpaid
--   adjust_reason    : 차이 사유 — 수금액 ≠ 청구액(received_amount)이거나 청구액을 수동 조정한 이유
--
-- 바꾸지 않는 것 : received_amount·discount_rate 의 기존 값, 출장비 계산 규칙.
--   (할인율 계산식 변경 '서비스비 × (100 − 할인율)/100 + 출장비' 은 앱의 자동 계산에만 적용되고, 저장된 값은 그대로입니다.
--    영향 범위 확인은 sql/2026-11-27_discount_check.sql — SELECT 만.)
--
-- UPDATE 사용 : 2) 기존 장착 실적 백필 1건(문장 1개)
--   사유 : 지금까지의 실적은 수령액(received_amount)을 받은 것으로 기록해 왔으므로 '수금 완료'로 맞춥니다.
--          새 열 기본값(unpaid, 0)을 그대로 두면 과거 실적 전체가 미수로 보입니다.
--   범위 : public.installations 의 기존 행 전체. 단, 이번 실행에서 열을 새로 만든 경우에만(재실행 시 건너뜀).
--          payment_status·collected_amount 두 컬럼만 바꿉니다. 취소(cancelled) 행도 같은 값으로 채워집니다
--          (취소 건은 앱의 합계에서 빠지므로 금액 집계에는 영향 없음).
--   부수 효과 : installations_set_updated_at 트리거로 updated_at 이 갱신되고,
--              installations_audit 트리거로 audit_logs 에 행마다 update 기록이 남습니다.
-- DELETE·DROP : 본문에는 없습니다. 맨 아래 '되돌리기' 주석에만 있습니다.

begin;

do $$
begin
  if not exists (select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'installations' and column_name = 'payment_status'
  ) then
    -- 1) 수금 4개 열
    alter table public.installations
      add column collected_amount bigint not null default 0,
      add column collected_date date null,
      add column payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'partial', 'paid', 'waived')),
      add column adjust_reason text not null default '';

    -- 2) 기존 행 백필 — 수금 완료, 수금액 = 수령액
    update public.installations set payment_status = 'paid', collected_amount = received_amount;
  end if;
end
$$;

commit;

-- 확인용 (SELECT 만)
-- select payment_status, count(*), sum(collected_amount) as collected, sum(received_amount) as received
--   from public.installations group by payment_status order by payment_status;

-- ─────────────────────────────────────────────
-- 되돌리기 (필요할 때만, 테스트 환경에서 먼저). 수금 입력값이 함께 사라집니다.
-- 앱을 이전 버전으로 먼저 되돌린 뒤 실행하고, 실행 후 'Refresh schema cache'.
-- ─────────────────────────────────────────────
-- begin;
-- alter table public.installations
--   drop column if exists adjust_reason,
--   drop column if exists payment_status,
--   drop column if exists collected_date,
--   drop column if exists collected_amount;
-- commit;
