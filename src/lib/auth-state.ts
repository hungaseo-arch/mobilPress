// AuthGate(로그인 화면)와 HomeView 헤더(로그아웃 버튼)가 공유하는 세션 상태.
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'
import { isNeonConfigured } from '@/lib/neon-config'
import { dataMode } from '@/lib/api'
import { readMockPersona } from '@/lib/mock-persona'
import type { AuthUser } from '@/lib/neon-auth'
import type { UserRole } from '@/lib/types'

/** Neon 모드 + 설정 완료일 때만 로그인 게이트가 동작합니다. */
export const authEnabled = dataMode === 'neon' && isNeonConfigured

export const currentUser = ref<AuthUser | null>(null)

/** mock 모드에서 역할·지점을 흉내 낼 때의 값(src/lib/mock-persona.ts). 없으면 null. */
const mockPersona = readMockPersona()

/** 역할 판정을 실제로 적용하는지 — 로그인 게이트(neon) 또는 mock 계정 흉내가 있을 때. */
const roleEnforced = authEnabled || !!mockPersona

/** DB 의 user_roles 테이블 기준 역할. 행이 없으면 'user'(조회 전용).
 *  외부에서는 직접 변경하지 말고 canEdit/canDelete 를 사용하세요. */
const userRole = ref<UserRole>(mockPersona?.role ?? 'user')

/** DB 의 user_roles.branch_code — '' 는 전 지점(지점 미지정 기존 계정 포함). */
const userBranchCode = ref<string>(mockPersona?.branchCode ?? '')

/** 데이터 입력/수정 가능 여부 (staff 이상). mock/proxy 모드에서는 항상 허용. */
export const canEdit = computed(() => !roleEnforced || userRole.value !== 'user')

/** 데이터 삭제 가능 여부 (admin 만). mock/proxy 모드에서는 항상 허용. */
export const canDelete = computed(() => !roleEnforced || userRole.value === 'admin')

/** 로그 조회 등 관리자 전용 화면 노출 여부. mock/proxy 모드에서는 항상 허용. */
export const isAdmin = computed(() => !roleEnforced || userRole.value === 'admin')

/** 계정의 담당 지점 코드. '' 면 전 지점. admin 은 값이 있어도 전 지점으로 봅니다(DB can_access_branch 와 같음). */
export const userBranch = computed(() => (roleEnforced && userRole.value !== 'admin' ? userBranchCode.value : ''))

/** 지점 계정 여부 — true 면 서버(RLS)가 자기 지점 행만 돌려주고, 등록·수정 폼의 지점이 고정됩니다. */
export const isBranchScoped = computed(() => !!userBranch.value)

/** mock 계정 흉내의 사용자 id — 회원관리 '본인' 행 판정용. 흉내가 없으면 ''. */
export const mockUserId = mockPersona?.userId ?? ''

/** 조회 전용(user) 계정 화면 마스킹 스위치. 2026-11-20 사용자 요청으로 해제(false) —
 *  true 로 되돌리면 금액·고객명·위치 가림이 이전과 같이 다시 적용됩니다. */
const MASK_USER_ROLE = false

/** 민감 정보(금액·고객명·위치) 마스킹 여부 — 조회 전용(user) 계정에만 적용합니다.
 *  실제 가림 처리는 src/lib/mask.ts 의 helper 를 통해 화면에서 이뤄집니다.
 *  mock/proxy 모드(로그인 게이트 없음)에서는 마스킹하지 않습니다. */
export const maskSensitive = computed(() => MASK_USER_ROLE && roleEnforced && userRole.value === 'user')

/** 현재 역할. 로그인 게이트가 꺼진 mock/proxy 모드에서는 admin 으로 간주합니다. */
export const role = computed<UserRole>(() => (roleEnforced ? userRole.value : 'admin'))

// ── 작업보고서(스캔 PDF) 권한 정책 ──────────────────────────
// 정책을 바꿀 때는 아래 표만 수정하면 화면 전체에 반영됩니다.
//   view     : 미리보기(Drive 임베드 뷰어)로 열람 — 스캔본에 금액·고객명이 있어 staff 이상
//   download : 파일 내려받기 — 파일이 사외로 반출되므로 staff 이상
//   upload   : 신규 첨부 / 교체
//   unlink   : 첨부 해제 (Drive 원본은 보존, DB 링크만 해제) — admin 전용
export interface ReportPermissions {
  view: boolean
  download: boolean
  upload: boolean
  unlink: boolean
}

