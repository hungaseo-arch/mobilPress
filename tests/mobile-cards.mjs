#!/usr/bin/env node
/* global process, Buffer */
// 모바일 카드형 결과 목록 회귀 테스트 (mock 전용, 설치 불필요).
//
// 무엇을 보나
//   390×844 · 320×700 : 페이지 가로 넘침 없음(document scrollWidth ≤ 뷰포트), Laporan Kerja / Pendapatan per Customer / Pendapatan Bulanan 의
//                     핵심 수치(날짜·고객·수량·수령액, 고객명·수량·수령액, 월·건수·수량·수령액)와 합계가
//                     옆으로 밀지 않아도 화면 안에 잘리지 않고 보이는지, 긴 무공백 고객명이 줄바꿈되는지,
//                     상세 팝업(클릭·키보드 Enter), 검색·기간·정렬·페이지, 보고서·삭제 동작, 빈 상태, 중복 id.
//   320×700 ID/KO   : 세 화면의 툴바(기간 버튼, 실적 분석 서브탭, 검색·등록)가 숨지 않고 화면 안에 보이며 실제로 작동하는지
//                     (기간 선택 aria-pressed·결과 반영 / 월별은 비활성+사유, 서브탭 전환, 검색 결과, 등록 팝업 열고 Escape 로 닫기), 넘침이 있으면 원인 요소를 출력.
//   390 · 1440      : 툴바 각 도구의 위치를 LAYOUT 줄로 기록(변경 전후 비교용, 판정 아님).
//   1440×900        : 기존 표(열 수, 정렬 헤더)가 그대로 보이고 카드 목록은 보이지 않는지.
//   ID / KO         : 카드 라벨이 언어에 맞게 바뀌는지.
//   320×700 · 390×844 ID/KO 메뉴 : 상단 주 메뉴 2열 격자(앞 4개 2×2 행 우선), 주 메뉴·ID/KO·실적 분석 서브탭·운영자료 하위 메뉴 각 44×44 이상,
//                     라벨 잘림·가로 넘침 없음, 상단 높이 상한, Enter 로 상태 변경 후 포커스 유지, Tab 순서 = 화면 순서, 방향키 탭 이동.
//   지점·차량       : 1440 표·320/390 ID/KO 카드에 지점·거점·차량 표시(미배정 포함), 지점·차량 필터(44px, 넘침 없음, URL), 지점·차량별 집계의 합 = 전체 합계,
//                     등록 폼 선택지(JKT 제외)·차량 선택 시 지점 자동·지점 변경 시 차량 해제·저장 값, 상세 팝업 선택 상태.
//   1440×900 메뉴   : 주 메뉴(32px)·ID/KO(28px)·실적 분석 서브탭(36px)·운영자료 하위 메뉴(32px)·헤더(56px)의 위치·크기가 1de017c 실측과 같은지.
//
// 실행
//   1) mock 모드 dev 서버(loopback, 4173 제외 포트). 저장소의 .env 를 쓰지 않도록 VITE_* 를 프로세스 환경에서 덮어씁니다.
//      VITE_DATA_MODE=mock VITE_NEON_AUTH_URL= VITE_NEON_DATA_API_URL= VITE_API_PROXY_TARGET= \
//      VITE_DRIVE_UPLOAD_URL= VITE_DRIVE_UPLOAD_TOKEN= npm run dev -- --host 127.0.0.1 --port 4176 --strictPort
//   2) node tests/mobile-cards.mjs --url http://127.0.0.1:4176/ [--out dist-mobile-c] [--chrome <path>]
//
// 데이터는 브라우저 localStorage(mock 저장소)에 넣는 가상 고정 데이터뿐이며, loopback 이 아닌 요청이 하나라도 나가면 실패합니다.
// Chrome 은 --out 아래 임시 프로필로 띄우고 끝나면 이 스크립트가 띄운 프로세스만 종료합니다.

import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, existsSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => {
    if (cur.startsWith('--')) acc.push([cur.slice(2), arr[i + 1]])
    return acc
  }, []),
)
const BASE = args.url ?? 'http://127.0.0.1:4176/'
const OUT = path.resolve(args.out ?? 'dist-mobile-c')
const CHROME = args.chrome ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
if (!/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])[:/]/.test(BASE)) {
  console.error('loopback URL 만 허용합니다:', BASE)
  process.exit(2)
}
if (!path.basename(OUT).startsWith('dist')) {
  console.error('--out 은 dist* 디렉터리여야 합니다:', OUT)
  process.exit(2)
}

// ── 고정 데이터 (가상) ─────────────────────────────────────────
const LONG = 'PTSUPERPANJANGTAMBANGBATUBARAKALIMANTANTIMURSEJAHTERAABADI'
const ALPHA = 'PT Alpha Mining'
const BETA = 'CV Beta Logistik'
const now = '2026-11-01T00:00:00.000Z'
const customer = (id, companyName, area) => ({
  id, companyName, area, businessType: '', contactName: '', branchInfo: '', monthlyDemand: 0,
  currentPressVendor: '', marketPrice: '', insight: '', status: 'active', lastVisitDate: '', createdAt: now, updatedAt: now,
})
const inst = (id, workDate, customerName, qty, receivedAmount, extra = {}) => ({
  id, workDate, customerName, qty, receivedAmount, distributor: '', product: 'Ban 1000-20', rimSize: '', serialNumbers: '',
  workTime: '', odometer: '', installArea: '', locationUrl: '', worker: '', enteredBy: '', status: 'completed', note: '',
  reportFileId: '', reportFileName: '', reportFileId2: '', reportFileName2: '', reportFileId3: '', reportFileName3: '',
  odometerFileId: '', odometerFileName: '', tirePrice: 0, serviceFee: receivedAmount, mobilizationFee: 0, discountRate: 0,
  createdAt: now, updatedAt: now, ...extra,
})
// 지점·거점·서비스 차량 — 일부 행에만 넣고, 나머지(i05·i08·i09·i11·i12)는 필드 자체가 없는 기존 행(미배정)으로 둡니다.
const unit = (branchCode, siteCode = '', vehicleCode = '') => ({ branchCode, siteCode, vehicleCode })
const FIXTURE = {
  customers: [customer('c1', LONG, 'Kalimantan Timur'), customer('c2', ALPHA, 'Sumatra'), customer('c3', BETA, 'Jawa')],
  installations: [
    inst('i01', '2026-11-20', LONG, 8, 1234567890, {
      distributor: 'PT Distributor Satu', reportFileId: 'fixture-file-a', reportFileName: 'laporan-a.pdf',
      reportFileId2: 'fixture-file-b', reportFileName2: 'laporan-b.pdf', ...unit('JBD', 'KRG', 'MP01'),
    }),
    inst('i02', '2026-11-15', ALPHA, 4, 2700000, unit('SRG', '', 'MP02')),
    inst('i03', '2026-11-03', BETA, 2, 1350000, unit('SUB')),
    inst('i04', '2026-10-28', ALPHA, 6, 4050000, unit('JBD', 'KRG')),
    inst('i05', '2026-10-21', BETA, 1, 675000),
    inst('i06', '2026-10-14', LONG, 12, 8100000, unit('JBD', 'KRG', 'MP01')),
    inst('i07', '2026-10-07', ALPHA, 3, 2025000, unit('SRG', '', 'MP02')),
    inst('i08', '2026-10-02', BETA, 5, 3375000),
    inst('i09', '2026-09-25', ALPHA, 2, 1350000),
    inst('i10', '2026-09-18', LONG, 20, 13500000, unit('JBD')),
    inst('i11', '2026-09-09', BETA, 0, 0),
    inst('i12', '2025-12-30', ALPHA, 7, 4725000),
  ],
  budgetEntries: [],
}
const fmt = (n) => new Intl.NumberFormat('en-US').format(n)
const idr = (n) => `Rp ${fmt(n)}`
const totalReceived = FIXTURE.installations.reduce((s, i) => s + i.receivedAmount, 0)
const totalQty = FIXTURE.installations.reduce((s, i) => s + i.qty, 0)
const nov = FIXTURE.installations.filter((i) => i.workDate.startsWith('2026-11'))
const novReceived = nov.reduce((s, i) => s + i.receivedAmount, 0)
const srg = FIXTURE.installations.filter((i) => i.branchCode === 'SRG')
const srgReceived = srg.reduce((s, i) => s + i.receivedAmount, 0)
const unassignedCount = FIXTURE.installations.filter((i) => !i.branchCode).length
const mp01Count = FIXTURE.installations.filter((i) => i.vehicleCode === 'MP01').length
const longReceived = FIXTURE.installations.filter((i) => i.customerName === LONG).reduce((s, i) => s + i.receivedAmount, 0)

// ── 최소 CDP 클라이언트 ────────────────────────────────────────
mkdirSync(OUT, { recursive: true })
const profile = path.join(OUT, 'chrome-profile-mobile-cards')
rmSync(profile, { recursive: true, force: true })
const chrome = spawn(CHROME, [
  '--headless=new', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking',
  '--disable-component-update', '--disable-sync', '--metrics-recording-only', '--hide-scrollbars', 'about:blank',
], { stdio: 'ignore' })
const cleanup = () => {
  try { chrome.kill('SIGKILL') } catch { /* 이미 종료 */ }
  try { rmSync(profile, { recursive: true, force: true }) } catch { /* 무시 */ }
}
process.on('exit', cleanup)
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { cleanup(); process.exit(130) })
// 전체 제한 시간 — 멈춰도 Chrome 을 남기지 않는다
setTimeout(() => { console.error('TIMEOUT'); cleanup(); process.exit(3) }, 420000).unref()

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function devtoolsPort() {
  const file = path.join(profile, 'DevToolsActivePort')
  for (let i = 0; i < 100; i++) {
    if (existsSync(file)) {
      const [port] = readFileSync(file, 'utf8').split('\n')
      if (port) return port
    }
    await sleep(100)
  }
  throw new Error('Chrome DevTools 포트를 찾지 못했습니다')
}
const port = await devtoolsPort()
const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
const page = targets.find((t) => t.type === 'page')
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })
let seq = 0
const pending = new Map()
const listeners = []
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data)
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id)
    pending.delete(msg.id)
    if (msg.error) reject(new Error(msg.error.message))
    else resolve(msg.result)
  } else if (msg.method) listeners.forEach((fn) => fn(msg))
}
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++seq
    // 요청마다 짧은 제한 시간 — 응답이 없으면 실패로 넘기고 정리한다
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)) }, 5000)
    pending.set(id, { resolve: (v) => { clearTimeout(timer); resolve(v) }, reject: (e) => { clearTimeout(timer); reject(e) } })
    ws.send(JSON.stringify({ id, method, params }))
  })
const foreignRequests = []
listeners.push((m) => {
  if (m.method === 'Network.requestWillBeSent') {
    const u = m.params.request.url
    if (!/^(data:|blob:|about:|chrome|https?:\/\/(127\.0\.0\.1|localhost|\[::1\])[:/])/.test(u)) foreignRequests.push(u)
  }
})
await send('Page.enable')
await send('Network.enable')
await send('Runtime.enable')

// 페이지 안에서 쓰는 도우미 — 매 evaluate 마다 함께 주입합니다.
const HELPERS = String.raw`
const vis = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
// 화면 안에서 잘리지 않고 읽히는지: 뷰포트 안, 가로 스크롤/클립 조상 안, 말줄임 없음
const readable = (el) => {
  if (!vis(el)) return { ok: false, why: 'hidden' };
  const r = el.getBoundingClientRect();
  if (r.left < -0.5 || r.right > innerWidth + 0.5) return { ok: false, why: 'viewport', left: r.left, right: r.right };
  for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
    const cs = getComputedStyle(a);
    if (cs.overflowX !== 'visible') {
      const ar = a.getBoundingClientRect();
      if (r.left < ar.left - 0.5 || r.right > ar.right + 0.5) return { ok: false, why: 'clipped', right: r.right, clipRight: ar.right };
    }
  }
  if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible') return { ok: false, why: 'truncated' };
  return { ok: true, left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height) };
};
const scope = () => document.querySelector('main') ?? document.body;
// 결과 영역(장착 실적 섹션 / 실적 분석 탭 패널) — KPI 요약의 같은 값과 섞이지 않게 수치는 여기서만 찾는다
const sec = () => [...document.querySelectorAll('main section')].find((x) => x.querySelector('table')) ?? scope();
// 정확히 그 글자를 가진 가장 안쪽의 보이는 요소
const byText = (text, root = sec()) => {
  const all = [...root.querySelectorAll('*')].filter((e) => vis(e) && e.textContent.trim() === text);
  return all.find((e) => ![...e.children].some((c) => c.textContent.trim() === text)) ?? all[0] ?? null;
};
const allByText = (text, root = sec()) => [...root.querySelectorAll('*')].filter((e) => vis(e) && e.textContent.trim() === text && ![...e.children].some((c) => c.textContent.trim() === text));
const visibleButtons = (pred) => [...scope().querySelectorAll('button')].filter((b) => vis(b) && pred(b));
// 결과 영역 안에서 화면 오른쪽(clientWidth)을 넘는 보이는 요소 수 — 툴바 등 영역 밖 넘침과 구분합니다
const secOverflow = () => { const w = document.documentElement.clientWidth; const r = sec().getBoundingClientRect(); return { secRight: Math.round(r.right), clientWidth: w, over: [...sec().querySelectorAll('*')].filter((e) => vis(e) && e.getBoundingClientRect().right > w + 0.5).length }; };
// 화면 오른쪽(clientWidth)을 넘는 보이는 요소 중 가장 바깥 것들 — 넘침 원인 기록용
const offenders = () => { const w = document.documentElement.clientWidth; const over = [...document.body.querySelectorAll('*')].filter((e) => vis(e) && e.getBoundingClientRect().right > w + 0.5); return over.filter((e) => !over.includes(e.parentElement)).slice(0, 8).map((e) => { const r = e.getBoundingClientRect(); return { tag: e.tagName.toLowerCase(), cls: (e.getAttribute('class') ?? '').slice(0, 70), text: e.textContent.trim().slice(0, 30), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) }; }); };
// 뷰포트 안에 온전히 보이는지(입력란처럼 내부 스크롤이 있는 요소용)
const inView = (el) => { if (!vis(el)) return { ok: false, why: 'hidden' }; const r = el.getBoundingClientRect(); return { ok: r.left >= -0.5 && r.right <= innerWidth + 0.5, left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), top: Math.round(r.top) }; };
// 툴바 도구 — 기간 버튼(그룹 라벨로 찾음), 실적 분석 서브탭, 검색 입력, 등록 버튼
const tools = (periodLabel, addLabel) => {
  const grp = [...scope().querySelectorAll('[role=group]')].find((g) => g.getAttribute('aria-label') === periodLabel);
  const search = scope().querySelector('input[type=search]');
  return {
    period: grp ? [...grp.querySelectorAll('button')].map((b) => ({ t: b.textContent.trim(), pressed: b.getAttribute('aria-pressed'), ...readable(b) })) : [],
    tabs: [...scope().querySelectorAll('[role=tab]')].map((b) => ({ t: b.textContent.trim(), selected: b.getAttribute('aria-selected'), ...readable(b) })),
    search: search ? inView(search) : null,
    add: visibleButtons((b) => b.textContent.trim() === addLabel).map((b) => ({ t: b.textContent.trim(), ...readable(b) })),
  };
};
const overflow = () => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth, bodyScroll: document.body.scrollWidth });
const dupIds = () => { const m = {}; document.querySelectorAll('[id]').forEach((e) => (m[e.id] = (m[e.id] ?? 0) + 1)); return Object.entries(m).filter(([, n]) => n > 1).map(([k]) => k); };
const dialogTitle = () => { const d = document.querySelector('[role=dialog]'); if (!d) return null; const id = d.getAttribute('aria-labelledby'); return (id && document.getElementById(id)?.textContent.trim()) || d.textContent.trim().slice(0, 40); };
// 메뉴 버튼 측정: 크기·위치 + 글자가 버튼 안에 다 들어가는지(말줄임·넘침·가려짐 없음)
const menuBox = (el) => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const range = document.createRange(); range.selectNodeContents(el); const tr = range.getBoundingClientRect();
  const textFits = el.scrollWidth <= el.clientWidth + 1 && tr.left >= r.left - 0.5 && tr.right <= r.right + 0.5 && tr.top >= r.top - 0.5 && tr.bottom <= r.bottom + 0.5;
  return { t: el.textContent.trim(), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height), ok: readable(el).ok && textFits, textFits };
};
const mainNav = () => document.querySelector('header nav');
const navBtns = () => [...(mainNav()?.querySelectorAll('button') ?? [])];
const langBtns = () => ['Bahasa Indonesia', '한국어'].map((l) => document.querySelector('header button[aria-label="' + l + '"]'));
const tablistOf = (label) => [...document.querySelectorAll('[role=tablist]')].find((x) => x.getAttribute('aria-label') === label);
// 지점·차량 집계(data-breakdown-group) 행 — 라벨·건수·수량·수령액(글자에서 숫자만)과 수령액이 잘리지 않고 보이는지
const numOf = (el, col) => Number((el?.querySelector('[data-col=' + col + ']')?.textContent ?? '').replace(/[^\d]/g, ''));
const bdGroup = (g) => [...document.querySelectorAll('[data-breakdown-group="' + g + '"] [data-key]')].filter(vis).map((li) => ({ key: li.dataset.key, label: li.querySelector('[data-col=label]')?.textContent.trim(), count: numOf(li, 'count'), qty: numOf(li, 'qty'), received: numOf(li, 'received'), ok: readable(li.querySelector('[data-col=received]')).ok && readable(li.querySelector('[data-col=label]')).ok }));
const setSelect = (sel, v) => { const s = document.querySelector(sel); if (!s) return null; s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); return s.value; };
const visibleRows = () => [...scope().querySelectorAll('[data-row-id]')].filter(vis);
const unitOf = (id) => { const e = [...document.querySelectorAll('[data-row-id="' + id + '"] [data-col=unit]')].find(vis); return e ? { text: e.textContent.trim(), ...readable(e) } : null; };
const totalReceivedText = () => [...document.querySelectorAll('[data-total=received]')].find(vis)?.textContent.trim() ?? null;
const headerBox = () => { const h = document.querySelector('header'); const r = h.getBoundingClientRect(); return { top: Math.round(r.top), h: Math.round(r.height), bottom: Math.round(r.bottom), position: getComputedStyle(h).position }; };
`
async function evaluate(expr) {
  const res = await send('Runtime.evaluate', {
    expression: `(async () => { ${HELPERS}\n return (${expr}); })()`,
    awaitPromise: true,
    returnByValue: true,
  })
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description ?? res.exceptionDetails.text)
  return res.result.value
}
async function waitFor(expr, timeout = 3000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    if (await evaluate(expr).catch(() => false)) return true
    await sleep(100)
  }
  return false
}
async function viewport(width, height) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: width < 800 ? 2 : 1, mobile: width < 800 })
  await send('Emulation.setTouchEmulationEnabled', { enabled: width < 800 })
}
async function open(query = '', lang = 'id') {
  await send('Page.navigate', { url: BASE })
  await waitFor(`document.readyState === 'complete'`)
  await evaluate(`(localStorage.setItem('mobilpress-data-v1', ${JSON.stringify(JSON.stringify(FIXTURE))}), localStorage.setItem('mobilpress-lang', '${lang}'), localStorage.removeItem('mobilpress-mock-persona'), true)`)
  await send('Page.navigate', { url: BASE + query })
  // 고정 데이터가 실제로 그려질 때까지(로딩 상자 없음 + 결과 영역에 금액 표시)
  const ready = await waitFor(`document.readyState === 'complete' && !document.querySelector('main [role=status].py-14') && /Rp \\d/.test(sec().textContent)`, 10000)
  if (!ready) throw new Error(`화면 준비 실패: ${query}`)
  await sleep(250)
}
async function shot(name) {
  const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(data, 'base64'))
}
async function pressEnter() {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 })
}
async function pressKey(key, code, vk) {
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk })
}
const pressTab = () => pressKey('Tab', 'Tab', 9)
const pressArrowRight = () => pressKey('ArrowRight', 'ArrowRight', 39)
const pressHome = () => pressKey('Home', 'Home', 36)
async function pressEscape() {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
}

