// 저장소: 계정(db) 또는 이 기기(localStorage)
// 저장 방식을 바꿀 때는 이 파일의 store 안쪽만 고치면 된다.

import { state, normSettings } from "./state.js";
import { clone } from "./utils.js";

export var store = {
  mode: "local",
  txCol: null,
  settingsDoc: null,
  chain: Promise.resolve(),
  loadLocal: function () {
    try {
      var raw = localStorage.getItem("gagyebu:v1");
      if (raw) {
        var d = JSON.parse(raw);
        state.tx = d.tx || [];
        state.settings = normSettings(d.settings || { budget: d.budget });
      }
    } catch (e) {}
  },
  writeLocal: function () {
    try { localStorage.setItem("gagyebu:v1", JSON.stringify({ tx: state.tx, settings: state.settings })); } catch (e) {}
  },
  saveTx: function (tx) {
    if (this.mode === "db") {
      var body = clone(tx); delete body.id;
      return this.txCol.doc(tx.id).set(body);
    }
    var i = state.tx.findIndex(function (t) { return t.id === tx.id; });
    if (i >= 0) state.tx[i] = tx; else state.tx.push(tx);
    this.writeLocal();
    return Promise.resolve();
  },
  removeTx: function (id) {
    if (this.mode === "db") return this.txCol.doc(id).delete();
    state.tx = state.tx.filter(function (t) { return t.id !== id; });
    this.writeLocal();
    return Promise.resolve();
  },
  saveSettings: function () {
    var snapshot = clone(state.settings);
    if (this.mode === "db") {
      var doc = this.settingsDoc;
      this.chain = this.chain.catch(function () {}).then(function () { return doc.set(snapshot); });
      return this.chain;
    }
    this.writeLocal();
    return Promise.resolve();
  }
};

export function saveAll(list) {
  var p = Promise.resolve();
  list.forEach(function (tx) { p = p.then(function () { return store.saveTx(tx); }); });
  return p;
}
export function removeAll(ids) {
  var p = Promise.resolve();
  ids.forEach(function (id) { p = p.then(function () { return store.removeTx(id); }); });
  return p;
}
