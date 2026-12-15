(() => {
const API = (new URLSearchParams(location.search).get('api')) || SLO.examApi;
const $ = id => document.getElementById(id);
const LS = 'slo-exam:';
let S = null;           // 로그인 상태 {id, code, deadline, end, problems, closed}
let skew = 0;           // 서버 시각 - 내 시각
let dirty = false, saving = false, saveTimer = null, lastSaved = 0;
const ERR = {
  bad_login: '수험번호나 인증코드가 맞지 않아요.',
  locked: '여러 번 틀려서 잠시 잠겼어요. 15분 뒤에 다시 시도하세요.',
  not_started: '아직 시험 시간이 아니에요.',
  closed: '마감 시간이 지나 저장할 수 없어요.',
  no_id: '수험번호를 넣어 주세요.',
  network: '서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.',
  no_api: '응시 서버가 아직 연결되지 않았어요.'
};
async function call(action, body = {}) {
  if (!API) return { ok: false, error: 'no_api' };
  try {
    const r = await fetch(API, { method: 'POST', body: JSON.stringify(Object.assign({ action }, body)) });
    return await r.json();
  } catch (e) { return { ok: false, error: 'network' }; }
}
const now = () => Date.now() + skew;
const kst = ms => new Date(ms).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' });
const hms = ms => { ms = Math.max(0, ms); const s = Math.floor(ms / 1000); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(x => String(x).padStart(2, '0')).join(':'); };

// 로그인 전: 잠긴 문제 자리
const c0 = SLO.contests[0];
$('ttl').textContent = c0.name + ' 응시';
$('probs').innerHTML = Array.from({ length: c0.problemCount || 6 }, (_, i) =>
  `<div class="card prob locked"><div class="body"><div class="ph"><h3>문제 #${i + 1}</h3></div><div class="fake"></div></div></div>`).join('');
call('status').then(r => {
  if (!r.ok) { if (r.error === 'no_api') $('window').textContent = ERR.no_api; return; }
  skew = r.now - Date.now();
  $('window').textContent = `시험 시간: ${kst(r.start)} ~ ${kst(r.end)}`;
});

// 저장된 입장 정보로 자동 입장 (새로고침 대비)
const saved = JSON.parse(sessionStorage.getItem(LS + 'login') || 'null');
if (saved) { $('qid').value = saved.id; $('qcode').value = saved.code; login(); }
$('lf').onsubmit = e => { e.preventDefault(); login(); };

async function login() {
  const id = $('qid').value.trim().toUpperCase(), code = $('qcode').value.trim().toUpperCase();
  $('err').textContent = ''; $('go').disabled = true; $('go').textContent = '확인 중…';
  const r = await call('login', { id, code });
  $('go').disabled = false; $('go').textContent = '입장';
  if (!r.ok) {
    $('err').textContent = ERR[r.error] || '문제가 생겼어요. 잠시 뒤에 다시 시도해 주세요.';
    if (r.error === 'not_started' && r.start) $('err').textContent += ` 시작: ${kst(r.start)}`;
    return;
  }
  sessionStorage.setItem(LS + 'login', JSON.stringify({ id, code }));
  skew = r.now - Date.now();
  S = Object.assign(r, { id, code });
  open();
}

function key(p, part) { return String(p.no) + (part || ''); }
function local() { return JSON.parse(localStorage.getItem(LS + S.id) || '{}'); }
function setLocal(o) { localStorage.setItem(LS + S.id, JSON.stringify(o)); }

function open() {
  $('login').style.display = 'none';
  $('sub').textContent = S.name ? `${S.name} 님, 행운을 빌어요.` : '행운을 빌어요.';
  $('who').textContent = S.id;
  $('bar').classList.add('on');
  // 서버 답 + 이 기기 답 합치기 (이 기기 쪽이 더 최신일 수 있음)
  const loc = local(), ans = Object.assign({}, S.answers || {}, loc.answers || {});
  if (loc.answers && JSON.stringify(loc.answers) !== JSON.stringify(Object.assign({}, S.answers, loc.answers))) dirty = true;
  $('probs').innerHTML = S.problems.map(p => {
    const parts = p.parts.length ? p.parts : [''];
    return `<div class="card prob locked" id="pb${p.no}"><div class="body">
      <div class="ph"><h3>문제 #${esc(p.no)}${p.title ? '. ' + esc(p.title) : ''}</h3><span class="pill gold">${p.points}점</span></div>
      ${p.note ? `<p class="muted">${esc(p.note)}</p>` : ''}
      <div class="pages">${Array.from({ length: p.pages }, (_, i) => `<div class="loading" id="pg${p.no}_${i}">문제 불러오는 중…</div>`).join('')}</div>
      ${parts.map(x => `<div class="ans"><label>${x ? `(${esc(x)})` : '답'}</label>
        <div class="box" contenteditable="plaintext-only" spellcheck="false" data-k="${esc(key(p, x))}" data-ph="여기에 답과 풀이를 쓰세요"></div></div>`).join('')}
    </div></div>`;
  }).join('');
  document.querySelectorAll('.box').forEach(b => {
    if (b.contentEditable !== 'plaintext-only') b.contentEditable = 'true';
    b.textContent = ans[b.dataset.k] || '';
    b.addEventListener('input', onEdit);
    b.addEventListener('paste', e => { e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text')); });
  });
  requestAnimationFrame(() => setTimeout(() => document.querySelectorAll('.prob.locked').forEach((el, i) => setTimeout(() => el.classList.remove('locked'), i * 120)), 60));
  loadPages();
  if (S.submitted) showDone();
  tick(); setInterval(tick, 1000);
  setInterval(() => { if (dirty) save(false); }, 60000);
  if (dirty) save(false);
}

async function loadPages() {
  for (const p of S.problems) for (let i = 0; i < p.pages; i++) {
    const el = $(`pg${p.no}_${i}`);
    const r = await call('problem', { id: S.id, code: S.code, no: p.no, page: i });
    if (r.ok) { const img = new Image(); img.alt = `문제 #${p.no} ${i + 1}쪽`; img.src = `data:${r.mime};base64,${r.data}`; el.replaceWith(img); }
    else el.textContent = '문제를 불러오지 못했어요. 새로고침해 주세요.';
  }
}

function collect() { const o = {}; document.querySelectorAll('.box').forEach(b => o[b.dataset.k] = b.innerText.replace(/\n$/, '')); return o; }
function onEdit() {
  dirty = true;
  setLocal({ answers: collect(), at: now() });
  $('saveState').textContent = '이 기기에 저장됨 · 서버 저장 대기';
  clearTimeout(saveTimer); saveTimer = setTimeout(() => save(false), 5000);
}

async function save(final) {
  if (saving) { if (final) setTimeout(() => save(true), 500); return; }
  saving = true;
  $('saveState').textContent = final ? '제출하는 중…' : '서버에 저장하는 중…';
  const r = await call('save', { id: S.id, code: S.code, answers: collect(), final });
  saving = false;
  if (r.ok) {
    dirty = false; lastSaved = r.savedAt;
    $('saveState').textContent = `서버 저장됨 ${new Date(r.savedAt).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul' })}`;
    if (final) { S.submitted = true; showDone(r.savedAt); }
  } else {
    $('saveState').textContent = '⚠ ' + (ERR[r.error] || '저장 실패') + (r.error === 'network' ? ' (이 기기에는 남아 있어요)' : '');
    if (r.error === 'closed') lockAll();
  }
  return r;
}

function showDone(at) {
  const d = $('doneCard'); d.style.display = 'block';
  d.innerHTML = `<h3 style="color:#8fe3a8">✓ 답안이 제출되었어요</h3><p>${at ? new Date(at).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) + '에 제출했어요. ' : ''}마감 전까지는 고쳐서 다시 제출할 수 있어요.</p>`;
  $('submitBtn').textContent = '다시 제출';
}

function lockAll() {
  document.querySelectorAll('.box').forEach(b => b.contentEditable = 'false');
  $('submitBtn').disabled = true; $('submitBtn').classList.add('disabled');
  $('clock').textContent = '마감'; $('clock').className = 'clock over';
}

function tick() {
  const left = S.deadline - now();
  const c = $('clock');
  if (left <= 0) { lockAll(); return; }
  c.textContent = hms(left);
  c.className = 'clock' + (left < 10 * 60e3 ? ' warn' : '');
}

$('submitBtn').onclick = () => {
  const a = collect(), n = Object.values(a).filter(v => v.trim()).length;
  $('mtext').textContent = `${Object.keys(a).length}칸 중 ${n}칸에 답을 썼어요. 마감 전까지는 다시 제출할 수 있어요.`;
  $('modal').classList.add('on');
};
$('mno').onclick = () => $('modal').classList.remove('on');
$('mok').onclick = async () => { $('modal').classList.remove('on'); await save(true); };
window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
})();
