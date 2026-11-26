// 분석 화면: 분류별 지출(+분류 예산), 매달 자동 기록 목록, 최근 6개월 남은 돈 그래프

import { $, el, won, monthOf, addMonths } from "../utils.js";
import { state, catColor } from "../state.js";
import { store } from "../storage.js";
import { setStatus } from "../app.js";
import { render } from "./render.js";
import { isMobile, setView, goMonth } from "./nav.js";

export function renderCats(mt, outSum) {
  var sums = {};
  mt.forEach(function (t) { if (t.type === "expense") sums[t.cat] = (sums[t.cat] || 0) + t.amount; });
  var budgets = state.settings.catBudgets || {};
  var names = Object.keys(sums);
  Object.keys(budgets).forEach(function (k) { if (budgets[k] > 0 && names.indexOf(k) < 0) names.push(k); });
  var rows = names.map(function (k) { return [k, sums[k] || 0, budgets[k] || 0]; })
    .sort(function (a, b) { return b[1] - a[1] || b[2] - a[2]; });

  var stack = $("stack"), list = $("catList");
  stack.textContent = ""; list.textContent = "";
  stack.hidden = outSum === 0;
  if (!rows.length) {
    list.appendChild(el("li", "empty-small", "이번 달 지출이 생기면 분류별로 나눠 보여 드려요. 분류마다 예산을 정할 수도 있어요."));
    return;
  }
  rows.forEach(function (r) {
    var name = r[0], spent = r[1], bud = r[2];
    if (spent && outSum) {
      var seg = el("div");
      seg.style.width = (spent / outSum * 100) + "%";
      seg.style.background = catColor("expense", name);
      seg.title = name;
      stack.appendChild(seg);
    }
    var li = el("li");
    var b = el("button");
    b.setAttribute("aria-pressed", String(state.filterCat === name));
    var sw = el("i"); sw.style.background = catColor("expense", name);
    b.appendChild(sw);
    b.appendChild(el("span", null, name));
    b.appendChild(el("span", "pct", outSum ? Math.round(spent / outSum * 100) + "%" : ""));
    b.appendChild(el("span", "amt", won(spent)));
    if (bud) {
      var ratio = spent / bud;
      var m = el("div", "cat-meter" + (ratio > 1 ? " over" : ""));
      var f = el("div"); f.style.width = Math.min(100, ratio * 100) + "%";
      m.appendChild(f);
      b.appendChild(m);
      var leftTxt = spent <= bud ? "예산 " + won(bud) + " 중 " + won(bud - spent) + " 남음" : "예산보다 " + won(spent - bud) + " 더 씀";
      b.appendChild(el("span", "cat-left" + (spent > bud ? " over" : ""), leftTxt));
    }
    b.onclick = function () {
      state.filterCat = state.filterCat === name ? null : name;
      state.query = ""; $("search").value = "";
      state.tab = "list";
      render();
      if (isMobile()) setView("list");
    };
    li.appendChild(b);
    list.appendChild(li);
  });
}

export function renderRecurring() {
  var list = $("recList");
  list.textContent = "";
  var rules = state.settings.recurring.slice().sort(function (a, b) { return a.day - b.day; });
  $("recEmpty").hidden = rules.length > 0;
  list.hidden = rules.length === 0;
  rules.forEach(function (r) {
    var li = el("li");
    var dot = el("i"); dot.style.background = catColor(r.type, r.cat);
    li.appendChild(dot);
    var t = el("div", "t");
    t.appendChild(el("span", null, r.memo || r.cat));
    var dayTxt = r.day >= 29 ? "매달 " + r.day + "일 (없는 달은 말일)" : "매달 " + r.day + "일";
    t.appendChild(el("small", null, dayTxt + ", " + r.cat));
    li.appendChild(t);
    li.appendChild(el("span", "a " + (r.type === "income" ? "n" : "o"), won(r.amount)));
    var stop = el("button", null, "그만");
    stop.setAttribute("aria-label", (r.memo || r.cat) + " 자동 기록 그만하기");
    stop.onclick = function () {
      if (!confirm("“" + (r.memo || r.cat) + "” 자동 기록을 멈출까요? 이미 들어간 기록은 그대로 남아요.")) return;
      state.settings.recurring = state.settings.recurring.filter(function (x) { return x.id !== r.id; });
      store.saveSettings().catch(function () { setStatus("변경을 저장하지 못했어요. 다시 시도해 주세요.", true); });
      render();
    };
    li.appendChild(stop);
    list.appendChild(li);
  });
}

