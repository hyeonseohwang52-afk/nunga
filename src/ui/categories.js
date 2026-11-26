// 분류·예산 관리 창: 분류 추가/이름 변경/색/삭제, 분류별 월 예산
// 이름을 바꾸면 지난 거래·자동 기록 규칙·분류 예산의 이름도 함께 바뀐다.

import { PALETTE } from "../constants.js";
import { $, el, parseAmt, fmtInput, clone } from "../utils.js";
import { state, getCats } from "../state.js";
import { store, saveAll } from "../storage.js";
import { setStatus } from "../app.js";
import { render } from "./render.js";

var dlg = { type: "expense", draft: null };

export function openCatDialog(type, addNew) {
  var b = state.settings.catBudgets || {};
  dlg.type = type;
  dlg.draft = {
    expense: getCats("expense").map(function (c) { return { orig: c.name, name: c.name, color: c.color, budget: b[c.name] || 0 }; }),
    income: getCats("income").map(function (c) { return { orig: c.name, name: c.name, color: c.color, budget: 0 }; })
  };
  if (addNew) addDraftRow();
  $("catDlgErr").textContent = "";
  renderCatDialog();
  $("catDialog").showModal();
  if (addNew) { var inputs = $("crows").querySelectorAll("input.name"); if (inputs.length) inputs[inputs.length - 1].focus(); }
}
function addDraftRow() {
  var rows = dlg.draft[dlg.type];
  var used = rows.map(function (r) { return r.color; });
  var color = PALETTE.find(function (c) { return used.indexOf(c) < 0; }) || PALETTE[rows.length % PALETTE.length];
  rows.push({ orig: null, name: "", color: color, budget: 0 });
}
function renderCatDialog() {
  document.querySelectorAll("#catDlgSeg button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.t === dlg.type)); });
  var isExp = dlg.type === "expense";
  $("crowHead").style.display = isExp ? "" : "none";
  var box = $("crows");
  box.textContent = "";
  dlg.draft[dlg.type].forEach(function (r, i) {
    var row = el("div", "crow" + (isExp ? "" : " inc"));
    var col = el("input"); col.type = "color"; col.value = r.color;
    col.setAttribute("aria-label", "색");
    col.oninput = function () { r.color = col.value; };
    var name = el("input", "field name"); name.value = r.name; name.maxLength = 12; name.placeholder = "분류 이름";
    name.setAttribute("aria-label", "분류 이름");
    name.oninput = function () { r.name = name.value; };
    row.appendChild(col); row.appendChild(name);
    if (isExp) {
      var bud = el("input", "field"); bud.inputMode = "numeric"; bud.placeholder = "예산 없음";
      bud.value = r.budget ? r.budget.toLocaleString("ko-KR") : "";
      bud.setAttribute("aria-label", (r.name || "새 분류") + " 한 달 예산");
      bud.oninput = function () { fmtInput(bud); r.budget = parseAmt(bud.value); };
      row.appendChild(bud);
    }
    var x = el("button", "x", "✕");
    x.setAttribute("aria-label", (r.name || "이 분류") + " 지우기");
    x.onclick = function () {
      if (dlg.draft[dlg.type].length <= 1) { $("catDlgErr").textContent = "분류는 하나 이상 있어야 해요."; return; }
      dlg.draft[dlg.type].splice(i, 1); renderCatDialog();
    };
    row.appendChild(x);
    box.appendChild(row);
  });
}
function saveCatDialog() {
  var err = $("catDlgErr");
  var types = ["expense", "income"];
  for (var ti = 0; ti < types.length; ti++) {
    var seen = {};
    var rows = dlg.draft[types[ti]].filter(function (r) { return r.orig || r.name.trim(); });
    if (!rows.length) { err.textContent = "분류는 하나 이상 있어야 해요."; return; }
    for (var i = 0; i < rows.length; i++) {
      var nm = rows[i].name.trim();
      if (!nm) { err.textContent = "이름이 빈 분류가 있어요."; dlg.type = types[ti]; renderCatDialog(); return; }
      if (seen[nm]) { err.textContent = "“" + nm + "” 분류가 두 개 있어요. 이름을 다르게 해 주세요."; dlg.type = types[ti]; renderCatDialog(); return; }
      seen[nm] = true;
    }
    dlg.draft[types[ti]] = rows;
  }
  var maps = { expense: {}, income: {} };
  var cats = {}, catBudgets = {};
  types.forEach(function (t) {
    cats[t] = dlg.draft[t].map(function (r) {
      var nm = r.name.trim();
      if (r.orig && r.orig !== nm) maps[t][r.orig] = nm;
      if (t === "expense" && r.budget > 0) catBudgets[nm] = r.budget;
      return { name: nm, color: r.color };
    });
  });
  state.settings.cats = cats;
  state.settings.catBudgets = catBudgets;
  state.settings.recurring.forEach(function (r) { if (maps[r.type][r.cat]) r.cat = maps[r.type][r.cat]; });
  if (state.filterCat && maps.expense[state.filterCat]) state.filterCat = maps.expense[state.filterCat];
  if (maps[state.type][state.cat]) state.cat = maps[state.type][state.cat];

  var changed = state.tx.filter(function (t) { return maps[t.type] && maps[t.type][t.cat]; }).map(function (t) {
    var c = clone(t); c.cat = maps[t.type][t.cat]; return c;
  });
  var btn = $("catDlgSave");
  btn.disabled = true;
  store.saveSettings().then(function () { return saveAll(changed); }).then(function () {
    $("catDialog").close();
    render();
    setStatus(changed.length ? "분류를 저장하고 지난 기록 " + changed.length + "건의 이름도 바꿨어요." : "분류와 예산을 저장했어요.");
  }, function () {
    err.textContent = "저장하지 못했어요. 다시 눌러 주세요.";
    render();
  }).then(function () { btn.disabled = false; });
}

export function bindCategories() {
  $("catManage").onclick = function () { openCatDialog("expense", false); };
  $("catDlgClose").onclick = function () { $("catDialog").close(); };
  document.querySelectorAll("#catDlgSeg button").forEach(function (b) {
    b.onclick = function () { dlg.type = b.dataset.t; $("catDlgErr").textContent = ""; renderCatDialog(); };
  });
  $("crowAdd").onclick = function () {
    addDraftRow(); renderCatDialog();
    var inputs = $("crows").querySelectorAll("input.name");
    inputs[inputs.length - 1].focus();
  };
  $("catDlgSave").onclick = saveCatDialog;
}
