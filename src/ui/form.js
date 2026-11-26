// 기록 입력: 지출/수입, 금액, 분류 칩, 날짜, 내용, 반복(한 번/매달/할부), 고치기·삭제

import { INST_OPTIONS } from "../constants.js";
import { $, el, won, todayStr, monthOf, parseAmt, fmtInput, newId, clone, clampDate, addMonths } from "../utils.js";
import { state, getCats, catNames, findDup } from "../state.js";
import { store, saveAll, removeAll } from "../storage.js";
import { ensureRecurring } from "../recurring.js";
import { setStatus } from "../app.js";
import { render } from "./render.js";
import { renderSuggest } from "./suggest.js";
import { openCatDialog } from "./categories.js";
import { isMobile, setView } from "./nav.js";

export function renderChips() {
  var box = $("chips");
  box.textContent = "";
  var cats = getCats(state.type);
  if (catNames(state.type).indexOf(state.cat) < 0) state.cat = cats[0].name;
  cats.forEach(function (c) {
    var b = el("button", "chip");
    var dot = el("i"); dot.style.background = c.color;
    b.appendChild(dot);
    b.appendChild(document.createTextNode(c.name));
    b.setAttribute("aria-pressed", String(state.cat === c.name));
    b.onclick = function () { state.cat = c.name; renderChips(); };
    box.appendChild(b);
  });
  var add = el("button", "chip add", "+ 분류");
  add.onclick = function () { openCatDialog(state.type, true); };
  box.appendChild(add);
}

export function renderForm() {
  document.querySelectorAll(".entry .seg button").forEach(function (b) {
    b.setAttribute("aria-pressed", String(b.dataset.t === state.type));
  });
  var editing = !!state.editingId;
  $("editNote").hidden = !editing;
  $("save").textContent = editing ? "고친 내용 저장" : "기록 추가";
  $("del").hidden = !editing;
  $("cancel").hidden = !editing;

  var sel = $("repeat");
  sel.hidden = editing;
  if (state.type === "income" && /^inst/.test(state.repeat)) state.repeat = "once";
  var opts = [["once", "한 번만"], ["monthly", "매달 이 날짜에"]];
  if (state.type === "expense") INST_OPTIONS.forEach(function (n) { opts.push(["inst" + n, n + "개월 할부"]); });
  var key = opts.map(function (o) { return o[0]; }).join(",");
  if (sel.dataset.key !== key) {
    sel.textContent = "";
    opts.forEach(function (o) { var op = el("option", null, o[1]); op.value = o[0]; sel.appendChild(op); });
    sel.dataset.key = key;
  }
  sel.value = state.repeat;
  updateRepeatNote();
  renderSuggest();
}

export function updateRepeatNote() {
  var note = $("repeatNote");
  if (state.editingId) {
    var t = state.tx.find(function (x) { return x.id === state.editingId; });
    note.textContent = t && t.inst ? "할부 " + t.inst.k + "/" + t.inst.n + "회차만 고쳐져요." : t && t.rid ? "이 달 기록만 고쳐져요. 다음 달부터는 원래대로 들어가요." : "";
    return;
  }
  var amt = parseAmt($("amount").value), date = $("date").value;
  if (state.repeat === "monthly") {
    var day = date ? parseInt(date.slice(8, 10), 10) : null;
    note.textContent = day ? "매달 " + day + "일에 자동으로 기록돼요. 그날이 지나고 가계부를 열면 채워져요." : "";
  } else if (/^inst/.test(state.repeat)) {
    var n = parseInt(state.repeat.slice(4), 10);
    if (amt && date) {
      var lastYm = addMonths(monthOf(date), n - 1);
      note.textContent = "매달 " + won(Math.floor(amt / n)) + "씩 " + n + "번, " + lastYm.slice(0, 4) + "년 " + parseInt(lastYm.slice(5, 7), 10) + "월까지 나눠 기록돼요.";
    } else note.textContent = "금액을 " + n + "개월로 나눠 매달 기록해요.";
  } else note.textContent = "";
}

/* ── 동작 ── */
export function defaultDateForMonth() {
  var t = todayStr();
  return monthOf(t) === state.month ? t : state.month + "-01";
}
export function resetForm() {
  state.editingId = null;
  state.repeat = "once";
  state.dupKey = null;
  $("amount").value = "";
  $("memo").value = "";
  $("hint").textContent = "";
  var d = $("date").value;
  if (!d || monthOf(d) !== state.month) $("date").value = defaultDateForMonth();
}
export function startEdit(t) {
  state.editingId = t.id;
  state.type = t.type;
  state.cat = t.cat;
  state.dupKey = null;
  $("amount").value = t.amount.toLocaleString("ko-KR");
  $("date").value = t.date;
  $("memo").value = t.memo || "";
  $("hint").textContent = "";
  render();
  if (catNames(t.type).indexOf(t.cat) < 0) setStatus("“" + t.cat + "” 분류는 지워졌어요. 저장하면 선택한 분류로 바뀌어요.", true);
  if (isMobile()) setView("add");
  $("amount").focus({ preventScroll: true });
}

var okTimer = null;
function flashOk(msg) {
  var h = $("hint");
  h.className = "hint ok";
  h.textContent = msg;
  clearTimeout(okTimer);
  okTimer = setTimeout(function () { if (h.className === "hint ok") { h.textContent = ""; h.className = "hint"; } }, 2500);
}

function afterSave(date) {
  if (monthOf(date) !== state.month) { state.month = monthOf(date); state.filterCat = null; }
  resetForm();
  $("date").value = date;
  render();
  flashOk("기록했어요. 내역에서 확인할 수 있어요.");
  $("amount").focus();
}

