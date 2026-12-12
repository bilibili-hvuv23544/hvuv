"use strict";

const MANIFEST_PATH = "art.txt";
const STORAGE_KEY = "typingPractice.lastArticle";
const TICK_MS = 100;

function byId(id) {
  return document.getElementById(id);
}

const ui = {
  select: byId("article-select"),
  restart: byId("restart-button"),
  again: byId("again-button"),
  status: byId("status"),
  input: byId("typing-input"),
  panel: byId("text-panel"),
  result: byId("result-panel"),
  speed: byId("stat-speed"),
  accuracy: byId("stat-accuracy"),
  time: byId("stat-time"),
  errors: byId("stat-errors"),
  progress: byId("stat-progress"),
  resultSpeed: byId("result-speed"),
  resultAccuracy: byId("result-accuracy"),
  resultTime: byId("result-time"),
  resultErrors: byId("result-errors"),
};

const session = {
  entries: [],
  entry: null,
  lines: [],
  lineIndex: 0,
  totalChars: 0,
  committedChars: 0,
  typedChars: 0,
  wrongChars: 0,
  currentTyped: [],
  startedAt: 0,
  finishedAt: 0,
  ticker: 0,
  composing: false,
  finished: false,
};

function setStatus(message, kind) {
  ui.status.textContent = message || "";
  ui.status.dataset.kind = kind || "info";
}

function unquote(value) {
  const text = value.trim();
  const pairs = [
    ['"', '"'],
    ["'", "'"],
    ["“", "”"],
    ["「", "」"],
    ["『", "』"],
  ];
  for (const [open, close] of pairs) {
    if (text.length > 1 && text.startsWith(open) && text.endsWith(close)) {
      return text.slice(1, -1).trim();
    }
  }
  return text;
}

function parseManifest(raw) {
  const entries = [];
  const names = new Set();
  const lines = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");

  for (const line of lines) {
    const text = line.trim();
    if (!text || text.startsWith("#") || text.startsWith("//")) {
      continue;
    }
    const cut = text.search(/[=＝]/);
    if (cut < 0) {
      continue;
    }
    const name = unquote(text.slice(0, cut));
    const path = unquote(text.slice(cut + 1));
    if (!name || !path || names.has(name)) {
      continue;
    }
    names.add(name);
    entries.push({ name, path });
  }
  return entries;
}

function resolvePath(path) {
  if (/^(https?:)?\/\//i.test(path)) {
    return path;
  }
  return new URL(path, document.baseURI).href;
}

async function fetchText(path) {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) {
    throw new Error("HTTP " + response.status);
  }
  return (await response.text()).replace(/^\uFEFF/, "");
}

function readSavedName() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) || "";
  } catch (error) {
    return "";
  }
}

function saveName(name) {
  try {
    window.localStorage.setItem(STORAGE_KEY, name);
  } catch (error) {
    /* 隐私模式下 localStorage 不可用，忽略即可 */
  }
}

function splitPracticeLines(text) {
  return text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/\s+$/, "").trim())
    .filter((line) => line.length > 0);
}

async function loadManifest() {
  setStatus("正在读取文章列表…");
  let raw;
  try {
    raw = await fetchText(resolvePath(MANIFEST_PATH));
  } catch (error) {
    setStatus("读取 art.txt 失败：" + error.message + "。请确认它与 index.html 在同一目录，并通过 http(s) 打开页面。", "error");
    ui.select.disabled = true;
    ui.input.disabled = true;
    return;
  }

  session.entries = parseManifest(raw);
  if (session.entries.length === 0) {
    setStatus("art.txt 里没有可用条目，格式是每行一条「文章名=文章路径」。", "error");
    ui.select.disabled = true;
    ui.input.disabled = true;
    return;
  }

  ui.select.replaceChildren();
  for (const entry of session.entries) {
    const option = document.createElement("option");
    option.value = entry.name;
    option.textContent = entry.name;
    ui.select.append(option);
  }

  const saved = readSavedName();
  const initial = session.entries.find((entry) => entry.name === saved) || session.entries[0];
  ui.select.value = initial.name;
  await selectEntry(initial);
}

