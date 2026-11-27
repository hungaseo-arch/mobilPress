// Neon Data API (PostgREST 호환) 클라이언트.
// apiFetch 의 '/mobil-press/...' 경로를 neon-js 쿼리 빌더 호출로 변환합니다.
// 인증 토큰(JWT)은 neon-js 클라이언트가 자동으로 첨부합니다.
// DB 컬럼은 snake_case, 앱 타입은 camelCase 이므로 여기서 양방향 매핑합니다.
import { AuthRequiredError } from '@neondatabase/neon-js'
import { buildSummary, jsonResponse as json } from '@/lib/api-helpers'
import { createAccountAsAdmin, getNeonClient } from '@/lib/neon-auth'
import { USER_ROLES } from '@/lib/types'
import { findBranch } from '@/lib/branches'
import type {
  AccessLog,
  AuditLog,
  BudgetEntry,
  Customer,
  Installation,
  MemberAccount,
  MobilPressData,
  UserRole,
} from '@/lib/types'

// 현재 데이터 규모(고객/작업 기록 수백 건, docs/NEON-SETUP.md)보다 10배 이상 여유를 둔 상한.
// PostgREST 기본 응답 상한에 기대지 않고 명시적으로 방어하기 위함 — 화면 결과에는 영향 없음.
const MAIN_TABLE_LIMIT = 5000

// ── snake_case(DB) ↔ camelCase(앱) 매핑 ─────────────────────
type Row = Record<string, unknown>

function toCamel(key: string): string {
  return key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())
}

function toSnake(key: string): string {
  return key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)
}

function rowToCamel<T>(row: Row): T {
  const out: Row = {}
  for (const [key, value] of Object.entries(row)) out[toCamel(key)] = value ?? ''
  return out as T
}

const NULLABLE_CODES = new Set(['branchCode', 'siteCode', 'vehicleCode'])

function formToSnake(form: Row): Row {
  const out: Row = {}
  for (const [key, value] of Object.entries(form)) {
    // date 컬럼과 지점·거점·차량 코드(FK)에 빈 문자열은 넣을 수 없으므로 null 로 변환
    out[toSnake(key)] = value === '' && (key.toLowerCase().includes('date') || NULLABLE_CODES.has(key)) ? null : value
  }
  return out
}

// ── Data API 호출 ────────────────────────────────────────────
function requireClient() {
  const client = getNeonClient()
  if (!client) {
    throw new Error(
      'VITE_NEON_DATA_API_URL / VITE_NEON_AUTH_URL 이 설정되지 않았습니다. docs/NEON-SETUP.md 를 참고하세요.',
    )
  }
  return client
}

/** user_roles 는 계정당 0~1행 — 행이 없는 계정(가입 기본값 user)은 새로 만든다.
 *  upsert 대신 update → insert 순으로 처리해 PostgREST 의 merge-duplicates 에 의존하지 않는다.
 *  branchCode: 담당 지점('' = 전 지점 → null). undefined 면 지점은 건드리지 않는다(역할만 변경). */
async function setUserRole(client: ReturnType<typeof requireClient>, userId: string, role: UserRole, branchCode?: string) {
  const values: Row = { role }
  if (branchCode !== undefined) values.branch_code = branchCode || null
  const updated = unwrap<{ userId: string; role: UserRole }>(
    await client.from('user_roles').update(values).eq('user_id', userId).select(),
  )
  if (!updated.length) {
    const inserted = await client.from('user_roles').insert({ user_id: userId, ...values }).select()
    if (inserted.error) {
      // 동시 요청으로 그 사이 다른 요청이 먼저 같은 행을 만들었을 수 있다 — update 로 재시도한다.
      const retried = unwrap<{ userId: string; role: UserRole }>(
        await client.from('user_roles').update(values).eq('user_id', userId).select(),
      )
      if (!retried.length) unwrap(inserted) // 재시도도 못 찾으면 원래 삽입 오류를 그대로 던진다
    }
  }
}

function unwrap<T>(result: { data: unknown; error: { message?: string } | null }): T[] {
  if (result.error) {
    throw new Error(`Neon Data API 오류: ${result.error.message ?? JSON.stringify(result.error)}`)
  }
  return ((result.data ?? []) as Row[]).map((row) => rowToCamel<T>(row))
}

