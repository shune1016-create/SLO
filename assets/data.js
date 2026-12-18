/* ───────────────────────────────────────────────
   SLO 사이트 데이터. 이 파일만 고치면 모든 페이지가 바뀝니다.
   GitHub 웹에서 연필(✎) 버튼으로 바로 수정해도 됩니다.
   ─────────────────────────────────────────────── */
window.SLO = {
  cafeUrl: "",          // 스텔로 네이버 카페 주소 (비어 있으면 버튼이 꺼짐)
  contact: "",          // 문의처 (선택)
  privacyContact: "stelo.l.o.0324@gmail.com",   // 개인정보 문의 이메일 (개인정보처리방침에 표시)
  api: "https://script.google.com/macros/s/AKfycbwEhcggTRYzwzuw-EISfT4VqQzjfKx9_yjMAJyoaH88l8j-lID0mn4ObzNrxlp30L9yXg/exec",              // 신청·응시 서버(Apps Script 웹 앱) 주소: https://script.google.com/macros/s/.../exec
  googleClientId: "141155287321-r04mdk3ru5jp7j3ki0ib9vvi79qltpaf.apps.googleusercontent.com",   // 구글 로그인 클라이언트 ID: ....apps.googleusercontent.com

  /* 대회 목록. 최신 대회를 맨 위에 둡니다. */
  contests: [
    {
      id: "2027-1",
      name: "SLO 2027",
      season: "2027년 상반기",
      registration: ["2027-01-04", "2027-01-31"],
      contest: ["2027-02-13", "2027-02-14"],
      awards: "2027-02-17",
      trailer: "dXNFFe8KXvM",   // 유튜브 트레일러 영상 ID (홈 상단에 표시, 없으면 비워 두기)
      venue: "SLO 공식 사이트 (온라인)",
      organizer: ["먀아"],
      authors: ["먀아", "트레오", "천랑", "Volulo", "Qlet Klet"],
      testsolvers: ["RoN", "마궤"],
      design: ["먀아"],
      examHours: ["00:00", "24:00"],   // 첫날 시작 시각, 마지막 날 종료 시각 (시트와 같게)
      examMinutes: 180,   // 개인 응시 시간(분). 시트 설정 탭의 '개인 제한시간(분)'과 같게
      problemCount: 6,
      totalPoints: 100,
      /* 대회가 끝나고 공개를 정하면 채웁니다. 파일은 files/ 폴더에 올립니다. */
      released: false,
      problems: [
        // { no: 1, title: "아르치어", area: "형태론", points: 10 },
      ],
      files: [
        // { label: "문제지", href: "files/slo-2027-problems.pdf" },
        // { label: "해답", href: "files/slo-2027-solutions.pdf" },
      ],
      /* 수상자: 공개에 동의한 이름(또는 닉네임)만 넣습니다. */
      winners: [
        // { tier: "대상", name: "닉네임" },
      ],
      /* 통계: 대회 후 채웁니다. */
      stats: null
      // stats: {
      //   participants: 0, submitted: 0, mean: 0, median: 0, max: 0,
      //   awards: { "대상": 0, "금상": 0, "은상": 0, "동상": 0, "장려상": 0 },
      //   perProblem: [ { no: 1, title: "아르치어", points: 10, mean: 0 } ],
      //   histogram: [ { range: "0–9", count: 0 } ]
      // }
    }
  ],

  /* 연습문제. 파일은 files/practice/ 에 올리고 여기 한 줄씩 추가합니다. */
  practice: [
    // { title: "○○어 수사", area: "수사", level: "★★", problem: "files/practice/xx.pdf", thumb: "assets/img/practice/xx.png", solution: "files/practice/xx-sol.pdf", note: "" },
    { title: "#1 스와힐리어 동사", area: "형태론", level: "★", problem: "files/practice/swahili.pdf", thumb: "assets/img/practice/swahili.png", solution: "files/practice/swahili-sol.pdf", note: "한 단어 동사를 주어·시제·목적어로 나누어 보십시오." },
    { title: "#2 터키어 모음조화", area: "음운론", level: "★★", problem: "files/practice/turkish.pdf", thumb: "assets/img/practice/turkish.png", solution: "files/practice/turkish-sol.pdf", note: "접미사의 모음이 어떻게 바뀌는지 찾아보십시오." },
    { title: "#3 조지아 문자", area: "문자", level: "★★", problem: "files/practice/georgian.pdf", thumb: "assets/img/practice/georgian.png", solution: "files/practice/georgian-sol.pdf", note: "나라 이름으로 낯선 문자를 해독해 보십시오." },
    { title: "#4 웨일스어 자음 변이", area: "음운·형태", level: "★★★", problem: "files/practice/welsh.pdf", thumb: "assets/img/practice/welsh.png", solution: "files/practice/welsh-sol.pdf", note: "‘나의, 너의, 그의, 그녀의’ 뒤에서 첫소리가 바뀝니다." },
    { title: "#5 리스펠로나트 의지와 양태", area: "통사·인공어", level: "★★★★", problem: "files/practice/lisfelonatu.pdf", thumb: "assets/img/practice/lisfelonatu.png", solution: "files/practice/lisfelonatu-sol.pdf", note: "의지가 있었는지에 따라 주어의 모양이 달라지는 인공어입니다." },
    { title: "#6 타크데어 합성어와 사전 순서", area: "정서법·인공어", level: "★★★★★", problem: "files/practice/takdeor.pdf?v=20261218", thumb: "assets/img/practice/takdeor.png", solution: "files/practice/takdeor-sol.pdf?v=20261218", note: "합성어 철자를 줄이는 규칙과 낯선 사전 순서를 찾아보십시오." },
  ]
};
