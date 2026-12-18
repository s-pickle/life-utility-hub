# 생활계산소 (Life Utility Hub)

생활에 필요한 계산을 브라우저에서 바로 끝내는 무료 정적 웹 유틸리티 허브입니다.
회원가입·서버 저장 없이, 계산과 이미지 변환은 모두 사용자의 브라우저 안에서만 처리됩니다.

- 라이브 사이트: https://starseat.github.io/pickle-life-utility-hub/
- 저장소: https://github.com/starseat/pickle-life-utility-hub

## 카테고리와 도구

| 카테고리 | 도구 | 페이지 |
| --- | --- | --- |
| 세금·급여 | 연봉 실수령액 계산기 | `salary-calculator.html` |
| 세금·급여 | 월세 세액공제 계산기 | `rent-tax-credit.html` |
| 세금·급여 | 퇴직금 계산기 | `severance-calculator.html` |
| 이미지·PDF | 이미지 압축·리사이즈 / PNG·JPG·WebP 변환 / 투명 PNG 여백 자르기 | `image-tools.html` |
| 부동산·대출 | 대출 이자 계산기 (원리금균등·원금균등·만기일시) | `loan-interest-calculator.html` |
| 부동산·대출 | 전월세 전환율 계산기 | `jeonse-conversion-calculator.html` |
| 부동산·대출 | 중개보수(복비) 상한요율 계산기 | `brokerage-fee-calculator.html` |

카테고리 허브: `tax-salary.html`, `real-estate.html`, `index.html`
신뢰 페이지: `about.html`, `contact.html`, `privacy.html`, `terms.html`
검색엔진: `sitemap.xml`, `robots.txt`

## 기술 구성

- 순수 HTML + CSS + JavaScript (프레임워크·빌드 도구·외부 CDN 없음)
- 모든 내부 링크는 상대경로(`./...`)라 `https://starseat.github.io/<repo>/` 서브경로에서 그대로 동작합니다.
- `assets/js/calculators.js`: 계산 로직 순수 함수 모음 (2026년 기준 요율)
- `assets/js/app.js`: 계산기 페이지 UI 바인딩
- `assets/js/image-tools.js`: Canvas API 기반 이미지 도구 (파일 서버 전송 없음)
- `assets/js/common.js`: 모바일 메뉴·연도 표시 등 공통 UI

## 로컬 미리보기

```bash
python3 -m http.server 8000
# http://localhost:8000/index.html
```

## 계산 기준 (2026년 12월 확인)

- 4대보험 근로자 부담: 국민연금 4.75%(기준소득월액 41만~659만 원), 건강보험 3.595%,
  장기요양 건강보험료의 13.14%, 고용보험 0.9% (항목별 10원 미만 절사)
- 소득세: 기본세율 6~45% 8단계, 근로소득공제, 근로소득세액공제, 지방소득세 10%
- 월세 세액공제: 총급여 8,000만 원 이하, 5,500만 원 이하 17% / 초과 15%, 연 1,000만 원 한도
- 퇴직금: 1일 평균임금 × 30일 × (재직일수 ÷ 365)
- 전월세 전환율 법정 상한: min(10%, 한국은행 기준금리 + 2%p) — 2026.11.26 기준금리 3.25% → 5.25%
- 중개보수: 공인중개사법 시행규칙 별표 1 (2021.10.19 시행)

> 모든 계산 결과는 참고용이며 법률·세무·금융 자문이 아닙니다.

## 배포

GitHub Pages (`main` 브랜치, `/` 루트)로 배포됩니다.
