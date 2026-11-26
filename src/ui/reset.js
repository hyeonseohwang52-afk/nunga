// 초기화: 기록만 / 전부. "초기화"를 입력해야 지울 수 있다.

import { $, pad, todayStr, monthOf } from "../utils.js";
import { state, normSettings } from "../state.js";
import { store } from "../storage.js";
import { setStatus } from "../app.js";
import { closeReview } from "../photo.js";
import { render } from "./render.js";
import { goMonth } from "./nav.js";

var resetting = false;
function resetScope() { var r = document.querySelector('input[name="resetScope"]:checked'); return r ? r.value : "tx"; }
function updateResetBtn() {
  $("resetGo").disabled = resetting || $("resetText").value.trim() !== "초기화";
}
function openReset() {
  if (resetting) return;
  $("resetText").value = "";
  $("resetProg").textContent = "";
  document.querySelector('input[name="resetScope"][value="tx"]').checked = true;
  $("resetCount").textContent = state.tx.length ? "지금 기록은 모두 " + state.tx.length.toLocaleString("ko-KR") + "건이에요." + " 필요하면 먼저 맨 아래 “백업·복원”에서 백업해 두세요." : "지금은 거래 기록이 없어요.";
  updateResetBtn();
  $("resetDialog").showModal();
}
function doReset() {
  if (resetting || $("resetText").value.trim() !== "초기화") return;
  var scope = resetScope();
  var ids = state.tx.map(function (t) { return t.id; });
  var total = ids.length, doneN = 0;
  resetting = true;
  updateResetBtn();
  $("resetCancel").disabled = true;
  var prog = $("resetProg");
  prog.textContent = total ? "지우는 중… 0 / " + total : "정리하는 중…";
  var p = Promise.resolve();
  ids.forEach(function (id) {
    p = p.then(function () { return store.removeTx(id); }).then(function () {
      doneN++;
      if (doneN % 10 === 0 || doneN === total) prog.textContent = "지우는 중… " + doneN + " / " + total;
    });
  });
  p.then(function () {
    if (scope === "all") {
      state.settings = normSettings(null);
    } else {
      var t = new Date(); t.setDate(t.getDate() + 1);
      var tomorrow = t.getFullYear() + "-" + pad(t.getMonth() + 1) + "-" + pad(t.getDate());
      state.settings.recurring.forEach(function (r) { r.start = tomorrow; r.skipped = []; });
    }
    return store.saveSettings();
  }).then(function () {
    resetting = false;
    $("resetCancel").disabled = false;
    $("resetDialog").close();
    closeReview();
    state.filterCat = null; state.query = ""; $("search").value = ""; state.tab = "list";
    state.budgetOpen = false;
    goMonth(monthOf(todayStr()));
    $("date").value = todayStr();
    render();
    setStatus(scope === "all" ? "가계부를 처음 상태로 되돌렸어요." : "거래 기록을 모두 지웠어요. 분류와 예산은 그대로예요.");
  }, function () {
    resetting = false;
    $("resetCancel").disabled = false;
    updateResetBtn();
    prog.textContent = doneN + "건까지 지웠고 나머지는 지우지 못했어요. 다시 눌러 주세요.";
    render();
  });
}

export function bindReset() {
  $("resetOpen").onclick = openReset;
  $("resetClose").onclick = function () { if (!resetting) $("resetDialog").close(); };
  $("resetCancel").onclick = function () { if (!resetting) $("resetDialog").close(); };
  $("resetDialog").addEventListener("cancel", function (e) { if (resetting) e.preventDefault(); });
  $("resetText").addEventListener("input", updateResetBtn);
  $("resetText").addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.isComposing) doReset(); });
  $("resetGo").onclick = doReset;
}