function save() {
  $("hint").className = "hint";
  var amt = parseAmt($("amount").value);
  var date = $("date").value;
  var memo = $("memo").value.trim();
  if (!amt) { $("hint").textContent = "금액을 입력해 주세요."; $("amount").focus(); return; }
  if (!date) { $("hint").textContent = "날짜를 골라 주세요."; $("date").focus(); return; }
  var btn = $("save");
  var fail = function () { $("hint").textContent = "저장하지 못했어요. 연결을 확인하고 다시 눌러 주세요."; };
  var done = function () { btn.disabled = false; };

  if (state.editingId) {
    var existing = state.tx.find(function (t) { return t.id === state.editingId; });
    if (!existing) { resetForm(); render(); return; }
    var tx = clone(existing);
    tx.type = state.type; tx.amount = amt; tx.cat = state.cat; tx.date = date; tx.memo = memo;
    btn.disabled = true;
    store.saveTx(tx).then(function () { afterSave(date); }, fail).then(done);
    return;
  }

  if (state.repeat === "once") {
    var key = state.type + "|" + amt + "|" + date;
    var dup = findDup(state.type, amt, date, null);
    if (dup && state.dupKey !== key) {
      state.dupKey = key;
      $("hint").textContent = "같은 날 같은 금액 기록(" + (dup.memo || dup.cat) + ")이 이미 있어요. 그래도 추가하려면 한 번 더 눌러 주세요.";
      return;
    }
  }

  btn.disabled = true;
  if (state.repeat === "monthly") {
    var rule = { id: newId("g"), type: state.type, amount: amt, cat: state.cat, memo: memo, day: parseInt(date.slice(8, 10), 10), start: date, skipped: [] };
    state.settings.recurring = state.settings.recurring.concat([rule]);
    store.saveSettings().then(function () {
      afterSave(date);
      return ensureRecurring().then(function (n) {
        if (!n) setStatus("매달 " + rule.day + "일 자동 기록을 등록했어요. 그날이 되면 들어가요.");
      });
    }, fail).then(done);
    return;
  }

  if (/^inst/.test(state.repeat)) {
    var n = parseInt(state.repeat.slice(4), 10);
    var base = Math.floor(amt / n), rem = amt - base * n;
    var g = newId("i"), day = parseInt(date.slice(8, 10), 10), now = Date.now();
    var list = [];
    for (var k = 0; k < n; k++) {
      list.push({
        id: newId("t") + k, type: "expense", amount: base + (k === 0 ? rem : 0), cat: state.cat,
        date: k === 0 ? date : clampDate(addMonths(monthOf(date), k), day),
        memo: memo, createdAt: now + k,
        inst: { g: g, k: k + 1, n: n, total: amt }
      });
    }
    saveAll(list).then(function () {
      afterSave(date);
      setStatus(n + "개월 할부로 나눠 기록했어요.");
    }, fail).then(done);
    return;
  }

  var single = { id: newId("t"), type: state.type, amount: amt, cat: state.cat, date: date, memo: memo, createdAt: Date.now() };
  store.saveTx(single).then(function () { afterSave(date); }, fail).then(done);
}

function del() {
  var t = state.tx.find(function (x) { return x.id === state.editingId; });
  if (!t) return;
  var fail = function () { $("hint").textContent = "삭제하지 못했어요. 다시 눌러 주세요."; };
  if (t.inst) {
    var group = state.tx.filter(function (x) { return x.inst && x.inst.g === t.inst.g; });
    if (!confirm("이 할부 기록 " + group.length + "건을 모두 삭제할까요?")) return;
    removeAll(group.map(function (x) { return x.id; })).then(function () { resetForm(); render(); }, fail);
    return;
  }
  if (t.rid) {
    var rule = state.settings.recurring.find(function (r) { return r.id === t.rid; });
    if (!confirm(rule ? "이 달 기록만 삭제할까요? 다음 달부터는 계속 자동으로 들어가요. 아예 멈추려면 “매달 자동 기록”에서 그만을 눌러 주세요." : "이 내역을 삭제할까요?")) return;
    var p = Promise.resolve();
    if (rule) {
      rule.skipped = (rule.skipped || []).concat([monthOf(t.date)]);
      p = store.saveSettings();
    }
    p.then(function () { return store.removeTx(t.id); }).then(function () { resetForm(); render(); }, fail);
    return;
  }
  if (!confirm("이 내역을 삭제할까요?")) return;
  store.removeTx(t.id).then(function () { resetForm(); render(); }, fail);
}

export function bindForm() {
  document.querySelectorAll(".entry .seg button").forEach(function (b) {
    b.onclick = function () {
      if (state.type === b.dataset.t) return;
      state.type = b.dataset.t;
      state.cat = getCats(state.type)[0].name;
      state.dupKey = null;
      render();
    };
  });
  $("amount").addEventListener("input", function () { fmtInput(this); $("hint").textContent = ""; state.dupKey = null; updateRepeatNote(); });
  $("date").addEventListener("change", function () { state.dupKey = null; $("hint").textContent = ""; updateRepeatNote(); });
  $("repeat").addEventListener("change", function () { state.repeat = this.value; updateRepeatNote(); });
  [$("amount"), $("memo")].forEach(function (i) {
    i.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.isComposing) save(); });
  });
  $("save").onclick = save;
  $("del").onclick = del;
  $("cancel").onclick = function () { resetForm(); render(); };
}
