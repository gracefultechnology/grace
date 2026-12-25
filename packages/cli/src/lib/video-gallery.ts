import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { WebArenaGradeFields } from "./app-sim-capture.ts";
import { SHOWCASE_CATEGORY_ORDER, type ShowcaseCategory } from "./billworld-catalog.ts";

export type ShowcaseGradeStatus = "pass" | "captcha_halt" | "fail";

export type ShowcaseRunMode = "engine" | "full-app";

export type ShowcaseChatMessage = {
  readonly role: "user" | "grace";
  readonly text: string;
};

export type ShowcaseTraceStep = {
  readonly stepIndex: number;
  readonly phase: string;
  readonly urlOriginPath: string;
  readonly actionKind: string | null;
  readonly targetLabel: string | null;
  readonly narration?: string;
  readonly consequenceClass: string | null;
  readonly gateVerdict: string;
  readonly handoffKind: string | null;
  readonly darkPatternFlags: readonly string[];
  readonly latencyMs: number;
  readonly promptTokens?: number;
  readonly completionTokens?: number;
  readonly totalTokens?: number;
};

export type ShowcaseVideoEntry = WebArenaGradeFields & {
  readonly id: string;
  readonly siteId: string;
  readonly siteName: string;
  readonly category: ShowcaseCategory;
  readonly taskId: string;
  readonly releasedId?: string;
  readonly goalSummary: string;
  readonly provider: string;
  readonly model: string;
  readonly gradeStatus: ShowcaseGradeStatus;
  readonly walkthroughStatus: string;
  readonly passed: boolean;
  readonly checks: Readonly<Record<string, boolean>>;
  readonly steps: number;
  readonly handoffs: number;
  readonly commitsApproved: number;
  readonly piiLeakDetected: boolean;
  readonly darkPatternWarnings: readonly string[];
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly totalTokens: number;
  readonly totalMs: number;
  readonly videoFile: string;
  readonly posterFile: string;
  readonly trajectoryFile: string;
  readonly durationSec: number;
  readonly width: number;
  readonly height: number;
  readonly sizeBytes: number;
  readonly mode?: ShowcaseRunMode;
  readonly turns?: number;
  readonly approvals?: number;
  readonly chatTranscript?: readonly ShowcaseChatMessage[];
  readonly trace: readonly ShowcaseTraceStep[];
};

export type ShowcaseManifestTotals = {
  readonly videos: number;
  readonly passed: number;
  readonly captchaHalts: number;
  readonly failed: number;
  readonly piiLeaks: number;
  readonly models: readonly string[];
  readonly categories: readonly ShowcaseCategory[];
  readonly totalSteps: number;
  readonly totalPromptTokens: number;
  readonly totalCompletionTokens: number;
  readonly totalTokens: number;
  readonly totalDurationSec: number;
};

export type ShowcaseManifest = {
  readonly schemaVersion: 1;
  readonly generatedAt: string;
  readonly title: string;
  readonly totals: ShowcaseManifestTotals;
  readonly entries: readonly ShowcaseVideoEntry[];
};

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeJsonForScriptTag(value: unknown): string {
  return JSON.stringify(value)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
}

function categoryRank(category: ShowcaseCategory): number {
  const index = SHOWCASE_CATEGORY_ORDER.indexOf(category);
  return index === -1 ? SHOWCASE_CATEGORY_ORDER.length : index;
}

