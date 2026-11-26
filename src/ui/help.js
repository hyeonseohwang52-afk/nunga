// 도움말 창: 처음 열었을 때 한 번 자동으로 보여 준다.

import { $ } from "../utils.js";
import { state } from "../state.js";
import { closePicker } from "./nav.js";

export function openHelp() {
  closePicker();
  try { localStorage.setItem("gagyebu:helpSeen", "1"); } catch (e) {}
  var dlgEl = $("helpDialog");
  if (!dlgEl.open) dlgEl.showModal();
  var body = dlgEl.querySelector(".dlg-body");
  if (body) body.scrollTop = 0;
}
export function maybeFirstHelp() {
  var seen = null;
  try { seen = localStorage.getItem("gagyebu:helpSeen"); } catch (e) { return; }
  if (seen || state.tx.length) return;
  if (document.querySelector("dialog[open]")) return;
  openHelp();
}

export function bindHelp() {
  $("helpOpen").onclick = openHelp;
  $("helpOpen2").onclick = openHelp;
  $("helpOpen3").onclick = openHelp;
  $("helpClose").onclick = function () { $("helpDialog").close(); };
  $("helpDialog").addEventListener("click", function (e) { if (e.target === this) this.close(); });
}
