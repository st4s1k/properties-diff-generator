import "./styles.css";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open, save } from "@tauri-apps/plugin-dialog";
import type {
  AppState,
  DiffCounts,
  DiffEntry,
  DiffOptions,
  DiffResult,
  ThemeMode,
  ViewMode,
} from "./types";

const workspaceEl = document.getElementById("workspace") as HTMLElement;
const splitter1 = document.getElementById("splitter-1") as HTMLDivElement;
const splitter2 = document.getElementById("splitter-2") as HTMLDivElement;

const currentEditor = document.getElementById("editor-current") as HTMLTextAreaElement;
const newEditor = document.getElementById("editor-new") as HTMLTextAreaElement;
const diffEditor = document.getElementById("editor-diff") as HTMLTextAreaElement;

const gutterCurrent = document.getElementById("gutter-current") as HTMLDivElement;
const gutterNew = document.getElementById("gutter-new") as HTMLDivElement;
const gutterDiff = document.getElementById("gutter-diff") as HTMLDivElement;

const currentPathEl = document.getElementById("path-current") as HTMLSpanElement;
const newPathEl = document.getElementById("path-new") as HTMLSpanElement;

const currentBadge = document.getElementById("badge-current") as HTMLSpanElement;
const newBadge = document.getElementById("badge-new") as HTMLSpanElement;
const diffBadge = document.getElementById("badge-diff") as HTMLSpanElement;

const countAddedEl = document.getElementById("count-added") as HTMLSpanElement;
const countChangedEl = document.getElementById("count-changed") as HTMLSpanElement;
const countRemovedEl = document.getElementById("count-removed") as HTMLSpanElement;

const toggleAdded = document.getElementById("toggle-added") as HTMLButtonElement;
const toggleChanged = document.getElementById("toggle-changed") as HTMLButtonElement;
const toggleRemoved = document.getElementById("toggle-removed") as HTMLButtonElement;

const btnThemeSystem = document.getElementById("btn-theme-system") as HTMLButtonElement;
const btnThemeDark = document.getElementById("btn-theme-dark") as HTMLButtonElement;
const btnThemeLight = document.getElementById("btn-theme-light") as HTMLButtonElement;

const btnViewInspector = document.getElementById("btn-view-inspector") as HTMLButtonElement;
const btnViewRaw = document.getElementById("btn-view-raw") as HTMLButtonElement;

const btnImportCurrent = document.getElementById("btn-import-current") as HTMLButtonElement;
const btnClearCurrent = document.getElementById("btn-clear-current") as HTMLButtonElement;
const btnImportNew = document.getElementById("btn-import-new") as HTMLButtonElement;
const btnClearNew = document.getElementById("btn-clear-new") as HTMLButtonElement;
const btnSwap = document.getElementById("btn-swap") as HTMLButtonElement;
const btnGenerate = document.getElementById("btn-generate") as HTMLButtonElement;
const btnCopyDiff = document.getElementById("btn-copy-diff") as HTMLButtonElement;
const btnSaveDiff = document.getElementById("btn-save-diff") as HTMLButtonElement;

const subbarInspector = document.getElementById("subbar-inspector") as HTMLDivElement;
const subbarRaw = document.getElementById("subbar-raw") as HTMLDivElement;
const diffFilterInput = document.getElementById("diff-filter") as HTMLInputElement;
const filterCountEl = document.getElementById("filter-count") as HTMLSpanElement;
const btnClearFilter = document.getElementById("btn-clear-filter") as HTMLButtonElement;
const kbdFilterEl = document.getElementById("kbd-filter") as HTMLElement;

const viewInspectorEl = document.getElementById("view-inspector") as HTMLDivElement;
const viewRawEl = document.getElementById("view-raw") as HTMLDivElement;
const inspectorTable = document.getElementById("inspector-table") as HTMLTableElement;
const inspectorTbody = document.getElementById("inspector-tbody") as HTMLTableSectionElement;
const inspectorEmpty = document.getElementById("inspector-empty") as HTMLDivElement;
const emptyTitleEl = document.getElementById("empty-title") as HTMLParagraphElement;
const emptySubEl = document.getElementById("empty-sub") as HTMLParagraphElement;

