// 내장 mock API — 백엔드(VITE_API_PROXY_TARGET) 없이 앱이 완전 독립 동작하도록
// /api/mobil-press/* 요청을 브라우저 localStorage 기반 저장소로 처리합니다.
import { buildSummary, jsonResponse as json } from '@/lib/api-helpers'
import { canAccessBranch } from '@/lib/branch-scope'
import { findBranch } from '@/lib/branches'
import { readMockPersona } from '@/lib/mock-persona'
import type {
  AccessLog,
  AuditLog,
  BudgetEntry,
  BudgetEntryForm,
  Customer,
  CustomerForm,
  Installation,
  InstallationForm,
  MemberAccount,
  MobilPressData,
  UserRole,
} from '@/lib/types'

// mock 모드 전용 더미 로그 — 로그 탭이 비어 보이지 않도록 화면 확인용으로만 사용합니다.
const mockAccessLogs: AccessLog[] = [
  {
    id: 1,
    userId: 'mock-user-1',
    email: 'admin@ptascendo.com',
    userName: 'Admin Demo',
    event: 'login',
    ipAddress: '203.0.113.10',
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/128.0',
    occurredAt: '2026-08-14T02:15:00.000Z',
    sessionId: 'mock-user-1:2026-08-14T02:15:00.000Z',
  },
  {
    id: 2,
    userId: 'mock-user-2',
    email: 'firman@ptascendo.com',
    userName: 'Firman',
    event: 'login',
    ipAddress: '203.0.113.24',
    userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/128.0 Mobile',
    occurredAt: '2026-08-13T10:00:00.000Z',
    sessionId: 'mock-user-2:2026-08-13T10:00:00.000Z',
  },
  {
    id: 3,
    userId: 'mock-user-2',
    email: 'firman@ptascendo.com',
    userName: 'Firman',
    event: 'logout',
    ipAddress: '203.0.113.24',
    userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/128.0 Mobile',
    occurredAt: '2026-08-13T18:05:00.000Z',
    sessionId: 'mock-user-2:2026-08-13T10:00:00.000Z',
  },
  {
    id: 4,
    userId: 'mock-user-3',
    email: 'arun@ptascendo.com',
    userName: 'Arun',
    event: 'login',
    ipAddress: '203.0.113.31',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) Safari/604.1',
    occurredAt: '2026-08-12T09:12:00.000Z',
    sessionId: 'mock-user-3:2026-08-12T09:12:00.000Z',
  },
]

const mockAuditLogs: AuditLog[] = [
  {
    id: 1,
    tableName: 'installations',
    recordId: 'mock-installation-1',
    action: 'insert',
    changedBy: 'mock-user-2',
    changedByEmail: 'firman@ptascendo.com',
    changedAt: '2026-08-13T18:00:00.000Z',
  },
  {
    id: 2,
    tableName: 'budget_entries',
    recordId: 'mock-budget-1',
    action: 'update',
    changedBy: 'mock-user-1',
    changedByEmail: 'admin@ptascendo.com',
    changedAt: '2026-08-12T11:30:00.000Z',
  },
  {
    id: 3,
    tableName: 'customers',
    recordId: 'mock-customer-1',
    action: 'insert',
    changedBy: 'mock-user-1',
    changedByEmail: 'admin@ptascendo.com',
    changedAt: '2026-08-10T08:20:00.000Z',
  },
]

// mock 모드 전용 더미 계정 — 회원관리 탭 화면 확인용. 역할 변경·삭제는 이 배열에만 반영되며
// (localStorage 에 저장하지 않으므로) 새로고침하면 초기값으로 돌아갑니다.
const mockMembers: MemberAccount[] = [
  {
    userId: 'mock-user-1',
    email: 'admin@ptascendo.com',
    name: 'Admin Demo',
    role: 'admin',
    branchCode: '',
    createdAt: '2026-06-01T01:00:00.000Z',
    lastLoginAt: '2026-08-14T02:15:00.000Z',
  },
  {
    userId: 'mock-user-2',
    email: 'firman@ptascendo.com',
    name: 'Firman',
    role: 'staff',
    branchCode: '',
    createdAt: '2026-06-14T03:20:00.000Z',
    lastLoginAt: '2026-08-13T10:00:00.000Z',
  },
  {
    userId: 'mock-user-3',
    email: 'arun@ptascendo.com',
    name: 'Arun',
    role: 'staff',
    branchCode: '',
    createdAt: '2026-07-02T06:40:00.000Z',
    lastLoginAt: '2026-08-12T09:12:00.000Z',
  },
  {
    userId: 'mock-user-4',
    email: 'guest@ptascendo.com',
    name: 'Guest',
    role: 'user',
    branchCode: '',
    createdAt: '2026-08-18T04:05:00.000Z',
    lastLoginAt: '',
  },
]

const STORAGE_KEY = 'mobilpress-data-v1'

interface StoredData {
  customers: Customer[]
  installations: Installation[]
  budgetEntries: BudgetEntry[]
}

