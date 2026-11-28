"use strict";

/*
 * CBZ Editor — all processing happens locally in the browser.
 * JSZip is vendored locally (jszip.min.js) so the app works offline.
 */

/* ------------------------------------------------------------------ *
 * DOM helpers
 * ------------------------------------------------------------------ */

const $ = (id) => document.getElementById(id);

const els = {
  importBtn: $("importBtn"),
  fileInput: $("fileInput"),
  emptyImportBtn: $("emptyImportBtn"),
  prevBtn: $("prevBtn"),
  nextBtn: $("nextBtn"),
  pageCounter: $("pageCounter"),
  cropBtn: $("cropBtn"),
  deletePageBtn: $("deletePageBtn"),
  deleteSelectedBtn: $("deleteSelectedBtn"),
  exportBtn: $("exportBtn"),
  thumbs: $("thumbs"),
  pageCountBadge: $("pageCountBadge"),
  pageInfo: $("pageInfo"),
  emptyState: $("emptyState"),
  previewWrap: $("previewWrap"),
  previewImage: $("previewImage"),
  previewMeta: $("previewMeta"),
  dropOverlay: $("dropOverlay"),
  toasts: $("toasts"),
  statusText: $("statusText"),
  statusBar: document.querySelector(".statusbar"),

  cropPanel: $("cropPanel"),
  cropPageLabel: $("cropPageLabel"),
  cropStage: $("cropStage"),
  cropSurface: $("cropSurface"),
  cropCanvas: $("cropCanvas"),
  cropOverlay: $("cropOverlay"),
  cropSelection: $("cropSelection"),
  cropX: $("cropX"),
  cropY: $("cropY"),
  cropW: $("cropW"),
  cropH: $("cropH"),
  cropResetBtn: $("cropResetBtn"),
  cropCancelBtn: $("cropCancelBtn"),
  cropApplyBtn: $("cropApplyBtn"),

  modal: $("modal"),
  modalCloseBtn: $("modalCloseBtn"),
  modalCancelBtn: $("modalCancelBtn"),
  filenameInput: $("filenameInput"),
  exportHint: $("exportHint"),
  exportProgress: $("exportProgress"),
  overwriteBtn: $("overwriteBtn"),
  overwriteArea: $("overwriteArea"),
  overwriteWarning: $("overwriteWarning"),
  confirmOverwriteBtn: $("confirmOverwriteBtn"),
  fallbackDownloadBtn: $("fallbackDownloadBtn"),
  cancelOverwriteBtn: $("cancelOverwriteBtn"),
  downloadBtn: $("downloadBtn"),

  chapterList: $("chapterList"),
  chapterCountBadge: $("chapterCountBadge"),
  combineBtn: $("combineBtn"),
  joinBtn: $("joinBtn"),
  convertBtn: $("convertBtn"),

  combinePanel: $("combinePanel"),
  combinePageA: $("combinePageA"),
  combinePageB: $("combinePageB"),
  combineDirection: $("combineDirection"),
  combineOrder: $("combineOrder"),
  combineSpacing: $("combineSpacing"),
  combineAlign: $("combineAlign"),
  combineFormat: $("combineFormat"),
  combineQualityField: $("combineQualityField"),
  combineQuality: $("combineQuality"),
  combineQualityValue: $("combineQualityValue"),
  combinePreview: $("combinePreview"),
  combineInfo: $("combineInfo"),
  combineCancelBtn: $("combineCancelBtn"),
  combineSaveBtn: $("combineSaveBtn"),

  joinPanel: $("joinPanel"),
  joinPageA: $("joinPageA"),
  joinPageB: $("joinPageB"),
  joinDirection: $("joinDirection"),
  joinZoom: $("joinZoom"),
  joinZoomValue: $("joinZoomValue"),
  joinOverlap: $("joinOverlap"),
  joinOffsetX: $("joinOffsetX"),
  joinOffsetY: $("joinOffsetY"),
  joinAlign: $("joinAlign"),
  joinFormat: $("joinFormat"),
  joinQualityField: $("joinQualityField"),
  joinQuality: $("joinQuality"),
  joinQualityValue: $("joinQualityValue"),
  joinPreview: $("joinPreview"),
  joinInfo: $("joinInfo"),
  joinResetBtn: $("joinResetBtn"),
  joinCancelBtn: $("joinCancelBtn"),
  joinSaveBtn: $("joinSaveBtn"),

  convertModal: $("convertModal"),
  convertCloseBtn: $("convertCloseBtn"),
  convertCancelBtn: $("convertCancelBtn"),
  convertFormat: $("convertFormat"),
  convertQualityField: $("convertQualityField"),
  convertQuality: $("convertQuality"),
  convertQualityValue: $("convertQualityValue"),
  convertHint: $("convertHint"),
  convertProgress: $("convertProgress"),
  convertPageBtn: $("convertPageBtn"),
  convertChapterBtn: $("convertChapterBtn"),

  exportScope: $("exportScope"),
  outputFormat: $("outputFormat"),
  qualityPreset: $("qualityPreset"),
  customQualityField: $("customQualityField"),
  customQuality: $("customQuality"),
  customQualityValue: $("customQualityValue"),
  resizeEnabled: $("resizeEnabled"),
  resizeControls: $("resizeControls"),
  resizeMode: $("resizeMode"),
  resizePercentField: $("resizePercentField"),
  resizePercent: $("resizePercent"),
  resizeDimensionFields: $("resizeDimensionFields"),
  resizeMaxW: $("resizeMaxW"),
  resizeMaxH: $("resizeMaxH"),
  preserveAspect: $("preserveAspect"),
  originalSize: $("originalSize"),
  estimatedSize: $("estimatedSize"),
  finalSize: $("finalSize"),
  chooseFolderBtn: $("chooseFolderBtn"),
  folderInfo: $("folderInfo"),
  batchProgressWrap: $("batchProgressWrap"),
  batchProgressText: $("batchProgressText"),
  batchProgressBar: $("batchProgressBar"),
  chapterProgress: $("chapterProgress"),
};

/* ------------------------------------------------------------------ *
 * State
 * ------------------------------------------------------------------ */

const SUPPORTED_IMAGE = /\.(jpe?g|png|webp|avif)$/i;
const MIME_BY_EXT = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
};

const FORMATS = [
  { value: "original", label: "Original format", mime: null, ext: "" },
  { value: "jpeg", label: "JPEG", mime: "image/jpeg", ext: ".jpg" },
  { value: "png", label: "PNG", mime: "image/png", ext: ".png" },
  { value: "webp", label: "WebP", mime: "image/webp", ext: ".webp" },
  { value: "avif", label: "AVIF", mime: "image/avif", ext: ".avif" },
];
const QUALITY_PRESETS = {
  original: null,
  high: 0.92,
  balanced: 0.78,
  maximum: 0.6,
  custom: null, // read from the slider
};

const MIN_CROP_PX = 24;
const objectUrls = new Set();
const chapters = [];
const formatSupport = { original: true, jpeg: true, png: true, webp: true, avif: false };

let nextId = 1;
let exporting = false;
let directoryHandle = null;
let activeTool = null; // "combine" or "join" while one of those panels is open
let converting = false;

function makeChapter(file, handle) {
  return {
    id: nextId++,
    file: file || null, // File/Blob of the imported archive
    handle: handle || null, // FileSystemFileHandle, when available
    name: file ? file.name : "",
    pages: [], // { id, name, blob, url, edited }
    current: -1,
    selected: new Set(),
    otherFiles: [],
    outputBase: file ? file.name.replace(/\.(cbz|zip)$/i, "") || "archive" : "archive",
    originalSize: file ? file.size : 0,
    error: null,
    progressText: "",
  };
}

let state = makeChapter(null); // the currently active chapter
let crop = null; // active cropper session
let cropOpening = false;

/* ------------------------------------------------------------------ *
 * General utilities
 * ------------------------------------------------------------------ */

function makeUrl(blob) {
  const url = URL.createObjectURL(blob);
  objectUrls.add(url);
  return url;
}

function releaseUrl(url) {
  if (!url || !objectUrls.has(url)) return;
  URL.revokeObjectURL(url);
  objectUrls.delete(url);
}

function releaseAllUrls() {
  for (const url of objectUrls) URL.revokeObjectURL(url);
  objectUrls.clear();
}

function naturalCompare(a, b) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

function baseName(path) {
  const parts = path.split("/");
  return parts[parts.length - 1] || path;
}

function mimeForName(name) {
  const ext = (name.split(".").pop() || "").toLowerCase();
  return MIME_BY_EXT[ext] || "image/jpeg";
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function setStatus(message, isError = false) {
  els.statusText.textContent = message;
  els.statusBar.classList.toggle("error", isError);
}

function toast(message, kind = "info") {
  const node = document.createElement("div");
  node.className = `toast ${kind}`;
  node.textContent = message;
  els.toasts.appendChild(node);
  setTimeout(() => node.remove(), 6000);
}

function showError(message) {
  setStatus(message, true);
  toast(message, "error");
}

function showSuccess(message) {
  setStatus(message, false);
  toast(message, "success");
}

function sanitizeFilename(value, fallback) {
  let name = (value || "").trim();
  if (!name) name = fallback || "edited.cbz";
  name = name.replace(/[\\/:*?"<>|]+/g, "_").replace(/\s+/g, " ").trim();
  if (!/\.(cbz|zip)$/i.test(name)) name += ".cbz";
  return name;
}

function isTextEntry(target) {
  if (!target) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable === true
  );
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

function formatFromValue(value) {
  return FORMATS.find((f) => f.value === value) || FORMATS[0];
}

function isLossyMime(mime) {
  return mime === "image/jpeg" || mime === "image/webp" || mime === "image/avif";
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("The browser could not encode " + type + "."));
            return;
          }
          // Some browsers silently fall back to PNG for unsupported types.
          if (blob.type && blob.type !== type) {
            reject(new Error(type + " encoding is not supported by this browser."));
            return;
          }
          resolve(blob);
        },
        type,
        quality
      );
    } catch (err) {
      reject(err);
    }
  });
}

// Decode without keeping a full HTMLImageElement graph alive. createImageBitmap
// decodes off the main thread where available and honours EXIF orientation.
async function decodeImage(blob) {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(blob, { imageOrientation: "from-image" });
    } catch (err) {
      // Fall through to the Image element path below.
    }
  }
  const url = makeUrl(blob);
  try {
    return await loadImage(url);
  } finally {
    releaseUrl(url);
  }
}

function disposeImage(image) {
  if (image && typeof image.close === "function") image.close();
}

async function detectFormatSupport() {
  const canvas = document.createElement("canvas");
  canvas.width = 2;
  canvas.height = 2;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#888";
  ctx.fillRect(0, 0, 2, 2);
  for (const format of FORMATS) {
    if (!format.mime) continue;
    try {
      const blob = await canvasToBlob(canvas, format.mime, 0.8);
      formatSupport[format.value] = blob.type === format.mime;
    } catch (err) {
      formatSupport[format.value] = false;
    }
  }
}

function fillFormatSelect(select, includeOriginal = true) {
  select.replaceChildren();
  for (const format of FORMATS) {
    if (!includeOriginal && format.value === "original") continue;
    const option = document.createElement("option");
    option.value = format.value;
    option.textContent = format.label;
    if (format.value === "avif" && !formatSupport.avif) {
      option.disabled = true;
      option.title = "AVIF encoding is not supported by this browser.";
    }
    select.appendChild(option);
  }
}

function releaseChapterUrls(chapter) {
  if (!chapter) return;
  for (const page of chapter.pages) {
    if (page.url) {
      releaseUrl(page.url);
      page.url = null;
    }
  }
}

function ensureChapterUrls(chapter) {
  if (!chapter) return;
  for (const page of chapter.pages) {
    if (!page.url) page.url = makeUrl(page.blob);
  }
}

/* ------------------------------------------------------------------ *
 * Import
 * ------------------------------------------------------------------ */

async function pickFile() {
  if (crop || activeTool || exporting || converting) return;
  if (typeof window.showOpenFilePicker === "function") {
    try {
      const handles = await window.showOpenFilePicker({
        multiple: true,
        types: [
          {
            description: "CBZ / ZIP archives",
            accept: { "application/zip": [".cbz", ".zip"] },
          },
        ],
      });
      let loaded = 0;
      for (const handle of handles) {
        const file = await handle.getFile();
        if (await importArchive(file, handle, { activate: false })) loaded++;
      }
      if (loaded) {
        activateChapter(chapters[chapters.length - 1]);
        showSuccess(`Imported ${loaded} chapter${loaded === 1 ? "" : "s"}.`);
      }
    } catch (err) {
      if (err && err.name !== "AbortError") {
        showError("Could not open the selected files: " + err.message);
      }
    }
  } else {
    els.fileInput.click();
  }
}

async function importArchive(file, handle = null, options = {}) {
  if (!file) return null;
  if (crop) closeCrop();

  try {
    setStatus("Reading " + file.name + "…");

    if (!/\.(cbz|zip)$/i.test(file.name)) {
      throw new Error("Please choose a .cbz or .zip archive.");
    }

    let zip;
    try {
      zip = await JSZip.loadAsync(file);
    } catch (err) {
      throw new Error("The file is not a valid ZIP/CBZ archive (" + err.message + ").");
    }

    const imageEntries = [];
    const otherEntries = [];

    zip.forEach((path, entry) => {
      if (entry.dir || !path || path.includes("__MACOSX") || path.startsWith(".")) return;
      const name = baseName(path);
      if (!name || name.startsWith(".")) return;
      if (SUPPORTED_IMAGE.test(name)) imageEntries.push({ path, name, entry });
      else otherEntries.push({ path, entry });
    });

    imageEntries.sort((a, b) => naturalCompare(a.path, b.path) || naturalCompare(a.name, b.name));

    if (imageEntries.length === 0) {
      throw new Error("No supported images found (JPG, JPEG, PNG, WebP or AVIF).");
    }

    // Build all page blobs before committing anything, so a failed import
    // leaves the current chapter untouched.
    const newPages = [];
    const usedNames = new Set();
    for (const item of imageEntries) {
      // JSZip returns untyped blobs; some browsers refuse to render a blob: URL
      // without an explicit MIME type, so build a typed Blob from the bytes.
      const bytes = await item.entry.async("uint8array");
      const blob = new Blob([bytes], { type: mimeForName(item.name) });
      let name = item.name;
      if (usedNames.has(name.toLowerCase())) {
        const dot = name.lastIndexOf(".");
        const stem = dot > 0 ? name.slice(0, dot) : name;
        const ext = dot > 0 ? name.slice(dot) : "";
        let n = 2;
        while (usedNames.has((stem + "_" + n + ext).toLowerCase())) n++;
        name = stem + "_" + n + ext;
      }
      usedNames.add(name.toLowerCase());
      newPages.push({ id: nextId++, name, blob, url: null, edited: false });
    }

    const newOthers = [];
    for (const item of otherEntries) {
      const bytes = await item.entry.async("uint8array");
      newOthers.push({
        path: item.path,
        blob: new Blob([bytes], { type: "application/octet-stream" }),
      });
    }

    const chapter = makeChapter(file, handle);
    chapter.pages = newPages;
    chapter.otherFiles = newOthers;
    chapter.current = 0;
    chapter.selected = new Set([0]);
    chapters.push(chapter);

    if (options.activate === false) {
      renderChapterList();
    } else {
      activateChapter(chapter);
      showSuccess(
        `Loaded ${newPages.length} page${newPages.length === 1 ? "" : "s"} from ${file.name}.`
      );
    }
    return chapter;
  } catch (err) {
    showError("Could not import archive: " + (err.message || String(err)));
    return null;
  }
}

