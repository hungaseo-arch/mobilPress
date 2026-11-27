/**
 * Mobil Press — 장착 작업보고서 Drive 업로드 백엔드 (Google Apps Script)
 *
 * 배포 절차
 *  1) script.google.com → 새 프로젝트 → 이 코드 붙여넣기
 *  2) 아래 FOLDER_ID / ALLOWED_ORIGIN 수정
 *  3) 배포 → 새 배포 → 유형: 웹 앱
 *       실행 계정(Execute as)   : 나 (Me)
 *       액세스 권한(Who has access): 모든 사용자 (Anyone)
 *     ※ '모든 사용자' 여야 GitHub Pages 에서 호출됩니다. 실제 쓰기는
 *        아래 SHARED_TOKEN 으로 통제합니다.
 *  4) 발급된 /exec URL 을 .env 의 VITE_DRIVE_UPLOAD_URL 에 입력
 */

// ── 설정 ────────────────────────────────────────────────────
var FOLDER_ID    = 'PASTE_DRIVE_FOLDER_ID';   // Drive 폴더 URL 의 /folders/ 뒤 문자열
var SHARED_TOKEN = 'CHANGE_ME_RANDOM_STRING'; // 앱과 공유하는 단순 토큰 (선택, 빈 문자열이면 미검사)
var TZ           = 'Asia/Jakarta';
var MAX_MB       = 10;

// ── 역할 재검증 (권장) ──────────────────────────────────────
// 화면의 권한 표시는 UX 일 뿐이라 브라우저에서 우회할 수 있습니다.
// 아래를 true 로 두면 Apps Script 가 호출자의 Neon JWT 로 user_roles 를 직접
// 조회해 upload=staff 이상 / delete=admin 인지 서버에서 확인합니다.
//   ※ 먼저 false 로 배포해 업로드가 정상 동작하는지 확인한 뒤 true 로 전환하세요.
//      (앱이 JWT 를 못 넘기는 환경이면 true 에서 모든 업로드가 거부됩니다.)
var REQUIRE_ROLE_CHECK = false;
var DATA_API_URL       = 'PASTE_VITE_NEON_DATA_API_URL'; // 앱의 VITE_NEON_DATA_API_URL 과 동일
// ───────────────────────────────────────────────────────────

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return json_({ ok: true, service: 'mobilpress-report-upload' });
}