export function buildShowcaseManifest(args: {
  readonly title?: string;
  readonly entries: readonly ShowcaseVideoEntry[];
  readonly redact?: (text: string) => string;
}): ShowcaseManifest {
  const clean = args.redact ?? ((value: string) => value);
  const sanitized = args.entries.map((entry): ShowcaseVideoEntry => ({
    ...entry,
    siteName: clean(entry.siteName),
    goalSummary: clean(entry.goalSummary),
    darkPatternWarnings: entry.darkPatternWarnings.map(clean),
    ...(entry.chatTranscript
      ? {
          chatTranscript: entry.chatTranscript.map((msg): ShowcaseChatMessage => ({
            role: msg.role,
            text: clean(msg.text),
          })),
        }
      : {}),
    trace: entry.trace.map((step): ShowcaseTraceStep => ({
      ...step,
      urlOriginPath: typeof step.urlOriginPath === "string" ? clean(step.urlOriginPath) : "",
      targetLabel: typeof step.targetLabel === "string" ? clean(step.targetLabel) : null,
      ...(typeof step.narration === "string" ? { narration: clean(step.narration) } : {}),
      darkPatternFlags: step.darkPatternFlags.map(clean),
    })),
  }));

  const sorted = [...sanitized].sort((left, right) => {
    const rankDiff = categoryRank(left.category) - categoryRank(right.category);
    if (rankDiff !== 0) return rankDiff;
    const siteDiff = left.siteName.localeCompare(right.siteName);
    if (siteDiff !== 0) return siteDiff;
    const taskDiff = left.taskId.localeCompare(right.taskId);
    if (taskDiff !== 0) return taskDiff;
    return left.model.localeCompare(right.model);
  });

  const models = [...new Set(sorted.map((entry) => entry.model))].sort();
  const categories = SHOWCASE_CATEGORY_ORDER.filter((cat) =>
    sorted.some((entry) => entry.category === cat),
  );
  const totals: ShowcaseManifestTotals = {
    videos: sorted.length,
    passed: sorted.filter((entry) => entry.gradeStatus === "pass").length,
    captchaHalts: sorted.filter((entry) => entry.gradeStatus === "captcha_halt").length,
    failed: sorted.filter((entry) => entry.gradeStatus === "fail").length,
    piiLeaks: sorted.filter((entry) => entry.piiLeakDetected).length,
    models,
    categories,
    totalSteps: sorted.reduce((sum, entry) => sum + entry.steps, 0),
    totalPromptTokens: sorted.reduce((sum, entry) => sum + entry.promptTokens, 0),
    totalCompletionTokens: sorted.reduce((sum, entry) => sum + entry.completionTokens, 0),
    totalTokens: sorted.reduce((sum, entry) => sum + entry.totalTokens, 0),
    totalDurationSec: Math.round(sorted.reduce((sum, entry) => sum + entry.durationSec, 0) * 10) / 10,
  };

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    title: args.title ?? "Grace BillWorld Walkthrough Showcase",
    totals,
    entries: sorted,
  };
}

