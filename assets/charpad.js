/* 특수 문자 입력기: 답안 칸(.box)에 포커스가 가면 화면 아래에 나타납니다.
   누르면 커서 위치에 들어가고, 포커스와 모바일 키보드는 그대로 유지됩니다. */
(function () {
    const MARKS = [
    ['\u0301', '양음 부호 á'], ['\u0300', '억음 부호 à'], ['\u0302', '곡절 부호 â'], ['\u030C', '하첵 ǎ'],
    ['\u0303', '물결 ã'], ['\u0304', '장음 부호 ā'], ['\u0306', '단음 부호 ă'], ['\u0308', '분음 부호 ä'],
    ['\u0307', '윗점 ȧ'], ['\u030A', '윗고리 å / e̊'], ['\u030B', '이중 양음 ő'], ['\u030F', '이중 억음 ȁ'],
    ['\u0323', '아랫점 ạ'], ['\u0325', '아랫고리 (무성) n̥'], ['\u0331', '아래 장음 부호 a̱'], ['\u0330', '아래 물결 ḛ'],
    ['\u0327', '세디유 ç'], ['\u0328', '오고넥 ą'], ['\u0329', '성절 n̩'], ['\u032F', '비성절 i̯'],
    ['\u032A', '치음 t̪'], ['\u0324', '숨소리 b̤'], ['\u031F', '전진 u̟'], ['\u0320', '후퇴 i̠'],
    ['\u031D', '상승 e̝'], ['\u031E', '하강 e̞'], ['\u031A', '비개방 p̚'], ['\u0361', '연결 t͡s'],
  ];
  const MODS = 'ʰ ʷ ʲ ˠ ˤ ⁿ ˡ ʼ ː ˑ ˈ ˌ'.split(' ');
  const SETS = [
    { id: 'mark', name: '부호', items: MARKS.map(([c, t]) => ({ c, t, show: t.split(' ').pop(), mark: 1 })).concat(MODS.map(c => ({ c, t: c }))) },
    { id: 'vow', name: '모음', items: 'i y ɨ ʉ ɯ u ɪ ʏ ʊ e ø ɘ ɵ ɤ o ə ɛ œ ɜ ɞ ʌ ɔ æ ɐ a ɶ ɑ ɒ ɚ ɝ'.split(' ') },
    { id: 'con', name: '자음', items: ('ʔ ʕ ħ ʡ ʢ ʜ χ ʁ ɢ q ɴ ɣ x ŋ ɡ ɰ ʟ ç ʝ ɲ ɟ c ʎ ʃ ʒ ɕ ʑ ʂ ʐ ʈ ɖ ɳ ɽ ɻ ɭ ' +
      'θ ð ɸ β ʋ ɱ ɾ ɹ ɺ ɬ ɮ r ʀ ʙ ⱱ ɦ ɧ ɥ ʍ w j ɓ ɗ ʄ ɠ ʛ ʘ ǀ ǃ ǂ ǁ ʦ ʣ ʧ ʤ ʨ ʥ').split(' ') },
    { id: 'lat', name: '글자', items: ('á à â ä ã ā ǎ é è ê ë ē ě í ì î ï ī ǐ ó ò ô ö õ ō ǒ ú ù û ü ū ǔ ů ý ÿ ' +
      'ñ ń ň ç č ć ś š ş ź ž ż ř ľ ł đ ð þ ø å æ œ ß ǝ ɛ̃ ' +
      'Á É Í Ó Ú Ä Ö Ü Č Š Ž Ø Å Æ Ñ').split(' ') },
    { id: 'sym', name: '기호', items: ('· ‿ ∅ Ø → ← ↔ ⇒ ~ < > ≠ ≈ × ± ∼ – — … “ ” ‘ ’ « » [ ] / | ‖ * ○ ● ' +
      '˥ ˦ ˧ ˨ ˩ ↗ ↘ ⁰ ¹ ² ³ ⁴ ₁ ₂ ₃ α β γ δ ε θ λ μ σ φ χ ω').split(' ') },
  ].map(s => ({ ...s, items: s.items.map(x => typeof x === 'string' ? { c: x, t: x } : x) }));

  let box = null, range = null, cur = 'mark', closedByUser = false;
  const pad = document.createElement('div');
  pad.className = 'charpad'; pad.setAttribute('role', 'toolbar'); pad.setAttribute('aria-label', '특수 문자 입력기');
  pad.innerHTML = `<div class="cp-head"><div class="cp-tabs">${SETS.map(s => `<button type="button" data-tab="${s.id}">${s.name}</button>`).join('')}</div>
    <button type="button" class="cp-x" title="입력기 닫기" aria-label="입력기 닫기">✕</button></div>
    <div class="cp-keys"></div><div class="cp-tip">부호는 방금 쓴 글자 위·아래에 붙습니다. 버튼에 보이는 글자는 예시입니다. 예: u를 쓰고 e̊ 버튼을 누르면 ů</div>`;
  const keys = pad.querySelector('.cp-keys');
  function render() {
    pad.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === cur));
    const s = SETS.find(s => s.id === cur);
    keys.innerHTML = s.items.map(i => `<button type="button" class="k${i.mark ? ' m' : ''}" data-c="${i.c}" title="${i.t}">${i.show || i.c}</button>`).join('');
  }
  // 버튼을 눌러도 답안 칸의 포커스(와 모바일 키보드)가 빠지지 않게
  pad.addEventListener('pointerdown', e => { if (e.target.closest('button')) e.preventDefault(); });
  pad.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
  pad.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tab) { cur = b.dataset.tab; render(); return; }
    if (b.classList.contains('cp-x')) { closedByUser = true; hide(); return; }
    if (b.dataset.c) insert(b.dataset.c);
  });

  function insert(txt) {
    if (!box || box.isContentEditable === false) return;
    if (document.activeElement !== box) {
      box.focus();
      if (range) { const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range); }
    }
    document.execCommand('insertText', false, txt); // input 이벤트가 나서 자동 저장도 그대로 됩니다
    remember();
  }
  function remember() {
    const sel = getSelection();
    if (box && sel.rangeCount && box.contains(sel.anchorNode)) range = sel.getRangeAt(0).cloneRange();
  }
  function place() {
    const vv = window.visualViewport;
    const off = vv ? Math.max(0, window.innerHeight - (vv.height + vv.offsetTop)) : 0;
    pad.style.bottom = off + 'px';
  }
  function show() {
    if (!pad.isConnected) { document.body.appendChild(pad); render(); }
    pad.classList.add('on'); document.body.classList.add('cp-open'); place();
  }
  function hide() {
    pad.classList.remove('on'); document.body.classList.remove('cp-open');
  }
  document.addEventListener('focusin', e => {
    const b = e.target.closest && e.target.closest('.box[contenteditable]');
    if (b && b.isContentEditable) { box = b; if (!closedByUser) show(); }
  });
  document.addEventListener('selectionchange', remember);
  document.addEventListener('focusout', () => setTimeout(() => {
    const a = document.activeElement;
    if (!(a && a.closest && a.closest('.box[contenteditable]'))) hide();
  }, 150));
  // 닫은 뒤 다시 열기: 답안 칸 아래 작은 버튼
  window.CharPad = {
    toggle(b) { closedByUser = false; box = b || box; if (box) { box.focus(); show(); } },
  };
  if (window.visualViewport) { visualViewport.addEventListener('resize', place); visualViewport.addEventListener('scroll', place); }
})();
