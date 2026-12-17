(() => {
const A = SLOAuth, ERR = A.ERR;
const $ = id => document.getElementById(id);
const LS = 'slo-exam:';
let S = null;           // 응시 상태 {no, deadline, end, problems, ...}
let skew = 0;           // 서버 시각 - 내 시각
let dirty = false, saving = false, saveTimer = null;
const now = () => Date.now() + skew;
const kst = ms => new Date(ms).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' });
const hms = ms => { ms = Math.max(0, ms); const s = Math.floor(ms / 1000); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(x => String(x).padStart(2, '0')).join(':'); };

// 로그인 전: 잠긴 문제 자리
const c0 = SLO.contests[0];
if (c0.examMinutes) { const e = new Date(c0.contest[1] + 'T' + (c0.examHours || ['', '22:00'])[1] + ':00+09:00'); $('timeRule').textContent = `시험 기간 안에 원하는 때 시작하면, 시작한 순간부터 ${c0.examMinutes / 60}시간 동안 응시할 수 있습니다. 시험 종료 시각을 넘길 수는 없으므로, ${c0.examMinutes / 60}시간을 모두 쓰려면 늦어도 ${kst(e.getTime() - c0.examMinutes * 60000)}까지 시작해야 합니다.`; }
$('ttl').textContent = c0.name + ' 응시';
$('probs').innerHTML = Array.from({ length: c0.problemCount || 6 }, (_, i) =>
  `<div class="card prob locked"><div class="body"><div class="ph"><h3>문제 #${i + 1}</h3></div><div class="fake"></div></div></div>`).join('');
A.call('status').then(r => {
  if (!r.ok) { if (r.error === 'no_api') $('window').textContent = ERR.no_api; return; }
  skew = r.now - Date.now();
  $('window').textContent = `시험 시간: ${kst(r.start)} ~ ${kst(r.end)}`;
});

// 로그인돼 있으면 바로 입장 시도, 아니면 구글 로그인 버튼
function showLogin(msg) {
  $('login').style.display = '';
  $('err').textContent = msg || '';
  A.signIn($('gbtn'), () => enter(), m => $('err').textContent = m);
}
if (A.get()) enter(); else showLogin();

async function enter(confirmed) {
  $('err').textContent = '확인 중…';
  if (!confirmed) {
    // 아직 시작하지 않았으면 타이머가 시작된다는 것을 먼저 알림
    const m = await A.authed('me');
    if (m.ok && m.me && m.me.started === false && m.now >= m.start && m.now <= m.end) {
      const mins = m.duration || c0.examMinutes || 0;
      const left = Math.floor((m.end - m.now) / 60000);
      $('login').style.display = ''; $('gbtn').innerHTML = '';
      $('err').innerHTML = '';
      $('login').querySelector('h3').textContent = '응시 시작';
      $('login').querySelector('p').innerHTML = mins
        ? `"시작하기"를 누르면 <b>${mins / 60 >= 1 && mins % 60 === 0 ? mins / 60 + '시간' : mins + '분'}</b> 타이머가 시작되며, 멈추거나 되돌릴 수 없습니다.` + (left < mins ? ` 시험 종료(${kst(m.end)})까지 ${left}분밖에 남지 않아, 종료 시각에 마감됩니다.` : '')
        : '"시작하기"를 누르면 문제가 열립니다.';
      $('gbtn').innerHTML = '<button class="btn primary" id="startBtn">시작하기</button>';
      $('startBtn').onclick = () => enter(true);
      return;
    }
    if (m.ok && !m.me && !m.admin) { $('err').innerHTML = ERR.not_registered + ' <a href="../my/">내 정보로 가기</a>'; $('gbtn').innerHTML = ''; return; }
  }
  const r = await A.authed('exam');
  if (!r.ok) {
    if (r.error === 'session') return showLogin(ERR.session);
    let m = ERR[r.error] || '오류가 발생했습니다. 잠시 뒤에 다시 시도해 주십시오.';
    if (r.error === 'not_started' && r.start) m += ` 시작: ${kst(r.start)}`;
    if (r.error === 'not_registered') m += ' <a href="../my/">내 정보로 가기</a>';
    $('login').style.display = ''; $('gbtn').innerHTML = ''; $('err').innerHTML = m;
    return;
  }
  skew = r.now - Date.now();
  S = r; S.id = r.no;
  open();
}

function key(p, part) { return String(p.no) + (part || ''); }
function local() { return JSON.parse(localStorage.getItem(LS + S.id) || '{}'); }
function setLocal(o) { localStorage.setItem(LS + S.id, JSON.stringify(o)); }

function open() {
  $('login').style.display = 'none';
  $('sub').textContent = S.name ? `${S.name} 님, 행운을 빕니다.` : '행운을 빕니다.';
  $('who').textContent = '수험번호 ' + S.no + (S.admin ? ' · 관리자 테스트' : '');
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
        <div class="box" contenteditable="plaintext-only" spellcheck="false" data-k="${esc(key(p, x))}" data-ph="여기에 답과 풀이를 쓰십시오"></div></div>`).join('')}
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
    const r = await A.authed('problem', { no: p.no, page: i });
    if (r.ok) { const img = new Image(); img.alt = `문제 #${p.no} ${i + 1}쪽`; img.src = `data:${r.mime};base64,${r.data}`; el.replaceWith(img); }
    else el.textContent = '문제를 불러오지 못했습니다. 새로고침해 주십시오.';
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
  const r = await A.authed('save', { answers: collect(), final });
  saving = false;
  if (r.ok) {
    dirty = false;
    $('saveState').textContent = `서버 저장됨 ${new Date(r.savedAt).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul' })}`;
    if (final) { S.submitted = true; showDone(r.savedAt); }
  } else {
    $('saveState').textContent = '⚠ ' + (ERR[r.error] || '저장 실패') + (r.error === 'network' ? ' (이 기기에는 남아 있습니다)' : '');
    if (r.error === 'closed') lockAll();
    if (r.error === 'session') { $('saveState').textContent = '⚠ 로그인이 만료되었습니다. 답은 이 기기에 남아 있습니다. 새로고침한 뒤 다시 로그인해 주십시오.'; }
  }
  return r;
}

function showDone(at) {
  const d = $('doneCard'); d.style.display = 'block';
  d.innerHTML = `<h3 style="color:#8fe3a8">✓ 답안이 제출되었습니다</h3><p>${at ? new Date(at).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) + '에 제출했습니다. ' : ''}마감 전까지는 수정해서 다시 제출할 수 있습니다.</p>`;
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
  $('mtext').textContent = `${Object.keys(a).length}칸 중 ${n}칸에 답을 썼습니다. 마감 전까지는 다시 제출할 수 있습니다.`;
  $('modal').classList.add('on');
};
$('mno').onclick = () => $('modal').classList.remove('on');
$('mok').onclick = async () => { $('modal').classList.remove('on'); await save(true); };
window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
})();