function activateChapter(chapter) {
  if (!chapter || chapter === state) return;
  if (crop) closeCrop();
  if (activeTool) closeTool();
  releaseChapterUrls(state);
  ensureChapterUrls(chapter);
  state = chapter;
  renderAll();
  renderChapterList();
  setStatus(`Editing ${chapter.name} (${chapter.pages.length} pages).`);
}

function removeChapter(chapter) {
  const index = chapters.indexOf(chapter);
  if (index < 0) return;
  const wasActive = chapter === state;
  releaseChapterUrls(chapter);
  chapters.splice(index, 1);
  if (!chapters.length) {
    state = makeChapter(null);
  } else if (wasActive) {
    state = chapters[Math.min(index, chapters.length - 1)];
    ensureChapterUrls(state);
  }
  renderAll();
  renderChapterList();
  showSuccess(`Removed ${chapter.name} from the queue.`);
}

function renderChapterList() {
  const fragment = document.createDocumentFragment();
  els.chapterCountBadge.textContent = String(chapters.length);

  if (!chapters.length) {
    const p = document.createElement("p");
    p.className = "sidebar-empty";
    p.textContent = "Import one or more CBZ archives to begin.";
    fragment.appendChild(p);
  } else {
    chapters.forEach((chapter) => {
      const item = document.createElement("div");
      item.className = "chapter-item";
      if (chapter === state) item.classList.add("active");
      if (chapter.error) item.classList.add("error");
      item.tabIndex = 0;
      item.setAttribute("role", "button");
      item.setAttribute("aria-label", `Open ${chapter.name}`);

      const cover = document.createElement("div");
      cover.className = "chapter-cover";
      cover.setAttribute("aria-hidden", "true");

      const coverMark = document.createElement("span");
      coverMark.className = "chapter-cover-mark";
      coverMark.textContent = "CBZ";

      const coverPages = document.createElement("span");
      coverPages.className = "chapter-cover-pages";
      coverPages.textContent = chapter.error ? "Error" : `${chapter.pages.length}p`;

      const coverPage = chapter.pages[0];
      if (coverPage && coverPage.blob) {
        if (!coverPage.url) coverPage.url = makeUrl(coverPage.blob);
        const coverImg = document.createElement("img");
        coverImg.src = coverPage.url;
        coverImg.alt = "";
        coverImg.loading = "lazy";
        coverImg.decoding = "async";
        coverImg.draggable = false;
        cover.classList.add("has-cover");
        cover.append(coverImg);
      }

      cover.append(coverMark, coverPages);

      const body = document.createElement("div");
      body.className = "chapter-body";

      const name = document.createElement("span");
      name.className = "chapter-name";
      name.textContent = chapter.name;
      name.title = chapter.name;

      const editedPages = chapter.pages.filter((page) => page.edited).length;
      const meta = document.createElement("span");
      meta.className = "chapter-meta";
      meta.textContent = chapter.error
        ? "Import failed"
        : `${chapter.pages.length} page${chapter.pages.length === 1 ? "" : "s"} · ${
            chapter.file ? formatBytes(chapter.file.size) : "—"
          }${editedPages ? ` · ${editedPages} edited` : ""}`;
      if (chapter.error) meta.title = chapter.error;

      body.append(name, meta);

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "chapter-remove";
      remove.title = "Remove chapter from queue";
      remove.setAttribute("aria-label", `Remove ${chapter.name}`);
      remove.textContent = "×";
      remove.addEventListener("click", (event) => {
        event.stopPropagation();
        removeChapter(chapter);
      });

      item.append(cover, body, remove);
      item.addEventListener("click", () => activateChapter(chapter));
      item.addEventListener("keydown", (event) => {
        if (event.target !== item) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          activateChapter(chapter);
        }
      });
      fragment.appendChild(item);
    });
  }
  els.chapterList.replaceChildren(fragment);
}

/* ------------------------------------------------------------------ *
 * Rendering / navigation
 * ------------------------------------------------------------------ */

function renderAll() {
  renderChapterList();
  renderThumbnails();
  renderPreview();
  updateMeta();
  updateButtons();
}

function renderThumbnails() {
  const fragment = document.createDocumentFragment();

  if (state.pages.length === 0) {
    const p = document.createElement("p");
    p.className = "sidebar-empty";
    p.textContent = "Import a CBZ archive to see its pages.";
    fragment.appendChild(p);
  } else {
    state.pages.forEach((page, index) => {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "thumb";
      if (index === state.current) item.classList.add("active");
      if (state.selected.has(index)) item.classList.add("checked");
      item.title = `${page.name}${page.edited ? " (edited)" : ""}`;

      const img = document.createElement("img");
      img.src = page.url;
      img.alt = `Page ${index + 1}`;
      img.loading = "lazy";
      img.decoding = "async";
      img.draggable = false;

      const num = document.createElement("span");
      num.className = "thumb-num";
      num.textContent = `Page ${index + 1}${page.edited ? " •" : ""}`;

      const check = document.createElement("span");
      check.className = "thumb-check";
      check.textContent = "✓";

      item.setAttribute("aria-pressed", index === state.current ? "true" : "false");
      item.setAttribute("aria-label", `Page ${index + 1}${page.edited ? ", edited" : ""}`);
      item.append(img, num, check);
      item.addEventListener("click", (event) => onThumbClick(event, index));
      fragment.appendChild(item);
    });
  }

  els.thumbs.replaceChildren(fragment);

  // Keep the current page visible while navigating through a long chapter.
  requestAnimationFrame(() => {
    const active = els.thumbs.querySelector(".thumb.active");
    if (active && typeof active.scrollIntoView === "function") {
      active.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  });
}

function onThumbClick(event, index) {
  if (crop || activeTool) return;

  if (event.ctrlKey || event.metaKey) {
    if (state.selected.has(index)) state.selected.delete(index);
    else state.selected.add(index);
    state.current = index;
  } else if (event.shiftKey) {
    const anchor = state.current >= 0 ? state.current : index;
    const from = Math.min(anchor, index);
    const to = Math.max(anchor, index);
    for (let i = from; i <= to; i++) state.selected.add(i);
    state.current = index;
  } else {
    state.current = index;
    state.selected = new Set([index]);
  }

  renderAll();
}

function renderPreview() {
  const hasPages = state.pages.length > 0 && state.current >= 0;

  els.emptyState.classList.toggle("hidden", hasPages);
  els.previewWrap.classList.toggle("hidden", !hasPages);

  if (hasPages) {
    if (els.previewImage.getAttribute("src") !== state.pages[state.current].url) {
      els.previewImage.src = state.pages[state.current].url;
    }
    els.previewImage.alt = `Page ${state.current + 1} preview`;
  } else {
    els.previewImage.removeAttribute("src");
  }
}

function updateMeta() {
  const total = state.pages.length;
  els.pageCountBadge.textContent = String(total);
  els.pageCounter.textContent = total ? `${state.current + 1} / ${total}` : "No pages";
  if (els.previewMeta) {
    const page = state.current >= 0 ? state.pages[state.current] : null;
    els.previewMeta.textContent = page ? page.name : "No page selected";
    els.previewMeta.title = page ? page.name : "";
  }
  updatePageInfo();
}

function updatePageInfo() {
  if (!els.pageInfo) return;
  const fragment = document.createDocumentFragment();
  const page = state.current >= 0 ? state.pages[state.current] : null;
  const rows = [];
  if (!page) {
    rows.push(["Page", "No page selected"]);
  } else {
    const preview = els.previewImage;
    const width = preview && preview.naturalWidth ? preview.naturalWidth : "—";
    const height = preview && preview.naturalHeight ? preview.naturalHeight : "—";
    rows.push(
      ["Page", `${state.current + 1} / ${state.pages.length}`],
      ["File", page.name],
      ["Size", formatBytes(page.blob.size)],
      ["Dimensions", `${width} × ${height}`],
      ["Edited", page.edited ? "Yes" : "No"],
      ["Selected", `${state.selected.size} page${state.selected.size === 1 ? "" : "s"}`]
    );
  }
  for (const [label, value] of rows) {
    const wrapper = document.createElement("div");
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = String(value);
    wrapper.append(dt, dd);
    fragment.appendChild(wrapper);
  }
  els.pageInfo.replaceChildren(fragment);
}

function updateButtons() {
  const hasPages = state.pages.length > 0;
  const busy = Boolean(crop) || Boolean(activeTool) || exporting || converting;

  els.importBtn.disabled = busy;
  els.prevBtn.disabled = busy || !hasPages || state.current <= 0;
  els.nextBtn.disabled = busy || !hasPages || state.current >= state.pages.length - 1;
  els.cropBtn.disabled = busy || !hasPages;
  els.combineBtn.disabled = busy || state.pages.length < 2;
  els.joinBtn.disabled = busy || state.pages.length < 2;
  els.convertBtn.disabled = busy || !hasPages;
  els.deletePageBtn.disabled = busy || !hasPages;
  els.deleteSelectedBtn.disabled = busy || state.selected.size === 0;
  els.exportBtn.disabled = busy || !hasPages;
  els.emptyImportBtn.disabled = busy;
}

function goTo(index) {
  if (crop || activeTool || !state.pages.length) return;
  state.current = clamp(index, 0, state.pages.length - 1);
  state.selected = new Set([state.current]);
  renderAll();
}

function goPrev() {
  if (state.current > 0) goTo(state.current - 1);
}

function goNext() {
  if (state.current < state.pages.length - 1) goTo(state.current + 1);
}

/* ------------------------------------------------------------------ *
 * Page deletion
 * ------------------------------------------------------------------ */

function removePages(indices) {
  const toRemove = new Set(indices);
  if (toRemove.size === 0) return;

  const deletedBeforeOrAt = [...toRemove].filter((i) => i <= state.current).length;
  const remaining = [];

  state.pages.forEach((page, index) => {
    if (toRemove.has(index)) releaseUrl(page.url);
    else remaining.push(page);
  });

  state.pages = remaining;
  state.selected.clear();

  if (remaining.length === 0) {
    state.current = -1;
  } else {
    state.current = clamp(state.current - deletedBeforeOrAt, 0, remaining.length - 1);
  }

  renderAll();
}

function deleteCurrent() {
  if (crop || activeTool || state.current < 0) return;
  removePages([state.current]);
  setStatus("Page deleted. The original archive is unchanged until export.");
}

function deleteSelectedPages() {
  if (crop || activeTool) return;
  const indices = [...state.selected].sort((a, b) => a - b);
  if (indices.length === 0) return;

  if (indices.length === 1) {
    removePages(indices);
    setStatus("Page deleted. The original archive is unchanged until export.");
    return;
  }

  const confirmed = window.confirm(
    `Delete ${indices.length} selected pages?\n\nThe original archive will not be changed until you export.`
  );
  if (!confirmed) return;

  removePages(indices);
  showSuccess(`Deleted ${indices.length} pages.`);
}

/* ------------------------------------------------------------------ *
 * Cropper
 * ------------------------------------------------------------------ */

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("The page image could not be decoded."));
    img.src = url;
  });
}

async function openCrop() {
  if (crop || cropOpening || state.current < 0) return;
  const page = state.pages[state.current];
  if (!page) return;

  cropOpening = true;
  let img;
  try {
    img = await loadImage(page.url);
  } catch (err) {
    showError(err.message);
    cropOpening = false;
    return;
  }

  crop = {
    pageId: page.id,
    img,
    scale: 1,
    displayW: 0,
    displayH: 0,
    rect: { x: 0, y: 0, w: 0, h: 0 },
    drag: null,
  };

  els.emptyState.classList.add("hidden");
  els.previewWrap.classList.add("hidden");
  els.cropPageLabel.textContent = `— ${page.name}`;
  els.cropPanel.classList.remove("hidden");
  if (typeof setWorkspace === "function") setWorkspace("editor");
  updateButtons();

  try {
    layoutCrop();
    cropOpening = false;
    setStatus("Crop mode: drag the selection or enter pixel values.");
  } catch (err) {
    crop = null;
    cropOpening = false;
    els.cropPanel.classList.add("hidden");
    renderPreview();
    updateButtons();
    showError("Could not open the cropper: " + (err.message || String(err)));
  }
}

