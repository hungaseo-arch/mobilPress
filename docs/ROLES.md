# 계정 권한 관리 SQL

Neon 콘솔 → **SQL Editor** 에서 실행합니다.

> ⚠️ 콘솔 Auth → Users 의 "Admin" 배지(Make admin)는 로그인 시스템(Better Auth) 내부 역할이며
> **앱 권한과 무관합니다.** 앱 권한은 아래의 `public.user_roles` 테이블로만 관리합니다.

## 역할별 권한

| 역할 | 조회 | 등록·수정 | 삭제 | 작업보고서 열람 |
|---|---|---|---|---|
| admin | ✅ | ✅ | ✅ | ✅ |
| staff | ✅ | ✅ | ❌ | ✅ |
| user (가입 기본값) | ✅ | ❌ | ❌ | ❌ |

권한 변경 후 앱을 **새로고침**하면 반영됩니다.

## 지점 범위 (2026-11-27, 카드 mp-smg-03)

`user_roles.branch_code` 로 계정의 담당 지점을 정합니다. **null = 전 지점**(기존 계정은 모두 null 로 시작해 그대로 동작).
값이 있으면 그 지점의 장착 실적(`installations`)·고객(`customers`)만 조회·등록·수정할 수 있고, 서버 RLS 가
`public.can_access_branch(branch_code)` 로 다시 검증합니다(화면 우회 호출도 거부). 마이그레이션: `sql/2026-11-27_branch_scope.sql`.

| 역할 | 지점 범위 | 실적·고객 조회 | 등록 | 수정 | 다른 지점으로 옮기기 | 삭제 | 예산 집행 | 감사 로그·접속 기록·회원관리 | 화면 지점 필터 | 폼 지점 |
|---|---|---|---|---|---|---|---|---|---|---|
| admin | 항상 전 지점(branch_code 무시) | 전 지점 + 미배정 | ✅ 아무 지점 | ✅ | ✅ | ✅ | 조회·등록·수정·삭제 | ✅ | ✅ | 필수 선택 |
| staff | null (지점 미지정) | 전 지점 + 미배정 | ✅ 아무 지점 | ✅ | ✅ | ❌ | 조회·등록·수정 | ❌ | ✅ | 필수 선택 |
| staff | 예: `SRG` | SRG 만 (미배정 안 보임) | SRG 만 | SRG 행만 | ❌ (403) | ❌ | 조회·등록·수정(지점 범위 없음) | ❌ | ❌ | SRG 고정 |
| staff | 거점 예: `KRG` | `branch_code = 'KRG'` 인 행만 | KRG 만 | KRG 행만 | ❌ | ❌ | 조회·등록·수정 | ❌ | ❌ | KRG 고정 |
| user | null 또는 행 없음 | 전 지점 + 미배정 | ❌ | ❌ | ❌ | ❌ | 조회 | ❌ | ✅ | (폼 없음) |
| user | 예: `SRG` | SRG 만 | ❌ | ❌ | ❌ | ❌ | 조회 | ❌ | ❌ | (폼 없음) |

- **계정 담당 지점은 JBD·SUB·SRG·TKG·BPN 중에서만 지정, JKT·KRG 지정 금지** (2026-11-27, 카드 mp-smg-04 — KRG 계정은 만들지 않습니다).
- **화면 지점 필터는 지점 미지정 계정 모두**(admin·지점 미지정 staff·지점 미지정 user)에게 보입니다. 지점 계정에는 숨깁니다(서버가 이미 자기 지점만 돌려줌). (카드 mp-smg-04)
- **지점은 저장할 때 필수입니다.** 지점 계정은 자기 지점으로 고정, admin·지점 미지정 계정은 직접 골라야 합니다.
  지점이 비어 있는 기존 행은 그대로 두되, 수정할 때 지점을 채우라는 안내가 뜨고 채워야 저장됩니다.
- 지점 계정의 새 실적은 요청고객(기본값 `PT. Total Tire Bank`)이 빈 칸으로 시작해 직접 입력해야 합니다.
  admin·지점 미지정 계정은 기본값을 유지합니다. 작업자 버튼은 그 지점 명단(`workersFor`)만 보입니다.