const REPORT_POLICY: Record<UserRole, ReportPermissions> = {
  admin: { view: true, download: true, upload: true, unlink: true },
  staff: { view: true, download: true, upload: true, unlink: false },
  // 조회 전용 계정은 미리보기도 막습니다 — 스캔 원본에 고객명·위치·금액이 그대로 담겨 있어
  // 화면 마스킹(maskSensitive)을 열람으로 우회할 수 있기 때문입니다.
  user: { view: false, download: false, upload: false, unlink: false },
}

export const reportPerms = computed<ReportPermissions>(() => REPORT_POLICY[role.value])
export const canViewReport = computed(() => reportPerms.value.view)
export const canDownloadReport = computed(() => reportPerms.value.download)
export const canUploadReport = computed(() => reportPerms.value.upload)
export const canUnlinkReport = computed(() => reportPerms.value.unlink)

/** 진행 중인 역할 조회. 화면이 권한 확정을 기다려야 할 때 await 할 수 있습니다. */
export let rolePromise: Promise<void> = Promise.resolve()

export async function refreshUser(): Promise<void> {
  if (!authEnabled) return
  const { getCurrentUser, getNeonClient } = await import('@/lib/neon-auth')
  currentUser.value = await getCurrentUser()
  userRole.value = 'user'
  userBranchCode.value = ''
  if (!currentUser.value) return
  // 역할 조회는 기다리지 않습니다. currentUser 가 채워지는 즉시 AuthGate 가 HomeView 를 띄워
  // 데이터 로드(loadData)와 user_roles 조회가 병렬로 진행되고, 결과가 오면 canEdit/isAdmin 이
  // 반응적으로 갱신됩니다(관리자 탭·수정 버튼이 한 박자 늦게 나타나는 대신 첫 표가 빨리 뜹니다).
  const client = getNeonClient()
  if (!client) return
  rolePromise = loadRole(client, currentUser.value.id)
}

async function loadRole(client: NonNullable<ReturnType<typeof import('@/lib/neon-auth').getNeonClient>>, userId: string) {
  // 반드시 본인 user_id 로 필터합니다. admin 은 RLS(user_roles_select_admin)로 전체 행이
  // 보이므로, 필터 없이 첫 행을 읽으면 남의 역할을 자기 역할로 오인합니다.
  // branch_code 는 sql/2026-11-27_branch_scope.sql 로 추가되는 컬럼입니다. 앱이 SQL 보다 먼저 배포돼
  // 컬럼이 없으면(42703) 역할만 다시 읽어 기존처럼 전 지점으로 동작합니다.
  let { data, error }: { data: unknown; error: { message?: string } | null } = await client
    .from('user_roles')
    .select('role, branch_code')
    .eq('user_id', userId)
    .limit(1)
  if (error && /branch_code/.test(error.message ?? '')) {
    console.warn('[auth-state] user_roles.branch_code 없음 — 지점 범위 SQL 미적용으로 보고 전 지점으로 동작합니다.')
    ;({ data, error } = await client.from('user_roles').select('role').eq('user_id', userId).limit(1))
  }
  // 응답이 오기 전에 로그아웃/재로그인됐다면 다른 사용자의 결과이므로 버립니다.
  if (currentUser.value?.id !== userId) return
  if (error) {
    // 조용히 user 로 남으면 원인을 알 수 없으므로 화면에 노출합니다.
    // (흔한 원인: Data API 의 Refresh schema cache 미실행, schema.sql 미적용)
    toast.error(`권한(user_roles) 조회 실패: ${error.message ?? JSON.stringify(error)}`)
    console.error('[auth-state] user_roles 조회 실패:', error)
    return
  }
  const row = (data as { role?: string; branch_code?: string | null }[] | null)?.[0]
  if (row?.role === 'admin' || row?.role === 'staff') userRole.value = row.role
  userBranchCode.value = row?.branch_code ?? ''
}

export async function logout(): Promise<void> {
  if (!authEnabled) return
  const { signOut } = await import('@/lib/neon-auth')
  await signOut()
  currentUser.value = null
  userRole.value = 'user'
  userBranchCode.value = ''
}