function layoutCrop() {
  if (!crop) return;

  // Remember exact values if this is a re-layout (e.g. window resize).
  let natural = null;
  if (crop.displayW > 0) {
    natural = {
      x: crop.rect.x / crop.scale,
      y: crop.rect.y / crop.scale,
      w: crop.rect.w / crop.scale,
      h: crop.rect.h / crop.scale,
    };
  }

  const stage = els.cropStage;
  const availW = Math.max(160, stage.clientWidth - 20);
  const availH = Math.max(160, stage.clientHeight - 20);
  const scale = Math.min(availW / crop.img.naturalWidth, availH / crop.img.naturalHeight);

  const dw = Math.max(1, Math.round(crop.img.naturalWidth * scale));
  const dh = Math.max(1, Math.round(crop.img.naturalHeight * scale));

  crop.scale = scale;
  crop.displayW = dw;
  crop.displayH = dh;

  els.cropSurface.style.width = dw + "px";
  els.cropSurface.style.height = dh + "px";

  const dpr = window.devicePixelRatio || 1;
  els.cropCanvas.width = Math.round(dw * dpr);
  els.cropCanvas.height = Math.round(dh * dpr);
  const ctx = els.cropCanvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.clearRect(0, 0, dw, dh);
  ctx.drawImage(crop.img, 0, 0, dw, dh);

  if (natural) {
    crop.rect = {
      x: clamp(natural.x * scale, 0, dw - 1),
      y: clamp(natural.y * scale, 0, dh - 1),
      w: clamp(natural.w * scale, MIN_CROP_PX, dw),
      h: clamp(natural.h * scale, MIN_CROP_PX, dh),
    };
    crop.rect.x = clamp(crop.rect.x, 0, dw - crop.rect.w);
    crop.rect.y = clamp(crop.rect.y, 0, dh - crop.rect.h);
  } else {
    crop.rect = {
      x: Math.round(dw * 0.1),
      y: Math.round(dh * 0.1),
      w: Math.round(dw * 0.8),
      h: Math.round(dh * 0.8),
    };
  }

  drawCropSelection();
  syncCropInputs();
}

function drawCropSelection() {
  if (!crop) return;
  const r = crop.rect;
  els.cropSelection.style.left = r.x + "px";
  els.cropSelection.style.top = r.y + "px";
  els.cropSelection.style.width = r.w + "px";
  els.cropSelection.style.height = r.h + "px";
}

function syncCropInputs(skipElement = null) {
  if (!crop) return;
  const values = {
    x: Math.round(crop.rect.x / crop.scale),
    y: Math.round(crop.rect.y / crop.scale),
    w: Math.round(crop.rect.w / crop.scale),
    h: Math.round(crop.rect.h / crop.scale),
  };
  for (const key of ["x", "y", "w", "h"]) {
    const input = els["crop" + key.toUpperCase()];
    if (input !== skipElement || document.activeElement !== input) {
      input.value = String(clamp(values[key], key === "w" || key === "h" ? 1 : 0, 100000));
    }
  }
}

function surfacePoint(event) {
  const box = els.cropSurface.getBoundingClientRect();
  return { x: event.clientX - box.left, y: event.clientY - box.top };
}

function onCropPointerDown(event) {
  if (!crop || event.button !== 0) return;
  event.preventDefault();

  const handle = event.target instanceof Element ? event.target.dataset.handle : null;
  const mode = handle || (event.target === els.cropSelection ? "move" : "new");
  const point = surfacePoint(event);

  crop.drag = {
    mode,
    startX: point.x,
    startY: point.y,
    clientX: event.clientX,
    clientY: event.clientY,
    original: { ...crop.rect },
  };

  if (mode === "new") {
    crop.rect = { x: point.x, y: point.y, w: 1, h: 1 };
    drawCropSelection();
  }

  els.cropSurface.setPointerCapture(event.pointerId);
}

function onCropPointerMove(event) {
  if (!crop || !crop.drag) return;
  event.preventDefault();

  const drag = crop.drag;
  const point = surfacePoint(event);
  const dx = event.clientX - drag.clientX;
  const dy = event.clientY - drag.clientY;
  const { displayW: W, displayH: H } = crop;

  if (drag.mode === "move") {
    const o = drag.original;
    crop.rect.x = clamp(o.x + dx, 0, W - o.w);
    crop.rect.y = clamp(o.y + dy, 0, H - o.h);
    crop.rect.w = o.w;
    crop.rect.h = o.h;
  } else if (drag.mode === "new") {
    const x1 = clamp(drag.startX, 0, W);
    const y1 = clamp(drag.startY, 0, H);
    const x2 = clamp(point.x, 0, W);
    const y2 = clamp(point.y, 0, H);
    crop.rect = {
      x: Math.min(x1, x2),
      y: Math.min(y1, y2),
      w: Math.max(MIN_CROP_PX, Math.abs(x2 - x1)),
      h: Math.max(MIN_CROP_PX, Math.abs(y2 - y1)),
    };
    crop.rect.x = clamp(crop.rect.x, 0, W - crop.rect.w);
    crop.rect.y = clamp(crop.rect.y, 0, H - crop.rect.h);
  } else {
    const o = drag.original;
    let left = o.x;
    let top = o.y;
    let right = o.x + o.w;
    let bottom = o.y + o.h;

    if (drag.mode.includes("w")) left = clamp(o.x + dx, 0, right - MIN_CROP_PX);
    if (drag.mode.includes("e")) right = clamp(o.x + o.w + dx, left + MIN_CROP_PX, W);
    if (drag.mode.includes("n")) top = clamp(o.y + dy, 0, bottom - MIN_CROP_PX);
    if (drag.mode.includes("s")) bottom = clamp(o.y + o.h + dy, top + MIN_CROP_PX, H);

    crop.rect = { x: left, y: top, w: right - left, h: bottom - top };
  }

  drawCropSelection();
  syncCropInputs();
}

function onCropPointerUp(event) {
  if (!crop || !crop.drag) return;
  crop.drag = null;
  if (els.cropSurface.hasPointerCapture(event.pointerId)) {
    els.cropSurface.releasePointerCapture(event.pointerId);
  }
  syncCropInputs();
}

function onCropInput(event) {
  if (!crop) return;
  const input = event.currentTarget;
  const key = input === els.cropX ? "x" : input === els.cropY ? "y" : input === els.cropW ? "w" : "h";
  const value = Number(input.value);
  if (!Number.isFinite(value)) return;

  const naturalW = crop.img.naturalWidth;
  const naturalH = crop.img.naturalHeight;

  let x = crop.rect.x / crop.scale;
  let y = crop.rect.y / crop.scale;
  let w = crop.rect.w / crop.scale;
  let h = crop.rect.h / crop.scale;

  if (key === "x") x = clamp(value, 0, naturalW - w);
  else if (key === "y") y = clamp(value, 0, naturalH - h);
  else if (key === "w") w = clamp(value, 1, naturalW - x);
  else if (key === "h") h = clamp(value, 1, naturalH - y);

  crop.rect = {
    x: x * crop.scale,
    y: y * crop.scale,
    w: Math.max(1, w * crop.scale),
    h: Math.max(1, h * crop.scale),
  };

  drawCropSelection();
  syncCropInputs(input);
}

function resetCrop() {
  if (!crop) return;
  crop.rect = { x: 0, y: 0, w: crop.displayW, h: crop.displayH };
  drawCropSelection();
  syncCropInputs();
}

function closeCrop() {
  if (!crop) return;
  crop = null;
  els.cropPanel.classList.add("hidden");
  renderPreview();
  updateButtons();
  setStatus("Crop cancelled.");
}

function applyCrop() {
  if (!crop) return;

  const page = state.pages.find((p) => p.id === crop.pageId);
  if (!page) {
    closeCrop();
    showError("The page is no longer available.");
    return;
  }

  const naturalW = crop.img.naturalWidth;
  const naturalH = crop.img.naturalHeight;
  const x = clamp(Math.round(crop.rect.x / crop.scale), 0, naturalW - 1);
  const y = clamp(Math.round(crop.rect.y / crop.scale), 0, naturalH - 1);
  const w = clamp(Math.round(crop.rect.w / crop.scale), 1, naturalW - x);
  const h = clamp(Math.round(crop.rect.h / crop.scale), 1, naturalH - y);

  let output;
  try {
    output = document.createElement("canvas");
    output.width = w;
    output.height = h;
    const ctx = output.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(crop.img, x, y, w, h, 0, 0, w, h);
  } catch (err) {
    showError("Crop failed: the image may be too large (" + err.message + ").");
    return;
  }

  const type = mimeForName(page.name);
  const quality = type === "image/png" ? undefined : 0.92;
  const pageId = page.id;

  els.cropApplyBtn.disabled = true;
  setStatus("Encoding cropped image…");

  // HTMLCanvasElement.toBlob is asynchronous.
  const finish = (blob) => {
    els.cropApplyBtn.disabled = false;
    if (!blob) {
      showError("Crop failed: the browser could not encode the image.");
      return;
    }
    const currentPage = state.pages.find((p) => p.id === pageId);
    if (!currentPage) {
      if (crop && crop.pageId === pageId) closeCrop();
      showError("The page is no longer available.");
      return;
    }
    releaseUrl(currentPage.url);
    currentPage.blob = blob;
    currentPage.url = makeUrl(blob);
    currentPage.edited = true;
    if (crop && crop.pageId === pageId) {
      crop = null;
      els.cropPanel.classList.add("hidden");
    }
    renderAll();
    showSuccess(`Crop applied to page ${state.pages.findIndex((p) => p.id === pageId) + 1}.`);
  };

  try {
    output.toBlob(finish, type, quality);
  } catch (err) {
    finish(null);
    showError("Crop failed: " + (err.message || String(err)));
  }
}

/* ------------------------------------------------------------------ *
 * Image processing (compression / resizing / conversion)
 * ------------------------------------------------------------------ */

const PASSTHROUGH_SETTINGS = {
  format: "original",
  mime: null,
  ext: "",
  quality: null,
  resizeEnabled: false,
};

function needsProcessing(page, settings) {
  return (
    settings.format !== "original" ||
    settings.quality !== null ||
    settings.resizeEnabled
  );
}

function targetDimensions(width, height, settings) {
  if (!settings.resizeEnabled) return { width, height };
  if (settings.resizeMode === "percent") {
    const factor = clamp(settings.percent, 1, 100) / 100;
    return {
      width: Math.max(1, Math.round(width * factor)),
      height: Math.max(1, Math.round(height * factor)),
    };
  }
  const maxW = Math.max(1, settings.maxW);
  const maxH = Math.max(1, settings.maxH);
  if (settings.preserveAspect) {
    const scale = Math.min(1, maxW / width, maxH / height);
    return {
      width: Math.max(1, Math.round(width * scale)),
      height: Math.max(1, Math.round(height * scale)),
    };
  }
  return { width: maxW, height: maxH };
}

function processedName(page, settings, usedNames) {
  if (settings.format === "original") return page.name;
  const dot = page.name.lastIndexOf(".");
  const stem = dot > 0 ? page.name.slice(0, dot) : page.name;
  let name = stem + formatFromValue(settings.format).ext;
  if (usedNames.has(name.toLowerCase())) {
    let n = 2;
    while (usedNames.has(`${stem}_${n}${formatFromValue(settings.format).ext}`.toLowerCase())) n++;
    name = `${stem}_${n}${formatFromValue(settings.format).ext}`;
  }
  usedNames.add(name.toLowerCase());
  return name;
}

async function processPage(page, settings, usedNames) {
  if (!needsProcessing(page, settings)) {
    return { name: page.name, blob: page.blob };
  }

  const format = formatFromValue(settings.format);
  const mime = format.mime || mimeForName(page.name);
  if (!formatSupport[settings.format] && settings.format !== "original") {
    throw new Error(`${format.label} is not supported by this browser.`);
  }

  const image = await decodeImage(page.blob);
  try {
    const sourceW = image.width || image.naturalWidth;
    const sourceH = image.height || image.naturalHeight;
    if (!sourceW || !sourceH) throw new Error("The image could not be decoded.");

    const { width, height } = targetDimensions(sourceW, sourceH, settings);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, width, height);

    const quality = settings.quality === null ? 0.92 : settings.quality;
    const blob = await canvasToBlob(
      canvas,
      mime,
      isLossyMime(mime) ? clamp(quality, 0.1, 1) : undefined
    );
    return { name: processedName(page, settings, usedNames), blob };
  } finally {
    disposeImage(image);
  }
}

function readExportSettings() {
  const preset = els.qualityPreset.value;
  let quality = QUALITY_PRESETS[preset];
  if (preset === "custom") quality = clamp(Number(els.customQuality.value) / 100, 0.1, 1);

  const formatInfo = formatFromValue(els.outputFormat.value);
  const format = formatInfo.value;
  if (!formatSupport[format]) {
    throw new Error(`${formatInfo.label} is not supported by this browser.`);
  }

  const resizeEnabled = els.resizeEnabled.checked;
  const maxW = Number(els.resizeMaxW.value);
  const maxH = Number(els.resizeMaxH.value);
  if (resizeEnabled && els.resizeMode.value === "dimensions" && (!maxW || !maxH)) {
    throw new Error("Enter valid maximum width and height values.");
  }

  return {
    format,
    mime: formatInfo.mime,
    ext: formatInfo.ext,
    quality,
    resizeEnabled,
    resizeMode: els.resizeMode.value,
    percent: clamp(Number(els.resizePercent.value) || 100, 1, 100),
    maxW: maxW > 0 ? maxW : 1600,
    maxH: maxH > 0 ? maxH : 1600,
    preserveAspect: els.preserveAspect.checked,
  };
}