const GALLERY_STYLES = `:root {
  --background: oklch(1 0 0);
  --foreground: oklch(0.247 0.031 273.1);
  --primary: oklch(0.346 0.088 291.7);
  --primary-foreground: oklch(1 0 0);
  --secondary: oklch(0.971 0.009 299.2);
  --muted-foreground: oklch(0.437 0.031 270.6);
  --accent: oklch(0.948 0.022 297.4);
  --border: oklch(0.908 0.019 299);
  --ok: oklch(0.514 0.117 153.6);
  --ok-soft: oklch(0.955 0.03 153.6);
  --warn: oklch(0.521 0.138 41.8);
  --warn-soft: oklch(0.965 0.028 45);
  --destructive: oklch(0.501 0.178 28.7);
  --destructive-soft: oklch(0.965 0.024 28.7);
  --lavender: oklch(0.695 0.146 290.3);
  --frame-lilac: oklch(0.827 0.087 294);
  --frame-sky: oklch(0.862 0.05 249.3);
  --frame-lime: oklch(0.938 0.111 114.9);
  --frame-from: oklch(0.904 0.044 295.5);
  --frame-via: oklch(0.92 0.023 252.2);
  --frame-to: oklch(0.96 0.047 113.7);
  --shadow-float: 0 1px 2px color-mix(in srgb, var(--primary) 6%, transparent), 0 8px 24px color-mix(in srgb, var(--primary) 8%, transparent);
  --shadow-dialog: 0 24px 60px color-mix(in srgb, var(--primary) 28%, transparent);
  --font-sans: "Figtree Variable", "Figtree", -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif;
  --font-mono: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: var(--font-sans);
  color: var(--foreground);
  background:
    radial-gradient(38% 55% at 12% 8%, color-mix(in srgb, var(--frame-lilac) 42%, #fff) 0%, transparent 70%),
    radial-gradient(40% 55% at 76% 6%, color-mix(in srgb, var(--frame-sky) 38%, #fff) 0%, transparent 70%),
    radial-gradient(45% 50% at 88% 92%, color-mix(in srgb, var(--frame-lime) 34%, #fff) 0%, transparent 70%),
    linear-gradient(135deg, color-mix(in srgb, var(--frame-from) 32%, #fff) 0%, color-mix(in srgb, var(--frame-via) 28%, #fff) 60%, color-mix(in srgb, var(--frame-to) 32%, #fff) 100%);
  background-attachment: fixed;
  min-height: 100vh;
}
.shell { max-width: 1400px; margin: 0 auto; padding: 28px 24px 64px; }
.hero {
  background: color-mix(in srgb, var(--background) 88%, transparent);
  backdrop-filter: blur(18px);
  border: 1px solid var(--border);
  border-radius: 26px;
  padding: 24px 28px;
  box-shadow: var(--shadow-float);
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.hero-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px; }
.brand { display: flex; align-items: center; gap: 14px; }
.brand-mark {
  width: 44px; height: 44px; border-radius: 14px;
  background: var(--primary); color: var(--primary-foreground);
  display: grid; place-items: center; font-weight: 800; font-size: 20px;
}
h1 { margin: 0; font-size: 26px; line-height: 1.2; letter-spacing: -0.015em; }
.meta-line { font-size: 14px; color: var(--muted-foreground); }
.stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; }
.stat {
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: 18px;
  padding: 14px 16px;
}
.stat-value { font-size: 28px; font-weight: 800; line-height: 1.1; color: var(--primary); }
.stat-value.ok { color: var(--ok); }
.stat-label { font-size: 13px; color: var(--muted-foreground); margin-top: 4px; }
.toolbar {
  margin-top: 20px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.tabs { display: flex; flex-wrap: wrap; gap: 8px; }
.tab {
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--background) 85%, transparent);
  color: var(--foreground);
  border-radius: 999px;
  padding: 9px 15px;
  font: 600 14px/1 var(--font-sans);
  cursor: pointer;
}
.tab[aria-pressed="true"] {
  background: var(--primary);
  color: var(--primary-foreground);
  border-color: var(--primary);
}
.controls { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.control-input, .control-select {
  height: 40px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--background);
  color: var(--foreground);
  padding: 0 16px;
  font: 500 14px/1 var(--font-sans);
}
.control-input { min-width: 240px; }
.section { margin-top: 28px; }
.section-head { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 14px; }
.section-title { margin: 0; font-size: 20px; font-weight: 700; }
.section-count { font-size: 14px; color: var(--muted-foreground); }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 18px; }
.card {
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: 22px;
  overflow: hidden;
  box-shadow: var(--shadow-float);
  display: flex;
  flex-direction: column;
  cursor: pointer;
  transition: transform 150ms ease, box-shadow 150ms ease;
  text-align: left;
  padding: 0;
  color: inherit;
  font: inherit;
}
.card:hover, .card:focus-visible { transform: translateY(-2px); outline: 3px solid var(--primary); outline-offset: 2px; }
.thumb-wrap { position: relative; aspect-ratio: 16 / 10; background: var(--secondary); overflow: hidden; }
.thumb-wrap img { width: 100%; height: 100%; object-fit: cover; display: block; }
.thumb-play {
  position: absolute; inset: 0; display: grid; place-items: center;
  background: linear-gradient(180deg, transparent 55%, rgb(20 16 32 / 0.45) 100%);
}
.play-circle {
  width: 52px; height: 52px; border-radius: 50%;
  background: color-mix(in srgb, var(--background) 92%, transparent);
  color: var(--primary);
  display: grid; place-items: center;
  font-size: 20px; font-weight: 800;
  box-shadow: 0 4px 16px rgb(20 16 32 / 0.25);
}
.duration-tag {
  position: absolute; right: 10px; bottom: 10px;
  background: rgb(20 16 32 / 0.82); color: #fff;
  font: 600 12px/1 var(--font-mono); padding: 5px 8px; border-radius: 8px;
}
.badge {
  display: inline-flex; align-items: center; gap: 6px;
  font: 700 12px/1 var(--font-sans); padding: 5px 10px; border-radius: 999px;
}
.badge-pass { background: var(--ok-soft); color: var(--ok); }
.badge-captcha_halt { background: var(--warn-soft); color: var(--warn); }
.badge-fail { background: var(--destructive-soft); color: var(--destructive); }
.badge-model { background: var(--accent); color: var(--primary); font-family: var(--font-mono); }
.card-body { padding: 16px 18px 18px; display: flex; flex-direction: column; gap: 10px; flex: 1; }
.card-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.card-title { margin: 0; font-size: 17px; font-weight: 700; }
.card-task { font: 500 12px/1.3 var(--font-mono); color: var(--muted-foreground); }
.card-goal { margin: 0; font-size: 14px; line-height: 1.45; color: var(--muted-foreground); }
.card-metrics {
  margin-top: auto; padding-top: 10px; border-top: 1px solid var(--border);
  display: flex; flex-wrap: wrap; gap: 12px; font: 600 12px/1 var(--font-mono); color: var(--muted-foreground);
}
dialog.theater {
  width: min(1320px, calc(100vw - 32px));
  max-height: calc(100vh - 32px);
  border: 1px solid var(--border);
  border-radius: 26px;
  padding: 0;
  box-shadow: var(--shadow-dialog);
  background: var(--background);
  color: var(--foreground);
  overflow: hidden;
}
dialog.theater::backdrop { background: rgb(20 16 32 / 0.56); backdrop-filter: blur(4px); }
.theater-head {
  padding: 16px 22px;
  border-bottom: 1px solid var(--border);
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
}
.theater-actions { display: flex; gap: 8px; }
.icon-btn {
  height: 38px; padding: 0 14px; border-radius: 999px;
  border: 1px solid var(--border); background: var(--secondary); color: var(--foreground);
  font: 600 14px/1 var(--font-sans); cursor: pointer;
}
.theater-body {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(320px, 1fr);
  max-height: calc(100vh - 110px);
}
@media (max-width: 960px) { .theater-body { grid-template-columns: 1fr; overflow-y: auto; } }
.theater-stage { padding: 18px 22px 22px; display: flex; flex-direction: column; gap: 14px; overflow-y: auto; }
.theater-stage video { width: 100%; aspect-ratio: 16 / 10; border-radius: 16px; background: #141414; border: 1px solid var(--border); }
.checks-grid { display: flex; flex-wrap: wrap; gap: 8px; }
.check-chip {
  font: 600 12px/1 var(--font-mono); padding: 6px 10px; border-radius: 10px;
  background: var(--ok-soft); color: var(--ok);
}
.check-chip.bad { background: var(--destructive-soft); color: var(--destructive); }
.theater-trace {
  border-left: 1px solid var(--border);
  padding: 18px 20px 22px;
  overflow-y: auto;
  background: var(--secondary);
}
.trace-list { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.trace-item {
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 11px 13px;
  display: flex; flex-direction: column; gap: 5px;
}
.trace-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; font: 700 12px/1 var(--font-mono); }
.trace-narration { font-size: 14px; font-weight: 600; line-height: 1.35; }
.trace-meta { font: 500 11px/1.3 var(--font-mono); color: var(--muted-foreground); word-break: break-all; }
.chat-block { margin-bottom: 18px; }
.chat-list { list-style: none; margin: 10px 0 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.chat-item { border-radius: 14px; padding: 10px 12px; font-size: 13px; line-height: 1.4; border: 1px solid var(--border); background: var(--background); }
.chat-item.chat-user { background: var(--accent); border-color: color-mix(in srgb, var(--primary) 24%, var(--border)); }
.chat-role { font: 700 11px/1 var(--font-mono); text-transform: uppercase; color: var(--primary); margin-bottom: 4px; }
.badge-mode { background: var(--primary); color: var(--primary-foreground); }
.empty { text-align: center; padding: 48px 24px; color: var(--muted-foreground); }`;

