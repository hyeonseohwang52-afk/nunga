// 한 해 요약: 합계, 분류 순위, 월별 표

import { $, el, won, pad, monthOf } from "../utils.js";
import { state, catColor } from "../state.js";
import { render } from "./render.js";
import { goMonth } from "./nav.js";

export function renderYear() {
  var panel = $("panelYear");
  panel.textContent = "";
  var year = state.month.slice(0, 4);
  var months = [], agg = {};
  for (var m = 1; m <= 12; m++) { var ym = year + "-" + pad(m); months.push(ym); agg[ym] = { i: 0, o: 0, n: 0 }; }
  var catSum = {}, totalIn = 0, totalOut = 0;
  state.tx.forEach(function (t) {
    if (!t.date || t.date.slice(0, 4) !== year) return;
    var a = agg[monthOf(t.date)];
    a.n++;
    if (t.type === "income") { a.i += t.amount; totalIn += t.amount; }
    else { a.o += t.amount; totalOut += t.amount; catSum[t.cat] = (catSum[t.cat] || 0) + t.amount; }
  });

  var stats = el("div", "year-stats");
  [["in", "한 해 수입", won(totalIn)], ["out", "한 해 지출", won(totalOut)], ["net", "남은 돈", (totalIn - totalOut < 0 ? "−" : "") + won(Math.abs(totalIn - totalOut))]]
    .forEach(function (s) {
      var d = el("div", s[0]);
      d.appendChild(el("small", null, s[1]));
      var b = el("b", null, s[2]);
      if (s[0] === "net" && totalIn - totalOut < 0) b.style.color = "var(--out)";
      d.appendChild(b);
      stats.appendChild(d);
    });
  panel.appendChild(stats);

  if (!totalIn && !totalOut) {
    var e = el("div", "empty");
    e.appendChild(el("b", null, year + "년 기록이 아직 없어요"));
    e.appendChild(document.createTextNode("기록이 쌓이면 달마다, 분류마다 한눈에 정리해 드려요."));
    panel.appendChild(e);
    return;
  }

  var cats = Object.keys(catSum).map(function (k) { return [k, catSum[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
  if (cats.length) {
    var blk = el("div", "year-block");
    blk.appendChild(el("h3", null, "가장 많이 쓴 분류"));
    var max = cats[0][1];
    cats.forEach(function (c) {
      var row = el("div", "ybar");
      row.appendChild(el("span", null, c[0]));
      var tr = el("div", "track"); var f = el("div");
      f.style.width = (c[1] / max * 100) + "%"; f.style.background = catColor("expense", c[0]);
      tr.appendChild(f); row.appendChild(tr);
      row.appendChild(el("span", "v", won(c[1])));
      blk.appendChild(row);
    });
    panel.appendChild(blk);
  }

  var tblk = el("div", "year-block");
  tblk.appendChild(el("h3", null, "달마다 정리"));
  var wrap = el("div", "table-wrap");
  var table = el("table", "ytable");
  var thead = el("thead"), hr = el("tr");
  ["달", "수입", "지출", "남은 돈"].forEach(function (h) { var th = el("th", null, h); th.scope = "col"; hr.appendChild(th); });
  thead.appendChild(hr); table.appendChild(thead);
  var tbody = el("tbody");
  var used = 0, bestOut = null;
  months.forEach(function (ym) {
    var a = agg[ym], net = a.i - a.o;
    if (a.n) { used++; if (!bestOut || a.o > agg[bestOut].o) bestOut = ym; }
    var tr = el("tr", a.n ? "" : "empty");
    tr.appendChild(el("td", null, parseInt(ym.slice(5, 7), 10) + "월"));
    tr.appendChild(el("td", "n", a.n ? a.i.toLocaleString("ko-KR") : "–"));
    tr.appendChild(el("td", "o", a.n ? a.o.toLocaleString("ko-KR") : "–"));
    var td = el("td", a.n ? (net < 0 ? "o" : "n") : "", a.n ? (net < 0 ? "−" : "") + Math.abs(net).toLocaleString("ko-KR") : "–");
    tr.appendChild(td);
    tr.tabIndex = 0;
    tr.setAttribute("aria-label", parseInt(ym.slice(5, 7), 10) + "월 내역 보기");
    var go = function () { goMonth(ym); state.tab = "list"; render(); };
    tr.onclick = go;
    tr.onkeydown = function (ev) { if (ev.key === "Enter") go(); };
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  wrap.appendChild(table);
  tblk.appendChild(wrap);
  if (used) {
    var note = el("p", "year-note");
    note.textContent = "기록한 " + used + "개월 동안 한 달 평균 " + won(totalOut / used) + "을 썼어요." +
      (bestOut ? " 가장 많이 쓴 달은 " + parseInt(bestOut.slice(5, 7), 10) + "월(" + won(agg[bestOut].o) + ")이에요." : "");
    tblk.appendChild(note);
  }
  panel.appendChild(tblk);
}
