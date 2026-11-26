// 시작 파일: 화면 버튼들을 연결하고 저장소를 열어 앱을 띄운다.

import "./styles.css";
import { $, todayStr } from "./utils.js";
import { initStorage } from "./app.js";
import { bindNav, restoreView } from "./ui/nav.js";
import { bindForm } from "./ui/form.js";
import { bindList } from "./ui/list.js";
import { bindBudget } from "./ui/budget.js";
import { bindTabs } from "./ui/render.js";
import { bindCategories } from "./ui/categories.js";
import { bindSuggest } from "./ui/suggest.js";
import { bindBackup } from "./backup.js";
import { bindHelp } from "./ui/help.js";
import { bindCalendarSwipe } from "./ui/calendar.js";
import { bindReset } from "./ui/reset.js";
import { bindPhoto } from "./photo.js";

bindNav();
bindForm();
bindList();
bindBudget();
bindTabs();
bindCategories();
bindSuggest();
bindBackup();
bindHelp();
bindCalendarSwipe();
restoreView();
bindReset();
bindPhoto();

$("date").value = todayStr();
initStorage();