const diffModeHint = document.getElementById("diff-mode-hint") as HTMLSpanElement;
const statusFeedback = document.getElementById("status-feedback") as HTMLSpanElement;
const statusSummary = document.getElementById("status-summary") as HTMLDivElement;
const statusLed = document.getElementById("status-led") as HTMLSpanElement;

const paneCurrent = document.getElementById("pane-current") as HTMLElement;
const paneNew = document.getElementById("pane-new") as HTMLElement;

const isMac = /MAC|IPHONE|IPAD|IPOD/i.test(navigator.platform || navigator.userAgent);
const modSymbol = isMac ? "⌘" : "Ctrl+";

let currentPath = "";
let newPath = "";
let viewMode: ViewMode = "inspector";
let themeMode: ThemeMode = "system";
let hasComparedOnce = false;
let diffEntries: DiffEntry[] = [];
let lastCounts: DiffCounts = {
  currentTotal: 0,
  newTotal: 0,
  added: 0,
  changed: 0,
  removed: 0,
  outputTotal: 0,
};

let saveTimer: number | undefined;
let generateTimer: number | undefined;
let feedbackTimer: number | undefined;

const gutterCounts = new WeakMap<HTMLDivElement, number>();

function localizeShortcutLabels(): void {
  if (isMac) return;
  document.querySelectorAll<HTMLElement>("[data-shortcut]").forEach((el) => {
    const raw = el.dataset.shortcut ?? el.textContent ?? "";
    el.textContent = raw.replace("⇧⌘", "Ctrl+Shift+").replace("⌘", "Ctrl+");
  });
  document.querySelectorAll<HTMLElement>("[title]").forEach((el) => {
    const t = el.getAttribute("title");
    if (t && t.includes("⌘")) {
      el.setAttribute("title", t.replace("⇧⌘", "Ctrl+Shift+").replace("⌘", "Ctrl+"));
    }
  });
}

function isPressed(btn: HTMLButtonElement): boolean {
  return btn.getAttribute("aria-pressed") === "true";
}

function setPressed(btn: HTMLButtonElement, pressed: boolean): void {
  btn.setAttribute("aria-pressed", pressed ? "true" : "false");
}

function applyTheme(mode: ThemeMode, persistSession = true): void {
  themeMode = mode;
  const root = document.documentElement;
  const meta = document.querySelector('meta[name="color-scheme"]');

  if (mode === "dark" || mode === "light") {
    root.dataset.theme = mode;
    meta?.setAttribute("content", mode);
    try {
      localStorage.setItem("theme-preference", mode);
    } catch {
      // Ignore storage access errors
    }
  } else {
    delete root.dataset.theme;
    meta?.setAttribute("content", "light dark");
    try {
      localStorage.removeItem("theme-preference");
    } catch {
      // Ignore storage access errors
    }
  }

  setPressed(btnThemeSystem, mode === "system");
  setPressed(btnThemeDark, mode === "dark");
  setPressed(btnThemeLight, mode === "light");

  if (persistSession) {
    scheduleSaveSession();
  }
}

function applyViewMode(mode: ViewMode, persistSession = true): void {
  viewMode = mode;
  const isInspector = mode === "inspector";

  setPressed(btnViewInspector, isInspector);
  setPressed(btnViewRaw, !isInspector);

  viewInspectorEl.hidden = !isInspector;
  viewRawEl.hidden = isInspector;
  subbarInspector.hidden = !isInspector;
  subbarRaw.hidden = isInspector;

  if (!isInspector) {
    syncEditorGutter(diffEditor, gutterDiff);
  }

  if (persistSession) {
    scheduleSaveSession();
  }
}

function extractBasename(filePath: string): string {
  const parts = filePath.split(/[/\\]/);
  return parts[parts.length - 1] || filePath;
}

function setPathDisplay(el: HTMLSpanElement, filePath: string): void {
  if (filePath) {
    el.textContent = extractBasename(filePath);
    el.title = filePath;
    el.classList.remove("is-buffer");
  } else {
    el.textContent = "Buffer";
    el.title = "Unsaved in-memory buffer";
    el.classList.add("is-buffer");
  }
}

