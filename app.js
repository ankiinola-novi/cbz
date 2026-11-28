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
  emptyState: $("emptyState"),
  previewWrap: $("previewWrap"),
  previewImage: $("previewImage"),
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
};

/* ------------------------------------------------------------------ *
 * State
 * ------------------------------------------------------------------ */

const SUPPORTED_IMAGE = /\.(jpe?g|png|webp)$/i;
const MIME_BY_EXT = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};
const MIN_CROP_PX = 24;

const state = {
  originalFile: null, // File/Blob of the imported archive
  originalHandle: null, // FileSystemFileHandle, when available
  pages: [], // { id, name, blob, url, edited }
  current: -1,
  selected: new Set(),
  otherFiles: [], // non-image archive entries, preserved on export
  outputBase: "archive",
  exporting: false,
  nextId: 1,
};

const objectUrls = new Set();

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

/* ------------------------------------------------------------------ *
 * Import
 * ------------------------------------------------------------------ */

async function pickFile() {
  if (crop) return;
  if (typeof window.showOpenFilePicker === "function") {
    try {
      const [handle] = await window.showOpenFilePicker({
        multiple: false,
        types: [
          {
            description: "CBZ / ZIP archives",
            accept: { "application/zip": [".cbz", ".zip"] },
          },
        ],
      });
      const file = await handle.getFile();
      await importArchive(file, handle);
    } catch (err) {
      if (err && err.name !== "AbortError") {
        showError("Could not open the selected file: " + err.message);
      }
    }
  } else {
    els.fileInput.click();
  }
}

async function importArchive(file, handle = null) {
  if (!file) return;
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
      throw new Error("No supported images found (JPG, JPEG, PNG or WebP).");
    }

    // Build new data first; only replace current state once everything loads.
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
      newPages.push({
        id: state.nextId++,
        name,
        blob,
        url: null, // assigned when the new archive is committed
        edited: false,
      });
    }

    const newOthers = [];
    for (const item of otherEntries) {
      const bytes = await item.entry.async("uint8array");
      const blob = new Blob([bytes], { type: "application/octet-stream" });
      newOthers.push({ path: item.path, blob });
    }

    // Commit the new archive. Old URLs are released before new ones are made
    // so a failed import cannot invalidate the current session.
    releaseAllUrls();
    for (const page of newPages) page.url = makeUrl(page.blob);
    state.pages = newPages;
    state.otherFiles = newOthers;
    state.originalFile = file;
    state.originalHandle = handle;
    state.current = 0;
    state.selected = new Set([0]);
    state.outputBase = file.name.replace(/\.(cbz|zip)$/i, "") || "archive";

    renderAll();
    showSuccess(`Loaded ${newPages.length} page${newPages.length === 1 ? "" : "s"} from ${file.name}.`);
  } catch (err) {
    showError("Could not import archive: " + (err.message || String(err)));
  }
}

/* ------------------------------------------------------------------ *
 * Rendering / navigation
 * ------------------------------------------------------------------ */

function renderAll() {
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
      img.draggable = false;

      const num = document.createElement("span");
      num.className = "thumb-num";
      num.textContent = `Page ${index + 1}${page.edited ? " •" : ""}`;

      const check = document.createElement("span");
      check.className = "thumb-check";
      check.textContent = "✓";

      item.append(img, num, check);
      item.addEventListener("click", (event) => onThumbClick(event, index));
      fragment.appendChild(item);
    });
  }

  els.thumbs.replaceChildren(fragment);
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
}