async function selectEntry(entry) {
  setStatus("正在加载《" + entry.name + "》…");
  ui.input.disabled = true;

  let text;
  try {
    text = await fetchText(resolvePath(entry.path));
  } catch (error) {
    setStatus("加载《" + entry.name + "》失败：" + error.message + "（路径 " + entry.path + "）", "error");
    return;
  }

  const lines = splitPracticeLines(text);
  if (lines.length === 0) {
    setStatus("《" + entry.name + "》没有可练习的内容。", "error");
    return;
  }

  session.entry = entry;
  saveName(entry.name);
  startSession(lines);
  setStatus("《" + entry.name + "》共 " + lines.length + " 行 / " + session.totalChars + " 字");
}

function startSession(lines) {
  stopTicker();
  session.lines = lines.map((text) => ({
    text,
    chars: Array.from(text),
    spans: [],
    element: null,
  }));
  session.lineIndex = 0;
  session.totalChars = session.lines.reduce((sum, line) => sum + line.chars.length, 0);
  session.committedChars = 0;
  session.typedChars = 0;
  session.wrongChars = 0;
  session.currentTyped = [];
  session.startedAt = 0;
  session.finishedAt = 0;
  session.finished = false;

  ui.input.value = "";
  ui.input.disabled = false;
  ui.result.hidden = true;

  renderLines();
  paintProgress();
  scrollToCurrentLine(false);
  updateStats();
  ui.input.focus();
}

function renderLines() {
  const fragment = document.createDocumentFragment();

  for (const line of session.lines) {
    const element = document.createElement("p");
    element.className = "line";
    line.spans = line.chars.map((char) => {
      const span = document.createElement("span");
      span.className = "ch";
      span.textContent = char;
      element.append(span);
      return span;
    });
    line.element = element;
    fragment.append(element);
  }

  ui.panel.replaceChildren(fragment);
  ui.panel.scrollTop = 0;
}

function paintProgress() {
  session.lines.forEach((line, index) => {
    line.element.classList.toggle("is-done", index < session.lineIndex);
    line.element.classList.toggle("is-current", index === session.lineIndex && !session.finished);
  });

  const line = session.lines[session.lineIndex];
  if (!line) {
    return;
  }

  const typed = Array.from(ui.input.value);
  line.chars.forEach((char, index) => {
    const span = line.spans[index];
    span.className = "ch";
    const typedChar = typed[index];
    if (typedChar === undefined) {
      if (index === typed.length) {
        span.classList.add("is-cursor");
      }
    } else if (typedChar === char) {
      span.classList.add("is-correct");
    } else {
      span.classList.add("is-wrong");
    }
  });
}

function scrollToCurrentLine(smooth) {
  const line = session.lines[session.lineIndex];
  if (!line) {
    return;
  }

  const panelRect = ui.panel.getBoundingClientRect();
  const lineRect = line.element.getBoundingClientRect();
  const margin = 12;
  const fullyVisible = lineRect.top >= panelRect.top + margin && lineRect.bottom <= panelRect.bottom - margin;
  if (fullyVisible) {
    return;
  }

  const offset = lineRect.top - panelRect.top;
  ui.panel.scrollTo({
    top: ui.panel.scrollTop + offset - ui.panel.clientHeight / 3,
    behavior: smooth ? "smooth" : "auto",
  });
}

function matchedPrefixLength() {
  const line = session.lines[session.lineIndex];
  if (!line || session.finished) {
    return 0;
  }
  const typed = Array.from(ui.input.value);
  let matched = 0;
  while (matched < typed.length && matched < line.chars.length && typed[matched] === line.chars[matched]) {
    matched += 1;
  }
  return matched;
}

function elapsedSeconds() {
  if (!session.startedAt) {
    return 0;
  }
  const end = session.finishedAt || performance.now();
  return Math.max(0, (end - session.startedAt) / 1000);
}

