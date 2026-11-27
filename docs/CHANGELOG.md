# 변경 기록 (CHANGELOG)

주요 코드 변경 내용과 주요사항을 기록합니다. 최신 항목이 위에 옵니다.

## 2026-11-27 — 회원관리 담당 지점 선택지에서 거점 숨김 (카드 mp-smg-04b)

**근거.** 계정 담당 지점은 JBD·SUB·SRG·TKG·BPN 중에서만 지정하기로 확정(쎄오님, 2026-11-27)했는데,
회원관리 화면(행별 선택·계정 등록 창)은 마스터 전체 7개(JKT 본사·KRG 까라왕 메인 창고 포함)를 보여 줬습니다.

- **선택지**: 회원관리 표의 행별 지점 선택과 계정 등록 창 모두 '전 지점(미지정) + 지점 5개'. `branches.ts` 의 `workBranches`(kind=branch) 를
  그대로 쓰고, 판정용 `isWorkBranch(code)` 만 추가(새 코드 목록 상수 없음).
- **기존 저장값**: JKT·KRG(또는 마스터에 없는 값)가 저장된 계정은 그 행에만 현재 값을 '선택 불가' 옵션으로 남겨 빈 값처럼 보이지 않게 하고,
  표 위에 계정별 경고(ID·KO)를 띄웁니다. 모바일 320/390 은 표가 가로 스크롤이라 경고는 셀이 아니라 표 위에 둡니다.
  저장값은 자동으로 바꾸지 않으며, 다른 지점으로 바꾸면 선택지·경고가 사라집니다. DB·SQL·서버 검사 변경 없음.
- `docs/ROLES.md` 담당 지점 지정 절에 선택지·기존값 처리 추가.
- 테스트(`tests/mobile-cards.mjs`): 행별·등록 창 선택지 = 미지정 + 5개(JKT·KRG 없음, 기존 '7개' 기대값 교체),
  KRG·JKT 저장 계정의 현재 값 유지·선택 불가·다른 행엔 없음·경고 문구(1440/390/320 × ID/KO, 가로 넘침 없음), SRG 로 바꾸면 저장·경고 사라짐.
  RED 323/339, GREEN 339/339.

## 2026-11-27 — 수금 관리·할인율 계산식 변경·취소 건 합계 제외 (카드 mp-smg-04)

**근거.** 스마랑 가동 전, 청구액(수령 예정)과 실제 수금을 구분할 수 없었고, 할인율 입력값이 '할인 비율'이 아니라 '남는 비율'로 계산됐습니다
(30% 할인을 넣으면 서비스비의 30% 만 청구). 취소 건도 합계·KPI·집계에 그대로 들어갔습니다.

- **할인율 계산식**: 할인후 서비스비용 = `서비스비 × (100 − 할인율)/100`, 수령 예정 = 그 값 + 출장비(출장비 규칙 그대로).
  `api-helpers` 의 `netServiceFee`·`autoReceivedAmount` 한 곳에서 계산하고 등록 폼 자동 계산도 같은 함수를 씁니다.
  할인율은 0~100 정수만 저장(ID/KO 안내, 브라우저 min/max 대신 저장 시 검사).
  **기존 데이터는 바꾸지 않습니다** — 저장된 수령액·할인율 그대로이고, 수령액이 새 식과 다른 행은 폼을 열어도 수동 모드로 시작해 값이 유지됩니다.
  **합계가 달라지는 곳**: 월별 매출의 '할인후 서비스비용'(매번 계산) 이 할인율 ≠ 50 인 행에서 달라집니다(옛 `fee×r/100` → 새 `fee×(100−r)/100`).
  수령액·KPI·고객별·월별 수령액 합계는 저장값이라 그대로입니다. 시드 3행은 모두 할인율 50 이라 변화 없음. 영향 행은 `sql/2026-11-27_discount_check.sql`(SELECT 만)로 확인.
- **수금 필드**: 청구·수령 예정 / 수금액 / 차이(자동, 수금액 − 청구액) / 수금 상태(미수·부분 수금·수금 완료·면제) / 차이 사유.
  상태는 금액이 바뀌면 자동(0 → 미수, 청구액 미만 → 부분, 이상 → 완료), 면제는 직접 고른 값 유지. 차이 ≠ 0 이고 미수가 아니면 사유 필수.
  같은 사유 칸에 수령 예정액을 직접 고친 이유도 적습니다. 목록(모바일 카드·PC 표)에 수금 상태 배지(표 9열 유지).
- **SQL** `sql/2026-11-27_collection.sql` (작성만, 미실행): `collected_amount`·`collected_date`·`payment_status`(check 4값, 기본 unpaid)·`adjust_reason`.
  기존 행 백필 UPDATE 1문장(수금 완료, 수금액 = 수령액 — 열을 새로 만든 경우에만). 되돌리기는 파일 끝 주석. `db/schema.sql`·`db/seed.sql` 반영.
  **배포 순서: 이 SQL → Data API 스키마 캐시 새로고침 → 앱 배포.** mock 은 필드가 없는 저장분을 백필과 같은 값으로 채워 읽습니다.
- **취소 건**: `buildSummary`, KPI(tally), 지점·차량별 집계, 고객별·월별 매출, 고객·월·요청고객 이력 모달, 장착 실적 합계에서 제외.
  목록에는 남기고 '취소 · 합계 제외' 배지와(취소 건이 있을 때만) '목록 N건 · 합계 대상 M건 (취소 C건 제외)' 줄을 보입니다.
- **지점 필터**: 지점 미지정 계정 모두(admin·지점 미지정 staff·user)에게 보임, 지점 계정은 숨김. `docs/ROLES.md` 표·규칙 갱신
  (계정 담당 지점은 JBD·SUB·SRG·TKG·BPN 중에서만, JKT·KRG 지정 금지).
- 테스트(`tests/mobile-cards.mjs`): 할인율 0/30/50/100 × 출장비 유무, 범위 밖 할인율, 수금 부족·초과·일치·면제, 기존 행 값 유지,
  취소 제외(요약·KPI·집계·고객/월 탭·모달·모바일 320/390), 수금 배지 320/390 ID/KO·1440, 시드 3행, SQL·schema·seed·ROLES 정적 검사.
  RED 271/326, GREEN 326/326.

## 2026-11-27 — 지점 범위 권한: 서버 RLS + 화면 일치 (카드 mp-smg-03)

**근거.** 스마랑(SRG) 가동 전, 지점 계정이 다른 지점 실적·고객을 보거나 고칠 수 있었습니다(화면 필터만 있고 서버 정책은 전원 조회).
감사 로그도 로그인 사용자 전원이 조회할 수 있어 다른 지점 데이터가 이력으로 노출됐습니다.

- **SQL** `sql/2026-11-27_branch_scope.sql` (작성만, 미실행 — 카드 2 SQL 선행): `user_roles.branch_code`(FK, null = 전 지점),
  `can_access_branch(b)` security definer, installations·customers 조회 = `can_access_branch`, 입력·수정 = `is_staff() and can_access_branch`
  (수정은 USING·WITH CHECK 양쪽 — 다른 지점으로 옮기기 차단), 삭제 = `is_admin()` 유지. `customers.branch_code` 추가 + 기존 고객 JBD 백필
  (UPDATE 는 이 1문장뿐). `audit_logs` 조회 admin 전용. `user_accounts` 뷰에 `branch_code`(drop·재생성, 게이트·grant 유지).
  `branches`·`vehicles` RLS 켬(읽기 전용, 쓰기 admin). `budget_entries` 변경 없음. 되돌리기 SQL 은 파일 끝 주석. `db/schema.sql` 반영.
  **배포 순서: 카드 2 SQL → 이 SQL → Data API 스키마 캐시 새로고침 → 앱 배포.**
- 앱: `auth-state` 가 `branch_code` 를 읽어 `userBranch`·`isBranchScoped` 제공(컬럼이 없으면 역할만 다시 읽어 전 지점으로 동작).
  지점 필터는 admin 만. 실적·고객 폼의 지점은 저장 시 필수(ID/KO 안내) — 지점 계정은 자기 지점 고정, admin·지점 미지정 계정은 직접 선택.
  지점이 빈 기존 행은 그대로 두고 수정 때 채우라는 안내. 지점 계정의 새 실적은 요청고객 빈 칸(필수), 작업자 버튼은 `workersFor` 명단,
  차량은 자기 지점 차량만.
- 회원관리: 지점 열(`select[data-member-branch]`, 모바일 44px)과 계정 등록 창의 담당 지점. `setUserRole` 이 `branch_code` 를 함께 저장.
- mock: `localStorage['mobilpress-mock-persona'] = {role, branchCode}` 로 계정을 흉내 내고 mock API 가 RLS 와 같은 허용·거부(404/403)를 돌려줌.
  persona 가 없으면 기존처럼 admin·전 지점.
- Apps Script `requireRole_`: `user_id=eq.<JWT sub>` 필터(admin 은 다른 계정 행도 보여 첫 행이 남의 역할일 수 있었음). `REQUIRE_ROLE_CHECK` 값 유지(false).
- 문서: `docs/ROLES.md` 에 역할 × 지점 범위 × 동작 표, 담당 지점 지정 SQL.
- 테스트(`tests/mobile-cards.mjs`): admin·SRG staff·KRG staff·지점 미지정 staff·user 허용/거부 매트릭스(mock API·화면), 회원관리 지점 UI,
  RLS SQL·schema.sql·Code.gs·ROLES.md 정적 검사, branches.ts 상수 = SQL insert 값. RED 186/268, GREEN 268/268.

## 2026-11-27 — 장착 실적에 지점·거점·서비스 차량 구분 (카드 mp-smg-02)

**근거.** 실적이 어느 지점·차량에서 나왔는지 구분할 수 없었습니다. 지점 JBD SUB SRG TKG BPN, 본사 JKT, 거점 KRG,
차량 MP01(JBD·KRG, 까라왕 1호차)·MP02(SRG, 스마랑 2호차). 코드는 IATA 우선, 예외 JBD·KRG.

- **SQL** `sql/2026-11-27_branch_vehicle.sql` (작성만, 미실행): `branches`·`vehicles` 테이블과 마스터 행,
  `installations.branch_code`·`site_code`·`vehicle_code`(FK, null 허용), 기존 행 백필(`branch_code is null` 인 행만
  JBD·KRG, 차량 null). 되돌리기 SQL 은 파일 끝 주석. RLS·grant 변경 없음(카드 3). `db/schema.sql`(1b 절·컬럼)·`db/seed.sql` 반영.
  **배포 순서: SQL 적용 → Data API 스키마 캐시 새로고침 → 앱 배포.**
- 앱: 지점·차량 마스터는 `src/lib/branches.ts` 상수(앱이 두 테이블을 읽지 않음). `InstallationForm` 에 `branchCode`·`siteCode`·`vehicleCode`
  (빈 값 = 미배정). Neon 저장 시 빈 문자열 → null(`formToSnake`).
- 등록·수정 폼: 지점(JKT 제외)·차량·거점 선택. 차량을 고르면 지점·거점 자동, 지점을 바꾸면 다른 지점 차량은 해제.
  작업자 버튼은 지점별 명단(`operationTeamByBranch`, 현재 JBD = Firman·Harun·Arun, 명단 없는 지점은 전체 인원).
- 목록: PC 표 날짜 아래·모바일 카드 고객명 아래에 `JBD · KRG · MP01`, 지점 없으면 '미배정 / Belum ditentukan'. 표 열 수(9) 유지.
- 필터: 지점(전체·미배정·5개 지점)·차량(전체·미배정·MP01·MP02), URL `branch`·`vehicle` 반영, 모바일 44px.
  필터 결과가 없으면 빈 상태에 '지점·차량 필터 해제'.
- 집계: 목록 아래 '지점별·차량별' 건수·수량·수령액(기간·필터·검색이 반영된 목록 기준, 미배정 묶음 포함 → 묶음 합 = 목록 합계).
- 테스트(`tests/mobile-cards.mjs`): 지점·차량 검사 41개 추가. RED(기준 빌드) 143/180, GREEN 180/180.
- 기본 요청고객 `PT. Total Tire Bank`(`emptyInstallation.distributor`)는 변경하지 않음(확인 후 결정).

## 2026-11-26 — 모바일(<640px) 내부 메뉴: 주 메뉴 2열 격자, 메뉴 터치 영역 44px

