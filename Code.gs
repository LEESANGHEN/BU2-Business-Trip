/**
 * BU2 출장일정관리 — Apps Script 백엔드
 * =====================================
 * 이 파일은 새로 만든 Google Sheet에 붙여넣어서 "웹 앱"으로 배포하는 용도입니다.
 * BU2 trip 앱(index.html 등)의 데이터 저장소 역할을 하며, BU3의 기존 시트와는
 * 완전히 분리된 별도의 데이터입니다.
 *
 * ── 배포 방법 ──────────────────────────────────────────────
 * 1. sheet.new 로 새 Google Sheet를 만듭니다. (제목 예: "BU2 출장일정관리 DATA")
 * 2. 상단 메뉴 [확장 프로그램] > [Apps Script] 클릭
 * 3. 기본으로 열려있는 Code.gs 안의 내용을 전부 지우고, 이 파일 내용을 통째로 붙여넣기
 * 4. 저장(💾) 후, 상단 [배포] > [새 배포] 클릭
 *    - 유형 선택(⚙️)에서 "웹 앱" 선택
 *    - 실행할 사용자: "나(내 계정)"
 *    - 액세스 권한이 있는 사용자: "전체"  ← 반드시 "전체"로 설정해야 로그인 없이 앱에서 접근 가능합니다
 * 5. [배포] 클릭 → 권한 승인(본인 계정으로 로그인 필요) → 완료되면 나오는
 *    웹 앱 URL (https://script.google.com/macros/s/xxxx/exec) 을 복사
 * 6. 이 URL을 BU2 trip 앱의 script.js 안 DEFAULT_SHEETS_URL 값으로 붙여넣고
 *    GitHub Pages에 반영하면, 이 앱을 처음 여는 모든 사용자에게 자동 적용됩니다.
 *
 * ── 첨부파일(Drive) 업로드 오류가 날 때 ─────────────────────────
 * "DriveApp.getFoldersByName을(를) 호출할 수 있는 권한이 없습니다" 같은 오류가 뜨면,
 * 코드에 Drive 관련 기능을 새로 추가한 뒤 Drive 접근 권한을 아직 승인하지 않은 것입니다.
 * 1. Apps Script 편집기 상단의 함수 선택 드롭다운에서 "_getAttachFolder_" 선택
 * 2. ▶ 실행 버튼 클릭 → "권한 승인 필요" 팝업이 뜨면 [권한 검토] 클릭
 * 3. 본인 계정 선택 → "확인되지 않은 앱" 경고가 뜨면 [고급] 클릭 → [(프로젝트 이름)(으)로 이동] 클릭
 * 4. Google Drive 관련 권한에 체크된 상태로 [허용] 클릭
 * 5. 승인 후 상단 [배포] > [배포 관리] > 기존 배포 옆 연필(✏️) 아이콘 → 버전: "새 버전" → [배포]
 *    (URL은 그대로 유지되므로 앱 쪽 설정은 따로 바꿀 필요 없음)
 *
 * ── 참고 ──────────────────────────────────────────────────
 * 저장은 잠금(LockService) 안에서 저장돼 있는 데이터와 레코드 단위(id, 수정시각 mt)로
 * 병합한다. 여러 사람이 동시에 저장해도 서로 다른 레코드·설비 호기의 서로 다른 칸은
 * 지워지지 않는다. 삭제는 deletedIds(삭제 기록)로 전달한다.
 */

var SHEET_NAME = 'BU2_TRIP_DATA';
var CHUNK_SIZE = 40000; // Google Sheets 셀 1개 최대 5만자 제한보다 여유있게 설정
var ATTACH_FOLDER_NAME = 'BU2_TRIP_ATTACHMENTS'; // 셋업 진행 첨부파일 저장용 Drive 폴더(자동 생성)
var BSM_SHEET_NAME = 'BSM_SNAPSHOT'; // BSM(service.intekplus.com/bsm) 진행 현황 스냅샷(시리얼별 단계·진척률). BU2 프로젝트 관리 탭이 읽기 전용으로 덧붙여 보여준다(BU2 데이터와 별도 시트)
var BU3_SHEET_NAME = 'BU3_TRIP_DATA'; // "프로젝트 관리(BU3)" 확인용 탭 데이터(AKM·AT&S NTV/640, BU2 데이터와 별도 시트)
var BU1_SHEET_NAME = 'BU1_TRIP_DATA'; // "프로젝트 관리(BU1)" 확인용 탭 데이터(BU2 데이터와 별도 시트, load/save와 섞이지 않음)

