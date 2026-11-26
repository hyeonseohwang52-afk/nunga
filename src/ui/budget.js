// 이번 달 전체 예산: 남은 돈, 하루에 쓸 수 있는 돈

import { $, el, won, todayStr, monthOf, daysIn, parseAmt, fmtInput } from "../utils.js";
import { state } from "../state.js";
import { store } from "../storage.js";
import { setStatus } from "../app.js";
import { render } from "./render.js";

export function renderBudget(outSum) {
  var body = $("budgetBody");
  body.textContent = "";
  var budget = state.settings.budget;
  $("budgetToggle").textContent = budget ? "바꾸기" : "정하기";
  $("budgetEdit").hidden = !state.budgetOpen;
  if (!budget) {
    body.appendChild(el("p", "empty-small", "예산을 정하면 얼마나 남았는지, 하루에 얼마씩 쓸 수 있는지 알려 드려요."));
    return;
  }
  var ratio = outSum / budget;
  var meter = el("div", "meter" + (ratio > 1 ? " over" : ""));
  var fill = el("div"); fill.style.width = Math.min(100, ratio * 100) + "%";
  meter.appendChild(fill);
  meter.setAttribute("role", "progressbar");
  meter.setAttribute("aria-valuemin", "0");
  meter.setAttribute("aria-valuemax", "100");
  meter.setAttribute("aria-valuenow", String(Math.round(Math.min(100, ratio * 100))));
  body.appendChild(meter);

  var p = el("p", "budget-text");
  p.style.margin = "0";
  var left = budget - outSum;
  if (left >= 0) {
    p.appendChild(document.createTextNode(won(budget) + " 중 "));
    p.appendChild(el("b", null, won(left)));
    p.appendChild(document.createTextNode(" 남았어요"));
    var now = new Date();
    if (monthOf(todayStr()) === state.month) {
      var daysLeft = daysIn(state.month) - now.getDate() + 1;
      p.appendChild(document.createTextNode(". 하루 "));
      p.appendChild(el("b", null, won(left / daysLeft)));
      p.appendChild(document.createTextNode("씩 쓸 수 있어요"));
    }
  } else {
    p.appendChild(document.createTextNode("예산 " + won(budget) + "보다 "));
    var over = el("b", null, won(-left)); over.style.color = "var(--out)";
    p.appendChild(over);
    p.appendChild(document.createTextNode(" 더 썼어요"));
  }
  body.appendChild(p);
}

function saveBudget() {
  state.settings.budget = parseAmt($("budgetInput").value);
  state.budgetOpen = false;
  render();
  store.saveSettings().catch(function () { setStatus("예산을 저장하지 못했어요. 다시 시도해 주세요.", true); });
}

export function bindBudget() {
  $("budgetToggle").onclick = function () {
    state.budgetOpen = !state.budgetOpen;
    $("budgetInput").value = state.settings.budget ? state.settings.budget.toLocaleString("ko-KR") : "";
    render();
    if (state.budgetOpen) $("budgetInput").focus();
  };
  $("budgetInput").addEventListener("input", function () { fmtInput(this); });
  $("budgetSave").onclick = saveBudget;
  $("budgetInput").addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.isComposing) saveBudget(); });
}