function syncEditorGutter(editor: HTMLTextAreaElement, gutterEl: HTMLDivElement): void {
  const value = editor.value;
  let lines = 1;
  for (let i = 0; i < value.length; i++) {
    if (value.charCodeAt(i) === 10) lines++;
  }

  if (gutterCounts.get(gutterEl) !== lines) {
    gutterCounts.set(gutterEl, lines);
    const nums = new Array<string>(lines);
    for (let i = 0; i < lines; i++) {
      nums[i] = String(i + 1);
    }
    gutterEl.textContent = nums.join("\n");
  }

  gutterEl.style.transform = `translate3d(0, ${-editor.scrollTop}px, 0)`;
}

function bindEditorGutter(editor: HTMLTextAreaElement, gutterEl: HTMLDivElement): void {
  syncEditorGutter(editor, gutterEl);
  editor.addEventListener(
    "scroll",
    () => {
      gutterEl.style.transform = `translate3d(0, ${-editor.scrollTop}px, 0)`;
    },
    { passive: true }
  );
  editor.addEventListener("input", () => {
    syncEditorGutter(editor, gutterEl);
  });
}

function getDiffOptions(): DiffOptions {
  return {
    includeAdded: isPressed(toggleAdded),
    includeChanged: isPressed(toggleChanged),
    includeRemoved: isPressed(toggleRemoved),
  };
}

function updateRawModeHint(): void {
  const opts = getDiffOptions();
  const active: string[] = [];
  if (opts.includeAdded) active.push("added");
  if (opts.includeChanged) active.push("changed");
  if (opts.includeRemoved) active.push("removed");

  if (active.length === 0) {
    diffModeHint.textContent = "Editable .properties · No categories enabled";
  } else {
    diffModeHint.textContent = `Editable .properties · Including ${active.join(", ")}`;
  }
}

function showFeedback(message: string): void {
  statusFeedback.textContent = message;
  window.clearTimeout(feedbackTimer);
  feedbackTimer = window.setTimeout(() => {
    statusFeedback.textContent = "";
  }, 2000);
}

function setStatus(message: string, isError = false): void {
  statusSummary.textContent = message;
  statusSummary.classList.toggle("is-error", isError);
  statusLed.classList.toggle("is-error", isError);
}

function formatStatusSummary(counts: DiffCounts): string {
  return `${counts.currentTotal} current · ${counts.newTotal} new · +${counts.added} added · ~${counts.changed} changed · −${counts.removed} removed`;
}

function appendValueOrEmpty(container: HTMLElement, val: string | null, cls: string): void {
  const span = document.createElement("span");
  if (!val) {
    span.className = "val-empty";
    span.textContent = "∅";
  } else {
    span.className = cls;
    span.textContent = val;
  }
  container.appendChild(span);
}

function buildChangedValueNodes(container: HTMLElement, oldVal: string, newVal: string): void {
  if (!oldVal || !newVal) {
    appendValueOrEmpty(container, oldVal, "val-old");
    const arrow = document.createElement("span");
    arrow.className = "val-arrow";
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "→";
    container.appendChild(arrow);
    appendValueOrEmpty(container, newVal, "val-new");
    return;
  }

  let prefixLen = 0;
  const minLen = Math.min(oldVal.length, newVal.length);
  while (prefixLen < minLen && oldVal.charCodeAt(prefixLen) === newVal.charCodeAt(prefixLen)) {
    prefixLen++;
  }

  let suffixLen = 0;
  const maxSuffix = minLen - prefixLen;
  while (
    suffixLen < maxSuffix &&
    oldVal.charCodeAt(oldVal.length - 1 - suffixLen) ===
      newVal.charCodeAt(newVal.length - 1 - suffixLen)
  ) {
    suffixLen++;
  }

  const useSubstringDiff = prefixLen + suffixLen >= 3;

  const oldSpan = document.createElement("span");
  oldSpan.className = "val-old";

  const newSpan = document.createElement("span");
  newSpan.className = "val-new";

  if (useSubstringDiff) {
    const prefix = oldVal.slice(0, prefixLen);
    const suffix = suffixLen > 0 ? oldVal.slice(oldVal.length - suffixLen) : "";
    const oldMid = oldVal.slice(prefixLen, oldVal.length - suffixLen);
    const newMid = newVal.slice(prefixLen, newVal.length - suffixLen);

    if (prefix) oldSpan.appendChild(document.createTextNode(prefix));
    if (oldMid) {
      const hlOld = document.createElement("mark");
      hlOld.className = "diff-hl-old";
      hlOld.textContent = oldMid;
      oldSpan.appendChild(hlOld);
    }
    if (suffix) oldSpan.appendChild(document.createTextNode(suffix));

    if (prefix) newSpan.appendChild(document.createTextNode(prefix));
    if (newMid) {
      const hlNew = document.createElement("mark");
      hlNew.className = "diff-hl-new";
      hlNew.textContent = newMid;
      newSpan.appendChild(hlNew);
    }
    if (suffix) newSpan.appendChild(document.createTextNode(suffix));
  } else {
    oldSpan.textContent = oldVal;
    newSpan.textContent = newVal;
  }

  const arrow = document.createElement("span");
  arrow.className = "val-arrow";
  arrow.setAttribute("aria-hidden", "true");
  arrow.textContent = "→";

  container.appendChild(oldSpan);
  container.appendChild(arrow);
  container.appendChild(newSpan);
}