function compactWon(n) {
  var a = Math.abs(n), s = n < 0 ? "−" : "+";
  if (a === 0) return "0원";
  if (a < 10000) return s + a.toLocaleString("ko-KR") + "원";
  var man = a / 10000;
  var txt = man < 100 ? (Math.round(man * 10) / 10).toLocaleString("ko-KR") : Math.round(man).toLocaleString("ko-KR");
  return s + txt + "만";
}

export function renderTrend() {
  var months = [];
  for (var k = 5; k >= 0; k--) months.push(addMonths(state.month, -k));
  var agg = {};
  months.forEach(function (mm) { agg[mm] = { i: 0, o: 0, n: 0 }; });
  state.tx.forEach(function (t) {
    if (!t.date) return;
    var a = agg[monthOf(t.date)];
    if (!a) return;
    a.n++;
    if (t.type === "income") a.i += t.amount; else a.o += t.amount;
  });
  var maxPos = 0, maxNeg = 0, used = 0, netSum = 0;
  months.forEach(function (mm) {
    var a = agg[mm], net = a.i - a.o;
    if (!a.n) return;
    used++; netSum += net;
    if (net > maxPos) maxPos = net;
    if (-net > maxNeg) maxNeg = -net;
  });
  var total = maxPos + maxNeg, H = 120;
  var zeroTop = total ? H * maxPos / total : H / 2;

  var chart = $("trendChart");
  chart.textContent = "";
  months.forEach(function (mm) {
    var a = agg[mm], net = a.i - a.o;
    var label = parseInt(mm.slice(5, 7), 10) + "월";
    var b = el("button", "tm" + (mm === state.month ? " cur" : "") + (a.n ? "" : " empty"));
    b.setAttribute("aria-label", mm.slice(0, 4) + "년 " + label + ": " + (a.n ? "수입 " + won(a.i) + ", 지출 " + won(a.o) + ", 차이 " + (net < 0 ? "마이너스 " : "") + won(Math.abs(net)) : "기록 없음"));
    b.title = a.n ? "수입 " + won(a.i) + " / 지출 " + won(a.o) : "기록 없음";
    b.appendChild(el("span", "tm-val " + (!a.n ? "none" : net > 0 ? "pos" : net < 0 ? "neg" : ""), a.n ? compactWon(net) : "–"));
    var plot = el("div", "tm-plot");
    var zero = el("div", "tm-zero"); zero.style.top = zeroTop + "px";
    plot.appendChild(zero);
    if (a.n && net !== 0 && total) {
      var h = Math.max(2, H * Math.abs(net) / total);
      var bar = el("div", "tm-bar " + (net > 0 ? "pos" : "neg"));
      bar.style.height = h + "px";
      bar.style.top = (net > 0 ? zeroTop - h : zeroTop) + "px";
      plot.appendChild(bar);
    }
    b.appendChild(plot);
    b.appendChild(el("span", "tm-label", label));
    b.onclick = function () { if (mm !== state.month) { goMonth(mm); render(); } };
    chart.appendChild(b);
  });

  var sub = $("trendSub");
  sub.textContent = "";
  if (used) {
    var avg = netSum / used;
    sub.appendChild(document.createTextNode("기록한 " + used + "개월 평균 한 달에 "));
    var bb = el("b", null, won(Math.abs(avg)));
    bb.style.color = avg < 0 ? "var(--out)" : "var(--in)";
    sub.appendChild(bb);
    sub.appendChild(document.createTextNode(avg < 0 ? " 더 썼어요" : " 남겼어요"));
  } else {
    sub.textContent = "기록이 쌓이면 달마다 얼마나 남았는지 보여 드려요.";
  }
}