**근거.** 로컬 mock(admin, 주 메뉴 6개) 320×700 · 390×844 에서 주 메뉴 높이 32px, ID/KO 28px(폭 32·33),
실적 분석 서브탭 36px, 운영자료 하위 메뉴 32px. 주 메뉴는 가운데 정렬 `flex-wrap` 이라 줄마다 개수·열 위치가
달랐습니다(ID 320: 2·2·2 이지만 열 위치 6가지, KO: 3·3). **SQL 마이그레이션 없음.** 로그인·기간·검색·등록·데이터·권한 로직 변경 없음.

- 헤더(`sm` 미만): 1줄 로고 · ID/KO · 로그아웃, 2줄 주 메뉴. 주 메뉴는 `grid-cols-2` 행 우선이라 앞 4개
  (Laporan Kerja · Analisis Kinerja / Anggaran · Data Operasional)가 2×2, 관리자 메뉴 2개는 셋째 줄
- 주 메뉴 버튼 `min-h-11`(44px), 긴 라벨은 잘리지 않고 버튼 안에서 두 줄(320 ID 의 Manajemen Anggota).
  헤더 좌우 여백 `px-4`(본문 `p-4` 와 정렬), 위아래 `py-1.5`
- ID/KO `min-h-11 min-w-11`, 로그아웃 `h-11 min-w-11`, 실적 분석 서브탭 `h-11`, 운영자료 하위 메뉴 `h-11`
- `sm` 이상은 모두 기존 클래스로 되돌림(`sm:` 변형) — 640px 이상 · PC 배치는 그대로
- DOM 순서(로고 → 주 메뉴 → 역할 · 언어 · 로그아웃)를 바꾸지 않았으므로 Tab 순서는 기존과 같음.
  모바일에서는 화면상 ID/KO 가 주 메뉴 위에 있어도 Tab 은 주 메뉴 다음에 ID/KO 로 갑니다
- 역할 pill(`md` 이상 표시)·로그아웃·aria-current·aria-pressed·tablist 방향키 동작·문구·아이콘·색 토큰은 변경 없음

**확인.** `tests/mobile-cards.mjs` 에 320×700 · 390×844 × ID/KO 메뉴 판정(각 15개)과 1440 메뉴 회귀(3개)를 추가(76 → 139개).
문서 폭 · 주 메뉴 순서와 2열 격자(행 우선) · 주 메뉴/ID/KO/서브탭/운영자료 하위 메뉴 44×44 이상과 라벨 잘림 없음 ·
상단 높이 상한(66 + 줄 수 × 48) · Tab 순서 · Enter 로 탭/언어 전환 후 포커스 유지 · 방향키 탭 이동 ·
1440 에서 주 메뉴/ID/KO/서브탭/운영자료 하위 메뉴 위치·크기와 헤더 높이 57 이 1de017c 실측과 같은지.

- 수정 전(mock 빌드, 4187): 115/139 — 실패 24개는 모두 메뉴 크기(32/28/36/32px)와 2×2 배치
- 수정 후: 139/139 — 320 · 390 주 메뉴 142 · 177 × 44px, ID/KO 44 × 44, 서브탭 · 운영자료 하위 메뉴 높이 44,
  모바일 상단 높이 209px(수정 전 ID 207 · KO 171, 메뉴 3줄), 문서 폭 320 · 390. 1440 기존과 같음

| 파일 | 변경 |
| --- | --- |
| `src/pages/HomeView.vue` | 모바일 헤더 격자 · 주 메뉴 2열 · 44px(ID/KO · 로그아웃 · 실적 분석 서브탭), `sm` 이상 기존 값 |
| `src/components/OperationsReference.vue` | 하위 메뉴 `h-11 sm:h-8` |
| `tests/mobile-cards.mjs` | 모바일 메뉴 · 1440 메뉴 회귀 판정, Tab/방향키 입력 도우미 (76 → 139개) |

**남은 작업.** 조회 전용(user, 주 메뉴 4개) 계정의 실제 화면과 로그아웃 버튼 크기는 mock 에서 보이지 않아 운영 재측정 필요.

## 2026-11-26 — 모바일(<640px) 카드 목록: Laporan Kerja · Pendapatan per Customer · Pendapatan Bulanan

11-25 수정으로 390px 페이지 넘침은 사라졌지만, 표는 여전히 가로 스크롤 안에 있어 수량·수령액·합계가
첫 화면 오른쪽 밖(390px 화면에서 x=438~657)에 있었습니다(남은 작업 C). **SQL 마이그레이션 없음.**

- `sm` 미만에서는 표 대신 평평한 카드 목록을, `sm` 이상(PC)에서는 기존 표를 그대로 보여 줍니다
  (`sm:hidden` / `hidden sm:block`). 데이터·정렬·페이지·권한 계산은 표와 같은 것을 씁니다
- Laporan Kerja 카드: 날짜 · 고객명(탭/Enter 로 기존 상세 팝업) · 수량 · 수령액 + 보고서/편집/삭제
  버튼(기존과 같은 권한 조건). 표 헤더 정렬 대신 `Urutkan` 선택 상자(금액순은 마스킹 시 제외)
- 고객별 카드: 순위 · 고객명(상세 팝업) · 지역 · 요청 고객(모두 줄바꿈 표시, id 없음) · 수량 · 수령액.
  월별 카드: 월(상세 팝업) · 건수 · 수량 · 수령액. 세부 열(타이어 가격·수수료)은 팝업과 PC 표에서 확인
- 합계는 표 tfoot 과 같은 값(기간·검색 적용 행의 합)을 카드 아래 합계 블록으로 보여 줍니다
- 공백 없는 긴 고객명은 `wrap-anywhere` 로 줄바꿈, 금액은 기존 단위·마스킹·전체 자릿수 그대로
- 저장 직후 강조(`data-highlight`)와 키보드 포커스 틴트를 카드에도 같은 규칙으로 적용
  (`.asm-card-list`). 저장 행 포커스는 화면에 보이는 쪽(카드/표) 요소를 고릅니다
- 회귀 테스트 `tests/mobile-cards.mjs` (mock 빌드 + 헤드리스 Chrome CDP, 49개 항목)

| 파일 | 변경 |
| --- | --- |
| `src/pages/HomeView.vue` | 3개 화면 모바일 카드 목록·합계 블록, 모바일 정렬 선택, 표 래퍼 `hidden sm:block`, 범례 `sm` 이상만, 저장 행 포커스 대상 |
| `src/components/InstallationsEmptyState.vue` | (신규) 장착 실적 빈 상태 — 표와 카드가 함께 사용 |
| `src/lib/i18n.ts` | `sort.label` · `sort.newest` · `sort.oldest` · `sort.high` · `sort.low` (ID/KO) |
| `src/assets/main.css` | `.asm-card-list` 카드 구분선·저장 강조 |
| `tests/mobile-cards.mjs` | (신규) 390/320/1440 · ID/KO · 팝업·검색·기간·정렬·페이지 검증 |

**남은 작업(미수행)**

- D. 상단 메뉴 1줄화
- E. 터치 영역(44px)·입력창 글자 크기 16px(iOS 확대 방지)
- F. 로그인 화면 모바일 보완
- ~~320px 에서 툴바(기간 필터 · 검색 + 등록 버튼)가 페이지를 358px 로 넓힘~~ → 아래 후속 수정에서 해결

### 후속 수정: 320px 툴바 가로 넘침 (같은 날)

**근거.** 운영 조회 전용 320×700 에서 Laporan Kerja / 고객별 / 월별 scrollWidth 353 / 352 / 352(카드 오른쪽 303),
로컬 mock(admin) 에서 358 / 353 / 352. 측정한 원인은 두 가지뿐입니다.

- 기간 버튼 묶음(`role=group`)이 `inline-flex` 한 줄 고정 — 버튼 72+83+91+86px + 테두리·패딩 ≈ 337px 가
  가용 폭 288px 보다 넓음(세 화면 공통, ID 기준. KO 는 라벨이 짧아 넘치지 않음)
- 작업 실적 검색·등록 행이 줄바꿈 없는 `flex` — 검색 135 + 간격 8 + 등록(`shrink-0`) 199 = 342px
- (하단 알림 `ol` 의 358px 은 넓어진 레이아웃 뷰포트를 따라간 결과이며 원인 아님 — 수정 후 함께 사라짐)

**변경.** 숨기거나 옆으로 밀지 않고 필요할 때만 줄바꿈합니다. 390 · PC 배치는 그대로입니다.

- 기간 묶음: `h-9` → `min-h-9 flex-wrap gap-y-0.5` — 한 줄에 안 들어가면 테두리 안에서 두 줄(3+1)
- 검색·등록 행: `flex-wrap`, 검색 `w-48` → `w-48 min-w-36 flex-1 sm:w-64 sm:flex-none` — 320 에서는 검색이
  전체 폭, 등록 버튼은 다음 줄. 390 은 기존처럼 한 줄(검색 151px), `sm` 이상은 기존 256px 고정
- 버튼 · 라벨 · aria-pressed · 월별 비활성+사유(note) · 포커스 · 마스킹 동작은 변경 없음

**확인.** `tests/mobile-cards.mjs` 의 320 NOTE 를 실패 판정으로 바꾸고, 320 ID/KO 세 화면 각각
document scrollWidth ≤ 320 · 기간 4개/서브탭/검색/등록이 화면 안에 보임 · 기간 선택 반영(월별은 비활성+사유) ·
서브탭 전환 · 검색(Beta → 4건) · 등록 팝업 열고 Escape 로 닫기를 추가(넘치면 원인 요소 출력). 390/1440 도구 위치는
`LAYOUT` 줄로 기록해 전후 비교.

- 수정 전(mock, 4183): 65/76 — 320 scrollWidth 358 / 353 / 352 (ID)
- 수정 후: 76/76 — 320 ID/KO 세 화면 모두 scrollWidth 320, 결과 카드 오른쪽 304. 390 · 1440 `LAYOUT` 수정 전과 동일,
  1440 표 9 / 7 / 7 열 유지. lint · typecheck · build · `git diff --check` 통과

| 파일 | 변경 |
| --- | --- |
| `src/components/PeriodFilter.vue` | 기간 버튼 묶음 줄바꿈 허용(`min-h-9 flex-wrap gap-y-0.5`) |
| `src/pages/HomeView.vue` | 검색·등록 행 `flex-wrap`, 검색 폭 `min-w-36 flex-1`(`sm` 이상 기존 고정 폭) |
| `tests/mobile-cards.mjs` | 320 ID/KO 툴바 넘침·노출·작동 판정, 넘침 원인 출력, 390/1440 LAYOUT 기록 (49 → 76개) |

**남은 작업.** 운영 화면 재측정(배포 후), 상단 메뉴(D)·터치 영역(E)·로그인(F)은 이번 범위 밖.

## 2026-11-25 — 모바일(390px) 가로 넘침 수정: 표 래퍼 relative, 운영자료 카드 min-w-0

모바일 390px 폭 점검에서 페이지 전체가 가로로 늘어나 좌우 스크롤이 생기는 문제가 두 가지 확인됐습니다.
**SQL 마이그레이션 없음.**

- **A. 표 셀 안 `span.sr-only` 가 문서 폭을 늘림** — `sr-only` 는 `position: absolute` 입니다. 표 래퍼
  `.overflow-x-auto` 에 positioning 이 없으면 이 요소의 기준 상자가 래퍼 밖(문서)으로 잡혀, 가로 스크롤
  안쪽에 있어야 할 위치가 문서 폭에 반영됐습니다. 390px 화면이 648px 로 늘어났습니다.
  → 표 래퍼마다 `relative` 를 추가해 absolute 요소를 스크롤 컨테이너 안에 가둡니다
- **B. 운영자료 Harga Jasa 표가 그리드 셀을 밀어냄** — 표 최소 폭 560px 이 섹션 카드(그리드 항목,
  기본 `min-width: auto`)를 넓혀 페이지가 578px 로 늘어났습니다.
  → `OperationsReference.vue` 섹션 카드에 `min-w-0`, 일반 표 래퍼에 `w-full max-w-full` 을 주어
  표는 카드 안에서 가로 스크롤되게 합니다

