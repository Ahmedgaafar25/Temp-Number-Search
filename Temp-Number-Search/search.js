import { AccessError, compact, countryOptions, countryPage, directoryFilter, directoryPage,
  fetchPage, findMatch, inboxPage, origin } from "./site.js";
import { translate } from "./i18n.js";

const country = document.getElementById("country");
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

async function copyNumber(button) {
  const phone = button.dataset.phone;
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

function showCountries() {
  const selected = country.value;
  const sorted = [...countries.entries()]
    .sort((a, b) => a[1][lang].localeCompare(b[1][lang], lang));
  country.replaceChildren(new Option(t("chooseCountry"), ""));
  for (const [slug, label] of sorted) country.add(new Option(label[lang], slug));
  country.value = selected;
}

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
  renderStatus();
  renderActivity();
  if (availableUpdate) {
    updateText.textContent = t("updateAvailable", { version: availableUpdate.version });
  }
}

langButtons.ar.addEventListener("click", () => applyLanguage("ar"));
langButtons.en.addEventListener("click", () => applyLanguage("en"));
applyLanguage(lang);

// Try the live directory after user interaction; the built-in list remains usable offline.
country.addEventListener("focus", async () => {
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
});

function addResult(number, path, matched) {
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
  row.append(copyButton);
  const label = document.createElement("span");
  label.className = "result-state";
  label.dataset.matched = String(matched);
  label.textContent = t(matched ? "matched" : "notMatched");
  row.append(label);
  results.append(row);
  count.textContent = format.format(results.childElementCount);
  refreshEmptyState();
}

function scopedDate(value) {
  if (!value) return null;
  const day = new Date(value + "T00:00:00");
  const start = +day;
  day.setDate(day.getDate() + 1);
  return { start, end: +day };
}

async function scan({ slug, keyword, date, page, inboxLimit, resultMode }, signal, stats) {
  const seen = new Set();
  let directoryCountry = slug === "united-kingdom" ? "United Kingdom" : null;
  let lastCountryPage = page || 1;
  let nextRequestAt = 0;
  async function get(path) {
    const delay = nextRequestAt - performance.now();
    if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
    signal.throwIfAborted();
    nextRequestAt = performance.now() + 750;
    return fetchPage(path, signal);
  }

  for (let listPage = page || 1; listPage <= lastCountryPage; listPage++) {
    setStatus("openingPage", { page: listPage });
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
    if (!page && listPage === 1) lastCountryPage = list.total;
    if (!list.numbers.length) continue;
    progress.max = list.numbers.length;
    progress.value = 0;
    progress.hidden = false;
    for (const [index, number] of list.numbers.entries()) {
      signal.throwIfAborted();
      if (seen.has(number.phone)) {
        progress.value = index + 1;
        continue;
      }
      seen.add(number.phone);
      setStatus("scanningStatus", {
        page: listPage, index: index + 1, total: list.numbers.length, protected: stats.protected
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
            if (resultMode !== "missing") addResult(number, path, true);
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
            addResult(number, number.path, false);
          }
        }
      } catch (error) {
        if (signal.aborted || error instanceof AccessError) throw error;
        stats.failed++;
        stats.lastError = error;
      }
      progress.value = index + 1;
    }
  }
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (controller) return;
  const keyword = compact(keywordField.value).toLowerCase();
  const resultMode = resultModeField.value;
  const date = scopedDate(dateField.value);
  const page = pageField.valueAsNumber;
  const inboxLimit = inboxLimitField.value === "" ? Infinity : inboxLimitField.valueAsNumber;
  if (!keyword || (!date && !page)) {
    setStatus("validationKeyword");
    return;
  }

  const slug = country.value;
  if (!countries.has(slug) || (!Number.isNaN(page) && (!Number.isSafeInteger(page) || page < 1))) {
    setStatus("validationCountry");
    return;
  }
  if (inboxLimitField.validity.badInput ||
      (inboxLimit !== Infinity && (!Number.isSafeInteger(inboxLimit) || inboxLimit < 1))) {
    setStatus("validationLimit");
    return;
  }
  controller = new AbortController();
  const { signal } = controller;
  const stats = { checked: 0, failed: 0, uncertain: 0, protected: 0, incomplete: 0, inboxPages: 0 };
  const fields = [country, keywordField, resultModeField, dateField, pageField, inboxLimitField, start];
  fields.forEach(field => { field.disabled = true; });
  stop.disabled = false;
  results.replaceChildren();
  refreshEmptyState();
  accessHelp.hidden = true;
  protectedLink.removeAttribute("href");
  count.textContent = format.format(0);
  try {
    await scan({ slug, keyword, date, page, inboxLimit, resultMode }, signal, stats);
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
    fields.forEach(field => { field.disabled = false; });
    stop.disabled = true;
    controller = null;
  }
});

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
