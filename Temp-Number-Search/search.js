import { AccessError, compact, countryOptions, countryPage, directoryFilter, directoryPage,
  fetchPage, findMatch, inboxPage, origin } from "./site.js";
import { translate } from "./i18n.js";

const countryToggle = document.getElementById("country-toggle");
const countryMenu = document.getElementById("country-menu");
const countryList = document.getElementById("country-list");
const countrySummary = document.getElementById("country-summary");
const historyPanel = document.getElementById("history-panel");
const historyList = document.getElementById("history-list");
const selectedCountries = new Set();
const form = document.getElementById("search");
const keywordField = document.getElementById("keyword");
const resultModeField = document.getElementById("result-mode");
const dateField = document.getElementById("date");
const pageField = document.getElementById("page");
const inboxLimitField = document.getElementById("inbox-page-limit");
const start = document.getElementById("start");
const stop = document.getElementById("stop");
const results = document.getElementById("results");
const count = document.getElementById("count");
const status = document.getElementById("status");
const progress = document.getElementById("page-progress");
const detail = document.getElementById("scan-detail");
const activity = document.getElementById("scan-activity");
const inboxLink = document.getElementById("scan-inbox");
const scanCopy = document.getElementById("scan-copy");
const accessHelp = document.getElementById("access-help");
const protectedLink = document.getElementById("protected-inbox");
const langButtons = { ar: document.getElementById("lang-ar"), en: document.getElementById("lang-en") };
const updateBanner = document.getElementById("update-banner");
const updateText = document.getElementById("update-text");
const updateLink = document.getElementById("update-link");
let availableUpdate = null;
let dateRangeDays = 0;
let resultsData = [];
let activeCheckpoint = null;
const themeToggle = document.getElementById("theme-toggle");
const emptyState = document.getElementById("empty-state");
document.documentElement.dataset.theme =
  localStorage.getItem("temp-number-theme") === "light" ? "light" : "dark";
themeToggle.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("temp-number-theme", next);
});
document.getElementById("version").textContent =
  "v" + (chrome.runtime?.getManifest?.().version || "");
function refreshEmptyState() {
  emptyState.hidden = results.childElementCount > 0;
}

const defaults = {
  australia: ["أستراليا", "Australia"], austria: ["النمسا", "Austria"],
  bangladesh: ["بنغلاديش", "Bangladesh"], belgium: ["بلجيكا", "Belgium"],
  cambodia: ["كمبوديا", "Cambodia"], canada: ["كندا", "Canada"],
  "central-african-republic": ["جمهورية أفريقيا الوسطى", "Central African Republic"],
  ethiopia: ["إثيوبيا", "Ethiopia"], finland: ["فنلندا", "Finland"],
  germany: ["ألمانيا", "Germany"], "guinea-bissau": ["غينيا بيساو", "Guinea-Bissau"],
  "hong-kong": ["هونغ كونغ", "Hong Kong"], india: ["الهند", "India"],
  ireland: ["أيرلندا", "Ireland"], italy: ["إيطاليا", "Italy"],
  netherlands: ["هولندا", "Netherlands"], poland: ["بولندا", "Poland"],
  portugal: ["البرتغال", "Portugal"], slovenia: ["سلوفينيا", "Slovenia"],
  spain: ["إسبانيا", "Spain"], "united-kingdom": ["المملكة المتحدة", "United Kingdom"],
  "united-states": ["الولايات المتحدة", "United States"], vietnam: ["فيتنام", "Vietnam"]
};
const countries = new Map(Object.entries(defaults).map(([slug, [ar, en]]) => [slug, { ar, en }]));

let lang = ["ar", "en"].includes(localStorage.getItem("temp-number-lang"))
  ? localStorage.getItem("temp-number-lang") : "ar";
let format = new Intl.NumberFormat("ar-EG");
let controller;
let directoryLoaded = false;
let statusParts = [["initialStatus", {}]];
let activityPart = null;

