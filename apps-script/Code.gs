/**
 * SLO 온라인 응시 서버 (Google Apps Script)
 * ------------------------------------------------------------
 * 이 스크립트는 구글 시트에 붙어서 돌아갑니다. 문제 이미지는 본인 구글 드라이브에
 * 비공개로 두고, 응시자가 시험 시간 안에 수험번호·인증코드를 넣었을 때만 내려 줍니다.
 * 답안은 같은 시트의 "답안" 탭(최신본)과 "기록" 탭(모든 저장 이력)에 쌓입니다.
 *
 * 설치 방법은 SETUP.md 를 보세요.
 */

const TZ = 'Asia/Seoul';
const SHEET = { CONFIG: '설정', PEOPLE: '응시자', PROBLEMS: '문제', ANSWERS: '답안', LOG: '기록' };
const MAX_FAILS = 10;          // 같은 수험번호로 이만큼 틀리면 15분 잠금
const LOCK_MIN = 15;
const MAX_ANSWER_CHARS = 20000; // 답 하나당 최대 글자 수

/* ───────── 진입점 ───────── */

function doGet() {
  return json_({ ok: true, service: 'SLO exam', now: new Date().toISOString() });
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'bad_request' }); }
  try {
    switch (req.action) {
      case 'status':  return json_(status_());
      case 'login':   return json_(login_(req));
      case 'problem': return json_(problem_(req));
      case 'save':    return json_(save_(req));
      default:        return json_({ ok: false, error: 'bad_action' });
    }
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'server', message: String(err && err.message || err) });
  }
}

/* ───────── 동작 ───────── */

// 로그인 없이: 시험 창(시작·종료)만 알려 줌
function status_() {
  const c = config_();
  return { ok: true, now: Date.now(), start: c.start, end: c.end, title: c.title };
}

function login_(req) {
  const c = config_();
  const who = auth_(req);
  if (!who.ok) return who;
  const now = Date.now();
  if (now < c.start) return { ok: false, error: 'not_started', start: c.start, now: now };

  // 개인 제한시간: 처음 들어온 시각부터 N분 (설정에 없으면 시험 종료 시각까지)
  const p = who.person;
  if (!p.first && now <= c.end) {
    p.first = now;
    setPerson_(p.row, { '첫 접속': new Date(now) });
  }
  const deadline = deadline_(c, p);
  const prob = problems_().map(x => ({ no: x.no, title: x.title, points: x.points, parts: x.parts, note: x.note, pages: x.files.length }));
  return {
    ok: true, now: now, start: c.start, end: c.end, deadline: deadline,
    closed: now > deadline + c.grace, name: p.name,
    submitted: !!p.final, problems: prob, answers: latestAnswers_(p.id)
  };
}

// 문제 이미지 한 장씩 (응답이 너무 커지지 않도록)
function problem_(req) {
  const c = config_();
  const who = auth_(req);
  if (!who.ok) return who;
  const now = Date.now();
  if (now < c.start) return { ok: false, error: 'not_started' };
  if (!who.person.first) return { ok: false, error: 'not_logged_in' };
  const pr = problems_().find(x => String(x.no) === String(req.no));
  if (!pr) return { ok: false, error: 'no_problem' };
  const i = Number(req.page || 0);
  const id = pr.files[i];
  if (!id) return { ok: false, error: 'no_page' };
  const blob = DriveApp.getFileById(id).getBlob();
  return { ok: true, no: pr.no, page: i, mime: blob.getContentType(), data: Utilities.base64Encode(blob.getBytes()) };
}

