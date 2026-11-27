// 지점·거점·서비스 차량 마스터 (2026-11-27)
// DB 의 branches · vehicles 테이블(sql/2026-11-27_branch_vehicle.sql)과 같은 값을 앱에 고정으로 둡니다.
// 앱이 두 테이블을 직접 읽으려면 권한(RLS·grant)이 필요해서(카드 3 범위) 이번에는 코드 상수로 씁니다.
// 코드 규칙: IATA 공항 코드 우선, 예외 JBD(Jabodetabek)·KRG(Karawang). JKT 는 본사 전용이라 실적 선택지에서 뺍니다.

export type BranchKind = 'branch' | 'site' | 'hq'

export interface Branch {
  code: string
  nameKo: string
  nameId: string
  kind: BranchKind
  active: boolean
}

export interface Vehicle {
  code: string
  branchCode: string
  siteCode: string
  label: string
  active: boolean
}

export const branches: readonly Branch[] = [
  { code: 'JBD', nameKo: '자보데타벡', nameId: 'Jabodetabek', kind: 'branch', active: true },
  { code: 'SUB', nameKo: '수라바야', nameId: 'Surabaya', kind: 'branch', active: true },
  { code: 'SRG', nameKo: '스마랑', nameId: 'Semarang', kind: 'branch', active: true },
  { code: 'TKG', nameKo: '람풍', nameId: 'Lampung', kind: 'branch', active: true },
  { code: 'BPN', nameKo: '발릭파판', nameId: 'Balikpapan', kind: 'branch', active: true },
  { code: 'JKT', nameKo: '자카르타 본사', nameId: 'Jakarta (Kantor Pusat)', kind: 'hq', active: true },
  { code: 'KRG', nameKo: '까라왕', nameId: 'Karawang', kind: 'site', active: true },
]

// 번호판이 정해지지 않아 라벨은 '1호차'·'2호차'
export const vehicles: readonly Vehicle[] = [
  { code: 'MP01', branchCode: 'JBD', siteCode: 'KRG', label: '1호차', active: true },
  { code: 'MP02', branchCode: 'SRG', siteCode: '', label: '2호차', active: true },
]

// 실적에 고를 수 있는 지점(kind=branch, 사용 중) — JKT(hq)·KRG(site) 제외
export const workBranches = branches.filter((b) => b.kind === 'branch' && b.active)
export const workSites = branches.filter((b) => b.kind === 'site' && b.active)
export const activeVehicles = vehicles.filter((v) => v.active)

// 계정 담당 지점으로 고를 수 있는지 — workBranches 와 같은 기준(JKT·KRG 는 지정 금지, 2026-11-27 카드 mp-smg-04b)
export const isWorkBranch = (code: string) => workBranches.some((b) => b.code === code)

export const findVehicle = (code: string) => vehicles.find((v) => v.code === code)
export const findBranch = (code: string) => branches.find((b) => b.code === code)

export function branchName(code: string, lang: 'id' | 'ko'): string {
  const b = findBranch(code)
  return b ? (lang === 'ko' ? b.nameKo : b.nameId) : code
}

// 필터 값: '' = 전체, UNASSIGNED = 미배정(빈 값)
export const UNASSIGNED = '__none__'

// 목록 한 줄 표시: 'JBD · KRG · MP01' (빈 값은 건너뜀). 지점이 없으면 null → 화면에서 '미배정'
export function unitText(row: { branchCode?: string; siteCode?: string; vehicleCode?: string }): string | null {
  if (!row.branchCode) return null
  return [row.branchCode, row.siteCode, row.vehicleCode].filter(Boolean).join(' · ')
}
