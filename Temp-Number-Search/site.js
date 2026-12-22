export const origin = "https://temp-number.com";
const inboxPath = /^\/temporary-numbers\/([a-z0-9-]+)\/(\d{7,15})\/?$/;
const agePattern = /^(an?|one|\d+)\s+(second|minute|hour|day|week|month|year)s?\s+ago$/i;
const calendarPattern = /^(?:yesterday|today)(?:\s+at\s+.*)?$/i;
const absolutePattern = /^(?:\d{4}-\d{2}-\d{2}(?:[T ].+)?|[A-Z][a-z]{2,8}\s+\d{1,2},\s+\d{4}(?:\s+.+)?)$/;
const timeSelector = "time, [data-timestamp], [data-datetime]";

export function compact(value) {
  return value.replace(/\s+/g, " ").trim();
}

function separatedText(doc, root) {
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const parts = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.parentElement?.closest("script, style, template")) parts.push(node.data);
  }
  return compact(parts.join(" "));
}

function siteUrl(href) {
  try {
    const url = new URL(href, origin);
    return url.origin === origin ? url : null;
  } catch {
    return null;
  }
}

export function countryOptions(doc) {
  const options = new Map();
  for (const anchor of doc.querySelectorAll("a[href]")) {
    const slug = siteUrl(anchor.getAttribute("href"))?.pathname.match(/^\/countries\/([a-z0-9-]+)\/?$/)?.[1];
    if (!slug) continue;
    const label = compact(anchor.textContent).replace(/^Trending\s+/i, "")
      .replace(/\s+\+?\d{1,5}(?:\s+[\d,]+\s+numbers?)?$/i, "")
      .replace(/\s+[A-Z]{2}$/, "");
    if (!options.has(slug) && label) options.set(slug, label);
  }
  return options;
}

