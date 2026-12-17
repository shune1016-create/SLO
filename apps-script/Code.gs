/**
 * SLO 참가 신청 · 내 정보 · 온라인 응시 서버 (Google Apps Script)
 * ------------------------------------------------------------
 * 구글 시트에 붙어서 돌아갑니다. 참가자는 사이트에서 구글 계정으로 로그인하고,
 * 이 스크립트가 구글 로그인 토큰을 확인한 뒤 자체 세션 토큰을 내어 줍니다.
 * 문제 이미지는 본인 드라이브에 비공개로 두고, 시험 시간에 로그인한 신청자에게만 보냅니다.
 *
 * 설치 방법은 SETUP.md 를 보세요.
 */

const VERSION = '2026-12-17-window';
const SHEET = { CONFIG: '설정', PEOPLE: '응시자', PROBLEMS: '문제', ANSWERS: '답안', LOG: '기록' };
const SESSION_HOURS = 12;
const MAX_ANSWER_CHARS = 20000;
const PEOPLE_HEAD = ['수험번호', '이메일', '이름', '카페 닉네임', '학년', '명단 공개', '14세 미만', '신청 시각', '상태', '상장 번호', '첫 접속', '마지막 저장', '최종 제출'];
const PUBLISH = ['이름 공개', '닉네임만', '비공개'];

/* ───────── 진입점 ───────── */

function doGet() {
  return json_({ ok: true, service: 'SLO', version: VERSION, now: Date.now() });
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'bad_request' }); }
  try {
    const f = {
      status: status_, auth: auth_, me: me_, register: register_,
      exam: exam_, problem: problem_, save: save_, admin: admin_
    }[req.action];
    return json_(f ? f(req) : { ok: false, error: 'bad_action' });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'server', message: String(err && err.message || err) });
  }
}

/* ───────── 공개 정보 ───────── */

function status_() {
  const c = config_();
  return { ok: true, now: Date.now(), title: c.title, regStart: c.regStart, regEnd: c.regEnd, start: c.start, end: c.end };
}

/* ───────── 로그인 ───────── */

// 구글 로그인 버튼이 준 ID 토큰을 확인하고 세션 토큰을 돌려줌
function auth_(req) {
  const c = config_();
  const g = verifyGoogle_(String(req.credential || ''), c.clientId);
  if (!g) return { ok: false, error: 'bad_google' };
  const session = makeSession_(g.email);
  return Object.assign({ session: session, email: g.email, googleName: g.name || '' }, me_({ session: session }));
}

function verifyGoogle_(credential, clientId) {
  if (!credential || !clientId) return null;
  const r = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(credential), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return null;
  const t = JSON.parse(r.getContentText());
  const okIss = t.iss === 'accounts.google.com' || t.iss === 'https://accounts.google.com';
  if (t.aud !== clientId || !okIss || String(t.email_verified) !== 'true' || Number(t.exp) * 1000 < Date.now()) return null;
  return { email: String(t.email).toLowerCase(), name: t.name };
}

function secret_() {
  const p = PropertiesService.getScriptProperties();
  let s = p.getProperty('SESSION_SECRET');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); p.setProperty('SESSION_SECRET', s); }
  return s;
}
function sign_(s) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(s, secret_())).replace(/=+$/, '');
}
function makeSession_(email) {
  const body = Utilities.base64EncodeWebSafe(email + '|' + (Date.now() + SESSION_HOURS * 3600e3)).replace(/=+$/, '');
  return body + '.' + sign_(body);
}
// 세션 토큰 → 이메일 (위조·만료면 null)
function session_(tok) {
  const parts = String(tok || '').split('.');
  if (parts.length !== 2 || sign_(parts[0]) !== parts[1]) return null;
  const raw = Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString();
  const i = raw.lastIndexOf('|');
  if (Number(raw.slice(i + 1)) < Date.now()) return null;
  return raw.slice(0, i);
}
function who_(req) {
  const email = session_(req.session);
  if (!email) return { ok: false, error: 'session' };
  return { ok: true, email: email, person: findPerson_(email), admin: config_().admins.indexOf(email) >= 0 };
}

