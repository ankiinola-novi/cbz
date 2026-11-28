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
let lsBusy = false;
let directoryHandle = null;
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
  if (crop || exporting || converting) return;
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
  if (crop) return;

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
  const busy = Boolean(crop) || exporting || converting;

  els.importBtn.disabled = busy;
  els.prevBtn.disabled = busy || !hasPages || state.current <= 0;
  els.nextBtn.disabled = busy || !hasPages || state.current >= state.pages.length - 1;
  els.cropBtn.disabled = busy || !hasPages;
  els.deletePageBtn.disabled = busy || !hasPages;
  els.deleteSelectedBtn.disabled = busy || state.selected.size === 0;
  els.exportBtn.disabled = busy || !hasPages;
  els.emptyImportBtn.disabled = busy;
  if (els.lsGenerateBtn) els.lsGenerateBtn.disabled = busy || lsBusy || !hasPages;
  if (els.lsExportBtn) els.lsExportBtn.disabled = busy || lsBusy || !hasPages;
  if (els.lsCancelBtn) els.lsCancelBtn.disabled = !lsBusy;
}

function goTo(index) {
  if (crop || !state.pages.length) return;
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
  if (crop || state.current < 0) return;
  removePages([state.current]);
  setStatus("Page deleted. The original archive is unchanged until export.");
}