async function copyEntryLine(entry: DiffEntry): Promise<void> {
  try {
    await navigator.clipboard.writeText(entry.formattedLine);
    showFeedback("Copied key");
  } catch (err) {
    setStatus(`Copy failed: ${String(err)}`, true);
  }
}

function renderEmptyTitleWithShortcut(): void {
  emptyTitleEl.textContent = "";
  emptyTitleEl.appendChild(document.createTextNode("Press "));
  const kbd = document.createElement("kbd");
  kbd.textContent = `${modSymbol}↵`;
  emptyTitleEl.appendChild(kbd);
  emptyTitleEl.appendChild(document.createTextNode(" to compare"));
  emptySubEl.textContent = "Paste or open Current and New .properties files to inspect differences";
}

function appendDottedKey(container: HTMLElement, key: string): void {
  const segments = key.split(".");
  for (let i = 0; i < segments.length; i++) {
    const isLast = i === segments.length - 1;
    container.appendChild(document.createTextNode(isLast ? segments[i] : `${segments[i]}.`));
    if (!isLast) {
      container.appendChild(document.createElement("wbr"));
    }
  }
}

function renderInspector(): void {
  const query = diffFilterInput.value.trim().toLowerCase();
  const hasQuery = query.length > 0;

  btnClearFilter.hidden = !hasQuery;
  kbdFilterEl.hidden = hasQuery;

  const filtered = hasQuery
    ? diffEntries.filter((entry) => {
        if (entry.key.toLowerCase().includes(query)) return true;
        if (entry.oldValue && entry.oldValue.toLowerCase().includes(query)) return true;
        if (entry.newValue && entry.newValue.toLowerCase().includes(query)) return true;
        return false;
      })
    : diffEntries;

  if (hasQuery) {
    filterCountEl.hidden = false;
    filterCountEl.textContent = `${filtered.length}/${diffEntries.length}`;
  } else {
    filterCountEl.hidden = true;
    filterCountEl.textContent = "";
  }

  inspectorTbody.textContent = "";

  if (filtered.length === 0) {
    inspectorTable.hidden = true;
    inspectorEmpty.hidden = false;

    const opts = getDiffOptions();
    const noneEnabled = !opts.includeAdded && !opts.includeChanged && !opts.includeRemoved;

    if (hasQuery && diffEntries.length > 0) {
      emptyTitleEl.textContent = "No differences match filter";
      emptySubEl.textContent = "Press Esc to clear the active search query";
    } else if (noneEnabled) {
      emptyTitleEl.textContent = "No diff categories selected";
      emptySubEl.textContent = "Toggle Added, Changed, or Removed in the toolbar";
    } else if (!hasComparedOnce && !currentEditor.value.trim() && !newEditor.value.trim()) {
      renderEmptyTitleWithShortcut();
    } else {
      const hiddenChanges =
        lastCounts.added + lastCounts.changed + lastCounts.removed - lastCounts.outputTotal;
      emptyTitleEl.textContent = "No differences in selected categories";
      emptySubEl.textContent =
        hiddenChanges > 0
          ? `${hiddenChanges} difference${hiddenChanges === 1 ? "" : "s"} hidden by category toggles`
          : "Current and New properties are identical";
    }
    return;
  }

  inspectorEmpty.hidden = true;
  inspectorTable.hidden = false;

  const fragment = document.createDocumentFragment();
  for (const entry of filtered) {
    const tr = document.createElement("tr");
    tr.className = `inspector-row row-${entry.status}`;
    tr.tabIndex = 0;
    tr.title = `Click to copy: ${entry.formattedLine}`;

    const tdStatus = document.createElement("td");
    tdStatus.className = "cell-status";
    tdStatus.textContent =
      entry.status === "added" ? "+" : entry.status === "changed" ? "~" : "−";

    const tdKey = document.createElement("td");
    tdKey.className = "cell-key";
    appendDottedKey(tdKey, entry.key);

    const tdVal = document.createElement("td");
    tdVal.className = "cell-value";

    if (entry.status === "added") {
      appendValueOrEmpty(tdVal, entry.newValue, "val-added");
    } else if (entry.status === "removed") {
      appendValueOrEmpty(tdVal, entry.oldValue, "val-removed");
    } else {
      const flow = document.createElement("span");
      flow.className = "val-diff-flow";
      buildChangedValueNodes(flow, entry.oldValue ?? "", entry.newValue ?? "");
      tdVal.appendChild(flow);
    }

    tr.addEventListener("click", () => {
      void copyEntryLine(entry);
    });
    tr.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        void copyEntryLine(entry);
      }
    });

    tr.appendChild(tdStatus);
    tr.appendChild(tdKey);
    tr.appendChild(tdVal);
    fragment.appendChild(tr);
  }

  inspectorTbody.appendChild(fragment);
}