async function buildArchive(chapter = state, settings = PASSTHROUGH_SETTINGS, onProgress = null) {
  const zip = new JSZip();
  const usedNames = new Set();
  const pages = chapter.pages;

  // Pages are decoded and encoded one at a time; only encoded blobs are kept.
  for (let i = 0; i < pages.length; i++) {
    const result = await processPage(pages[i], settings, usedNames);
    zip.file(result.name, result.blob, { binary: true, compression: "STORE" });
    if (onProgress) {
      await onProgress(i + 1, pages.length, chapter);
    } else {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  for (const other of chapter.otherFiles) {
    zip.file(other.path, other.blob, { binary: true, compression: "STORE" });
  }

  return zip.generateAsync({ type: "blob", compression: "STORE", streamFiles: true });
}

async function estimateExportSize(chapter, settings) {
  if (!chapter || !chapter.pages.length) return null;
  const sample = chapter.pages.slice(0, 3);
  const used = new Set();
  let original = 0;
  let processed = 0;
  for (const page of sample) {
    try {
      const result = await processPage(page, settings, used);
      original += page.blob.size;
      processed += result.blob.size;
    } catch (err) {
      return null;
    }
  }
  if (!original) return null;
  const ratio = processed / original;
  const totalPagesSize = chapter.pages.reduce((sum, page) => sum + page.blob.size, 0);
  const othersSize = chapter.otherFiles.reduce((sum, other) => sum + other.blob.size, 0);
  return Math.round(totalPagesSize * ratio) + othersSize;
}

/* ------------------------------------------------------------------ *
 * Export
 * ------------------------------------------------------------------ */

let estimateToken = 0;

function getExportChapters() {
  const selected =
    window.batchSelected && window.batchSelected.size
      ? chapters.filter((chapter) => window.batchSelected.has(chapter.id))
      : null;
  if (els.exportScope.value === "all") return selected || chapters.slice();
  if (document.body.dataset.workspace === "batch" && selected) return selected;
  return [state];
}

function resetProgress() {
  els.batchProgressWrap.classList.add("hidden");
  els.batchProgressBar.style.width = "0%";
  els.chapterProgress.replaceChildren();
}

function startBatchProgress(list) {
  els.chapterProgress.replaceChildren();
  for (const chapter of list) {
    const row = document.createElement("div");
    row.className = "chapter-progress-row";
    row.dataset.chapterId = String(chapter.id);
    const name = document.createElement("span");
    name.textContent = chapter.name;
    const status = document.createElement("span");
    status.textContent = "Queued";
    row.append(name, status);
    els.chapterProgress.appendChild(row);
  }
  els.batchProgressWrap.classList.remove("hidden");
  els.batchProgressBar.style.width = "0%";
}

function setChapterProgress(chapter, text, kind = "") {
  const row = els.chapterProgress.querySelector(
    `[data-chapter-id="${chapter.id}"]`
  );
  if (!row) return;
  row.className = "chapter-progress-row" + (kind ? " " + kind : "");
  row.lastElementChild.textContent = text;
}

function updateSizeInfo() {
  const list = getExportChapters();
  const original = list.reduce((sum, chapter) => sum + (chapter.file ? chapter.file.size : 0), 0);
  els.originalSize.textContent = formatBytes(original);
  els.finalSize.textContent = "—";

  let settings;
  try {
    settings = readExportSettings();
  } catch (err) {
    els.estimatedSize.textContent = "—";
    return;
  }
  const token = ++estimateToken;
  estimateExportSize(list[0] || state, settings).then((estimate) => {
    if (token !== estimateToken) return;
    if (estimate === null) {
      els.estimatedSize.textContent = "—";
      return;
    }
    const reduction = original ? Math.round((1 - estimate / original) * 100) : 0;
    let note = "";
    if (reduction >= 2) note = ` (~${reduction}% smaller)`;
    else if (reduction <= -2) note = ` (~${Math.abs(reduction)}% larger)`;
    else if (original) note = " (about the same)";
    els.estimatedSize.textContent = `~ ${formatBytes(estimate)}` + note;
  });
}

function updateExportHint() {
  const list = getExportChapters();
  const pages = list.reduce((sum, chapter) => sum + chapter.pages.length, 0);
  els.exportHint.textContent =
    `${list.length} chapter${list.length === 1 ? "" : "s"}, ${pages} image page` +
    `${pages === 1 ? "" : "s"}. Non-image files (for example ComicInfo.xml) are preserved.`;
  updateSizeInfo();
}

function openExportModal() {
  if (crop || activeTool) return;
  if (!state.pages.length) {
    showError("Import a chapter before exporting.");
    return;
  }
  els.filenameInput.value = state.outputBase + "-edited.cbz";
  els.exportScope.value = "active";
  els.customQualityField.classList.toggle("hidden", els.qualityPreset.value !== "custom");
  els.resizeControls.classList.toggle("hidden", !els.resizeEnabled.checked);
  els.resizePercentField.classList.toggle("hidden", els.resizeMode.value === "dimensions");
  els.resizeDimensionFields.classList.toggle("hidden", els.resizeMode.value !== "dimensions");
  els.overwriteArea.classList.add("hidden");
  els.overwriteBtn.disabled = false;
  resetProgress();
  updateExportHint();
  if (typeof setWorkspace === "function") setWorkspace("export");
  if (typeof updateCompressionPreview === "function") updateCompressionPreview();
  els.filenameInput.focus();
  els.filenameInput.select();
}

function closeModal() {
  if (exporting) return;
  if (els.modal) els.modal.classList.add("hidden");
  els.overwriteArea.classList.add("hidden");
  els.overwriteBtn.disabled = false;
  if (typeof setWorkspace === "function") setWorkspace("library");
}

function closeModalAllowBusy() {
  els.modal.classList.add("hidden");
  els.overwriteArea.classList.add("hidden");
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function chooseFolder(startIn) {
  if (typeof window.showDirectoryPicker !== "function") {
    showError(
      "Choosing an output folder is not supported in this browser. " +
        "Files will be downloaded normally instead."
    );
    return false;
  }
  try {
    directoryHandle = await window.showDirectoryPicker(startIn ? { startIn } : {});
    let permission = "granted";
    if (typeof directoryHandle.queryPermission === "function") {
      permission = await directoryHandle.queryPermission({ mode: "readwrite" });
      if (permission !== "granted" && typeof directoryHandle.requestPermission === "function") {
        permission = await directoryHandle.requestPermission({ mode: "readwrite" });
      }
    }
    if (permission !== "granted") {
      directoryHandle = null;
      showError("Folder write permission was not granted.");
      return false;
    }
    els.folderInfo.textContent = `Output folder: ${directoryHandle.name}`;
    els.folderInfo.classList.remove("hidden");
    showSuccess(`Output folder set to ${directoryHandle.name}.`);
    return true;
  } catch (err) {
    if (err && err.name !== "AbortError") {
      showError("Could not choose an output folder: " + err.message);
    }
    return false;
  }
}

async function writeToFolder(filename, blob) {
  const handle = await directoryHandle.getFileHandle(
    sanitizeFilename(filename, "chapter.cbz"),
    { create: true }
  );
  const writable = await handle.createWritable();
  try {
    await writable.write(blob);
  } finally {
    await writable.close();
  }
}

function setExportBusy(busy) {
  exporting = busy;
  els.exportProgress.classList.toggle("hidden", !busy);
  els.downloadBtn.disabled = busy;
  els.overwriteBtn.disabled = busy;
  els.chooseFolderBtn.disabled = busy;
  els.modalCancelBtn.disabled = busy;
  els.modalCloseBtn.disabled = busy;
  els.confirmOverwriteBtn.disabled = busy;
  els.fallbackDownloadBtn.disabled = busy;
  els.cancelOverwriteBtn.disabled = busy;
  els.filenameInput.disabled = busy;
  els.exportScope.disabled = busy;
  updateButtons();
}

async function doDownload() {
  if (!state.pages.length || exporting) return;

  let settings;
  try {
    settings = readExportSettings();
  } catch (err) {
    showError("Export settings error: " + err.message);
    return;
  }

  const list = getExportChapters();
  const filename = sanitizeFilename(
    els.filenameInput.value,
    state.outputBase + "-edited.cbz"
  );

  setExportBusy(true);
  startBatchProgress(list);
  let successes = 0;
  let failures = 0;

  try {
    for (let i = 0; i < list.length; i++) {
      const chapter = list[i];
      setChapterProgress(chapter, "Processing…");
      setStatus(`Exporting ${chapter.name}…`);
      try {
        const blob = await buildArchive(chapter, settings, (done, total) => {
          setChapterProgress(chapter, `${done}/${total} pages`);
          els.batchProgressText.textContent =
            `Chapter ${i + 1} of ${list.length}: ${chapter.name} — ${done}/${total} pages`;
        });
        const nameBase = filename.replace(/\.(cbz|zip)$/i, "") || "export";
        const outputName =
          list.length === 1
            ? filename
            : sanitizeFilename(`${nameBase}_${chapter.outputBase}.cbz`, "chapter.cbz");
        if (directoryHandle) await writeToFolder(outputName, blob);
        else triggerDownload(blob, outputName);
        setChapterProgress(
          chapter,
          `${directoryHandle ? "Saved" : "Downloaded"} ${formatBytes(blob.size)}`,
          "done"
        );
        if (chapter === state || list.length === 1) {
          els.finalSize.textContent = formatBytes(blob.size);
        }
        successes++;
      } catch (err) {
        chapter.error = err.message;
        setChapterProgress(chapter, "Failed: " + err.message, "error");
        failures++;
        renderChapterList();
      }
      els.batchProgressBar.style.width =
        Math.round(((i + 1) / list.length) * 100) + "%";
    }

    closeModalAllowBusy();
    if (failures) showError(`Exported ${successes} chapter(s); ${failures} failed.`);
    else showSuccess(`Exported ${successes} chapter${successes === 1 ? "" : "s"}.`);
  } finally {
    setExportBusy(false);
  }
}

function showOverwriteOptions() {
  els.overwriteArea.classList.remove("hidden");
  els.overwriteBtn.disabled = true;

  const list = getExportChapters();
  const canWrite =
    list.every((chapter) => chapter.handle) ||
    typeof window.showSaveFilePicker === "function";

  els.overwriteWarning.replaceChildren();
  if (list.length > 1) {
    els.overwriteWarning.append(
      document.createTextNode(
        `This will permanently replace ${list.length} original archives on your device. ` +
          `A separate confirmation will follow. This cannot be undone.`
      )
    );
  } else if (canWrite) {
    els.overwriteWarning.append(
      document.createTextNode("This will permanently replace "),
      Object.assign(document.createElement("strong"), { textContent: list[0].name }),
      document.createTextNode(" on your device. This cannot be undone.")
    );
  } else {
    els.overwriteWarning.textContent =
      "Direct overwriting is not supported in this browser or context. " +
      "Download the edited CBZ using the original filename and replace the file manually. " +
      "Your original is left untouched.";
  }
  els.confirmOverwriteBtn.classList.toggle("hidden", !canWrite);
  els.fallbackDownloadBtn.classList.toggle("hidden", canWrite);
}

async function ensureWritePermission(handle) {
  if (typeof handle.queryPermission !== "function") return true;
  let permission = await handle.queryPermission({ mode: "readwrite" });
  if (permission !== "granted" && typeof handle.requestPermission === "function") {
    permission = await handle.requestPermission({ mode: "readwrite" });
  }
  return permission === "granted";
}

async function doOverwrite() {
  if (!state.pages.length || exporting) return;
  const list = getExportChapters();

  if (
    list.length > 1 &&
    !window.confirm(
      `Permanently overwrite these ${list.length} original archives?\n\n` +
        list.map((chapter) => chapter.name).join("\n") +
        "\n\nThis cannot be undone."
    )
  ) {
    setStatus("Overwrite cancelled.");
    return;
  }

  let settings;
  try {
    settings = readExportSettings();
  } catch (err) {
    showError("Export settings error: " + err.message);
    return;
  }

  setExportBusy(true);
  startBatchProgress(list);
  let successes = 0;
  let failures = 0;

  try {
    for (let i = 0; i < list.length; i++) {
      const chapter = list[i];
      setChapterProgress(chapter, "Preparing…");
      let handle = chapter.handle;

      // A picker must be opened directly from a user gesture; if the browser
      // refuses after earlier awaits, record the error and continue the batch.
      if (!handle && typeof window.showSaveFilePicker === "function") {
        try {
          handle = await window.showSaveFilePicker({
            suggestedName: chapter.name,
            types: [
              { description: "CBZ archive", accept: { "application/zip": [".cbz", ".zip"] } },
            ],
          });
        } catch (err) {
          if (err && err.name === "AbortError") {
            setChapterProgress(chapter, "Cancelled", "error");
          } else {
            setChapterProgress(chapter, "No file selected", "error");
          }
          failures++;
          continue;
        }
      }

      if (!handle || typeof handle.createWritable !== "function") {
        setChapterProgress(chapter, "Overwrite unsupported", "error");
        failures++;
        continue;
      }

      try {
        if (!(await ensureWritePermission(handle))) {
          setChapterProgress(chapter, "Permission denied", "error");
          failures++;
          continue;
        }

        setChapterProgress(chapter, "Processing…");
        setStatus(`Building replacement for ${chapter.name}…`);
        const blob = await buildArchive(chapter, settings, (done, total) => {
          setChapterProgress(chapter, `${done}/${total} pages`);
        });
        setStatus(`Writing ${chapter.name}…`);

        try {
          const writable = await handle.createWritable();
          await writable.write(blob);
          await writable.close();
        } catch (err) {
          try {
            const restore = await handle.createWritable();
            await restore.write(chapter.file);
            await restore.close();
            throw new Error("Write failed; original restored. " + err.message);
          } catch (restoreErr) {
            throw new Error(
              "Write failed and original could not be restored. " + restoreErr.message
            );
          }
        }

        const savedName = chapter.name;
        try {
          chapter.file = new File([blob], savedName, { type: "application/zip" });
        } catch (err) {
          chapter.file = blob;
        }
        chapter.handle = handle;
        chapter.error = null;
        if (chapter === state) {
          els.finalSize.textContent = formatBytes(blob.size);
        }
        setChapterProgress(chapter, `Updated ${formatBytes(blob.size)}`, "done");
        successes++;
      } catch (err) {
        chapter.error = err.message;
        setChapterProgress(chapter, "Failed: " + err.message, "error");
        failures++;
        renderChapterList();
      }
      els.batchProgressBar.style.width =
        Math.round(((i + 1) / list.length) * 100) + "%";
    }

    closeModalAllowBusy();
    if (failures) showError(`Updated ${successes} chapter(s); ${failures} failed.`);
    else showSuccess(`Updated ${successes} original archive${successes === 1 ? "" : "s"}.`);
  } finally {
    setExportBusy(false);
  }
}

/* ------------------------------------------------------------------ *
 * Shared tool helpers
 * ------------------------------------------------------------------ */

const combineState = { images: [], token: 0 };
const joinState = { images: [], token: 0 };

function fillPageSelect(select, preferredIndex, excludeIndex = -1) {
  select.replaceChildren();
  state.pages.forEach((page, index) => {
    if (index === excludeIndex && state.pages.length > 2) return;
    const option = document.createElement("option");
    option.value = String(index);
    option.textContent = `${index + 1}. ${page.name}`;
    select.appendChild(option);
  });
  const wanted = clamp(preferredIndex, 0, select.options.length - 1);
  select.value = String(wanted);
}

function updateQualityField(formatSelect, qualityField, valueLabel, qualityInput) {
  const format = formatFromValue(formatSelect.value);
  const show = isLossyMime(format.mime);
  qualityField.classList.toggle("hidden", !show);
  valueLabel.textContent = qualityInput.value + "%";
}

function showTool(name) {
  activeTool = name;
  if (els.emptyState) els.emptyState.classList.add("hidden");
  if (els.previewWrap) els.previewWrap.classList.add("hidden");
  if (els.cropPanel) els.cropPanel.classList.add("hidden");
  if (els.combinePanel) els.combinePanel.classList.toggle("hidden", name !== "combine");
  if (els.joinPanel) els.joinPanel.classList.toggle("hidden", name !== "join");
  if (typeof setWorkspace === "function") setWorkspace("stitching");
  setStitchMode(name === "join" ? "join" : "combine");
  updateButtons();
}

function disposeToolImages(session) {
  for (const image of session.images) disposeImage(image);
  session.images = [];
}

function closeTool() {
  if (!activeTool) return;
  disposeToolImages(combineState);
  disposeToolImages(joinState);
  disposeStitchImages();
  combineState.token++;
  joinState.token++;
  combineState.key = null;
  joinState.key = null;
  activeTool = null;
  els.combinePanel.classList.add("hidden");
  els.joinPanel.classList.add("hidden");
  if (typeof setStitchMode === "function") setStitchMode("multipage");
  renderPreview();
  updateButtons();
  setStatus("Operation cancelled.");
}

function alignmentOffset(itemSize, totalSize, alignment) {
  if (alignment === "start") return 0;
  if (alignment === "end") return totalSize - itemSize;
  return Math.round((totalSize - itemSize) / 2);
}

function uniqueOutputName(stem, extension) {
  const used = new Set(state.pages.map((page) => page.name.toLowerCase()));
  let name = stem + extension;
  let n = 2;
  while (used.has(name.toLowerCase())) name = `${stem}_${n++}${extension}`;
  return name;
}

function replacePagesWithResult(firstIndex, secondIndex, blob, name) {
  const firstPage = state.pages[firstIndex];
  const secondPage = state.pages[secondIndex];
  releaseUrl(firstPage.url);
  releaseUrl(secondPage.url);

  const newPage = { id: nextId++, name, blob, url: makeUrl(blob), edited: true };
  const remaining = [];
  let newIndex = -1;
  state.pages.forEach((page, index) => {
    if (index === firstIndex) {
      newIndex = remaining.length;
      remaining.push(newPage);
    } else if (index !== secondIndex) {
      remaining.push(page);
    }
  });

  state.pages = remaining;
  state.current = newIndex >= 0 ? newIndex : 0;
  state.selected = new Set([state.current]);
  return newPage;
}

/* ------------------------------------------------------------------ *
 * Combine two pages
 * ------------------------------------------------------------------ */

async function openCombine() {
  if (crop || activeTool || exporting || converting || state.pages.length < 2) return;
  const current = state.current >= 0 ? state.current : 0;
  const first = clamp(current - 1, 0, state.pages.length - 1);
  const second = first === current ? Math.min(current + 1, state.pages.length - 1) : current;

  fillPageSelect(els.combinePageA, first);
  fillPageSelect(els.combinePageB, second, first);
  if (els.combinePageB.value === els.combinePageA.value) {
    els.combinePageB.value = String(
      (Number(els.combinePageA.value) + 1) % state.pages.length
    );
  }
  fillFormatSelect(els.combineFormat, false);
  els.combineFormat.value = "jpeg";
  updateQualityField(
    els.combineFormat,
    els.combineQualityField,
    els.combineQualityValue,
    els.combineQuality
  );
  showTool("combine");
  setStatus("Combine: choose two pages and adjust spacing/alignment.");
  if (typeof setWorkspace === "function") setWorkspace("stitching");
  await renderCombinePreview();
}

function combineLayout(widthA, heightA, widthB, heightB) {
  const spacing = clamp(Number(els.combineSpacing.value) || 0, 0, 500);
  const align = els.combineAlign.value;
  const reversed = els.combineOrder.value === "ba";
  const [firstW, firstH, secondW, secondH] = reversed
    ? [widthB, heightB, widthA, heightA]
    : [widthA, heightA, widthB, heightB];

  if (els.combineDirection.value === "horizontal") {
    const height = Math.max(firstH, secondH);
    return {
      width: firstW + spacing + secondW,
      height,
      placements: [
        { x: 0, y: alignmentOffset(firstH, height, align), reversed },
        { x: firstW + spacing, y: alignmentOffset(secondH, height, align), reversed: !reversed },
      ],
    };
  }
  const width = Math.max(firstW, secondW);
  return {
    width,
    height: firstH + spacing + secondH,
    placements: [
      { x: alignmentOffset(firstW, width, align), y: 0, reversed },
      { x: alignmentOffset(secondW, width, align), y: firstH + spacing, reversed: !reversed },
    ],
  };
}

async function renderCombinePreview() {
  if (activeTool !== "combine") return;
  const indexA = Number(els.combinePageA.value);
  const indexB = Number(els.combinePageB.value);
  if (indexA === indexB) {
    els.combineInfo.textContent = "Choose two different pages.";
    return;
  }

  const key = `${indexA}:${indexB}`;
  if (!combineState.key || combineState.key !== key || combineState.images.length !== 2) {
    const token = ++combineState.token;
    disposeToolImages(combineState);
    try {
      combineState.images = await Promise.all([
        decodeImage(state.pages[indexA].blob),
        decodeImage(state.pages[indexB].blob),
      ]);
    } catch (err) {
      els.combineInfo.textContent = "Could not decode the selected pages.";
      return;
    }
    if (token !== combineState.token || activeTool !== "combine") {
      disposeToolImages(combineState);
      return;
    }
    combineState.key = key;
  }

  const [imageA, imageB] = combineState.images;
  const widthA = imageA.width || imageA.naturalWidth;
  const heightA = imageA.height || imageA.naturalHeight;
  const widthB = imageB.width || imageB.naturalWidth;
  const heightB = imageB.height || imageB.naturalHeight;
  const layout = combineLayout(widthA, heightA, widthB, heightB);
  drawStitchPreview(
    els.combinePreview,
    layout,
    [imageA, imageB],
    els.combineInfo,
    1400
  );
}

async function saveCombine() {
  if (activeTool !== "combine" || !combineState.images.length) return;
  const indexA = Number(els.combinePageA.value);
  const indexB = Number(els.combinePageB.value);
  if (indexA === indexB || combineState.images.length !== 2) return;

  const [imageA, imageB] = combineState.images;
  const widthA = imageA.width || imageA.naturalWidth;
  const heightA = imageA.height || imageA.naturalHeight;
  const widthB = imageB.width || imageB.naturalWidth;
  const heightB = imageB.height || imageB.naturalHeight;
  const layout = combineLayout(widthA, heightA, widthB, heightB);

  const format = formatFromValue(els.combineFormat.value);
  const quality = isLossyMime(format.mime)
    ? clamp(Number(els.combineQuality.value) / 100, 0.1, 1)
    : undefined;
  const firstIndex = els.combineOrder.value === "ba" ? indexB : indexA;

  els.combineSaveBtn.disabled = true;
  try {
    const canvas = renderStitchFull(layout, [imageA, imageB]);
    const blob = await canvasToBlob(canvas, format.mime, quality);
    const stem = `combined_${state.pages[firstIndex].name.replace(/\.[^.]+$/, "")}`;
    const name = uniqueOutputName(stem, format.ext);
    closeTool();
    replacePagesWithResult(firstIndex, indexA === firstIndex ? indexB : indexA, blob, name);
    renderAll();
    showSuccess(`Combined pages saved as ${name}.`);
  } catch (err) {
    showError("Could not save combined page: " + err.message);
  } finally {
    els.combineSaveBtn.disabled = false;
  }
}

/* ------------------------------------------------------------------ *
 * Join split edges (manual alignment)
 * ------------------------------------------------------------------ */

async function openJoin() {
  if (crop || activeTool || exporting || converting || state.pages.length < 2) return;
  const current = state.current >= 0 ? state.current : 0;
  fillPageSelect(els.joinPageA, clamp(current - 1, 0, state.pages.length - 1));
  fillPageSelect(els.joinPageB, clamp(current + 1, 0, state.pages.length - 1), Number(els.joinPageA.value));
  if (els.joinPageB.value === els.joinPageA.value) {
    els.joinPageB.value = String((Number(els.joinPageA.value) + 1) % state.pages.length);
  }
  fillFormatSelect(els.joinFormat, false);
  els.joinFormat.value = "jpeg";
  updateQualityField(
    els.joinFormat,
    els.joinQualityField,
    els.joinQualityValue,
    els.joinQuality
  );
  resetJoinControls(false);
  showTool("join");
  setStatus("Join: adjust overlap/offsets until the artwork edges line up.");
  if (typeof setWorkspace === "function") setWorkspace("stitching");
  await renderJoinPreview();
}

function resetJoinControls(render = true) {
  els.joinOverlap.value = "0";
  els.joinOffsetX.value = "0";
  els.joinOffsetY.value = "0";
  els.joinAlign.value = "center";
  els.joinZoom.value = "100";
  els.joinZoomValue.textContent = "100%";
  if (render) renderJoinPreview();
}

function joinLayout(widthA, heightA, widthB, heightB) {
  const overlap = Number(els.joinOverlap.value) || 0;
  const offsetX = Number(els.joinOffsetX.value) || 0;
  const offsetY = Number(els.joinOffsetY.value) || 0;
  const align = els.joinAlign.value;
  let xB;
  let yB;

  if (els.joinDirection.value === "horizontal") {
    xB = widthA - overlap + offsetX;
    // Align B relative to A, allowing negative values for manual adjustment.
    yB = alignmentOffset(heightB, heightA, align) + offsetY;
  } else {
    xB = (align === "start" ? 0 : align === "end" ? widthA - widthB : Math.round((widthA - widthB) / 2)) + offsetX;
    yB = heightA - overlap + offsetY;
  }

  const minX = Math.min(0, xB);
  const minY = Math.min(0, yB);
  const maxX = Math.max(widthA, xB + widthB);
  const maxY = Math.max(heightA, yB + heightB);
  return {
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
    originX: -minX,
    originY: -minY,
    placements: [
      { x: 0, y: 0 },
      { x: xB, y: yB },
    ],
  };
}

function drawStitchPreview(canvas, layout, images, info, maxDimension, zoom = 1) {
  const scale = Math.min(1, maxDimension / Math.max(layout.width, layout.height));
  canvas.width = Math.max(1, Math.round(layout.width * scale));
  canvas.height = Math.max(1, Math.round(layout.height * scale));
  if (zoom !== 1) {
    canvas.style.width = Math.round(layout.width * zoom) + "px";
    canvas.style.height = Math.round(layout.height * zoom) + "px";
  } else {
    canvas.style.width = "";
    canvas.style.height = "";
  }
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  layout.placements.forEach((placement, index) => {
    const image = images[index];
    const x = ((placement.x || 0) - (layout.originX || 0)) * scale;
    const y = ((placement.y || 0) - (layout.originY || 0)) * scale;
    const imageW = (image.width || image.naturalWidth) * scale;
    const imageH = (image.height || image.naturalHeight) * scale;
    ctx.drawImage(image, Math.round(x), Math.round(y), Math.round(imageW), Math.round(imageH));
  });

  info.textContent =
    `${layout.width} × ${layout.height} px` +
    (layout.originX || layout.originY ? ` · offset ${layout.originX}, ${layout.originY}` : "");
}

function renderStitchFull(layout, images) {
  const size = assertCanvasSize(layout.width, layout.height);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not get a 2D canvas context.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  layout.placements.forEach((placement, index) => {
    const image = images[index];
    ctx.drawImage(
      image,
      Math.round(placement.x - (layout.originX || 0)),
      Math.round(placement.y - (layout.originY || 0)),
      image.width || image.naturalWidth,
      image.height || image.naturalHeight
    );
  });
  return canvas;
}

async function renderJoinPreview() {
  if (activeTool !== "join") return;
  const indexA = Number(els.joinPageA.value);
  const indexB = Number(els.joinPageB.value);
  if (indexA === indexB) {
    els.joinInfo.textContent = "Choose two different pages.";
    return;
  }

  const key = `${indexA}:${indexB}`;
  if (!joinState.key || joinState.key !== key || joinState.images.length !== 2) {
    const token = ++joinState.token;
    disposeToolImages(joinState);
    try {
      joinState.images = await Promise.all([
        decodeImage(state.pages[indexA].blob),
        decodeImage(state.pages[indexB].blob),
      ]);
    } catch (err) {
      els.joinInfo.textContent = "Could not decode the selected pages.";
      return;
    }
    if (token !== joinState.token || activeTool !== "join") {
      disposeToolImages(joinState);
      return;
    }
    joinState.key = key;
  }

  const [imageA, imageB] = joinState.images;
  const layout = joinLayout(
    imageA.width || imageA.naturalWidth,
    imageA.height || imageA.naturalHeight,
    imageB.width || imageB.naturalWidth,
    imageB.height || imageB.naturalHeight
  );
  const zoom = clamp(Number(els.joinZoom.value) / 100, 0.25, 2);
  els.joinZoomValue.textContent = els.joinZoom.value + "%";
  drawStitchPreview(els.joinPreview, layout, joinState.images, els.joinInfo, 1400, zoom);
}

async function saveJoin() {
  if (activeTool !== "join" || joinState.images.length !== 2) return;
  const indexA = Number(els.joinPageA.value);
  const indexB = Number(els.joinPageB.value);
  if (indexA === indexB) return;

  const [imageA, imageB] = joinState.images;
  const layout = joinLayout(
    imageA.width || imageA.naturalWidth,
    imageA.height || imageA.naturalHeight,
    imageB.width || imageB.naturalWidth,
    imageB.height || imageB.naturalHeight
  );
  const format = formatFromValue(els.joinFormat.value);
  const quality = isLossyMime(format.mime)
    ? clamp(Number(els.joinQuality.value) / 100, 0.1, 1)
    : undefined;

  els.joinSaveBtn.disabled = true;
  try {
    const canvas = renderStitchFull(layout, joinState.images);
    const blob = await canvasToBlob(canvas, format.mime, quality);
    const stem = `joined_${state.pages[indexA].name.replace(/\.[^.]+$/, "")}`;
    const name = uniqueOutputName(stem, format.ext);
    closeTool();
    replacePagesWithResult(indexA, indexB, blob, name);
    renderAll();
    showSuccess(`Joined image saved as ${name}.`);
  } catch (err) {
    showError("Could not save joined image: " + err.message);
  } finally {
    els.joinSaveBtn.disabled = false;
  }
}

/* ------------------------------------------------------------------ *
 * Direct format conversion (one page / whole chapter)
 * ------------------------------------------------------------------ */

function openConvertModal() {
  if (crop || activeTool || exporting || converting || !state.pages.length) return;
  fillFormatSelect(els.convertFormat, false);
  els.convertFormat.value = "jpeg";
  updateQualityField(
    els.convertFormat,
    els.convertQualityField,
    els.convertQualityValue,
    els.convertQuality
  );
  els.convertProgress.classList.add("hidden");
  els.convertProgress.textContent = "";
  els.convertModal.classList.remove("hidden");
}

function closeConvertModal() {
  if (converting) return;
  els.convertModal.classList.add("hidden");
}

function readConvertSettings() {
  const info = formatFromValue(els.convertFormat.value);
  const format = info.value;
  if (!formatSupport[format]) {
    throw new Error(info.label + " is not supported by this browser.");
  }
  return {
    ...PASSTHROUGH_SETTINGS,
    format,
    mime: info.mime,
    ext: info.ext,
    quality: isLossyMime(info.mime)
      ? clamp(Number(els.convertQuality.value) / 100, 0.1, 1)
      : null,
  };
}

async function convertPages(scope) {
  if (converting) return;
  let settings;
  try {
    settings = readConvertSettings();
  } catch (err) {
    showError("Conversion error: " + err.message);
    return;
  }

  if (scope === "page" && state.current < 0) {
    showError("Select a page before converting.");
    return;
  }

  converting = true;
  els.convertProgress.classList.remove("hidden");
  els.convertPageBtn.disabled = true;
  els.convertChapterBtn.disabled = true;
  updateButtons();

  const indices =
    scope === "page" ? [state.current] : state.pages.map((_, index) => index);
  const used = new Set();
  let done = 0;

  for (const index of indices) {
    const page = state.pages[index];
    if (!page) continue;
    try {
      els.convertProgress.textContent = `Converting ${done + 1}/${indices.length} — ${page.name}`;
      const result = await processPage(page, settings, used);
      releaseUrl(page.url);
      page.blob = result.blob;
      page.url = makeUrl(result.blob);
      page.name = result.name;
      page.edited = true;
      done++;
    } catch (err) {
      converting = false;
      els.convertPageBtn.disabled = false;
      els.convertChapterBtn.disabled = false;
      updateButtons();
      showError("Conversion failed: " + err.message);
      return;
    }
  }

  converting = false;
  els.convertPageBtn.disabled = false;
  els.convertChapterBtn.disabled = false;
  renderAll();
  updateButtons();
  els.convertModal.classList.add("hidden");
  showSuccess(`Converted ${done} page${done === 1 ? "" : "s"} to ${formatFromValue(settings.format).label}.`);
}

/* ------------------------------------------------------------------ *
 * Drag and drop
 * ------------------------------------------------------------------ */

function onDragOver(event) {
  if (!event.dataTransfer || !Array.from(event.dataTransfer.types || []).includes("Files")) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = "copy";
  els.dropOverlay.classList.remove("hidden");
}

function onDragLeave(event) {
  if (event.relatedTarget === null || (event.clientX === 0 && event.clientY === 0)) {
    els.dropOverlay.classList.add("hidden");
  }
}

async function onDrop(event) {
  event.preventDefault();
  els.dropOverlay.classList.add("hidden");
  const files = event.dataTransfer ? Array.from(event.dataTransfer.files) : [];
  const archives = files.filter((f) => /\.(cbz|zip)$/i.test(f.name));
  if (!archives.length) {
    showError("Please drop one or more .cbz or .zip archives.");
    return;
  }
  let loaded = 0;
  for (const file of archives) {
    if (await importArchive(file, null, { activate: false })) loaded++;
  }
  if (loaded) {
    activateChapter(chapters[chapters.length - 1]);
    showSuccess(`Imported ${loaded} chapter${loaded === 1 ? "" : "s"}.`);
  }
}

/* ------------------------------------------------------------------ *
 * Keyboard
 * ------------------------------------------------------------------ */

function onKeyDown(event) {
  if (isTextEntry(event.target)) return;

  if (event.key === "Escape") {
    if (crop) {
      closeCrop();
      event.preventDefault();
    } else if (activeTool) {
      closeTool();
      event.preventDefault();
    } else if (!els.convertModal.classList.contains("hidden")) {
      closeConvertModal();
      event.preventDefault();
    } else if (!els.modal.classList.contains("hidden")) {
      closeModal();
      event.preventDefault();
    }
    return;
  }

  if (
    !els.modal.classList.contains("hidden") ||
    !els.convertModal.classList.contains("hidden") ||
    activeTool ||
    exporting ||
    converting
  ) {
    return;
  }

  if (event.key === "ArrowLeft") {
    event.preventDefault();
    goPrev();
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    goNext();
  } else if (event.key === "Delete" || event.key === "Backspace") {
    event.preventDefault();
    if (state.selected.size > 1) deleteSelectedPages();
    else deleteCurrent();
  }
}

/* ------------------------------------------------------------------ *
 * Wiring
 * ------------------------------------------------------------------ */

function init() {
  fillFormatSelect(els.outputFormat, true);
  els.outputFormat.value = "original";

  els.importBtn.addEventListener("click", pickFile);
  els.emptyImportBtn.addEventListener("click", pickFile);
  els.fileInput.addEventListener("change", async () => {
    const files = Array.from(els.fileInput.files || []);
    let loaded = 0;
    for (const file of files) {
      if (await importArchive(file, null, { activate: false })) loaded++;
    }
    if (loaded) {
      activateChapter(chapters[chapters.length - 1]);
      showSuccess(`Imported ${loaded} chapter${loaded === 1 ? "" : "s"}.`);
    }
    els.fileInput.value = "";
  });

  els.prevBtn.addEventListener("click", goPrev);
  els.nextBtn.addEventListener("click", goNext);
  els.cropBtn.addEventListener("click", openCrop);
  els.combineBtn.addEventListener("click", openCombine);
  els.joinBtn.addEventListener("click", openJoin);
  els.convertBtn.addEventListener("click", openConvertModal);
  els.deletePageBtn.addEventListener("click", deleteCurrent);
  els.deleteSelectedBtn.addEventListener("click", deleteSelectedPages);
  els.exportBtn.addEventListener("click", openExportModal);

  els.cropSurface.addEventListener("pointerdown", onCropPointerDown);
  els.cropSurface.addEventListener("pointermove", onCropPointerMove);
  els.cropSurface.addEventListener("pointerup", onCropPointerUp);
  els.cropSurface.addEventListener("pointercancel", onCropPointerUp);
  for (const input of [els.cropX, els.cropY, els.cropW, els.cropH]) {
    input.addEventListener("input", onCropInput);
  }
  els.cropResetBtn.addEventListener("click", resetCrop);
  els.cropCancelBtn.addEventListener("click", closeCrop);
  els.cropApplyBtn.addEventListener("click", applyCrop);

  // Combine controls
  els.combineCancelBtn.addEventListener("click", closeTool);
  els.combineSaveBtn.addEventListener("click", saveCombine);
  els.combineFormat.addEventListener("change", () => {
    updateQualityField(
      els.combineFormat,
      els.combineQualityField,
      els.combineQualityValue,
      els.combineQuality
    );
  });
  els.combineQuality.addEventListener("input", () => {
    els.combineQualityValue.textContent = els.combineQuality.value + "%";
  });
  for (const control of [
    els.combinePageA,
    els.combinePageB,
    els.combineDirection,
    els.combineOrder,
    els.combineSpacing,
    els.combineAlign,
  ]) {
    const handler = () => renderCombinePreview();
    control.addEventListener("change", handler);
    control.addEventListener("input", handler);
  }

  // Join controls
  els.joinCancelBtn.addEventListener("click", closeTool);
  els.joinSaveBtn.addEventListener("click", saveJoin);
  els.joinResetBtn.addEventListener("click", () => resetJoinControls());
  els.joinFormat.addEventListener("change", () => {
    updateQualityField(els.joinFormat, els.joinQualityField, els.joinQualityValue, els.joinQuality);
  });
  els.joinQuality.addEventListener("input", () => {
    els.joinQualityValue.textContent = els.joinQuality.value + "%";
  });
  for (const control of [
    els.joinPageA,
    els.joinPageB,
    els.joinDirection,
    els.joinOverlap,
    els.joinOffsetX,
    els.joinOffsetY,
    els.joinAlign,
  ]) {
    const handler = () => renderJoinPreview();
    control.addEventListener("change", handler);
    control.addEventListener("input", handler);
  }
  els.joinZoom.addEventListener("input", renderJoinPreview);

  // Conversion modal
  els.convertCloseBtn.addEventListener("click", closeConvertModal);
  els.convertCancelBtn.addEventListener("click", closeConvertModal);
  els.convertPageBtn.addEventListener("click", () => convertPages("page"));
  els.convertChapterBtn.addEventListener("click", () => convertPages("chapter"));
  els.convertFormat.addEventListener("change", () => {
    updateQualityField(
      els.convertFormat,
      els.convertQualityField,
      els.convertQualityValue,
      els.convertQuality
    );
  });
  els.convertQuality.addEventListener("input", () => {
    els.convertQualityValue.textContent = els.convertQuality.value + "%";
  });

  // Export modal
  els.modalCloseBtn.addEventListener("click", closeModal);
  els.modalCancelBtn.addEventListener("click", closeModal);
  els.downloadBtn.addEventListener("click", doDownload);
  els.overwriteBtn.addEventListener("click", showOverwriteOptions);
  els.confirmOverwriteBtn.addEventListener("click", doOverwrite);
  els.chooseFolderBtn.addEventListener("click", chooseFolder);
  els.fallbackDownloadBtn.addEventListener("click", () => {
    els.filenameInput.value = state.file ? state.file.name : "edited.cbz";
    doDownload();
  });
  els.cancelOverwriteBtn.addEventListener("click", () => {
    els.overwriteArea.classList.add("hidden");
    els.overwriteBtn.disabled = false;
  });

  els.exportScope.addEventListener("change", updateExportHint);
  els.outputFormat.addEventListener("change", updateSizeInfo);
  els.qualityPreset.addEventListener("change", () => {
    els.customQualityField.classList.toggle(
      "hidden",
      els.qualityPreset.value !== "custom"
    );
    updateSizeInfo();
  });
  els.customQuality.addEventListener("input", () => {
    els.customQualityValue.textContent = els.customQuality.value + "%";
    updateSizeInfo();
  });
  els.resizeEnabled.addEventListener("change", () => {
    els.resizeControls.classList.toggle("hidden", !els.resizeEnabled.checked);
    updateSizeInfo();
  });
  els.resizeMode.addEventListener("change", () => {
    const dimensions = els.resizeMode.value === "dimensions";
    els.resizePercentField.classList.toggle("hidden", dimensions);
    els.resizeDimensionFields.classList.toggle("hidden", !dimensions);
    updateSizeInfo();
  });
  for (const control of [
    els.resizePercent,
    els.resizeMaxW,
    els.resizeMaxH,
    els.preserveAspect,
  ]) {
    control.addEventListener("change", updateSizeInfo);
  }

  window.addEventListener("dragover", onDragOver);
  window.addEventListener("dragleave", onDragLeave);
  window.addEventListener("drop", onDrop);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("resize", () => {
    if (crop) layoutCrop();
  });
  window.addEventListener("beforeunload", releaseAllUrls);

  detectFormatSupport().then(() => {
    fillFormatSelect(els.outputFormat, true);
    els.outputFormat.value = "original";
    renderAll();
    setStatus("Ready — import one or more CBZ archives to begin.");
  });
  renderAll();
}

init();

/* ------------------------------------------------------------------ *
 * Redesign: workspaces, multi-page stitching, export destinations
 * ------------------------------------------------------------------ */

const MAX_CANVAS_DIMENSION = 16384;
const MAX_CANVAS_AREA = 16_000_000;

let stitchMode = "multipage";
let stitchDragIndex = null;
const stitchState = { order: [], images: new Map(), key: "", token: 0 };
window.batchSelected = new Set();

function setWorkspace(name) {
  const workspace = name || "library";
  document.body.dataset.workspace = workspace;
  document.querySelectorAll(".workspace").forEach((section) => {
    section.classList.toggle("active", section.dataset.section === workspace);
  });
  document.querySelectorAll(".nav-item").forEach((button) => {
    button.classList.toggle("active", button.dataset.workspace === workspace);
  });
  if (workspace === "stitching") renderStitch();
  if (workspace === "batch") renderBatch();
  if (workspace === "export") {
    updateExportHint();
    updateCompressionPreview();
  } else if (typeof releasePreviewResult === "function") {
    releasePreviewResult();
  }
}

function setStitchMode(mode) {
  stitchMode = mode;
  document.querySelectorAll(".stitch-mode").forEach((button) => {
    button.classList.toggle("active", button.dataset.stitch === mode);
  });
  document.querySelectorAll("[data-stitch-panel]").forEach((panel) => {
    panel.classList.toggle("hidden", panel.dataset.stitchPanel !== mode);
  });
  if (mode === "multipage" && els.stitchPanel) els.stitchPanel.classList.remove("hidden");
  if (mode !== "multipage" && els.stitchPanel) els.stitchPanel.classList.add("hidden");
}

function renderStitch() {
  if (!els.stitchPagePicker) return;
  // Remove any selected indices that no longer exist.
  stitchState.order = stitchState.order.filter(
    (index) => Number.isInteger(index) && index >= 0 && index < state.pages.length
  );

  const pickerFragment = document.createDocumentFragment();
  state.pages.forEach((page, index) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "stitch-chip" + (stitchState.order.includes(index) ? " selected" : "");
    chip.dataset.index = String(index);

    const img = document.createElement("img");
    img.src = page.url;
    img.alt = `Page ${index + 1}`;
    img.loading = "lazy";
    img.draggable = false;

    const label = document.createElement("span");
    label.textContent = `${index + 1}. ${page.name}`;

    chip.append(img, label);
    chip.addEventListener("click", () => toggleStitchPage(index));
    pickerFragment.appendChild(chip);
  });
  els.stitchPagePicker.replaceChildren(pickerFragment);
  renderStitchSelectedList();
  renderStitchPreview();
}

function renderStitchSelectedList() {
  if (!els.stitchSelectedList) return;
  els.stitchSelectedBadge.textContent = String(stitchState.order.length);
  const fragment = document.createDocumentFragment();

  if (stitchState.order.length === 0) {
    const p = document.createElement("p");
    p.className = "sidebar-empty";
    p.textContent = "Select 2 or more pages to stitch.";
    fragment.appendChild(p);
  } else {
    stitchState.order.forEach((pageIndex, position) => {
      const page = state.pages[pageIndex];
      if (!page) return;

      const item = document.createElement("div");
      item.className = "stitch-item";

      const img = document.createElement("img");
      img.src = page.url;
      img.alt = `Page ${pageIndex + 1}`;

      const name = document.createElement("span");
      name.className = "stitch-name";
      name.textContent = `${position + 1}. ${page.name}`;

      const actions = document.createElement("div");
      actions.className = "stitch-actions";

      const up = document.createElement("button");
      up.type = "button";
      up.title = "Move earlier";
      up.textContent = "↑";
      up.disabled = position === 0;
      up.addEventListener("click", () => stitchMove(position, -1));

      const down = document.createElement("button");
      down.type = "button";
      down.title = "Move later";
      down.textContent = "↓";
      down.disabled = position === stitchState.order.length - 1;
      down.addEventListener("click", () => stitchMove(position, 1));

      const remove = document.createElement("button");
      remove.type = "button";
      remove.title = "Remove from stitch";
      remove.textContent = "×";
      remove.addEventListener("click", () => stitchRemove(position));

      actions.append(up, down, remove);
      item.append(img, name, actions);
      item.draggable = true;
      item.addEventListener("dragstart", (event) => {
        stitchDragIndex = position;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", String(position));
        item.classList.add("dragging");
      });
      item.addEventListener("dragend", () => item.classList.remove("dragging", "drag-over"));
      item.addEventListener("dragover", (event) => {
        event.preventDefault();
        item.classList.add("drag-over");
      });
      item.addEventListener("dragleave", () => item.classList.remove("drag-over"));
      item.addEventListener("drop", (event) => {
        event.preventDefault();
        item.classList.remove("drag-over");
        const from =
          stitchDragIndex !== null
            ? stitchDragIndex
            : Number(event.dataTransfer.getData("text/plain"));
        if (Number.isInteger(from)) stitchMove(from, position - from);
        stitchDragIndex = null;
      });
      fragment.appendChild(item);
    });
  }
  els.stitchSelectedList.replaceChildren(fragment);
}

function toggleStitchPage(index) {
  const pos = stitchState.order.indexOf(index);
  if (pos >= 0) stitchState.order.splice(pos, 1);
  else stitchState.order.push(index);
  renderStitch();
}

function stitchMove(position, delta) {
  const next = position + delta;
  if (next < 0 || next >= stitchState.order.length) return;
  const [item] = stitchState.order.splice(position, 1);
  stitchState.order.splice(next, 0, item);
  renderStitchSelectedList();
  renderStitchPreview();
}

function stitchRemove(position) {
  stitchState.order.splice(position, 1);
  renderStitch();
}

function stitchSelectAll() {
  stitchState.order = state.pages.map((_, index) => index);
  renderStitch();
}

function stitchClear() {
  stitchState.order = [];
  disposeStitchImages();
  renderStitch();
}

function disposeStitchImages() {
  for (const image of stitchState.images.values()) disposeImage(image);
  stitchState.images = new Map();
  stitchState.key = "";
}

function stitchResetOrder() {
  stitchState.order.sort((a, b) => a - b);
  renderStitch();
}

function assertCanvasSize(width, height) {
  width = Math.round(width);
  height = Math.round(height);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    throw new Error("Stitched image would have invalid dimensions.");
  }
  if (width > MAX_CANVAS_DIMENSION || height > MAX_CANVAS_DIMENSION) {
    throw new Error(
      `Stitched image would be ${width}×${height}px, exceeding the browser canvas limit of ${MAX_CANVAS_DIMENSION}px per side. ` +
        `Remove pages, reduce spacing/overlap, or stitch in smaller groups.`
    );
  }
  if (width * height > MAX_CANVAS_AREA) {
    throw new Error(
      `Stitched image would contain ${Math.round(width * height).toLocaleString()} pixels, exceeding this app's safe canvas limit. ` +
        `Remove pages or stitch in smaller groups.`
    );
  }
  return { width, height };
}

function computeStitchLayout(images, settings) {
  const spacing = clamp(Number(settings.spacing) || 0, 0, 500);
  const overlap = clamp(Number(settings.overlap) || 0, 0, 100000);
  const align = settings.align;
  const horizontal = settings.direction === "horizontal";

  let cross = 0;
  for (const image of images) {
    cross = Math.max(cross, horizontal ? image.height || image.naturalHeight : image.width || image.naturalWidth);
  }

  const placements = [];
  let cursor = 0;
  for (const image of images) {
    const w = image.width || image.naturalWidth;
    const h = image.height || image.naturalHeight;
    const itemCross = horizontal ? h : w;
    const crossPos = align === "start" ? 0 : align === "end" ? cross - itemCross : Math.round((cross - itemCross) / 2);

    if (horizontal) placements.push({ x: cursor, y: crossPos, w, h });
    else placements.push({ x: crossPos, y: cursor, w, h });

    const advance = (horizontal ? w : h) + spacing - overlap;
    cursor += Math.max(1, advance);
  }

  let width;
  let height;
  if (horizontal) {
    const last = placements[placements.length - 1];
    width = last ? last.x + last.w : 1;
    height = cross || 1;
  } else {
    const last = placements[placements.length - 1];
    width = cross || 1;
    height = last ? last.y + last.h : 1;
  }

  // Normalize negative positions if any overlap/alignment pushes content negative.
  let minX = 0;
  let minY = 0;
  for (const p of placements) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
  }
  if (minX < 0 || minY < 0) {
    for (const p of placements) {
      p.x -= minX;
      p.y -= minY;
    }
    width += -minX;
    height += -minY;
  }

  return {
    width: Math.max(1, Math.round(width)),
    height: Math.max(1, Math.round(height)),
    placements,
  };
}