// 수금 열 도입(카드 mp-smg-04) 전 저장분 — sql/2026-11-27_collection.sql 백필과 같은 값으로 채웁니다
// (수금 완료, 수금액 = 수령액). 저장된 수령액·할인율은 그대로 둡니다.
function withCollection(item: Installation): Installation {
  return {
    ...item,
    collectedAmount: item.collectedAmount ?? item.receivedAmount ?? 0,
    collectedDate: item.collectedDate ?? '',
    paymentStatus: item.paymentStatus ?? 'paid',
    adjustReason: item.adjustReason ?? '',
  }
}

function loadStore(): StoredData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredData>
      return {
        customers: parsed.customers ?? [],
        installations: (parsed.installations ?? []).map(withCollection),
        budgetEntries: parsed.budgetEntries ?? [],
      }
    }
  } catch {
    // 손상된 데이터는 무시하고 빈 저장소로 시작
  }
  return { customers: [], installations: [], budgetEntries: [] }
}

function saveStore(data: StoredData): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
}

function createId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

// RLS 흉내 — DB 정책(sql/2026-11-27_branch_scope.sql)과 같은 판정.
//   계정 흉내(mock-persona)가 없으면 지금까지처럼 admin·전 지점으로 모두 허용합니다.
const rlsDenied = () => json({ error: 'new row violates row-level security policy' }, 403)
const adminOnly = () => json({ error: '관리자만 할 수 있습니다.' }, 403)

/**
 * mock 라우터. apiFetch 가 넘겨준 경로('/mobil-press/...')와 RequestInit 를 받아
 * 실제 백엔드와 같은 형태의 Response 를 돌려줍니다.
 */