/* ───────── 내 정보 · 참가 신청 ───────── */

function me_(req) {
  const w = who_(req);
  if (!w.ok) return w;
  const c = config_();
  const now = Date.now();
  const reg = now < c.regStart ? 'before' : now > c.regEnd ? 'closed' : 'open';
  const p = w.person;
  return {
    ok: true, now: now, email: w.email, regState: reg, regStart: c.regStart, regEnd: c.regEnd,
    start: c.start, end: c.end, title: c.title,
    me: p ? publicPerson_(p) : null, admin: w.admin, duration: c.duration
  };
}

function publicPerson_(p) {
  return { no: p.no, started: !!p.first, name: p.name, nick: p.nick, grade: p.grade, publish: p.publish, under14: p.under14, at: p.at, state: p.state, cert: p.cert, submitted: !!p.final };
}

function register_(req) {
  const w = who_(req);
  if (!w.ok) return w;
  const c = config_();
  const now = Date.now();
  if (!w.admin && now < c.regStart) return { ok: false, error: 'reg_before' };
  if (!w.admin && now > c.regEnd) return { ok: false, error: 'reg_closed' };
  const f = req.form || {};
  const clean = (v, n) => String(v || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
  const name = clean(f.name, 30), nick = clean(f.nick, 30), grade = clean(f.grade, 20);
  const publish = PUBLISH.indexOf(f.publish) >= 0 ? f.publish : '비공개';
  if (!name || !nick) return { ok: false, error: 'form_missing' };
  if (!f.consent) return { ok: false, error: 'form_consent' };
  if (f.under14 && !f.guardian) return { ok: false, error: 'form_guardian' };
  const txt = v => (v === '' ? '' : "'" + v); // 시트가 수식·숫자로 바꾸지 않게

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_(SHEET.PEOPLE);
    const p = findPerson_(w.email);
    if (p) {
      setPerson_(p.row, { '이름': txt(name), '카페 닉네임': txt(nick), '학년': txt(grade), '명단 공개': publish, '14세 미만': f.under14 ? '예(보호자 동의)' : '' });
    } else {
      const rows = sh.getDataRange().getValues();
      const h = headerIndex_(rows[0]);
      let max = 0;
      for (let r = 1; r < rows.length; r++) max = Math.max(max, Number(rows[r][h['수험번호']]) || 0);
      const no = ('00' + (max + 1)).slice(-3);
      const rec = { '수험번호': "'" + no, '이메일': w.email, '이름': txt(name), '카페 닉네임': txt(nick), '학년': txt(grade),
        '명단 공개': publish, '14세 미만': f.under14 ? '예(보호자 동의)' : '', '신청 시각': new Date(now), '상태': '신청 완료' };
      sh.appendRow(PEOPLE_HEAD.map(k => (k in rec ? rec[k] : '')).concat(new Array(Math.max(0, rows[0].length - PEOPLE_HEAD.length)).fill('')));
    }
  } finally {
    lock.releaseLock();
  }
  return me_(req);
}

/* ───────── 응시 ───────── */

function exam_(req) {
  const w = who_(req);
  if (!w.ok) return w;
  const p = w.person;
  if (!p || p.state === '취소') return { ok: false, error: 'not_registered' };
  const c = config_();
  const now = Date.now();
  if (!w.admin && now < c.start) return { ok: false, error: 'not_started', start: c.start, now: now };
  if (!p.first && now > c.end && !w.admin) return { ok: false, error: 'window_closed', end: c.end };
  if (!p.first) { p.first = now; setPerson_(p.row, { '첫 접속': new Date(now) }); }
  const deadline = w.admin ? Math.max(deadline_(c, p), now + 3 * 3600e3) : deadline_(c, p);
  return {
    ok: true, now: now, start: c.start, end: c.end, deadline: deadline, admin: w.admin,
    closed: now > deadline + c.grace, no: p.no, name: p.name, submitted: !!p.final,
    problems: problems_().map(x => ({ no: x.no, title: x.title, points: x.points, parts: x.parts, note: x.note, pages: x.files.length })),
    answers: latestAnswers_(p.no)
  };
}