function isLayoutSafe(layout) {
  return (
    layout.width <= MAX_CANVAS_DIMENSION &&
    layout.height <= MAX_CANVAS_DIMENSION &&
    layout.width * layout.height <= MAX_CANVAS_AREA
  );
}

function stitchLayout(images, settings) {
  const layout = computeStitchLayout(images, settings);
  const size = assertCanvasSize(layout.width, layout.height);
  return { ...layout, width: size.width, height: size.height };
}

function drawStitchImages(canvas, layout, images, maxDimension = 1400) {
  const scale = Math.min(1, maxDimension / Math.max(layout.width, layout.height));
  canvas.width = Math.max(1, Math.round(layout.width * scale));
  canvas.height = Math.max(1, Math.round(layout.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not get a 2D canvas context.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  layout.placements.forEach((placement, index) => {
    ctx.drawImage(
      images[index],
      Math.round(placement.x * scale),
      Math.round(placement.y * scale),
      Math.round(placement.w * scale),
      Math.round(placement.h * scale)
    );
  });
  return scale;
}

async function getStitchImages() {
  const order = [...stitchState.order];
  const key = order.join(",");
  if (stitchState.key === key && stitchState.images.size === order.length) {
    return order.map((index) => stitchState.images.get(index)).filter(Boolean);
  }
  disposeStitchImages(); // releases any previously decoded ImageBitmaps
  stitchState.key = key;
  const settled = await Promise.allSettled(
    order.map((index) => decodeImage(state.pages[index].blob))
  );
  const images = [];
  let firstError = null;
  for (const result of settled) {
    if (result.status === "fulfilled") images.push(result.value);
    else firstError = firstError || result.reason;
  }
  if (firstError) {
    for (const image of images) disposeImage(image);
    stitchState.images = new Map();
    stitchState.key = "";
    throw firstError;
  }
  // Bail out if selection/order changed while decoding.
  if (stitchState.order.join(",") !== key) {
    for (const image of images) disposeImage(image);
    return getStitchImages();
  }
  order.forEach((index, i) => stitchState.images.set(index, images[i]));
  return images;
}

function readStitchSettings() {
  return {
    direction: els.stitchDirection.value,
    align: els.stitchAlign.value,
    spacing: Number(els.stitchSpacing.value) || 0,
    overlap: Number(els.stitchOverlap.value) || 0,
    outputMode: els.stitchOutputMode ? els.stitchOutputMode.value : "single",
  };
}

async function renderStitchPreview() {
  if (!els.stitchPreview || stitchMode !== "multipage") return;
  const token = ++stitchState.token;

  if (stitchState.order.length < 2) {
    els.stitchInfo.textContent = `Select ${2 - stitchState.order.length} more page(s).`;
    const canvas = els.stitchPreview;
    canvas.width = 1;
    canvas.height = 1;
    return;
  }

  let images;
  try {
    images = await getStitchImages();
  } catch (err) {
    els.stitchInfo.textContent = "Could not decode a selected page.";
    return;
  }
  if (token !== stitchState.token) return;

  try {
    const layout = computeStitchLayout(images, readStitchSettings());
    // Preview is always scaled down; no full-size output canvas is allocated.
    drawStitchImages(els.stitchPreview, layout, images, 1400);
    const safe = isLayoutSafe(layout);
    els.stitchInfo.textContent =
      `${stitchState.order.length} pages · full output ${layout.width}×${layout.height}px` +
      (safe
        ? ` · fits safe canvas limits`
        : ` · exceeds safe canvas limits; choose "Split into multiple pages" for oversized output`);
  } catch (err) {
    els.stitchInfo.textContent = err.message;
  }
}

function replaceManyWithResults(indices, results) {
  const removeSet = new Set(indices);
  const insertAt = Math.min(...indices);
  for (const index of indices) {
    const page = state.pages[index];
    if (page) releaseUrl(page.url);
  }
  const newPages = results.map((result) => ({
    id: nextId++,
    name: result.name,
    blob: result.blob,
    url: makeUrl(result.blob),
    edited: true,
  }));
  const remaining = [];
  let newIndex = 0;
  let inserted = false;
  state.pages.forEach((page, index) => {
    if (index === insertAt && !inserted) {
      newIndex = remaining.length;
      remaining.push(...newPages);
      inserted = true;
    }
    if (!removeSet.has(index)) remaining.push(page);
  });
  if (!inserted) {
    newIndex = remaining.length;
    remaining.push(...newPages);
  }
  state.pages = remaining;
  state.current = newIndex;
  state.selected = new Set([newIndex]);
}

function replaceManyWithResult(indices, blob, name) {
  replaceManyWithResults(indices, [{ blob, name }]);
}

async function saveStitch() {
  if (stitchMode !== "multipage") return;
  if (stitchState.order.length < 2) {
    showError("Select at least two pages to stitch.");
    return;
  }

  let images;
  try {
    images = await getStitchImages();
  } catch (err) {
    showError("Could not decode a selected page: " + err.message);
    return;
  }

  const orderSnapshot = [...stitchState.order];
  const indices = [...orderSnapshot].sort((a, b) => a - b);
  const format = formatFromValue(els.stitchFormat.value);
  const quality = isLossyMime(format.mime)
    ? clamp(Number(els.stitchQuality.value) / 100, 0.1, 1)
    : undefined;
  const settings = readStitchSettings();
  const stem = "stitched_" + (state.pages[indices[0]]?.name.replace(/\.[^.]+$/, "") || "pages");

  els.stitchSaveBtn.disabled = true;
  try {
    const layout = computeStitchLayout(images, settings);
    const safe = isLayoutSafe(layout);
    const outputMode = settings.outputMode || "single";

    if (outputMode === "split" || !safe) {
      if (!safe && outputMode !== "split") {
        showError(
          `Output would be ${layout.width}×${layout.height}px, exceeding safe canvas limits ` +
            `(${MAX_CANVAS_DIMENSION}px/side, ${MAX_CANVAS_AREA.toLocaleString()} pixels). ` +
            `Choose "Split into multiple pages" to produce several safe images without cropping or discarding content.`
        );
        return;
      }
      await applySplitStitch(layout, images, indices, format, quality, stem);
      return;
    }

    await applySingleStitch(layout, images, indices, format, quality, stem);
  } catch (err) {
    showError(
      "Could not save stitched image: " + err.message +
        ". If this is a canvas encoder limit, choose split output."
    );
  } finally {
    els.stitchSaveBtn.disabled = false;
  }
}

async function applySingleStitch(layout, images, indices, format, quality, stem) {
  let canvas;
  try {
    // assertCanvasSize throws before any canvas allocation for oversized output.
    assertCanvasSize(layout.width, layout.height);
    canvas = document.createElement("canvas");
    canvas.width = layout.width;
    canvas.height = layout.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not get a 2D canvas context.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    layout.placements.forEach((placement, index) => {
      ctx.drawImage(
        images[index],
        Math.round(placement.x),
        Math.round(placement.y),
        placement.w,
        placement.h
      );
    });

    let blob;
    try {
      blob = await canvasToBlob(canvas, format.mime, quality);
    } catch (err) {
      throw new Error("Could not encode stitched image: " + err.message);
    }

    const name = uniqueOutputName(stem, format.ext);
    // Originals are only replaced after the stitched image has been produced.
    replaceManyWithResult(indices, blob, name);
    stitchState.order = [];
    disposeStitchImages();
    renderAll();
    renderStitch();
    showSuccess(`Stitched ${indices.length} pages saved as ${name}.`);
  } finally {
    if (canvas) {
      canvas.width = 1;
      canvas.height = 1;
    }
  }
}

function splitLayoutIntoTiles(layout) {
  let tileW = Math.min(layout.width, MAX_CANVAS_DIMENSION);
  let tileH = Math.min(layout.height, MAX_CANVAS_DIMENSION);
  // Shrink tiles until total pixel count per tile is safe.
  while (tileW * tileH > MAX_CANVAS_AREA && (tileW > 1 || tileH > 1)) {
    if (tileW >= tileH) tileW = Math.max(1, Math.floor(tileW * 0.9));
    else tileH = Math.max(1, Math.floor(tileH * 0.9));
  }
  const tiles = [];
  for (let y = 0; y < layout.height; y += tileH) {
    for (let x = 0; x < layout.width; x += tileW) {
      tiles.push({
        x,
        y,
        w: Math.min(tileW, layout.width - x),
        h: Math.min(tileH, layout.height - y),
      });
    }
  }
  return tiles;
}

async function renderTileToBlob(layout, images, tile, mime, quality) {
  let canvas;
  try {
    // Each output tile is safe; no enormous full-size canvas is created.
    assertCanvasSize(tile.w, tile.h);
    canvas = document.createElement("canvas");
    canvas.width = tile.w;
    canvas.height = tile.h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not get a 2D canvas context.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, tile.w, tile.h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    layout.placements.forEach((placement, index) => {
      // Canvas clips content outside this tile; no page content is cropped
      // from the complete stitched result because adjacent tiles retain it.
      ctx.drawImage(
        images[index],
        placement.x - tile.x,
        placement.y - tile.y,
        placement.w,
        placement.h
      );
    });

    return await canvasToBlob(canvas, mime, quality);
  } finally {
    if (canvas) {
      canvas.width = 1;
      canvas.height = 1;
    }
  }
}

async function applySplitStitch(layout, images, indices, format, quality, stem) {
  const tiles = splitLayoutIntoTiles(layout);
  const results = [];
  for (let i = 0; i < tiles.length; i++) {
    let blob;
    try {
      blob = await renderTileToBlob(layout, images, tiles[i], format.mime, quality);
    } catch (err) {
      throw new Error(`Could not encode split page ${i + 1}: ` + err.message);
    }
    results.push({
      blob,
      name: uniqueOutputName(`${stem}_part${i + 1}`, format.ext),
    });
  }

  // Originals are only replaced after every tile has been produced.
  replaceManyWithResults(indices, results);
  stitchState.order = [];
  disposeStitchImages();
  renderAll();
  renderStitch();
  showSuccess(
    `Stitched ${indices.length} pages saved as ${results.length} split page${results.length === 1 ? "" : "s"} ` +
      `without dropping content.`
  );
}

/* ------------------------------------------------------------------ *
 * Batch workspace
 * ------------------------------------------------------------------ */

function renderBatch() {
  if (!els.batchList) return;
  els.batchCountBadge.textContent = String(chapters.length);

  const selectedCount = chapters.filter((chapter) => window.batchSelected.has(chapter.id)).length;
  const totalPages = chapters.reduce((sum, chapter) => sum + chapter.pages.length, 0);
  const statChapters = $("batchStatChapters");
  const statSelected = $("batchStatSelected");
  const statPages = $("batchStatPages");
  if (statChapters) statChapters.textContent = String(chapters.length);
  if (statSelected) statSelected.textContent = String(selectedCount);
  if (statPages) statPages.textContent = String(totalPages);

  const fragment = document.createDocumentFragment();

  if (!chapters.length) {
    const p = document.createElement("p");
    p.className = "sidebar-empty";
    p.textContent = "Import multiple CBZ archives to populate the batch queue.";
    fragment.appendChild(p);
  } else {
    chapters.forEach((chapter) => {
      const row = document.createElement("label");
      row.className = "batch-row" + (window.batchSelected.has(chapter.id) ? " selected" : "");

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = window.batchSelected.has(chapter.id);
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) window.batchSelected.add(chapter.id);
        else window.batchSelected.delete(chapter.id);
        renderBatch();
      });

      const name = document.createElement("span");
      name.className = "chapter-name";
      name.textContent = chapter.name;

      const meta = document.createElement("span");
      meta.className = "chapter-meta";
      meta.textContent = `${chapter.pages.length} pages`;

      const body = document.createElement("span");
      body.className = "batch-body";
      body.append(name, meta);

      const cover = document.createElement("span");
      cover.className = "batch-cover";
      const coverPage = chapter.pages[0];
      if (coverPage && coverPage.blob) {
        if (!coverPage.url) coverPage.url = makeUrl(coverPage.blob);
        const img = document.createElement("img");
        img.src = coverPage.url;
        img.alt = "";
        img.loading = "lazy";
        img.decoding = "async";
        img.draggable = false;
        cover.append(img);
      } else {
        cover.textContent = "CBZ";
      }

      row.append(checkbox, cover, body);
      fragment.appendChild(row);
    });
  }
  els.batchList.replaceChildren(fragment);
}