export async function mockFetch(path: string, options?: RequestInit): Promise<Response> {
  const method = (options?.method ?? 'GET').toUpperCase()
  const body = typeof options?.body === 'string' ? JSON.parse(options.body) : undefined
  const store = loadStore()
  const now = new Date().toISOString()
  const persona = readMockPersona()
  const role: UserRole = persona?.role ?? 'admin'
  const userBranch = persona?.branchCode ?? ''
  const isAdmin = role === 'admin'
  const isStaff = role !== 'user'
  /** select·update USING — 이 계정에 보이는 행인지 */
  const visible = (row: { branchCode?: string }) => canAccessBranch(role, userBranch, row.branchCode)
  /** insert·update WITH CHECK — staff 이상이고 결과 행의 지점이 범위 안인지 */
  const writable = (row: { branchCode?: string }) => isStaff && canAccessBranch(role, userBranch, row.branchCode)

  if (path === '/mobil-press/access-logs' && method === 'GET') {
    return json(isAdmin ? mockAccessLogs : [])
  }

  // audit_logs_select 는 is_admin() 전용 — 다른 계정에는 0건(스냅샷 노출 차단)
  if (path === '/mobil-press/audit-logs' && method === 'GET') {
    return json(isAdmin ? mockAuditLogs : [])
  }

  // user_accounts 뷰는 where is_admin() 게이트 — admin 이 아니면 0행
  if (path === '/mobil-press/members' && method === 'GET') {
    return json(isAdmin ? mockMembers : [])
  }

  if (path === '/mobil-press/members' && method === 'POST') {
    if (!isAdmin) return adminOnly()
    const form = body as { name: string; email: string; role: UserRole; branchCode?: string }
    if (form.branchCode && !findBranch(form.branchCode)) return json({ error: `알 수 없는 지점입니다: ${form.branchCode}` }, 400)
    if (mockMembers.some((m) => m.email.toLowerCase() === form.email.toLowerCase())) {
      return json({ error: '이미 등록된 이메일입니다.' }, 409)
    }
    const member: MemberAccount = {
      userId: `mock-user-${Date.now()}`,
      email: form.email,
      name: form.name,
      role: form.role,
      branchCode: form.branchCode ?? '',
      createdAt: new Date().toISOString(),
      lastLoginAt: '',
    }
    mockMembers.unshift(member)
    return json(member, 201)
  }

  const memberMatch = path.match(/^\/mobil-press\/members\/([^/]+)$/)
  if (memberMatch && method === 'PATCH') {
    // user_roles_update_admin: admin 이고 본인 행이 아닐 때만
    if (!isAdmin || memberMatch[1] === persona?.userId) return adminOnly()
    const member = mockMembers.find((m) => m.userId === memberMatch[1])
    if (!member) return json({ error: '계정을 찾을 수 없습니다.' }, 404)
    const next = body as { role: UserRole; branchCode?: string }
    if (next.branchCode && !findBranch(next.branchCode)) return json({ error: `알 수 없는 지점입니다: ${next.branchCode}` }, 400)
    member.role = next.role
    if (next.branchCode !== undefined) member.branchCode = next.branchCode
    return json(member)
  }

  if (memberMatch && method === 'DELETE') {
    if (!isAdmin || memberMatch[1] === persona?.userId) return adminOnly()
    const index = mockMembers.findIndex((m) => m.userId === memberMatch[1])
    if (index === -1) return json({ error: '계정을 찾을 수 없습니다.' }, 404)
    mockMembers.splice(index, 1)
    return json({ ok: true })
  }

  if (path === '/mobil-press/data' && method === 'GET') {
    const customers = store.customers.filter(visible)
    const installations = store.installations.filter(visible)
    const data: MobilPressData = {
      customers: [...customers].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      installations: [...installations].sort((a, b) => b.workDate.localeCompare(a.workDate)),
      budgetEntries: [...store.budgetEntries].sort((a, b) => (a.entryDate || '').localeCompare(b.entryDate || '')),
      summary: buildSummary(customers, installations),
    }
    return json(data)
  }

  if (path === '/mobil-press/customers' && method === 'POST') {
    if (!writable(body as CustomerForm)) return rlsDenied()
    const customer: Customer = { ...(body as CustomerForm), id: createId(), createdAt: now, updatedAt: now }
    store.customers.push(customer)
    saveStore(store)
    return json(customer, 201)
  }

  const customerMatch = path.match(/^\/mobil-press\/customers\/([^/]+)$/)
  if (customerMatch) {
    const index = store.customers.findIndex((c) => c.id === customerMatch[1])
    // 범위 밖 행은 RLS 로 보이지 않으므로 없는 행과 같게 404
    if (index === -1 || !visible(store.customers[index])) return json({ error: '고객을 찾을 수 없습니다.' }, 404)
    if (method === 'PATCH') {
      const next = { ...store.customers[index], ...(body as Partial<CustomerForm>) }
      if (!isStaff) return rlsDenied()
      if (!writable(next)) return rlsDenied()
      store.customers[index] = { ...next, updatedAt: now }
      saveStore(store)
      return json(store.customers[index])
    }
    if (method === 'DELETE') {
      if (!isAdmin) return adminOnly()
      store.customers.splice(index, 1)
      saveStore(store)
      return json({ ok: true })
    }
  }

  if (path === '/mobil-press/installations' && method === 'POST') {
    if (!writable(body as InstallationForm)) return rlsDenied()
    const installation: Installation = { ...(body as InstallationForm), id: createId(), createdAt: now, updatedAt: now }
    store.installations.push(installation)
    saveStore(store)
    return json(installation, 201)
  }

  const installationMatch = path.match(/^\/mobil-press\/installations\/([^/]+)$/)
  if (installationMatch) {
    const index = store.installations.findIndex((i) => i.id === installationMatch[1])
    if (index === -1 || !visible(store.installations[index])) return json({ error: '장착 정보를 찾을 수 없습니다.' }, 404)
    if (method === 'PATCH') {
      const next = { ...store.installations[index], ...(body as Partial<InstallationForm>) }
      // USING(기존 행)·WITH CHECK(바뀐 행) 둘 다 — 다른 지점으로 옮기는 수정은 거부
      if (!writable(store.installations[index]) || !writable(next)) return rlsDenied()
      store.installations[index] = { ...next, updatedAt: now }
      saveStore(store)
      return json(store.installations[index])
    }
    if (method === 'DELETE') {
      if (!isAdmin) return adminOnly()
      store.installations.splice(index, 1)
      saveStore(store)
      return json({ ok: true })
    }
  }

  // 예산은 전 지점 공유(정책 변경 없음) — staff 이상 등록·수정, admin 삭제
  if (path === '/mobil-press/budget_entries' && method === 'POST') {
    if (!isStaff) return rlsDenied()
    const entry: BudgetEntry = { ...(body as BudgetEntryForm), id: createId(), createdAt: now, updatedAt: now }
    store.budgetEntries.push(entry)
    saveStore(store)
    return json(entry, 201)
  }

  const budgetMatch = path.match(/^\/mobil-press\/budget_entries\/([^/]+)$/)
  if (budgetMatch) {
    const index = store.budgetEntries.findIndex((b) => b.id === budgetMatch[1])
    if (index === -1) return json({ error: '예산 항목을 찾을 수 없습니다.' }, 404)
    if (method === 'PATCH') {
      if (!isStaff) return rlsDenied()
      store.budgetEntries[index] = {
        ...store.budgetEntries[index],
        ...(body as Partial<BudgetEntryForm>),
        updatedAt: now,
      }
      saveStore(store)
      return json(store.budgetEntries[index])
    }
    if (method === 'DELETE') {
      if (!isAdmin) return adminOnly()
      store.budgetEntries.splice(index, 1)
      saveStore(store)
      return json({ ok: true })
    }
  }

  return json({ error: `알 수 없는 요청입니다: ${method} ${path}` }, 404)
}

// mock 모드 전용 — 브라우저 테스트(tests/mobile-cards.mjs)가 화면을 거치지 않은 직접 요청도
// RLS 흉내로 막히는지 확인할 때 씁니다. 이 모듈은 mock 모드에서만 불러오므로 neon 번들에는 없습니다.
if (typeof window !== 'undefined') {
  ;(window as unknown as { __mobilpressMock?: { fetch: typeof mockFetch } }).__mobilpressMock = { fetch: mockFetch }
}
