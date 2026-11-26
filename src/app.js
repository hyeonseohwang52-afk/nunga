// 앱 시작: 저장소 연결, 상태 표시줄, 첫 화면 띄우기
// window.claude.use(...) 는 claude.ai 안에서만 있다. 없으면 이 기기 저장(local)으로 동작한다.

import { $, clone } from "./utils.js";
import { state, normSettings } from "./state.js";
import { store } from "./storage.js";
import { ensureRecurring } from "./recurring.js";
import { render } from "./ui/render.js";
import { maybeFirstHelp } from "./ui/help.js";
import { snap } from "./photo.js";
import { setDownloadApi } from "./backup.js";

export function setStatus(text, warn) {
  var s = $("saveStatus");
  s.textContent = text;
  s.className = warn ? "status-warn" : "";
}

export var started = false;
export function startApp() {
  if (started) { render(); return; }
  started = true;
  $("loading").hidden = true;
  $("main").hidden = false;
  render();
  setTimeout(maybeFirstHelp, 1500);
}

export function initStorage() {
  var hasClaude = window.claude && typeof window.claude.use === "function";
  function goLocal() {
    store.mode = "local";
    store.loadLocal();
    setStatus("이 브라우저에만 저장돼요.");
    startApp();
    ensureRecurring();
  }
  if (!hasClaude) { goLocal(); return; }

  Promise.all([window.claude.use("db"), window.claude.use("user")]).then(function (res) {
    var db = res[0], user = res[1];
    if (!db || !user) throw new Error("no-db");
    return user.id().then(function (uid) {
      if (!uid) throw new Error("no-id");
      var base = "data/users/" + uid;
      store.mode = "db";
      store.txCol = db.collection(base + "/ledger/tx");
      store.settingsDoc = db.doc(base + "/settings");

      var txLive = false, setLive = false, recurringDone = false;
      function maybeRecurring() {
        if (txLive && setLive && !recurringDone) { recurringDone = true; ensureRecurring(); }
      }
      var timer = setTimeout(function () {
        setStatus("저장된 기록에 아직 연결하지 못했어요. 잠시 후 다시 확인해 주세요.", true);
        startApp();
      }, 10000);

      store.txCol.onSnapshot(function (snapshot) {
        state.tx = snapshot.docs.map(function (d) {
          var v = d.data() || {};
          var t = clone(v); t.id = d.id;
          t.memo = t.memo || ""; t.createdAt = t.createdAt || 0;
          return t;
        });
        if (!snapshot.metadata.fromCache) {
          clearTimeout(timer);
          if (!txLive) setStatus("");
          txLive = true;
        }
        startApp();
        maybeRecurring();
      }, function () {
        clearTimeout(timer);
        setStatus("기록을 불러오지 못했어요. 페이지를 다시 열어 주세요.", true);
        startApp();
      });

      store.settingsDoc.onSnapshot(function (snapshot) {
        state.settings = normSettings(snapshot.exists ? snapshot.data() : null);
        if (!snapshot.metadata.fromCache) setLive = true;
        if (started) render();
        maybeRecurring();
      }, function () {});
    });
  }).catch(goLocal);

  window.claude.use("sample").then(function (s) {
    if (!s) return;
    return s.limits().then(function (l) {
      if (!l || !l.images) return;
      snap.api = s;
      snap.limits = l.images;
      $("photo").accept = l.images.mediaTypes.join(",");
      $("snap").hidden = false;
    });
  }).catch(function () {});

  window.claude.use("downloads").then(function (dl) {
    if (dl) setDownloadApi(dl);
  }).catch(function () {});
}
