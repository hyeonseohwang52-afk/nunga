// 달력: 날짜별 지출·수입, 많이 쓴 날 진하게, 옆으로 밀어 달 이동

import { WEEK } from "../constants.js";
import { $, el, won, pad, todayStr, daysIn, mdLabel } from "../utils.js";
import { state, sortTx } from "../state.js";
import { render } from "./render.js";
import { txRow } from "./list.js";
import { resetForm } from "./form.js";
import { isMobile, setView, shiftMonth } from "./nav.js";

function shortWon(n) {
  if (n < 10000) return n.toLocaleString("ko-KR");
  var man = n / 10000;
  if (man < 10) return (Math.round(man * 10) / 10) + "만";
  return Math.round(man).toLocaleString("ko-KR") + "만";
}

export function renderCal() {
  var panel = $("panelCal");
  panel.textContent = "";
  var ym = state.month, n = daysIn(ym), today = todayStr();
  var first = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1, 1).getDay();
  var days = {};
  for (var d = 1; d <= n; d++) days[ym + "-" + pad(d)] = { o: 0, i: 0, list: [] };
  state.tx.forEach(function (t) {
    var x = days[t.date];
    if (!x) return;
    x.list.push(t);
    if (t.type === "income") x.i += t.amount; else x.o += t.amount;
  });
  var maxO = 0, noSpend = 0, counted = 0, outSum = 0, bigDay = null;
  Object.keys(days).forEach(function (k) {
    var x = days[k];
    outSum += x.o;
    if (x.o > maxO) { maxO = x.o; bigDay = k; }
    if (k <= today) { counted++; if (!x.o) noSpend++; }
  });

  var sum = el("p", "cal-sum");
  if (counted) {
    sum.appendChild(document.createTextNode("지출 없는 날 "));
    sum.appendChild(el("b", null, noSpend + "일"));
    sum.appendChild(document.createTextNode(", 하루 평균 지출 "));
    sum.appendChild(el("b", null, won(outSum / counted)));
    if (bigDay) sum.appendChild(document.createTextNode(". 가장 많이 쓴 날은 " + mdLabel(bigDay) + "(" + won(maxO) + ")이에요."));
  } else {
    sum.textContent = "아직 오지 않은 달이에요. 날짜를 누르면 미리 기록할 수 있어요.";
  }
  panel.appendChild(sum);

  var grid = el("div", "cal");
  WEEK.forEach(function (w, i) { grid.appendChild(el("div", "wd" + (i === 0 ? " sun" : i === 6 ? " sat" : ""), w)); });
  for (var b = 0; b < first; b++) grid.appendChild(el("div", "cd blank"));
  var sel = state.calDay && days[state.calDay] ? state.calDay : (days[today] ? today : null);
  Object.keys(days).forEach(function (k, idx) {
    var x = days[k], wd = (first + idx) % 7;
    var cls = "cd" + (wd === 0 ? " sun" : wd === 6 ? " sat" : "") + (k === today ? " today" : "") + (k === sel ? " sel" : "") + (k > today ? " future" : "");
    var c = el("button", cls);
    c.appendChild(el("span", "dn", String(idx + 1)));
    if (x.o) c.appendChild(el("span", "co", "−" + shortWon(x.o)));
    if (x.i) c.appendChild(el("span", "ci", "+" + shortWon(x.i)));
    if (x.o && maxO) c.style.background = "color-mix(in srgb, var(--out) " + Math.round(4 + x.o / maxO * 18) + "%, var(--surface))";
    var lab = mdLabel(k) + " " + WEEK[wd] + "요일";
    lab += x.o || x.i ? (x.o ? ", 지출 " + won(x.o) : "") + (x.i ? ", 수입 " + won(x.i) : "") : ", 기록 없음";
    c.setAttribute("aria-label", lab);
    c.setAttribute("aria-pressed", String(k === sel));
    c.onclick = function () { state.calDay = k; render(); };
    grid.appendChild(c);
  });
  panel.appendChild(grid);
  panel.appendChild(el("p", "cal-swipe", "← 옆으로 밀면 다른 달로 넘어가요 →"));

  if (!sel) return;
  var x = days[sel];
  var box = el("div", "cal-day");
  var head = el("div", "cal-day-head");
  var dt = new Date(sel + "T00:00:00");
  head.appendChild(el("h3", null, mdLabel(sel) + " " + WEEK[dt.getDay()] + "요일"));
  var add = el("button", "linkish", "이 날짜로 기록하기");
  add.onclick = function () {
    resetForm();
    $("date").value = sel;
    render();
    if (isMobile()) setView("add");
    $("amount").focus({ preventScroll: true });
  };
  head.appendChild(add);
  box.appendChild(head);
  if (x.o || x.i) {
    var s = [];
    if (x.o) s.push("지출 " + won(x.o));
    if (x.i) s.push("수입 " + won(x.i));
    box.appendChild(el("p", "cal-day-sum", s.join(", ")));
  }
  if (!x.list.length) {
    var e = el("div", "empty");
    e.appendChild(el("b", null, sel <= today ? "이날은 지출이 없었어요" : "아직 기록이 없어요"));
    e.appendChild(document.createTextNode(sel <= today ? "빠뜨린 게 있다면 위에서 바로 기록해 보세요." : "미리 알고 있는 지출이 있다면 적어 둘 수 있어요."));
    box.appendChild(e);
  } else {
    x.list.slice().sort(sortTx).forEach(function (t) { box.appendChild(txRow(t)); });
  }
  panel.appendChild(box);
}

// 달력을 옆으로 밀면 다른 달로
export function bindCalendarSwipe() {
  var pc = $("panelCal"), sx = null, sy = null;
  pc.addEventListener("touchstart", function (e) { if (e.touches.length === 1) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; } }, { passive: true });
  pc.addEventListener("touchend", function (e) {
    if (sx === null) return;
    var t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    sx = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) shiftMonth(dx < 0 ? 1 : -1);
  });
}