function t(key, params = {}) {
  const localized = {};
  for (const [name, value] of Object.entries(params)) {
    localized[name] = typeof value === "number" ? format.format(value)
      : name === "country" ? (countries.get(value)?.[lang] || value)
      : value?.code ? t(value.code, value.params) : value;
  }
  return translate(lang, key, localized);
}

function errorText(error) {
  return error?.code ? t(error.code, error.params) : t("errGeneric");
}

function renderStatus() {
  status.textContent = statusParts.map(([key, params]) => t(key, params)).join("");
}

function setStatus(key, params = {}) {
  statusParts = [[key, params]];
  renderStatus();
}

function renderActivity() {
  if (activityPart) activity.textContent = t(activityPart[0], activityPart[1]);
}

const copyIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
const checkIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

function decorateCopyButton(button) {
  const phone = button.dataset.phone || "";
  if (!button.classList.contains("copied")) button.innerHTML = copyIcon;
  button.title = t("copy") + (phone ? ": " + phone : "");
  button.setAttribute("aria-label", button.title);
}

async function copyNumber(button, text) {
  const phone = text || button.dataset.phone;
  if (!phone) return;
  try {
    await navigator.clipboard.writeText(phone);
  } catch {
    const field = document.createElement("textarea");
    field.value = phone;
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.append(field);
    field.select();
    document.execCommand("copy");
    field.remove();
  }
  button.classList.add("copied");
  button.innerHTML = checkIcon;
  button.title = t("copied") + ": " + phone;
  button.setAttribute("aria-label", button.title);
  clearTimeout(button._copyTimer);
  button._copyTimer = setTimeout(() => {
    button.classList.remove("copied");
    decorateCopyButton(button);
  }, 1600);
}

scanCopy.addEventListener("click", () => copyNumber(scanCopy));

function updateCountrySummary() {
  const names = [...selectedCountries]
    .map(slug => countries.get(slug)?.[lang]).filter(Boolean);
  countrySummary.textContent = !names.length ? t("chooseCountry")
    : names.length <= 2 ? names.join("، ".replace("،", lang === "ar" ? "،" : ","))
    : t("countriesSelected", { count: names.length });
}

function showCountries() {
  const sorted = [...countries.entries()]
    .sort((a, b) => a[1][lang].localeCompare(b[1][lang], lang));
  countryList.replaceChildren();
  for (const [slug, label] of sorted) {
    const row = document.createElement("label");
    row.className = "country-option";
    const box = document.createElement("input");
    box.type = "checkbox";
    box.value = slug;
    box.checked = selectedCountries.has(slug);
    box.addEventListener("change", () => {
      if (box.checked) selectedCountries.add(slug);
      else selectedCountries.delete(slug);
      updateCountrySummary();
    });
    const name = document.createElement("span");
    name.textContent = label[lang];
    row.append(box, name);
    countryList.append(row);
  }
  updateCountrySummary();
}

countryToggle.addEventListener("click", () => {
  const open = countryMenu.hidden;
  countryMenu.hidden = !open;
  countryToggle.setAttribute("aria-expanded", String(open));
  if (open) loadCountryDirectory();
});
document.addEventListener("click", event => {
  if (!event.target.closest?.(".copy-wrap")) {
    for (const menu of document.querySelectorAll(".copy-menu")) menu.hidden = true;
  }
  if (!event.target.closest?.("#country-picker")) {
    countryMenu.hidden = true;
    countryToggle.setAttribute("aria-expanded", "false");
  }
});

