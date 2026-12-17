/* 구글 로그인 + 서버(Apps Script) 호출. 여러 페이지에서 같이 씀 */
(() => {
const qs = new URLSearchParams(location.search);
// 테스트용: ?api=…&dev=1 은 이 탭에서 계속 유지
['api', 'dev'].forEach(k => { if (qs.get(k)) sessionStorage.setItem('slo-' + k, qs.get(k)); });
const API = sessionStorage.getItem('slo-api') || SLO.api;
const DEV = sessionStorage.getItem('slo-dev') === '1';
const KEY = 'slo-session';

const ERR = {
  bad_google: '구글 로그인을 확인하지 못했습니다. 다시 시도해 주십시오.',
  session: '로그인이 만료되었습니다. 다시 로그인해 주십시오.',
  not_registered: '참가 신청 내역이 없습니다. 먼저 내 정보에서 신청해 주십시오.',
  not_started: '아직 시험 시간이 아닙니다.',
  closed: '마감 시간이 지나 저장할 수 없습니다.',
  reg_before: '아직 신청 기간이 아닙니다.',
  reg_closed: '신청 기간이 끝났습니다.',
  form_missing: '이름과 카페 닉네임을 입력해 주십시오.',
  form_consent: '개인정보 수집·이용에 동의해야 신청할 수 있습니다.',
  form_guardian: '만 14세 미만은 보호자 동의가 필요합니다.',
  window_closed: '응시 시작 가능 시간이 지났습니다.',
  not_admin: '관리자 계정이 아닙니다.',
  network: '서버 연결하지 못했습니다. 인터넷 연결을 확인해 주십시오.',
  no_api: '신청·응시 서버가 아직 연결되지 않았습니다. 곧 열립니다.'
};

async function call(action, body = {}) {
  if (!API) return { ok: false, error: 'no_api' };
  try {
    const r = await fetch(API, { method: 'POST', body: JSON.stringify(Object.assign({ action }, body)) });
    return await r.json();
  } catch (e) { return { ok: false, error: 'network' }; }
}
const get = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } };
const set = v => v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY);

// 로그인된 상태로 서버 호출. 세션이 만료되면 저장된 세션을 지움
async function authed(action, body = {}) {
  const s = get();
  if (!s) return { ok: false, error: 'session' };
  const r = await call(action, Object.assign({ session: s.session }, body));
  if (!r.ok && r.error === 'session') set(null);
  return r;
}

async function useCredential(cred) {
  const r = await call('auth', { credential: cred });
  if (r.ok) set({ session: r.session, email: r.email });
  return r;
}

// el 안에 로그인 버튼을 그림. 로그인되면 onDone(r) (r = auth 응답)
let gisLoaded = null;
function signIn(el, onDone, onErr) {
  if (!API) { el.innerHTML = `<p class="muted">${ERR.no_api}</p>`; return; }
  const done = async cred => { const r = await useCredential(cred); r.ok ? onDone(r) : onErr && onErr(ERR[r.error] || '로그인에 실패했습니다.'); };
  if (DEV || !SLO.googleClientId) {
    if (!DEV) { el.innerHTML = `<p class="muted">${ERR.no_api}</p>`; return; }
    el.innerHTML = `<div class="row"><input class="in" style="text-transform:none" id="devEmail" placeholder="(테스트) 이메일"><button class="btn primary" id="devGo">테스트 로그인</button></div>`;
    el.querySelector('#devGo').onclick = () => done('dev:' + el.querySelector('#devEmail').value.trim());
    return;
  }
  gisLoaded = gisLoaded || new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = res; s.onerror = rej; document.head.append(s);
  });
  gisLoaded.then(() => {
    google.accounts.id.initialize({ client_id: SLO.googleClientId, callback: x => done(x.credential), auto_select: true, ux_mode: 'popup' });
    google.accounts.id.renderButton(el, { theme: 'filled_black', size: 'large', shape: 'pill', text: 'signin_with', locale: 'ko', width: 260 });
  }).catch(() => { el.innerHTML = `<p class="muted">구글 로그인을 불러오지 못했습니다. 새로고침해 주십시오.</p>`; });
}

function signOut() {
  set(null);
  try { google.accounts.id.disableAutoSelect(); } catch (e) {}
}

window.SLOAuth = { call, authed, get, signIn, signOut, ERR, API };
})();