function batchSelectAll() {
  window.batchSelected = new Set(chapters.map((chapter) => chapter.id));
  renderBatch();
}

function runBatchExport() {
  if (!chapters.length) {
    showError("Import chapters before batch export.");
    return;
  }
  setWorkspace("export");
  els.exportScope.value = "all";
  updateExportHint();
  updateCompressionPreview();
  doDownload();
}

/* ------------------------------------------------------------------ *
 * Export destination (File System Access API + fallbacks)
 * ------------------------------------------------------------------ */

async function saveNewWithPicker(startIn) {
  if (!state.pages.length && !getExportChapters().some((c) => c.pages.length)) {
    showError("Import a chapter before exporting.");
    return;
  }

  let settings;
  try {
    settings = readExportSettings();
  } catch (err) {
    showError("Export settings error: " + err.message);
    return;
  }

  const list = getExportChapters();
  const filename = sanitizeFilename(
    els.filenameInput.value,
    state.outputBase + "-edited.cbz"
  );

  // Single-file export: showSaveFilePicker where supported.
  if (list.length === 1 && typeof window.showSaveFilePicker === "function") {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: filename,
        startIn,
        types: [{ description: "CBZ archive", accept: { "application/zip": [".cbz"] } }],
      });
      if (!(await ensureWritePermission(handle))) {
        showError("Write permission was not granted.");
        return;
      }
      const blob = await buildArchive(list[0], settings, () => {});
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      els.finalSize.textContent = formatBytes(blob.size);
      showSuccess(`Saved ${filename}.`);
      return;
    } catch (err) {
      if (err && err.name === "AbortError") {
        setStatus("Save cancelled.");
        return;
      }
      showError("Could not save to that location; falling back to download. " + err.message);
    }
  }

  // Batch export: choose a directory where supported.
  if (list.length > 1 && typeof window.showDirectoryPicker === "function") {
    const ok = await chooseFolder(startIn);
    if (ok) {
      await doDownload();
      return;
    }
  }

  // Fallback: normal download(s).
  await doDownload();
}