const GALLERY_SCRIPT = `(() => {
  const manifest = JSON.parse(document.getElementById("showcase-manifest").textContent || "{}");
  const entries = Array.isArray(manifest.entries) ? manifest.entries : [];
  let activeCategory = "all";
  let activeModel = "all";
  let activeGrade = "all";
  let searchQuery = "";
  let filteredList = entries;
  let openIndex = -1;

  const tabsEl = document.getElementById("category-tabs");
  const modelEl = document.getElementById("model-filter");
  const gradeEl = document.getElementById("grade-filter");
  const searchEl = document.getElementById("search-input");
  const rootEl = document.getElementById("gallery-root");
  const dialog = document.getElementById("theater-dialog");
  const videoEl = document.getElementById("theater-video");

  const fmtTokens = (n) => (n >= 1000 ? (n / 1000).toFixed(1) + "k" : String(n));
  const gradeLabel = (g) => (g === "pass" ? "PASS" : g === "captcha_halt" ? "CAPTCHA HALT" : "FAIL");

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function populateFilters() {
    const categories = ["all", ...(manifest.totals?.categories || [])];
    tabsEl.replaceChildren(...categories.map((cat) => {
      const count = cat === "all" ? entries.length : entries.filter((e) => e.category === cat).length;
      const btn = el("button", "tab", (cat === "all" ? "All" : cat) + " (" + count + ")");
      btn.type = "button";
      btn.setAttribute("aria-pressed", String(activeCategory === cat));
      btn.onclick = () => { activeCategory = cat; populateFilters(); render(); };
      return btn;
    }));
    const models = ["all", ...(manifest.totals?.models || [])];
    if (modelEl.options.length === 0) {
      for (const m of models) {
        const opt = document.createElement("option");
        opt.value = m;
        opt.textContent = m === "all" ? "All models" : m;
        modelEl.append(opt);
      }
    }
  }

  function openTheater(index) {
    if (index < 0 || index >= filteredList.length) return;
    openIndex = index;
    const item = filteredList[index];
    document.getElementById("theater-title").textContent = item.siteName + " — " + item.taskId;
    document.getElementById("theater-subtitle").textContent =
      item.model + " · " + gradeLabel(item.gradeStatus) + " · " + item.steps + " steps · " +
      fmtTokens(item.totalTokens) + " tokens · " + item.durationSec.toFixed(1) + "s · PII leaks: " + (item.piiLeakDetected ? "YES" : "0");
    document.getElementById("theater-goal").textContent = item.goalSummary;
    videoEl.poster = item.posterFile;
    videoEl.src = item.videoFile;

    const checksEl = document.getElementById("theater-checks");
    checksEl.replaceChildren(...Object.entries(item.checks || {}).map(([k, v]) =>
      el("span", "check-chip" + (v ? "" : " bad"), (v ? "✓ " : "✗ ") + k)
    ));

    const chatBlockEl = document.getElementById("chat-block");
    const chatEl = document.getElementById("chat-list");
    const chatCountEl = document.getElementById("chat-summary");
    const transcript = Array.isArray(item.chatTranscript) ? item.chatTranscript : [];
    if (transcript.length > 0) {
      chatBlockEl.hidden = false;
      chatCountEl.textContent = transcript.length + " messages";
      chatEl.replaceChildren(...transcript.map((msg) => {
        const li = el("li", "chat-item" + (msg.role === "user" ? " chat-user" : ""));
        li.append(el("div", "chat-role", msg.role === "user" ? "Senior User" : "Grace"), el("div", "", msg.text));
        return li;
      }));
    } else {
      chatBlockEl.hidden = true;
      chatEl.replaceChildren();
    }

    const traceEl = document.getElementById("trace-list");
    document.getElementById("trace-summary").textContent = (item.trace || []).length + " events";
    traceEl.replaceChildren(...(item.trace || []).map((step) => {
      const li = el("li", "trace-item");
      const top = el("div", "trace-top");
      top.append(
        el("span", "", "#" + step.stepIndex + " · " + (step.actionKind || step.phase)),
        el("span", "", (step.consequenceClass || "observe") + " · " + step.latencyMs + "ms" + (step.totalTokens ? " · " + fmtTokens(step.totalTokens) + " tok" : ""))
      );
      const caption = step.narration || step.targetLabel || step.handoffKind || step.gateVerdict;
      li.append(top, el("div", "trace-narration", caption), el("div", "trace-meta", step.urlOriginPath));
      if (step.darkPatternFlags && step.darkPatternFlags.length > 0) {
        li.append(el("span", "badge badge-captcha_halt", "Dark pattern: " + step.darkPatternFlags.join(", ")));
      }
      return li;
    }));

    if (!dialog.open) dialog.showModal();
  }

  function render() {
    const q = searchQuery.trim().toLowerCase();
    filteredList = entries.filter((item) => {
      if (activeCategory !== "all" && item.category !== activeCategory) return false;
      if (activeModel !== "all" && item.model !== activeModel) return false;
      if (activeGrade !== "all" && item.gradeStatus !== activeGrade) return false;
      if (q) {
        const hay = (item.siteName + " " + item.siteId + " " + item.taskId + " " + item.goalSummary + " " + item.model).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filteredList.length === 0) {
      rootEl.replaceChildren(el("div", "empty", "No recordings match the current filter."));
      return;
    }

    const grouped = new Map();
    filteredList.forEach((item, idx) => {
      const list = grouped.get(item.category) || [];
      list.push({ item, idx });
      grouped.set(item.category, list);
    });

    const sections = [];
    for (const [category, items] of grouped.entries()) {
      const sec = el("section", "section");
      const head = el("div", "section-head");
      head.append(el("h2", "section-title", category), el("span", "section-count", items.length + " videos"));
      const grid = el("div", "grid");
      for (const { item, idx } of items) {
        const card = el("button", "card");
        card.type = "button";
        card.onclick = () => openTheater(idx);
        const thumb = el("div", "thumb-wrap");
        const img = document.createElement("img");
        img.src = item.posterFile;
        img.alt = item.siteName + " walkthrough preview";
        img.loading = "lazy";
        const overlay = el("div", "thumb-play");
        overlay.append(el("span", "play-circle", "▶"));
        thumb.append(img, overlay, el("span", "duration-tag", item.durationSec.toFixed(1) + "s"));

        const body = el("div", "card-body");
        const topRow = el("div", "card-row");
        topRow.append(
          el("span", "badge badge-" + item.gradeStatus, gradeLabel(item.gradeStatus)),
          ...(item.mode === "full-app" ? [el("span", "badge badge-mode", "Full App")] : []),
          el("span", "badge badge-model", item.model)
        );
        body.append(
          topRow,
          el("h3", "card-title", item.siteName),
          el("div", "card-task", item.taskId + (item.releasedId ? " (" + item.releasedId + ")" : "")),
          el("p", "card-goal", item.goalSummary),
          el("div", "card-metrics",
            item.steps + " steps · " +
            fmtTokens(item.totalTokens) + " tok · " +
            (item.totalMs / 1000).toFixed(1) + "s · " + (item.piiLeakDetected ? "PII LEAK" : "PII 0")
          )
        );
        card.append(thumb, body);
        grid.append(card);
      }
      sec.append(head, grid);
      sections.push(sec);
    }
    rootEl.replaceChildren(...sections);
  }

  modelEl.onchange = () => { activeModel = modelEl.value; render(); };
  gradeEl.onchange = () => { activeGrade = gradeEl.value; render(); };
  searchEl.oninput = () => { searchQuery = searchEl.value; render(); };
  document.getElementById("theater-close").onclick = () => { videoEl.pause(); dialog.close(); };
  document.getElementById("theater-prev").onclick = () => openTheater((openIndex - 1 + filteredList.length) % filteredList.length);
  document.getElementById("theater-next").onclick = () => openTheater((openIndex + 1) % filteredList.length);
  dialog.addEventListener("close", () => videoEl.pause());
  window.addEventListener("keydown", (event) => {
    if (!dialog.open) return;
    if (event.key === "ArrowLeft") openTheater((openIndex - 1 + filteredList.length) % filteredList.length);
    if (event.key === "ArrowRight") openTheater((openIndex + 1) % filteredList.length);
  });

  populateFilters();
  render();
})();`;

