// 이동: 달 넘기기, 달 고르기 팝업, 휴대폰 하단 메뉴(화면 전환)

import { $, el, pad, todayStr, monthOf, addMonths } from "../utils.js";
import { state } from "../state.js";
import { started } from "../app.js";
import { render } from "./render.js";
import { resetForm, defaultDateForMonth } from "./form.js";

export function goMonth(mm) {
  state.month = mm; state.filterCat = null; state.calDay = null;
  resetForm(); $("date").value = defaultDateForMonth();
}
export function shiftMonth(delta) {
  goMonth(addMonths(state.month, delta));
  render();
}

/* ── 휴대폰 화면 전환 ── */
var VIEWS = ["add", "list", "cal", "stats", "auto"];
export function isMobile() { return window.matchMedia("(max-width: 820px)").matches; }
export function setView(v, noScroll) {
  if (VIEWS.indexOf(v) < 0) v = "add";
  state.view = v;
  document.querySelectorAll("[data-v]").forEach(function (e) { e.classList.toggle("v-on", e.getAttribute("data-v") === v); });
  document.querySelectorAll("#bnav button").forEach(function (b) {
    if (b.dataset.view === v) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  try { localStorage.setItem("gagyebu:view", v); } catch (e) {}
  if (started) render();
  if (!noScroll && isMobile()) window.scrollTo(0, 0);
}

/* ── 달 고르기 ── */
var mp = { year: 0, open: false };
function renderPicker() {
  $("mpYear").textContent = mp.year + "년";
  var has = {};
  state.tx.forEach(function (t) { if (t.date) has[monthOf(t.date)] = true; });
  var now = monthOf(todayStr());
  var grid = $("mpGrid");
  grid.textContent = "";
  for (var m = 1; m <= 12; m++) {
    (function (ym, m) {
      var b = el("button", (ym === state.month ? "cur" : "") + (ym === now ? " now" : "") + (has[ym] ? " has" : ""), m + "월");
      b.setAttribute("aria-label", mp.year + "년 " + m + "월" + (has[ym] ? ", 기록 있음" : "") + (ym === state.month ? ", 보는 중" : ""));
      b.onclick = function () { closePicker(true); if (ym !== state.month) { goMonth(ym); render(); } };
      grid.appendChild(b);
    })(mp.year + "-" + pad(m), m);
  }
}
function openPicker() {
  mp.year = parseInt(state.month.slice(0, 4), 10);
  mp.open = true;
  renderPicker();
  $("monthPicker").hidden = false;
  $("monthLabel").setAttribute("aria-expanded", "true");
  var cur = $("mpGrid").querySelector(".cur");
  if (cur) cur.focus();
}
export function closePicker(refocus) {
  if (!mp.open) return;
  mp.open = false;
  $("monthPicker").hidden = true;
  $("monthLabel").setAttribute("aria-expanded", "false");
  if (refocus) $("monthLabel").focus();
}

export function bindNav() {
  $("prev").onclick = function () { shiftMonth(-1); };
  $("next").onclick = function () { shiftMonth(1); };
  $("thisMonth").onclick = function () { goMonth(monthOf(todayStr())); $("date").value = todayStr(); render(); };

  var mq = window.matchMedia("(max-width: 820px)");
  if (mq && mq.addEventListener) mq.addEventListener("change", function () { if (started) render(); });
  document.querySelectorAll("#bnav button[data-view]").forEach(function (b) {
    b.onclick = function () { closePicker(); setView(b.dataset.view); };
  });

  $("monthLabel").onclick = function () { if (mp.open) closePicker(); else openPicker(); };
  $("mpPrev").onclick = function () { mp.year--; renderPicker(); };
  $("mpNext").onclick = function () { mp.year++; renderPicker(); };
  document.addEventListener("pointerdown", function (e) {
    if (mp.open && !$("monthPicker").contains(e.target) && e.target !== $("monthLabel")) closePicker();
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && mp.open) closePicker(true); });
}

// 마지막으로 본 화면 되살리기
export function restoreView() {
  var saved = null;
  try { saved = localStorage.getItem("gagyebu:view"); } catch (e) {}
  setView(saved || "add", true);
}
