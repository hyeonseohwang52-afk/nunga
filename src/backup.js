// 백업·복원: 전체 백업(JSON), CSV 저장, JSON/CSV에서 되살리기(빠진 것만 더함)
// 파일 저장은 지금 claude.ai의 use("downloads") 를 쓴다. 앱에서는 Filesystem + Share 로 바꿀 예정 (5단계).

import { PALETTE } from "./constants.js";
import { $, todayStr, pad, parseAmt, newId, clone } from "./utils.js";
import { state, getCats, normSettings, monthTx } from "./state.js";
import { store } from "./storage.js";
import { ensureRecurring } from "./recurring.js";
import { setStatus } from "./app.js";
import { render } from "./ui/render.js";
import { closePicker } from "./ui/nav.js";

var dlApi = null;
var bk = { plan: null, busy: false };

export function setDownloadApi(api) { dlApi = api; }

function bkMsg(text, err) {
  var m = $("bkMsg");
  m.textContent = text;
  m.style.color = err ? "var(--out)" : "var(--act)";
}
function csvCell(s) {
  s = String(s == null ? "" : s);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
export function buildCsv(rows) {
  var lines = ["날짜,구분,분류,내용,금액"];
  rows.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.createdAt || 0) - (b.createdAt || 0); })
    .forEach(function (t) {
      lines.push([t.date, t.type === "income" ? "수입" : "지출", t.cat, t.memo || "", t.amount].map(csvCell).join(","));
    });
  return "﻿" + lines.join("\r\n");
}
function saveFile(name, data, okText) {
  if (!dlApi) return;
  dlApi.save({ filename: name, data: data }).then(function (r) {
    if (r && r.status === "saved") bkMsg(okText);
  }).catch(function (e) {
    var c = e && e.code;
    if (c === "declined") return;
    if (c === "host_unavailable") bkMsg("이 앱에서는 파일을 저장할 수 없어요. 브라우저나 컴퓨터에서 열어 저장해 주세요.", true);
    else bkMsg("파일을 저장하지 못했어요. 다시 시도해 주세요.", true);
  });
}
function openBackup() {
  closePicker();
  bk.plan = null;
  $("bkFile").value = "";
  $("bkPreview").hidden = true;
  $("bkMsg").textContent = "";
  $("bkSaveArea").hidden = !dlApi;
  $("bkSaveNA").hidden = !!dlApi;
  $("bkCsvMonth").textContent = parseInt(state.month.slice(5, 7), 10) + "월";
  $("backupDialog").showModal();
}

export function parseCsv(text) {
  text = text.replace(/^﻿/, "");
  var rows = [], row = [], cell = "", inQ = false;
  for (var i = 0; i < text.length; i++) {
    var ch = text[i];
    if (inQ) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else inQ = false; }
      else cell += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(function (r) { return r.some(function (c) { return c.trim() !== ""; }); });
}
function normDate(s) {
  var m = String(s || "").match(/(\d{4})\D{0,3}(\d{1,2})\D{0,3}(\d{1,2})/);
  if (!m) return null;
  var mo = +m[2], d = +m[3];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return m[1] + "-" + pad(mo) + "-" + pad(d);
}
function sameKey(t) { return t.type + "|" + t.date + "|" + t.amount + "|" + (t.memo || "").trim(); }

export function planFromCsv(text) {
  var rows = parseCsv(text);
  if (!rows.length) throw new Error("empty");
  var head = rows[0].map(function (h) { return h.trim(); });
  var ix = { date: head.indexOf("날짜"), type: head.indexOf("구분"), cat: head.indexOf("분류"), memo: head.indexOf("내용"), amount: head.indexOf("금액") };
  if (ix.date < 0 || ix.amount < 0) throw new Error("format");
  var have = {};
  state.tx.forEach(function (t) { have[sameKey(t)] = true; });
  var items = [], skipped = 0, invalid = 0, now = Date.now();
  rows.slice(1).forEach(function (r, i) {
    var date = normDate(r[ix.date]);
    var amount = parseAmt(r[ix.amount]);
    if (!date || !amount) { invalid++; return; }
    var typeTxt = ix.type >= 0 ? r[ix.type] || "" : "";
    var type = /수입|income/i.test(typeTxt) ? "income" : "expense";
    var cat = ix.cat >= 0 && (r[ix.cat] || "").trim() ? r[ix.cat].trim().slice(0, 12) : "기타";
    var memo = ix.memo >= 0 ? (r[ix.memo] || "").trim().slice(0, 60) : "";
    var t = { id: newId("t") + i, type: type, amount: amount, cat: cat, date: date, memo: memo, createdAt: now + i };
    if (have[sameKey(t)]) { skipped++; return; }
    items.push(t);
  });
  return { kind: "csv", items: items, skipped: skipped, invalid: invalid, total: rows.length - 1, settings: null };
}
export function planFromJson(text) {
  var data = JSON.parse(text);
  if (!data || !Array.isArray(data.tx)) throw new Error("format");
  var ids = {}, keys = {};
  state.tx.forEach(function (t) { ids[t.id] = true; keys[sameKey(t)] = true; });
  var items = [], skipped = 0, invalid = 0;
  data.tx.forEach(function (raw) {
    if (!raw || typeof raw !== "object") { invalid++; return; }
    var date = normDate(raw.date), amount = Math.round(Math.abs(Number(raw.amount)));
    if (!raw.id || !/^[A-Za-z0-9_\-.~:@+]{1,200}$/.test(String(raw.id)) || !date || !amount || !isFinite(amount)) { invalid++; return; }
    var t = { id: String(raw.id), type: raw.type === "income" ? "income" : "expense", amount: amount, cat: String(raw.cat || "기타").slice(0, 12), date: date, memo: String(raw.memo || "").slice(0, 60), createdAt: Number(raw.createdAt) || 0 };
    if (raw.rid) t.rid = String(raw.rid);
    if (raw.inst && raw.inst.g) t.inst = { g: String(raw.inst.g), k: +raw.inst.k || 1, n: +raw.inst.n || 1, total: +raw.inst.total || amount };
    if (ids[t.id] || keys[sameKey(t)]) { skipped++; return; }
    items.push(t);
  });
  return { kind: "json", items: items, skipped: skipped, invalid: invalid, total: data.tx.length, settings: data.settings ? normSettings(data.settings) : null };
}