function applyLanguage(next) {
  lang = next;
  localStorage.setItem("temp-number-lang", lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  document.title = t("title");
  format = new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en-US");
  for (const node of document.querySelectorAll("[data-i18n]")) {
    node.textContent = t(node.dataset.i18n);
  }
  for (const node of document.querySelectorAll("[data-i18n-placeholder]")) {
    node.placeholder = t(node.dataset.i18nPlaceholder);
  }
  for (const node of document.querySelectorAll("[data-i18n-aria]")) {
    node.setAttribute("aria-label", t(node.dataset.i18nAria));
  }
  for (const [code, button] of Object.entries(langButtons)) {
    button.setAttribute("aria-pressed", String(code === lang));
  }
  showCountries();
  count.textContent = format.format(results.childElementCount);
  for (const label of results.querySelectorAll(".result-state")) {
    label.textContent = t(label.dataset.matched === "true" ? "matched" : "notMatched");
  }
  for (const button of document.querySelectorAll(".copy-btn")) decorateCopyButton(button);
  for (const chip of results.querySelectorAll(".country-chip")) {
    chip.textContent = countries.get(chip.dataset.slug)?.[lang] || chip.dataset.slug;
  }
  for (const item of document.querySelectorAll(".copy-menu button")) {
    item.textContent = t(item.dataset.key);
  }
  renderHistory();
  renderStatus();
  renderActivity();
  if (availableUpdate) {
    updateText.textContent = t("updateAvailable", { version: availableUpdate.version });
  }
}

langButtons.ar.addEventListener("click", () => applyLanguage("ar"));
langButtons.en.addEventListener("click", () => applyLanguage("en"));

function readStored(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}

function currentSettings() {
  return {
    slugs: [...selectedCountries],
    keyword: keywordField.value,
    resultMode: resultModeField.value,
    date: dateField.value,
    dateRange: dateRangeDays,
    page: pageField.value,
    inboxLimit: inboxLimitField.value
  };
}

function fillForm(settings) {
  if (!settings) return;
  selectedCountries.clear();
  for (const slug of settings.slugs || []) selectedCountries.add(slug);
  keywordField.value = settings.keyword || "";
  resultModeField.value = settings.resultMode || "matching";
  dateField.value = settings.date || "";
  dateRangeDays = settings.dateRange || 0;
  refreshQuickDates();
  pageField.value = settings.page || "";
  inboxLimitField.value = settings.inboxLimit || "";
  showCountries();
}

function historyEntries() {
  const entries = readStored("temp-number-history", []);
  return Array.isArray(entries) ? entries : [];
}

function renderHistory() {
  const entries = historyEntries();
  historyPanel.hidden = !entries.length;
  historyList.replaceChildren();
  for (const entry of entries) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "history-chip";
    const names = (entry.settings.slugs || [])
      .map(slug => countries.get(slug)?.[lang] || slug).join(lang === "ar" ? "، " : ", ");
    chip.textContent = names + " · " + entry.settings.keyword;
    if (typeof entry.results === "number") {
      const small = document.createElement("small");
      small.textContent = t("historyResults", { count: entry.results });
      chip.append(small);
    }
    chip.addEventListener("click", () => fillForm(entry.settings));
    historyList.append(chip);
  }
}

document.getElementById("clear-history").addEventListener("click", () => {
  localStorage.removeItem("temp-number-history");
  renderHistory();
  if (typeof renderResumeBanner === "function") renderResumeBanner();
});

function rememberSearch(settings) {
  localStorage.setItem("temp-number-last-search", JSON.stringify(settings));
  const key = JSON.stringify(settings);
  const entries = historyEntries().filter(entry => JSON.stringify(entry.settings) !== key);
  entries.unshift({ settings, at: Date.now(), results: null });
  localStorage.setItem("temp-number-history", JSON.stringify(entries.slice(0, 8)));
  renderHistory();
  return key;
}

function recordHistoryResults(key, count) {
  const entries = historyEntries();
  const entry = entries.find(item => JSON.stringify(item.settings) === key);
  if (entry) {
    entry.results = count;
    localStorage.setItem("temp-number-history", JSON.stringify(entries));
    renderHistory();
  }
}


function isoLocal(date) {
  const pad = n => String(n).padStart(2, "0");
  return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
}

