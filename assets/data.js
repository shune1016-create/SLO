/* ───────────────────────────────────────────────
   SLO 사이트 데이터. 이 파일만 고치면 모든 페이지가 바뀝니다.
   GitHub 웹에서 연필(✎) 버튼으로 바로 수정해도 됩니다.
   ─────────────────────────────────────────────── */
window.SLO = {
  cafeUrl: "",          // 스텔로 네이버 카페 주소 (비어 있으면 버튼이 꺼짐)
  applyUrl: "",         // 참가 신청 구글 폼 주소 (https://docs.google.com/forms/d/e/.../viewform)
  applyEmbed: true,     // true면 신청 페이지 안에 폼을 바로 띄움, false면 버튼으로 연결
  contact: "",
  examApi: "",          // 응시 서버(Apps Script 웹 앱) 주소: https://script.google.com/macros/s/.../exec          // 문의처 (선택)

  /* 대회 목록. 최신 대회를 맨 위에 둡니다. */
  contests: [
    {
      id: "2027-1",
      name: "SLO 2027",
      season: "2027년 상반기",
      registration: ["2027-01-04", "2027-01-31"],
      contest: ["2027-02-13", "2027-02-14"],
      awards: "2027-02-17",
      venue: "Stelo Naver Cafe",
      organizer: ["먀아"],
      authors: ["먀아", "트레오", "천랑", "Volulo", "Qlet Klet"],
      testsolvers: ["RoN", "마궤"],
      design: ["먀아"],
      problemCount: 6,
      totalPoints: 100,
      /* 대회가 끝나고 공개를 정하면 채웁니다. 파일은 files/ 폴더에 올리세요. */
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
    // { title: "○○어 수사", area: "수사", level: "★★", problem: "files/practice/xx.pdf", solution: "files/practice/xx-sol.pdf", note: "" },
  ]
};