// ── 앱 경로('/mobil-press/...') 라우팅 ──────────────────────
export async function neonFetch(path: string, options?: RequestInit): Promise<Response> {
  const method = (options?.method ?? 'GET').toUpperCase()
  const body = typeof options?.body === 'string' ? (JSON.parse(options.body) as Row) : undefined

  try {
    const client = requireClient()

    if (path === '/mobil-press/data' && method === 'GET') {
      const [customers, installations, budgetEntries] = await Promise.all([
        client
          .from('customers')
          .select('*')
          .order('updated_at', { ascending: false })
          .limit(MAIN_TABLE_LIMIT)
          .then((r) => unwrap<Customer>(r)),
        client
          .from('installations')
          .select('*')
          .order('work_date', { ascending: false })
          .limit(MAIN_TABLE_LIMIT)
          .then((r) => unwrap<Installation>(r)),
        client
          .from('budget_entries')
          .select('*')
          .order('entry_date', { ascending: true })
          .limit(MAIN_TABLE_LIMIT)
          .then((r) => unwrap<BudgetEntry>(r)),
      ])
      const data: MobilPressData = {
        customers,
        installations,
        budgetEntries,
        summary: buildSummary(customers, installations),
      }
      return json(data)
    }

    if (path === '/mobil-press/access-logs' && method === 'GET') {
      const rows = unwrap<AccessLog>(
        await client
          .from('access_logs')
          .select('*')
          .order('occurred_at', { ascending: false })
          .limit(500),
      )
      return json(rows)
    }

    if (path === '/mobil-press/audit-logs' && method === 'GET') {
      const [logs, users] = await Promise.all([
        client
          .from('audit_logs')
          .select('id,table_name,record_id,action,changed_by,changed_at')
          .order('changed_at', { ascending: false })
          .limit(500)
          .then((r) => unwrap<AuditLog>(r)),
        client
          .from('user_directory')
          .select('*')
          .then((r) => unwrap<{ userId: string; email: string; name: string }>(r)),
      ])
      const byId = new Map(users.map((u) => [u.userId, u.email]))
      return json(logs.map((l) => ({ ...l, changedByEmail: byId.get(l.changedBy) ?? l.changedBy })))
    }

    // 회원관리(admin 전용) — 계정 목록은 user_accounts 뷰가 admin 에게만 행을 돌려주고,
    // 역할 변경은 user_roles 의 RLS(admin, 본인 제외)가 서버에서 재검증한다.
    if (path === '/mobil-press/members' && method === 'GET') {
      const rows = unwrap<MemberAccount>(
        await client
          .from('user_accounts')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(MAIN_TABLE_LIMIT),
      )
      return json(rows)
    }

    if (path === '/mobil-press/members' && method === 'POST') {
      const name = String(body?.name ?? '').trim()
      const email = String(body?.email ?? '').trim()
      const password = String(body?.password ?? '')
      const role = String(body?.role ?? 'user') as UserRole
      const branchCode = String(body?.branchCode ?? '')
      if (!name || !email) return json({ error: '이름과 이메일을 입력하세요.' }, 400)
      if (password.length < 8) return json({ error: '비밀번호는 8자 이상이어야 합니다.' }, 400)
      if (!USER_ROLES.includes(role)) return json({ error: `알 수 없는 역할입니다: ${role}` }, 400)
      if (branchCode && !findBranch(branchCode)) return json({ error: `알 수 없는 지점입니다: ${branchCode}` }, 400)
      let userId = await createAccountAsAdmin(name, email, password)
      if (role !== 'user' || branchCode) {
        if (!userId) {
          // 가입 응답에 id 가 없으면 계정 뷰에서 이메일로 찾는다.
          const found = unwrap<MemberAccount>(
            await client.from('user_accounts').select('*').eq('email', email).limit(1),
          )
          userId = found[0]?.userId ?? ''
        }
        if (!userId) return json({ error: '계정은 만들었지만 권한을 지정하지 못했습니다. 목록에서 권한을 바꿔 주세요.' }, 500)
        await setUserRole(client, userId, role, branchCode)
      }
      return json({ userId, email, name, role, branchCode }, 201)
    }

    const memberMatch = path.match(/^\/mobil-press\/members\/([^/]+)$/)
    if (memberMatch && method === 'PATCH') {
      const role = String(body?.role ?? '') as UserRole
      if (!USER_ROLES.includes(role)) return json({ error: `알 수 없는 역할입니다: ${role}` }, 400)
      const branchCode = body?.branchCode === undefined ? undefined : String(body.branchCode ?? '')
      if (branchCode && !findBranch(branchCode)) return json({ error: `알 수 없는 지점입니다: ${branchCode}` }, 400)
      const userId = memberMatch[1]
      await setUserRole(client, userId, role, branchCode)
      return json({ userId, role, ...(branchCode === undefined ? {} : { branchCode }) })
    }

    if (memberMatch && method === 'DELETE') {
      // 계정 원본(neon_auth."user")은 Data API 로 직접 지울 수 없어, public 스키마의
      // security definer 함수를 호출한다. admin 여부·본인 계정 여부는 함수가 재검증한다.
      const userId = memberMatch[1]
      const rpc = client as unknown as {
        rpc: (fn: string, args: Row) => PromiseLike<{ error: { message?: string } | null }>
      }
      const { error } = await rpc.rpc('delete_member', { target_user_id: userId })
      if (error) throw new Error(`Neon Data API 오류: ${error.message ?? JSON.stringify(error)}`)
      return json({ ok: true })
    }

    for (const table of ['customers', 'installations', 'budget_entries'] as const) {
      if (path === `/mobil-press/${table}` && method === 'POST') {
        const rows = unwrap<Customer | Installation | BudgetEntry>(
          await client.from(table).insert(formToSnake(body ?? {})).select(),
        )
        return json(rows[0], 201)
      }

      const match = path.match(new RegExp(`^/mobil-press/${table}/([^/]+)$`))
      if (match) {
        const id = match[1]
        if (method === 'PATCH') {
          const rows = unwrap<Customer | Installation | BudgetEntry>(
            await client.from(table).update(formToSnake(body ?? {})).eq('id', id).select(),
          )
          return json(rows[0] ?? { error: '대상을 찾을 수 없습니다.' }, rows[0] ? 200 : 404)
        }
        if (method === 'DELETE') {
          unwrap(await client.from(table).delete().eq('id', id))
          return json({ ok: true })
        }
      }
    }

    return json({ error: `알 수 없는 요청입니다: ${method} ${path}` }, 404)
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return json({ error: '로그인이 필요합니다.' }, 401)
    }
    return json({ error: error instanceof Error ? error.message : 'Neon 요청에 실패했습니다.' }, 500)
  }
}
