// 매달 자동 기록: 앱을 열 때 오늘까지 빠진 달을 채운다.
// 자동 기록 거래 id는 r_<규칙id>_<YYYYMM> 으로 고정 (여러 기기에서 겹치지 않게).

import { state } from "./state.js";
import { todayStr, monthOf, clampDate, addMonths } from "./utils.js";
import { saveAll } from "./storage.js";
import { setStatus } from "./app.js";
import { render } from "./ui/render.js";

var recurringRunning = false;

export function ensureRecurring() {
  if (recurringRunning) return Promise.resolve(0);
  var today = todayStr();
  var have = {};
  state.tx.forEach(function (t) { have[t.id] = true; });
  var toCreate = [];
  state.settings.recurring.forEach(function (r) {
    if (!r || !r.start) return;
    var ym = monthOf(r.start), end = monthOf(today), guard = 0;
    while (ym <= end && guard++ < 240) {
      var date = clampDate(ym, r.day);
      var id = "r_" + r.id + "_" + ym.replace("-", "");
      var skipped = (r.skipped || []).indexOf(ym) >= 0;
      if (date >= r.start && date <= today && !skipped && !have[id]) {
        toCreate.push({ id: id, type: r.type, amount: r.amount, cat: r.cat, date: date, memo: r.memo || "", createdAt: Date.now(), rid: r.id });
      }
      ym = addMonths(ym, 1);
    }
  });
  if (!toCreate.length) return Promise.resolve(0);
  recurringRunning = true;
  return saveAll(toCreate).then(function () {
    recurringRunning = false;
    render();
    setStatus("매달 자동 기록 " + toCreate.length + "건을 채워 넣었어요.");
    return toCreate.length;
  }, function () {
    recurringRunning = false;
    setStatus("자동 기록 일부를 넣지 못했어요. 페이지를 다시 열면 이어서 넣어요.", true);
    return 0;
  });
}