| 파일 | 변경 |
| --- | --- |
| `src/components/AccessLogTable.vue` | 표 래퍼 2곳 `relative` (A) |
| `src/components/BudgetReference.vue` | 표 래퍼 `relative` (A) |
| `src/components/MemberTable.vue` | 표 래퍼 `relative` (A) |
| `src/components/MonthlyHistoryModal.vue` | 표 래퍼 `relative` (A) |
| `src/components/OperationsReference.vue` | 섹션 카드 `min-w-0`, 일반 표 래퍼 `w-full max-w-full` (B) · 표 래퍼 `relative` (A) |
| `src/components/RequestHistoryModal.vue` | 표 래퍼 `relative` (A) |
| `src/components/RevenueHistoryModal.vue` | 표 래퍼 `relative` (A) |
| `src/pages/HomeView.vue` | 표 래퍼 3곳 `relative` (A) |

**남은 작업(미수행)**

- C. 표 핵심 열의 모바일 가시성 — 가로 스크롤 없이 첫 화면에서 핵심 열이 보이도록
- D. 상단 메뉴 1줄화
- E. 터치 영역(44px)·입력창 글자 크기 16px(iOS 확대 방지)
- F. 로그인 화면 모바일 보완

## 2026-09-10 — 조회 전용(user) 계정 마스킹: 금액·고객명·위치

조회 전용 아이디로 접속하면 **금액·고객명·위치**가 가려져 보입니다. 외부에 화면을 보여줘야 하는
상황에서 거래 규모와 거래처가 그대로 드러나던 문제를 막기 위한 것입니다. **SQL 마이그레이션 없음.**

- 정책은 `auth-state.ts` 한 곳에서 정합니다 — `maskSensitive = authEnabled && role === 'user'`.
  mock/proxy 모드(로그인 게이트가 없는 로컬 개발)에서는 마스킹하지 않습니다
- 표시 helper 는 `src/lib/mask.ts` 로 모았습니다. 마스킹 대상이 아니면 기존 서식 함수와 똑같이
  동작하므로 호출부는 `formatIDR(x)` → `maskedIDR(x)` 처럼 바꾸기만 하면 됩니다
  - 금액 → `Rp ••••••` **고정 길이** (자릿수로 금액 규모가 드러나지 않도록). 값이 0 일 때 `-` 로
    두던 자리도 가려서, 값의 유무조차 노출하지 않습니다
  - 고객명·요청고객·지역·담당자명 → **단어 첫 글자만** (`PT. Astra Otoparts` → `P•• A•••• O•••••••`).
    전부 점으로 덮으면 모든 행이 똑같아져 표·순위를 읽을 수 없으므로 행 구분은 남깁니다
  - 할인율·시장가격·좌표/지도 링크 → `••••` (할인율은 서비스 비용과 조합하면 단가가 역산됩니다)
  - 첨부 파일명 → `LK_20260814_••••_2PCS.pdf` (표준 파일명에 고객명이 들어갑니다)
- **화면 밖 우회 경로도 함께 막았습니다.** 마스킹은 표 셀만 가려서는 의미가 없습니다.
  - 작업보고서 스캔(PDF) **미리보기·다운로드 차단**(`REPORT_POLICY.user`) — 스캔 원본에 고객명·위치·
    금액이 그대로 있어 열람 한 번으로 마스킹이 무의미해집니다
  - 검색에서 고객명·요청고객 **제외**(`filteredInstallations`) — 가려진 이름을 입력해 결과 유무로
    되짚어 확인하는 것을 막습니다. 안내 문구도 `search.placeholderMasked` 로 바뀝니다
  - 장착 상세 모달의 고객명 자동완성(`<datalist>`)과 구글 지도 링크 suppress
- 운영자료 탭: 열 이름으로 판별해 회사명·경쟁사 Press 업체·금액·시장 가격 열을 가립니다.
  **⑤ 서비스 요금 탭은 예외** — 회사 표준 단가표라 특정 고객의 거래 금액이 아니고, 표 밖 문구
  ("최소 청구: Rp 500,000")는 가려지지 않아 같은 화면에서 표만 `••••` 로 나오면 오히려 어긋나 보입니다
- `docs/ROLES.md` 의 역할 표에 마스킹·보고서 열람 항목을 추가했습니다

> ⚠️ **한계**: 이것은 화면 표시 마스킹입니다. Data API 응답에는 원값이 그대로 들어오므로 개발자도구로는
> 확인할 수 있습니다. 서버에서 실제로 감추려면 조회 전용 역할용 별도 뷰(금액·고객명 컬럼 제외)를 만들어
> RLS 로 분기해야 합니다.

## 2026-09-10 — 작업보고서 미리보기·다운로드를 앱이 직접 받도록 변경

Drive 임베드 뷰어와 직접 다운로드 링크는 **보는 사람의 Google 세션**에 의존합니다. 계정이 여러 개
로그인돼 있거나 서드파티 쿠키가 차단된 브라우저에서는 미리보기가 빈 화면이 되거나 계정 선택 화면으로
새어 다운로드까지 실패했습니다. **SQL 마이그레이션 없음.**

- Apps Script 에 `action=get` 을 추가했습니다. 이 웹앱은 **폴더 소유 계정으로 실행**되므로 파일 공유
  설정이나 열람자의 로그인 상태와 무관하게 파일을 읽습니다. 접근 통제는 스크립트 안의 역할 재검증
  (`requireRole_`)이 담당합니다
- `drive-report.ts` 의 `fetchReportBlob()` 이 base64 응답을 `Blob` 으로 바꿔 `blob:` URL 을 만들고,
  `ReportPreviewModal` 이 이것을 표시합니다. 모달을 닫을 때 `revokeReportBlob()` 로 반드시 해제합니다
- 다운로드도 같은 경로를 씁니다. `revokeObjectURL` 은 클릭 직후가 아니라 지연 호출합니다 — 일부
  브라우저가 저장을 시작하기 전에 URL 이 사라집니다
- 임베드 뷰어 URL(`reportViewUrl`)과 새 탭 열기는 폴백으로만 남겨 뒀습니다
- ⚠️ `apps-script/Code.gs` 를 바꿨으므로 Apps Script 에서 **새 배포**를 만들어야 `/exec` 에 반영됩니다

## 2026-09-10 — 장착 실적에 위치 정보(장착 지역·구글 위치) 추가

작업지시서(SURAT PERINTAH KERJA)의 `Lokasi` 항목을 앱에서도 기록합니다.

- ⚠️ **SQL 마이그레이션 필요**: `sql/2026-09-10_installation_location.sql` 을 Neon SQL Editor 에서 실행한 뒤
  Data API → **Refresh schema cache**. `db/schema.sql` 에도 반영
  - `install_area` — 사람이 읽는 장소명 (예: `Gudang Ascendo Karawang`)
  - `location_url` — `lat, lng` 좌표 또는 붙여넣은 Google Maps 링크
- 두 형식을 모두 받습니다. `format.ts` 의 `mapsUrl()` 이 `http(s)` 로 시작하면 그대로 쓰고, 좌표면
  검색 URL 로 바꿉니다 — 현장에서는 링크 복사가, 사무실에서는 좌표 입력이 편해서입니다
- 폼에 **현재 위치** 버튼(`navigator.geolocation`)과 **지도 열기** 링크를 넣었습니다. 위치 권한이
  없거나 실패하면 `form.geoFailed` 안내만 띄우고 직접 입력을 막지 않습니다

> 캐시 주의: 컬럼을 만든 뒤 Refresh schema cache 를 빼먹으면 저장할 때
> `Could not find the 'install_area' column of 'installations' in the schema cache` 오류가 납니다.

## 2026-09-10 — ASCENDO BI 디자인 가이드 적용 (색·서체·파비콘)

09-01 에 넣었던 AsuraDB 디자인 토큰을 **ASCENDO BI 매뉴얼 기준 v1.0** 으로 교체했습니다.
`src/assets/main.css` 의 토큰만 바꾸는 방식이라 컴포넌트는 대부분 그대로입니다. **SQL 마이그레이션 없음.**

- **색**: BI 전용색 Blue `#0062C6` 와 Dark Gray `#333333` 을 원본 그대로 두고(변경 금지), 나머지는
  파생으로 만들었습니다 — hover/active(85%/70%), 표 헤더·배지·합계 행용 soft 단계, 상태 색 3종 세트
  (글자 / soft 배경 / 테두리), 차트 5색. `--background` 는 `#f5f5f5` 로 낮춰 흰 카드가 구분되게 했습니다
- **서체**: BI 지정서체(BS 09)가 Noto Sans 계열이라 **Noto Sans KR** 웹 배포본 한 벌로 바꿨습니다
  (`@fontsource/noto-sans-kr`, 굵기 400/500/700). 가이드 5-1 은 `fonts.googleapis.com` 링크를 제시하지만
  별도 출처 왕복이 첫 렌더를 약 1초 막았던 문제(2026-09-06)가 있어 **같은 출처에서 자체 호스팅**합니다.
  `scripts/build-fonts.mjs` 가 `public/fonts/` 를 생성하는 구조는 그대로입니다
- **파비콘·앱 아이콘**: BI 심볼 단독형(BS 04) PNG 로 교체하고(`public/brand/`) `favicon.svg` 는 삭제.
  BI 응용물은 재작도·재채색하지 않는 것이 원칙이라 원본을 그대로 씁니다. `theme-color` 도 브랜드 블루로
- **형태**: 모서리는 직각~소폭 라운드, 버튼·카드·헤더·입력창·표는 **그림자 없음**(가이드 6-1 / 6-3).
  그림자는 모달처럼 실제로 떠 있는 요소에만 남겼습니다
- **표**: 행 높이 38px·셀 13px 로 조이고 sticky 헤더를 넣었습니다. `border-collapse: separate` 를 쓰므로
  행 구분선은 `tr` 이 아니라 `td` 에 겁니다 — collapse 모델에서는 sticky 헤더의 테두리가 사라집니다
- **표기**: 숫자는 영미식 콤마, 비율은 소수점 첫째 자리, 날짜는 ISO 8601 고정(가이드 9-2 / 9-3).
  금액은 가이드가 통화코드(IDR) 병기를 예시로 들지만 현장 통용 표기인 `Rp` 를 유지했습니다

## 2026-09-07 — 회원관리: 계정 삭제

회원관리 탭(admin 전용)에서 가입 계정을 삭제할 수 있게 했습니다. 그동안 계정 정리는 Neon 콘솔
Auth → Users 에서만 가능했습니다.

- ⚠️ **SQL 마이그레이션 필요**: `sql/2026-09-07_member_delete.sql` 을 Neon SQL Editor 에서 1회 실행한 뒤
  Data API → **Refresh schema cache** (`POST /rpc/delete_member` 노출). `db/schema.sql` 에도 반영
- `public.delete_member(target_user_id text)` — security definer 함수. 계정 원본(`neon_auth."user"`)은
  Data API 가 노출하지 않는 스키마에 있어 직접 지울 수 없으므로, `public` 에 함수를 두고 그 안에서
  `is_admin()` 과 본인 여부(`target_user_id <> auth.user_id()`)를 서버에서 재검증합니다. 실행 권한은
  `authenticated` 에만 부여
- 삭제 범위: `user_roles` 행 + Better Auth 의 `session` / `account`(즉시 로그아웃·재로그인 불가) + `user` 행.
  **접속 기록(`access_logs`)과 감사 로그(`audit_logs`)는 남깁니다** — 계정이 사라져도 "누가 언제 무엇을"은
  보존되어야 하므로. 삭제 사실도 `audit_logs` 에 `table_name='user_accounts'` 로 이메일·이름 스냅샷과 함께 기록
- **본인 계정은 삭제 불가** — 화면에서 버튼을 숨기고 함수에서도 거부합니다(마지막 admin 이 스스로 사라지는
  사고 방지, 역할 변경과 같은 규칙). 그런 경우의 수단은 Neon 콘솔 Auth → Users
- 화면: `MemberTable` 에 '작업' 열과 휴지통 버튼(확인 창 1회, 진행 중 스피너) 추가.
  `neon-api` / `mock-api` 는 `DELETE /mobil-press/members/:userId` 로 각각 RPC 호출과 더미 배열 삭제를 처리

## 2026-09-06 — 웹사이트 최적화 검증: 폰트 자체 호스팅·접근성 100·neon 청크 preload + 문서 정비

09-01 작업(AsuraDB 디자인 토큰) 이후 Lighthouse 성능이 95 → 84(neon 로그인 화면)/89(mock) 로 떨어진 원인을
찾아 고치고, README / CONTRIBUTING / ARCHITECTURE 문서를 새로 썼습니다. **SQL 마이그레이션 없음.**