var FIELDS = ['groups', 'sites', 'projects', 'schedules', 'events', 'workTasks',
              'equipItems', 'equipUnits', 'equipSiteOrder', 'equipProjects',
              'visionTemplate', 'visionEquips', 'masterProjects', 'pedestalRows', 'appTitle', 'labelOverrides'];

function _getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    try { sh.hideSheet(); } catch (e) {}
  }
  return sh;
}

// JSON 문자열을 셀 크기로 나눈다. 조각이 = + - ' 로 시작하면 시트가 수식·서식 표시로 해석해
// 데이터가 깨지므로 그런 글자에서는 나누지 않는다
function _chunk_(raw) {
  var rows = [], i = 0;
  while (i < raw.length) {
    var end = Math.min(i + CHUNK_SIZE, raw.length);
    while (end < raw.length && end > i + 1 && "=+-'".indexOf(raw.charAt(end)) >= 0) end--;
    rows.push([raw.substring(i, end)]);
    i = end;
  }
  if (!rows.length) rows.push(['']);
  return rows;
}

function _readState_() {
  var sh = _getSheet_();
  var lastRow = sh.getLastRow();
  if (lastRow < 1) return {};
  var vals = sh.getRange(1, 1, lastRow, 1).getValues();
  var raw = vals.map(function (r) { return r[0] || ''; }).join('');
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch (e) {
    // 빈 값으로 넘기면 다음 저장이 서버 데이터를 통째로 덮어쓰므로 저장·읽기를 중단한다
    // (복구: Google 시트 [파일] > [버전 기록])
    throw new Error('저장 데이터를 해석하지 못해 중단했습니다: ' + e.message);
  }
}

function _writeState_(obj) {
  var sh = _getSheet_();
  var raw = JSON.stringify(obj);
  var rows = _chunk_(raw);
  // 먼저 비우지 않고 덮어쓴 뒤 남는 행만 지운다(중간에 실패해도 시트가 빈 상태로 남지 않게)
  var lastRow = sh.getLastRow();
  sh.getRange(1, 1, rows.length, 1).setValues(rows);
  if (lastRow > rows.length) sh.getRange(rows.length + 1, 1, lastRow - rows.length, 1).clearContent();
}

/* ── 레코드 단위 병합 (클라이언트 app.js의 _mergeArr / _euPostMerge와 같은 규칙) ── */
var RECORD_FIELDS = ['groups', 'sites', 'projects', 'schedules', 'events', 'workTasks',
                     'equipItems', 'equipUnits', 'equipProjects', 'visionEquips', 'masterProjects', 'pedestalRows'];

function _mergeTombs_(stored, incoming, clear) {
  var map = {};
  (stored || []).concat(incoming || []).forEach(function (t) {
    if (t && t.id && t.type) map[t.type + '|' + t.id] = t;
  });
  (clear || []).forEach(function (t) { if (t) delete map[t.type + '|' + t.id]; });
  // 이름으로 id를 만드는 항목(사이트·프로젝트·그룹)은 30일 뒤 같은 이름을 다시 쓸 수 있게 만료.
  // 나머지는 오래 안 켠 PC의 옛 데이터가 되살아나지 않도록 계속 보관한다.
  var cutoff = Date.now() - 30 * 864e5;
  return Object.keys(map).map(function (k) { return map[k]; }).filter(function (t) {
    return !(/^(sites|projects|groups)$/.test(t.type) && Number(t.ts) < cutoff);
  });
}

function _cellPristine_(c) {
  return !c || (!c.mt && c.note === undefined && !(parseFloat(c.percent) > 0) && !c.doneDate && !c.planDate && !c.na && !c.agStart);
}

function _mergeUnit_(winner, loser, dead) {
  var lc = loser.cells;
  if (lc && typeof lc === 'object') {
    var wc = (winner.cells && typeof winner.cells === 'object') ? winner.cells : {};
    Object.keys(lc).forEach(function (k) {
      var w = wc[k], l = lc[k];
      if (!l) return;
      var wm = Number(w && w.mt) || 0, lm = Number(l.mt) || 0;
      if (!w || lm > wm || (lm === wm && _cellPristine_(w) && !_cellPristine_(l))) wc[k] = l;
    });
    winner.cells = wc;
    winner.cellsMt = Math.max(Number(winner.cellsMt) || 0, Number(loser.cellsMt) || 0) || winner.cellsMt;
  }
  if ((winner.dailyReports && winner.dailyReports.length) || (loser.dailyReports && loser.dailyReports.length)) {
    var byId = {}, order = [];
    (winner.dailyReports || []).concat(loser.dailyReports || []).forEach(function (r) {
      if (!r || !r.id || dead['dailyReports|' + r.id]) return;
      if (!byId[r.id]) { byId[r.id] = r; order.push(r.id); }
      else if ((Number(r.at) || 0) > (Number(byId[r.id].at) || 0)) byId[r.id] = r;
    });
    winner.dailyReports = order.map(function (id) { return byId[id]; });
  }
  if (loser.lastExcel && (!winner.lastExcel || (Number(loser.lastExcel.at) || 0) > (Number(winner.lastExcel.at) || 0))) {
    winner.lastExcel = loser.lastExcel;
  }
}

