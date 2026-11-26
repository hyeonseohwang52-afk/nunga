// 자주 쓰는 내역 추천: 내용 칸 아래, 누르면 내용·분류·지난 금액을 채운다.

import { $, el, won, parseAmt } from "../utils.js";
import { state, catNames } from "../state.js";
import { renderChips, updateRepeatNote } from "./form.js";

function findSuggestions(q) {
  var map = {};
  state.tx.forEach(function (t) {
    if (t.type !== state.type || t.inst || t.rid) return;
    var m = (t.memo || "").trim();
    if (!m) return;
    var e = map[m];
    if (!e) e = map[m] = { memo: m, count: 0, last: "", amount: 0, cat: t.cat };
    e.count++;
    if (t.date >= e.last) { e.last = t.date; e.amount = t.amount; e.cat = t.cat; }
  });
  var ql = q.toLowerCase();
  var list = Object.keys(map).map(function (k) { return map[k]; });
  if (ql) {
    if (map[q]) return [];
    list = list.filter(function (e) { return e.memo.toLowerCase().indexOf(ql) >= 0; });
  } else {
    list = list.filter(function (e) { return e.count >= 2; });
  }
  list.sort(function (a, b) {
    if (ql) {
      var as = a.memo.toLowerCase().indexOf(ql) === 0, bs = b.memo.toLowerCase().indexOf(ql) === 0;
      if (as !== bs) return as ? -1 : 1;
    }
    if (b.count !== a.count) return b.count - a.count;
    return a.last < b.last ? 1 : -1;
  });
  return list.slice(0, 6);
}

export function renderSuggest() {
  var box = $("suggest");
  box.textContent = "";
  if (state.editingId) return;
  var q = $("memo").value.trim();
  var list = findSuggestions(q);
  if (!list.length) return;
  if (!q) box.appendChild(el("span", "sug-label", "자주 쓰는 내역"));
  list.forEach(function (e) {
    var b = el("button", "sug");
    b.type = "button";
    b.appendChild(el("em", null, e.memo));
    b.appendChild(el("span", null, e.amount.toLocaleString("ko-KR") + "원"));
    b.setAttribute("aria-label", e.memo + ", " + e.cat + ", " + won(e.amount) + " 채우기");
    b.onclick = function () {
      $("memo").value = e.memo;
      if (!parseAmt($("amount").value)) $("amount").value = e.amount.toLocaleString("ko-KR");
      if (catNames(state.type).indexOf(e.cat) >= 0) { state.cat = e.cat; renderChips(); }
      state.dupKey = null;
      $("hint").textContent = "";
      updateRepeatNote();
      renderSuggest();
      var a = $("amount");
      a.focus();
      try { a.setSelectionRange(a.value.length, a.value.length); } catch (err) {}
    };
    box.appendChild(b);
  });
}

export function bindSuggest() {
  $("memo").addEventListener("input", renderSuggest);
}