- 감사 로그(`audit_logs`) 조회는 **admin 만**입니다(지점 계정이 이력으로 다른 지점 데이터를 보지 않도록).
- 예산 집행(`budget_entries`)에는 지점 범위를 두지 않았습니다(기존 정책 그대로).
- `branches`·`vehicles` 마스터: 로그인 사용자 읽기 전용, 쓰기 정책은 admin 만(grant 는 select 만 — 변경은 SQL Editor).
- (참고 — 위 규칙으로 지정하지 않음) 거점(KRG)을 담당 지점으로 지정하면 실적의 `branch_code` 가 KRG 인 행만 해당합니다
  (`site_code = 'KRG'` 인 JBD 실적은 포함되지 않음).

### 담당 지점 지정

앱: 회원관리 탭의 **지점(Cabang)** 선택 상자(확인 창 1회, 본인 행은 비활성). 계정 등록 창에서도 고를 수 있습니다.
선택지는 **전 지점(빈 값) + JBD·SUB·SRG·TKG·BPN** 뿐이고 JKT(본사)·KRG(거점)는 나오지 않습니다(2026-11-27, 카드 mp-smg-04b).
이미 JKT·KRG 가 저장된 계정은 그 값이 '선택 불가' 로 표시된 채 유지되고(저장값은 바꾸지 않음), 표 위에 ID·KO 경고가 뜹니다.
다른 지점이나 전 지점으로 바꾸면 그 선택지와 경고가 사라지고 다시 고를 수 없습니다. DB 변경은 없습니다(앱 선택지만).
SQL Editor:

```sql
-- 지점 지정 (user_roles 행이 없으면 staff 로 새로 만들고, 있으면 역할은 두고 지점만 바꿈)
insert into public.user_roles (user_id, role, branch_code)
values ((select id::text from neon_auth."user" where email = '대상이메일'), 'staff', 'SRG')
on conflict (user_id) do update set branch_code = excluded.branch_code;

-- 전 지점으로 되돌리기
update public.user_roles set branch_code = null
where user_id = (select id::text from neon_auth."user" where email = '대상이메일');
```

### 조회 전용(user) 마스킹 — 해제됨 (2026-11-20)

> 2026-11-20 사용자 요청으로 `user` 역할 화면 마스킹을 모두 해제했습니다. 금액·고객명·위치가 그대로 보이고 고객명 검색도 가능합니다. 작업보고서 열람은 별도 정책(`REPORT_POLICY`)이라 그대로 막혀 있습니다. 다시 켜려면 `src/lib/auth-state.ts` 의 `MASK_USER_ROLE` 을 `true` 로 바꿉니다. 아래는 마스킹이 켜져 있을 때의 동작 기록입니다.

`user` 역할은 화면에서 **금액·고객명·위치**가 가려져 보입니다. 금액은 `Rp ••••••` 로 자릿수까지
감추고, 고객명·지역·담당자명은 단어 첫 글자만 남깁니다(`PT. Astra Jaya` → `P•• A•••• J•••`) —
행을 서로 구분할 수 있어야 표와 순위가 읽히기 때문입니다. 가려진 이름을 검색으로 되짚는 것을 막기
위해 검색 대상에서도 고객명을 제외하고, 고객명이 담긴 작업보고서 스캔본은 미리보기·다운로드를 막습니다.

> ⚠️ 이것은 **화면 표시** 마스킹입니다. Data API 응답에는 원값이 그대로 들어오므로 개발자도구로는
> 확인할 수 있습니다. 서버에서 실제로 감추려면 조회 전용 역할용 별도 뷰를 만들어 RLS 로 분기해야 합니다.

## 앱에서 권한 변경하기 — 회원관리 탭 (2026-09-01)

admin 으로 로그인하면 상단에 **회원관리** 탭이 보입니다. 가입 계정 목록(이메일·이름·가입일·
최근 로그인)이 표시되고, 각 행의 선택 상자로 역할을 admin / staff / user 로 바로 바꿀 수 있습니다.
아래의 SQL 절차는 그대로 유효하며, 첫 admin 지정처럼 **앱에서 할 수 없는 경우**의 수단입니다.