- **P0-1 CI 빌드 env 누락**: `.github/workflows/deploy.yml` 에 `VITE_DRIVE_UPLOAD_URL` / `VITE_DRIVE_UPLOAD_TOKEN` 을
  추가했습니다. 그동안 CI 는 이 두 값을 모르는 채 빌드했으므로 `main` push 시 업로드 버튼이 없는 빌드가 배포될
  위험이 있었습니다. ⚠️ **리포지토리 secrets 에 두 값을 등록한 뒤에 push** 해야 합니다([CONTRIBUTING.md](CONTRIBUTING.md) §4)
- **P0-2 폰트 자체 호스팅**(원인 수정): jsDelivr 의 Pretendard dynamic-subset CSS(굵기 9종 × 서브셋 92개 =
  `@font-face` 828개, 613 KB)와 Google Fonts JetBrains Mono 링크가 **별도 출처의 렌더 차단 리소스**가 되어 첫 렌더를
  약 1초 늦추고 있었습니다(LCP 렌더 지연 2.7~2.85 s). JetBrains Mono 는 화면 어디에도 쓰이지 않아 링크만 있고 파일
  요청은 한 번도 없었습니다.
  - `scripts/build-fonts.mjs` 가 `node_modules/pretendard` 에서 앱이 쓰는 굵기 400/500/600/700 만 골라
    `public/fonts/`(CSS 368 선언 205 KB → gzip 52 KB + woff2, `.gitignore`)를 생성합니다.
    `postinstall / prebuild / predev` 훅으로 자동 실행되므로 clone 직후 `npm install` 만 하면 됩니다
  - `index.html` 은 같은 출처의 `/fonts/pretendard.css` 하나만 링크하고 preconnect 3개를 제거했습니다.
    `--font-mono` 는 시스템 글꼴 스택으로 바꿨습니다
- **P1-1 접근성 100**: 로그인 화면(`AuthGate`) 컨테이너를 `<main>` 으로(landmark-one-main), 시드 안내 배너의
  글자색을 본문색으로·버튼을 카드 배경 + primary 테두리로 바꿔 대비를 확보했습니다(반투명 primary 위 muted 글자
  4.44:1 미달). 언어 버튼의 `aria-label` 순서도 정리
- **P1-2 neon 청크 modulepreload + 역할 조회 병렬화**: `vite.config.ts` 의 `preloadNeonChunks` 플러그인이 neon 모드
  빌드에서 `neon / neon-auth / neon-api` 청크에 `<link rel="modulepreload">` 를 주입합니다(동적 import 라
  index 청크 파싱 뒤에야 요청되던 308 KB SDK 를 HTML 파싱 시점부터 내려받음). `auth-state.refreshUser()` 는
  `user_roles` 조회를 기다리지 않고 `rolePromise` 로 분리해, `currentUser` 가 채워지는 즉시 HomeView 가 뜨고
  `loadData()` 와 역할 조회가 병렬로 진행됩니다. 관리자 탭·수정 버튼은 역할이 오면 반응적으로 나타나고, 응답 전에
  사용자가 바뀌면 결과를 버립니다
- **P2-1 ESLint 경고 0 + 시드 분리**: `OperationsReference` 의 바깥 `v-for` 변수 `row` → `sectionRow`
  (vue/no-template-shadow ×3). `src/data/seed.ts` 는 폼 기본값과 `SEED_COUNTS` 만 남기고 실제 시드 행은
  `seed-report.ts` 로 옮겨 `seedFromReport()` 에서 동적 import — index 청크 72.9 → 64.3 kB(gzip 21.9 → 19.5)
- **P2-2 의존성**: 패치 업데이트(vue 3.5.42, tailwindcss 4.3.3, eslint-plugin-vue 10.11.0, typescript-eslint 8.69.0,
  vue-sonner 1.3.2)만 반영. **메이저 3종(@neondatabase/neon-js 0.7.0-beta, vue-sonner 2.0.9, lucide-vue-next 1.0.0)은
  올려서 측정한 뒤 되돌렸습니다** — 타입체크·린트·빌드는 통과했지만 neon 청크 +10 KB(gzip +2.7), vue-sonner 2 는
  스타일을 자동 주입하지 않아 별도 CSS 파일(15.5 KB, gzip 3.1)이 렌더 차단 요청으로 추가되고, 로그인 화면 LCP 가
  3.1 s → 3.3~3.5 s(3회) 로 나빠졌습니다. 기능상 필요가 생길 때 [CONTRIBUTING.md](CONTRIBUTING.md) §6 절차로 다시 올립니다
- **문서**: `README.md` 전면 개정(실제 스택·모드·env·스크립트·권한·배포·폴더 구조), `docs/CONTRIBUTING.md` /
  `docs/ARCHITECTURE.md` 신규. 기존 README 는 존재하지 않는 `VITE_USE_MOCK`, Hono 백엔드, `components/ui/`, `dashboard/`
  를 설명하고 있었습니다
- 보류(다음 작업지시서 후보): Vite 8 / Pinia 4 / Vue Router 5 / TypeScript 7 / ESLint 10 메이저 업그레이드,
  `vendor` 청크(사실상 vue-sonner 72 KB) 경량 대체 검토, 로그인 후 데이터 화면의 Lighthouse 측정(자격 증명 필요)

### 번들 크기 (2026-09-06, `npm run build`, neon 모드)

| 청크 | raw | gzip | 08-19 대비 |
|---|---|---|---|
| neon (@neondatabase/@better-auth/zod) — modulepreload | 308.47 kB | 73.2 kB | 동일 |
| vue (vue/vue-router/pinia) | 103.81 kB | 40.5 kB | +1.7 kB (3.5.42) |
| vendor (vue-sonner) | 71.80 kB | 21.9 kB | 동일 |
| index (앱 엔트리) | 64.28 kB | 19.5 kB | −2.96 kB / −0.7 kB (시드 분리) |
| icons (lucide) | 9.70 kB | 2.3 kB | +1.2 kB (09-01 아이콘 추가) |
| seed-report (초기 데이터 버튼 클릭 시) | 9.32 kB | 2.5 kB | 신규(lazy) |
| 나머지 모달·컴포넌트 lazy chunk 13개 | — | 각 0.1~12.8 kB | |
| CSS | 29.02 kB | 6.1 kB | 동일 |
| 폰트 CSS `/fonts/pretendard.css` (같은 출처) | 205.4 kB | 51.6 kB | CDN 613 kB 대체 |
| **JS 합계** | **674.7 kB** | **191.4 kB** | |
| **전체(HTML+CSS+JS) 합계** | **706.3 kB** | **198.9 kB** | |

### Lighthouse (2026-09-06, `vite preview` + lighthouse 13.4.1 CLI, 모바일 시뮬레이션, 로컬)

| 화면 | 항목 | 09-06 작업 전 (09-01 코드) | 09-06 작업 후 |
|---|---|---|---|
| neon 로그인 화면 | Performance | 84 | **91** (FCP 2.8 → 2.3 s, LCP 3.3 → 3.1 s, SI 5.3 → 2.3 s) |
| | Accessibility | 98 | **100** |
| mock 데이터 화면 | Performance | 89 | **94** (FCP 2.6 → 2.3 s, LCP 2.7 → 2.4 s, SI 4.9 → 2.3 s) |
| | Accessibility | 95 | **100** |
| 공통 | Best Practices / SEO | 100 / 100 | 100 / 100 |

> 로그인 화면 LCP 는 Neon Auth `get-session` 실제 왕복을 포함하므로 실행마다 ±0.4 s 정도 흔들립니다.
> 위 값은 2~3회 실행의 중앙값이며, 의존성 메이저 업그레이드 전(폰트·preload 만 반영) 1회 측정에서는 93 / LCP 2.7 s 였습니다.
> mock 화면의 CLS 0.054 는 빈 데이터 상태에서 로드 후 시드 안내 배너가 끼어드는 것으로 보이며, 데이터가 있는 운영 화면에서는 재현되지 않습니다.

## 2026-09-01 — 주행거리계 사진 첨부(선택) + 타이어 판매가(건별) 입력

- **주행거리계 사진**(`src/components/ReportUploadField.vue` 를 `kind`/`maxFiles` prop 으로 일반화해
  재사용, `OdometerPhotoField.vue` 신규 없이 재사용): 장착 등록 모달에 사진 1장을 첨부합니다.
  저장 방식은 작업보고서와 동일 — 파일은 Google Drive, DB(`installations`)에는
  `odometer_file_id` / `odometer_file_name` 만 둡니다. 권한도 작업보고서와 같은
  `REPORT_POLICY`(열람/다운로드/업로드/해제)를 그대로 씁니다
- **선택 첨부**: 처음에는 신규 등록에서 강제로 막을 계획이었지만, 현장 조도·통신 상태에 따라
  촬영이 불가능한 경우가 있어 **강제하지 않기로 변경**했습니다. 미첨부 상태에서는
  "가능하면 첨부해 주세요" 안내만 뜨고 저장은 그대로 진행됩니다
- **파일명 접두어 분리**(`drive-report.ts` 의 `UploadKind`): 작업보고서 `LK_…`, 주행거리계 사진 `KM_…`.
  Drive 폴더에서 두 종류가 섞여도 이름만으로 구분됩니다. 사진은 이미지만 받고(`ACCEPT_IMAGE_TYPES`),
  현장에서 찍은 사진뿐 아니라 갤러리에 저장된 사진도 고를 수 있도록 `capture` 는 걸지 않았습니다
- **타이어 판매가**(`tirePrice`): 고객마다 값이 달라 요금표 열이 아니라 **장착 기록별 입력 항목**입니다.
  서비스 비용·출장비와 같이 **건별 총액**(단가 아님)으로 넣고, 입력란 아래에 그 사실을 적어 뒀습니다.
  장착 실적 표에 '타이어 판매가' 열과 합계를 추가했습니다(값이 없으면 `-`). 수령액 자동 계산식
  (서비스 비용 × 할인율 + 출장비)에는 **포함하지 않습니다** — 판매가는 시공 수입이 아니라 물품 대금이라
  기존 매출 집계를 바꾸지 않기 위해서입니다
- **입력 동선**: 사진 필드를 모달 맨 아래가 아니라 '주행거리계 (hr)' 입력란 **바로 아래**에 붙여
  같은 칸에서 숫자와 사진을 연달아 넣도록 했습니다. 이때 사진 필드는 조회 전용(readonly) 사용자도
  미리보기를 눌러야 하므로 `fieldset[disabled]` 바깥에 두고, 숫자 입력에만 `:disabled` 를 겁니다
  (`display:contents` 인 fieldset 을 그리드 안에서 두 조각으로 나눠 배치가 그대로 유지됩니다)
- **모달을 취소해도 Drive 에 고아 파일이 남지 않도록** 정리 대상(`handleClose`)에 주행거리계 사진을
  포함했습니다. 사진을 교체할 때도 이전 파일을 함께 지웁니다
- ⚠️ **SQL 마이그레이션 필요**: `sql/2026-09-01_odometer_photo.sql`
  (`odometer_file_id`, `odometer_file_name`, `tire_price`). 실행 후 Neon Data API 의
  **Refresh schema cache** 를 눌러야 새 컬럼이 읽힙니다. 기존 행은 기본값(빈 문자열 / 0)이고,
  사진은 애초에 선택 항목이라 DB 에도 NOT NULL 제약을 걸지 않았습니다

## 2026-09-01 — 무활동 30분 자동 로그아웃 + 예산 항목 한국어 누락분 보완

- **자동 로그아웃**(`src/lib/idle-logout.ts` 신규): 30분간 활동이 없으면 `signOut()` 을 호출해
  로그아웃하고, 1분 전에 예고 토스트를 띄웁니다. `AuthGate` 에서 `startIdleLogout()` 을 한 번 호출하고
  `currentUser` 를 감시해 로그인 상태에서만 동작 — mock/proxy 모드는 로그인 자체가 없으므로 무시됩니다.
  정책 변경은 `IDLE_TIMEOUT_MS` 한 줄만 고치면 됩니다
- **접속 기록의 "접속 중" 이 쌓이던 문제**: `access_logs` 의 logout 행은 `neon_auth."session"` 삭제
  트리거로 남는데, 로그아웃 버튼 없이 탭만 닫으면 세션이 남아 체류시간이 계속 "접속 중"으로 표시됐습니다.
  자동 로그아웃이 세션을 지우므로 이후 접속분은 정상적으로 체류시간이 계산됩니다
  (이미 쌓인 과거 행은 짝이 되는 logout 이 없으므로 그대로 "접속 중" 입니다)