function refreshQuickDates() {
  const today = new Date();
  const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
  for (const button of document.querySelectorAll(".quick-date")) {
    const kind = button.dataset.quick;
    const active = kind === "last7" ? dateRangeDays === 7
      : kind === "today" ? !dateRangeDays && dateField.value === isoLocal(today)
      : kind === "yesterday" ? !dateRangeDays && dateField.value === isoLocal(yesterday)
      : !dateRangeDays && !dateField.value;
    button.classList.toggle("active", active);
  }
}

for (const button of document.querySelectorAll(".quick-date")) {
  button.addEventListener("click", () => {
    const kind = button.dataset.quick;
    dateRangeDays = kind === "last7" ? 7 : 0;
    if (kind === "today") dateField.value = isoLocal(new Date());
    else if (kind === "yesterday") {
      const day = new Date(); day.setDate(day.getDate() - 1);
      dateField.value = isoLocal(day);
    } else dateField.value = "";
    refreshQuickDates();
  });
}
dateField.addEventListener("change", () => { dateRangeDays = 0; refreshQuickDates(); });

fillForm(readStored("temp-number-last-search", null));
applyLanguage(lang);

// Try the live directory after user interaction; the built-in list remains usable offline.
async function loadCountryDirectory() {
  if (directoryLoaded || controller) return;
  directoryLoaded = true;
  try {
    const { doc } = await fetchPage("/countries", new AbortController().signal);
    for (const [slug, label] of countryOptions(doc)) {
      const existing = countries.get(slug);
      if (existing) existing.en = label;
      else countries.set(slug, { ar: label, en: label });
    }
    showCountries();
  } catch {
    directoryLoaded = false;
  }
}

function addResult(number, path, matched, slug) {
  const row = document.createElement("li");
  const link = document.createElement("a");
  link.href = origin + path;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.dir = "ltr";
  link.textContent = number.phone;
  row.append(link);
  const copyButton = document.createElement("button");
  copyButton.type = "button";
  copyButton.className = "copy-btn";
  copyButton.dataset.phone = number.phone;
  decorateCopyButton(copyButton);
  copyButton.addEventListener("click", () => copyNumber(copyButton));
  const copyWrap = document.createElement("span");
  copyWrap.className = "copy-wrap";
  const menuButton = document.createElement("button");
  menuButton.type = "button";
  menuButton.className = "copy-menu-btn";
  menuButton.title = t("copyFormats");
  menuButton.setAttribute("aria-label", t("copyFormats"));
  menuButton.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg>';
  const menu = document.createElement("span");
  menu.className = "copy-menu";
  menu.hidden = true;
  const formats = [
    ["copyIntl", number.phone],
    ["copyNoPlus", number.phone.replace(/^\+/, "")],
    ["copyWithLink", number.phone + "\n" + origin + path]
  ];
  for (const [key, text] of formats) {
    const item = document.createElement("button");
    item.type = "button";
    item.dataset.key = key;
    item.textContent = t(key);
    item.addEventListener("click", () => { menu.hidden = true; copyNumber(copyButton, text); });
    menu.append(item);
  }
  menuButton.addEventListener("click", () => {
    const open = menu.hidden;
    for (const other of document.querySelectorAll(".copy-menu")) other.hidden = true;
    menu.hidden = !open;
  });
  copyWrap.append(copyButton, menuButton, menu);
  row.append(copyWrap);
  const chip = document.createElement("span");
  chip.className = "country-chip";
  chip.dataset.slug = slug;
  chip.textContent = countries.get(slug)?.[lang] || slug;
  row.append(chip);
  const label = document.createElement("span");
  label.className = "result-state";
  label.dataset.matched = String(matched);
  label.textContent = t(matched ? "matched" : "notMatched");
  row.append(label);
  results.append(row);
  if (!addResult.restoring) {
    resultsData.push({ phone: number.phone, path, matched, slug });
  }
  count.textContent = format.format(results.childElementCount);
  refreshEmptyState();
}