/* ------------------------------------------------------------------ *
 * Compression preview + quality mode
 * ------------------------------------------------------------------ */

let previewResultUrl = null;
let previewTimer = null;
let previewToken = 0;

function releasePreviewResult() {
  if (previewResultUrl) {
    releaseUrl(previewResultUrl);
    previewResultUrl = null;
  }
}

function updateCompressionPreview() {
  if (!els.compressionOriginal || !els.compressionResult) return;
  clearTimeout(previewTimer);
  previewTimer = setTimeout(updateCompressionPreviewNow, 180);
}

async function updateCompressionPreviewNow() {
  if (!els.compressionOriginal || !els.compressionResult) return;
  const token = ++previewToken;

  releasePreviewResult();
  els.compressionOriginal.removeAttribute("src");
  els.compressionResult.removeAttribute("src");
  if (els.compressionPreviewNote) {
    els.compressionPreviewNote.textContent = "Preview uses the first page; final output depends on all pages.";
  }

  if (!state.pages.length) return;

  let settings;
  try {
    settings = readExportSettings();
  } catch (err) {
    if (els.compressionPreviewNote) els.compressionPreviewNote.textContent = err.message;
    return;
  }

  const page = state.pages[0];
  els.compressionOriginal.src = page.url;

  let result;
  try {
    result = await processPage(page, settings, new Set());
  } catch (err) {
    if (els.compressionPreviewNote) els.compressionPreviewNote.textContent = "Preview unavailable: " + err.message;
    return;
  }
  if (token !== previewToken) return;

  if (result.blob === page.blob) {
    els.compressionResult.src = page.url;
  } else {
    previewResultUrl = makeUrl(result.blob);
    els.compressionResult.src = previewResultUrl;
  }
  if (els.compressionPreviewNote) {
    els.compressionPreviewNote.textContent =
      `Original ${formatBytes(page.blob.size)} · preview result ${formatBytes(result.blob.size)} · sampled first page; not a guaranteed final size.`;
  }
}