- 목록은 `public.user_accounts` 뷰(뷰 소유자 권한으로 동작 + `where public.is_admin()` 게이트)로
  조회하므로 admin 이 아닌 계정에는 **0행**이 돌아옵니다.
- 역할 변경은 `public.user_roles` 의 RLS(`user_roles_insert_admin` / `user_roles_update_admin`)가
  서버에서 다시 검증합니다 — 화면을 우회한 직접 호출도 admin 이 아니면 거부됩니다.
- **본인 계정의 역할은 바꿀 수 없습니다**(화면에서 비활성 + DB 정책의 `user_id <> auth.user_id()`).
  마지막 admin 이 스스로 권한을 잃어 아무도 되돌릴 수 없게 되는 상황을 막기 위함이며,
  그런 경우의 복구 수단은 아래 SQL 입니다.
- **계정 등록** (2026-11-19): 상단 "계정 등록" 버튼으로 이름·이메일·초기 비밀번호(8자 이상)·권한을 입력해
  계정을 만든다. 기본 권한은 `user`(조회 전용). 가입 엔드포인트를 쿠키 없이 직접 호출하므로 **관리자 세션은 바뀌지
  않는다**. 권한이 `user` 가 아니면 이어서 `user_roles` 에 반영한다(RLS 가 admin 여부를 재검증). 초기 비밀번호는
  회원에게 직접 전달하고, 회원은 로그인 화면의 비밀번호 재설정으로 바꿀 수 있다.
- **비밀번호 변경** (2026-11-19): 각 행의 열쇠 버튼. 본인 행은 현재 비밀번호를 확인한 뒤 새 비밀번호로 바꾼다.
  다른 회원 행은 그 회원 이메일로 재설정 링크를 보낸다(확인 창 1회). 인증 서버가 관리자의 타인 비밀번호 직접 변경을
  지원하지 않으므로, 회원이 링크로 직접 설정한다. 재설정 메일 발송에는 Neon Auth 의 이메일 설정이 필요하다.
- **계정 삭제**: 각 행 오른쪽 휴지통 버튼으로 가입 계정을 지웁니다(확인 창 1회). 계정 원본은 Neon Auth 가
  관리하는 `neon_auth."user"` 에 있고 Data API 는 `public` 스키마만 노출하므로, `public.delete_member(text)`
  security definer 함수를 호출하고 그 안에서 `is_admin()` 과 본인 여부를 **서버에서 다시 검증**합니다.
  - 함께 지워지는 것: `user_roles` 행, Better Auth 의 세션·소셜 계정 연결(즉시 로그아웃되고 재로그인 불가)
  - **남는 것**: `access_logs`(접속 기록)와 `audit_logs`(변경 이력) — 계정이 사라져도 이력은 보존합니다.
    삭제 사실 자체도 `audit_logs` 에 `table_name='user_accounts'`, `action='delete'` 로 이메일·이름 스냅샷과
    함께 기록됩니다
  - **본인 계정은 삭제할 수 없습니다**(화면에서 버튼 숨김 + 함수의 `target_user_id <> auth.user_id()`).
    마지막 admin 이 스스로 사라지는 상황을 막기 위함이며, 그런 경우의 수단은 Neon 콘솔 Auth → Users 입니다
  - 같은 이메일로 다시 가입하면 새 계정(USER ID 가 다름)이 되며 역할은 기본값 `user` 로 시작합니다
- 적용에 필요한 마이그레이션: `sql/2026-09-01_user_management.sql`, `sql/2026-09-07_member_delete.sql`
  (Neon SQL Editor 에서 각각 1회 실행 → Data API 의 **Refresh schema cache**).
  `db/schema.sql` 에도 같은 내용이 반영돼 있습니다.

## 게스트 계정 (읽기 전용, 2026-08-18)

외부 공유·데모용으로 아래 계정을 앱 가입 화면에서 생성했습니다. 가입 기본값(`user`)
그대로이며 `user_roles` 에 별도 행을 추가하지 않았으므로 위 표의 `user` 행과 동일하게
**조회만 가능**합니다(등록·수정·삭제·보고서 다운로드 불가).