function scopedDate(value, rangeDays = 0) {
  if (rangeDays) {
    const end = new Date(); end.setHours(0, 0, 0, 0); end.setDate(end.getDate() + 1);
    const start = new Date(end); start.setDate(start.getDate() - rangeDays);
    return { start: +start, end: +end };
  }
  if (!value) return null;
  const day = new Date(value + "T00:00:00");
  const start = +day;
  day.setDate(day.getDate() + 1);
  return { start, end: +day };
}

function saveCheckpoint(context, slugIndex, listPage, nextIndex, seen, stats) {
  if (!context) return;
  activeCheckpoint = {
    settings: context.settings, slugs: context.slugs, historyKey: context.historyKey,
    slugIndex, listPage, nextIndex, seen: [...seen],
    results: resultsData, stats: { ...stats, lastError: undefined }, at: Date.now()
  };
  localStorage.setItem("temp-number-checkpoint", JSON.stringify(activeCheckpoint));
}

async function scan({ slug, keyword, date, page, inboxLimit, resultMode }, signal, stats, resume = null, context = null) {
  const seen = new Set(resume?.seen || []);
  let directoryCountry = slug === "united-kingdom" ? "United Kingdom" : null;
  let lastCountryPage = page || resume?.listPage || 1;
  let nextRequestAt = 0;
  async function get(path) {
    const delay = nextRequestAt - performance.now();
    if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
    signal.throwIfAborted();
    nextRequestAt = performance.now() + 750;
    return fetchPage(path, signal);
  }

  for (let listPage = resume?.listPage || page || 1; listPage <= lastCountryPage; listPage++) {
    setStatus("openingPage", { country: slug, page: listPage });
    detail.hidden = true;
    progress.hidden = true;
    const suffix = listPage > 1 ? "/" + listPage : "";
    let list;
    if (!directoryCountry) {
      const { doc } = await get("/countries/" + slug + suffix);
      list = countryPage(doc, slug, listPage);
      if (!list) {
        const directory = await get("/temporary-numbers");
        directoryCountry = directoryFilter(directory.doc, slug);
      }
    }
    if (directoryCountry) {
      const query = new URLSearchParams({ country: directoryCountry });
      const { doc } = await get("/temporary-numbers" + suffix + "?" + query);
      list = directoryPage(doc, slug, directoryCountry, listPage);
    }
    if (!page) lastCountryPage = list.total;
    if (!list.numbers.length) continue;
    progress.max = list.numbers.length;
    progress.value = 0;
    progress.hidden = false;
    for (const [index, number] of list.numbers.entries()) {
      if (resume && listPage === resume.listPage && index < resume.nextIndex) continue;
      saveCheckpoint(context, context?.slugIndex ?? 0, listPage, index, seen, stats);
      signal.throwIfAborted();
      if (seen.has(number.phone)) {
        progress.value = index + 1;
        continue;
      }
      seen.add(number.phone);
      setStatus("scanningStatus", {
        country: slug, page: listPage, index: index + 1,
        total: list.numbers.length, protected: stats.protected
      });
      detail.hidden = false;
      inboxLink.textContent = number.phone;
      scanCopy.dataset.phone = number.phone;
      scanCopy.hidden = false;
      decorateCopyButton(scanCopy);
      let uncertain = false;
      let matched = false;
      let protectedInbox = false;
      let remainingPath = null;
      try {
        let path = number.path;
        let total;
        for (let inbox = 1; path && inbox <= inboxLimit; inbox++) {
          inboxLink.href = origin + path;
          activityPart = total
            ? ["checkingInboxOf", { inbox, total }]
            : ["checkingInbox", { inbox }];
          renderActivity();
          const { doc, now } = await get(path);
          const contents = inboxPage(doc, inbox, now, number.path);
          if (contents.protected) {
            protectedInbox = true;
            break;
          }
          stats.inboxPages++;
          total = Math.min(contents.total, inboxLimit);
          const result = findMatch(contents.messages, keyword, date);
          if (result.match && !matched) {
            if (resultMode !== "missing") addResult(number, path, true, slug);
            matched = true;
          }
          uncertain ||= result.uncertain;
          path = contents.next;
        }
        remainingPath = path;
        if (protectedInbox) {
          stats.protected++;
          if (stats.protected === 1) {
            protectedLink.href = origin + number.path;
            accessHelp.hidden = false;
          }
        } else {
          stats.checked++;
          if (!matched && uncertain) stats.uncertain++;
          if (!matched && remainingPath) stats.incomplete++;
          if (!matched && !uncertain && !remainingPath && resultMode !== "matching") {
            addResult(number, number.path, false, slug);
          }
        }
      } catch (error) {
        if (signal.aborted || error instanceof AccessError) throw error;
        stats.failed++;
        stats.lastError = error;
      }
      progress.value = index + 1;
      saveCheckpoint(context, context?.slugIndex ?? 0, listPage, index + 1, seen, stats);
    }
  }
}

