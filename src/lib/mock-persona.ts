// mock 모드 전용 계정 흉내 — 로그인이 없는 mock 에서 역할·지점별 화면과 권한을 확인하기 위한 값입니다.
// localStorage 'mobilpress-mock-persona' = {"role":"staff","branchCode":"SRG"} 처럼 넣고 새로고침합니다.
// 값이 없으면 지금까지와 같이 admin·전 지점으로 동작합니다. neon/proxy 모드에서는 읽지 않습니다.
import { dataMode } from '@/lib/api'
import { USER_ROLES, type UserRole } from '@/lib/types'

export interface MockPersona {
  role: UserRole
  branchCode: string
  /** 회원관리의 '본인' 판정용 — admin 은 mock 회원 목록의 mock-user-1 */
  userId: string
}

export const MOCK_PERSONA_KEY = 'mobilpress-mock-persona'

export function readMockPersona(): MockPersona | null {
  if (dataMode !== 'mock' || typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(MOCK_PERSONA_KEY)
    if (!raw) return null
    const p = JSON.parse(raw) as Partial<MockPersona>
    if (!p.role || !USER_ROLES.includes(p.role)) return null
    return {
      role: p.role,
      branchCode: typeof p.branchCode === 'string' ? p.branchCode : '',
      userId: p.userId ?? (p.role === 'admin' ? 'mock-user-1' : 'mock-persona'),
    }
  } catch {
    return null
  }
}