function applyQualityMode() {
  const mode = document.querySelector('input[name="qualityMode"]:checked')?.value || "lossless";
  if (mode === "lossless") {
    els.qualityPreset.value = "original";
    els.customQualityField.classList.add("hidden");
    els.customQuality.disabled = true;
  } else {
    els.customQuality.disabled = false;
    if (els.qualityPreset.value === "original") els.qualityPreset.value = "balanced";
    els.customQualityField.classList.toggle("hidden", els.qualityPreset.value !== "custom");
  }
  updateSizeInfo();
  updateCompressionPreview();
}

/* ------------------------------------------------------------------ *
 * Redesign wiring
 * ------------------------------------------------------------------ */

function setupRedesign() {
  Object.assign(els, {
    stitchPanel: $("stitchPanel"),
    stitchSelectedBadge: $("stitchSelectedBadge"),
    stitchSelectAllBtn: $("stitchSelectAllBtn"),
    stitchClearBtn: $("stitchClearBtn"),
    stitchSelectedList: $("stitchSelectedList"),
    stitchPagePicker: $("stitchPagePicker"),
    stitchDirection: $("stitchDirection"),
    stitchAlign: $("stitchAlign"),
    stitchSpacing: $("stitchSpacing"),
    stitchOverlap: $("stitchOverlap"),
    stitchOutputMode: $("stitchOutputMode"),
    stitchFormat: $("stitchFormat"),
    stitchQualityField: $("stitchQualityField"),
    stitchQuality: $("stitchQuality"),
    stitchQualityValue: $("stitchQualityValue"),
    stitchInfo: $("stitchInfo"),
    stitchPreview: $("stitchPreview"),
    stitchResetBtn: $("stitchResetBtn"),
    stitchCancelBtn: $("stitchCancelBtn"),
    stitchSaveBtn: $("stitchSaveBtn"),

    batchList: $("batchList"),
    batchCountBadge: $("batchCountBadge"),
    batchSelectAllBtn: $("batchSelectAllBtn"),
    batchExportBtn: $("batchExportBtn"),

    saveDownloadsBtn: $("saveDownloadsBtn"),
    saveDocumentsBtn: $("saveDocumentsBtn"),
    saveVideosBtn: $("saveVideosBtn"),
    saveDesktopBtn: $("saveDesktopBtn"),
    browseFolderBtn: $("browseFolderBtn"),

    compressionOriginal: $("compressionOriginal"),
    compressionResult: $("compressionResult"),
    compressionPreviewNote: $("compressionPreviewNote"),
    qualityExplanation: $("qualityExplanation"),
  });

  document.querySelectorAll(".nav-item").forEach((button) => {
    button.addEventListener("click", () => setWorkspace(button.dataset.workspace));
  });

  // Make the library dropzone a keyboard-friendly import target too.
  const libraryDropzone = $("libraryDropzone");
  if (libraryDropzone) {
    const openImporter = () => pickFile();
    libraryDropzone.addEventListener("click", openImporter);
    libraryDropzone.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openImporter();
      }
    });
  }

  document.querySelectorAll(".stitch-mode").forEach((button) => {
    button.addEventListener("click", () => setStitchMode(button.dataset.stitch));
  });

  // Multi-page stitching controls
  els.stitchSelectAllBtn.addEventListener("click", stitchSelectAll);
  els.stitchClearBtn.addEventListener("click", stitchClear);
  els.stitchResetBtn.addEventListener("click", stitchResetOrder);
  els.stitchCancelBtn.addEventListener("click", () => {
    stitchState.order = [];
    renderStitch();
    setStatus("Stitching cancelled; originals unchanged.");
  });
  els.stitchSaveBtn.addEventListener("click", saveStitch);
  fillFormatSelect(els.stitchFormat, false);
  els.stitchFormat.value = "jpeg";
  updateQualityField(els.stitchFormat, els.stitchQualityField, els.stitchQualityValue, els.stitchQuality);
  els.stitchFormat.addEventListener("change", () => {
    updateQualityField(els.stitchFormat, els.stitchQualityField, els.stitchQualityValue, els.stitchQuality);
  });
  els.stitchQuality.addEventListener("input", () => {
    els.stitchQualityValue.textContent = els.stitchQuality.value + "%";
  });
  for (const control of [els.stitchDirection, els.stitchAlign, els.stitchSpacing, els.stitchOverlap]) {
    control.addEventListener("change", renderStitchPreview);
    control.addEventListener("input", renderStitchPreview);
  }

  // Batch workspace
  els.batchSelectAllBtn.addEventListener("click", batchSelectAll);
  els.batchExportBtn.addEventListener("click", runBatchExport);

  // Export destinations
  els.saveDownloadsBtn.addEventListener("click", () => saveNewWithPicker("downloads"));
  els.saveDocumentsBtn.addEventListener("click", () => saveNewWithPicker("documents"));
  els.saveVideosBtn.addEventListener("click", () => saveNewWithPicker("videos"));
  els.saveDesktopBtn.addEventListener("click", () => saveNewWithPicker("desktop"));
  els.browseFolderBtn.addEventListener("click", () => saveNewWithPicker(undefined));


  // Compression preview triggers
  for (const control of [
    els.outputFormat,
    els.qualityPreset,
    els.customQuality,
    els.resizeEnabled,
    els.resizeMode,
    els.resizePercent,
    els.resizeMaxW,
    els.resizeMaxH,
    els.preserveAspect,
  ]) {
    if (!control) continue;
    control.addEventListener("change", updateCompressionPreview);
    control.addEventListener("input", updateCompressionPreview);
  }
  document.querySelectorAll('input[name="qualityMode"]').forEach((input) => {
    input.addEventListener("change", applyQualityMode);
  });

  els.previewImage.addEventListener("load", updatePageInfo);
  setWorkspace("library");
  setStitchMode("multipage");
  renderAll();
  renderBatch();
}

setupRedesign();