async function executeSearch({ slugs, keyword, resultMode, date, page, inboxLimit, settings }, checkpoint = null) {
  controller = new AbortController();
  const { signal } = controller;
  const stats = checkpoint?.stats ||
    { checked: 0, failed: 0, uncertain: 0, protected: 0, incomplete: 0, inboxPages: 0 };
  const fields = [countryToggle, keywordField, resultModeField, dateField, pageField, inboxLimitField, start];
  fields.forEach(field => { field.disabled = true; });
  stop.disabled = false;
  document.getElementById("resume-banner").hidden = true;
  results.replaceChildren();
  resultsData = checkpoint?.results ? [...checkpoint.results] : [];
  addResult.restoring = true;
  for (const item of resultsData) addResult({ phone: item.phone }, item.path, item.matched, item.slug);
  addResult.restoring = false;
  refreshEmptyState();
  accessHelp.hidden = !(stats.protected > 0);
  count.textContent = format.format(results.childElementCount);
  const historyKey = checkpoint?.historyKey || rememberSearch(settings);
  let completed = false;
  try {
    for (const [slugIndex, slug] of slugs.entries()) {
      if (checkpoint && slugIndex < checkpoint.slugIndex) continue;
      const resume = checkpoint && slugIndex === checkpoint.slugIndex ? checkpoint : null;
      const context = { settings, slugs, historyKey, slugIndex };
      saveCheckpoint(context, slugIndex, resume?.listPage || page || 1, resume?.nextIndex || 0,
        new Set(resume?.seen || []), stats);
      await scan({ slug, keyword, date, page, inboxLimit, resultMode }, signal, stats, resume, context);
    }
    completed = true;
    if (results.childElementCount) {
      setStatus("completed");
    } else if (stats.checked || !(stats.protected || stats.failed)) {
      setStatus("noConfirmed");
    } else {
      setStatus(stats.protected && !stats.failed ? "hiddenMessages" : "couldNotRead");
    }
  } catch (error) {
    if (signal.aborted) setStatus("stopped");
    else setStatus("incompleteSearch", { error });
  } finally {
    detail.hidden = true;
    progress.hidden = true;
    statusParts.push(["summaryPages", { pages: stats.inboxPages, checked: stats.checked }]);
    if (stats.failed) {
      statusParts.push(["summaryFailed", { failed: stats.failed, error: stats.lastError }]);
    }
    if (stats.protected) statusParts.push(["summaryProtected", { protected: stats.protected }]);
    if (stats.uncertain) statusParts.push(["summaryUncertain", { uncertain: stats.uncertain }]);
    if (stats.incomplete) statusParts.push(["summaryIncomplete", { incomplete: stats.incomplete }]);
    renderStatus();
    recordHistoryResults(historyKey, results.childElementCount);
    if (completed) {
      localStorage.removeItem("temp-number-checkpoint");
      activeCheckpoint = null;
    } else {
      renderResumeBanner();
    }
    fields.forEach(field => { field.disabled = false; });
    stop.disabled = true;
    controller = null;
  }
}