function problem_(req) {
  const w = who_(req);
  if (!w.ok) return w;
  const p = w.person;
  if (!w.admin && (!p || !p.first || Date.now() < config_().start)) return { ok: false, error: 'not_started' };
  const pr = problems_().find(x => String(x.no) === String(req.no));
  if (!pr) return { ok: false, error: 'no_problem' };
  const i = Number(req.page || 0);
  if (!pr.files[i]) return { ok: false, error: 'no_page' };
  const blob = DriveApp.getFileById(pr.files[i]).getBlob();
  return { ok: true, no: pr.no, page: i, mime: blob.getContentType(), data: Utilities.base64Encode(blob.getBytes()) };
}

function save_(req) {
  const w = who_(req);
  if (!w.ok) return w;
  const p = w.person;
  if (!p) return { ok: false, error: 'not_registered' };
  const c = config_();
  const now = Date.now();
  if (!w.admin && (now < c.start || !p.first)) return { ok: false, error: 'not_started' };
  const deadline = w.admin ? now + 3 * 3600e3 : deadline_(c, p);
  if (now > deadline + c.grace) return { ok: false, error: 'closed', deadline: deadline };

  const keys = answerKeys_();
  const ans = {};
  const src = req.answers || {};
  keys.forEach(k => { if (src[k] != null) ans[k] = String(src[k]).slice(0, MAX_ANSWER_CHARS); });
  const cell = v => (v === '' ? '' : "'" + v);
  const final = !!req.final;

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_(SHEET.ANSWERS);
    const head = ensureAnswerHeader_(sh, keys);
    const data = sh.getDataRange().getValues();
    let row = -1;
    for (let r = 1; r < data.length; r++) if (String(data[r][0]) === p.no) { row = r + 1; break; }
    const prev = row > 0 ? data[row - 1] : null;
    const out = head.map((h, j) => {
      if (h === '수험번호') return "'" + p.no;
      if (h === '저장 시각') return new Date(now);
      if (h === '최종 제출') return final ? '제출' : (prev ? prev[j] : '');
      if (h === '제출 횟수') return (prev ? Number(prev[j]) || 0 : 0) + (final ? 1 : 0);
      if (h in ans) return cell(ans[h]);
      return prev ? prev[j] : '';
    });
    if (row > 0) sh.getRange(row, 1, 1, out.length).setValues([out]);
    else sh.appendRow(out);
    sheet_(SHEET.LOG).appendRow([new Date(now), "'" + p.no, final ? '제출' : '자동 저장', JSON.stringify(ans)]);
    const upd = { '마지막 저장': new Date(now) };
    if (final) upd['최종 제출'] = new Date(now);
    setPerson_(p.row, upd);
  } finally {
    lock.releaseLock();
  }
  return { ok: true, savedAt: now, final: final, deadline: deadline };
}

/* ───────── 관리자 현황 ───────── */

function admin_(req) {
  const w = who_(req);
  if (!w.ok) return w;
  if (!w.admin) return { ok: false, error: 'not_admin' };
  const c = config_();
  const rows = sheet_(SHEET.PEOPLE).getDataRange().getValues();
  const h = headerIndex_(rows[0]);
  const ms = v => (v instanceof Date ? v.getTime() : (v ? new Date(v).getTime() : 0));
  const people = rows.slice(1).filter(r => r[h['이메일']]).map(r => ({
    no: String(r[h['수험번호']]), email: String(r[h['이메일']]), name: String(r[h['이름']] || ''),
    nick: String(r[h['카페 닉네임']] || ''), grade: String(r[h['학년']] || ''), publish: String(r[h['명단 공개']] || ''),
    under14: String(r[h['14세 미만']] || ''), state: String(r[h['상태']] || ''),
    at: ms(r[h['신청 시각']]), first: ms(r[h['첫 접속']]), last: ms(r[h['마지막 저장']]), final: ms(r[h['최종 제출']])
  }));
  return { ok: true, now: Date.now(), config: { title: c.title, regStart: c.regStart, regEnd: c.regEnd, start: c.start, end: c.end, awards: c.awards },
    problems: problems_().map(x => ({ no: x.no, title: x.title, points: x.points, parts: x.parts, pages: x.files.length })), people: people };
}