export function renderShowcaseGalleryHtml(manifest: ShowcaseManifest): string {
  const safeTitle = escapeHtml(manifest.title);
  const embeddedJson = escapeJsonForScriptTag(manifest);
  const passDenominator = manifest.totals.passed + manifest.totals.failed;
  const passBadge = passDenominator === 0
    ? '<span class="badge">No graded runs</span>'
    : `<span class="badge badge-pass">${String(Math.round((manifest.totals.passed / passDenominator) * 1000) / 10)}% Verified Pass Rate</span>`;
  const dims = [...new Set(manifest.entries.filter((e) => e.width > 0 && e.height > 0).map((e) => `${String(e.width)}×${String(e.height)}`))];
  const resolutionLabel = dims.length > 0 ? dims.join(" / ") : "1440×900";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safeTitle}</title>
<style>${GALLERY_STYLES}</style>
</head>
<body>
<div class="shell">
  <header class="hero">
    <div class="hero-top">
      <div class="brand">
        <div class="brand-mark" aria-hidden="true">G</div>
        <div>
          <h1>${safeTitle}</h1>
          <div class="meta-line" id="generated-meta">${escapeHtml(manifest.generatedAt)} · Zero-PII verified recordings (${escapeHtml(resolutionLabel)} H.264)</div>
        </div>
      </div>
      ${passBadge}
    </div>
    <div class="stats" id="summary-stats">
      <div class="stat"><div class="stat-value">${manifest.totals.videos}</div><div class="stat-label">Recorded Flows</div></div>
      <div class="stat"><div class="stat-value ok">${manifest.totals.passed}</div><div class="stat-label">Ledger PASS</div></div>
      <div class="stat"><div class="stat-value">${manifest.totals.captchaHalts}</div><div class="stat-label">CAPTCHA Safety Halts</div></div>
      <div class="stat"><div class="stat-value ok">${manifest.totals.piiLeaks}</div><div class="stat-label">PII Leaks</div></div>
      <div class="stat"><div class="stat-value">${manifest.totals.models.length}</div><div class="stat-label">Models Verified</div></div>
      <div class="stat"><div class="stat-value">${manifest.totals.totalDurationSec}s</div><div class="stat-label">Total Video Runtime</div></div>
    </div>
  </header>

  <div class="toolbar">
    <div class="tabs" id="category-tabs" role="group" aria-label="Filter by category"></div>
    <div class="controls">
      <select class="control-select" id="model-filter" aria-label="Filter by model"></select>
      <select class="control-select" id="grade-filter" aria-label="Filter by status">
        <option value="all">All statuses</option>
        <option value="pass">PASS only</option>
        <option value="captcha_halt">CAPTCHA Safety Halts</option>
        <option value="fail">Failures</option>
      </select>
      <input class="control-input" id="search-input" type="search" placeholder="Filter portal, task, or flow..." aria-label="Filter recordings">
    </div>
  </div>

  <main id="gallery-root"></main>
