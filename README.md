# SLO 공식 사이트

스텔로 언어학 올림피아드(Stelo Linguistics Olympiad) 사이트. 빌드 없이 GitHub Pages에서 바로 동작하는 정적 사이트입니다.

## 내용 고치기
- **거의 모든 내용은 `assets/data.js` 한 파일**에 있습니다 (대회 일정, 출제진, 기출 공개 여부, 수상자, 통계, 연습문제).
- PDF는 `files/` 에 올리고 `data.js` 에서 경로를 적습니다.
- `verify/` 는 상장 진위 확인 페이지입니다. 상장을 발급할 때 `make_certs.py` 가 만든 `out/verify/index.html` 로 바꿉니다.

## 폴더
| 경로 | 페이지 |
|---|---|
| `/` | 홈 |
| `/about/` | 대회 안내 |
| `/practice/` | 연습문제 |
| `/archive/` | 기출문제 |
| `/winners/` | 역대 수상자 |
| `/stats/` | 대회 통계 |
| `/verify/` | 상장 진위 확인 |