function showPlan(plan) {
  bk.plan = plan;
  var s = "파일에서 기록 " + plan.total.toLocaleString("ko-KR") + "건을 찾았어요. 새로 더할 기록 " + plan.items.length.toLocaleString("ko-KR") + "건";
  if (plan.skipped) s += ", 이미 있어서 건너뛸 기록 " + plan.skipped.toLocaleString("ko-KR") + "건";
  if (plan.invalid) s += ", 읽지 못한 줄 " + plan.invalid + "개";
  $("bkSummary").textContent = s + ".";
  $("bkSetWrap").hidden = !plan.settings;
  $("bkSettings").checked = false;
  var go = $("bkGo");
  go.disabled = !plan.items.length && !plan.settings;
  go.textContent = plan.items.length ? plan.items.length.toLocaleString("ko-KR") + "건 되살리기" : (plan.settings ? "설정만 되살리기" : "더할 기록이 없어요");
  $("bkPreview").hidden = false;
}
function readBackupFile(file) {
  $("bkMsg").textContent = "";
  $("bkPreview").hidden = true;
  if (!file) return;
  var r = new FileReader();
  r.onload = function () {
    var text = String(r.result || "");
    try {
      var isJson = /\.json$/i.test(file.name) || /^\s*\{/.test(text);
      showPlan(isJson ? planFromJson(text) : planFromCsv(text));
    } catch (e) {
      bkMsg("이 가계부에서 저장한 백업이나 CSV 파일이 아닌 것 같아요. 첫 줄에 날짜, 금액 칸이 있는지 확인해 주세요.", true);
    }
  };
  r.onerror = function () { bkMsg("파일을 열지 못했어요.", true); };
  r.readAsText(file, "utf-8");
}
function applyPlan() {
  var plan = bk.plan;
  if (!plan || bk.busy) return;
  var useSettings = plan.settings && $("bkSettings").checked;
  bk.busy = true;
  $("bkGo").disabled = true;
  var total = plan.items.length, doneN = 0;
  if (total) bkMsg("되살리는 중… 0 / " + total);
  var p = Promise.resolve();
  plan.items.forEach(function (t) {
    p = p.then(function () { return store.saveTx(t); }).then(function () {
      doneN++;
      if (doneN % 10 === 0 || doneN === total) bkMsg("되살리는 중… " + doneN + " / " + total);
    });
  });
  p.then(function () {
    if (useSettings) state.settings = clone(plan.settings);
    var cats = { expense: getCats("expense").map(function (c) { return { name: c.name, color: c.color }; }), income: getCats("income").map(function (c) { return { name: c.name, color: c.color }; }) };
    var added = 0;
    plan.items.forEach(function (t) {
      var list = cats[t.type];
      if (list.some(function (c) { return c.name === t.cat; })) return;
      list.push({ name: t.cat, color: PALETTE[(list.length + added) % PALETTE.length] });
      added++;
    });
    if (added || useSettings) {
      state.settings.cats = cats;
      return store.saveSettings().then(function () { return added; });
    }
    return added;
  }).then(function (added) {
    bk.busy = false;
    bk.plan = null;
    $("bkPreview").hidden = true;
    $("bkFile").value = "";
    render();
    var msg = total ? total.toLocaleString("ko-KR") + "건을 되살렸어요." : "설정을 되살렸어요.";
    if (useSettings && total) msg = total.toLocaleString("ko-KR") + "건과 설정을 되살렸어요.";
    if (added) msg += " 없던 분류 " + added + "개도 만들었어요.";
    bkMsg(msg);
    setStatus(msg);
    if (useSettings) ensureRecurring();
  }, function () {
    bk.busy = false;
    $("bkGo").disabled = false;
    bkMsg(doneN + "건까지 되살리고 나머지는 실패했어요. 같은 파일로 다시 하면 빠진 것만 더해져요.", true);
    render();
  });
}

export function bindBackup() {
  $("backupOpen").onclick = openBackup;
  $("backupClose").onclick = function () { if (!bk.busy) $("backupDialog").close(); };
  $("backupDialog").addEventListener("cancel", function (e) { if (bk.busy) e.preventDefault(); });
  $("bkJson").onclick = function () {
    var data = JSON.stringify({ app: "gagyebu", version: 1, exportedAt: new Date().toISOString(), tx: state.tx, settings: state.settings });
    saveFile("가계부-백업-" + todayStr() + ".json", data, "전체 백업을 저장했어요. 안전한 곳에 보관해 두세요.");
  };
  $("bkCsvMonth").onclick = function () {
    saveFile("가계부-" + state.month + ".csv", buildCsv(monthTx()), parseInt(state.month.slice(5, 7), 10) + "월 기록을 표 파일로 저장했어요.");
  };
  $("bkCsvAll").onclick = function () {
    saveFile("가계부-전체-" + todayStr() + ".csv", buildCsv(state.tx), "전체 기록을 표 파일로 저장했어요.");
  };
  $("bkFile").addEventListener("change", function () { readBackupFile(this.files && this.files[0]); });
  $("bkGo").onclick = applyPlan;
}
