(function(){
const R = document.body.dataset.root || "./";
const here = document.body.dataset.page || "";
const MENU = [["about","대회 안내"],["register","참가 신청"],["exam","응시"],["practice","연습문제"],["archive","기출문제"],["winners","역대 수상자"],["stats","통계"]];
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
window.esc = esc;
// header
const nav = document.createElement("header");
nav.className = "nav";
nav.innerHTML = `<div class="wrap">
  <a class="brand" href="${R}"><img src="${R}assets/img/slo_logo_white.png" alt=""><span>SLO<br><small>Stelo Linguistics Olympiad</small></span></a>
  <button class="burger" aria-label="메뉴">☰</button>
  <nav class="menu">${MENU.map(([k,t]) => `<a href="${R}${k}/" class="${k===here?"on":""}">${t}</a>`).join("")}
  <a class="verify" href="${R}verify/">상장 진위 확인</a>
  <a class="me" href="${R}my/">내 정보</a></nav></div>`;
document.body.prepend(nav);
nav.querySelector(".burger").onclick = () => nav.querySelector(".menu").classList.toggle("open");
// footer
const f = document.createElement("footer");
f.innerHTML = `<div class="wrap"><img src="${R}assets/img/slo_logo_white.png" alt="">
  <div>스텔로 언어학 올림피아드 · Stelo Linguistics Olympiad<br>개인 주최 대회 · 주최 먀아 · 스텔로 커뮤니티 공식 행사가 아닙니다</div>
  <div class="r"><button type="button" class="motion-tg"></button> · <a href="${R}terms/">이용약관</a> · <a href="${R}privacy/">개인정보처리방침</a> · © ${new Date().getFullYear()} SLO</div></div>`;
document.body.append(f);
// 움직임 효과 설정 (홈 입장 모션). 기본: 켜짐, 단 기기에서 '동작 줄이기'를 쓰면 꺼짐
const motionOn = () => { const m = localStorage.getItem("slo-motion"); return m === "on" || (m !== "off" && !matchMedia("(prefers-reduced-motion: reduce)").matches); };
const mtg = f.querySelector(".motion-tg");
const mlabel = () => mtg.textContent = motionOn() ? "움직임 효과 끄기" : "움직임 효과 켜기";
mlabel();
mtg.onclick = () => { localStorage.setItem("slo-motion", motionOn() ? "off" : "on"); document.documentElement.classList.toggle("motion", motionOn()); mlabel(); };

// helpers
const D = s => new Date(s + "T00:00:00+09:00");
const ymd = s => s.split("-").map(Number);
const fmt = s => { const [y,m,d] = ymd(s); return `${m}. ${d}.`; };
const fmtY = s => { const [y,m,d] = ymd(s); return `${y}. ${m}. ${d}.`; };
const range = ([a,b]) => a === b ? fmt(a) : `${fmt(a)} – ${fmt(b)}`;
const today = () => new Date();
const dday = s => Math.ceil((D(s) - today()) / 864e5);
Object.assign(window, {D, fmt, fmtY, range, dday});

window.timeline = c => {
  const t = today();
  const steps = [
    ["REGISTRATION","참가 신청", range(c.registration), c.registration[0], c.registration[1]],
    ["OLYMPIAD","대회", range(c.contest), c.contest[0], c.contest[1]],
    ["AWARDS","시상", fmt(c.awards), c.awards, c.awards],
  ];
  let nowSet = false;
  return steps.map(([k,ko,d,a,b]) => {
    const end = new Date(D(b).getTime() + 864e5);
    let cls = "", badge = "";
    if (t >= end) cls = "done";
    else if (t >= D(a)) { cls = "now"; badge = "진행 중"; nowSet = true; }
    else if (!nowSet) { cls = "now"; badge = `D-${dday(a)}`; nowSet = true; }
    return `<div class="step ${cls}">${badge?`<span class="badge">${badge}</span>`:""}<div class="k">${k}</div><div class="t">${ko}</div><div class="d">${d}</div></div>`;
  }).join("");
};
window.regState = c => { const t = today(); if (t < D(c.registration[0])) return "before"; if (t >= new Date(D(c.registration[1]).getTime()+864e5)) return "closed"; return "open"; };
// 포스터 질감 요소마다 다른 부분을 쓰도록 위치를 흩어 줌 (글자로 정해지는 고정값)
window.scatterTexture = () => document.querySelectorAll('.btn.primary,.menu a.me,.step .badge,.step.now,.ticket .big').forEach(el => {
  let h = 0; for (const ch of (el.textContent || '') + el.className) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  el.style.setProperty('--tx', (h % 100) + '%'); el.style.setProperty('--ty', ((h >> 8) % 100) + '%');
});
setTimeout(scatterTexture, 0); new MutationObserver(() => scatterTexture()).observe(document.body, { childList: true, subtree: true });
window.emptyBox = (title, sub) => `<div class="empty"><b>${title}</b>${sub||""}</div>`;
window.tierOrder = ["대상","금상","은상","동상","장려상"];
})();