- **타이머가 아니라 타임스탬프**로 판정합니다. `setTimeout` 은 절전·백그라운드 탭에서 지연되고 탭마다
  따로 돌기 때문에, 마지막 활동 시각을 `localStorage['mobilpress-last-activity']` 에 15초 스로틀로 기록하고
  15초마다 경과 시간을 비교합니다. 덕분에 (1) 절전에서 깨어나면 실제 경과분대로 즉시 판정되고,
  (2) 여러 탭이 같은 시각을 공유해 한 탭에서 작업 중이면 다른 탭도 유지됩니다
- **예산 항목 한국어 누락분**: 앱에서 새로 등록된 항목(`Kabel 2×1.5 50 Yard`, `Terminal 2 Lubang (Broco)`,
  `Kipas Angin Stand Fan (Cosmos)`)과 비고(`Untuk kabel Roll`, `Untuk pendinginan area kerja`) 5건을
  사전에 추가. 아울러 `budgetKo()` 조회 함수를 두어 앞뒤 공백·연속 공백·대소문자·`x`/`×` 혼용은
  정규화 후 재조회합니다(같은 물건을 손으로 다시 입력해도 사전 키를 또 넣지 않아도 되도록)
- **운영자료 ⑤ 서비스 요금 카드 높이 정렬**: 같은 행의 표는 행 수가 달라도(요금표 5행 vs 출동비 4행)
  카드 아래가 들쭉날쭉했습니다. `groupClass()` 에서 `lg:items-start` 를 빼 그리드 기본값(stretch)을
  쓰고 카드에 `flex h-full flex-col` 을 줘 셀 높이를 채우도록 했습니다. 하단 안내문(`section.note`,
  "최소 청구 …")은 `mt-auto` 로 카드 맨 아래에 붙여 남는 여백이 표와 안내문 사이로 가게 했습니다
  (측정 확인: 1행 337px·337px, 2행 251px·251px·251px)
- ⚠️ SQL 마이그레이션 없음

## 2026-09-01 — 고객별 매출에 지역 컬럼 추가 + 예산 집행 항목·비고 한국어 표시

- **지역 컬럼**: 실적 분석 → 고객별 매출 표에 `customers.area` 를 회사명으로 매칭해 표시.
  장착고객 바로 뒤에 두어 누구의 지역인지 모호하지 않게 함. 등록된 고객이 아니거나 지역이 비면 `-`.
  행마다 `store.customers` 를 훑지 않도록 이름→지역 Map 을 한 번만 구성(`requestCustomersByCustomer` 와 동일한 이유).
  `table-fixed` 폭 6열 재배분(1/12·1/4·1/6·1/4·1/12·1/6), 빈 목록 colspan 5→6, 합계 행 colspan 3→4. 헤더는 `th.area` 신규
- **예산 집행 현지화**: 항목(`item`)·비고(`note`) 는 DB 저장값이 인도네시아어 정본이라 한국어 화면에서도
  그대로 노출되고 있었음. 기존 카테고리 라벨(`categoryLabels`)과 같은 원칙으로 `src/data/budget-ko.ts`
  대역 사전(항목 46건 + 비고 22건)을 두고 `lang === 'ko'` 일 때만 치환. **DB 는 건드리지 않으므로**
  인도네시아어 화면은 그대로이고, 사전에 없는 값(앱에서 새로 등록한 항목)은 원문이 그대로 보인다
  (새 항목을 한국어로 보이게 하려면 원문을 키로 사전에 한 줄 추가)
- ⚠️ SQL 마이그레이션 없음

## 2026-09-01 — AsuraDB 디자인 가이드(글자체·색 토큰) 적용