function save_(req) {
  const c = config_();
  const who = auth_(req);
  if (!who.ok) return who;
  const p = who.person;
  const now = Date.now();
  if (now < c.start || !p.first) return { ok: false, error: 'not_started' };
  const deadline = deadline_(c, p);
  if (now > deadline + c.grace) return { ok: false, error: 'closed', deadline: deadline };

  const keys = answerKeys_();
  const ans = {};
  const src = req.answers || {};
  keys.forEach(k => { if (src[k] != null) ans[k] = String(src[k]).slice(0, MAX_ANSWER_CHARS); });
  // 시트가 답을 수식(=…)이나 숫자로 바꾸지 않도록 앞에 ' 를 붙여 글자 그대로 저장
  const cell = v => (v === '' ? '' : "'" + v);
  const final = !!req.final;

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_(SHEET.ANSWERS);
    const head = ensureAnswerHeader_(sh, keys);
    const data = sh.getDataRange().getValues();
    let row = -1;
    for (let r = 1; r < data.length; r++) if (String(data[r][0]) === p.id) { row = r + 1; break; }
    const prev = row > 0 ? data[row - 1] : null;
    const out = head.map((h, j) => {
      if (h === '수험번호') return p.id;
      if (h === '저장 시각') return new Date(now);
      if (h === '최종 제출') return final ? '제출' : (prev ? prev[j] : '');
      if (h === '제출 횟수') return (prev ? Number(prev[j]) || 0 : 0) + (final ? 1 : 0);
      if (h in ans) return cell(ans[h]);
      return prev ? prev[j] : '';
    });
    if (row > 0) sh.getRange(row, 1, 1, out.length).setValues([out]);
    else sh.appendRow(out);
    sheet_(SHEET.LOG).appendRow([new Date(now), p.id, final ? '제출' : '자동 저장', JSON.stringify(ans)]);
    const upd = { '마지막 저장': new Date(now) };
    if (final) upd['최종 제출'] = new Date(now);
    setPerson_(p.row, upd);
  } finally {
    lock.releaseLock();
  }
  return { ok: true, savedAt: now, final: final, deadline: deadline };
}

/* ───────── 인증 ───────── */

function auth_(req) {
  const id = String(req.id || '').trim().toUpperCase();
  const code = String(req.code || '').trim().toUpperCase();
  if (!id) return { ok: false, error: 'no_id' };
  const cache = CacheService.getScriptCache();
  const fk = 'fail:' + id;
  const fails = Number(cache.get(fk) || 0);
  if (fails >= MAX_FAILS) return { ok: false, error: 'locked', minutes: LOCK_MIN };
  const p = findPerson_(id);
  if (!p || (p.code && p.code !== code)) {
    cache.put(fk, String(fails + 1), LOCK_MIN * 60);
    Utilities.sleep(400);
    return { ok: false, error: 'bad_login', needCode: true };
  }
  return { ok: true, person: p };
}

/* ───────── 시트 읽기/쓰기 ───────── */

function config_() {
  const rows = sheet_(SHEET.CONFIG).getDataRange().getValues();
  const m = {};
  rows.forEach(r => { if (r[0] !== '') m[String(r[0]).trim()] = r[1]; });
  const t = v => (v instanceof Date ? v.getTime() : new Date(String(v)).getTime());
  return {
    title: m['대회 이름'] || 'SLO',
    start: t(m['시작']),
    end: t(m['종료']),
    duration: Number(m['개인 제한시간(분)'] || 0),
    grace: Number(m['유예(초)'] || 120) * 1000
  };
}

function deadline_(c, p) {
  if (c.duration > 0 && p.first) return Math.min(c.end, p.first + c.duration * 60000);
  return c.end;
}

function headerIndex_(row) { const h = {}; row.forEach((v, i) => h[String(v).trim()] = i); return h; }

function findPerson_(id) {
  const rows = sheet_(SHEET.PEOPLE).getDataRange().getValues();
  const h = headerIndex_(rows[0]);
  for (let r = 1; r < rows.length; r++) {
    if (String(rows[r][h['수험번호']]).trim().toUpperCase() === id) {
      const f = rows[r][h['첫 접속']];
      return {
        row: r + 1, id: id,
        code: String(rows[r][h['인증코드']] || '').trim().toUpperCase(),
        name: rows[r][h['이름']] || '',
        first: f instanceof Date ? f.getTime() : (f ? new Date(f).getTime() : 0),
        final: rows[r][h['최종 제출']] || ''
      };
    }
  }
  return null;
}