export function countryPage(doc, slug, requested) {
  const text = separatedText(doc, doc.body);
  const pagination = text.match(/\bPage\s+(\d+)\s+of\s+(\d+)\b/i);
  const total = pagination ? Number(pagination[2]) : 1;
  const numbers = new Map();
  const search = [...doc.querySelectorAll("input[placeholder]")]
    .find(input => /^Search all numbers/i.test(input.placeholder));
  for (const anchor of doc.querySelectorAll("a[href]")) {
    if (search && !(search.compareDocumentPosition(anchor) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
    const path = siteUrl(anchor.getAttribute("href"))?.pathname.match(inboxPath);
    const label = compact(anchor.textContent).replace(/[\s\u200e\u200f]/g, "");
    // The number list is below the search box and uses numeric link labels.
    if (path?.[1] === slug && /^\+?[\d*•×-]{7,20}$/.test(label)) {
      numbers.set(path[2], { phone: "+" + path[2], path: "/temporary-numbers/" + slug + "/" + path[2] });
    }
  }
  if (!numbers.size && /registration required for|available to registered users only/i.test(text)) return null;
  if ((pagination ? Number(pagination[1]) : 1) !== requested) {
    throw codedError("errPageOutOfRange");
  }
  if (!numbers.size && !/\b(?:No Numbers Available|0 numbers available)\b/i.test(text)) {
    throw codedError("errListUnexpected");
  }
  return { numbers: [...numbers.values()], total };
}

export function directoryFilter(doc, slug) {
  const select = doc.querySelector("#filter-form select[name='country']");
  const option = [...(select?.options ?? [])].find(item =>
    item.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") === slug);
  if (!option) throw codedError("errCountryNotInFilter");
  return option.value;
}

export function directoryPage(doc, slug, country, requested) {
  const section = doc.querySelector("#numbers");
  const selected = section?.querySelector("#filter-form select[name='country']");
  if (selected?.value !== country) throw codedError("errDirectoryFilter");
  const summary = separatedText(doc, section).match(/Showing\s+([\d,]+)\s+of\s+([\d,]+)/i);
  const count = summary ? Number(summary[2].replace(/,/g, "")) : null;
  if (count === 0 || /\b(?:No numbers found|0 numbers available)\b/i.test(separatedText(doc, section))) {
    if (requested > 1) throw codedError("errDirectoryPageOutOfRange");
    return { numbers: [], total: 1 };
  }
  const pageSize = Number(section.querySelector("select[name='per_page']")?.value || 20);
  if (!count || !pageSize) throw codedError("errDirectoryPages");
  const total = Math.ceil(count / pageSize);
  if (requested > total) throw codedError("errDirectoryPageOutOfRange");
  const numbers = new Map();
  for (const anchor of section.querySelectorAll("a[href]")) {
    const url = siteUrl(anchor.getAttribute("href"));
    const path = url?.pathname.match(inboxPath);
    if (path?.[1] === slug) numbers.set(path[2], { phone: "+" + path[2], path: url.pathname });
  }
  if (!numbers.size) throw codedError("errDirectoryLinks");
  return { numbers: [...numbers.values()], total };
}

function timestamp(value, now) {
  if (!value) return null;
  if (/^\d{10}(?:\d{3})?$/.test(value)) {
    const instant = Number(value) * (value.length === 10 ? 1000 : 1);
    return [instant, instant + (value.length === 10 ? 1000 : 1)];
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(value) || calendarPattern.test(value)) {
    const date = /^\d{4}-/.test(value) ? new Date(value + "T00:00:00") : new Date(now);
    if (/^yesterday/i.test(value)) date.setDate(date.getDate() - 1);
    date.setHours(0, 0, 0, 0);
    const start = +date;
    date.setDate(date.getDate() + 1);
    return Number.isFinite(start) ? [start, +date] : null;
  }
  if (absolutePattern.test(value)) {
    const instant = Date.parse(value);
    if (!Number.isFinite(instant)) return null;
    if (!/\d:\d/.test(value)) {
      const end = new Date(instant);
      end.setDate(end.getDate() + 1);
      return [instant, +end];
    }
    return [instant, instant + 1];
  }
  if (/^(?:just now|a few seconds ago)$/i.test(value)) return [now - 60_000, now + 1];
  const age = value.match(agePattern);
  if (!age) return null;
  const count = /^\d+$/.test(age[1]) ? Number(age[1]) : 1;
  const unit = age[2].toLowerCase();
  const sizes = { second: 1000, minute: 60_000, hour: 3_600_000, day: 86_400_000, week: 604_800_000 };
  // Months and years cannot reliably be mapped to one calendar date.
  return sizes[unit] ? [now - (count + 1) * sizes[unit], now - count * sizes[unit] + 1] : null;
}

function timeLabel(value) {
  return agePattern.test(value) || calendarPattern.test(value) || absolutePattern.test(value) ||
    /^(?:just now|a few seconds ago)$/i.test(value);
}

export function inboxPage(doc, requested, now, basePath) {
  const headings = [...doc.querySelectorAll("h1, h2")];
  const index = headings.findIndex(node => /^SMS Messages$/i.test(compact(node.textContent)));
  if (index < 0) throw codedError("errInboxUnavailable");
  const heading = headings[index];
  const end = headings[index + 1];
  const after = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  const within = node => after(heading, node) && (!end || after(node, end));
  const section = doc.createRange();
  section.setStartAfter(heading);
  if (end) section.setEndBefore(end);
  else section.setEndAfter(doc.body.lastChild);
  const text = separatedText(doc, section.cloneContents());
  if (/Messages Protected by Registration|Sign in to view messages for this number/i.test(text)) {
    return { protected: true };
  }
  const pagination = text.match(/\bpage\s+(\d+)\s+of\s+(\d+)\b/i);
  const total = pagination ? Number(pagination[2]) : 1;
  if ((pagination ? Number(pagination[1]) : 1) !== requested) {
    throw codedError("errInboxPageMismatch");
  }

  const messages = new Map();
  const candidates = [...doc.querySelectorAll(timeSelector + ", span, small, p, div")].filter(node => {
    if (!within(node)) return false;
    return node.matches(timeSelector) || (!node.childElementCount && timeLabel(compact(node.textContent)));
  });
  for (const candidate of candidates) {
    if (candidates.some(other => other !== candidate && candidate.contains(other)) &&
        !candidate.matches(timeSelector)) continue;
    const label = compact(candidate.textContent);
    const explicit = [
      candidate.getAttribute("datetime"), candidate.getAttribute("data-timestamp"),
      candidate.getAttribute("data-datetime"), candidate.getAttribute("title")
    ].map(value => timestamp(value, now)).find(Boolean);
    const time = explicit || timestamp(label, now);
    // Look for the body immediately after the sender/time header within a message card.
    for (let node = candidate; node && !node.contains(heading); node = node.parentElement) {
      const body = node.nextElementSibling;
      if (!body || !within(body) || !compact(body.textContent)) continue;
      if (body.matches("nav, button, time, h1, h2, h3, script, style") ||
          candidates.some(other => body.contains(other))) break;
      const message = compact(body.textContent);
      if (/^(?:page\s+\d+\s+of|refresh$)/i.test(message)) break;
      const previous = messages.get(body);
      if (!previous || explicit) messages.set(body, { text: message, time });
      break;
    }
  }
  if (!messages.size && !/\b(?:No messages yet|Waiting for your first SMS|0 total messages)\b/i.test(text)) {
    throw codedError("errMessagesUnreadable");
  }
  let next = null;
  if (basePath && requested < total) {
    const nextPath = basePath.replace(/\/$/, "") + "/" + (requested + 1);
    const link = [...doc.querySelectorAll("a[href]")].filter(within)
      .map(anchor => siteUrl(anchor.getAttribute("href")))
      .find(url => url?.pathname.replace(/\/$/, "") === nextPath);
    next = link ? link.pathname + link.search : nextPath;
  }
  return { messages: [...messages.values()], total, next };
}

export function findMatch(messages, keyword, date) {
  let uncertain = false;
  for (const message of messages) {
    if (!message.text.toLowerCase().includes(keyword)) continue;
    if (!date) return { match: true, uncertain: false };
    if (!message.time) {
      uncertain = true;
      continue;
    }
    const [start, end] = message.time;
    if (start >= date.start && end <= date.end) return { match: true, uncertain: false };
    if (start < date.end && end > date.start) uncertain = true;
  }
  return { match: false, uncertain };
}

export function codedError(code, params = {}) {
  const error = new Error(code);
  error.code = code;
  error.params = params;
  return error;
}

export class AccessError extends Error {
  constructor(code, params = {}) {
    super(code);
    this.code = code;
    this.params = params;
  }
}

export async function fetchPage(path, signal) {
  const response = await fetch(origin + path, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
    credentials: "include",
    cache: "no-store",
    redirect: "error"
  });
  if ([401, 403, 429, 503].includes(response.status)) {
    throw new AccessError("errAccessRestricted", { status: response.status });
  }
  if (!response.ok) throw codedError("errPageFailed", { status: response.status });
  const doc = new DOMParser().parseFromString(await response.text(), "text/html");
  if (/just a moment|attention required|access denied/i.test(doc.title)) {
    throw new AccessError("errVerification");
  }
  const serverTime = Date.parse(response.headers.get("date"));
  return { doc, now: Number.isFinite(serverTime) ? serverTime : Date.now() };
}