/* ───────── 시트 읽기/쓰기 ───────── */

function config_() {
  const rows = sheet_(SHEET.CONFIG).getDataRange().getValues();
  const m = {};
  rows.forEach(r => { if (r[0] !== '') m[String(r[0]).trim()] = r[1]; });
  const t = v => (v instanceof Date ? v.getTime() : new Date(String(v)).getTime());
  return {
    title: m['대회 이름'] || 'SLO',
    clientId: String(m['구글 클라이언트 ID'] || '').trim(),
    regStart: t(m['신청 시작']),
    regEnd: t(m['신청 마감']),
    start: t(m['시험 시작']),
    end: t(m['시험 종료']),
    duration: Number(m['개인 제한시간(분)'] || 0),
    grace: Number(m['유예(초)'] || 120) * 1000,
    awards: t(m['시상일']),
    keepDays: Number(m['보관 기간(일)'] || 365),
    admins: String(m['관리자 이메일'] || '').toLowerCase().split(/[,\s]+/).filter(Boolean)
  };
}

function deadline_(c, p) {
  // 시작 가능 기간 안에 시작했으면 기간이 끝나도 개인 제한시간을 다 씀
  if (c.duration > 0 && p.first) return p.first + c.duration * 60000;
  return c.end;
}

function headerIndex_(row) { const h = {}; row.forEach((v, i) => h[String(v).trim()] = i); return h; }

