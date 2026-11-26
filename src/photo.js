// 사진으로 기록: 영수증·카드 문자·앱 캡처를 Claude가 읽어 확인 목록으로 보여 준다.
// 지금은 claude.ai의 use("sample") 로 읽는다. 앱에서는 서버 함수 + Claude API 로 바꿀 예정 (6단계).

import { $, el, won, todayStr, monthOf, parseAmt, fmtInput, newId, clampDate, addMonths, mdLabel } from "./utils.js";
import { state, catNames, findDup } from "./state.js";
import { store } from "./storage.js";
import { setStatus } from "./app.js";
import { render } from "./ui/render.js";

export var snap = { api: null, limits: null, items: [], busy: false, ctrl: null };

function readDataUrl(file) {
  return new Promise(function (res, rej) {
    var r = new FileReader();
    r.onload = function () { res(r.result); };
    r.onerror = function () { rej(new Error("read")); };
    r.readAsDataURL(file);
  });
}
function loadImg(src) {
  return new Promise(function (res, rej) {
    var img = new Image();
    img.onload = function () { res(img); };
    img.onerror = function () { rej(new Error("decode")); };
    img.src = src;
  });
}
function prepImage(file) {
  return readDataUrl(file).then(function (url) {
    return loadImg(url).then(function (img) {
      var s = Math.min(1, 2000 / Math.max(img.width, img.height));
      var okType = snap.limits.mediaTypes.indexOf(file.type) >= 0;
      if (s === 1 && okType && file.size <= snap.limits.maxInputBytes) return { blob: file, thumb: url };
      var c = document.createElement("canvas");
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      return new Promise(function (res) { c.toBlob(function (b) { res({ blob: b || file, thumb: url }); }, "image/jpeg", 0.88); });
    }, function () { return { blob: file, thumb: null }; });
  });
}
function reviewMsg(text, isErr, spin) {
  var m = $("reviewMsg");
  m.textContent = "";
  m.className = "review-msg" + (isErr ? " err" : "");
  if (spin) m.appendChild(el("span", "spinner"));
  m.appendChild(document.createTextNode(text));
}
export function closeReview() {
  if (snap.ctrl) snap.ctrl.abort();
  snap.items = []; snap.busy = false; snap.ctrl = null;
  $("review").hidden = true;
  $("reviewItems").textContent = "";
  $("thumbs").textContent = "";
  $("photo").value = "";
}
export function buildPrompt() {
  var t = todayStr();
  return [
    "아래 사진들은 한국의 가계부 사용자가 올린 영수증, 카드 결제 문자, 은행·카드 앱 캡처 같은 것입니다.",
    "사진에 보이는 거래를 가계부 항목으로 뽑아 주세요. 오늘은 " + t + "입니다.",
    "",
    "규칙:",
    "- 영수증 한 장은 품목별로 나누지 말고 최종 결제 금액 한 건으로 적습니다.",
    "- 카드 내역, 결제 문자, 은행 앱 캡처처럼 여러 거래가 보이면 거래마다 한 건씩 적습니다.",
    "- 취소되거나 환불된 거래는 빼고, 여러 사진에 같은 거래가 겹치면 한 번만 적습니다.",
    "- 할부 결제라면 할부 개월 수를 installments에 숫자로 적고, amount는 총 결제 금액으로 적습니다. 일시불이면 installments는 1.",
    "- type: 돈이 나가면 \"expense\", 들어오면 \"income\".",
    "- amount: 원 단위의 양의 정수.",
    "- date: YYYY-MM-DD. 연도가 안 보이면 오늘을 넘지 않는 가장 가까운 날짜의 연도로, 날짜가 아예 없으면 오늘로.",
    "- memo: 가게 이름이나 거래 내용, 20자 이내.",
    "- cat: expense면 " + JSON.stringify(catNames("expense")) + " 중 하나, income이면 " + JSON.stringify(catNames("income")) + " 중 하나.",
    "- 거래를 찾을 수 없으면 빈 배열 []을 답합니다.",
    "",
    "JSON 배열만 답하세요. 예시:",
    "[{\"date\":\"" + t + "\",\"type\":\"expense\",\"amount\":4500,\"cat\":\"" + catNames("expense")[0] + "\",\"memo\":\"김밥천국\",\"installments\":1}]"
  ].join("\n");
}
function cleanItem(r) {
  if (!r || typeof r !== "object") return null;
  var type = r.type === "income" ? "income" : "expense";
  var amount = Math.round(Math.abs(Number(r.amount)));
  if (!amount || !isFinite(amount)) return null;
  var names = catNames(type);
  var cat = names.indexOf(r.cat) >= 0 ? r.cat : (names.indexOf("기타") >= 0 ? "기타" : names[names.length - 1]);
  var date = /^\d{4}-\d{2}-\d{2}$/.test(String(r.date)) ? String(r.date) : todayStr();
  var inst = parseInt(r.installments, 10);
  inst = type === "expense" && inst > 1 && inst <= 36 ? inst : 1;
  return { on: true, type: type, amount: amount, cat: cat, date: date, memo: String(r.memo || "").slice(0, 60), inst: inst };
}
function itemDup(it) {
  var d = findDup(it.type, it.amount, it.date, null);
  if (d) return d;
  if (it.inst > 1) {
    // 할부 첫 회차와 겹치는지
    for (var i = 0; i < state.tx.length; i++) {
      var t = state.tx[i];
      if (t.inst && t.inst.total === it.amount && t.inst.k === 1 && t.date === it.date) return t;
    }
  }
  return null;
}

