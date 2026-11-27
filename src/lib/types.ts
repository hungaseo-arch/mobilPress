export type CustomerStatus = 'prospect' | 'active'

export interface Customer extends CustomerForm {
  id: string
  createdAt: string
  updatedAt: string
}

export interface CustomerForm {
  companyName: string
  businessType: string
  contactName: string
  area: string
  branchInfo: string
  monthlyDemand: number
  currentPressVendor: string
  marketPrice: string
  insight: string
  status: CustomerStatus
  lastVisitDate: string
  /** 담당 지점 코드 (branches.code) — '' 는 미지정. 지점 계정은 자기 지점 고객만 조회·수정합니다 (카드 mp-smg-03) */
  branchCode: string
}

export type InstallationStatus = 'completed' | 'pending' | 'cancelled'

/** 수금 상태 — 미수 / 부분 수금 / 수금 완료 / 면제 (DB check 와 같은 4값) */
export type PaymentStatus = 'unpaid' | 'partial' | 'paid' | 'waived'

export const PAYMENT_STATUSES: PaymentStatus[] = ['unpaid', 'partial', 'paid', 'waived']

export interface Installation extends InstallationForm {
  id: string
  createdAt: string
  updatedAt: string
}

export interface InstallationForm {
  workDate: string
  distributor: string
  customerName: string
  product: string
  rimSize: string
  qty: number
  serialNumbers: string
  workTime: string
  /** 장착 시 차량 주행거리계 (시간계, hr) */
  odometer: string
  /** 장착 지역 — 실제 작업 장소 (작업지시서의 Lokasi) */
  installArea: string
  /** 구글 위치 — 'lat, lng' 좌표 또는 Google Maps 링크 (없으면 빈 문자열) */
  locationUrl: string
  worker: string
  /** 입력자 — 저장 시 로그인 사용자 이름으로 자동 기록 (수동 입력 아님) */
  enteredBy: string
  status: InstallationStatus
  note: string
  /** 작업보고서 스캔 파일 1 — Google Drive 파일 ID (없으면 빈 문자열, 최대 3개까지 첨부) */
  reportFileId: string
  /** 작업보고서 파일명 1 (표시용) */
  reportFileName: string
  reportFileId2: string
  reportFileName2: string
  reportFileId3: string
  reportFileName3: string
  /** 주행거리계 사진 — Google Drive 파일 ID (선택 첨부) */
  odometerFileId: string
  /** 주행거리계 사진 파일명 (표시용) */
  odometerFileName: string
  /** 타이어 판매가 — 고객마다 달라 건별 총액으로 입력 (단가 아님) */
  tirePrice: number
  serviceFee: number
  mobilizationFee: number
  discountRate: number
  /** 청구·수령 예정액 — 기본은 자동 계산(서비스비 × (100 − 할인율)/100 + 출장비), 수동 조정 가능 */
  receivedAmount: number
  /** 실제 수금액 */
  collectedAmount: number
  /** 수금일 (없으면 빈 문자열) */
  collectedDate: string
  paymentStatus: PaymentStatus
  /** 차이 사유 — 수금액 ≠ 청구액이거나 수령 예정액을 수동 조정한 이유 */
  adjustReason: string
  /** 지점 코드 (branches.code, kind=branch) — '' 는 미배정 */
  branchCode: string
  /** 거점 코드 (branches.code, kind=site, 선택) — '' 는 없음 */
  siteCode: string
  /** 서비스 차량 코드 (vehicles.code, 선택) — '' 는 없음 */
  vehicleCode: string
}

/** 예산 집행 구분 — 인도네시아어 정본(고정 3종) */
export type BudgetCategory = 'Kendaraan & Mesin' | 'Tools & Perlengkapan' | 'Anggaran Operasional'

export const BUDGET_CATEGORIES: BudgetCategory[] = [
  'Kendaraan & Mesin',
  'Tools & Perlengkapan',
  'Anggaran Operasional',
]

export interface BudgetEntry extends BudgetEntryForm {
  id: string
  createdAt: string
  updatedAt: string
}

export interface BudgetEntryForm {
  /** 구분 (Kendaraan & Mesin / Tools & Perlengkapan / Anggaran Operasional) */
  category: string
  /** 날짜 (YYYY-MM-DD, 없을 수 있음) */
  entryDate: string
  /** 항목 (인도네시아어) */
  item: string
  /** 금액 (Rp) */
  amount: number
  /** 비고 (인도네시아어) */
  note: string
  /** 입력자 — 저장 시 로그인 사용자 이름으로 자동 기록 */
  enteredBy: string
}

export interface Summary {
  totalCustomers: number
  activeCustomers: number
  prospects: number
  totalInstallations: number
  totalQty: number
  /** 타이어 판매가 합계 (Rp) — 장착 서비스 매출(totalRevenue)과 별개로 집계 */
  totalTirePrice: number
  /** 할인후 서비스비용 합계 (Rp) — 건별 (서비스 비용 × 할인율%) 의 합 */
  totalNetServiceFee: number
  /** 출장비 합계 (Rp) */
  totalMobilizationFee: number
  totalRevenue: number
}

export interface MobilPressData {
  customers: Customer[]
  installations: Installation[]
  budgetEntries: BudgetEntry[]
  summary: Summary
}

/** 접속(로그인/로그아웃) 기록 — 트리거가 기록하며 앱에서는 조회만 한다. */
export interface AccessLog {
  id: number
  userId: string
  email: string
  userName: string
  event: 'login' | 'logout'
  ipAddress: string
  userAgent: string
  occurredAt: string
  /** 로그인·로그아웃 쌍을 짝지어 체류시간을 계산하기 위한 세션 식별자 */
  sessionId: string
}

/** 데이터 변경 이력 — public.audit_logs */
export interface AuditLog {
  id: number
  tableName: string
  recordId: string
  action: 'insert' | 'update' | 'delete'
  changedBy: string
  /** 조회 시 user_directory 로 보강 (DB 컬럼 아님) */
  changedByEmail?: string
  changedAt: string
}

/** 앱 권한 역할 — public.user_roles.role (행이 없는 계정은 'user' 로 취급) */
export type UserRole = 'admin' | 'staff' | 'user'

export const USER_ROLES: UserRole[] = ['admin', 'staff', 'user']

/** 회원관리 — 관리자가 직접 등록하는 신규 계정 */
export interface MemberCreateForm {
  name: string
  email: string
  password: string
  role: UserRole
  /** 담당 지점 (user_roles.branch_code) — '' 는 전 지점 */
  branchCode: string
}

/** 회원관리 탭 행 — public.user_accounts 뷰 (admin 에게만 행이 보인다) */
export interface MemberAccount {
  userId: string
  email: string
  name: string
  role: UserRole
  /** 담당 지점 (user_roles.branch_code) — '' 는 전 지점 */
  branchCode: string
  /** 가입일 (ISO) */
  createdAt: string
  /** 최근 로그인 (ISO). 접속 기록이 없으면 빈 문자열 */
  lastLoginAt: string
}