function deleteSelectedPages() {
  if (crop) return;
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
  if (crop) return;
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

function updateQualityField(formatSelect, qualityField, valueLabel, qualityInput) {
  const format = formatFromValue(formatSelect.value);
  const show = isLossyMime(format.mime);
  qualityField.classList.toggle("hidden", !show);
  valueLabel.textContent = qualityInput.value + "%";
}

/* ------------------------------------------------------------------ *
 * Direct format conversion (one page / whole chapter)
 * ------------------------------------------------------------------ */

function openConvertModal() {
  if (crop || exporting || converting || !state.pages.length) return;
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
 * Redesign: workspaces, export destinations
 * ------------------------------------------------------------------ */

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
  if (workspace === "longstrip") renderLongStripWorkspace();
  if (workspace === "batch") renderBatch();
  if (workspace === "export") {
    updateExportHint();
    updateCompressionPreview();
  } else if (typeof releasePreviewResult === "function") {
    releasePreviewResult();
  }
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

    lsGenerateBtn: $("lsGenerateBtn"),
    lsCancelBtn: $("lsCancelBtn"),
    lsExportBtn: $("lsExportBtn"),
    lsSpacing: $("lsSpacing"),
    lsAlign: $("lsAlign"),
    lsTrim: $("lsTrim"),
    lsCompareToggle: $("lsCompareToggle"),
    lsInfo: $("lsInfo"),
    lsProgressWrap: $("lsProgressWrap"),
    lsProgressBar: $("lsProgressBar"),
    lsProgressText: $("lsProgressText"),
    lsOutputBadge: $("lsOutputBadge"),
    lsZoom: $("lsZoom"),
    lsZoomValue: $("lsZoomValue"),
    lsPreviewProcessed: $("lsPreviewProcessed"),
    lsPreviewOriginal: $("lsPreviewOriginal"),
    lsOriginalCol: $("lsOriginalCol"),
    lsCompare: $("lsCompare"),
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
  renderAll();
  renderBatch();
}

setupRedesign();

/* ================================================================== *
 * Long Strip Mode
 * ------------------------------------------------------------------ *
 * Combine ALL pages of the active chapter into continuous vertical
 * long images. Genuine image stitching (not a CSS effect): pages are
 * decoded, blank inter-page whitespace is detected and removed,
 * horizontally aligned, rendered onto fresh canvases at original
 * resolution, and encoded losslessly. Oversized output is split into
 * multiple safe-size pages without dropping content. Originals are
 * never modified; output is written to a NEW CBZ and verified to
 * re-open. Memory is bounded by decoding/rendering one page at a time.
 * ================================================================== */

const LS_MAX_CANVAS_DIMENSION = 16384;
const LS_MAX_CANVAS_AREA = 16_000_000;
const LS_OUTPUT_MIME = "image/png";
const LS_OUTPUT_EXT = ".png";
const LS_WHITE_THRESHOLD = 245;
const LS_ALPHA_THRESHOLD = 16;
const LS_CANCELLED = "LS_CANCELLED";
const LS_MAX_SPACING = 500;

let lsCancel = false;
let lsPreviewUrls = [];

function lsClampSpacing(value) {
  const n = Math.round(Number(value) || 0);
  return clamp(n, 0, LS_MAX_SPACING);
}

function readLongStripOptions() {
  const align = els.lsAlign ? els.lsAlign.value : "center";
  return {
    spacing: lsClampSpacing(els.lsSpacing ? els.lsSpacing.value : 0),
    align: align === "start" || align === "end" ? align : "center",
    trim: els.lsTrim ? els.lsTrim.checked : true,
  };
}

/* A pixel counts as "blank" if it is transparent or near-white. */
function lsPixelBlank(r, g, b, a) {
  if (a < LS_ALPHA_THRESHOLD) return true;
  return r >= LS_WHITE_THRESHOLD && g >= LS_WHITE_THRESHOLD && b >= LS_WHITE_THRESHOLD;
}

/* Count contiguous blank rows at the top and bottom of a page. */
function computeBlankRowTrim(img, width, height) {
  const result = { top: 0, bottom: 0 };
  if (width < 1 || height < 1) return result;
  // Only read pixels when the page itself fits a safe canvas; otherwise don't trim.
  if (width > LS_MAX_CANVAS_DIMENSION || height > LS_MAX_CANVAS_DIMENSION || width * height > LS_MAX_CANVAS_AREA) {
    return result;
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return result;
  ctx.drawImage(img, 0, 0, width, height);
  let data;
  try {
    data = ctx.getImageData(0, 0, width, height).data;
  } catch (err) {
    canvas.width = 1; canvas.height = 1;
    return result;
  }
  const rowBlank = (y) => {
    const base = y * width * 4;
    for (let x = 0; x < width; x++) {
      const o = base + x * 4;
      if (!lsPixelBlank(data[o], data[o + 1], data[o + 2], data[o + 3])) return false;
    }
    return true;
  };
  let top = 0;
  while (top < height && rowBlank(top)) top++;
  let bottom = 0;
  while (bottom < height - top && rowBlank(height - 1 - bottom)) bottom++;
  canvas.width = 1; canvas.height = 1;
  if (top + bottom >= height) {
    // Fully blank page: never remove the page itself; keep one row so order is preserved.
    return { top: 0, bottom: height - 1 };
  }
  return { top, bottom };
}

/* Vertical layout: pages in reading order, horizontally aligned, total width = widest page. */
function computeLongStripLayout(metas, spacing, align, width) {
  const placed = [];
  let y = 0;
  for (let k = 0; k < metas.length; k++) {
    const m = metas[k];
    const x = align === "start" ? 0 : align === "end" ? width - m.w : Math.round((width - m.w) / 2);
    placed.push({ ...m, x, y });
    y += m.h + (k < metas.length - 1 ? spacing : 0);
  }
  return { width, height: Math.max(1, y), placed };
}

/* Split a (possibly huge) strip into safe canvas tiles. */
function computeSafeTiles(width, height, maxDim, maxArea) {
  const tiles = [];
  const safeMaxW = Math.max(1, Math.min(maxDim, width));
  for (let x = 0; x < width; x += safeMaxW) {
    const tw = Math.min(safeMaxW, width - x);
    const maxH = Math.max(1, Math.min(maxDim, Math.floor(maxArea / tw)));
    for (let y = 0; y < height; y += maxH) {
      tiles.push({ x, y, w: tw, h: Math.min(maxH, height - y) });
    }
  }
  return tiles;
}

function lsRectsIntersect(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/* Draw only the part of a page that falls inside the current tile (no scaling). */
function drawPageIntersection(ctx, img, m, tile) {
  const ix0 = Math.max(m.x, tile.x);
  const iy0 = Math.max(m.y, tile.y);
  const ix1 = Math.min(m.x + m.w, tile.x + tile.w);
  const iy1 = Math.min(m.y + m.h, tile.y + tile.h);
  if (ix1 <= ix0 || iy1 <= iy0) return;
  const sx = ix0 - m.x;
  const sy = iy0 - m.y;
  const srcX = sx;
  const srcY = m.trimTop + sy;
  const srcW = ix1 - ix0;
  const srcH = iy1 - iy0;
  ctx.drawImage(img, srcX, srcY, srcW, srcH, ix0 - tile.x, iy0 - tile.y, srcW, srcH);
}

async function lsDecodePage(page) {
  try {
    return await decodeImage(page.blob);
  } catch (err) {
    throw new Error(`Could not decode page "${page.name}". ` + (err && err.message ? err.message : err));
  }
}

/**
 * Core renderer. Returns { outputs, layout, pageCount }.
 * outputs: ordered [{ name, blob, width, height }] of safe PNG tiles.
 * Decodes one page at a time; disposes images; yields to keep UI responsive;
 * honours cancellation; reports progress.
 */
async function renderLongStrip(chapter, options, hooks = {}) {
  const pages = chapter && Array.isArray(chapter.pages) ? chapter.pages : [];
  if (!pages.length) throw new Error("Import a CBZ chapter before using Long Strip Mode.");
  const spacing = lsClampSpacing(options.spacing);
  const trim = options.trim !== false;
  const align = options.align === "start" || options.align === "end" ? options.align : "center";
  const onProgress = typeof hooks.onProgress === "function" ? hooks.onProgress : null;
  const isCancelled = typeof hooks.isCancelled === "function" ? hooks.isCancelled : null;
  const throwIfCancelled = () => { if (isCancelled && isCancelled()) throw new Error(LS_CANCELLED); };

  // ---- Pass 1: scan each page once; record dimensions + blank trim; bound memory ----
  const metas = [];
  for (let i = 0; i < pages.length; i++) {
    throwIfCancelled();
    const page = pages[i];
    const img = await lsDecodePage(page);
    try {
      const sourceW = img.width || img.naturalWidth;
      const sourceH = img.height || img.naturalHeight;
      if (!sourceW || !sourceH) throw new Error(`Page "${page.name}" could not be decoded.`);
      let trimTop = 0;
      let trimBottom = 0;
      if (trim) {
        const t = computeBlankRowTrim(img, sourceW, sourceH);
        trimTop = t.top;
        trimBottom = t.bottom;
      }
      const h = Math.max(1, sourceH - trimTop - trimBottom);
      metas.push({ page, name: page.name, w: sourceW, h, sourceW, sourceH, trimTop, trimBottom });
    } finally {
      disposeImage(img);
    }
    if (onProgress) await onProgress({ phase: "scan", done: i + 1, total: pages.length });
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  // ---- Layout (all pages, original reading order) ----
  const width = Math.max(1, ...metas.map((m) => m.w));
  const layout = computeLongStripLayout(metas, spacing, align, width);

  // ---- Pass 2: render safe-size output tiles, re-decoding only intersecting pages ----
  const tiles = computeSafeTiles(width, layout.height, LS_MAX_CANVAS_DIMENSION, LS_MAX_CANVAS_AREA);
  const outputs = [];
  for (let t = 0; t < tiles.length; t++) {
    throwIfCancelled();
    const tile = tiles[t];
    const canvas = document.createElement("canvas");
    canvas.width = tile.w;
    canvas.height = tile.h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not get a 2D canvas context.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, tile.w, tile.h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    for (const m of layout.placed) {
      throwIfCancelled();
      if (!lsRectsIntersect(m, tile)) continue;
      const img = await lsDecodePage(m.page);
      try {
        drawPageIntersection(ctx, img, m, tile);
      } finally {
        disposeImage(img);
      }
    }

    let blob;
    try {
      blob = await canvasToBlob(canvas, LS_OUTPUT_MIME, undefined);
    } finally {
      canvas.width = 1;
      canvas.height = 1;
    }
    outputs.push({
      name: `long_strip_${String(t + 1).padStart(3, "0")}${LS_OUTPUT_EXT}`,
      blob,
      width: tile.w,
      height: tile.h,
    });
    if (onProgress) await onProgress({ phase: "render", done: t + 1, total: tiles.length });
    throwIfCancelled();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  return { outputs, layout, pageCount: pages.length };
}

/* Verify a generated CBZ re-opens and contains every expected image. */
async function verifyLongStripCbz(blob, expectedNames) {
  let zip;
  try {
    zip = await JSZip.loadAsync(blob);
  } catch (err) {
    throw new Error("Exported CBZ could not be re-opened: " + (err && err.message ? err.message : err));
  }
  for (const name of expectedNames) {
    const entry = zip.file(name);
    if (!entry) throw new Error(`Exported CBZ is missing ${name}.`);
    const data = await entry.async("uint8array");
    if (!data || data.length === 0) throw new Error(`Exported CBZ contains an empty image: ${name}.`);
  }
  return true;
}

/* Build a NEW CBZ with the stitched images; verify it; download. Original untouched. */
async function exportLongStripCbz(outputs, chapter) {
  const zip = new JSZip();
  const names = [];
  for (const out of outputs) {
    zip.file(out.name, out.blob, { binary: true, compression: "STORE" });
    names.push(out.name);
  }
  // Preserve non-image files from the source chapter.
  for (const other of (chapter && chapter.otherFiles) || []) {
    zip.file(other.path, other.blob, { binary: true, compression: "STORE" });
  }
  const blob = await zip.generateAsync({ type: "blob", compression: "STORE", streamFiles: true });
  await verifyLongStripCbz(blob, names); // verify it opens correctly
  const base = sanitizeFilename(
    (chapter && chapter.outputBase) || (chapter && chapter.name) || "chapter",
    "chapter"
  ).replace(/\.cbz$/i, "");
  triggerDownload(blob, `${base}-long-strip.cbz`);
  return blob;
}

/* ----------------------------- UI ----------------------------- */

function lsRevokePreviewUrls() {
  for (const url of lsPreviewUrls) releaseUrl(url);
  lsPreviewUrls = [];
}

function lsSetInfo(text) {
  if (els.lsInfo) els.lsInfo.textContent = text || "";
}

function lsSetProgress(frac, text) {
  if (els.lsProgressWrap) els.lsProgressWrap.classList.remove("hidden");
  if (els.lsProgressBar) els.lsProgressBar.style.width = `${Math.round(clamp(frac, 0, 1) * 100)}%`;
  if (els.lsProgressText) els.lsProgressText.textContent = text || "";
}

function lsHideProgress() {
  if (els.lsProgressWrap) els.lsProgressWrap.classList.add("hidden");
  if (els.lsProgressBar) els.lsProgressBar.style.width = "0%";
  if (els.lsProgressText) els.lsProgressText.textContent = "";
}

async function lsOnProgress(info) {
  // scan = first half of progress, render = second half
  const base = info.phase === "scan" ? 0 : 0.5;
  const frac = base + 0.5 * (info.total ? info.done / info.total : 0);
  const label =
    info.phase === "scan"
      ? `Scanning page ${info.done}/${info.total}…`
      : `Rendering image ${info.done}/${info.total}…`;
  lsSetProgress(frac, label);
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function lsApplyZoom() {
  const z = clamp(Number(els.lsZoom ? els.lsZoom.value : 100) / 100, 0.1, 4);
  if (els.lsZoomValue) els.lsZoomValue.textContent = `${Math.round(z * 100)}%`;
  document
    .querySelectorAll("#lsPreviewProcessed .ls-preview-strip, #lsPreviewOriginal .ls-preview-strip")
    .forEach((node) => { node.style.zoom = String(z); });
}

function renderLongStripOriginal() {
  const container = els.lsPreviewOriginal;
  if (!container) return;
  const strip = document.createElement("div");
  strip.className = "ls-preview-strip";
  const pages = state.pages || [];
  if (!pages.length) {
    const p = document.createElement("p");
    p.className = "sidebar-empty";
    p.textContent = "No pages.";
    container.replaceChildren(p);
    return;
  }
  pages.forEach((page, index) => {
    const img = document.createElement("img");
    img.className = "ls-preview-img";
    img.src = page.url;
    img.alt = `Original page ${index + 1}`;
    img.loading = "lazy";
    img.draggable = false;
    strip.appendChild(img);
  });
  container.replaceChildren(strip);
}

function lsRenderPreview(outputs) {
  lsRevokePreviewUrls();
  const container = els.lsPreviewProcessed;
  if (!container) return;
  const strip = document.createElement("div");
  strip.className = "ls-preview-strip";
  outputs.forEach((out, index) => {
    const url = makeUrl(out.blob);
    lsPreviewUrls.push(url);
    const img = document.createElement("img");
    img.className = "ls-preview-img";
    img.src = url;
    img.alt = `Processed image ${index + 1}`;
    img.draggable = false;
    strip.appendChild(img);
  });
  container.replaceChildren(strip);
  renderLongStripOriginal();
  if (els.lsOutputBadge) els.lsOutputBadge.textContent = String(outputs.length);
  lsApplyZoom();
}

function renderLongStripWorkspace() {
  renderLongStripOriginal();
  lsApplyZoom();
  updateButtons();
}

async function lsRun(mode) {
  if (lsBusy || crop || exporting) return;
  if (!state.pages.length) {
    showError("Import a CBZ chapter before using Long Strip Mode.");
    return;
  }
  lsBusy = true;
  lsCancel = false;
  updateButtons();
  lsSetInfo("");
  lsSetProgress(0, "Starting…");
  try {
    const { outputs, layout, pageCount } = await renderLongStrip(state, readLongStripOptions(), {
      onProgress: lsOnProgress,
      isCancelled: () => lsCancel,
    });
    if (mode === "export") {
      await exportLongStripCbz(outputs, state);
      lsRenderPreview(outputs);
      lsSetInfo(`Exported ${outputs.length} image${outputs.length === 1 ? "" : "s"} from ${pageCount} page${pageCount === 1 ? "" : "s"}.`);
      showSuccess(`Long strip exported: ${outputs.length} image${outputs.length === 1 ? "" : "s"} in a new CBZ. Original unchanged.`);
    } else {
      lsRenderPreview(outputs);
      lsSetInfo(
        `${pageCount} page${pageCount === 1 ? "" : "s"} · ${layout.width}×${layout.height}px continuous · ` +
          `${outputs.length} output image${outputs.length === 1 ? "" : "s"}` +
          (outputs.length > 1 ? " · split into safe pages to avoid canvas limits" : "")
      );
      lsSetProgress(1, "Done");
    }
  } catch (err) {
    if (err && err.message === LS_CANCELLED) {
      showSuccess("Cancelled. Original CBZ unchanged.");
    } else {
      showError("Long Strip Mode failed: " + (err && err.message ? err.message : err));
    }
  } finally {
    lsBusy = false;
    updateButtons();
    lsHideProgress();
  }
}

function lsCancelOperation() {
  if (!lsBusy) return;
  lsCancel = true;
  if (els.lsProgressText) els.lsProgressText.textContent = "Cancelling…";
}

function wireLongStrip() {
  if (!els.lsGenerateBtn) return;
  els.lsGenerateBtn.addEventListener("click", () => lsRun("preview"));
  els.lsExportBtn.addEventListener("click", () => lsRun("export"));
  els.lsCancelBtn.addEventListener("click", lsCancelOperation);
  els.lsZoom.addEventListener("input", lsApplyZoom);
  els.lsCompareToggle.addEventListener("change", () => {
    const showOriginal = els.lsCompareToggle.checked;
    els.lsOriginalCol.classList.toggle("hidden", !showOriginal);
    els.lsCompare.classList.toggle("ls-single", !showOriginal);
  });
  const regen = () => { if (!lsBusy) lsRun("preview"); };
  for (const control of [els.lsSpacing, els.lsAlign, els.lsTrim]) {
    if (!control) continue;
    control.addEventListener("change", regen);
  }
  lsApplyZoom();
}

wireLongStrip();