function collectState(): AppState {
  const opts = getDiffOptions();
  return {
    currentPath,
    currentText: currentEditor.value,
    newPath,
    newText: newEditor.value,
    diffText: diffEditor.value,
    includeAdded: opts.includeAdded,
    includeChanged: opts.includeChanged,
    includeRemoved: opts.includeRemoved,
    viewMode,
    theme: themeMode,
  };
}

function scheduleSaveSession(): void {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    invoke("save_session", { state: collectState() }).catch(() => {
      // Ignore background session persistence errors
    });
  }, 300);
}

function scheduleLiveGenerate(): void {
  window.clearTimeout(generateTimer);
  generateTimer = window.setTimeout(() => {
    void runGenerate(true);
  }, 180);
}

async function runGenerate(silent = false, preserveRawText = false): Promise<void> {
  try {
    const result = await invoke<DiffResult>("generate_diff", {
      current: currentEditor.value,
      newProps: newEditor.value,
      options: getDiffOptions(),
    });

    hasComparedOnce = true;
    diffEntries = Array.isArray(result.entries) ? result.entries : [];
    lastCounts = result.counts;

    if (!preserveRawText) {
      diffEditor.value = result.output;
    }
    syncEditorGutter(diffEditor, gutterDiff);

    currentBadge.textContent = String(result.counts.currentTotal);
    newBadge.textContent = String(result.counts.newTotal);
    diffBadge.textContent = String(result.counts.outputTotal);

    countAddedEl.textContent = `+${result.counts.added}`;
    countChangedEl.textContent = `~${result.counts.changed}`;
    countRemovedEl.textContent = `−${result.counts.removed}`;

    setStatus(formatStatusSummary(result.counts), false);
    renderInspector();

    if (!silent) {
      showFeedback(result.counts.outputTotal === 0 ? "No differences" : "Generated");
    }
    scheduleSaveSession();
  } catch (err) {
    setStatus(String(err), true);
  }
}

async function importFile(target: "current" | "new"): Promise<void> {
  try {
    const selected = await open({
      title: target === "current" ? "Open Current Properties File" : "Open New Properties File",
      multiple: false,
      filters: [
        { name: "Properties files", extensions: ["properties", "env", "conf", "cfg", "txt"] },
        { name: "All files", extensions: ["*"] },
      ],
    });

    if (!selected || typeof selected !== "string") return;
    await loadFileIntoTarget(selected, target);
  } catch (err) {
    setStatus(`Open failed: ${String(err)}`, true);
  }
}

