// mock-api / neon-api 공용 헬퍼 — 요약 집계와 Response 생성.
import type { Customer, Installation, Summary } from '@/lib/types'

type FeeFields = Pick<Installation, 'serviceFee' | 'discountRate' | 'mobilizationFee'>

/** 할인후 서비스비용 = 서비스 비용 × (100 − 할인율)/100 — 수령 예정액 자동 계산식의 앞항.
 *  (2026-11-27 이전 식은 서비스 비용 × 할인율/100 이었다. 저장된 수령액은 바꾸지 않는다.)
 *  건별로 반올림한 뒤 합산해야 화면의 건별 값과 합계가 어긋나지 않는다. */
export function netServiceFee(item: Pick<FeeFields, 'serviceFee' | 'discountRate'>): number {
  const rate = Number(item.discountRate) || 0
  return Math.round((Number(item.serviceFee) || 0) * ((100 - rate) / 100))
}

/** 수령 예정액 자동 계산 — 할인후 서비스비용 + 출장비(출장비는 할인하지 않는다). */
export function autoReceivedAmount(item: FeeFields): number {
  return netServiceFee(item) + (Number(item.mobilizationFee) || 0)
}

/** 할인율 유효성 — 0~100 정수만 허용. */
export function isValidDiscountRate(value: unknown): boolean {
  const n = Number(value)
  return value !== '' && value !== null && Number.isInteger(n) && n >= 0 && n <= 100
}

/** 합계 대상 여부 — 취소 건은 목록에는 남기되 모든 합계·집계에서 뺀다. */
export function countsInTotals(item: Pick<Installation, 'status'>): boolean {
  return item.status !== 'cancelled'
}

/** 고객·장착 데이터에서 대시보드 요약을 집계합니다. */
export function buildSummary(customers: Customer[], allInstallations: Installation[]): Summary {
  const installations = allInstallations.filter(countsInTotals)
  return {
    totalCustomers: customers.length,
    activeCustomers: customers.filter((c) => c.status === 'active').length,
    prospects: customers.filter((c) => c.status === 'prospect').length,
    totalInstallations: installations.length,
    totalQty: installations.reduce((sum, i) => sum + (Number(i.qty) || 0), 0),
    totalTirePrice: installations.reduce((sum, i) => sum + (Number(i.tirePrice) || 0), 0),
    totalNetServiceFee: installations.reduce((sum, i) => sum + netServiceFee(i), 0),
    totalMobilizationFee: installations.reduce((sum, i) => sum + (Number(i.mobilizationFee) || 0), 0),
    totalRevenue: installations.reduce((sum, i) => sum + (Number(i.receivedAmount) || 0), 0),
  }
}

/** JSON body 를 가진 Response 생성 (fetch 호환 계층용). */
export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}
