// 앱 상태(거래·설정·화면 선택)와 분류·거래 계산

import { DEFAULT_CATS } from "./constants.js";
import { todayStr, monthOf } from "./utils.js";

export var state = {
  tx: [],
  settings: { budget: 0, catBudgets: {}, cats: null, recurring: [] },
  month: monthOf(todayStr()),
  type: "expense",
  cat: "식비",
  repeat: "once",
  editingId: null,
  filterCat: null,
  budgetOpen: false,
  query: "",
  tab: "list",
  dupKey: null,
  calDay: null
};

export function getCats(type) {
  var c = state.settings.cats && state.settings.cats[type];
  if (c && c.length) return c;
  return DEFAULT_CATS[type].map(function (x) { return { name: x[0], color: x[1] }; });
}
export function catNames(type) { return getCats(type).map(function (c) { return c.name; }); }
export function catColor(type, name) {
  var list = getCats(type);
  for (var i = 0; i < list.length; i++) if (list[i].name === name) return list[i].color;
  return "#8C969E";
}
export function normSettings(v) {
  v = v || {};
  return {
    budget: typeof v.budget === "number" ? v.budget : 0,
    catBudgets: v.catBudgets && typeof v.catBudgets === "object" ? v.catBudgets : {},
    cats: v.cats && v.cats.expense && v.cats.income ? v.cats : null,
    recurring: Array.isArray(v.recurring) ? v.recurring : []
  };
}

/* ── 계산 ── */
export function sortTx(a, b) {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  return (b.createdAt || 0) - (a.createdAt || 0);
}
export function monthTx() { return state.tx.filter(function (t) { return t.date && monthOf(t.date) === state.month; }); }
export function findDup(type, amount, date, exceptId) {
  for (var i = 0; i < state.tx.length; i++) {
    var t = state.tx[i];
    if (t.id !== exceptId && t.type === type && t.amount === amount && t.date === date) return t;
  }
  return null;
}