function findPerson_(email) {
  const rows = sheet_(SHEET.PEOPLE).getDataRange().getValues();
  const h = headerIndex_(rows[0]);
  const ms = v => (v instanceof Date ? v.getTime() : (v ? new Date(v).getTime() : 0));
  for (let r = 1; r < rows.length; r++) {
    const x = rows[r];
    if (String(x[h['이메일']]).trim().toLowerCase() === email) {
      const n = x[h['수험번호']];
      return {
        row: r + 1, email: email,
        no: typeof n === 'number' ? ('00' + n).slice(-3) : String(n),
        name: String(x[h['이름']] || ''), nick: String(x[h['카페 닉네임']] || ''), grade: String(x[h['학년']] || ''),
        publish: String(x[h['명단 공개']] || ''), under14: !!x[h['14세 미만']], at: ms(x[h['신청 시각']]), state: String(x[h['상태']] || ''),
        cert: String(x[h['상장 번호']] || ''), first: ms(x[h['첫 접속']]), final: x[h['최종 제출']] || ''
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

function latestAnswers_(no) {
  const sh = sheet_(SHEET.ANSWERS);
  if (sh.getLastRow() < 2) return {};
  const data = sh.getDataRange().getValues();
  const head = data[0].map(String);
  const keys = answerKeys_();
  for (let r = 1; r < data.length; r++) if (String(data[r][0]) === no) {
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

/* ───────── 자동 파기 ─────────
 * 매일 한 번 트리거로 돌아갑니다. 시상일로부터 '보관 기간(일)'이 지나면
 * 응시자·답안·기록 탭의 내용(머리글 제외)을 모두 지웁니다.
 * 상장 진위 확인 정보는 이 시트가 아니라 사이트(verify/)에 있으므로 그대로 남습니다.
 */
function purgeExpired() {
  const c = config_();
  if (!c.awards || isNaN(c.awards)) return 'no_awards_date';
  const due = c.awards + c.keepDays * 864e5;
  if (Date.now() < due) return 'not_yet';
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let n = 0;
  try {
    [SHEET.PEOPLE, SHEET.ANSWERS, SHEET.LOG].forEach(name => {
      const sh = sheet_(name);
      const rows = sh.getLastRow() - 1;
      if (rows > 0) { sh.deleteRows(2, rows); n += rows; }
    });
  } finally {
    lock.releaseLock();
  }
  if (n) console.log('자동 파기: ' + n + '행 삭제');
  return 'purged ' + n;
}

function installPurgeTrigger_() {
  const has = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'purgeExpired');
  if (!has) ScriptApp.newTrigger('purgeExpired').timeBased().everyDays(1).atHour(4).inTimezone('Asia/Seoul').create();
}

/* ───────── 처음 한 번 실행: 탭과 예시 데이터 만들기 ───────── */

function setup() {
  const ss = SpreadsheetApp.getActive();
  const mk = (name, rows, textCols) => {
    let sh = ss.getSheetByName(name);
    if (sh && sh.getLastRow() > 0) return;
    sh = sh || ss.insertSheet(name);
    sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
    sh.setFrozenRows(1);
  };
  mk(SHEET.CONFIG, [
    ['항목', '값', '설명'],
    ['대회 이름', 'SLO 2027', ''],
    ['구글 클라이언트 ID', '', 'SETUP.md 2단계에서 만든 OAuth 클라이언트 ID'],
    ['신청 시작', '2027-01-04T00:00:00+09:00', ''],
    ['신청 마감', '2027-01-31T23:59:59+09:00', ''],
    ['시험 시작', '2027-02-13T00:00:00+09:00', '이 시각부터 응시를 시작할 수 있음'],
    ['시험 종료', '2027-02-15T00:00:00+09:00', '이 시각 이후에는 새로 시작할 수 없음 (이미 시작한 사람은 개인 제한시간까지 응시)'],
    ['개인 제한시간(분)', 180, '시작한 때부터 이 시간 동안 응시. 0이면 시험 종료 시각까지'],
    ['유예(초)', 120, '마감 직후 네트워크 지연을 봐주는 시간'],
    ['시상일', '2027-02-17T00:00:00+09:00', '자동 파기 기준일'],
    ['보관 기간(일)', 365, '시상일로부터 이 기간이 지나면 응시자·답안·기록을 자동으로 지움'],
    ['관리자 이메일', '', '쉼표로 여러 개. 이 계정은 기간과 관계없이 신청·응시 테스트를 할 수 있고 /admin/ 현황을 볼 수 있음']
  ]);
  // 예전 버전으로 만든 설정 탭에 새 항목 보충
  const cs = ss.getSheetByName(SHEET.CONFIG);
  const have = cs.getDataRange().getValues().map(r => String(r[0]).trim());
  [['시상일', '2027-02-17T00:00:00+09:00', '자동 파기 기준일'],
   ['보관 기간(일)', 365, '시상일로부터 이 기간이 지나면 응시자·답안·기록을 자동으로 지움'],
   ['관리자 이메일', '', '쉼표로 여러 개. 이 계정은 기간과 관계없이 신청·응시 테스트를 할 수 있고 /admin/ 현황을 볼 수 있음']]
    .forEach(r => { if (have.indexOf(r[0]) < 0) cs.appendRow(r); });
  installPurgeTrigger_();
  mk(SHEET.PEOPLE, [PEOPLE_HEAD]);
  mk(SHEET.PROBLEMS, [
    ['번호', '제목', '배점', '소문항', '이미지 파일 ID', '안내'],  // 안내: 응시 화면 문제 제목 아래에 보이는 문구(비워 두면 안 보임)
    [1, '연습 문제', 10, 'a,b', '', '']
  ]);
  mk(SHEET.ANSWERS, [['수험번호', '저장 시각', '최종 제출', '제출 횟수']]);
  mk(SHEET.LOG, [['시각', '수험번호', '종류', '답안(JSON)']]);
}
