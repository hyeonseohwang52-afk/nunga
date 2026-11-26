// 거래 내역: 날짜별 묶음, 전체 기간 검색, 분류 필터

import { WEEK } from "../constants.js";
import { $, el, won } from "../utils.js";
import { state, catColor, sortTx } from "../state.js";
import { render } from "./render.js";
import { startEdit } from "./form.js";

export function txRow(t) {
  var b = el("button", "tx" + (state.editingId === t.id ? " sel" : ""));
  b.setAttribute("aria-label", (t.memo || t.cat) + ", " + (t.type === "income" ? "수입 " : "지출 ") + won(t.amount) + ". 눌러서 고치기");
  var what = el("div", "what");
  var dot = el("i"); dot.style.background = catColor(t.type, t.cat);
  what.appendChild(dot);
  what.appendChild(el("span", null, t.memo || t.cat));
  if (t.rid) what.appendChild(el("span", "tag", "매달"));
  if (t.inst) what.appendChild(el("span", "tag", "할부 " + t.inst.k + "/" + t.inst.n));
  if (t.memo) what.appendChild(el("small", null, t.cat));
  b.appendChild(what);
  b.appendChild(el("span", "o", t.type === "expense" ? t.amount.toLocaleString("ko-KR") : ""));
  b.appendChild(el("span", "n", t.type === "income" ? t.amount.toLocaleString("ko-KR") : ""));
  b.onclick = function () { startEdit(t); };
  return b;
}

export function renderList(mt) {
  var list = $("list");
  list.textContent = "";
  var pill = $("filterPill");
  var q = state.query.trim().toLowerCase();
  var sum = $("searchSum");
  var rows;
  if (q) {
    pill.hidden = true;
    rows = state.tx.filter(function (t) {
      return (t.memo || "").toLowerCase().indexOf(q) >= 0 || (t.cat || "").toLowerCase().indexOf(q) >= 0;
    }).sort(sortTx);
    var so = 0, si = 0;
    rows.forEach(function (t) { if (t.type === "income") si += t.amount; else so += t.amount; });
    sum.hidden = false;
    sum.textContent = "";
    sum.appendChild(document.createTextNode("전체 기간에서 " + rows.length + "건 찾았어요."));
    if (so) { sum.appendChild(document.createTextNode(" 지출 합계 ")); sum.appendChild(el("b", null, won(so))); }
    if (si) { sum.appendChild(document.createTextNode(" 수입 합계 ")); sum.appendChild(el("b", null, won(si))); }
  } else {
    sum.hidden = true;
    if (state.filterCat) { pill.hidden = false; pill.textContent = state.filterCat + "만 보는 중 ✕"; }
    else pill.hidden = true;
    rows = mt.filter(function (t) { return !state.filterCat || (t.type === "expense" && t.cat === state.filterCat); }).sort(sortTx);
  }

  if (!rows.length) {
    var e = el("div", "empty");
    if (q) { e.appendChild(el("b", null, "찾는 기록이 없어요")); e.appendChild(document.createTextNode("다른 낱말로 검색해 보세요.")); }
    else if (state.filterCat) { e.appendChild(el("b", null, "이 분류의 내역이 없어요")); e.appendChild(document.createTextNode("다른 분류를 골라 보세요.")); }
    else { e.appendChild(el("b", null, "아직 기록이 없어요")); e.appendChild(document.createTextNode("왼쪽에서 오늘 쓴 돈부터 적어 보세요.")); }
    list.appendChild(e);
    return;
  }
  var byDay = {}, order = [];
  rows.forEach(function (t) { if (!byDay[t.date]) { byDay[t.date] = []; order.push(t.date); } byDay[t.date].push(t); });
  var showYear = !!q;
  order.forEach(function (d) {
    var dt = new Date(d + "T00:00:00");
    var dayOut = 0, dayIn = 0;
    byDay[d].forEach(function (t) { if (t.type === "income") dayIn += t.amount; else dayOut += t.amount; });
    var head = el("div", "day");
    var left = el("span");
    left.appendChild(el("b", null, (showYear ? dt.getFullYear() + "년 " : "") + (dt.getMonth() + 1) + "월 " + dt.getDate() + "일"));
    left.appendChild(document.createTextNode(" " + WEEK[dt.getDay()] + "요일"));
    head.appendChild(left);
    var s = [];
    if (dayOut) s.push("지출 " + won(dayOut));
    if (dayIn) s.push("수입 " + won(dayIn));
    head.appendChild(el("span", null, s.join(", ")));
    list.appendChild(head);
    byDay[d].forEach(function (t) { list.appendChild(txRow(t)); });
  });
}

var searchTimer = null;
export function bindList() {
  $("filterPill").onclick = function () { state.filterCat = null; render(); };
  $("search").addEventListener("input", function () {
    var v = this.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () { state.query = v; if (v) state.filterCat = null; render(); }, 150);
  });
}