function _mergeRecords_(type, stored, incoming, dead) {
  var storedMap = {}, used = {}, out = [], limit = Date.now() + 864e5;
  (stored || []).forEach(function (r) { if (r && r.id) storedMap[r.id] = r; });
  (incoming || []).forEach(function (r) {
    if (!r || !r.id || used[r.id] || dead[type + '|' + r.id]) return;
    var s = storedMap[r.id], winner = r, loser = s;
    if (s) {
      var sm = Number(s.mt) || 0, im = Number(r.mt) || 0;
      if (sm > limit) sm = 0;
      if (im > limit) im = 0;
      if (sm > im) { winner = s; loser = r; }
      if (type === 'equipUnits') _mergeUnit_(winner, loser, dead);
    }
    out.push(winner);
    used[r.id] = true;
  });
  // 보낸 쪽이 아직 모르는 레코드(그 사이 다른 사람이 추가)는 남긴다
  (stored || []).forEach(function (r) {
    if (!r || !r.id || used[r.id] || dead[type + '|' + r.id]) return;
    out.push(r);
    used[r.id] = true;
  });
  return out;
}

// BU1 확인용 데이터: BU2 상태(_readState_/_writeState_)와 완전히 분리된 시트에 같은 방식(청크)으로 저장한다
function _getBu1Sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(BU1_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(BU1_SHEET_NAME);
    try { sh.hideSheet(); } catch (e) {}
  }
  return sh;
}

function _readBu1_() {
  var sh = _getBu1Sheet_();
  var lastRow = sh.getLastRow();
  if (lastRow < 1) return {};
  var vals = sh.getRange(1, 1, lastRow, 1).getValues();
  var raw = vals.map(function (r) { return r[0] || ''; }).join('');
  if (!raw) return {};
  try { return JSON.parse(raw); } catch (e) { return {}; }
}

function _writeBu1_(obj) {
  var sh = _getBu1Sheet_();
  sh.clearContents();
  var raw = JSON.stringify(obj);
  var rows = _chunk_(raw);
  sh.getRange(1, 1, rows.length, 1).setValues(rows);
}

// BSM 스냅샷(별도 시트, BU1/BU3와 같은 청크 방식)
function _getBsmSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(BSM_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(BSM_SHEET_NAME);
    try { sh.hideSheet(); } catch (e) {}
  }
  return sh;
}

function _readBsm_() {
  var sh = _getBsmSheet_();
  var lastRow = sh.getLastRow();
  if (lastRow < 1) return {};
  var vals = sh.getRange(1, 1, lastRow, 1).getValues();
  var raw = vals.map(function (r) { return r[0] || ''; }).join('');
  if (!raw) return {};
  try { return JSON.parse(raw); } catch (e) { return {}; }
}

function _writeBsm_(obj) {
  var sh = _getBsmSheet_();
  sh.clearContents();
  var raw = JSON.stringify(obj);
  var rows = _chunk_(raw);
  sh.getRange(1, 1, rows.length, 1).setValues(rows);
}

// BU3 확인용 데이터(BU1과 같은 방식, 별도 시트)
function _getBu3Sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(BU3_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(BU3_SHEET_NAME);
    try { sh.hideSheet(); } catch (e) {}
  }
  return sh;
}

function _readBu3_() {
  var sh = _getBu3Sheet_();
  var lastRow = sh.getLastRow();
  if (lastRow < 1) return {};
  var vals = sh.getRange(1, 1, lastRow, 1).getValues();
  var raw = vals.map(function (r) { return r[0] || ''; }).join('');
  if (!raw) return {};
  try { return JSON.parse(raw); } catch (e) { return {}; }
}

function _writeBu3_(obj) {
  var sh = _getBu3Sheet_();
  sh.clearContents();
  var raw = JSON.stringify(obj);
  var rows = _chunk_(raw);
  sh.getRange(1, 1, rows.length, 1).setValues(rows);
}