function renderResumeBanner() {
  const banner = document.getElementById("resume-banner");
  const checkpoint = activeCheckpoint || readStored("temp-number-checkpoint", null);
  activeCheckpoint = checkpoint;
  if (!checkpoint?.settings) { banner.hidden = true; return; }
  const when = new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-US",
    { dateStyle: "medium", timeStyle: "short" }).format(checkpoint.at || Date.now());
  document.getElementById("resume-text").textContent =
    t("resumeText", { date: when, count: checkpoint.results?.length || 0 });
  banner.hidden = false;
}

document.getElementById("discard-btn").addEventListener("click", () => {
  localStorage.removeItem("temp-number-checkpoint");
  activeCheckpoint = null;
  document.getElementById("resume-banner").hidden = true;
});

document.getElementById("resume-btn").addEventListener("click", () => {
  const checkpoint = activeCheckpoint || readStored("temp-number-checkpoint", null);
  if (!checkpoint?.settings || controller) return;
  fillForm(checkpoint.settings);
  const settings = checkpoint.settings;
  executeSearch({
    slugs: checkpoint.slugs?.length ? checkpoint.slugs : settings.slugs,
    keyword: compact(settings.keyword || "").toLowerCase(),
    resultMode: settings.resultMode || "matching",
    date: scopedDate(settings.date || "", settings.dateRange || 0),
    page: settings.page ? Number(settings.page) : NaN,
    inboxLimit: settings.inboxLimit ? Number(settings.inboxLimit) : Infinity,
    settings
  }, checkpoint);
});

form.addEventListener("submit", event => {
  event.preventDefault();
  if (controller) return;
  const keyword = compact(keywordField.value).toLowerCase();
  const resultMode = resultModeField.value;
  const date = scopedDate(dateField.value, dateRangeDays);
  const page = pageField.valueAsNumber;
  const inboxLimit = inboxLimitField.value === "" ? Infinity : inboxLimitField.valueAsNumber;
  if (!keyword || (!date && !page)) {
    setStatus("validationKeyword");
    return;
  }
  const slugs = [...selectedCountries].filter(slug => countries.has(slug));
  if (!slugs.length || (!Number.isNaN(page) && (!Number.isSafeInteger(page) || page < 1))) {
    setStatus("validationCountry");
    return;
  }
  if (inboxLimitField.validity.badInput ||
      (inboxLimit !== Infinity && (!Number.isSafeInteger(inboxLimit) || inboxLimit < 1))) {
    setStatus("validationLimit");
    return;
  }
  executeSearch({ slugs, keyword, resultMode, date, page, inboxLimit, settings: currentSettings() });
});

renderResumeBanner();

stop.addEventListener("click", () => controller?.abort());

function isNewerVersion(latest, current) {
  const a = latest.split(".").map(Number);
  const b = current.split(".").map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  }
  return false;
}

// Unpacked extensions cannot update themselves, so check GitHub Releases
// and offer the new ZIP for download when one is published.
async function checkForUpdate() {
  try {
    const response = await fetch(
      "https://api.github.com/repos/Ahmedgaafar25/Temp-Number-Search/releases/latest",
      { headers: { Accept: "application/vnd.github+json" } });
    if (!response.ok) return;
    const release = await response.json();
    const version = String(release.tag_name || "").replace(/^v/i, "");
    if (!/^\d+(\.\d+)*$/.test(version)) return;
    if (!isNewerVersion(version, chrome.runtime.getManifest().version)) return;
    const asset = (release.assets || []).find(item => item.name.endsWith(".zip"));
    availableUpdate = { version };
    updateLink.href = asset?.browser_download_url || release.html_url;
    updateText.textContent = t("updateAvailable", { version });
    updateBanner.hidden = false;
  } catch {
    // Update check is best-effort; stay silent when offline.
  }
}
checkForUpdate();