async function loadFileIntoTarget(filePath: string, target: "current" | "new"): Promise<void> {
  const content = await invoke<string>("read_properties_file", { path: filePath });
  if (target === "current") {
    currentPath = filePath;
    setPathDisplay(currentPathEl, filePath);
    currentEditor.value = content;
    syncEditorGutter(currentEditor, gutterCurrent);
  } else {
    newPath = filePath;
    setPathDisplay(newPathEl, filePath);
    newEditor.value = content;
    syncEditorGutter(newEditor, gutterNew);
  }
  await runGenerate(true);
}

async function saveDiffFile(): Promise<void> {
  try {
    const targetPath = await save({
      title: "Save Diff Properties As…",
      defaultPath: "diff.properties",
      filters: [{ name: "Properties file", extensions: ["properties"] }],
    });

    if (!targetPath) return;

    await invoke("save_properties_file", {
      path: targetPath,
      content: diffEditor.value,
    });
    showFeedback("Saved");
    setStatus(`Saved ${extractBasename(targetPath)} · ${formatStatusSummary(lastCounts)}`, false);
  } catch (err) {
    setStatus(`Save failed: ${String(err)}`, true);
  }
}

async function copyDiff(): Promise<void> {
  try {
    await navigator.clipboard.writeText(diffEditor.value);
    showFeedback("Copied");
  } catch (err) {
    setStatus(`Copy failed: ${String(err)}`, true);
  }
}

async function swapPanes(): Promise<void> {
  window.clearTimeout(generateTimer);

  const prevCurrentPath = currentPath;
  currentPath = newPath;
  newPath = prevCurrentPath;

  const prevCurrentText = currentEditor.value;
  currentEditor.value = newEditor.value;
  newEditor.value = prevCurrentText;

  setPathDisplay(currentPathEl, currentPath);
  setPathDisplay(newPathEl, newPath);
  syncEditorGutter(currentEditor, gutterCurrent);
  syncEditorGutter(newEditor, gutterNew);

  if (currentEditor.value.trim() || newEditor.value.trim()) {
    await runGenerate(true);
  } else {
    scheduleSaveSession();
  }
  showFeedback("Swapped");
}

function setupPaneSplitters(): void {
  const resetColumns = () => {
    workspaceEl.style.setProperty("--col-1", "1fr");
    workspaceEl.style.setProperty("--col-2", "1fr");
    workspaceEl.style.setProperty("--col-3", "1.24fr");
  };

  const attachSplitter = (splitter: HTMLDivElement, which: 1 | 2) => {
    splitter.addEventListener("dblclick", resetColumns);

    splitter.addEventListener("pointerdown", (downEvent) => {
      if (downEvent.button !== 0) return;
      downEvent.preventDefault();

      const rect1 = paneCurrent.getBoundingClientRect();
      const rect2 = paneNew.getBoundingClientRect();
      const paneDiff = document.getElementById("pane-diff") as HTMLElement;
      const rect3 = paneDiff.getBoundingClientRect();

      const totalWidth = rect1.width + rect2.width + rect3.width;
      if (totalWidth <= 0) return;

      const startX = downEvent.clientX;
      let w1 = rect1.width;
      let w2 = rect2.width;
      let w3 = rect3.width;

      const minPane = 220;
      const minDiff = 260;

      splitter.classList.add("is-dragging");
      document.body.classList.add("is-resizing");
      splitter.setPointerCapture(downEvent.pointerId);

      const onMove = (moveEvent: PointerEvent) => {
        const dx = moveEvent.clientX - startX;
        if (which === 1) {
          const clampedDx = Math.max(minPane - rect1.width, Math.min(rect2.width - minPane, dx));
          w1 = rect1.width + clampedDx;
          w2 = rect2.width - clampedDx;
          w3 = rect3.width;
        } else {
          const clampedDx = Math.max(minPane - rect2.width, Math.min(rect3.width - minDiff, dx));
          w1 = rect1.width;
          w2 = rect2.width + clampedDx;
          w3 = rect3.width - clampedDx;
        }

        workspaceEl.style.setProperty("--col-1", `${w1}fr`);
        workspaceEl.style.setProperty("--col-2", `${w2}fr`);
        workspaceEl.style.setProperty("--col-3", `${w3}fr`);
      };

      const onUp = (upEvent: PointerEvent) => {
        splitter.classList.remove("is-dragging");
        document.body.classList.remove("is-resizing");
        if (splitter.hasPointerCapture(upEvent.pointerId)) {
          splitter.releasePointerCapture(upEvent.pointerId);
        }
        splitter.removeEventListener("pointermove", onMove);
        splitter.removeEventListener("pointerup", onUp);
        splitter.removeEventListener("pointercancel", onUp);
      };

      splitter.addEventListener("pointermove", onMove);
      splitter.addEventListener("pointerup", onUp);
      splitter.addEventListener("pointercancel", onUp);
    });
  };

  attachSplitter(splitter1, 1);
  attachSplitter(splitter2, 2);
}