function _json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// 편집기에서 한 번 실행해 Drive 권한을 승인할 때 쓴다
function testDriveAuth() { return _getAttachFolder_(); }

function _getAttachFolder_() {
  var folders = DriveApp.getFoldersByName(ATTACH_FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(ATTACH_FOLDER_NAME);
}

function doGet(e) {
  var action = e && e.parameter && e.parameter.action;
  if (action === 'load') {
    // 저장(쓰는 중)과 겹쳐 빈 데이터·일부 데이터를 읽지 않도록 잠금
    var rl = LockService.getScriptLock();
    rl.waitLock(30000);
    var state;
    try { state = _readState_(); } finally { rl.releaseLock(); }
    var out = {};
    FIELDS.forEach(function (f) {
      if (state[f] !== undefined) {
        out[f] = state[f];
      } else {
        out[f] = (f === 'visionTemplate' || f === 'labelOverrides') ? {} : (f === 'appTitle' ? '' : []);
      }
    });
    out.deletedIds = state.deletedIds || [];
    out.deletedScheduleIds = state.deletedScheduleIds || [];
    return _json_(out);
  }
  if (action === 'loadBu1') {
    return _json_(_readBu1_());
  }
  if (action === 'loadBu3') {
    return _json_(_readBu3_());
  }
  if (action === 'loadBsm') {
    return _json_(_readBsm_());
  }
  return _json_({ error: 'unknown action: ' + action });
}

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    if (body.action === 'save') {
      var lock = LockService.getScriptLock();
      lock.waitLock(30000);
      try {
        var state = _readState_();
        var tombs = _mergeTombs_(state.deletedIds, body.deletedIds, body.clearDeletedIds);
        var dead = {};
        tombs.forEach(function (t) { dead[t.type + '|' + t.id] = true; });
        (body.deletedScheduleIds || []).forEach(function (id) { dead['schedules|' + id] = true; });
        FIELDS.forEach(function (f) {
          if (body[f] === undefined) return;
          state[f] = RECORD_FIELDS.indexOf(f) >= 0 ? _mergeRecords_(f, state[f], body[f], dead) : body[f];
        });
        state.deletedIds = tombs;
        if (body.deletedScheduleIds !== undefined) state.deletedScheduleIds = body.deletedScheduleIds;
        _writeState_(state);
        SpreadsheetApp.flush();
      } finally {
        lock.releaseLock();
      }
      return _json_({ ok: true });
    }
    if (body.action === 'saveBu1') {
      // { action:'saveBu1', data:{ source, generated, rows:[...] } } — BU2 상태(FIELDS)는 건드리지 않는다
      _writeBu1_(body.data || {});
      return _json_({ ok: true });
    }
    if (body.action === 'saveBu3') {
      _writeBu3_(body.data || {});
      return _json_({ ok: true });
    }
    if (body.action === 'saveBsm') {
      _writeBsm_(body.data || {});
      return _json_({ ok: true });
    }
    if (body.action === 'uploadFile') {
      var folder = _getAttachFolder_();
      var bytes = Utilities.base64Decode(body.base64Data);
      var blob = Utilities.newBlob(bytes, body.mimeType || 'application/octet-stream', body.fileName || 'file');
      var file = folder.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      return _json_({
        ok: true,
        fileId: file.getId(),
        name: file.getName(),
        size: file.getSize(),
        downloadUrl: 'https://drive.google.com/uc?export=download&id=' + file.getId(),
        viewUrl: file.getUrl()
      });
    }
    if (body.action === 'getFile') {
      // 앱 안 엑셀 편집용: 첨부 폴더(BU2_TRIP_ATTACHMENTS) 안의 파일만 내려준다
      var gf = DriveApp.getFileById(body.fileId);
      var attach = _getAttachFolder_();
      var inAttach = false;
      var parents = gf.getParents();
      while (parents.hasNext()) { if (parents.next().getId() === attach.getId()) inAttach = true; }
      if (!inAttach) return _json_({ error: 'not an attachment file' });
      var gb = gf.getBlob();
      return _json_({
        ok: true,
        name: gf.getName(),
        mimeType: gb.getContentType(),
        base64Data: Utilities.base64Encode(gb.getBytes())
      });
    }
    if (body.action === 'deleteFile') {
      try {
        DriveApp.getFileById(body.fileId).setTrashed(true);
      } catch (e2) {}
      return _json_({ ok: true });
    }
    return _json_({ error: 'unknown action: ' + body.action });
  } catch (err) {
    return _json_({ error: String(err) });
  }
}
