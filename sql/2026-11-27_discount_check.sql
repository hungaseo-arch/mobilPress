-- 할인율 계산식 변경 영향 점검 (2026-11-27, 카드 mp-smg-04) — 읽기 전용, SELECT 만
--
-- 옛 식 : 할인후 서비스비용 = service_fee × discount_rate/100
-- 새 식 : 할인후 서비스비용 = service_fee × (100 - discount_rate)/100      (출장비는 그대로 더함)
-- 두 식은 할인율 50 에서만 같습니다. 저장된 received_amount·discount_rate 는 바꾸지 않으며,
-- 월별 '할인후 서비스비용' 합계(앱이 매번 계산)만 할인율 ≠ 50 인 행에서 달라집니다.
-- 테스트 환경에서 먼저 실행해 보세요. 데이터를 바꾸는 문장은 없습니다.

-- 1) 행별 비교 — 할인율 ≠ 50 인 행과 범위를 벗어난 할인율
select
  id,
  work_date,
  customer_name,
  status,
  service_fee,
  mobilization_fee,
  discount_rate,
  received_amount,
  round(service_fee * discount_rate / 100.0)                                  as net_old,
  round(service_fee * (100 - discount_rate) / 100.0)                          as net_new,
  round(service_fee * (100 - discount_rate) / 100.0) - round(service_fee * discount_rate / 100.0) as net_diff,
  round(service_fee * discount_rate / 100.0) + mobilization_fee               as auto_received_old,
  round(service_fee * (100 - discount_rate) / 100.0) + mobilization_fee       as auto_received_new,
  received_amount - (round(service_fee * (100 - discount_rate) / 100.0) + mobilization_fee) as received_vs_new,
  (discount_rate < 0 or discount_rate > 100)                                  as rate_out_of_range
from public.installations
where discount_rate <> 50 or discount_rate < 0 or discount_rate > 100
order by work_date, id;

-- 2) 월별 '할인후 서비스비용' 합계 비교 (취소 건 제외 — 앱 합계와 같은 기준)
with per_row as (
  select
    to_char(work_date, 'YYYY-MM')                          as month,
    discount_rate,
    round(service_fee * discount_rate / 100.0)             as net_old,
    round(service_fee * (100 - discount_rate) / 100.0)     as net_new
  from public.installations
  where status <> 'cancelled'
)
select
  month,
  count(*)                                 as rows_total,
  count(*) filter (where discount_rate <> 50) as rows_rate_not_50,
  sum(net_old)                             as net_service_fee_old,
  sum(net_new)                             as net_service_fee_new,
  sum(net_new) - sum(net_old)              as diff
from per_row
group by month
having sum(net_new) <> sum(net_old)
order by month;

-- 3) 할인율 분포 (0~100 정수 범위 확인)
select discount_rate, count(*) as rows, sum(service_fee) as service_fee, sum(mobilization_fee) as mobilization_fee, sum(received_amount) as received_amount
from public.installations
group by discount_rate
order by discount_rate;