function setupToolbarRovingFocus(): void {
  if ("focusGroup" in HTMLElement.prototype) return;

  document.querySelectorAll<HTMLElement>('[role="toolbar"]').forEach((bar) => {
    const items = Array.from(bar.querySelectorAll<HTMLButtonElement>("button"));
    if (items.length === 0) return;

    items.forEach((btn, idx) => {
      btn.tabIndex = idx === 0 ? 0 : -1;
    });

    bar.addEventListener("focusin", (event) => {
      const target = event.target as HTMLButtonElement;
      if (items.includes(target)) {
        items.forEach((btn) => {
          btn.tabIndex = btn === target ? 0 : -1;
        });
      }
    });

    bar.addEventListener("keydown", (event) => {
      const current = document.activeElement as HTMLButtonElement;
      const idx = items.indexOf(current);
      if (idx === -1) return;

      const vertical = bar.getAttribute("aria-orientation") === "vertical";
      const rtl = getComputedStyle(bar).direction === "rtl";
      const nextKey = vertical ? "ArrowDown" : rtl ? "ArrowLeft" : "ArrowRight";
      const prevKey = vertical ? "ArrowUp" : rtl ? "ArrowRight" : "ArrowLeft";

      let nextIdx = -1;
      if (event.key === nextKey) {
        nextIdx = (idx + 1) % items.length;
      } else if (event.key === prevKey) {
        nextIdx = (idx - 1 + items.length) % items.length;
      } else if (event.key === "Home") {
        nextIdx = 0;
      } else if (event.key === "End") {
        nextIdx = items.length - 1;
      }

      if (nextIdx !== -1) {
        event.preventDefault();
        items[nextIdx].focus();
      }
    });
  });
}

function setupDragAndDrop(): void {
  const clearHighlights = () => {
    paneCurrent.classList.remove("drag-over");
    paneNew.classList.remove("drag-over");
  };

  const targetAtPosition = (x: number, y: number): "current" | "new" | null => {
    const el = document.elementFromPoint(x, y);
    if (!el) return null;
    if (paneCurrent.contains(el)) return "current";
    if (paneNew.contains(el)) return "new";
    return null;
  };

  getCurrentWebview()
    .onDragDropEvent((event) => {
      if (event.payload.type === "over") {
        clearHighlights();
        const target = targetAtPosition(event.payload.position.x, event.payload.position.y);
        if (target === "current") paneCurrent.classList.add("drag-over");
        if (target === "new") paneNew.classList.add("drag-over");
      } else if (event.payload.type === "drop") {
        clearHighlights();
        const filePath = event.payload.paths[0];
        if (!filePath) return;
        const target =
          targetAtPosition(event.payload.position.x, event.payload.position.y) ?? "current";
        loadFileIntoTarget(filePath, target).catch((err) => {
          setStatus(`Drop failed: ${String(err)}`, true);
        });
      } else {
        clearHighlights();
      }
    })
    .catch(() => {
      // Non-Tauri browser preview environment
    });
}

