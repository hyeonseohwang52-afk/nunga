// 작은 도우미 함수들: 화면 요소, 금액·날짜 계산

export var $ = function (id) { return document.getElementById(id); };
export function el(tag, cls, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
export function won(n) { return Math.round(n).toLocaleString("ko-KR") + "원"; }
export function pad(n) { return (n < 10 ? "0" : "") + n; }
export function todayStr() { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
export function monthOf(s) { return s.slice(0, 7); }
export function parseAmt(s) { var n = parseInt(String(s).replace(/[^\d]/g, ""), 10); return isNaN(n) ? 0 : n; }
export function fmtInput(input) { var n = parseAmt(input.value); input.value = n ? n.toLocaleString("ko-KR") : ""; }
export function newId(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
export function clone(o) { return JSON.parse(JSON.stringify(o)); }
export function daysIn(ym) { return new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate(); }
export function clampDate(ym, day) { return ym + "-" + pad(Math.min(day, daysIn(ym))); }
export function addMonths(ym, k) { var d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + k, 1); return d.getFullYear() + "-" + pad(d.getMonth() + 1); }
export function mdLabel(date) { return parseInt(date.slice(5, 7), 10) + "월 " + parseInt(date.slice(8, 10), 10) + "일"; }
