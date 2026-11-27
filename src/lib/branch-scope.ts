// 지점 범위 판정 — DB 함수 public.can_access_branch(b) 와 같은 규칙(sql/2026-11-27_branch_scope.sql).
//   admin 이거나 계정 지점(user_roles.branch_code)이 비어 있으면 전 지점,
//   아니면 행의 지점(branch_code)이 계정 지점과 같을 때만. 행 지점이 비어 있으면(미배정) 지점 계정에는 보이지 않습니다.
import type { UserRole } from '@/lib/types'

export function canAccessBranch(role: UserRole, userBranch: string, rowBranch: string | null | undefined): boolean {
  if (role === 'admin' || !userBranch) return true
  return (rowBranch ?? '') === userBranch
}