async function init(): Promise<void> {
  localizeShortcutLabels();
  setupToolbarRovingFocus();
  setupPaneSplitters();

  bindEditorGutter(currentEditor, gutterCurrent);
  bindEditorGutter(newEditor, gutterNew);
  bindEditorGutter(diffEditor, gutterDiff);

  for (const [btn, mode] of [
    [btnThemeSystem, "system"],
    [btnThemeDark, "dark"],
    [btnThemeLight, "light"],
  ] as const) {
    btn.addEventListener("click", () => applyTheme(mode));
  }

  btnViewInspector.addEventListener("click", () => applyViewMode("inspector"));
  btnViewRaw.addEventListener("click", () => applyViewMode("raw"));

  btnImportCurrent.addEventListener("click", () => void importFile("current"));
  btnImportNew.addEventListener("click", () => void importFile("new"));

  btnClearCurrent.addEventListener("click", () => {
    currentPath = "";
    setPathDisplay(currentPathEl, "");
    currentEditor.value = "";
    syncEditorGutter(currentEditor, gutterCurrent);
    void runGenerate(true);
  });

  btnClearNew.addEventListener("click", () => {
    newPath = "";
    setPathDisplay(newPathEl, "");
    newEditor.value = "";
    syncEditorGutter(newEditor, gutterNew);
    void runGenerate(true);
  });

  btnSwap.addEventListener("click", () => void swapPanes());
  btnGenerate.addEventListener("click", () => void runGenerate(false));
  btnCopyDiff.addEventListener("click", () => void copyDiff());
  btnSaveDiff.addEventListener("click", () => void saveDiffFile());

  for (const toggle of [toggleAdded, toggleChanged, toggleRemoved]) {
    toggle.addEventListener("click", () => {
      setPressed(toggle, !isPressed(toggle));
      updateRawModeHint();
      void runGenerate(true);
    });
  }

  currentEditor.addEventListener("input", scheduleLiveGenerate);
  newEditor.addEventListener("input", scheduleLiveGenerate);
  diffEditor.addEventListener("input", scheduleSaveSession);

  diffFilterInput.addEventListener("input", () => {
    renderInspector();
  });

  diffFilterInput.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (diffFilterInput.value) {
        event.preventDefault();
        diffFilterInput.value = "";
        renderInspector();
      } else {
        diffFilterInput.blur();
      }
    }
  });

  btnClearFilter.addEventListener("click", () => {
    diffFilterInput.value = "";
    renderInspector();
    diffFilterInput.focus();
  });

  window.addEventListener("keydown", (event) => {
    const mod = isMac ? event.metaKey : event.ctrlKey;
    if (!mod) return;

    const key = event.key.toLowerCase();
    if (event.key === "Enter") {
      event.preventDefault();
      void runGenerate(false);
    } else if (key === "s") {
      event.preventDefault();
      void saveDiffFile();
    } else if (key === "o") {
      event.preventDefault();
      void importFile(event.shiftKey ? "new" : "current");
    } else if (event.shiftKey && key === "x") {
      event.preventDefault();
      void swapPanes();
    } else if (event.key === "1") {
      event.preventDefault();
      applyViewMode("inspector");
    } else if (event.key === "2") {
      event.preventDefault();
      applyViewMode("raw");
    } else if (key === "f") {
      event.preventDefault();
      if (viewMode !== "inspector") {
        applyViewMode("inspector");
      }
      diffFilterInput.focus();
      diffFilterInput.select();
    }
  });

  window.addEventListener("beforeunload", () => {
    void invoke("save_session", { state: collectState() });
  });

  setupDragAndDrop();
  renderInspector();

  try {
    const state = await invoke<AppState>("load_session");

    const loadedTheme: ThemeMode =
      state.theme === "dark" || state.theme === "light" ? state.theme : "system";
    const loadedView: ViewMode = state.viewMode === "raw" ? "raw" : "inspector";

    applyTheme(loadedTheme, false);
    applyViewMode(loadedView, false);

    currentPath = state.currentPath ?? "";
    newPath = state.newPath ?? "";
    setPathDisplay(currentPathEl, currentPath);
    setPathDisplay(newPathEl, newPath);

    currentEditor.value = state.currentText ?? "";
    newEditor.value = state.newText ?? "";
    diffEditor.value = state.diffText ?? "";

    syncEditorGutter(currentEditor, gutterCurrent);
    syncEditorGutter(newEditor, gutterNew);
    syncEditorGutter(diffEditor, gutterDiff);

    setPressed(toggleAdded, state.includeAdded ?? true);
    setPressed(toggleChanged, state.includeChanged ?? false);
    setPressed(toggleRemoved, state.includeRemoved ?? false);
    updateRawModeHint();

    if (currentEditor.value.trim() || newEditor.value.trim()) {
      await runGenerate(true);
    } else {
      renderInspector();
    }
  } catch (err) {
    setStatus(`Session load failed: ${String(err)}`, true);
  }
}

void init();