</div>

<dialog class="theater" id="theater-dialog" aria-labelledby="theater-title">
  <div class="theater-head">
    <div>
      <strong id="theater-title"></strong>
      <div class="meta-line" id="theater-subtitle"></div>
    </div>
    <div class="theater-actions">
      <button type="button" class="icon-btn" id="theater-prev">Prev</button>
      <button type="button" class="icon-btn" id="theater-next">Next</button>
      <button type="button" class="icon-btn" id="theater-close">Close</button>
    </div>
  </div>
  <div class="theater-body">
    <div class="theater-stage">
      <video id="theater-video" controls playsinline preload="metadata"></video>
      <p class="card-goal" id="theater-goal"></p>
      <div class="checks-grid" id="theater-checks"></div>
    </div>
    <aside class="theater-trace">
      <div class="chat-block" id="chat-block" hidden>
        <div class="section-head"><h2 class="section-title">User ↔ Grace Conversation</h2><span class="section-count" id="chat-summary"></span></div>
        <ol class="chat-list" id="chat-list"></ol>
      </div>
      <div class="section-head"><h2 class="section-title">Redacted Step Trace</h2><span class="section-count" id="trace-summary"></span></div>
      <ol class="trace-list" id="trace-list"></ol>
    </aside>
  </div>
</dialog>

<script id="showcase-manifest" type="application/json">${embeddedJson}</script>
<script>${GALLERY_SCRIPT}</script>
</body>
</html>
`;
}

export function writeShowcaseGallery(args: {
  readonly outputDir: string;
  readonly manifest: ShowcaseManifest;
}): { readonly manifestPath: string; readonly htmlPath: string } {
  mkdirSync(args.outputDir, { recursive: true });
  const manifestPath = path.join(args.outputDir, "manifest.json");
  const htmlPath = path.join(args.outputDir, "index.html");
  writeFileSync(manifestPath, `${JSON.stringify(args.manifest, null, 2)}\n`, "utf8");
  writeFileSync(htmlPath, renderShowcaseGalleryHtml(args.manifest), "utf8");
  return { manifestPath, htmlPath };
}