function updateButtons() {
  const hasPages = state.pages.length > 0;
  const busy = Boolean(crop) || state.exporting;

  els.importBtn.disabled = busy;
  els.prevBtn.disabled = busy || !hasPages || state.current <= 0;
  els.nextBtn.disabled = busy || !hasPages || state.current >= state.pages.length - 1;
  els.cropBtn.disabled = busy || !hasPages;
  els.deletePageBtn.disabled = busy || !hasPages;
  els.deleteSelectedBtn.disabled = busy || state.selected.size === 0;
  els.exportBtn.disabled = busy || !hasPages;
  els.emptyImportBtn.disabled = busy;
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
 * Export
 * ------------------------------------------------------------------ */

function openExportModal() {
  if (crop || !state.pages.length) return;
  els.filenameInput.value = state.outputBase + "-edited.cbz";
  els.exportHint.textContent =
    `${state.pages.length} image page${state.pages.length === 1 ? "" : "s"} will be written. ` +
    `Any non-image files from the original archive are preserved.`;
  els.overwriteArea.classList.add("hidden");
  els.overwriteBtn.disabled = false;
  els.modal.classList.remove("hidden");
  els.filenameInput.focus();
  els.filenameInput.select();
}

function closeModal() {
  if (state.exporting) return;
  els.modal.classList.add("hidden");
  els.overwriteArea.classList.add("hidden");
  els.overwriteBtn.disabled = false;
}

async function buildArchive() {
  const zip = new JSZip();
  for (const page of state.pages) {
    zip.file(page.name, page.blob, { binary: true, compression: "STORE" });
  }
  for (const other of state.otherFiles) {
    zip.file(other.path, other.blob, { binary: true, compression: "STORE" });
  }
  return zip.generateAsync({ type: "blob", compression: "STORE", streamFiles: true });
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

function setExportBusy(busy) {
  state.exporting = busy;
  els.exportProgress.classList.toggle("hidden", !busy);
  els.downloadBtn.disabled = busy;
  els.overwriteBtn.disabled = busy;
  els.modalCancelBtn.disabled = busy;
  els.modalCloseBtn.disabled = busy;
  els.confirmOverwriteBtn.disabled = busy;
  els.fallbackDownloadBtn.disabled = busy;
  els.cancelOverwriteBtn.disabled = busy;
  els.filenameInput.disabled = busy;
  updateButtons();
}

async function doDownload() {
  if (!state.pages.length || state.exporting) return;
  const filename = sanitizeFilename(els.filenameInput.value, state.outputBase + "-edited.cbz");

  setExportBusy(true);
  setStatus("Building " + filename + "…");
  try {
    const blob = await buildArchive();
    triggerDownload(blob, filename);
    closeModalAllowBusy();
    showSuccess(`Exported ${state.pages.length} pages to ${filename}.`);
  } catch (err) {
    showError("Export failed: " + (err.message || String(err)));
  } finally {
    setExportBusy(false);
  }
}

function closeModalAllowBusy() {
  els.modal.classList.add("hidden");
  els.overwriteArea.classList.add("hidden");
}

function showOverwriteOptions() {
  els.overwriteArea.classList.remove("hidden");
  els.overwriteBtn.disabled = true;

  const originalName = state.originalFile ? state.originalFile.name : "the original file";
  const canWrite = Boolean(state.originalHandle) || typeof window.showSaveFilePicker === "function";

  els.overwriteWarning.replaceChildren();

  if (canWrite) {
    els.overwriteWarning.append(
      document.createTextNode("This will permanently replace ")
    );
    const strong = document.createElement("strong");
    strong.textContent = originalName;
    els.overwriteWarning.append(
      strong,
      document.createTextNode(" on your device. This cannot be undone.")
    );
    els.confirmOverwriteBtn.classList.remove("hidden");
    els.fallbackDownloadBtn.classList.add("hidden");
  } else {
    els.overwriteWarning.textContent =
      "Direct overwriting is not supported in this browser or context. " +
      "Download the edited CBZ using the original filename and replace the file manually. " +
      "Your original is left untouched.";
    els.confirmOverwriteBtn.classList.add("hidden");
    els.fallbackDownloadBtn.classList.remove("hidden");
  }
}

async function doOverwrite() {
  if (!state.pages.length || state.exporting || !state.originalFile) return;

  let handle = state.originalHandle;

  // These calls must stay before any await so they keep the user gesture.
  if (!handle && typeof window.showSaveFilePicker === "function") {
    try {
      handle = await window.showSaveFilePicker({
        suggestedName: state.originalFile.name,
        types: [
          {
            description: "CBZ archive",
            accept: { "application/zip": [".cbz", ".zip"] },
          },
        ],
      });
    } catch (err) {
      if (err && err.name === "AbortError") {
        setStatus("Overwrite cancelled.");
      } else {
        showError("Could not select the file to overwrite: " + (err.message || String(err)));
      }
      return;
    }
  }

  if (!handle || typeof handle.createWritable !== "function") {
    showError("This browser cannot write directly to the original file. Use the download option instead.");
    return;
  }

  try {
    if (typeof handle.queryPermission === "function") {
      let permission = await handle.queryPermission({ mode: "readwrite" });
      if (permission !== "granted" && typeof handle.requestPermission === "function") {
        permission = await handle.requestPermission({ mode: "readwrite" });
      }
      if (permission !== "granted") {
        showError("Write permission was not granted. The original file was not changed.");
        return;
      }
    }
  } catch (err) {
    showError("Permission request failed: " + (err.message || String(err)));
    return;
  }

  setExportBusy(true);
  setStatus("Building edited archive…");
  try {
    // Build the complete replacement before touching the original file.
    const blob = await buildArchive();
    setStatus("Writing " + state.originalFile.name + "…");

    try {
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
    } catch (err) {
      // Best-effort restore so the original survives a failed write.
      try {
        const restore = await handle.createWritable();
        await restore.write(state.originalFile);
        await restore.close();
        showError("Overwrite failed; the original file was restored. " + err.message);
      } catch (restoreErr) {
        showError(
          "Overwrite failed and the original could not be restored automatically. " +
            err.message + " (" + restoreErr.message + ")"
        );
      }
      closeModalAllowBusy();
      return;
    }

    const savedName = state.originalFile.name;
    try {
      state.originalFile = new File([blob], savedName, { type: "application/zip" });
    } catch (err) {
      state.originalFile = blob;
    }
    state.originalHandle = handle;
    closeModalAllowBusy();
    showSuccess("Original archive updated with " + state.pages.length + " pages.");
  } catch (err) {
    showError("Export failed: " + (err.message || String(err)));
  } finally {
    setExportBusy(false);
  }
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

function onDrop(event) {
  event.preventDefault();
  els.dropOverlay.classList.add("hidden");
  const files = event.dataTransfer ? Array.from(event.dataTransfer.files) : [];
  const file = files.find((f) => /\.(cbz|zip)$/i.test(f.name));
  if (!file) {
    showError("Please drop a .cbz or .zip archive.");
    return;
  }
  importArchive(file, null);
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
    } else if (!els.modal.classList.contains("hidden")) {
      closeModal();
      event.preventDefault();
    }
    return;
  }

  if (!els.modal.classList.contains("hidden") || state.exporting) return;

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
  els.importBtn.addEventListener("click", pickFile);
  els.emptyImportBtn.addEventListener("click", pickFile);
  els.fileInput.addEventListener("change", () => {
    const file = els.fileInput.files && els.fileInput.files[0];
    if (file) importArchive(file, null);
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

  els.modalCloseBtn.addEventListener("click", closeModal);
  els.modalCancelBtn.addEventListener("click", closeModal);
  els.downloadBtn.addEventListener("click", doDownload);
  els.overwriteBtn.addEventListener("click", showOverwriteOptions);
  els.confirmOverwriteBtn.addEventListener("click", doOverwrite);
  els.fallbackDownloadBtn.addEventListener("click", () => {
    els.filenameInput.value = state.originalFile ? state.originalFile.name : "edited.cbz";
    doDownload();
  });
  els.cancelOverwriteBtn.addEventListener("click", () => {
    els.overwriteArea.classList.add("hidden");
    els.overwriteBtn.disabled = false;
  });

  window.addEventListener("dragover", onDragOver);
  window.addEventListener("dragleave", onDragLeave);
  window.addEventListener("drop", onDrop);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("resize", () => {
    if (crop) layoutCrop();
  });
  window.addEventListener("beforeunload", releaseAllUrls);

  renderAll();
  setStatus("Ready — import a CBZ archive to begin.");
}

init();