| 이메일 | 비밀번호 |
|---|---|
| guest@ptascendo.com | ascendo123 |

> 권한을 회수하거나 계정을 없애려면 Neon 콘솔 Auth → Users 에서 삭제하거나,
> 위 "권한 회수" 절차대로 `user_roles` 를 `user` 로 유지하면 됩니다(기본값이라 별도 조치 불필요).

## 이메일로 권한 부여 (권장)

`'admin'` 자리를 `'staff'` 로 바꾸면 staff 부여입니다.

```sql
insert into public.user_roles (user_id, role)
select id, 'admin' from neon_auth."user" where email = 'jhseo@ptascendo.com'
on conflict (user_id) do update set role = excluded.role;
```

### 운영팀 staff 일괄 부여 (2026-07-13)

```sql
insert into public.user_roles (user_id, role)
select id, 'staff' from neon_auth."user"
where email in (
  'firmanoey99@gmail.com',
  'arunzaelani26@gmail.com',
  'likevape8@gmail.com',
  'harunallrasyid123@gmail.com'
)
on conflict (user_id) do update set role = excluded.role;
```

### admin 부여 (2026-07-13)

```sql
insert into public.user_roles (user_id, role)
select id, 'admin' from neon_auth."user" where email = 'wisnunu354@gmail.com'
on conflict (user_id) do update set role = excluded.role;
```

> ⚠️ 대상 4명이 **먼저 앱에서 회원가입**되어 있어야 `neon_auth."user"` 에 존재합니다.
> 아직 가입 전이면 이 쿼리는 해당 계정을 건너뜁니다(가입 후 재실행). 실행 후 아래 현황 조회로 4명이 `staff` 인지 확인하세요.

## USER ID 로 권한 부여

콘솔 Auth → Users → 사용자 클릭 → User Details 의 **ID** 복사:

```sql
insert into public.user_roles (user_id, role)
values ('<USER_ID>', 'staff')
on conflict (user_id) do update set role = excluded.role;
```

## 권한 회수 (조회 전용으로 되돌리기)

```sql
update public.user_roles set role = 'user'
where user_id = (select id from neon_auth."user" where email = '대상이메일');
```

## 현재 권한 현황 조회

```sql
select u.email, u.name, coalesce(r.role, 'user') as role, u."createdAt" as joined
from neon_auth."user" u
left join public.user_roles r on r.user_id = u.id
order by u."createdAt";
```

## 참고

- 가입만 하고 `user_roles` 에 행이 없는 계정은 자동으로 `user`(조회 전용) 취급됩니다.
- 계정을 삭제 후 재가입하면 USER ID 가 바뀌므로 권한 SQL 을 다시 실행해야 합니다
  (이메일 기준 SQL 을 쓰면 새 ID 가 자동 반영됩니다).
- 모든 데이터 변경 이력은 `public.audit_logs` 에서 확인:
  ```sql
  select changed_at, changed_by, table_name, action from public.audit_logs
  order by changed_at desc limit 30;
  ```
- 계정별 접속(로그인) 기록은 `public.access_logs` 에서 확인 (트리거 설치 시점 이후부터 기록됨):
  ```sql
  select occurred_at, email, event, ip_address from public.access_logs
  order by occurred_at desc limit 50;
  ```
  > 무활동 30분이 지나면 앱이 자동으로 로그아웃하므로(`src/lib/idle-logout.ts`) 체류시간이 계산됩니다.
  > 자동 로그아웃 도입(2026-09-01) 이전에 탭만 닫고 나간 접속은 짝이 되는 logout 행이 없어
  > 계속 "접속 중"으로 표시됩니다.
  <!-- 보관기간 정책(잠정 12개월): IP·User-Agent 는 개인정보에 해당하므로 12개월 경과분은
       주기적으로 삭제하는 것을 권장. 자동 삭제 잡은 아직 구현되어 있지 않음(수동 관리). -->
  > ⚠️ `access_logs` 조회 시 계정 열은 `public.user_directory` 뷰(뷰 소유자 권한으로 동작)를 통해
  > 로그인 사용자 전원에게 직원 이메일이 노출됩니다.
