// 화면 전체 다시 그리기 + 내역/달력/한 해 요약 탭

import { $, el, won } from "../utils.js";
import { state, monthTx } from "../state.js";
import { renderBudget } from "./budget.js";
import { renderCats, renderRecurring, renderTrend } from "./summary.js";
import { renderList } from "./list.js";
import { renderCal } from "./calendar.js";
import { renderYear } from "./year.js";
import { renderChips, renderForm } from "./form.js";
import { isMobile } from "./nav.js";

export function render() {
  var parts = state.month.split("-");
  $("monthLabel").textContent = parts[0] + "년 " + parseInt(parts[1], 10) + "월";

  var mt = monthTx();
  var inSum = 0, outSum = 0;
  mt.forEach(function (t) { if (t.type === "income") inSum += t.amount; else outSum += t.amount; });
  var bal = inSum - outSum;
  var balEl = $("balance");
  balEl.textContent = "";
  balEl.appendChild(document.createTextNode((bal < 0 ? "−" : "") + Math.abs(bal).toLocaleString("ko-KR")));
  balEl.appendChild(el("span", "won", "원"));
  balEl.style.color = bal < 0 ? "var(--out)" : "";
  $("sumIn").textContent = won(inSum);
  $("sumOut").textContent = won(outSum);

  renderChips();
  renderBudget(outSum);
  renderCats(mt, outSum);
  renderRecurring();
  renderTrend();
  renderTabs();
  var eff = effTab();
  if (eff === "list") renderList(mt);
  else if (eff === "year") renderYear();
  if (calShown()) renderCal();
  renderForm();
}

var TABS = [["list", "tabList", "panelList"], ["cal", "tabCal", "panelCal"], ["year", "tabYear", "panelYear"]];
function effTab() { return isMobile() && state.tab === "cal" ? "list" : state.tab; }
function calShown() { return isMobile() ? state.view === "cal" : effTab() === "cal"; }
function renderTabs() {
  var eff = effTab();
  TABS.forEach(function (a) {
    $(a[1]).setAttribute("aria-selected", String(eff === a[0]));
    $(a[1]).tabIndex = eff === a[0] ? 0 : -1;
    $(a[2]).hidden = a[0] === "cal" ? !calShown() : eff !== a[0];
  });
  $("tabYear").textContent = state.month.slice(0, 4) + "년 요약";
}

export function bindTabs() {
  TABS.forEach(function (a, i) {
    var btn = $(a[1]);
    btn.onclick = function () { state.tab = a[0]; render(); };
    btn.addEventListener("keydown", function (e) {
      var j = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : null;
      if (j === null) return;
      var next = TABS[(j + TABS.length) % TABS.length];
      $(next[1]).focus(); $(next[1]).click();
    });
  });
}