동일 담당자가 운영하는 [AsuraDB](https://hungaseo-arch.github.io/asuraDB/#/home)와 화면 인상을 통일.
AsuraDB의 `src/style.css`를 원본으로 삼아 폰트와 디자인 토큰을 그대로 옮겼습니다.

- **글자체**: 본문 `Pretendard`(dynamic subset, jsDelivr) + 숫자·코드용 `JetBrains Mono`(Google Fonts).
  CSS의 원격 `@import`는 빌드 시 네트워크 요청을 일으키므로 `index.html`의 `<link>`(+ `preconnect`)로 로드.
  Pretendard 대체 자소 `font-feature-settings: "cv02","cv03","cv04","cv11"` 적용(숫자·기호 가독성)
- **색**: 60-30-10 팔레트를 hex 토큰으로 이식(라이트 모드 전용). 60 = `--background #F0F0F0`,
  30 = `--card #FFFFFF` / `--secondary·--muted #ECEFF1`, 10 = `--primary #546E7A` + `--accent #E3F2FD`.
  success/warning/destructive/info와 각 `-soft`/`-border`, `--chart-1..5`까지 포함.
  기존 amber 계열 oklch 팔레트와 body 배경 radial-gradient는 제거, `--radius` 0.9rem → 0.75rem
- ⚠️ AsuraDB와 달리 **oklch가 아닌 hex로 유지**했습니다(변환 과정에서 색이 미묘하게 틀어지는 것을 피하려는 원본의 의도).
  두 앱의 토큰은 손으로 동기화해야 하므로 `src/assets/main.css` 상단 주석에 그 사실을 적어 두었습니다
- ⚠️ **`bg-input` 의미 충돌 주의**: AsuraDB에서 `--input`은 입력창 *테두리* 색(`#78909C`)이지만
  mobilPress는 `bg-input`을 입력창 *배경*으로 쓰고 있었습니다. 토큰을 그대로 옮기면 모든 입력창이
  짙은 회색으로 칠해지므로, 해당 7곳을 `bg-secondary`(`#ECEFF1`)로 교체(AsuraDB `.form-field` 사양과 동일)
- `AuthGate.vue` / `ResetPasswordView.vue`에 남아 있던 Tailwind 원색 클래스(`slate-*`, `red-*`)를
  모두 디자인 토큰(`bg-background`/`bg-card`/`border-border`/`text-destructive` 등)으로 치환 → `src/`에 원색 클래스 0건
- ⚠️ SQL 마이그레이션 없음(순수 스타일 변경)

## 2026-09-01 — 관리자 전용 "회원관리" 탭 추가

admin 계정이 Neon SQL Editor에 들어가지 않고도 가입 계정과 권한을 확인·변경할 수 있게 했습니다.

- **화면**: `src/components/MemberTable.vue`(lazy) — 계정(이메일)/이름/가입일/최근 로그인/권한 표,
  역할별 건수 배지, 역할 필터 + 검색, 페이지네이션(15행). 탭은 admin 에게만 노출(`HomeView.vue`)
- **역할 변경**: 각 행의 선택 상자 → 확인창 → `PATCH /mobil-press/members/:userId`.
  취소하면 선택 상자를 원래 값으로 되돌리기 위해 `v-model` 대신 `:value` + `@change` + 수동 복원 사용
- **본인 계정은 변경 불가** — 화면에서 비활성화하고 DB 정책에서도 `user_id <> auth.user_id()`로 막았습니다.
  마지막 admin이 스스로 권한을 잃어 아무도 되돌릴 수 없게 되는 사고 방지(복구 수단은 SQL Editor)
- **SQL 마이그레이션 필요**: `sql/2026-09-01_user_management.sql`을 Neon SQL Editor에서 1회 실행한 뒤
  Data API의 **Refresh schema cache** 실행. `db/schema.sql`에도 동일 내용 반영(신규 구축용)
  - `public.user_accounts` 뷰: `neon_auth."user"` + `user_roles` + 최근 login 기록을 조인.
    뷰는 소유자 권한으로 동작해 `user_roles`의 RLS를 우회할 수 있으므로(뷰에는 RLS 정책을 붙일 수 없음)
    `where public.is_admin()` 게이트로 admin이 아닌 계정에는 0행을 돌려줍니다
  - `user_roles`에 admin 전용 select/insert/update 정책 추가(+ `grant insert, update`) — 화면을 우회한
    직접 호출도 서버에서 재검증됩니다
- **mock 모드**: 데모 계정 4건으로 동작(역할 변경은 메모리에만 반영 — 새로고침하면 초기값). `neon`/`proxy` 모드는 위 마이그레이션 필요
- 타입 `UserRole` / `MemberAccount`(`src/lib/types.ts`), 라우트는 `neon-api.ts`·`mock-api.ts` 양쪽에 추가.
  `user_roles`는 계정당 0~1행이므로 PostgREST의 upsert에 기대지 않고 update → (0건이면) insert 순으로 처리
- 문구는 `src/lib/i18n.ts`에 id/ko 양쪽 추가(`tab.members`, `member.*`, `role.*`)
- **함께 고친 버그**: `auth-state.ts`의 역할 조회가 필터 없이 `user_roles` 첫 행을 읽고
  "RLS가 본인 행만 보여준다"는 전제에 기대고 있었음. 위 `user_roles_select_admin` 정책으로
  admin에게 전체 행이 열리자 첫 행이 남의 `staff`/`user` 행으로 잡혀 **admin이 스스로 user로 강등**되고
  관리자 전용 탭(접속 기록·회원관리)이 함께 사라짐 → `.eq('user_id', currentUser.id)` 로 본인 ID를 명시.
  RLS는 권한 경계이지 쿼리 범위를 대신 좁혀주는 장치가 아니라는 점이 교훈

## 2026-08-19 — 웹사이트 최적화 작업지시서 P2: ESLint/Prettier·배포 자동화 + 번들/Lighthouse 측정

- **P2-1**: ESLint(flat config, `eslint-plugin-vue` + `typescript-eslint`) + Prettier 도구 설정 추가.
  `npm run lint` / `format` / `format:check` 스크립트 추가. 저장소 전체 일괄 포맷(`prettier --write .`)은
  무관한 대량 diff를 피하기 위해 이번 작업에 포함하지 않음(27개 파일이 대상, 필요 시 별도 진행)
- **P2-2**: `.github/workflows/deploy.yml` 추가 — `main` push 시(또는 수동 실행) 자동 빌드 후
  `gh-pages` 브랜치에 게시(기존 `npm run deploy` 로컬 수동 배포와 동일한 방식, 트리거만 자동화).
  빌드에 `VITE_DATA_MODE`/`VITE_NEON_DATA_API_URL`/`VITE_NEON_AUTH_URL` 리포지토리 secrets 필요(미등록 시 mock 모드로 빌드됨)
- **P2-3**: 번들 크기·Lighthouse 점수 측정 기록(아래)

### 번들 크기 (2026-08-19, `npm run build` 기준, P0~P2 최적화 반영 후)

manualChunks로 라우트별/벤더별 코드 스플리팅 적용된 상태:

| 청크 | raw | gzip |
|---|---|---|
| vue (vue/vue-router/pinia) | 102.10 kB | 40.01 kB |
| neon (@neondatabase/@better-auth/zod) | 308.47 kB | 74.40 kB |
| vendor(기타) | 71.75 kB | 21.89 kB |
| index (앱 엔트리) | 67.24 kB | 20.16 kB |
| icons(lucide) | 8.50 kB | 2.04 kB |
| 나머지 모달·컴포넌트 lazy chunk 다수 | — | 각 1~13 kB |
| CSS | 28.90 kB | 6.03 kB |
| **JS 합계** | **651.3 kB** | **191.6 kB** |
| **전체(HTML+CSS+JS) 합계** | **681.9 kB** | **198.2 kB** |

### Lighthouse (2026-08-19, `npm run preview` + `lighthouse` CLI, 로컬 측정)

| 항목 | 점수 |
|---|---|
| Performance | 95 |
| Accessibility | 98 |
| Best Practices | 100 |
| SEO | 100 |

> ⚠️ 로컬 `.env`가 Neon 인증 모드로 설정돼 있어 프리뷰 접속 시 로그인 화면(`AuthGate`)이 먼저 표시됨.
> 이번 측정은 그 로그인 화면 기준이며, 로그인 이후의 실제 데이터 화면(장착 실적/매출 테이블 등,
> P1-8~P1-10에서 접근성을 개선한 화면)은 자격 증명이 없어 별도로 측정하지 못함 — 실제 앱 화면 점수는
> 다를 수 있음. Accessibility 98점에서 감점된 항목은 `landmark-one-main`(로그인 화면에 `<main>`
> 랜드마크 없음) 1건.

## 2026-08-15 — 수정 저장 시 "대상을 찾을 수 없습니다" 첫 클릭 실패(2번째 클릭엔 정상) 완화

- **증상**: 첨부 파일을 삭제한 뒤 곧바로 "수정"을 누르면 오류 토스트가 뜨고, 바로 다시 누르면 정상 저장됨
- **추정 원인**: `window.confirm()` 등으로 화면이 잠시 멈춰있는 동안 로그인 세션 토큰 캐시의 유효시간(TTL) 경계를 넘으면,
  그 직후의 첫 PATCH 요청에서 RLS 검사가 순간적으로 행을 찾지 못해 `neon-api.ts`가 404로 응답하는 것으로 보임
  (실제 삭제가 아니라 토큰 재발급 타이밍 문제 — 완전히 검증된 것은 아니며, "재시도하면 통과한다"는 관찰과 일치하는 가장 유력한 설명)
- **수정**: `stores/mobilPress.ts`에 `patchWithRetry()` 추가 — 수정(PATCH) 요청에서 이 특정 오류 메시지가 뜨면
  화면에 노출하기 전에 한 번 더 조용히 재시도. `saveCustomer`/`saveInstallation`/`saveBudgetEntry` 세 곳 모두 적용, 신규 등록(POST)은 영향 없음
- ⚠️ SQL 마이그레이션 없음(순수 앱 코드 수정)

## 2026-08-14 — 장착 실적 삭제 시 첨부 보고서 Drive 정리 누락 버그 수정 + 데이터 1건 복구

- **문제**: 장착 실적(행)을 삭제해도 첨부된 구글 드라이브 보고서 파일은 정리되지 않아,
  Drive에는 파일이 남고 DB 행만 사라지는 불일치 발생. 사용자가 `PT. Raja Part Indonesia`(2026-08-14, 2 pcs) 건을
  실수로 삭제하면서 실제로 이 문제로 데이터 유실 발생
- 원인 2가지, 모두 수정:
  - `HomeView.vue`의 `confirmDelete()`가 DB 행만 삭제하고 `reportFileId`/`2`/`3`에 대해 `deleteReport()`를 호출하지 않음
    → 삭제 시 첨부된 최대 3개 보고서 파일도 함께 Drive 휴지통으로 이동하도록 수정 (`item` 인자 추가)
  - `InstallationFormModal.vue`: 파일 첨부는 폼 저장 전에 즉시 Drive 업로드가 이뤄지는 구조라,
    업로드 후 저장하지 않고 "취소"하면 방금 올린 파일이 Drive에 고아로 남던 문제
    → `handleClose()` 추가: 이번 편집 세션에서 새로 업로드됐지만 저장 안 된 파일을 취소 시 자동 삭제
- **데이터 복구**: `public.audit_logs.old_data`(delete 트리거가 `to_jsonb(old)`로 저장한 삭제 전 행 스냅샷, `log_changes()`)를 이용해
  삭제된 행을 새 id로 재등록(INSERT ... SELECT FROM audit_logs). Drive 파일 자체는 버그 덕분에 지워지지 않고 남아있어 데이터 유실 없이 복구 완료
- ⚠️ SQL 마이그레이션 없음(순수 앱 코드 수정). 향후 동일 상황 발생 시 `audit_logs`(table_name/action='delete'/old_data)로 언제든 복구 가능

## 2026-08-14 — 접속 기록에 총 체류시간(로그인~로그아웃) 기록

- **배경**: `neon_auth."session"` 행은 로그아웃/만료 시 삭제되는데, 기존엔 로그인만 기록되고 로그아웃은 기록되지 않아 체류시간 계산 불가
- `db/schema.sql` + 신규 `sql/2026-08-14_access_logs_session_duration.sql`:
  - `access_logs`에 `session_id` 컬럼 추가(로그인·로그아웃 쌍을 짝짓는 식별자, `userId || ':' || createdAt`으로 합성 —
    `neon_auth."session"`의 PK 컬럼명이 불확실해 항상 존재가 보장되는 컬럼만으로 구성)
  - 신규 `log_logout()` 함수 + `AFTER DELETE ON neon_auth."session"` 트리거(`session_access_logout`) 추가
- `AccessLogTable.vue`: `sessionId`로 로그인·로그아웃 행을 짝지어 로그인 행마다 체류시간 표시(짝 없으면 "접속 중"),
  현재 필터 기준 합계를 상단에 "총 체류시간"으로 표시
- `types.ts`(`AccessLog.sessionId`), `i18n.ts`(`log.duration`/`log.durationTotal`/`log.stillActive`/`unit.hour`/`unit.minute`), `mock-api.ts`(mock 픽스처에 sessionId 반영)
- ⚠️ 배포 후 위 SQL을 Neon SQL Editor에서 실행 + Data API 스키마 캐시 새로고침 필요
- ⚠️ 한계: 마이그레이션 이전 로그인 기록·`neon_auth."session"` 행이 삭제되지 않는 세션(지연 만료 등)은 "접속 중"으로 표시되고 체류시간 계산 불가

## 2026-08-14 — 장착 작업보고서 첨부 최대 3개로 확장 + 실제 삭제(Drive 휴지통) 전환 + 삭제 확인 절차

- 보고서 첨부를 기존 1개 → **최대 3개**로 확장
  - `sql/2026-08-14_installations_report_multi.sql`(+ `db/schema.sql`): `installations`에 `report_file_id2/3`, `report_file_name2/3` 컬럼 추가
  - `types.ts`: `InstallationForm`에 4개 필드 추가, `ReportUploadField.vue`를 배열 기반(`files: ReportFileSlot[]`, `MAX_FILES=3`)으로 재작성 — 개별 미리보기/다운로드/교체/삭제 버튼
  - `InstallationFormModal.vue`: 개별 필드 ↔ 배열 변환(`reportFiles` computed, `onReportChange`), `HomeView.vue` 표에는 첨부 개수만큼 아이콘 표시
- **삭제(휴지통) 버튼 동작을 "DB 링크 해제만"에서 "Drive 원본도 실제 삭제(휴지통 이동)"로 변경**
  - 기존엔 `deleteReport()`(Drive 삭제 함수)가 구현돼 있었지만 실제로 호출되는 곳이 없어 삭제해도 Drive에 파일이 그대로 남던 문제 발견(사용자 리포트)
  - 사용자 확인 후(`AskUserQuestion`: "실제 삭제로 변경" 선택) `ReportUploadField.vue`의 `unlink()`에서 `deleteReport()` 호출하도록 연결
  - **삭제 전 확인 절차 추가**: `unlink()`에서 `window.confirm(t('confirm.delete', ...))`로 확인 후에만 삭제 진행(즉시 삭제 방지)
  - i18n `report.unlink` 라벨을 "첨부 해제" → "삭제 (Drive 파일 포함)"으로 변경해 동작 변화를 명시
- ⚠️ 위 SQL 마이그레이션 실행 후 Data API 스키마 캐시 새로고침 필요(안 하면 `report_file_id2` 컬럼 못 찾는다는 오류 발생 — 실제로 겪음)

## 2026-08-14 — 접속기록·변경이력 조회 기능 추가 (admin 전용)

- 신규 최상위 탭 **로그**(`tab.logs`) 추가 — admin 역할에게만 노출(`isAdmin`), staff·user 계정에는 탭 자체가 배열에서 제외되어 보이지 않음
- 접속 기록(`access_logs`): 로그인 시 `neon_auth."session"` insert 트리거(`log_login`)가 자동 기록(누가·언제·IP·기기). Data API 로는 조회만 가능
- 변경 이력: 기존 `public.audit_logs` 를 화면에 노출, `public.user_directory` 뷰로 `changed_by`(UUID) → 이메일 보강
- 신규 컴포넌트 `AccessLogTable.vue`: 서브탭(접속 기록/변경 이력) + 계정·기간 필터 + 페이지네이션(15건)
- `db/schema.sql`: `access_logs` 테이블·인덱스·트리거, `user_directory` 뷰, RLS(본인 기록은 전원, 전체 조회는 admin 만) 추가
- `types.ts`/`neon-api.ts`/`mock-api.ts`/`auth-state.ts`: `AccessLog`/`AuditLog` 타입, `/mobil-press/access-logs`·`/mobil-press/audit-logs` 라우팅(neon+mock 양쪽), `isAdmin` computed 추가
- ⚠️ `user_directory` 뷰는 뷰 소유자 권한으로 동작하므로 로그인 사용자 전원에게 직원 이메일이 노출됨(§ROLES.md 참고)
- ⚠️ IP·User-Agent 는 개인정보 — 보관기간 정책(잠정 12개월)만 문서화, 자동 삭제 잡은 이번 범위에서 미구현
- ✅ 2026-08-14 검증 완료: `schema.sql` Neon 콘솔 재실행, `neon_auth."session"` 컬럼명 camelCase 확인, `session_access_log` 트리거 설치·활성화 확인, 실 로그인으로 `access_logs` 자동 기록 확인(jhseo@ptascendo.com)

## 2026-07-14 — 장착 실적: user 등급도 행 클릭 시 조회 모달(읽기 전용)

- 편집 권한 없는 user 등급도 행 클릭 시 모달이 열리도록 변경(기존엔 canEdit만)
- InstallationFormModal에 `readonly` prop 추가 — `<fieldset :disabled>`로 전 입력 비활성, 저장 버튼 숨김, 제목 '장착 정보'(`form.installation.view`), 닫기 버튼만 표시
- HomeView: 행 클릭 무조건 오픈 + `:readonly="!canEdit"` 전달, 툴팁 `installations.rowHintView` 추가

## 향후 업데이트 계획 (남은 작업)

- **공구(Tools) 예산 reconciliation**: 0713 리포트의 Tools 소계 37,920,989 ↔ 현재 36,622,489 (차이 +1,298,500). 설명된 신규분은 215,000(Recoil Hose·Seal Tape)뿐이고 나머지 ~1,083,500은 세부내역 미확보 → **0713 기준 공구·장비 항목별 목록 확보 시** DB `budget_entries`(category='Tools & Perlengkapan') 갱신 → Grand Total이 리포트값 359,352,629와 일치. (2026-07-14 사용자 결정: 현 상태 유지 + 향후 반영)

## 2026-07-14 — 예산 총액 계산 방식 변경(차량+공구만, 운영예산 별도)

- BudgetReference Grand Total = 차량·설비 + 공구·장비만 합산(리포트 방식) — 운영 예산(Anggaran Operasional)은 공구 예산과 중복되는 실집행이라 총액 제외
- 총액 바에 '운영 예산 실집행 (별도)' 라인 추가 표시, `budget.grandTotalScope`·`budget.opsRealisasi` i18n 추가
- 현재 총액 = 358,054,129 (차량 321,431,640 + 공구 36,622,489). ⚠️ 리포트의 359,352,629 도달하려면 공구 예산 +1,298,500 항목 세부내역 필요(아직 미제공)

## 2026-07-14 — 0713 델타 리포트 반영: 고객 방문 인텔리전스 보강

- Berkat Abadi: "Wisma Ban 이미 Ascendo 분쟁 사례" + 채널 갈등 경보(⚠️) 추가
- Vilicindo: 공압 타이어 9.00-20 V-lug/U-lug 50개/월 요청 · Tube/Flap Ascendo 직접 구매 희망 추가
- Prime Forklift: "서비스 수수료보다 타이어 판매 공략 적합" 추가
- KO/ID 양쪽 반영. 팀(Eri GM)·예산 실집행 항목(Recoil Hose·Seal Tape·병합/분리)은 기존 반영분과 일치 확인
- ⚠️ 미결: 예산 요약 총액(리포트 Tools 37,920,989 / Grand Total 359,352,629) — DB 총액 계산 방식·Tools 예산 세부내역 확인 필요(아래 대화 참조)

## 2026-07-14 — 장착 실적 행 클릭 시 수정 모달 + 좁은 표 폭 축소

- 장착 실적 표: 행 전체 클릭 시 수정 모달 오픈(canEdit 시), 삭제/연필 버튼은 `@click.stop`으로 전파 차단, `installations.rowHint` 추가
- 운영자료 일반 표: 열 3개 이하 표는 `min-w-140` 제거(`min-w-0`)하여 좁은 카드(서비스 요금 탭 긴급 요금·시험 운영·프로모션·출동비)에서 내용 잘림 해소

## 2026-07-14 — 예산 집행을 최상위 별도 탭으로 분리

- 예산 집행을 운영자료(OperationsReference) 하위 서브탭 → HomeView **최상위 탭**으로 승격
- 상단 네비: 장착 실적 · 실적 분석 · **예산 집행** · 운영자료 (i18n `tab.budget` 추가)
- BudgetReference를 HomeView에서 직접 렌더링, OperationsReference에서는 budget 분기/임포트 제거
- operations.ts에서 budget 탭 객체 삭제 + 운영자료 서브탭 번호 재정렬(공구②·일정표③·SOP④·서비스 요금⑤·고객 방문⑥)

## 2026-07-14 — 초기 시드 재실행/이어등록 지원(부분 시드 복구)

- 시드 도중 오류(예: odometer 컬럼 누락)로 일부만 등록된 상태에서 나머지를 이어서 등록 가능하도록 개선
- `seedFromReport`: 자연키(고객=회사명, 장착=작업일·고객·제품·시리얼, 예산=구분·항목·날짜)로 기존 항목 건너뛰고 누락분만 등록
- store `needsSeed` 게터 추가 — 세 종류 중 하나라도 시드 목표 수 미만이면 시드 버튼 노출
- HomeView 시드 버튼 노출 조건을 `store.needsSeed`로 교체

## 2026-07-14 — 예산 집행 탭 DB화 (전체 CRUD, 인니어 단일)

- 예산 집행을 정적 데이터 → DB 기반 CRUD로 전환 (장착실적과 동일 패턴)
- 새 테이블 `budget_entries` (category/entry_date/item/amount/note/entered_by) + RLS(조회 전원·쓰기 staff·삭제 admin) + updated_at·audit 트리거
- 신규 컴포넌트: `BudgetReference.vue`(구분별 접이식 그룹 + 소계·총 집행액 + 등록/수정/삭제), `BudgetFormModal.vue`
- 타입 `BudgetEntry`/`BudgetEntryForm`/`BUDGET_CATEGORIES`, `MobilPressData.budgetEntries` 추가
- store: budgetEntries 상태 + `saveBudgetEntry` + deleteRecord('budget_entries') + seedFromReport 확장
- mock-api / neon-api 양쪽에 budget_entries 라우팅 추가, seed.ts에 `seedBudgetEntries`(인니어 45건)
- 구분 3종(Kendaraan & Mesin / Tools & Perlengkapan / Anggaran Operasional)은 저장값 인니어, KO 화면은 라벨만 현지화(차량·설비/공구·장비/운영 예산)
- operations.ts의 정적 budget 표 제거(KO/ID `sections: []`) — 데이터는 DB로 이전
- ⚠️ 배포 후 Neon 콘솔에서 db/schema.sql의 budget_entries 테이블·RLS 생성 SQL 실행 필요

## 2026-07-14 — 예산 집행 3개 표를 '집행 내역' 단일 표로 병합(구분 열 추가)

- 차량·설비/공구·장비/운영 예산 3개 섹션 → '집행 내역' 1개 섹션으로 병합
- 맨 앞에 '구분' 열 추가, `groupByFirstColumn`으로 구분별 접이식 그룹 렌더링(공구 탭과 동일 패턴)
- ID: 'Rincian Realisasi' + 'Kategori' 열(Kendaraan & Mesin / Tools & Perlengkapan / Anggaran Operasional)
- 합계(Total) 섹션은 그대로 유지

## 2026-07-14 — 예산 집행 3개 표 열 구조 통일(날짜·항목·금액·비고)

- 차량·설비, 공구·장비, 운영 예산 표를 모두 동일한 4열(날짜/항목/금액(Rp)/비고)로 통일
- 차량·설비: 'No·예산·실적' → '날짜·금액·비고'(예산=실적 동일하여 금액 단일화, 완료 여부는 비고)
- 공구·장비: '항목·예산' 2열 → 4열(날짜·비고 추가)
- ID: 동일 구조(Tanggal/Item/Total (Rp)/Keterangan)로 통일

## 2026-07-14 — 예산 집행 탭 아코디언 재구성(3 카테고리 + 합계)

- '예산 요약' 단일 박스를 제거하고 아코디언을 4개 박스로 재편: **차량·설비 → 공구·장비 → 운영 예산 → 합계**
- 제목 정리: '공구·장비 (운영 예산)'→'공구·장비', '운영 예산 지출 내역 (연료·통행료 등)'→'운영 예산', 요약 표는 '합계'로 이동
- ID: 'Kendaraan & Mesin → Tools & Perlengkapan → Anggaran Operasional → Total'

## 2026-07-14 — 운영자료 갱신(팀·예산·고객방문) 반영

- ① 팀 구성: 영업팀 GM **Eri** 추가 (KO/ID) — 조직도(Eri=Sales GM, Riski=Manager) 반영
- ② 예산 집행: 운영 실적 표를 최신 Realisasi(23개 항목)로 교체, 수량 열 제거·비고(용도) 정비
  - 합계 12,967,000 → **13,145,500**, 잔액 4,163,474 → **3,984,974** (예산 요약·공구 note·실적 합계 3곳 동기화)
- ③ 고객 방문: 5/13~5/26 방문 4건 추가 (HD Forklift Indonesia, Berkat Abadi Liftindo, Vilicindo Anugerah Sejahtera, Prime Forklift Service) — KO/ID 이중 작성

## 2026-07-14 — 장착 정보에 주행거리계(Odometer, hr) 필드 추가

- 장착 등록/수정 폼에 '주행거리계 (hr)' / 'Odometer (hr)' 입력란 추가 (작업 시간 옆)
- `InstallationForm.odometer` 필드 추가 (types.ts), i18n `form.odometer` 키 추가
- HomeView 장착 목록에 주행거리계 값 표시
- DB: installations.odometer text 컬럼 + 재실행 안전 ALTER (schema.sql) — Neon 콘솔에서 ALTER 실행 필요
- seed.ts emptyInstallation·샘플 3건에 odometer 기본값 추가

## 2026-07-14 — 서비스 요금 탭 행별 열 배치(rowLayout)

- ⑥ 서비스 요금 탭을 1행 2열(서비스 요금표·출동비) + 2행 3열(긴급 요금·시험 운영·프로모션)로 재배치
- `OpsTab.rowLayout?: number[]` 필드 추가([2,3] → 행별 섹션 개수 지정, `pairSections`보다 우선)
- OperationsReference.vue: `sectionGroups()`/`groupClass()` 헬퍼로 행 그룹 단위 그리드 렌더링, 아코디언 인덱스는 `row.offset + localIndex`로 보정
- KO/ID 두 pricing 탭 모두 `pairSections: true` → `rowLayout: [2, 3]`로 교체

## 2026-07-13 — 인니어 번역 적합성 검증 + 수정

- KO/ID 구조 완전 대칭 확인(탭 7·제목 19·표 열수/행수 모두 일치), 최적화 감사: 미사용 import/로컬/i18n 키 0건
- 번역 수정:
  - i18n `form.businessType` 한국어 값 누락(빈칸) → '업종'
  - operations.ts: 'Elektrik Kompresor'→'Kompresor Listrik'(어순), 'Ring Pass'→'Ring Pas'(표기),
    'Inggris'→'Kunci Inggris'(용어), 방문 인사이트 'pelek'→'velg'(용어 일관성)
- ⚠️ 미결: 팀 섹션 note 가 KO(간소화됨)와 ID(SIM 배분 확인요청·Harun/Arun 합류 문구 포함)로 내용이 다름 — 어느 쪽 기준으로 통일할지 결정 필요

## 2026-07-13 — 요금 탭 표 3열 배치

- pairSections 그리드를 반응형으로: sm 2열 / xl(넓은 화면) 3열 (기존 lg 2열)

## 2026-07-13 — 출동비/긴급 요금 표 분리

- '출동비 & 긴급 요금' 한 표(5열)를 **출동비(Zone별, 3열)** + **긴급 요금(2열)** 두 표로 분리
  (Zone 거리와 긴급 조건은 서로 무관한데 억지로 묶여 정렬·줄바꿈이 계속 깨지던 문제 해결)
- 긴급 요금 표는 2열이라 긴급 조건 텍스트가 넉넉한 폭을 확보 → 줄바꿈 문제 자연 해소
- KO/ID 양쪽 반영. pairSections 로 넓은 화면에서 다른 표와 2열 배치

## 2026-07-13 — 운영자료 표 셀 왼쪽 정렬 + 간격 일정

- 셀 정렬: 금액 열만 오른쪽, 나머지(텍스트·수량·비고 등) 전부 왼쪽 정렬(가운데 정렬 제거)
- 긴급 조건(Kondisi Urgent) 열을 긴 텍스트로 분류 → 균등폭 해제로 자연 폭 확보
  (좁은 칸에서 '·'가 단독 줄로 깨지며 행 높이가 들쭉날쭉하던 문제 해결)

## 2026-07-13 — 팀 면허(SIM) KO/ID 동기화 + 초기 데이터 인도네시아어화

- 운영자료 팀 표: 한국어에서 수정한 면허 값(Ranggi SIM B1, Firman SIM A, Arun SIM A)을
  인도네시아어 데이터에도 동기화 (KO/ID 두 벌이 어긋나 인니 뷰에 반영 안 되던 문제)
- 초기 데이터(고객 insight/지점/업체/시장가, 장착 note)의 한국어를 인도네시아어로 번역
  - `src/data/seed.ts`, `db/seed.sql` 갱신 (향후 시드용)
  - `db/translate-notes-to-id.sql` **신규**: 이미 DB 에 저장된 기존 행을 번역하는 UPDATE
    (한국어 원문과 정확히 일치하는 행만 변경, 마지막에 잔여 한글 0건 확인 쿼리)
  - ⚠️ 배포 앱은 DB 값을 읽으므로, 위 UPDATE 를 실행해야 실제 화면에 반영됨

## 2026-07-13 — 수령액 자동 계산 + 셀 줄바꿈 미세 조정

- 장착 폼 수령액 자동 계산: `서비스 비용 × 할인율(%) + 출장비`
  - 서비스비용/할인율/출장비 변경 시 자동 갱신. 직접 입력하면 수동 모드로 전환(override),
    '자동 계산' 링크로 되돌리기. 기존 값이 공식과 다르면(수동 조정분) 수동 모드로 로드
  - i18n `form.autoCalc`/`form.autoCalcOn` 추가
- 운영자료 출동비 표: 'Libur Nasional' 사이에 비줄바꿈 공백(nbsp) → 한 줄 유지, '·' 구분점 추가

## 2026-07-11 — 로그인 화면 인도네시아어 지원

- `AuthGate.vue` / `ResetPasswordView.vue` 의 하드코딩 한국어를 i18n(id/ko)으로 전환
- 로그인 카드 우상단에 언어 전환(🇮🇩/🇰🇷) 추가 — 기본값 인도네시아어
- i18n 에 auth.*/reset.* 키 추가 (부제·입력·버튼·토스트 전부 2개 국어)

## 2026-07-11 — 운영자료 표 글자 겹침 해결 + 탭 크기 통일

- 글자 겹침 수정: '시장 가격/Harga Pasar'(가격 목록형)을 금액 열 처리에서 제외 →
  줄바꿈금지(nowrap) 해제. 긴 텍스트 열(인사이트·가격목록)이 있는 표는 균등폭 강제 해제
  (`isLongTextHeader`) — 좁아진 칸으로 넘쳐 겹치던 문제 해결
- 셀 내 '|' 는 줄바꿈으로 표시(`cellLines`) — 예: 'Rim 8-9: 150K | Rim 10-12: 250K' 를 줄마다 분리
- 탭 크기 통일: 운영자료 탭·실적 분석 서브탭·검색행 버튼 모두 py-2 text-sm(rounded-full)

## 2026-07-11 — 페이지네이션 + 실적 분석 서브탭 + 셀 줄바꿈 방지

- 페이지네이션: 장착 실적(10)/고객별 매출(10)/월별 매출(12)에 적용
  - `src/lib/pagination.ts`(`usePagination`, 목록 축소 시 페이지 자동 보정),
    `src/components/TablePagination.vue`(이전/다음 + 번호 + "N–M / 합계")
  - 합계(tfoot)는 전체 기준 유지, 순위는 페이지 오프셋 반영
- 실적 분석: 고객별/월별 매출을 **서브탭**으로 분리, 상단 검색 행에 서브탭 배치(한 행 정리)
- 운영자료: 괄호 묶음(예: `(18:00–06:00)`)은 셀 내부 강제 줄바꿈 방지(`cellParts`)

## 2026-07-11 — 코드 최적화 (미사용 코드 정리)

- 전수 감사 결과 코드베이스는 대체로 정돈된 상태 확인:
  미사용 import/변수 0 (noUnusedLocals 활성), 스토어 반환 멤버 전원 사용,
  매핑/요약 로직 중복 없음(api-helpers.ts 공유), i18n 키 103개 중 미사용 1개
- 삭제: 미사용 i18n 키 `th.status`
- `auth-state.ts`: `userRole`/`Role` 을 모듈 내부로 캡슐화(export 제거) —
  외부는 canEdit/canDelete 만 사용 (상태 직접 변경 방지)

## 2026-07-11 — 작업자 운영팀 선택 + 운영자료 표 레이아웃 정리

- 작업자 입력: 운영팀(`operationTeam` = Firman/Harun/Arun) 체크박스로 다중 선택
  (`src/lib/format.ts` 에 명단 상수, 운영자료 팀 명단과 동기 유지). 명단 외 기존 값도 보존
- 운영자료 표: 모든 열 균등 폭(`eqWidthStyle`, 셀 간격 동일) — 역할 컬럼 표만 예외(한 줄 유지)
- 서비스 요금 탭: 넓은 화면에서 표를 한 행에 2개씩 배치(`pairSections`, lg:grid-cols-2)

## 2026-07-11 — 장착 정보에 작업자·입력자 추가

- `installations` 에 `worker`(작업자), `entered_by`(입력자) 컬럼 추가
  (**SQL Editor 에서 schema.sql 재실행 + Data API "Refresh schema cache" 필요**)
- 작업자: 장착 등록/수정 폼에서 직접 입력, 목록의 작업일 칸에 표시
- 입력자: 신규 등록 시 로그인 사용자 이름으로 **자동 기록** (수정해도 원본 유지),
  수정 폼에서 읽기 전용으로 표시
- i18n: form.worker(Petugas), form.enteredBy(Diinput oleh)

## 2026-07-11 — 비밀번호 재설정 기능 + 권한 관리 SQL 문서

- `docs/ROLES.md` **신규**: 계정별 권한 부여/회수/현황 조회 SQL 모음
  (콘솔 "Make admin" 은 앱 권한과 무관하다는 주의 포함)
- 비밀번호 재설정 (이메일 링크 방식):
  - `neon-auth.ts`: `requestPasswordReset` / `resetPassword` 헬퍼 추가
  - `AuthGate.vue`: 로그인 화면에 "비밀번호를 잊으셨나요?" 모드 추가 (이메일 입력 → 링크 발송)
  - `ResetPasswordView.vue` **신규** (`/reset-password` 라우트): 링크의 token 으로 새 비밀번호 설정,
    만료/무효 토큰 안내 처리. AuthGate 는 이 라우트를 로그인 없이 통과시킴
- ⚠️ 재설정 메일이 오지 않으면 스팸함 확인. 발신은 Neon Auth 관리형 메일

## 2026-07-11 — GitHub Pages 배포 설정 (npm run deploy)

- `gh-pages` 패키지 추가, `npm run deploy` 스크립트 구성 (빌드 → 404.html 복사 → gh-pages 브랜치 푸시)
- `vite.config.ts`: production `base: '/mobilPress/'` (GitHub Pages 하위 경로 대응)
- `router/index.ts`: `createWebHistory(import.meta.env.BASE_URL)` 로 base 경로 반영
- 배포 URL: https://hungaseo-arch.github.io/mobilPress/
- ⚠️ 주의: `.env` 의 Neon URL 이 빌드 결과물에 포함됨 (VITE_ 변수는 원래 클라이언트 노출용).
  보안은 Neon Auth 로그인 + RLS 가 담당하므로 URL 노출 자체는 설계상 문제 없음
- ⬜ 배포 사이트에서 로그인이 안 되면 Neon 콘솔 Auth → Configuration 의
  Trusted origins 에 `https://hungaseo-arch.github.io` 추가 필요

## 2026-07-11 — 역할 3단계로 세분화 (admin / staff / user)

- **요구사항**: staff 는 등록·수정만, 삭제는 admin 만
- `db/schema.sql` (**SQL Editor 재실행 필요**):
  - `user_roles` 의 role 허용값에 `admin` 추가 (기존 테이블도 constraint 교체로 반영)
  - `is_staff()` = staff 이상(입력·수정), `is_admin()` = admin(삭제) 함수 분리
  - delete RLS 정책을 `is_admin()` 으로 변경
- `auth-state.ts`: `Role` 에 admin 추가, `canEdit`(staff 이상) / `canDelete`(admin) 분리
- `HomeView.vue`: 삭제(휴지통) 버튼은 admin 에게만 표시
- 기존 staff 계정은 그대로 등록·수정 가능. 삭제가 필요한 계정은 admin 으로 승격:
  `insert into user_roles ... values ('<USER_ID>', 'admin') on conflict do update ...`

## 2026-07-11 — 초기 장착 실적 DB 등록용 seed.sql 추가

- `db/seed.sql` **신규**: 보고서 기반 초기 데이터(고객 2건 + 장착 실적 3건)를 SQL Editor 에서
  직접 등록. `where not exists` 로 중복 방지 — 여러 번 실행해도 안전
- 앱의 "보고서 기반 초기 데이터 등록" 버튼(src/data/seed.ts)과 동일 데이터. 수정 시 양쪽 동기 유지
- GitHub 등록: https://github.com/hungaseo-arch/mobilPress (main, .env 제외)

## 2026-07-10 — 역할 기반 권한(staff/user) + 감사 로그

- **요구사항**: 수정 시 로그 기록 / staff 는 데이터 입력·수정, user 는 조회만
- `db/schema.sql` 전면 개정 (**Neon SQL Editor 에서 재실행 필요** — 여러 번 실행해도 안전):
  - `user_roles` 테이블: staff / user 역할. 신규 가입자는 기본 user(조회 전용).
    staff 승격은 SQL Editor 에서 `insert into user_roles ... on conflict do update` (docs/NEON-SETUP.md 5번 참고)
  - `audit_logs` 테이블 + `log_changes()` 트리거: customers/installations 의
    모든 입력/수정/삭제를 자동 기록 (누가/언제/변경 전·후 JSON). Data API 로는 조회만 가능
  - RLS 정책 분리: select 는 로그인 전원, insert/update/delete 는 `is_staff()` 만
- `src/lib/auth-state.ts`: 로그인 시 본인 역할 조회 (`userRole`), `canEdit` computed 추가 (mock 모드는 항상 편집 가능)
- `HomeView.vue` / `RevenueHistoryModal.vue`: user 역할이면 등록/수정/삭제 버튼과 초기 데이터 등록 배너 숨김
  (UI 는 편의용이고 실제 차단은 DB RLS 가 담당)
- `auth-state.ts` 후속 수정: user_roles 조회 실패 시 조용히 user 로 남지 않고 오류 토스트 표시
  (흔한 원인: Data API "Refresh schema cache" 미실행, schema.sql 미적용)

## 2026-07-10 — 로그인 버튼 실제 연동 + neon 모드 전환

- **문제**: 헤더의 로그인 버튼이 구현 전 자리표시자(안내 토스트만 표시)였고, `.env` 가 mock 모드라 로그인 게이트가 비활성 상태였음
- `src/lib/auth-state.ts` **신규**: AuthGate 와 HomeView 헤더가 공유하는 세션 상태 (`currentUser`, `refreshUser`, `logout`)
- `HomeView.vue`: 자리표시자 로그인 버튼 → 로그인 사용자명 + 로그아웃 버튼으로 교체 (neon 모드에서 로그인 시에만 표시, mock 모드에선 숨김)
- `AuthGate.vue`: 공유 상태 사용으로 변경, 우하단 플로팅 로그아웃 버튼 제거 (헤더로 이동)
- `i18n.ts`: `btn.login`/`toast.authNotReady` 제거, `btn.logout` 추가
- `.env`: **`VITE_DATA_MODE=neon` 으로 전환** — dev 서버 재시작 시 로그인 화면이 표시됨
- ⬜ 여전히 남은 선행 작업: Neon SQL Editor 에서 `db/schema.sql` 실행 (테이블 미생성 시 로그인 후 데이터 조회 오류 발생)

## 2026-07-10 — 불필요 파일 정리

- 삭제: `src/stores/mobilPress 2.ts` (i18n 적용 전 구버전 백업본 — 사용처 없음 확인),
  `.DS_Store` 2개, `tsconfig.*.tsbuildinfo` (빌드 캐시), `dist/` (빌드 산출물, `npm run build` 로 재생성),
  `.dockerignore` (Dockerfile 이 없어 불필요)
- `.gitignore` 에 `dist/` 추가
- **`.ts` 파일은 삭제 대상 아님**: 이 프로젝트는 Vue 3 + **TypeScript** 기반.
  `main.ts`(엔트리), `stores/`, `lib/`, `vite.config.ts`, `env.d.ts`, `tsconfig*.json` 모두 필수.
- 문서 파일은 이미 `docs/` 하위에 위치 (`README.md` 는 관례상 루트 유지 — GitHub/에디터가 프로젝트 첫 화면으로 표시)
- 정리 후 `npm run typecheck` / `npm run build` 통과 확인

## 2026-07-10 — Neon 연동 구현 (mock → Neon 전환 준비 완료)

### 배경

- Neon 콘솔 확인 결과 **Data API URL 형식이 변경**됨 (호스트에 `c-2.` 세그먼트 추가).
- **Neon Auth 가 Stack Auth 기반에서 Better Auth 기반으로 전면 개편**됨:
  - 예전: `Project ID` + `Publishable Client Key` 2개 키 + `@stackframe/js` SDK
  - 현재: **Auth URL 1개** + `@neondatabase/neon-js` 통합 SDK
  - 사용자 저장: `neon_auth.users_sync` 테이블 → `neon_auth` 스키마

### 변경 내용

| 파일 | 내용 |
|---|---|
| `src/lib/neon-auth.ts` | TODO 스텁 → 실제 구현. `createClient` 로 Auth+Data API 통합 클라이언트(`neon`) 생성. 로그인/회원가입/Google/로그아웃 헬퍼 export |
| `src/lib/neon-api.ts` | 수동 `fetch` + 토큰 첨부 코드 제거 → `neon.from()` 쿼리 빌더로 교체 (JWT 자동 첨부). 미로그인 시 401 응답 처리 |
| `src/components/AuthGate.vue` | **신규**. Neon 모드에서 미로그인 시 로그인/회원가입 화면 표시, 로그인 후 우하단에 로그아웃 버튼. mock/proxy 모드는 그대로 통과 |
| `src/App.vue` | `RouterView` 를 `AuthGate` 로 감쌈 |
| `src/lib/api.ts` | `dataMode` export 추가 (AuthGate 에서 모드 판별용) |
| `.env` | **신규**. 실제 발급된 `VITE_NEON_DATA_API_URL`, `VITE_NEON_AUTH_URL` 입력. `VITE_DATA_MODE=mock` 유지 |
| `.env.example` | `VITE_STACK_PROJECT_ID`/`VITE_STACK_PUBLISHABLE_CLIENT_KEY` → `VITE_NEON_AUTH_URL` 로 교체 |
| `docs/NEON-SETUP.md` | 새 Auth 방식/URL 형식으로 전면 갱신. 실제 발급 URL 명시 |
| `db/schema.sql` | 주석의 `users_sync` 표기를 `neon_auth` 스키마로 수정 |
| `package.json` | `@neondatabase/neon-js` 의존성 추가 |

### 주요사항 / 남은 작업

- ✅ `npm run typecheck`, `npm run build` 통과
- ✅ Auth 엔드포인트 응답 확인 (`…/auth/ok` → 200)
- ⬜ **테이블 미생성 상태** — Neon 콘솔 SQL Editor 에서 `db/schema.sql` 실행 필요
- ⬜ 테이블 생성 후 `.env` 의 `VITE_DATA_MODE=neon` 으로 전환
- ⬜ Google 로그인을 쓰려면 Neon 콘솔 Auth 탭에서 Google provider 활성화 필요
- ℹ️ mock 모드에서 입력한 데이터는 localStorage 에만 있음 — 전환 후 재등록 필요