function setPerson_(row, values) {
  const sh = sheet_(SHEET.PEOPLE);
  const h = headerIndex_(sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]);
  Object.keys(values).forEach(k => { if (k in h) sh.getRange(row, h[k] + 1).setValue(values[k]); });
}

function problems_() {
  const rows = sheet_(SHEET.PROBLEMS).getDataRange().getValues();
  const h = headerIndex_(rows[0]);
  return rows.slice(1).filter(r => r[h['번호']] !== '').map(r => ({
    no: r[h['번호']],
    title: String(r[h['제목']] || ''),
    points: Number(r[h['배점']] || 0),
    parts: String(r[h['소문항']] || '').split(',').map(s => s.trim()).filter(Boolean),
    files: String(r[h['이미지 파일 ID']] || '').split(',').map(s => s.trim()).filter(Boolean),
    note: String(r[h['안내']] || '')
  }));
}

// 답 칸 이름: 소문항이 없으면 "1", 있으면 "1a", "1b" …
function answerKeys_() {
  const k = [];
  problems_().forEach(p => { if (!p.parts.length) k.push(String(p.no)); else p.parts.forEach(x => k.push(p.no + x)); });
  return k;
}

function ensureAnswerHeader_(sh, keys) {
  const want = ['수험번호', '저장 시각', '최종 제출', '제출 횟수'].concat(keys);
  const last = sh.getLastColumn();
  const cur = last ? sh.getRange(1, 1, 1, last).getValues()[0].map(String) : [];
  const head = cur.filter(Boolean);
  want.forEach(w => { if (head.indexOf(w) < 0) head.push(w); });
  if (head.join('\u0001') !== cur.join('\u0001')) sh.getRange(1, 1, 1, head.length).setValues([head]);
  return head;
}

function latestAnswers_(id) {
  const sh = sheet_(SHEET.ANSWERS);
  if (sh.getLastRow() < 2) return {};
  const data = sh.getDataRange().getValues();
  const head = data[0].map(String);
  const keys = answerKeys_();
  for (let r = 1; r < data.length; r++) if (String(data[r][0]) === id) {
    const o = {};
    keys.forEach(k => { const j = head.indexOf(k); if (j >= 0 && data[r][j] !== '') o[k] = String(data[r][j]); });
    return o;
  }
  return {};
}

function sheet_(name) {
  const ss = SpreadsheetApp.getActive();
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ───────── 처음 한 번 실행: 탭과 예시 데이터 만들기 ───────── */

function setup() {
  const ss = SpreadsheetApp.getActive();
  const mk = (name, rows) => {
    let sh = ss.getSheetByName(name);
    if (sh && sh.getLastRow() > 0) return; // 이미 있으면 건드리지 않음
    sh = sh || ss.insertSheet(name);
    sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
    sh.setFrozenRows(1);
  };
  mk(SHEET.CONFIG, [
    ['항목', '값', '설명'],
    ['대회 이름', 'SLO 2027 (연습)', ''],
    ['시작', '2027-02-13T10:00:00+09:00', '이 시각 전에는 문제가 열리지 않음'],
    ['종료', '2027-02-14T22:00:00+09:00', '이 시각이 지나면 저장 불가'],
    ['개인 제한시간(분)', 0, '0이면 종료 시각까지. 예: 240이면 처음 들어온 때부터 4시간'],
    ['유예(초)', 120, '마감 직후 네트워크 지연을 봐주는 시간']
  ]);
  mk(SHEET.PEOPLE, [
    ['수험번호', '인증코드', '이름', '첫 접속', '마지막 저장', '최종 제출'],
    ['TEST-001', 'ABCD', '테스트', '', '', '']
  ]);
  mk(SHEET.PROBLEMS, [
    ['번호', '제목', '배점', '소문항', '이미지 파일 ID', '안내'],
    [1, '연습 문제', 10, 'a,b', '', '이미지 파일 ID 칸에 드라이브 파일 ID를 쉼표로 넣으세요']
  ]);
  mk(SHEET.ANSWERS, [['수험번호', '저장 시각', '최종 제출', '제출 횟수']]);
  mk(SHEET.LOG, [['시각', '수험번호', '종류', '답안(JSON)']]);
}