function computeMetrics() {
  const seconds = elapsedSeconds();
  const correctChars = session.committedChars + matchedPrefixLength();
  const speed = seconds > 0 ? (correctChars / seconds) * 60 : 0;
  const accuracy =
    session.typedChars > 0 ? ((session.typedChars - session.wrongChars) / session.typedChars) * 100 : 100;
  const progress = session.totalChars > 0 ? (correctChars / session.totalChars) * 100 : 0;

  return {
    seconds,
    speed: Math.round(speed),
    accuracy: Math.max(0, Math.min(100, accuracy)),
    errors: session.wrongChars,
    progress: Math.max(0, Math.min(100, progress)),
  };
}

function updateStats() {
  const metrics = computeMetrics();
  ui.speed.textContent = String(metrics.speed);
  ui.accuracy.textContent = metrics.accuracy.toFixed(1);
  ui.time.textContent = metrics.seconds.toFixed(1);
  ui.errors.textContent = String(metrics.errors);
  ui.progress.textContent = String(Math.round(metrics.progress));
}

function startTicker() {
  if (session.startedAt || session.finished) {
    return;
  }
  session.startedAt = performance.now();
  session.ticker = window.setInterval(updateStats, TICK_MS);
}

function stopTicker() {
  if (session.ticker) {
    window.clearInterval(session.ticker);
    session.ticker = 0;
  }
}

function handleInput() {
  if (session.finished || session.composing) {
    return;
  }

  const line = session.lines[session.lineIndex];
  if (!line) {
    return;
  }

  let typed = Array.from(ui.input.value.replace(/[\r\n\t]/g, ""));
  const previous = session.currentTyped;

  if (typed.length > previous.length) {
    for (let index = previous.length; index < typed.length; index += 1) {
      session.typedChars += 1;
      if (typed[index] !== line.chars[index]) {
        session.wrongChars += 1;
      }
    }
  }

  if (typed.length > line.chars.length) {
    typed = typed.slice(0, line.chars.length);
    ui.input.value = typed.join("");
  }

  session.currentTyped = typed;
  if (typed.length > 0) {
    startTicker();
  }

  paintProgress();
  updateStats();

  const complete =
    typed.length === line.chars.length && line.chars.every((char, index) => typed[index] === char);
  if (complete) {
    commitLine();
  }
}

function commitLine() {
  const line = session.lines[session.lineIndex];
  session.committedChars += line.chars.length;
  session.currentTyped = [];
  ui.input.value = "";
  session.lineIndex += 1;

  if (session.lineIndex >= session.lines.length) {
    finishSession();
    return;
  }

  paintProgress();
  scrollToCurrentLine(true);
  updateStats();
}

function finishSession() {
  session.finished = true;
  session.finishedAt = performance.now();
  stopTicker();
  paintProgress();
  updateStats();

  const metrics = computeMetrics();
  ui.resultSpeed.textContent = String(metrics.speed);
  ui.resultAccuracy.textContent = metrics.accuracy.toFixed(1);
  ui.resultTime.textContent = metrics.seconds.toFixed(1);
  ui.resultErrors.textContent = String(metrics.errors);
  ui.result.hidden = false;
  ui.input.disabled = true;
  ui.input.blur();
  setStatus("已完成《" + (session.entry ? session.entry.name : "") + "》");
  ui.result.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

function restart() {
  if (!session.lines.length) {
    return;
  }
  startSession(session.lines.map((line) => line.text));
}

ui.input.addEventListener("input", () => {
  if (!session.composing) {
    handleInput();
  }
});

ui.input.addEventListener("compositionstart", () => {
  session.composing = true;
});

ui.input.addEventListener("compositionend", () => {
  session.composing = false;
  handleInput();
});

ui.input.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
  }
});

ui.input.addEventListener("paste", (event) => {
  event.preventDefault();
});

ui.restart.addEventListener("click", () => {
  restart();
  ui.input.focus();
});

ui.again.addEventListener("click", () => {
  restart();
  ui.input.focus();
});

ui.select.addEventListener("change", () => {
  const entry = session.entries.find((item) => item.name === ui.select.value);
  if (entry) {
    selectEntry(entry);
  }
});

ui.panel.addEventListener("click", () => {
  if (!ui.input.disabled) {
    ui.input.focus();
  }
});

loadManifest();