// ── 판정 ─────────────────────────────────────────────────────
const results = []
function check(name, ok, measured) {
  results.push({ name, ok: !!ok, measured })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${JSON.stringify(measured)}`)
}
const noOverflow = (o) => o.scrollWidth <= o.clientWidth && o.bodyScroll <= o.clientWidth

async function mobileInstallations(width, height, label) {
  await viewport(width, height)
  await open()
  const o = await evaluate('overflow()')
  check(`${label} Laporan Kerja: 페이지 가로 넘침 없음`, noOverflow(o), noOverflow(o) ? o : { ...o, offenders: await evaluate('offenders()') })
  if (width < 390) {
    const so = await evaluate('secOverflow()')
    check(`${label} Laporan Kerja: 결과 영역 가로 넘침 없음`, so.over === 0 && so.secRight <= so.clientWidth, so)
  }
  const firstDate = await evaluate(`readable(byText('2026-11-20'))`)
  check(`${label} Laporan Kerja: 첫 건 날짜 보임`, firstDate.ok, firstDate)
  const name = await evaluate(`(() => { const e = byText(${JSON.stringify(LONG)}); return { ...readable(e), lines: e ? Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight || 20)) : 0 }; })()`)
  check(`${label} Laporan Kerja: 긴 무공백 고객명이 잘리지 않고 줄바꿈`, name.ok && name.lines >= 2, name)
  const qty = await evaluate(`readable(byText('8 pcs'))`)
  check(`${label} Laporan Kerja: 수량 보임`, qty.ok, qty)
  const amt = await evaluate(`readable(byText(${JSON.stringify(idr(1234567890))}))`)
  check(`${label} Laporan Kerja: 수령액 전체 수치 보임`, amt.ok, amt)
  const total = await evaluate(`readable(byText(${JSON.stringify(idr(totalReceived))}))`)
  check(`${label} Laporan Kerja: 합계 수령액 보임`, total.ok, { ...total, value: idr(totalReceived) })
  const totalQ = await evaluate(`readable(byText(${JSON.stringify(`${fmt(totalQty)} pcs`)}))`)
  check(`${label} Laporan Kerja: 합계 수량 보임`, totalQ.ok, totalQ)
  const actions = await evaluate(`({
    report: visibleButtons((b) => (b.getAttribute('aria-label') ?? '').startsWith('Buka laporan (2)')).map((b) => readable(b)),
    del: visibleButtons((b) => (b.getAttribute('aria-label') ?? '').startsWith('Hapus: 2026-11-20')).map((b) => readable(b)),
  })`)
  check(`${label} Laporan Kerja: 보고서·삭제 버튼이 화면 안에 보임`, actions.report.length === 1 && actions.report[0].ok && actions.del.length === 1 && actions.del[0].ok, actions)
  const ids = await evaluate('dupIds()')
  check(`${label} Laporan Kerja: 중복 id 없음`, ids.length === 0, ids)
  return o
}

// 320 툴바: 세 화면 각각 넘침 없음 + 도구가 숨지 않고 화면 안에 보임 + 실제로 작동
const L = {
  id: { period: 'Periode', all: 'Semua', thisMonth: 'Bulan ini', add: 'Tambah Pemasangan', customer: 'Pendapatan per Customer', month: 'Pendapatan Bulanan' },
  ko: { period: '기간', all: '전체', thisMonth: '이번 달', add: '장착 등록', customer: '고객별 매출', month: '월별 매출' },
}
const clickPeriod = (lang, label) => evaluate(`(() => { const g = [...scope().querySelectorAll('[role=group]')].find((x) => x.getAttribute('aria-label') === ${JSON.stringify(L[lang].period)}); const b = g && [...g.querySelectorAll('button')].find((x) => x.textContent.trim() === ${JSON.stringify(label)}); b?.click(); return !!b; })()`)
const pressedOf = (lang, label) => evaluate(`(() => { const g = [...scope().querySelectorAll('[role=group]')].find((x) => x.getAttribute('aria-label') === ${JSON.stringify(L[lang].period)}); return [...(g?.querySelectorAll('button') ?? [])].find((x) => x.textContent.trim() === ${JSON.stringify(label)})?.getAttribute('aria-pressed') ?? null; })()`)
async function tools320(lang) {
  const l = L[lang]
  const tag = `320 ${lang.toUpperCase()}`
  await viewport(320, 700)
  for (const [q, name] of [['', 'Laporan Kerja'], ['?tab=revenue', '고객별'], ['?tab=revenue&sub=month', '월별']]) {
    await open(q, lang)
    const o = await evaluate('overflow()')
    check(`${tag} ${name}: document scrollWidth ≤ 320`, noOverflow(o) && o.clientWidth === 320, noOverflow(o) ? o : { ...o, offenders: await evaluate('offenders()') })
    const tb = await evaluate(`tools(${JSON.stringify(l.period)}, ${JSON.stringify(l.add)})`)
    const periodOk = tb.period.length === 4 && tb.period.every((b) => b.ok) && tb.period.some((b) => b.t === l.thisMonth)
    if (q === '') {
      check(`${tag} ${name}: 기간 4개·검색·등록이 화면 안에 보임`, periodOk && tb.search?.ok && tb.search.width >= 160 && tb.add.length === 1 && tb.add[0].ok, tb)
      // 기간: 이번 달 → 11월만, 다시 전체
      await clickPeriod(lang, l.thisMonth)
      await sleep(250)
      const pm = await evaluate(`({ nov: allByText('2026-11-20').length, oct: allByText('2026-10-28').length, o: overflow() })`)
      check(`${tag} ${name}: 기간(${l.thisMonth}) 선택·반영, 넘침 없음`, (await pressedOf(lang, l.thisMonth)) === 'true' && pm.nov === 1 && pm.oct === 0 && noOverflow(pm.o), pm)
      await clickPeriod(lang, l.all)
      await sleep(250)
      // 검색
      await evaluate(`(() => { const i = scope().querySelector('input[type=search]'); i.focus(); i.value = 'Beta'; i.dispatchEvent(new Event('input')); return true; })()`)
      await sleep(250)
      const s = await evaluate(`({ beta: allByText('CV Beta Logistik').length, alpha: allByText('PT Alpha Mining').length, focused: document.activeElement?.type === 'search' })`)
      check(`${tag} ${name}: 검색(Beta) → 4건`, s.beta === 4 && s.alpha === 0 && s.focused, s)
      await evaluate(`(() => { const i = scope().querySelector('input[type=search]'); i.value = ''; i.dispatchEvent(new Event('input')); return true; })()`)
      await sleep(200)
      // 등록 팝업 열고 닫기
      await evaluate(`visibleButtons((b) => b.textContent.trim() === ${JSON.stringify(l.add)})[0]?.click(), true`)
      const opened = await waitFor(`!!document.querySelector('[role=dialog]')`)
      await shot(`320-${lang}-installations-add`)
      await pressEscape()
      const closed = await waitFor(`!document.querySelector('[role=dialog]')`)
      check(`${tag} ${name}: 등록 → 팝업 열림, Escape 로 닫힘`, opened && closed, { opened, closed, title: opened ? null : await evaluate('dialogTitle()') })
      await shot(`320-${lang}-installations`)
    } else {
      const want = q.includes('month') ? l.month : l.customer
      const other = q.includes('month') ? l.customer : l.month
      const tabsOk = tb.tabs.length === 2 && tb.tabs.every((b) => b.ok) && tb.tabs.find((b) => b.t === want)?.selected === 'true'
      check(`${tag} ${name}: 서브탭 2개·기간 4개가 화면 안에 보임`, tabsOk && periodOk && !tb.search && tb.add.length === 0, tb)
      if (q.includes('month')) {
        // 월별은 기간 필터를 숨기지 않고 비활성 + 사유(note) — 버튼과 사유가 화면 안에 보이는지
        const d = await evaluate(`(() => { const g = [...scope().querySelectorAll('[role=group]')].find((x) => x.getAttribute('aria-label') === ${JSON.stringify(l.period)}); const n = g && document.getElementById(g.getAttribute('aria-describedby')); return { disabled: [...(g?.querySelectorAll('button') ?? [])].every((b) => b.disabled), note: n ? { text: n.textContent.trim().slice(0, 40), ...inView(n) } : null }; })()`)
        check(`${tag} ${name}: 기간 버튼 비활성 + 사유 문구 화면 안`, d.disabled && d.note?.ok, d)
        await shot(`320-${lang}-revenue-month`)
      } else {
        await clickPeriod(lang, l.thisMonth)
        await sleep(250)
        const pm = await evaluate(`({ nov: readable(byText(${JSON.stringify(idr(novReceived))})), o: overflow() })`)
        check(`${tag} ${name}: 기간(${l.thisMonth}) 선택·반영, 넘침 없음`, (await pressedOf(lang, l.thisMonth)) === 'true' && pm.nov.ok && noOverflow(pm.o), pm)
        await shot(`320-${lang}-revenue-customer-thismonth`)
        await clickPeriod(lang, l.all)
        await sleep(200)
      }
      await evaluate(`[...scope().querySelectorAll('[role=tab]')].find((b) => b.textContent.trim() === ${JSON.stringify(other)})?.click(), true`)
      await sleep(250)
      const sw = await evaluate(`({ sel: [...scope().querySelectorAll('[role=tab]')].find((b) => b.getAttribute('aria-selected') === 'true')?.textContent.trim(), o: overflow() })`)
      check(`${tag} ${name}: 서브탭 → ${other} 전환, 넘침 없음`, sw.sel === other && noOverflow(sw.o), sw)
    }
  }
}

// 툴바 도구 위치 기록(390 · 1440 의 배치가 바뀌지 않았는지 전후 비교용 — 판정 아님)
async function layout(label) {
  for (const [q, name] of [['', 'installations'], ['?tab=revenue', 'customer'], ['?tab=revenue&sub=month', 'month']]) {
    await open(q)
    const g = await evaluate(`(() => { const tb = tools('Periode', 'Tambah Pemasangan'); const p = (x) => x && x.ok !== undefined ? [x.left, x.top ?? null, x.width] : null; const top = (sel) => { const e = sel(); return e ? Math.round(e.getBoundingClientRect().top) : null; }; return { period: tb.period.map((b) => [b.left, b.width]), periodTop: top(() => [...scope().querySelectorAll('[role=group]')].find((x) => x.getAttribute('aria-label') === 'Periode')), tabs: tb.tabs.map((b) => [b.left, b.width]), search: p(tb.search), add: tb.add.map((b) => [b.left, b.width]), addTop: top(() => visibleButtons((b) => b.textContent.trim() === 'Tambah Pemasangan')[0]) }; })()`)
    console.log(`LAYOUT ${label} ${name} ${JSON.stringify(g)}`)
  }
}

// 모바일 내부 메뉴(sm 미만): 상단 주 메뉴 2열 격자(앞 4개는 2×2, 행 우선 순서), ID/KO·실적 분석·운영자료 하위 메뉴 44×44 이상,
// 라벨 잘림·가로 넘침 없음, 상태 변경(키보드 Enter)과 포커스 유지, Tab 이동 순서 = 화면 순서, 상단 높이 상한.
const MENU = {
  id: { nav: ['Laporan Kerja', 'Analisis Kinerja', 'Anggaran', 'Data Operasional'], revenue: 'Analisis Kinerja', ops: 'Data Operasional', other: 'ko' },
  ko: { nav: ['장착 실적', '실적 분석', '예산 집행', '운영자료'], revenue: '실적 분석', ops: '운영자료', other: 'id' },
}
const MIN_TARGET = 44
const big = (b) => !!b && b.w >= MIN_TARGET && b.h >= MIN_TARGET
async function mobileMenus(width, height, lang) {
  const m = MENU[lang]
  const tag = `${width} ${lang.toUpperCase()} 메뉴`
  await viewport(width, height)
  await open('', lang)
  const o = await evaluate('overflow()')
  check(`${tag}: document scrollWidth ≤ ${width}`, noOverflow(o) && o.clientWidth === width, noOverflow(o) ? o : { ...o, offenders: await evaluate('offenders()') })

  // 상단 주 메뉴 — 크기·라벨
  const nav = await evaluate('navBtns().map(menuBox)')
  check(`${tag}: 주 메뉴 순서·라벨(${m.nav.join('/')})`, m.nav.every((t, i) => nav[i]?.t === t), nav.map((b) => b.t))
  check(`${tag}: 주 메뉴 각 ${MIN_TARGET}×${MIN_TARGET} 이상, 라벨 잘림·가려짐 없음`, nav.length >= 4 && nav.every((b) => big(b) && b.ok), nav)
  // 2×2(행 우선): [0][1] / [2][3], 나머지(관리자 메뉴)도 같은 두 열에 이어서
  const [a, b, c, d] = nav
  const grid = nav.length >= 4 && Math.abs(a.top - b.top) <= 1 && Math.abs(c.top - d.top) <= 1 && c.top >= a.bottom && b.left > a.left &&
    Math.abs(a.left - c.left) <= 1 && Math.abs(b.left - d.left) <= 1 &&
    nav.slice(4).every((x, i) => Math.abs(x.left - (i % 2 ? b.left : a.left)) <= 1 && x.top >= c.bottom) &&
    new Set(nav.map((x) => x.left)).size === 2
  const rows = [...new Set(nav.map((x) => x.top))].length
  check(`${tag}: 주 메뉴 2열 격자, 앞 4개 2×2 행 우선(열 2·줄 ${Math.ceil(nav.length / 2)})`, grid && rows === Math.ceil(nav.length / 2), { rows, cols: new Set(nav.map((x) => x.left)).size, pos: nav.map((x) => [x.t, x.left, x.top]) })

  // ID/KO
  const langs = await evaluate('langBtns().map(menuBox)')
  check(`${tag}: ID/KO 각 ${MIN_TARGET}×${MIN_TARGET} 이상, 화면 안`, langs.length === 2 && langs.every((x) => big(x) && x.ok), langs)

  // 상단 높이 상한: 위 1줄(로고·ID/KO·로그아웃) + 메뉴 줄 수 × (44 + 간격)
  const navRows = Math.ceil(nav.length / 2)
  const hb = await evaluate('headerBox()')
  const limit = 66 + navRows * 48
  check(`${tag}: 상단 높이 ≤ ${limit}px (메뉴 ${navRows}줄)`, hb.h <= limit, hb)
  await shot(`menu-${width}-${lang}-header`)

  // Tab 이동 순서: 주 메뉴 앞→뒤(화면의 행 우선 순서와 같음) → ID → KO
  await evaluate('(navBtns()[0].focus(), true)')
  const order = [await evaluate(`document.activeElement?.textContent.trim()`)]
  for (let i = 0; i < nav.length + 1; i++) {
    await pressTab()
    order.push(await evaluate(`document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent.trim()`))
  }
  const wantOrder = [...nav.map((x) => x.t), 'Bahasa Indonesia', '한국어']
  check(`${tag}: Tab 순서 = 주 메뉴(행 우선) → ID → KO`, JSON.stringify(order) === JSON.stringify(wantOrder), order)

  // 주 메뉴 상태 변경(키보드 Enter) — 실적 분석, 포커스 유지
  await evaluate('(navBtns()[1].focus(), true)')
  await pressEnter()
  await waitFor(`!!tablistOf(${JSON.stringify(m.revenue)})`)
  await sleep(200)
  const rv = await evaluate(`({ cur: navBtns().map((x) => x.getAttribute('aria-current')), focus: document.activeElement === navBtns()[1], url: location.search, o: overflow() })`)
  check(`${tag}: Enter → ${m.revenue} 선택(aria-current·URL), 포커스 유지`, rv.cur[1] === 'page' && rv.cur.filter(Boolean).length === 1 && rv.focus && rv.url.includes('tab=revenue') && noOverflow(rv.o), rv)
  // 실적 분석 서브탭
  const rt = await evaluate(`[...tablistOf(${JSON.stringify(m.revenue)}).querySelectorAll('[role=tab]')].map(menuBox)`)
  check(`${tag}: 실적 분석 서브탭 2개 각 ${MIN_TARGET}×${MIN_TARGET} 이상, 잘림 없음`, rt.length === 2 && rt.every((x) => big(x) && x.ok), rt)
  await evaluate(`([...tablistOf(${JSON.stringify(m.revenue)}).querySelectorAll('[role=tab]')].find((x) => x.getAttribute('aria-selected') === 'true').focus(), true)`)
  await pressArrowRight()
  await sleep(250)
  const rs = await evaluate(`(() => { const tabs = [...tablistOf(${JSON.stringify(m.revenue)}).querySelectorAll('[role=tab]')]; return { sel: tabs.findIndex((x) => x.getAttribute('aria-selected') === 'true'), focus: tabs.indexOf(document.activeElement), url: location.search, o: overflow() }; })()`)
  check(`${tag}: 서브탭 → 방향키로 월별 선택·포커스 이동`, rs.sel === 1 && rs.focus === 1 && rs.url.includes('sub=month') && noOverflow(rs.o), rs)
  await shot(`menu-${width}-${lang}-revenue`)
  await pressHome()
  await sleep(150)

  // 운영자료 하위 메뉴
  await evaluate('(navBtns()[3].focus(), true)')
  await pressEnter()
  const opsReady = await waitFor(`!!tablistOf(${JSON.stringify(m.ops)})`, 5000)
  await sleep(250)
  const op = await evaluate(`({ focus: document.activeElement === navBtns()[3], cur: navBtns()[3].getAttribute('aria-current'), tabs: [...tablistOf(${JSON.stringify(m.ops)}).querySelectorAll('[role=tab]')].map(menuBox), o: overflow() })`)
  check(`${tag}: Enter → ${m.ops} 선택, 포커스 유지, 넘침 없음`, opsReady && op.cur === 'page' && op.focus && noOverflow(op.o), { ready: opsReady, cur: op.cur, focus: op.focus, o: op.o, offenders: noOverflow(op.o) ? undefined : await evaluate('offenders()') })
  check(`${tag}: 운영자료 하위 메뉴 각 ${MIN_TARGET}×${MIN_TARGET} 이상, 잘림 없음`, op.tabs.length >= 2 && op.tabs.every((x) => big(x) && x.ok), op.tabs)
  await evaluate(`([...tablistOf(${JSON.stringify(m.ops)}).querySelectorAll('[role=tab]')].find((x) => x.getAttribute('aria-selected') === 'true').focus(), true)`)
  await pressHome()
  await sleep(150)
  await pressArrowRight()
  await sleep(250)
  const os = await evaluate(`(() => { const tabs = [...tablistOf(${JSON.stringify(m.ops)}).querySelectorAll('[role=tab]')]; return { sel: tabs.findIndex((x) => x.getAttribute('aria-selected') === 'true'), focus: tabs.indexOf(document.activeElement), o: overflow() }; })()`)
  check(`${tag}: 운영자료 하위 메뉴 → 방향키로 둘째 선택·포커스 이동`, os.sel === 1 && os.focus === 1 && noOverflow(os.o), os)
  await shot(`menu-${width}-${lang}-operations`)
  await pressHome()
  await sleep(150)

  // 언어 전환(키보드 Enter) — 상태·라벨 변경, 포커스 유지, 다시 원래 언어로
  const otherLabel = m.other === 'ko' ? '한국어' : 'Bahasa Indonesia'
  const selfLabel = m.other === 'ko' ? 'Bahasa Indonesia' : '한국어'
  await evaluate(`(document.querySelector('header button[aria-label="${otherLabel}"]').focus(), true)`)
  await pressEnter()
  await sleep(250)
  const lg = await evaluate(`({ pressed: document.querySelector('header button[aria-label="${otherLabel}"]').getAttribute('aria-pressed'), focus: document.activeElement?.getAttribute('aria-label'), nav0: navBtns()[0].textContent.trim(), navOk: navBtns().map(menuBox).every((x) => x.ok && x.w >= ${MIN_TARGET} && x.h >= ${MIN_TARGET}), o: overflow() })`)
  check(`${tag}: ${m.other.toUpperCase()} 전환(aria-pressed·라벨), 포커스 유지, 메뉴 잘림·넘침 없음`, lg.pressed === 'true' && lg.focus === otherLabel && lg.nav0 === MENU[m.other].nav[0] && lg.navOk && noOverflow(lg.o), lg)
  await evaluate(`(document.querySelector('header button[aria-label="${selfLabel}"]').focus(), true)`)
  await pressEnter()
  await sleep(250)
  const back = await evaluate(`({ pressed: document.querySelector('header button[aria-label="${selfLabel}"]').getAttribute('aria-pressed'), focus: document.activeElement?.getAttribute('aria-label'), nav0: navBtns()[0].textContent.trim() })`)
  check(`${tag}: ${lang.toUpperCase()} 복귀, 포커스 유지`, back.pressed === 'true' && back.focus === selfLabel && back.nav0 === m.nav[0], back)
}

// PC(1440) 상단·하위 메뉴 회귀 — 1de017c 에서 잰 위치·크기와 정확히 같아야 합니다([left, top, width, height] / 서브탭 [left, width, height]).
// (mock 은 관리자 권한이라 주 메뉴 6개이며, 기존 PC 에서도 마지막 메뉴가 둘째 줄로 내려갑니다 — 그 배치까지 그대로 둡니다.)
const PC_BASE = {
  nav: [[431, 4, 120, 32], [555, 4, 126, 32], [685, 4, 87, 32], [777, 4, 139, 32], [920, 4, 90, 32], [640, 40, 160, 32]],
  langs: [[1250, 32, 28], [1284, 33, 28]],
  header: 57,
  revenue: [[144, 213, 36], [365, 173, 36]],
  ops: [[144, 85, 61, 32], [213, 85, 70, 32], [290, 85, 82, 32], [380, 85, 62, 32], [450, 85, 107, 32], [566, 85, 130, 32]],
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
async function pcMenus() {
  await viewport(1440, 900)
  await open()
  const pc = await evaluate(`({ nav: navBtns().map(menuBox), langs: langBtns().map(menuBox), header: headerBox(), o: overflow() })`)
  const nav = pc.nav.map((x) => [x.left, x.top, x.w, x.h])
  const langs = pc.langs.map((x) => [x.left, x.w, x.h])
  check('1440 메뉴: 주 메뉴·ID/KO 위치·크기, 헤더 높이 57 기존과 같음', same(nav, PC_BASE.nav) && same(langs, PC_BASE.langs) && pc.header.h === PC_BASE.header && pc.header.position === 'sticky' && pc.nav.every((x) => x.ok) && noOverflow(pc.o), { nav, langs, header: pc.header })
  await open('?tab=revenue')
  const rt = (await evaluate(`[...tablistOf('Analisis Kinerja').querySelectorAll('[role=tab]')].map(menuBox)`)).map((x) => [x.left, x.w, x.h])
  check('1440 메뉴: 실적 분석 서브탭 위치·크기(높이 36) 기존과 같음', same(rt, PC_BASE.revenue), rt)
  await evaluate(`(navBtns()[3].click(), true)`)
  await waitFor(`!!tablistOf('Data Operasional')`, 5000)
  await sleep(250)
  const ot = (await evaluate(`[...tablistOf('Data Operasional').querySelectorAll('[role=tab]')].map(menuBox)`)).map((x) => [x.left, x.top, x.w, x.h])
  check('1440 메뉴: 운영자료 하위 메뉴 위치·크기(높이 32) 기존과 같음', same(ot, PC_BASE.ops), ot)
  await shot('menu-1440-operations')
}

// 지점·거점·서비스 차량 — 목록 표시·필터·집계 분해·등록 폼(차량 선택 → 지점 자동)·저장
const BV = {
  id: { unassigned: 'Belum ditentukan', branch: 'Cabang', vehicle: 'Kendaraan' },
  ko: { unassigned: '미배정', branch: '지점', vehicle: '차량' },
}
const sum = (rows, k) => rows.reduce((s, r) => s + r[k], 0)
async function breakdownSums(tag, expect) {
  const g = await evaluate(`({ branch: bdGroup('branch'), vehicle: bdGroup('vehicle') })`)
  for (const name of ['branch', 'vehicle']) {
    const rows = g[name]
    const ok = rows.length > 0 && rows.every((r) => r.ok) && sum(rows, 'received') === expect.received && sum(rows, 'qty') === expect.qty && sum(rows, 'count') === expect.count
    check(`${tag}: ${name === 'branch' ? '지점' : '차량'}별 합계(건수·수량·수령액)의 합 = 전체 합계`, ok, { rows, expect })
  }
  return g
}
async function branchVehicleMobile(width, height, lang) {
  const tag = `${width} ${lang.toUpperCase()} 지점·차량`
  const l = BV[lang]
  await viewport(width, height)
  await open('', lang)
  const o = await evaluate('overflow()')
  check(`${tag}: 가로 넘침 없음`, noOverflow(o) && o.clientWidth === width, noOverflow(o) ? o : { ...o, offenders: await evaluate('offenders()') })
  const f = await evaluate(`['#filter-branch', '#filter-vehicle'].map((sel) => { const e = document.querySelector(sel); const r = e ? inView(e) : null; return r ? { sel, ...r, h: Math.round(e.getBoundingClientRect().height), label: e.labels?.[0]?.textContent.trim() ?? null } : { sel, ok: false }; })`)
  check(`${tag}: 지점·차량 필터가 화면 안, 높이 ${MIN_TARGET}px 이상, 라벨(${l.branch}/${l.vehicle})`, f.every((x) => x.ok && x.h >= MIN_TARGET) && f[0].label === l.branch && f[1].label === l.vehicle, f)
  const u = await evaluate(`({ i01: unitOf('i01'), i05: unitOf('i05') })`)
  check(`${tag}: 카드에 지점·거점·차량 표시, 미배정 표시(${l.unassigned})`, u.i01?.ok && u.i01.text === 'JBD · KRG · MP01' && u.i05?.ok && u.i05.text === l.unassigned, u)
  const g = await breakdownSums(tag, { received: totalReceived, qty: totalQty, count: FIXTURE.installations.length })
  const none = g.branch.find((r) => r.key === '__none__')
  check(`${tag}: 지점 집계에 미배정 ${unassignedCount}건 행`, none?.label === l.unassigned && none.count === unassignedCount, none)
  await shot(`bv-${width}-${lang}-installations`)
  await evaluate(`setSelect('#filter-branch', 'SRG')`)
  await sleep(250)
  const fs = await evaluate(`({ rows: visibleRows().map((e) => e.dataset.rowId), total: totalReceivedText(), branch: bdGroup('branch'), o: overflow() })`)
  check(`${tag}: 지점 필터(SRG) → ${srg.length}건, 합계 ${idr(srgReceived)}, 넘침 없음`, fs.rows.length === srg.length && fs.total === idr(srgReceived) && fs.branch.length === 1 && fs.branch[0].received === srgReceived && noOverflow(fs.o), fs)
  await shot(`bv-${width}-${lang}-filter-srg`)
}
async function branchVehiclePc() {
  const tag = '1440 지점·차량'
  await viewport(1440, 900)
  await open()
  const u = await evaluate(`({ i01: unitOf('i01'), i05: unitOf('i05'), cols: [...scope().querySelectorAll('table')].find(vis)?.querySelectorAll('thead th').length })`)
  check(`${tag}: 표에 지점·거점·차량 표시(열 수 9 유지), 미배정 표시`, u.i01?.text === 'JBD · KRG · MP01' && u.i05?.text === BV.id.unassigned && u.cols === 9, u)
  await breakdownSums(tag, { received: totalReceived, qty: totalQty, count: FIXTURE.installations.length })
  const jbd = await evaluate(`bdGroup('branch').find((r) => r.key === 'JBD')`)
  const jbdWant = FIXTURE.installations.filter((i) => i.branchCode === 'JBD').reduce((s, i) => s + i.receivedAmount, 0)
  check(`${tag}: JBD 행 수령액 = JBD 건 합`, jbd?.received === jbdWant, { jbd, want: jbdWant })
  // 필터 선택지: JKT(본사)는 지점 실적 선택지에서 제외
  const opts = await evaluate(`[...(document.querySelector('#filter-branch')?.options ?? [])].map((o) => o.value)`)
  check(`${tag}: 지점 필터 선택지 = 전체·미배정·JBD SUB SRG TKG BPN (JKT 제외)`, same(opts, ['', '__none__', 'JBD', 'SUB', 'SRG', 'TKG', 'BPN']), opts)
  await evaluate(`setSelect('#filter-branch', 'SRG')`)
  await sleep(250)
  const fs = await evaluate(`({ rows: visibleRows().map((e) => e.dataset.rowId), total: totalReceivedText(), branch: bdGroup('branch'), url: location.search })`)
  check(`${tag}: 지점 필터(SRG) → ${srg.length}건·표 합계 = 지점 집계, URL 반영`, same(fs.rows, srg.map((i) => i.id)) && fs.total === idr(srgReceived) && fs.branch.length === 1 && fs.branch[0].key === 'SRG' && fs.branch[0].received === srgReceived && fs.url.includes('branch=SRG'), fs)
  await evaluate(`setSelect('#filter-branch', '__none__')`)
  await sleep(250)
  const fn = await evaluate(`({ rows: visibleRows().length, units: visibleRows().map((e) => unitOf(e.dataset.rowId)?.text) })`)
  check(`${tag}: 지점 필터(미배정) → ${unassignedCount}건, 모두 미배정 표시`, fn.rows === unassignedCount && fn.units.every((x) => x === BV.id.unassigned), fn)
  await evaluate(`setSelect('#filter-branch', '')`)
  await evaluate(`setSelect('#filter-vehicle', 'MP01')`)
  await sleep(250)
  const fv = await evaluate(`({ rows: visibleRows().map((e) => e.dataset.rowId), vehicle: bdGroup('vehicle') })`)
  check(`${tag}: 차량 필터(MP01) → ${mp01Count}건`, fv.rows.length === mp01Count && fv.vehicle.length === 1 && fv.vehicle[0].key === 'MP01', fv)
  await evaluate(`setSelect('#filter-vehicle', '')`)
  await sleep(200)
  await shot('bv-1440-installations')

  // 상세(수정) 팝업에 저장된 지점·거점·차량이 선택돼 있는지
  await evaluate(`[...document.querySelectorAll('[data-row-id="i01"] button')].find(vis)?.click(), true`)
  await waitFor(`!!document.querySelector('[role=dialog] #vehicleCode')`)
  const det = await evaluate(`({ b: document.querySelector('#branchCode')?.value, s: document.querySelector('#siteCode')?.value, v: document.querySelector('#vehicleCode')?.value })`)
  check(`${tag}: 상세 팝업에 JBD·KRG·MP01 선택돼 있음`, det.b === 'JBD' && det.s === 'KRG' && det.v === 'MP01', det)
  await pressEscape()
  await waitFor(`!document.querySelector('[role=dialog]')`)

  // 등록: 차량 선택 → 지점(·거점) 자동, 지점을 바꾸면 맞지 않는 차량은 해제, 저장 값 확인
  await evaluate(`visibleButtons((b) => b.textContent.trim() === 'Tambah Pemasangan')[0]?.click(), true`)
  await waitFor(`!!document.querySelector('[role=dialog] #vehicleCode')`)
  const formOpts = await evaluate(`({ branch: [...(document.querySelector('#branchCode')?.options ?? [])].map((o) => o.value), site: [...(document.querySelector('#siteCode')?.options ?? [])].map((o) => o.value), vehicle: [...(document.querySelector('#vehicleCode')?.options ?? [])].map((o) => o.value) })`)
  check(`${tag}: 등록 폼 선택지(지점 JKT 제외, 거점 KRG, 차량 MP01·MP02)`, same(formOpts.branch, ['', 'JBD', 'SUB', 'SRG', 'TKG', 'BPN']) && same(formOpts.site, ['', 'KRG']) && same(formOpts.vehicle, ['', 'MP01', 'MP02']), formOpts)
  await evaluate(`setSelect('#vehicleCode', 'MP02')`)
  await sleep(100)
  await evaluate(`setSelect('#branchCode', 'SUB')`)
  await sleep(100)
  const cleared = await evaluate(`({ b: document.querySelector('#branchCode')?.value, v: document.querySelector('#vehicleCode')?.value })`)
  check(`${tag}: 지점을 바꾸면 다른 지점 차량은 해제`, cleared.b === 'SUB' && cleared.v === '', cleared)
  await evaluate(`setSelect('#vehicleCode', 'MP01')`)
  await sleep(100)
  const auto = await evaluate(`({ b: document.querySelector('#branchCode')?.value, s: document.querySelector('#siteCode')?.value })`)
  check(`${tag}: 차량(MP01) 선택 → 지점 JBD·거점 KRG 자동`, auto.b === 'JBD' && auto.s === 'KRG', auto)
  await evaluate(`(() => { const i = document.querySelector('#customerName'); if (!i) return false; i.value = 'PT Gamma Uji'; i.dispatchEvent(new Event('input')); document.querySelector('[role=dialog] form').requestSubmit(); return true; })()`)
  const closed = await waitFor(`!document.querySelector('[role=dialog]')`, 5000)
  await sleep(300)
  const saved = await evaluate(`(() => { const d = JSON.parse(localStorage.getItem('mobilpress-data-v1')); const r = d.installations.find((x) => x.customerName === 'PT Gamma Uji'); return r ? { id: r.id, b: r.branchCode, s: r.siteCode, v: r.vehicleCode } : null; })()`)
  // 새 행은 정렬상 1페이지 밖일 수 있어 차량 필터(MP01)로 좁혀서 목록 표시를 확인합니다.
  if (saved) {
    await evaluate(`setSelect('#filter-vehicle', 'MP01')`)
    await waitFor(`!!unitOf(${JSON.stringify(saved.id)})`)
  }
  const shown = saved ? await evaluate(`unitOf(${JSON.stringify(saved.id)})`) : null
  check(`${tag}: 차량 선택 저장 → branchCode JBD · siteCode KRG · vehicleCode MP01, 목록 표시`, closed && saved?.b === 'JBD' && saved.s === 'KRG' && saved.v === 'MP01' && shown?.text === 'JBD · KRG · MP01', { closed, saved, shown })
  if (!closed) await pressEscape()
}

// ── 역할 × 지점 범위 (카드 mp-smg-03) ─────────────────────────────
// mock 은 로그인이 없으므로 localStorage 'mobilpress-mock-persona' = { role, branchCode } 로 계정을 흉내 냅니다.
// 값이 없으면 지금까지처럼 admin·전 지점(위 기존 테스트 전부). mock API 는 이 값으로 DB RLS 와 같은 판정을 합니다.
const PERSONAS = {
  admin: { role: 'admin', branchCode: '' },
  srg: { role: 'staff', branchCode: 'SRG' },
  krg: { role: 'staff', branchCode: 'KRG' },
  free: { role: 'staff', branchCode: '' },
  user: { role: 'user', branchCode: '' },
}
// 고객 지점: c1 JBD, c2 SRG, c3 미지정(마이그레이션 전 행 흉내). 실적 i13 은 KRG 지점 계정 확인용.
const PFIX = JSON.parse(JSON.stringify(FIXTURE))
PFIX.customers[0].branchCode = 'JBD'
PFIX.customers[1].branchCode = 'SRG'
PFIX.installations.push(inst('i13', '2026-11-10', BETA, 1, 500000, unit('KRG')))
const allInst = PFIX.installations.map((i) => i.id).sort()
const ownInst = (b) => PFIX.installations.filter((i) => i.branchCode === b).map((i) => i.id).sort()
const ownCust = (b) => PFIX.customers.filter((c) => c.branchCode === b).map((c) => c.id).sort()
const WORK_BRANCHES = ['JBD', 'SUB', 'SRG', 'TKG', 'BPN']
const RULES = {
  id: { branchRequired: 'Cabang wajib dipilih sebelum menyimpan.', fillHint: 'Data lama ini belum punya cabang. Pilih cabang sebelum menyimpan.' },
  ko: { branchRequired: '지점을 선택해야 저장할 수 있습니다.', fillHint: '지점이 비어 있는 기존 실적입니다. 저장하려면 지점을 선택하세요.' },
}
async function openAs(persona, query = '', lang = 'id') {
  await send('Page.navigate', { url: BASE })
  await waitFor(`document.readyState === 'complete'`)
  await evaluate(`(localStorage.setItem('mobilpress-data-v1', ${JSON.stringify(JSON.stringify(PFIX))}), localStorage.setItem('mobilpress-lang', '${lang}'), localStorage.setItem('mobilpress-mock-persona', ${JSON.stringify(JSON.stringify(persona))}), true)`)
  await send('Page.navigate', { url: BASE + query })
  const ready = await waitFor(`document.readyState === 'complete' && !!document.querySelector('main') && !document.querySelector('main [role=status].py-14')`, 10000)
  if (!ready) throw new Error(`화면 준비 실패(persona): ${query}`)
  await sleep(400)
}
// 페이지 안에서 mock API 를 직접 호출 — 화면을 우회한 요청도 막히는지(서버 RLS 흉내) 확인용
const api = (method, p, body) => evaluate(`(async () => { const f = window.__mobilpressMock?.fetch; if (!f) return { status: -1 }; const r = await f(${JSON.stringify(p)}, { method: ${JSON.stringify(method)}, headers: { 'Content-Type': 'application/json' }, ${body ? `body: ${JSON.stringify(JSON.stringify(body))}` : ''} }); let j = null; try { j = await r.json(); } catch {} return { status: r.status, body: j }; })()`)
const instBody = (branchCode, extra = {}) => ({ ...inst('x', '2026-11-26', 'PT Uji Role', 1, 1000), branchCode, siteCode: '', vehicleCode: '', ...extra, id: undefined, createdAt: undefined, updatedAt: undefined })
const custBody = (branchCode) => ({ ...customer('x', 'PT Uji Pelanggan', 'Jawa'), branchCode, id: undefined, createdAt: undefined, updatedAt: undefined })

async function roleApiMatrix() {
  await viewport(1440, 900)
  for (const [key, persona] of Object.entries(PERSONAS)) {
    const tag = `권한 API ${key}(${persona.role}${persona.branchCode ? '·' + persona.branchCode : '·전 지점'})`
    const scoped = persona.role !== 'admin' && !!persona.branchCode
    const isStaff = persona.role !== 'user'
    await openAs(persona)
    const d = await api('GET', '/mobil-press/data')
    const ids = (d.body?.installations ?? []).map((i) => i.id).sort()
    const cids = (d.body?.customers ?? []).map((c) => c.id).sort()
    const wantI = scoped ? ownInst(persona.branchCode) : allInst
    const wantC = scoped ? ownCust(persona.branchCode) : PFIX.customers.map((c) => c.id).sort()
    check(`${tag}: 조회 — 실적 ${wantI.length}건·고객 ${wantC.length}곳만 (지점 범위)`, d.status === 200 && same(ids, wantI) && same(cids, wantC), { status: d.status, ids, cids, wantI, wantC })
    // 등록: 자기 지점(전 지점 계정은 SUB)
    const own = scoped ? persona.branchCode : 'SUB'
    const pOwn = await api('POST', '/mobil-press/installations', instBody(own))
    check(`${tag}: 실적 등록(지점 ${own}) → ${isStaff ? '허용 201' : '거부 403'}`, isStaff ? pOwn.status === 201 && pOwn.body?.branchCode === own : pOwn.status === 403, pOwn.status)
    // 등록: 다른 지점 / 지점 없음
    const other = persona.branchCode === 'SRG' ? 'JBD' : 'SRG'
    const pOther = await api('POST', '/mobil-press/installations', instBody(other))
    const pNull = await api('POST', '/mobil-press/installations', instBody(''))
    const otherOk = scoped || !isStaff ? pOther.status === 403 : pOther.status === 201
    const nullOk = scoped || !isStaff ? pNull.status === 403 : pNull.status === 201
    check(`${tag}: 실적 등록(다른 지점 ${other}·지점 없음) → ${scoped || !isStaff ? '둘 다 거부 403' : '허용(전 지점 계정)'}`, otherOk && nullOk, { other: pOther.status, none: pNull.status })
    // 수정: 다른 지점 행(i01 JBD 또는 i02 SRG)
    const foreignRow = persona.branchCode === 'JBD' ? 'i02' : 'i01'
    const uForeign = await api('PATCH', `/mobil-press/installations/${foreignRow}`, { note: 'x' })
    check(`${tag}: 다른 지점 행(${foreignRow}) 수정 → ${scoped ? '안 보임 404' : isStaff ? '허용 200' : '거부 403'}`, scoped ? uForeign.status === 404 : isStaff ? uForeign.status === 200 : uForeign.status === 403, uForeign.status)
    if (scoped) {
      const mine = ownInst(persona.branchCode)[0]
      const uKeep = await api('PATCH', `/mobil-press/installations/${mine}`, { note: 'keep' })
      const uMove = await api('PATCH', `/mobil-press/installations/${mine}`, { branchCode: other })
      const after = await api('GET', '/mobil-press/data')
      const row = (after.body?.installations ?? []).find((i) => i.id === mine)
      check(`${tag}: 자기 지점 행(${mine}) 수정 허용 200, 다른 지점(${other})으로 이동은 거부 403·값 유지`, uKeep.status === 200 && uMove.status === 403 && row?.branchCode === persona.branchCode, { keep: uKeep.status, move: uMove.status, branch: row?.branchCode })
    }
    // 삭제: admin 만
    const victim = scoped ? ownInst(persona.branchCode)[0] : 'i05'
    const del = await api('DELETE', `/mobil-press/installations/${victim}`)
    const afterDel = await api('GET', '/mobil-press/data')
    const still = (afterDel.body?.installations ?? []).some((i) => i.id === victim)
    check(`${tag}: 실적 삭제(${victim}) → ${persona.role === 'admin' ? '허용' : '거부 403·행 유지'}`, persona.role === 'admin' ? del.status === 200 && !still : del.status === 403 && still, { status: del.status, still })
    // 고객: 등록(자기·다른 지점), 다른 지점 고객 수정
    const cOwn = await api('POST', '/mobil-press/customers', custBody(own))
    const cOther = await api('POST', '/mobil-press/customers', custBody(other))
    const cForeign = await api('PATCH', `/mobil-press/customers/${persona.branchCode === 'JBD' ? 'c2' : 'c1'}`, { insight: 'x' })
    const cOk = !isStaff
      ? cOwn.status === 403 && cOther.status === 403 && cForeign.status === 403
      : scoped
        ? cOwn.status === 201 && cOther.status === 403 && cForeign.status === 404
        : cOwn.status === 201 && cOther.status === 201 && cForeign.status === 200
    check(`${tag}: 고객 등록(자기/다른 지점)·다른 지점 고객 수정`, cOk, { own: cOwn.status, other: cOther.status, foreignPatch: cForeign.status })
    // 예산: 전 지점 공유 — staff 이상이면 지점과 무관하게 등록
    const b = await api('POST', '/mobil-press/budget_entries', { entryDate: '2026-11-26', category: 'x', item: 'x', amount: 1, note: '' })
    check(`${tag}: 예산 등록(전 지점 공유) → ${isStaff ? '허용 201' : '거부 403'}`, isStaff ? b.status === 201 : b.status === 403, b.status)
    // 변경 이력·회원 목록: admin 만
    const audit = await api('GET', '/mobil-press/audit-logs')
    const members = await api('GET', '/mobil-press/members')
    const adm = persona.role === 'admin'
    check(`${tag}: 변경 이력·회원 목록 → ${adm ? '보임' : '0건'}`, audit.status === 200 && members.status === 200 && (adm ? audit.body.length > 0 && members.body.length > 0 && members.body.every((m) => 'branchCode' in m) : audit.body.length === 0 && members.body.length === 0), { audit: audit.body?.length, members: members.body?.length })
    const mp = await api('PATCH', '/mobil-press/members/mock-user-2', { role: 'staff', branchCode: 'SRG' })
    check(`${tag}: 회원 지점 지정(PATCH) → ${adm ? '허용·branchCode SRG' : '거부 403'}`, adm ? mp.status === 200 && mp.body?.branchCode === 'SRG' && mp.body?.role === 'staff' : mp.status === 403, { status: mp.status, body: mp.body })
    if (adm) {
      const self = await api('PATCH', '/mobil-press/members/mock-user-1', { role: 'admin', branchCode: 'SRG' })
      const clear = await api('PATCH', '/mobil-press/members/mock-user-2', { role: 'staff', branchCode: '' })
      check(`${tag}: 본인 계정 지점 변경 거부 403, 지점 비우기('' → 전 지점) 허용`, self.status === 403 && clear.status === 200 && clear.body?.branchCode === '', { self: self.status, clear: clear.status, body: clear.body })
    }
  }
}

const formState = () => evaluate(`(() => { const b = document.querySelector('[role=dialog] #branchCode'); const d = document.querySelector('[role=dialog] #distributor'); const v = document.querySelector('[role=dialog] #vehicleCode'); return b ? { branch: b.value, disabled: b.disabled, options: [...b.options].map((o) => o.value), vehicles: v ? [...v.options].map((o) => o.value) : null, distributor: d?.value, distRequired: !!d?.required, workers: [...document.querySelectorAll('[role=dialog] [data-worker]')].map((x) => x.dataset.worker) } : null; })()`)
const alertText = () => evaluate(`[...document.querySelectorAll('[role=dialog] [role=alert]')].filter(vis).map((e) => ({ text: e.textContent.trim(), ...readable(e) }))`)
const submitForm = (customerName, distributor) => evaluate(`(() => { const set = (sel, v) => { const i = document.querySelector(sel); if (!i) return; i.value = v; i.dispatchEvent(new Event('input')); }; set('#customerName', ${JSON.stringify(customerName)}); ${distributor === undefined ? '' : `set('#distributor', ${JSON.stringify(distributor)});`} const f = document.querySelector('[role=dialog] form'); if (!f) return null; f.requestSubmit(); return f.checkValidity(); })()`)
const storedRow = (name) => evaluate(`(() => { const d = JSON.parse(localStorage.getItem('mobilpress-data-v1')); const r = d.installations.find((x) => x.customerName === ${JSON.stringify(name)}); return r ? { b: r.branchCode, dist: r.distributor } : null; })()`)
const openAdd = async (lang = 'id') => {
  await evaluate(`visibleButtons((b) => b.textContent.trim() === ${JSON.stringify(lang === 'ko' ? '장착 등록' : 'Tambah Pemasangan')})[0]?.click(), true`)
  return waitFor(`!!document.querySelector('[role=dialog] #branchCode')`)
}
const uiOf = () => evaluate(`({ rows: visibleRows().map((e) => e.dataset.rowId).sort(), filter: !!document.querySelector('#filter-branch'), vehicleFilter: !!document.querySelector('#filter-vehicle'), add: visibleButtons((b) => ['Tambah Pemasangan', '장착 등록'].includes(b.textContent.trim())).length, tabs: navBtns().map((b) => b.textContent.trim()), o: overflow() })`)

async function roleUiMatrix() {
  await viewport(1440, 900)
  // admin — 지점 필터 보임, 지점 선택 필수(비우면 저장 불가·ID 문구), 요청고객 기본값 유지
  await openAs(PERSONAS.admin, '')
  let u = await uiOf()
  check('권한 화면 admin: 전 지점 실적·지점 필터·등록 버튼·로그/회원 탭', u.filter && u.add === 1 && u.tabs.length === 6 && noOverflow(u.o), u)
  await openAdd()
  let f = await formState()
  check('권한 화면 admin: 등록 폼 지점 선택 가능(JKT 제외), 요청고객 기본값 PT. Total Tire Bank', f && !f.disabled && same(f.options, ['', ...WORK_BRANCHES]) && f.branch === '' && f.distributor === 'PT. Total Tire Bank', f)
  await submitForm('PT Admin Tanpa Cabang')
  await sleep(300)
  let al = await alertText()
  check(`권한 화면 admin: 지점 비우고 저장 → 저장 안 됨, 오류 문구(ID "${RULES.id.branchRequired}")`, !!(await evaluate(`!!document.querySelector('[role=dialog]')`)) && !(await storedRow('PT Admin Tanpa Cabang')) && al.some((a) => a.text === RULES.id.branchRequired && a.ok), al)
  await evaluate(`setSelect('#branchCode', 'TKG')`)
  await submitForm('PT Admin Tanpa Cabang')
  await waitFor(`!document.querySelector('[role=dialog]')`, 5000)
  await sleep(300)
  let row = await storedRow('PT Admin Tanpa Cabang')
  check('권한 화면 admin: 지점(TKG) 고르면 저장', row?.b === 'TKG', row)
  // 기존 미배정 행(i05) 수정 — 안내 문구, 지점 없이는 저장 불가
  await evaluate(`[...document.querySelectorAll('[data-row-id="i05"] button')].find(vis)?.click(), true`)
  await waitFor(`!!document.querySelector('[role=dialog] #branchCode')`)
  const hint = await evaluate(`[...document.querySelectorAll('[role=dialog] [data-hint=branch-fill]')].filter(vis).map((e) => e.textContent.trim())`)
  await evaluate(`document.querySelector('[role=dialog] form')?.requestSubmit(), true`)
  await sleep(300)
  const stillOpen = await evaluate(`!!document.querySelector('[role=dialog]')`)
  const i05 = await evaluate(`JSON.parse(localStorage.getItem('mobilpress-data-v1')).installations.find((x) => x.id === 'i05')?.branchCode ?? null`)
  check('권한 화면 admin: 미배정 기존 행 수정 → 지점 채우기 안내, 지점 없이는 저장 안 됨(행은 그대로 미배정)', same(hint, [RULES.id.fillHint]) && stillOpen && i05 === null, { hint, stillOpen, i05 })
  await pressEscape()
  await waitFor(`!document.querySelector('[role=dialog]')`)

  // SRG staff — 자기 지점만 보임, 지점 필터 없음, 지점 고정, 요청고객 빈 값+필수, 작업자 = workersFor('SRG')
  await openAs(PERSONAS.srg, '')
  u = await uiOf()
  check('권한 화면 SRG staff: 실적은 SRG(i02·i07)만, 지점 필터 숨김, 등록 버튼 보임, 로그/회원 탭 없음', same(u.rows, ownInst('SRG')) && !u.filter && u.vehicleFilter && u.add === 1 && u.tabs.length === 4 && noOverflow(u.o), u)
  await openAdd()
  f = await formState()
  check('권한 화면 SRG staff: 등록 폼 지점 SRG 고정(선택 불가), 차량은 SRG 차량만, 요청고객 빈 값·필수, 작업자 = 지점 목록', f && f.disabled && f.branch === 'SRG' && same(f.options, ['SRG']) && same(f.vehicles, ['', 'MP02']) && f.distributor === '' && f.distRequired && same(f.workers, ['Firman', 'Harun', 'Arun']), f)
  const valid = await submitForm('PT Semarang Uji')
  await sleep(300)
  check('권한 화면 SRG staff: 요청고객 비우면 저장 안 됨(필수)', valid === false && !(await storedRow('PT Semarang Uji')), { valid })
  await submitForm('PT Semarang Uji', 'PT Distributor Semarang')
  await waitFor(`!document.querySelector('[role=dialog]')`, 5000)
  await sleep(300)
  row = await storedRow('PT Semarang Uji')
  check('권한 화면 SRG staff: 저장 → 지점 SRG·요청고객 입력값', row?.b === 'SRG' && row.dist === 'PT Distributor Semarang', row)
  // URL 로 지점 필터를 넣어도 무시(admin 전용)
  await openAs(PERSONAS.srg, '?branch=JBD')
  u = await uiOf()
  check('권한 화면 SRG staff: URL ?branch=JBD 는 무시, SRG 실적 그대로', same(u.rows, ownInst('SRG')) && !u.filter, u)

  // KRG staff — 자기 지점(KRG) 고정
  await openAs(PERSONAS.krg)
  u = await uiOf()
  check('권한 화면 KRG staff: 실적은 KRG(i13)만, 지점 필터 숨김', same(u.rows, ownInst('KRG')) && !u.filter, u)
  await openAdd()
  f = await formState()
  check('권한 화면 KRG staff: 등록 폼 지점 KRG 고정, 요청고객 빈 값·필수', f && f.disabled && f.branch === 'KRG' && same(f.options, ['KRG']) && f.distributor === '' && f.distRequired, f)
  await pressEscape()

  // 지점 미지정 staff — 전 지점 보임, 지점 필터 보임(카드 mp-smg-04 추가 결정: 지점 미지정 계정 모두), 지점 선택 필수, 요청고객 기본값 유지
  await openAs(PERSONAS.free, '')
  u = await uiOf()
  check('권한 화면 지점 미지정 staff: 지점 필터 보임(지점 미지정 계정), 등록 버튼, 로그/회원 탭 없음', u.filter && u.add === 1 && u.tabs.length === 4 && noOverflow(u.o), u)
  await evaluate(`setSelect('#filter-branch', 'SRG')`)
  await sleep(200)
  u = await uiOf()
  check('권한 화면 지점 미지정 staff: 지점 필터 SRG → SRG 실적(i02·i07)만', same(u.rows, ownInst('SRG')), u.rows)
  await openAs(PERSONAS.free, '?branch=SRG')
  u = await uiOf()
  check('권한 화면 지점 미지정 staff: URL ?branch=SRG 적용', same(u.rows, ownInst('SRG')), u.rows)
  await openAs(PERSONAS.free, '')
  await openAdd()
  f = await formState()
  check('권한 화면 지점 미지정 staff: 지점 선택 가능·필수, 요청고객 기본값 유지', f && !f.disabled && same(f.options, ['', ...WORK_BRANCHES]) && f.distributor === 'PT. Total Tire Bank', f)
  await submitForm('PT Bebas Uji')
  await sleep(300)
  al = await alertText()
  check('권한 화면 지점 미지정 staff: 지점 비우고 저장 → 저장 안 됨, 오류 문구', !(await storedRow('PT Bebas Uji')) && al.some((a) => a.text === RULES.id.branchRequired), al)
  await pressEscape()

  // user — 조회만
  await openAs(PERSONAS.user)
  u = await uiOf()
  check('권한 화면 user(지점 미지정): 지점 필터 보임, 등록 버튼·로그/회원 탭 없음', u.add === 0 && u.filter && u.tabs.length === 4 && noOverflow(u.o), u)
  for (const [w, h] of [[320, 700], [390, 844]]) {
    await viewport(w, h)
    await openAs(PERSONAS.free, '', 'ko')
    const fb = await evaluate(`(() => { const s = document.querySelector('#filter-branch'); return s ? { ...readable(s), h: Math.round(s.getBoundingClientRect().height) } : null; })()`)
    const o = await evaluate('overflow()')
    check(`권한 화면 ${w} 지점 미지정 staff: 지점 필터 보임·높이 ${MIN_TARGET}px 이상·넘침 없음`, fb?.ok && fb.h >= MIN_TARGET && noOverflow(o), { fb, o })
  }
  await viewport(1440, 900)

  // KO 문구 + 모바일 320·390 넘침
  for (const [w, h] of [[320, 700], [390, 844]]) {
    await viewport(w, h)
    await openAs(PERSONAS.free, '', 'ko')
    await openAdd('ko')
    await submitForm('PT KO Uji')
    await sleep(300)
    al = await alertText()
    const o = await evaluate('overflow()')
    check(`권한 화면 ${w} KO 지점 미지정 staff: 오류 문구(KO "${RULES.ko.branchRequired}") 화면 안, 가로 넘침 없음`, al.some((a) => a.text === RULES.ko.branchRequired && a.ok) && noOverflow(o), { al, o })
    await pressEscape()
    await openAs(PERSONAS.srg, '', 'id')
    u = await uiOf()
    await openAdd()
    f = await formState()
    const o2 = await evaluate('overflow()')
    check(`권한 화면 ${w} SRG staff: SRG 실적만·지점 고정 폼, 가로 넘침 없음`, same(u.rows.filter((x) => x), ownInst('SRG')) && f?.branch === 'SRG' && f.disabled && noOverflow(u.o) && noOverflow(o2), { rows: u.rows, f, o: u.o, o2 })
    await pressEscape()
  }
}

async function memberBranchUi() {
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    await viewport(w, h)
    await openAs(PERSONAS.admin, '?tab=members')
    await waitFor(`!!document.querySelector('[data-member-branch]')`, 5000)
    const m = await evaluate(`(() => { const s = [...document.querySelectorAll('[data-member-branch]')]; return { n: s.length, options: s[0] ? [...s[0].options].map((o) => o.value) : [], h: s[0] ? Math.round(s[0].getBoundingClientRect().height) : 0, header: [...document.querySelectorAll('main thead th')].map((x) => x.textContent.trim()), o: overflow() }; })()`)
    check(`권한 회원관리 ${w}: 행마다 지점 선택(미지정 + 지점 5개, JKT·KRG 없음), 지점 열, 가로 넘침 없음${w < 800 ? `, 높이 ${MIN_TARGET}px 이상` : ''}`, m.n === 4 && same(m.options, ['', ...WORK_BRANCHES]) && !m.options.includes('JKT') && !m.options.includes('KRG') && m.header.includes('Cabang') && noOverflow(m.o) && (w > 800 || m.h >= MIN_TARGET), m)
  }
  await viewport(1440, 900)
  await evaluate(`(window.confirm = () => true, setSelect('[data-member-branch="mock-user-2"]', 'SRG'))`)
  await sleep(400)
  const after = await api('GET', '/mobil-press/members')
  const firman = after.body?.find((x) => x.userId === 'mock-user-2')
  check('권한 회원관리: Firman 지점을 SRG 로 지정 → 저장(PATCH role+branchCode)', firman?.branchCode === 'SRG' && firman.role === 'staff', firman)
  await evaluate(`[...document.querySelectorAll('main button')].find((b) => vis(b) && ['Tambah Akun', '계정 등록'].some((t) => b.textContent.trim().includes(t)))?.click(), true`)
  await waitFor(`!!document.querySelector('[role=dialog] #memberBranch')`)
  const mf = await evaluate(`[...(document.querySelector('[role=dialog] #memberBranch')?.options ?? [])].map((o) => o.value)`)
  check('권한 회원관리: 계정 등록 폼 지점 선택지 = 미지정(빈 값 = 전 지점) + JBD SUB SRG TKG BPN, JKT·KRG 없음', same(mf, ['', ...WORK_BRANCHES]) && !mf.includes('JKT') && !mf.includes('KRG'), mf)
  await pressEscape()

  // 카드 mp-smg-04b: 이미 JKT·KRG 가 저장된 계정 — 현재 값은 유지(선택된 채로 보임), 새로 고를 수는 없음, 경고 문구(ID·KO)
  const WARN = {
    id: 'Cabang tersimpan bukan cabang kerja (pusat/gudang). Pilih salah satu dari JBD·SUB·SRG·TKG·BPN atau kosongkan.',
    ko: '저장된 지점이 실적 지점이 아닙니다(본사·거점). JBD·SUB·SRG·TKG·BPN 중에서 고르거나 비워 두세요.',
  }
  // mock 회원 목록은 메모리에만 있어 새로고침하면 초기화 → 페이지 안에서 PATCH 한 뒤 다른 탭 → 회원관리 탭으로 다시 들어가 목록을 새로 읽습니다.
  const reenterMembers = async () => {
    await evaluate(`[...document.querySelectorAll('header nav button')].find((b) => ['Laporan Kerja', '장착 실적'].includes(b.textContent.trim()))?.click(), true`)
    await sleep(300)
    await evaluate(`[...document.querySelectorAll('header nav button')].find((b) => ['Manajemen Anggota', '회원관리'].includes(b.textContent.trim()))?.click(), true`)
    await waitFor(`!!document.querySelector('[data-member-branch="mock-user-2"]')`, 5000)
    await sleep(300)
  }
  for (const lng of ['id', 'ko']) {
    await viewport(1440, 900)
    await openAs(PERSONAS.admin, '?tab=members', lng)
    await waitFor(`!!document.querySelector('[data-member-branch="mock-user-2"]')`, 5000)
    for (const code of ['KRG', 'JKT']) {
      const set = await api('PATCH', '/mobil-press/members/mock-user-2', { role: 'staff', branchCode: code })
      await reenterMembers()
      for (const [w, h] of [[1440, 900], [390, 844], [320, 700]]) {
        await viewport(w, h)
        await sleep(200)
        const r = await evaluate(`(() => { const s = document.querySelector('[data-member-branch="mock-user-2"]'); const other = document.querySelector('[data-member-branch]:not([data-member-branch="mock-user-2"])'); const warn = document.querySelector('[data-member-branch-warn="mock-user-2"]'); return { value: s?.value, opts: [...(s?.options ?? [])].map((o) => ({ v: o.value, d: o.disabled })), otherOpts: other ? [...other.options].map((o) => o.value) : [], warn: warn ? { text: warn.textContent.trim(), ...readable(warn) } : null, o: overflow() }; })()`)
        const legacy = r.opts.find((x) => x.v === code)
        const selectable = r.opts.filter((x) => !x.d).map((x) => x.v)
        check(`권한 회원관리 ${w} ${lng.toUpperCase()}: ${code} 저장 계정 → 현재 값 ${code} 유지(선택 불가 표시), 선택 가능 = 미지정+5개, 다른 행엔 ${code} 없음, 경고 문구, 넘침 없음`, set.status === 200 && r.value === code && legacy?.d === true && same(selectable, ['', ...WORK_BRANCHES]) && same(r.otherOpts, ['', ...WORK_BRANCHES]) && r.warn?.text === WARN[lng] && r.warn.ok && noOverflow(r.o), r)
      }
    }
  }
  await viewport(1440, 900)
  await evaluate(`(window.confirm = () => true, setSelect('[data-member-branch="mock-user-2"]', 'SRG'))`)
  await sleep(400)
  const fixed = (await api('GET', '/mobil-press/members')).body?.find((x) => x.userId === 'mock-user-2')
  const gone = await evaluate(`({ opts: [...(document.querySelector('[data-member-branch="mock-user-2"]')?.options ?? [])].map((o) => o.value), warn: !!document.querySelector('[data-member-branch-warn="mock-user-2"]') })`)
  check('권한 회원관리: JKT 저장 계정을 SRG 로 바꾸면 저장되고 JKT 선택지·경고가 사라짐', fixed?.branchCode === 'SRG' && same(gone.opts, ['', ...WORK_BRANCHES]) && !gone.warn, { fixed, gone })
}

// 정적 점검 — SQL(문법 개요·정책 대상·역할 조건), Code.gs, branches.ts ↔ DB 값
function staticChecks() {
  const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '')
  const strip = (sql) => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n')
  // 1) branches.ts 상수 = 카드 2 SQL·schema.sql 의 insert 값
  const ts = read('src/lib/branches.ts')
  const tsBranches = [...ts.matchAll(/\{\s*code:\s*'(\w+)',\s*nameKo:\s*'([^']*)',\s*nameId:\s*'([^']*)',\s*kind:\s*'(\w+)'/g)].map((m) => m.slice(1).join('|'))
  const tsVehicles = [...ts.matchAll(/\{\s*code:\s*'(MP\d+)',\s*branchCode:\s*'(\w+)',\s*siteCode:\s*'(\w*)',\s*label:\s*'([^']*)'/g)].map((m) => m.slice(1).join('|'))
  const sqlRows = (sql) => ({
    branches: [...sql.matchAll(/\('(\w+)',\s*'([^']*)',\s*'([^']*)',\s*'(branch|site|hq)'\)/g)].map((m) => m.slice(1).map((x) => x.trim()).join('|')),
    vehicles: [...sql.matchAll(/\('(MP\d+)',\s*'(\w+)',\s*(?:'(\w*)'|null),\s*'([^']*)'\)/g)].map((m) => [m[1], m[2], m[3] ?? '', m[4]].join('|')),
  })
  const card2 = sqlRows(read('sql/2026-11-27_branch_vehicle.sql'))
  const schemaRows = sqlRows(read('db/schema.sql'))
  check('정적: branches.ts 지점·차량 상수 = 카드 2 SQL·db/schema.sql insert 값', tsBranches.length === 7 && tsVehicles.length === 2 && same(tsBranches, card2.branches) && same(tsBranches, schemaRows.branches) && same(tsVehicles, card2.vehicles) && same(tsVehicles, schemaRows.vehicles), { tsBranches, card2, schemaRows, tsVehicles })

  // 2) 새 SQL 파일
  const raw = read('sql/2026-11-27_branch_scope.sql')
  const sql = strip(raw).toLowerCase().replace(/\s+/g, ' ')
  const stmts = sql.split(/;(?![^$]*\$\$)/).map((x) => x.trim()).filter(Boolean)
  const has = (re) => re.test(sql)
  const parensOk = stmts.every((st) => [...st].reduce((n, c) => (n < 0 ? n : n + (c === '(' ? 1 : c === ')' ? -1 : 0)), 0) === 0)
  check('정적 SQL: 파일 있음, begin/commit 1쌍, 문장마다 괄호 짝', !!raw && (sql.match(/\bbegin;/g) ?? []).length === 1 && (sql.match(/\bcommit;/g) ?? []).length === 1 && parensOk, { exists: !!raw, statements: stmts.length, parensOk })
  check('정적 SQL: user_roles.branch_code text null FK(branches)', has(/alter table public\.user_roles add column if not exists branch_code text references public\.branches ?\(code\)/), null)
  const fn = sql.match(/create or replace function public\.can_access_branch\(b text\)[^$]*\$\$(.*?)\$\$/)
  check('정적 SQL: can_access_branch(b) security definer·search_path 고정, admin·지점 미지정 전체, 아니면 본인 지점', !!fn && /security definer/.test(sql.slice(sql.indexOf('can_access_branch'), sql.indexOf('can_access_branch') + 400)) && /set search_path = public/.test(sql) && /is_admin\(\)/.test(fn[1]) && /branch_code is null/.test(fn[1]) && /branch_code = b/.test(fn[1]) && /auth\.user_id\(\)/.test(fn[1]), fn?.[1])
  for (const t of ['installations', 'customers']) {
    const sel = has(new RegExp(`create policy ${t}_select on public\\.${t} for select to authenticated using \\(public\\.can_access_branch\\(branch_code\\)\\)`))
    const ins = has(new RegExp(`create policy ${t}_insert on public\\.${t} for insert to authenticated with check \\(public\\.is_staff\\(\\) and public\\.can_access_branch\\(branch_code\\)\\)`))
    const upd = has(new RegExp(`create policy ${t}_update on public\\.${t} for update to authenticated using \\(public\\.is_staff\\(\\) and public\\.can_access_branch\\(branch_code\\)\\) with check \\(public\\.is_staff\\(\\) and public\\.can_access_branch\\(branch_code\\)\\)`))
    const del = has(new RegExp(`create policy ${t}_delete on public\\.${t} for delete to authenticated using \\(public\\.is_admin\\(\\)\\)`))
    check(`정적 SQL: ${t} 정책 — select can_access_branch / insert·update is_staff AND can_access_branch(USING·WITH CHECK) / delete is_admin`, sel && ins && upd && del, { sel, ins, upd, del })
  }
  check('정적 SQL: customers.branch_code FK + 기존 고객 JBD 백필(UPDATE 는 이 1문장뿐)', has(/alter table public\.customers add column if not exists branch_code text references public\.branches ?\(code\)/) && has(/update public\.customers set branch_code = 'jbd' where branch_code is null/) && (sql.match(/\bupdate public\./g) ?? []).length === 1, null)
  check('정적 SQL: audit_logs 조회 is_admin() 전용', has(/create policy audit_logs_select on public\.audit_logs for select to authenticated using \(public\.is_admin\(\)\)/), null)
  const view = sql.match(/create view public\.user_accounts as (.*?)(;|$)/)
  check('정적 SQL: user_accounts 뷰 재생성 — branch_code 포함, is_admin() 게이트, select 권한 재부여', !!view && /branch_code/.test(view[1]) && /where public\.is_admin\(\)/.test(view[1]) && has(/grant select on public\.user_accounts to authenticated/), view?.[1]?.slice(0, 200))
  const rls = ['branches', 'vehicles'].every((t) => has(new RegExp(`alter table public\\.${t} enable row level security`)) && has(new RegExp(`create policy ${t}_select on public\\.${t} for select to authenticated using \\(true\\)`)) && has(new RegExp(`create policy ${t}_write_admin on public\\.${t} for all to authenticated using \\(public\\.is_admin\\(\\)\\) with check \\(public\\.is_admin\\(\\)\\)`)))
  check('정적 SQL: branches·vehicles RLS 활성 + authenticated 읽기(using true) + 쓰기 admin 만', rls, null)
  check('정적 SQL: budget_entries 정책은 건드리지 않음', !/budget_entries/.test(sql), null)
  const drops = stmts.filter((st) => /^drop /.test(st))
  check('정적 SQL: 본문 DELETE 없음, DROP 은 정책 재생성·뷰 재생성용(drop policy/view if exists)만', !/\bdelete from\b/.test(sql) && drops.every((d) => /^drop (policy if exists \w+ on public\.\w+|view if exists public\.user_accounts)$/.test(d)), drops)
  check('정적 SQL: 되돌리기 SQL 주석 포함', /되돌리기/.test(raw) && /-- *drop function if exists public\.can_access_branch/.test(raw.toLowerCase()), null)
  // 3) schema.sql 반영
  const sch = strip(read('db/schema.sql')).toLowerCase().replace(/\s+/g, ' ')
  check('정적 schema.sql: can_access_branch·customers/user_roles branch_code·audit_logs is_admin·branches RLS 반영', /function public\.can_access_branch\(b text\)/.test(sch) && /using \(public\.can_access_branch\(branch_code\)\)/.test(sch) && /audit_logs_select on public\.audit_logs for select to authenticated using \(public\.is_admin\(\)\)/.test(sch) && /alter table public\.branches enable row level security/.test(sch) && /user_roles[^;]*branch_code text references public\.branches/.test(sch), null)
  // 4) Apps Script — 본인 user_id 필터, REQUIRE_ROLE_CHECK 값 유지
  const gs = read('apps-script/Code.gs')
  const rr = gs.slice(gs.indexOf('function requireRole_'), gs.indexOf('function requireRole_') + 1500)
  check('정적 Code.gs: requireRole_ 가 user_id=eq.<jwt sub> 로 필터, REQUIRE_ROLE_CHECK = false 유지', /user_id=eq\.'\s*\+\s*encodeURIComponent\(/.test(rr) && (/\.sub\b/.test(rr) || (/jwtSub_\(authToken\)/.test(rr) && /payload\.sub\b/.test(gs))) && /(?:var|const|let) REQUIRE_ROLE_CHECK = false;/.test(gs), rr.slice(0, 300))
  // 5) 문서
  const roles = read('docs/ROLES.md')
  check('정적 ROLES.md: 역할 × 지점 범위 × 동작 매트릭스 표', /\|\s*역할\s*\|\s*지점 범위\s*\|/.test(roles), null)

  // 6) 카드 mp-smg-04 — 수금 SQL·할인율 점검 SQL·schema.sql·ROLES.md
  const colRaw = read('sql/2026-11-27_collection.sql')
  const col = strip(colRaw).toLowerCase().replace(/\s+/g, ' ')
  const colStmts = col.split(/;(?![^$]*\$\$)/).map((x) => x.trim()).filter(Boolean)
  const colParens = colStmts.every((st) => [...st].reduce((n, c) => (n < 0 ? n : n + (c === '(' ? 1 : c === ')' ? -1 : 0)), 0) === 0)
  check('정적 SQL 카드4: collection.sql 있음, begin/commit 1쌍, 문장마다 괄호 짝', !!colRaw && (col.match(/\bbegin;/g) ?? []).length === 1 && (col.match(/\bcommit;/g) ?? []).length === 1 && colParens, { exists: !!colRaw, statements: colStmts.length, colParens })
  const colDefs = {
    collected_amount: /add column collected_amount bigint not null default 0/,
    collected_date: /add column collected_date date( null)?[ ,;]/,
    payment_status: /add column payment_status text not null default 'unpaid' check \(payment_status in \('unpaid', 'partial', 'paid', 'waived'\)\)/,
    adjust_reason: /add column adjust_reason text not null default ''/,
  }
  const colHits = Object.fromEntries(Object.entries(colDefs).map(([k, re]) => [k, re.test(col)]))
  check('정적 SQL 카드4: 4개 열 정의(collected_amount bigint not null default 0 · collected_date date null · payment_status 4값 check default unpaid · adjust_reason text not null default \'\')', Object.values(colHits).every(Boolean), colHits)
  const colUpdates = col.match(/\bupdate public\.\w+/g) ?? []
  check('정적 SQL 카드4: 백필 UPDATE 1문장 — payment_status = paid, collected_amount = received_amount (열을 새로 만든 경우에만)', colUpdates.length === 1 && /update public\.installations set payment_status = 'paid', collected_amount = received_amount/.test(col) && /if not exists \(select 1 from information_schema\.columns/.test(col), colUpdates)
  check('정적 SQL 카드4: 본문에 DELETE·DROP·received_amount/discount_rate 변경 없음, 되돌리기 주석 포함', !/\bdelete from\b/.test(col) && !/\bdrop\b/.test(col) && !/set [^;]*\b(received_amount|discount_rate) =/.test(col) && /되돌리기/.test(colRaw) && /-- *alter table public\.installations/.test(colRaw.toLowerCase()) && /-- *drop column if exists payment_status/.test(colRaw.toLowerCase()), null)
  const dcRaw = read('sql/2026-11-27_discount_check.sql')
  const dc = strip(dcRaw).toLowerCase().replace(/\s+/g, ' ')
  const dcStmts = dc.split(';').map((x) => x.trim()).filter(Boolean)
  check('정적 SQL 카드4: discount_check.sql 은 SELECT 만(쓰기·DDL 없음), 할인율·서비스비·출장비·수령액·계산식·차이', !!dcRaw && dcStmts.length > 0 && dcStmts.every((st) => /^(select|with)\b/.test(st)) && !/\b(insert|update|delete|alter|drop|create|truncate|grant|revoke|begin|commit)\b/.test(dc) && ['discount_rate', 'service_fee', 'mobilization_fee', 'received_amount', '(100 - discount_rate)'].every((k) => dc.includes(k)), dcStmts.map((x) => x.slice(0, 60)))
  const sch4 = strip(read('db/schema.sql')).toLowerCase().replace(/\s+/g, ' ')
  check('정적 schema.sql 카드4: installations 수금 4열(create table + add column if not exists) 반영', ['collected_amount bigint not null default 0', 'collected_date date', "payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'partial', 'paid', 'waived'))", "adjust_reason text not null default ''"].every((k) => sch4.split(k).length >= 3), null)
  const seedSql = read('db/seed.sql').toLowerCase()
  check('정적 seed.sql 카드4: 시드 실적 수금 완료·수금액 = 수령액', /payment_status/.test(seedSql) && /collected_amount/.test(seedSql), null)
  check('정적 ROLES.md 카드4: 계정 담당 지점은 JBD·SUB·SRG·TKG·BPN 중에서만, JKT·KRG 지정 금지 / 지점 필터는 지점 미지정 계정 모두', /JBD·SUB·SRG·TKG·BPN/.test(roles) && /JKT·KRG[^\n]*금지/.test(roles) && /지점 미지정[^\n]*지점 필터|지점 필터[^\n]*지점 미지정/.test(roles), null)
}

// ── 수금·할인율·취소 제외 (카드 mp-smg-04) ─────────────────────────
// 할인율 계산식 = 서비스비 × (100 − 할인율)/100 + 출장비, 할인율 0~100 정수 검증, 수금 필드(수금액·차이·상태·사유),
// 취소 건 합계 제외(목록엔 유지) + '목록 N건 · 합계 대상 M건', 시드 3행 값 유지, 모바일 수금 상태 표시.
const C4 = {
  id: {
    discountRange: 'Diskon harus bilangan bulat 0–100.',
    reasonRequired: 'Jumlah dibayar berbeda dari tagihan. Isi alasan selisih sebelum menyimpan.',
    pay: { unpaid: 'Belum dibayar', partial: 'Dibayar sebagian', paid: 'Lunas', waived: 'Dibebaskan' },
    split: (n, m, c) => `Daftar ${n} item · dihitung ${m} item (${c} batal tidak dihitung)`,
    cancelled: 'Batal · tidak dihitung',
  },
  ko: {
    discountRange: '할인율은 0~100 사이 정수로 입력하세요.',
    reasonRequired: '수금액이 청구액과 다릅니다. 차이 사유를 입력해야 저장할 수 있습니다.',
    pay: { unpaid: '미수', partial: '부분 수금', paid: '수금 완료', waived: '면제' },
    split: (n, m, c) => `목록 ${n}건 · 합계 대상 ${m}건 (취소 ${c}건 제외)`,
    cancelled: '취소 · 합계 제외',
  },
}
const fill = (sel, v) => evaluate(`(() => { const i = document.querySelector('[role=dialog] ${sel}'); if (!i) return false; i.value = ${JSON.stringify(String(v))}; i.dispatchEvent(new Event(i.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); return true; })()`)
const fieldVal = (sel) => evaluate(`document.querySelector('[role=dialog] ${sel}')?.value ?? null`)
const fieldDigits = (sel) => evaluate(`Number((document.querySelector('[role=dialog] ${sel}')?.value ?? '').replace(/[^0-9]/g, ''))`)
const rowByName = (name) => evaluate(`(() => { const d = JSON.parse(localStorage.getItem('mobilpress-data-v1')); return d.installations.find((x) => x.customerName === ${JSON.stringify(name)}) ?? null; })()`)
const dialogOpen = () => evaluate(`!!document.querySelector('[role=dialog]')`)
async function openWith(data, query = '', lang = 'id', persona = null) {
  await send('Page.navigate', { url: BASE })
  await waitFor(`document.readyState === 'complete'`)
  await evaluate(`(localStorage.setItem('mobilpress-data-v1', ${JSON.stringify(JSON.stringify(data))}), localStorage.setItem('mobilpress-lang', '${lang}'), ${persona ? `localStorage.setItem('mobilpress-mock-persona', ${JSON.stringify(JSON.stringify(persona))})` : `localStorage.removeItem('mobilpress-mock-persona')`}, true)`)
  await send('Page.navigate', { url: BASE + query })
  const ready = await waitFor(`document.readyState === 'complete' && !!document.querySelector('main') && !document.querySelector('main [role=status].py-14')`, 10000)
  if (!ready) throw new Error(`화면 준비 실패(openWith): ${query}`)
  await sleep(400)
}
// 등록 폼 기본 입력 — 지점 SUB, 서비스비 1,000,000, 출장비 0, 할인율 0 → 청구(수령 예정) 1,000,000
async function addBase() {
  await openAdd()
  await evaluate(`setSelect('#branchCode', 'SUB')`)
  await fill('#serviceFee', '1000000')
  await fill('#mobilizationFee', '0')
  await fill('#discountRate', '0')
  await sleep(80)
}
// 취소 건이 섞인 고정 데이터: i02(SRG·11월·ALPHA·2,700,000) 취소. 수금 상태: i01 부분, i03 미수, 나머지(필드 없음)는 백필과 같이 '수금 완료'.
const CFIX = JSON.parse(JSON.stringify(FIXTURE))
CFIX.installations.find((i) => i.id === 'i02').status = 'cancelled'
Object.assign(CFIX.installations.find((i) => i.id === 'i01'), { paymentStatus: 'partial', collectedAmount: 1000000000, collectedDate: '2026-11-21', adjustReason: 'Sisa ditagih bulan depan' })
Object.assign(CFIX.installations.find((i) => i.id === 'i03'), { paymentStatus: 'unpaid', collectedAmount: 0, collectedDate: '', adjustReason: '' })
const CANCELLED = 2700000
const alphaReceived = FIXTURE.installations.filter((i) => i.customerName === ALPHA).reduce((s, i) => s + i.receivedAmount, 0)
const alphaCount = FIXTURE.installations.filter((i) => i.customerName === ALPHA).length

async function discountFormula() {
  await viewport(1440, 900)
  await open()
  await openAdd()
  const init = { status: await fieldVal('#paymentStatus'), collected: await fieldDigits('#collectedAmount') }
  check('수금 카드4 등록 폼: 새 실적 수금 상태 기본값 미수(unpaid)·수금액 0', init.status === 'unpaid' && init.collected === 0, init)
  for (const rate of [0, 30, 50, 100]) {
    for (const mob of [0, 150000]) {
      await fill('#serviceFee', '1000000')
      await fill('#mobilizationFee', String(mob))
      await fill('#discountRate', String(rate))
      await sleep(80)
      const got = await fieldDigits('#receivedAmount')
      const want = (1000000 * (100 - rate)) / 100 + mob
      check(`수금 카드4 할인율 ${rate}% · 출장비 ${mob ? fmt(mob) : '없음'}: 자동 수령 예정 = 1,000,000 × (100 − ${rate})/100 + 출장비 = ${fmt(want)}`, got === want, { got, want })
    }
  }
  await pressEscape()
  await waitFor(`!document.querySelector('[role=dialog]')`)
  // 할인율 0~100 정수 검증
  for (const bad of ['101', '-5', '30.5']) {
    const name = `PT Diskon ${bad}`
    await addBase()
    await fill('#discountRate', bad)
    await submitForm(name)
    await sleep(300)
    const al = await alertText()
    check(`수금 카드4 할인율 ${bad}: 저장 안 됨, 오류 문구(ID "${C4.id.discountRange}")`, (await dialogOpen()) && !(await rowByName(name)) && al.some((a) => a.text === C4.id.discountRange && a.ok), al)
    await pressEscape()
    await waitFor(`!document.querySelector('[role=dialog]')`)
  }
  await addBase()
  await fill('#discountRate', '30')
  await sleep(80)
  await submitForm('PT Diskon 30')
  await waitFor(`!document.querySelector('[role=dialog]')`, 5000)
  await sleep(300)
  const ok30 = await rowByName('PT Diskon 30')
  check('수금 카드4 할인율 30 저장 → discountRate 30·수령 예정 700,000', ok30?.discountRate === 30 && ok30.receivedAmount === 700000, ok30 && { discountRate: ok30.discountRate, receivedAmount: ok30.receivedAmount })
}

async function collectionForm() {
  await viewport(1440, 900)
  await open()
  const cases = [
    { key: '부족', name: 'PT Bayar Kurang', collected: 800000, want: 'partial', diff: -200000, reason: true },
    { key: '초과', name: 'PT Bayar Lebih', collected: 1200000, want: 'paid', diff: 200000, reason: true },
    { key: '일치', name: 'PT Bayar Pas', collected: 1000000, want: 'paid', diff: 0, reason: false },
    { key: '면제', name: 'PT Bayar Bebas', collected: 0, status: 'waived', want: 'waived', diff: -1000000, reason: true },
  ]
  for (const c of cases) {
    await addBase()
    if (c.status) await fill('#paymentStatus', c.status)
    await fill('#collectedAmount', String(c.collected))
    await fill('#collectedDate', '2026-11-27')
    await sleep(100)
    const st = await fieldVal('#paymentStatus')
    const diff = await evaluate(`(() => { const e = document.querySelector('[role=dialog] [data-field=collect-diff]'); return e ? { v: Number(e.dataset.diff), text: e.textContent.trim(), ...readable(e) } : null; })()`)
    check(`수금 카드4 ${c.key}: 청구 1,000,000 · 수금 ${fmt(c.collected)} → 상태 ${c.want}, 차이 ${c.diff} 자동 표시`, st === c.want && diff?.v === c.diff && diff.ok, { st, diff })
    await submitForm(c.name)
    await sleep(300)
    if (c.reason) {
      const al = await alertText()
      check(`수금 카드4 ${c.key}: 차이 ≠ 0 이면 사유 없이 저장 안 됨(문구 "${C4.id.reasonRequired}")`, (await dialogOpen()) && !(await rowByName(c.name)) && al.some((a) => a.text === C4.id.reasonRequired && a.ok), al)
      await fill('#adjustReason', `Alasan ${c.key}`)
      await submitForm(c.name)
    }
    await waitFor(`!document.querySelector('[role=dialog]')`, 5000)
    await sleep(300)
    const r = await rowByName(c.name)
    const got = r && { receivedAmount: r.receivedAmount, collectedAmount: r.collectedAmount, collectedDate: r.collectedDate, paymentStatus: r.paymentStatus, adjustReason: r.adjustReason }
    check(`수금 카드4 ${c.key}: 저장 값(수령 예정 1,000,000 · 수금 ${fmt(c.collected)} · ${c.want}${c.reason ? ' · 사유' : ''})`, !!r && r.receivedAmount === 1000000 && r.collectedAmount === c.collected && r.collectedDate === '2026-11-27' && r.paymentStatus === c.want && r.adjustReason === (c.reason ? `Alasan ${c.key}` : ''), got)
    if (await dialogOpen()) await pressEscape()
  }
  // 수동 수령액 조정 사유 — 같은 사유 칸에 기록, 기존 값(할인율 50 외 행)은 열고 저장해도 그대로
  const LEGACY = JSON.parse(JSON.stringify(FIXTURE))
  LEGACY.installations.push(inst('i20', '2026-11-25', BETA, 1, 300000, { serviceFee: 1000000, discountRate: 30, ...unit('SUB') }))
  await openWith(LEGACY)
  await evaluate(`[...document.querySelectorAll('[data-row-id="i20"] button')].find(vis)?.click(), true`)
  await waitFor(`!!document.querySelector('[role=dialog] #receivedAmount')`)
  const leg = { received: await fieldDigits('#receivedAmount'), rate: await fieldVal('#discountRate'), status: await fieldVal('#paymentStatus'), collected: await fieldDigits('#collectedAmount'), reasonField: !!(await evaluate(`!!document.querySelector('[role=dialog] #adjustReason')`)) }
  await fill('#adjustReason', 'Diskon lama 30% (rumus lama)')
  await evaluate(`document.querySelector('[role=dialog] form')?.requestSubmit(), true`)
  await waitFor(`!document.querySelector('[role=dialog]')`, 5000)
  await sleep(300)
  const saved = await evaluate(`JSON.parse(localStorage.getItem('mobilpress-data-v1')).installations.find((x) => x.id === 'i20')`)
  check('수금 카드4 기존 행(할인율 30·수령액 300,000) 열기·저장 → 수령액·할인율 그대로, 수금 완료(백필과 같음), 조정 사유 기록', leg.received === 300000 && leg.rate === '30' && leg.status === 'paid' && leg.collected === 300000 && leg.reasonField && saved?.receivedAmount === 300000 && saved.discountRate === 30 && saved.adjustReason === 'Diskon lama 30% (rumus lama)', { leg, saved: saved && { receivedAmount: saved.receivedAmount, discountRate: saved.discountRate, paymentStatus: saved.paymentStatus, adjustReason: saved.adjustReason } })
}

async function cancelledTotals() {
  const want = totalReceived - CANCELLED
  // API 요약(buildSummary)
  await viewport(1440, 900)
  await openWith(CFIX)
  const d = await api('GET', '/mobil-press/data')
  check('수금 카드4 취소 제외: 요약(buildSummary) 건수 11·수령액 합계에서 취소 건 제외, 목록 응답은 12건 유지', d.body?.summary?.totalInstallations === 11 && d.body.summary.totalRevenue === want && d.body.installations.length === 12, { summary: d.body?.summary, n: d.body?.installations?.length })
  // PC 장착 실적: 목록 유지·취소 표시·합계·건수 구분·KPI·지점별 집계
  const pc = await evaluate(`({ rows: visibleRows().map((e) => e.dataset.rowId), total: totalReceivedText(), split: [...document.querySelectorAll('[data-total=count]')].filter(vis).map((e) => e.textContent.trim()), badge: (() => { const e = [...document.querySelectorAll('[data-row-id="i02"] [data-col=status]')].find(vis); return e ? { text: e.textContent.trim(), ...readable(e) } : null; })(), kpiJobs: document.querySelector('[data-kpi=jobs]')?.textContent ?? '', kpiReceived: document.querySelector('[data-kpi=received]')?.textContent ?? '', cols: [...scope().querySelectorAll('table')].find(vis)?.querySelectorAll('thead th').length, o: overflow() })`)
  check('수금 카드4 취소 제외 1440: 취소 행(i02) 목록 유지 + 취소 표시', pc.rows.includes('i02') && pc.badge?.text === C4.id.cancelled && pc.badge.ok, { rows: pc.rows, badge: pc.badge })
  check(`수금 카드4 취소 제외 1440: 합계 수령액 ${idr(want)} · "${C4.id.split(12, 11, 1)}" · 표 9열 · 넘침 없음`, pc.total === idr(want) && same(pc.split, [C4.id.split(12, 11, 1)]) && pc.cols === 9 && noOverflow(pc.o), pc)
  check('수금 카드4 취소 제외 1440: KPI 작업 건수 11·수령액에서 취소 제외', pc.kpiJobs.includes('11 item') && pc.kpiReceived.includes(idr(want)), { jobs: pc.kpiJobs, received: pc.kpiReceived })
  const bd = await evaluate(`bdGroup('branch')`)
  const srgRow = bd.find((r) => r.key === 'SRG')
  check('수금 카드4 취소 제외: 지점별 집계 SRG 는 취소 건 빼고 1건·수령액', srgRow?.count === 1 && srgRow.received === srgReceived - CANCELLED && bd.reduce((s, r) => s + r.received, 0) === want, { srgRow, sum: bd.reduce((s, r) => s + r.received, 0) })
  // 고객별 매출 + 고객 이력 모달
  await openWith(CFIX, '?tab=revenue')
  const cust = await evaluate(`({ total: readable(byText(${JSON.stringify(idr(want))})), alpha: readable(byText(${JSON.stringify(idr(alphaReceived - CANCELLED))})) })`)
  check('수금 카드4 취소 제외: 고객별 매출 합계·ALPHA 매출에서 취소 건 제외', cust.total.ok && cust.alpha.ok, cust)
  // 고객명 버튼은 sr-only 안내(— rowHint)를 함께 담고 있어 이름으로 시작하는 버튼을 고릅니다
  await evaluate(`[...sec().querySelectorAll('button')].find((b) => vis(b) && b.textContent.trim().startsWith(${JSON.stringify(ALPHA)}))?.click(), true`)
  await waitFor(`!!document.querySelector('[role=dialog] table')`)
  const cm = await evaluate(`(() => { const d = document.querySelector('[role=dialog]'); const f = d?.querySelector('tfoot')?.textContent.replace(/\\s+/g, ' ').trim() ?? ''; return { foot: f, badges: [...(d?.querySelectorAll('[data-col=status]') ?? [])].filter(vis).map((e) => e.textContent.trim()), rows: d?.querySelectorAll('tbody tr').length }; })()`)
  check(`수금 카드4 취소 제외: 고객 이력 모달 — 목록 ${alphaCount}건 유지·취소 표시, 합계 "${C4.id.split(alphaCount, alphaCount - 1, 1)}"·${idr(alphaReceived - CANCELLED)}`, cm.rows === alphaCount && same(cm.badges, [C4.id.cancelled]) && cm.foot.includes(C4.id.split(alphaCount, alphaCount - 1, 1)) && cm.foot.includes(idr(alphaReceived - CANCELLED)), cm)
  await pressEscape()
  // 월별 매출 + 월 이력 모달
  await openWith(CFIX, '?tab=revenue&sub=month')
  const mon = await evaluate(`(() => { const tr = [...scope().querySelectorAll('tbody tr')].find((r) => vis(r) && r.textContent.includes('2026-11')); return { row: tr?.textContent.replace(/\\s+/g, ' ').trim() ?? '', total: readable(byText(${JSON.stringify(idr(want))})) }; })()`)
  check('수금 카드4 취소 제외: 월별 매출 2026-11 은 2건·수령액에서 취소 제외, 합계도 제외', mon.row.includes('2 item') && mon.row.includes(idr(novReceived - CANCELLED)) && mon.total.ok, mon)
  await evaluate(`[...scope().querySelectorAll('tbody tr')].find((r) => vis(r) && r.textContent.includes('2026-11'))?.querySelector('button')?.click(), true`)
  await waitFor(`!!document.querySelector('[role=dialog] table')`)
  const mm = await evaluate(`(() => { const d = document.querySelector('[role=dialog]'); return { foot: d?.querySelector('tfoot')?.textContent.replace(/\\s+/g, ' ').trim() ?? '', badges: [...(d?.querySelectorAll('[data-col=status]') ?? [])].filter(vis).map((e) => e.textContent.trim()), rows: d?.querySelectorAll('tbody tr').length }; })()`)
  check(`수금 카드4 취소 제외: 월 이력 모달 — 목록 3건 유지·취소 표시, 합계 "${C4.id.split(3, 2, 1)}"·${idr(novReceived - CANCELLED)}`, mm.rows === 3 && same(mm.badges, [C4.id.cancelled]) && mm.foot.includes(C4.id.split(3, 2, 1)) && mm.foot.includes(idr(novReceived - CANCELLED)), mm)
  await pressEscape()
  // 모바일 320·390 KO: 건수 구분 문구·취소 표시·합계, 넘침 없음
  for (const [w, h] of [[320, 700], [390, 844]]) {
    await viewport(w, h)
    await openWith(CFIX, '', 'ko')
    const m = await evaluate(`({ split: [...document.querySelectorAll('[data-total=count]')].filter(vis).map((e) => ({ text: e.textContent.trim(), ...readable(e) })), badge: (() => { const e = [...document.querySelectorAll('[data-row-id="i02"] [data-col=status]')].find(vis); return e ? { text: e.textContent.trim(), ...readable(e) } : null; })(), total: totalReceivedText(), o: overflow() })`)
    check(`수금 카드4 취소 제외 ${w} KO: "${C4.ko.split(12, 11, 1)}"·취소 표시("${C4.ko.cancelled}")·합계 ${idr(want)}, 넘침 없음`, m.split.length === 1 && m.split[0].text === C4.ko.split(12, 11, 1) && m.split[0].ok && m.badge?.text === C4.ko.cancelled && m.badge.ok && m.total === idr(want) && noOverflow(m.o), m)
  }
  // 취소 건이 없으면 건수 구분 줄은 나오지 않음(기존 합계 라벨만)
  await viewport(1440, 900)
  await open()
  const none = await evaluate(`[...document.querySelectorAll('[data-total=count]')].filter(vis).length`)
  check('수금 카드4: 취소 건이 없으면 건수 구분 줄 없음(기존 합계 라벨 그대로)', none === 0, none)
}

async function paymentBadges() {
  for (const [w, h] of [[320, 700], [390, 844]]) {
    for (const lang of ['id', 'ko']) {
      await viewport(w, h)
      await openWith(CFIX, '', lang)
      const b = await evaluate(`visibleRows().map((li) => { const e = [...li.querySelectorAll('[data-col=payment]')].find(vis); return { id: li.dataset.rowId, text: e?.textContent.trim() ?? null, ...(e ? readable(e) : { ok: false }) }; })`)
      const o = await evaluate('overflow()')
      const P = C4[lang].pay
      const by = Object.fromEntries(b.map((x) => [x.id, x.text]))
      check(`수금 카드4 ${w} ${lang.toUpperCase()}: 카드마다 수금 상태 표시(잘림 없음), i01 ${P.partial}·i03 ${P.unpaid}·i04 ${P.paid}, 가로 넘침 없음`, b.length > 0 && b.every((x) => x.ok) && by.i01 === P.partial && by.i03 === P.unpaid && by.i04 === P.paid && noOverflow(o), { b, o: noOverflow(o) ? o : { ...o, offenders: await evaluate('offenders()') } })
    }
  }
  await viewport(1440, 900)
  await openWith(CFIX)
  const pc = await evaluate(`({ i01: [...document.querySelectorAll('[data-row-id="i01"] [data-col=payment]')].find(vis)?.textContent.trim() ?? null, cols: [...scope().querySelectorAll('table')].find(vis)?.querySelectorAll('thead th').length, o: overflow() })`)
  check('수금 카드4 1440: 표에 수금 상태 표시(i01 Dibayar sebagian), 9열 유지, 넘침 없음', pc.i01 === C4.id.pay.partial && pc.cols === 9 && noOverflow(pc.o), pc)
  await openWith(CFIX, '', 'id', PERSONAS.user)
  // 수금 상태는 금액과 같은 가림 정책을 따른다 — 금액이 가려지면(MASK_USER_ROLE 켬) '••••', 아니면 상태 그대로
  const um = await evaluate(`(() => { const row = [...document.querySelectorAll('[data-row-id="i01"]')].find(vis); return { pay: [...(row?.querySelectorAll('[data-col=payment]') ?? [])].find(vis)?.textContent.trim() ?? null, amountMasked: (row?.textContent ?? '').includes('Rp ••••••') }; })()`)
  check('수금 카드4 user(조회 전용): 수금 상태는 금액과 같은 가림 정책(금액 가림 → ••••, 아니면 상태 표시)', um.amountMasked ? um.pay === '••••' : um.pay === C4.id.pay.partial, um)
}

async function seedRows() {
  await viewport(1440, 900)
  await openWith({ customers: [], installations: [], budgetEntries: [] })
  await evaluate(`visibleButtons((b) => b.textContent.trim() === 'Isi data awal dari laporan')[0]?.click(), true`)
  await waitFor(`!!document.querySelector('[role=dialog]')`)
  await evaluate(`[...document.querySelectorAll('[role=dialog] button')].find((b) => b.textContent.trim() === 'Isi data awal dari laporan')?.click(), true`)
  await waitFor(`JSON.parse(localStorage.getItem('mobilpress-data-v1') ?? '{}').installations?.length === 3`, 8000)
  await sleep(500)
  const rows = await evaluate(`JSON.parse(localStorage.getItem('mobilpress-data-v1')).installations.map((r) => ({ d: r.workDate, s: r.serviceFee, m: r.mobilizationFee, rate: r.discountRate, rec: r.receivedAmount, col: r.collectedAmount, st: r.paymentStatus })).sort((a, b) => a.d.localeCompare(b.d))`)
  const wantRows = [['2026-06-29', 1100000, 100000, 250000], ['2026-07-01', 2400000, 150000, 1350000], ['2026-07-06', 700000, 150000, 500000]]
  check('수금 카드4 시드 3행: 서비스비·출장비·할인율 50·수령액(250,000 / 1,350,000 / 500,000) 그대로, 수금 완료·수금액 = 수령액', rows.length === 3 && wantRows.every(([d, s, m, rec], k) => rows[k].d === d && rows[k].s === s && rows[k].m === m && rows[k].rate === 50 && rows[k].rec === rec && rows[k].col === rec && rows[k].st === 'paid'), rows)
  await send('Page.navigate', { url: BASE + '?tab=revenue&sub=month' })
  await waitFor(`!!document.querySelector('main table tbody tr')`, 8000)
  await sleep(400)
  const net = await evaluate(`[...scope().querySelectorAll('tbody tr')].filter(vis).map((r) => r.textContent.replace(/\\s+/g, ' ').trim())`)
  check('수금 카드4 시드 3행: 월별 할인후 서비스비용 2026-07 = 1,550,000 · 2026-06 = 550,000 (할인율 50 은 새 식과 같음)', net.some((t) => t.includes('2026-07') && t.includes(idr(1550000))) && net.some((t) => t.includes('2026-06') && t.includes(idr(550000))), net)
  // 1행(수동 조정 250,000)은 열어도 자동 계산(650,000)으로 바뀌지 않음
  await send('Page.navigate', { url: BASE })
  await waitFor(`!!document.querySelector('main [data-row-id]')`, 8000)
  await sleep(300)
  const id1 = await evaluate(`JSON.parse(localStorage.getItem('mobilpress-data-v1')).installations.find((r) => r.workDate === '2026-06-29').id`)
  await evaluate(`[...document.querySelectorAll('[data-row-id="${id1}"] button')].find(vis)?.click(), true`)
  await waitFor(`!!document.querySelector('[role=dialog] #receivedAmount')`)
  const r1 = await fieldDigits('#receivedAmount')
  await pressEscape()
  check('수금 카드4 시드 1행: 수동 조정 수령액 250,000 유지(자동 650,000 로 바꾸지 않음)', r1 === 250000, r1)
}

async function run() {
  // 390 — Laporan Kerja
  await mobileInstallations(390, 844, '390')
  await shot('390-installations')
  // 상세 팝업: 클릭
  await evaluate(`byText(${JSON.stringify(LONG)})?.closest('button')?.click(), true`)
  const opened = await waitFor(`!!document.querySelector('[role=dialog]')`)
  check('390 Laporan Kerja: 고객명 탭 → 상세 팝업', opened, await evaluate('dialogTitle()'))
  await shot('390-installations-detail')
  await pressEscape()
  await waitFor(`!document.querySelector('[role=dialog]')`)
  // 키보드 Enter
  await evaluate(`(byText('PT Alpha Mining')?.closest('button')?.focus(), true)`)
  const focused = await evaluate(`document.activeElement?.textContent.includes('PT Alpha Mining') && vis(document.activeElement)`)
  await pressEnter()
  const kOpened = await waitFor(`!!document.querySelector('[role=dialog]')`)
  check('390 Laporan Kerja: 키보드 Enter → 상세 팝업', focused && kOpened, { focused, opened: kOpened })
  await pressEscape()
  await waitFor(`!document.querySelector('[role=dialog]')`)
  const back = await evaluate(`document.activeElement?.textContent.includes('PT Alpha Mining') ?? false`)
  check('390 Laporan Kerja: 팝업 닫으면 포커스 복귀', back, back)

  // 페이지
  const p1 = await evaluate(`allByText('2026-11-20').length + allByText('2025-12-30').length`)
  await evaluate(`visibleButtons((b) => !!b.closest('section nav') && b.textContent.trim() === '2')[0]?.click(), true`)
  await sleep(200)
  const p2 = await evaluate(`({ last: readable(byText('2025-12-30')).ok, first: !!byText('2026-11-20') })`)
  check('390 Laporan Kerja: 2페이지 이동', p1 === 1 && p2.last && !p2.first, { page1Visible: p1, page2: p2 })
  await evaluate(`visibleButtons((b) => !!b.closest('section nav') && b.textContent.trim() === '1')[0]?.click(), true`)
  await sleep(200)

  // 정렬 (모바일 정렬 컨트롤: 수량 많은 순)
  const sortCtl = await evaluate(`(() => { const s = [...scope().querySelectorAll('select')].find((x) => vis(x) && [...x.options].some((o) => o.value === 'qty:desc')); if (!s) return null; s.value = 'qty:desc'; s.dispatchEvent(new Event('change')); return { label: s.labels?.[0]?.textContent.trim() ?? s.getAttribute('aria-label'), r: readable(s) }; })()`)
  await sleep(200)
  const firstQty = await evaluate(`(() => { const e = allByText('20 pcs')[0]; const d = allByText('2026-11-20')[0]; if (!e) return null; return { top20: Math.round(e.getBoundingClientRect().top), topNovDate: d ? Math.round(d.getBoundingClientRect().top) : null }; })()`)
  check('390 Laporan Kerja: 모바일 정렬(수량 많은 순) → 20 pcs 건이 맨 위', !!sortCtl && sortCtl.r.ok && firstQty && (firstQty.topNovDate === null || firstQty.top20 < firstQty.topNovDate), { sortCtl, firstQty })
  await evaluate(`(() => { const s = [...scope().querySelectorAll('select')].find((x) => vis(x) && [...x.options].some((o) => o.value === 'workDate:desc')); if (s) { s.value = 'workDate:desc'; s.dispatchEvent(new Event('change')); } return true; })()`)
  await sleep(200)

  // 검색
  await evaluate(`(() => { const i = scope().querySelector('input[type=search]'); i.value = 'Beta'; i.dispatchEvent(new Event('input')); return true; })()`)
  await sleep(250)
  const beta = await evaluate(`({ beta: allByText('CV Beta Logistik').length, alpha: allByText('PT Alpha Mining').length, total: readable(byText(${JSON.stringify(idr(1350000 + 675000 + 3375000))})) })`)
  check('390 Laporan Kerja: 검색(Beta) → 4건, 합계 보임', beta.beta === 4 && beta.alpha === 0 && beta.total.ok, beta)
  await shot('390-installations-search')
  await evaluate(`(() => { const i = scope().querySelector('input[type=search]'); i.value = 'zzz-none'; i.dispatchEvent(new Event('input')); return true; })()`)
  await sleep(250)
  const empty = await evaluate(`({ msg: readable(byText("Tidak ada hasil untuk 'zzz-none'.")), clear: visibleButtons((b) => b.textContent.trim() === 'Hapus pencarian').map(readable), o: overflow() })`)
  check('390 Laporan Kerja: 검색 결과 없음 안내·지우기 버튼 보임', empty.msg.ok && empty.clear.length === 1 && empty.clear[0].ok && noOverflow(empty.o), empty)
  await evaluate(`visibleButtons((b) => b.textContent.trim() === 'Hapus pencarian')[0]?.click(), true`)
  await sleep(200)

  // 기간: 이번 달
  await evaluate(`visibleButtons((b) => b.textContent.trim() === 'Bulan ini')[0].click(), true`)
  await sleep(250)
  const period = await evaluate(`({ n: allByText('2026-11-20').length + allByText('2026-11-15').length + allByText('2026-11-03').length, oct: allByText('2026-10-28').length, total: readable(byText(${JSON.stringify(idr(novReceived))})) })`)
  check('390 Laporan Kerja: 기간(이번 달) → 11월 3건, 합계 보임', period.n === 3 && period.oct === 0 && period.total.ok, { ...period, expectedTotal: idr(novReceived) })
  await shot('390-installations-thismonth')

  // 390 — 고객별
  await open('?tab=revenue')
  let o = await evaluate('overflow()')
  check('390 고객별: 페이지 가로 넘침 없음', noOverflow(o), o)
  const cName = await evaluate(`(() => { const e = byText(${JSON.stringify(LONG)}); return { ...readable(e), lines: e ? Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight || 20)) : 0 }; })()`)
  check('390 고객별: 긴 고객명 잘리지 않고 줄바꿈', cName.ok && cName.lines >= 2, cName)
  const cAmt = await evaluate(`readable(byText(${JSON.stringify(idr(longReceived))}))`)
  check('390 고객별: 고객 수령액 전체 수치 보임', cAmt.ok, { ...cAmt, value: idr(longReceived) })
  const cQty = await evaluate(`readable(byText('40 pcs'))`)
  check('390 고객별: 고객 수량 보임', cQty.ok, cQty)
  const cTot = await evaluate(`({ amt: readable(byText(${JSON.stringify(idr(totalReceived))})), qty: readable(byText(${JSON.stringify(`${fmt(totalQty)} pcs`)})) })`)
  check('390 고객별: 합계(수량·수령액) 보임', cTot.amt.ok && cTot.qty.ok, cTot)
  const req = await evaluate(`readable(byText('PT Distributor Satu'))`)
  check('390 고객별: 요청고객 링크 보임', req.ok, req)
  check('390 고객별: 중복 id 없음', (await evaluate('dupIds()')).length === 0, await evaluate('dupIds()'))
  await shot('390-revenue-customer')
  await evaluate(`byText(${JSON.stringify(LONG)})?.closest('button')?.click(), true`)
  check('390 고객별: 고객명 탭 → 상세 팝업', await waitFor(`!!document.querySelector('[role=dialog]')`), await evaluate('dialogTitle()'))
  await pressEscape()
  await waitFor(`!document.querySelector('[role=dialog]')`)

  // 390 — 월별
  await open('?tab=revenue&sub=month')
  o = await evaluate('overflow()')
  check('390 월별: 페이지 가로 넘침 없음', noOverflow(o), o)
  const mAmt = await evaluate(`({ month: readable(byText('2026-11')), amt: readable(byText(${JSON.stringify(idr(novReceived))})), jobs: readable(byText('3 item')), qty: readable(byText('14 pcs')) })`)
  check('390 월별: 월·건수·수량·수령액 보임', mAmt.month.ok && mAmt.amt.ok && mAmt.jobs.ok && mAmt.qty.ok, mAmt)
  const mTot = await evaluate(`({ label: readable(byText('Total (4 bulan)')) , amt: readable(byText(${JSON.stringify(idr(totalReceived))})) })`)
  check('390 월별: 합계 라벨·수령액 보임', mTot.label.ok && mTot.amt.ok, mTot)
  check('390 월별: 중복 id 없음', (await evaluate('dupIds()')).length === 0, await evaluate('dupIds()'))
  await shot('390-revenue-month')
  await evaluate(`byText('2026-11')?.closest('button')?.click(), true`)
  check('390 월별: 월 탭 → 상세 팝업', await waitFor(`!!document.querySelector('[role=dialog]')`), await evaluate('dialogTitle()'))
  await pressEscape()

  await layout('390')

  // 320
  await mobileInstallations(320, 700, '320')
  await shot('320-installations')
  await open('?tab=revenue')
  o = await evaluate('secOverflow()')
  check('320 고객별: 결과 영역 넘침 없음 + 수령액 보임', o.over === 0 && (await evaluate(`readable(byText(${JSON.stringify(idr(longReceived))}))`)).ok, o)
  await open('?tab=revenue&sub=month')
  o = await evaluate('secOverflow()')
  check('320 월별: 결과 영역 넘침 없음 + 수령액 보임', o.over === 0 && (await evaluate(`readable(byText(${JSON.stringify(idr(novReceived))}))`)).ok, o)
  for (const lang of ['id', 'ko']) await tools320(lang)

  // 모바일 내부 메뉴 — 320×700 · 390×844, ID/KO 각각
  for (const [w, h] of [[320, 700], [390, 844]]) for (const lang of ['id', 'ko']) await mobileMenus(w, h, lang)

  // KO 390
  await viewport(390, 844)
  await open('', 'ko')
  const ko = await evaluate(`({ tab: !!byText('장착 실적', scope()), received: allByText('수령액').length, qty: allByText('수량').length, o: overflow() })`)
  check('390 KO Laporan Kerja: 카드 라벨 한국어(수령액·수량)', ko.tab && ko.received > 0 && ko.qty > 0 && noOverflow(ko.o), ko)
  await shot('390-ko-installations')
  await open('?tab=revenue', 'ko')
  const koC = await evaluate(`({ received: allByText('수령액').length, total: readable(byText('합계 · 장착고객 3곳')), o: overflow() })`)
  check('390 KO 고객별: 라벨·합계 한국어, 넘침 없음', koC.received > 0 && koC.total.ok && noOverflow(koC.o), koC)
  await open('?tab=revenue&sub=month', 'ko')
  const koM = await evaluate(`({ received: allByText('수령액').length, total: readable(byText('합계 (4 개월)')), o: overflow() })`)
  check('390 KO 월별: 라벨·합계 한국어, 넘침 없음', koM.received > 0 && koM.total.ok && noOverflow(koM.o), koM)

  // 1440 — 기존 표
  await viewport(1440, 900)
  await layout('1440')
  for (const [q, label, cols] of [['', 'Laporan Kerja', 9], ['?tab=revenue', '고객별', 7], ['?tab=revenue&sub=month', '월별', 7]]) {
    await open(q)
    const d = await evaluate(`(() => { const t = [...scope().querySelectorAll('table')].find(vis); return { table: !!t, cols: t ? t.querySelectorAll('thead th').length : 0, rows: t ? t.querySelectorAll('tbody tr').length : 0, cards: [...scope().querySelectorAll('[data-card-list]')].filter(vis).length, o: overflow(), dup: dupIds() }; })()`)
    check(`1440 ${label}: 기존 표 유지(열 ${cols}), 카드 숨김`, d.table && d.cols === cols && d.cards === 0 && noOverflow(d.o) && d.dup.length === 0, d)
    await shot(`1440-${label === 'Laporan Kerja' ? 'installations' : label === '고객별' ? 'revenue-customer' : 'revenue-month'}`)
  }
  await open()
  const sortHdr = await evaluate(`(() => { const b = [...scope().querySelectorAll('thead button')].filter(vis).map((x) => x.textContent.trim()); return b; })()`)
  check('1440 Laporan Kerja: 정렬 헤더 버튼 3개 유지', sortHdr.length === 3, sortHdr)

  await pcMenus()

  // 지점·거점·서비스 차량
  await branchVehiclePc()
  for (const [w, h] of [[320, 700], [390, 844]]) for (const lang of ['id', 'ko']) await branchVehicleMobile(w, h, lang)

  // 역할 × 지점 범위
  await roleApiMatrix()
  await roleUiMatrix()
  await memberBranchUi()
  // 수금·할인율·취소 제외 (카드 mp-smg-04)
  await discountFormula()
  await collectionForm()
  await cancelledTotals()
  await paymentBadges()
  await seedRows()
  staticChecks()

  check('loopback 외 요청 없음', foreignRequests.length === 0, foreignRequests)
}

let code = 0
try {
  await run()
} catch (e) {
  console.error('ERROR', e)
  code = 2
}
const failed = results.filter((r) => !r.ok)
writeFileSync(path.join(OUT, 'mobile-cards-result.json'), JSON.stringify({ base: BASE, results }, null, 2))
console.log(`\n${results.length - failed.length}/${results.length} passed${failed.length ? `, ${failed.length} failed` : ''}`)
ws.close()
// Chrome 본체 종료를 기다린 뒤 프로필을 지운다 — 하위(GPU·렌더러) 프로세스가 남지 않게
const exited = new Promise((r) => chrome.once('exit', r))
cleanup()
await Promise.race([exited, sleep(3000)])
for (let i = 0; i < 20; i++) {
  if (!spawnSync('pgrep', ['-f', `user-data-dir=${profile}`]).stdout.toString().trim()) break
  await sleep(150)
}
rmSync(profile, { recursive: true, force: true })
process.exit(code || (failed.length ? 1 : 0))