function handleFiles(fileList) {
  if (!snap.api || snap.busy) return;
  var files = Array.prototype.slice.call(fileList || []).filter(function (f) { return /^image\//.test(f.type) || f.type === ""; });
  if (!files.length) return;
  var max = snap.limits.maxCount || 1;
  var extra = files.length > max;
  files = files.slice(0, max);

  closeReview();
  snap.busy = true;
  $("review").hidden = false;
  $("reviewActions").hidden = true;
  reviewMsg("사진을 준비하는 중…", false, true);

  Promise.all(files.map(prepImage)).then(function (prepped) {
    var th = $("thumbs");
    prepped.forEach(function (p) {
      if (!p.thumb) return;
      var img = el("img"); img.src = p.thumb; img.alt = "올린 사진";
      th.appendChild(img);
    });
    reviewMsg("사진에서 내역을 읽는 중…" + (extra ? " (한 번에 " + max + "장까지만 읽어요)" : ""), false, true);
    snap.ctrl = new AbortController();
    return snap.api.json(buildPrompt(), {
      images: prepped.map(function (p) { return p.blob; }),
      signal: snap.ctrl.signal,
      modelTier: "default"
    });
  }).then(function (result) {
    snap.busy = false;
    var arr = Array.isArray(result) ? result : (result && Array.isArray(result.items) ? result.items : []);
    snap.items = arr.map(cleanItem).filter(Boolean);
    if (!snap.items.length) {
      reviewMsg("사진에서 거래 내역을 찾지 못했어요. 금액과 가게 이름이 잘 보이게 다시 찍어 보세요.", true);
      $("reviewActions").hidden = false;
      $("reviewAdd").hidden = true;
      return;
    }
    var dups = 0;
    snap.items.forEach(function (it) { if (itemDup(it)) { it.on = false; dups++; } });
    reviewMsg(snap.items.length + "건을 찾았어요." + (dups ? " 그중 " + dups + "건은 이미 기록된 것 같아서 체크를 꺼 뒀어요." : "") + " 맞는지 확인하고 고칠 곳이 있으면 고쳐 주세요.");
    renderReview();
  }).catch(function (e) {
    snap.busy = false;
    if (e && e.name === "AbortError") return;
    var code = e && e.code;
    var msg = "사진을 읽지 못했어요. 다시 올려 주세요.";
    if (code === "not_granted") msg = "사진 분석이 허용되지 않았어요. 페이지의 권한 설정에서 허용하면 쓸 수 있어요.";
    else if (code === "rate_limited") msg = "지금은 사용량 한도에 걸렸어요. 잠시 뒤에 다시 시도해 주세요.";
    else if (code === "image_rejected" || code === "images_unavailable") msg = "이 사진 형식은 읽을 수 없어요. JPG나 PNG 사진으로 올려 주세요.";
    else if (code === "invalid_json") msg = "사진에서 내역을 정리하지 못했어요. 한 번 더 올려 주세요.";
    reviewMsg(msg, true);
    $("reviewActions").hidden = false;
    $("reviewAdd").hidden = true;
  });
}

function renderReview() {
  var box = $("reviewItems");
  box.textContent = "";
  snap.items.forEach(function (it) {
    var row = el("div", "ritem " + it.type + (it.on ? "" : " off"));
    var cb = el("input"); cb.type = "checkbox"; cb.checked = it.on;
    cb.setAttribute("aria-label", "이 내역 추가하기");
    cb.onchange = function () { it.on = cb.checked; row.classList.toggle("off", !it.on); updateAddBtn(); };
    row.appendChild(cb);

    var r1 = el("div", "r1");
    var memo = el("input", "field"); memo.value = it.memo; memo.placeholder = "내용"; memo.maxLength = 60;
    memo.setAttribute("aria-label", "내용");
    memo.oninput = function () { it.memo = memo.value; };
    var amt = el("input", "field amt-in"); amt.inputMode = "numeric"; amt.value = it.amount.toLocaleString("ko-KR");
    amt.setAttribute("aria-label", "금액");
    r1.appendChild(memo); r1.appendChild(amt);
    row.appendChild(r1);

    var r2 = el("div", "r2");
    var date = el("input", "field"); date.type = "date"; date.value = it.date;
    date.setAttribute("aria-label", "날짜");
    var typ = el("select", "field");
    [["expense", "지출"], ["income", "수입"]].forEach(function (o) { var op = el("option", null, o[1]); op.value = o[0]; typ.appendChild(op); });
    typ.value = it.type;
    typ.setAttribute("aria-label", "구분");
    var cat = el("select", "field");
    cat.setAttribute("aria-label", "분류");
    function fillCats() {
      cat.textContent = "";
      catNames(it.type).forEach(function (n) { var op = el("option", null, n); op.value = n; cat.appendChild(op); });
      cat.value = it.cat;
    }
    fillCats();
    r2.appendChild(date); r2.appendChild(typ); r2.appendChild(cat);
    row.appendChild(r2);

    var note = el("div", "dupnote");
    function refreshNote() {
      var d = itemDup(it);
      var parts = [];
      if (it.inst > 1) parts.push(it.inst + "개월 할부로 나눠 기록돼요.");
      if (d) parts.push("이미 있는 것 같아요: " + mdLabel(d.date) + " " + (d.memo || d.cat) + " " + won(d.amount));
      note.textContent = parts.join(" ");
      note.style.color = d ? "" : "var(--ink-soft)";
    }
    refreshNote();
    row.appendChild(note);

    amt.oninput = function () { fmtInput(amt); it.amount = parseAmt(amt.value); refreshNote(); updateAddBtn(); };
    date.onchange = function () { it.date = date.value; refreshNote(); updateAddBtn(); };
    typ.onchange = function () {
      it.type = typ.value;
      if (it.type === "income") it.inst = 1;
      var names = catNames(it.type);
      if (names.indexOf(it.cat) < 0) it.cat = names.indexOf("기타") >= 0 ? "기타" : names[0];
      row.className = "ritem " + it.type + (it.on ? "" : " off");
      fillCats(); refreshNote();
    };
    cat.onchange = function () { it.cat = cat.value; };
    box.appendChild(row);
  });
  $("reviewActions").hidden = false;
  $("reviewAdd").hidden = false;
  updateAddBtn();
}

function chosen() { return snap.items.filter(function (it) { return it.on && it.amount > 0 && it.date; }); }
function updateAddBtn() {
  var n = chosen().length;
  var b = $("reviewAdd");
  b.textContent = n ? n + "건 가계부에 추가" : "추가할 내역을 골라 주세요";
  b.disabled = !n;
}

function addReviewed() {
  var picked = chosen();
  if (!picked.length) return;
  var b = $("reviewAdd");
  b.disabled = true;
  var now = Date.now(), lastDate = null, txs = [];
  picked.forEach(function (it, i) {
    lastDate = it.date;
    if (it.inst > 1) {
      var n = it.inst, base = Math.floor(it.amount / n), rem = it.amount - base * n, g = newId("i"), day = parseInt(it.date.slice(8, 10), 10);
      for (var k = 0; k < n; k++) {
        txs.push({ id: newId("t") + k, type: "expense", amount: base + (k === 0 ? rem : 0), cat: it.cat,
          date: k === 0 ? it.date : clampDate(addMonths(monthOf(it.date), k), day),
          memo: (it.memo || "").trim(), createdAt: now + i * 100 + k, inst: { g: g, k: k + 1, n: n, total: it.amount } });
      }
    } else {
      txs.push({ id: newId("t") + i, type: it.type, amount: it.amount, cat: it.cat, date: it.date, memo: (it.memo || "").trim(), createdAt: now + i * 100 });
    }
  });
  var saved = 0;
  var p = Promise.resolve();
  txs.forEach(function (tx) { p = p.then(function () { return store.saveTx(tx).then(function () { saved++; }); }); });
  p.then(function () {
    if (lastDate && monthOf(lastDate) !== state.month) { state.month = monthOf(lastDate); state.filterCat = null; }
    closeReview();
    render();
    setStatus(picked.length + "건을 사진에서 가져와 기록했어요.");
  }, function () {
    reviewMsg(saved + "건까지 저장했어요. 나머지는 저장하지 못했어요. 이미 들어간 기록은 거래 내역에서 확인해 주세요.", true);
    b.disabled = false;
    render();
  });
}

export function bindPhoto() {
  $("photo").addEventListener("change", function () { handleFiles(this.files); });
  var drop = $("snapDrop");
  drop.addEventListener("dragover", function (e) { e.preventDefault(); drop.classList.add("over"); });
  drop.addEventListener("dragleave", function () { drop.classList.remove("over"); });
  drop.addEventListener("drop", function (e) {
    e.preventDefault(); drop.classList.remove("over");
    if (e.dataTransfer) handleFiles(e.dataTransfer.files);
  });
  $("reviewAdd").onclick = addReviewed;
  $("reviewCancel").onclick = closeReview;
}
