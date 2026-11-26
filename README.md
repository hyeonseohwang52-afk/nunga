# 가계부

한 파일짜리 가계부 웹 앱(`gagyebu.html`)을 Capacitor 안드로이드 앱으로 옮기는 프로젝트입니다.
작업 원칙과 진행 순서는 `CLAUDE.md`에 있습니다.

## 처음 한 번만

[Node.js](https://nodejs.org) 22 이상을 설치한 뒤, 이 폴더에서:

```bash
npm install
```

## 브라우저에서 실행

```bash
npm run dev
```

터미널에 나오는 주소(보통 http://localhost:5173)를 브라우저에서 엽니다.
휴대폰 화면은 브라우저 개발자 도구(F12)의 기기 모드로 볼 수 있습니다.

## 앱용으로 빌드

```bash
npm run build
```

결과물은 `dist/` 폴더에 생깁니다.

## 파일 구조

| 파일 | 하는 일 |
|---|---|
| `index.html` | 화면 뼈대 (원본의 HTML 부분) |
| `src/styles.css` | 디자인 (원본의 CSS 그대로) |
| `src/main.js` | 시작 파일: 버튼 연결 후 앱 실행 |
| `src/app.js` | 저장소 연결, 상태 표시줄, 첫 화면 |
| `src/storage.js` | 저장 (지금은 이 기기 localStorage) |
| `src/state.js` | 앱 상태, 분류, 거래 계산 |
| `src/recurring.js` | 매달 자동 기록 채우기 |
| `src/photo.js` | 사진으로 기록 |
| `src/backup.js` | 백업·복원, CSV |
| `src/constants.js`, `src/utils.js` | 고정 값, 작은 도우미 함수 |
| `src/ui/render.js` | 화면 전체 다시 그리기, 탭 |
| `src/ui/form.js` | 기록 입력·고치기·삭제, 할부 |
| `src/ui/suggest.js` | 자주 쓰는 내역 추천 |
| `src/ui/list.js` | 거래 내역, 검색, 분류 필터 |
| `src/ui/calendar.js` | 달력 |
| `src/ui/year.js` | 한 해 요약 |
| `src/ui/summary.js` | 분류별 지출, 자동 기록 목록, 6개월 그래프 |
| `src/ui/budget.js` | 전체 월 예산 |
| `src/ui/categories.js` | 분류·예산 관리 창 |
| `src/ui/nav.js` | 달 이동, 달 고르기, 휴대폰 하단 메뉴 |
| `src/ui/help.js` | 도움말 |
| `src/ui/reset.js` | 초기화 |