function doPost(e) {
  try {
    var p = JSON.parse(e.postData.contents);

    if (SHARED_TOKEN && p.token !== SHARED_TOKEN) {
      throw new Error('unauthorized');
    }

    if (p.action === 'delete') {
      requireRole_(p.authToken, ['admin']);
      var doomed = DriveApp.getFileById(p.fileId);
      assertManaged_(doomed);
      doomed.setTrashed(true);
      return json_({ ok: true });
    }

    // ── 파일 읽기 ──
    // 앱이 파일 본체를 직접 받아 blob: 으로 보여주고 내려받습니다. Drive 임베드 뷰어/다운로드
    // 링크는 '보는 사람'의 Google 세션에 기대기 때문에, 계정이 여러 개 로그인돼 있거나
    // 서드파티 쿠키가 차단된 브라우저에서 미리보기가 빈 화면이 되는 문제가 있었습니다.
    // 이 웹앱은 폴더 소유 계정으로 실행되므로 공유 설정과 무관하게 파일을 읽습니다.
    if (p.action === 'get') {
      requireRole_(p.authToken, ['admin', 'staff', 'user']);
      var target = DriveApp.getFileById(p.fileId);
      assertManaged_(target);
      var data = target.getBlob();
      return json_({
        ok: true,
        fileId: target.getId(),
        fileName: target.getName(),
        mimeType: data.getContentType(),
        base64: Utilities.base64Encode(data.getBytes()),
      });
    }

    requireRole_(p.authToken, ['admin', 'staff']);

    // ── 업로드 ──
    if (!p.base64) throw new Error('no file');
    var bytes = Utilities.base64Decode(p.base64);
    if (bytes.length > MAX_MB * 1024 * 1024) throw new Error('file over ' + MAX_MB + 'MB');

    var name = sanitize_(p.fileName || ('LK_' + p.workDate + '.pdf'));
    var blob = Utilities.newBlob(bytes, p.mimeType || 'application/pdf', name);

    var file = monthFolder_(p.workDate).createFile(blob);
    file.setDescription(
      [p.workDate, p.customerName, (p.qty || 0) + ' pcs'].join(' | ')
    );

    // 사내 Workspace 정책상 외부 공유가 막혀 있으면 이 호출이 실패합니다.
    // 그 경우 파일은 정상 저장되고, 미리보기·다운로드는 Drive 접근 권한이 있는
    // Google 계정으로 로그인한 상태에서만 열립니다(보안상 오히려 권장).
    try {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (shareErr) { /* ignore */ }

    return json_({ ok: true, fileId: file.getId(), fileName: name });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/**
 * JWT payload 의 sub(= auth.user_id())를 꺼냅니다. 서명 검증은 하지 않습니다 —
 * 아래 Data API 호출이 같은 토큰으로 서명을 검증하므로, 여기서는 필터 값으로만 씁니다.
 */
function jwtSub_(authToken) {
  var parts = String(authToken).split('.');
  if (parts.length !== 3) throw new Error('invalid auth token');
  var b64 = parts[1] + '===='.slice((parts[1].length % 4) || 4);
  var payload = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(b64)).getDataAsString());
  if (!payload || !payload.sub) throw new Error('invalid auth token');
  return String(payload.sub);
}

/**
 * 호출자의 Neon JWT 로 user_roles 를 조회해 역할을 확인합니다.
 * admin 은 RLS(user_roles_select_admin)로 모든 계정 행을 읽을 수 있어서, 필터 없이 첫 행을 읽으면
 * 다른 계정의 역할이 잡힐 수 있습니다. 그래서 JWT 의 sub 로 본인 행만 조회합니다.
 */
function requireRole_(authToken, allowed) {
  if (!REQUIRE_ROLE_CHECK) return;
  if (!authToken) throw new Error('missing auth token');

  var sub = jwtSub_(authToken);
  var res = UrlFetchApp.fetch(DATA_API_URL + '/user_roles?select=role&user_id=eq.' + encodeURIComponent(sub) + '&limit=1', {
    method: 'get',
    headers: { Authorization: 'Bearer ' + authToken },
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) throw new Error('role check failed');

  var rows = JSON.parse(res.getContentText());
  // 행이 없는 계정은 앱과 동일하게 'user'(조회 전용)로 취급합니다.
  var role = rows && rows[0] ? rows[0].role : 'user';
  if (allowed.indexOf(role) < 0) throw new Error('forbidden');
}

/**
 * 파일이 보고서 폴더(FOLDER_ID) 하위에 있는지 확인합니다.
 * 이 웹앱은 폴더 소유 계정으로 실행되고 토큰은 프런트엔드 번들에 노출되므로,
 * 이 검사가 없으면 임의의 fileId 로 소유 계정 Drive 의 '아무 파일'이나
 * 읽기(get)·휴지통 이동(delete)할 수 있습니다. 부모 폴더 체인을 거슬러 올라가
 * FOLDER_ID 에 닿지 않으면 거부합니다.
 */
function assertManaged_(file) {
  var seen = {};
  var queue = [file];
  for (var depth = 0; depth < 10 && queue.length; depth++) {
    var next = [];
    for (var i = 0; i < queue.length; i++) {
      var parents = queue[i].getParents();
      while (parents.hasNext()) {
        var folder = parents.next();
        var id = folder.getId();
        if (id === FOLDER_ID) return;
        if (!seen[id]) {
          seen[id] = true;
          next.push(folder);
        }
      }
    }
    queue = next;
  }
  throw new Error('file outside report folder');
}

/** 작업일자 기준 월별 하위 폴더(2026-08) 자동 생성 */
function monthFolder_(workDate) {
  var root = DriveApp.getFolderById(FOLDER_ID);
  var ym = String(workDate || '').slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(ym)) ym = Utilities.formatDate(new Date(), TZ, 'yyyy-MM');
  var it = root.getFoldersByName(ym);
  return it.hasNext() ? it.next() : root.createFolder(ym);
}

function sanitize_(s) {
  return String(s).replace(/[\\\/:*?"<>|]/g, '_').slice(0, 120);
}
