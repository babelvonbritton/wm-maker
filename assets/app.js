import { processPhoto } from "./watermark.js";
import { createZip } from "./zip.js";

const MAX_PHOTOS = 20;
const DEFAULT_TEXT = "watermark";

const input = document.getElementById("photo-input");
const picker = document.getElementById("picker");
const pickerTitle = document.getElementById("picker-title");
const textInput = document.getElementById("watermark-text");
const textCount = document.getElementById("text-count");
const statusEl = document.getElementById("status");
const resultsSection = document.getElementById("results-section");
const resultsEl = document.getElementById("results");
const resultsCount = document.getElementById("results-count");
const toolbar = document.getElementById("toolbar");
const themeToggle = document.getElementById("theme-toggle");
const overlay = document.getElementById("progress-overlay");
const progressBar = document.getElementById("progress-bar");
const progressPercent = document.getElementById("progress-percent");
const progressDetail = document.getElementById("progress-detail");
const progressNote = document.getElementById("progress-note");
const progressClose = document.getElementById("progress-close");

let results = [];
let busy = false;
let nextId = 1;
const usedNames = new Set();

// Show a progress or error message to the user.
function setStatus(message, isError) {
  statusEl.textContent = message || "";
  statusEl.className = isError ? "status error" : "status";
}

// Read the watermark text to stamp, falling back to the placeholder word.
function effectiveText() {
  return textInput.value.trim() || DEFAULT_TEXT;
}

// Format a date as the timestamp used in output filenames.
function timestamp(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return (
    date.getFullYear() +
    pad(date.getMonth() + 1) +
    pad(date.getDate()) +
    "-" +
    pad(date.getHours()) +
    pad(date.getMinutes()) +
    pad(date.getSeconds())
  );
}

// Build a unique wm-maker timestamp filename for one output file.
function outputName(extension) {
  const base = `wm-maker-${timestamp(new Date())}`;
  let name = `${base}.${extension}`;
  let counter = 2;
  while (usedNames.has(name)) {
    name = `${base}-${counter}.${extension}`;
    counter++;
  }
  usedNames.add(name);
  return name;
}

// Format a byte count the way the result cards show it.
function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

// Reflect the current result count in the section, toolbar, and picker.
function refreshChrome() {
  resultsSection.hidden = results.length === 0;
  toolbar.hidden = results.length === 0;
  resultsCount.textContent = `${results.length} dari maks ${MAX_PHOTOS} foto`;
  pickerTitle.textContent = results.length === 0 ? "Pilih foto" : "Tambah foto lain";
  if (!busy && results.length > 0) {
    setStatus(`${results.length} foto selesai. Simpan satu per satu, atau unduh semuanya sebagai ZIP.`);
  }
}

// Remove one result and release its preview URL.
function removeResult(item, card) {
  URL.revokeObjectURL(item.url);
  results = results.filter((entry) => entry.id !== item.id);
  card.remove();
  if (results.length === 0) setStatus("");
  refreshChrome();
}

// Add one finished photo to the result list with its save actions.
function addCard(item) {
  const card = document.createElement("li");
  card.className = "card";

  const img = document.createElement("img");
  img.src = item.url;
  img.alt = `Foto ${item.name} dengan watermark ${effectiveText()}`;
  img.width = item.width;
  img.height = item.height;
  card.appendChild(img);
  item.img = img;

  const body = document.createElement("div");
  body.className = "card-body";

  const name = document.createElement("p");
  name.className = "card-name";
  name.textContent = item.name;
  body.appendChild(name);

  const meta = document.createElement("p");
  meta.className = "card-meta";
  meta.textContent = `${item.width} × ${item.height} px • JPEG • ${formatSize(item.blob.size)}`;
  body.appendChild(meta);
  item.meta = meta;

  const actions = document.createElement("div");
  actions.className = "card-actions";

  const shareBtn = document.createElement("button");
  shareBtn.type = "button";
  shareBtn.className = "primary";
  shareBtn.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4m0 0L8.5 7.5M12 4l3.5 3.5"/><path d="M5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7"/></svg>Simpan ke Foto';
  shareBtn.addEventListener("click", () => shareResults([item]));
  actions.appendChild(shareBtn);

  const download = document.createElement("a");
  download.className = "download";
  download.href = item.url;
  download.download = item.name;
  download.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11m0 0 3.5-3.5M12 15 8.5 11.5"/><path d="M5 19.5h14"/></svg>Unduh';
  actions.appendChild(download);
  item.download = download;

  const removeBtn = document.createElement("button");
  removeBtn.type = "button";
  removeBtn.className = "remove";
  removeBtn.setAttribute("aria-label", `Hapus hasil ${item.name}`);
  removeBtn.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  removeBtn.addEventListener("click", () => removeResult(item, card));
  actions.appendChild(removeBtn);

  body.appendChild(actions);
  card.appendChild(body);
  resultsEl.appendChild(card);
}

// Hand finished photos to the system share sheet, or download when sharing is unavailable.
function shareResults(items) {
  const files = items.map((item) => new File([item.blob], item.name, { type: "image/jpeg" }));
  if (navigator.canShare && navigator.canShare({ files })) {
    navigator.share({ files, title: "Watermark Maker" }).catch((err) => {
      if (err && err.name !== "AbortError") {
        setStatus(
          "Bagikan tidak tersedia di browser ini. Pakai tombol Unduh, atau tekan lama gambar hasil lalu pilih Simpan ke Foto.",
          true
        );
      }
    });
    return;
  }
  if (items.length === 1) {
    const link = document.createElement("a");
    link.href = items[0].url;
    link.download = items[0].name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setStatus("Unduhan dimulai. Di iPhone hasil unduhan masuk ke aplikasi File.");
    return;
  }
  setStatus(
    "Browser ini tidak bisa menyimpan banyak foto sekaligus ke Foto. Pakai Unduh Semua (ZIP), atau simpan satu per satu.",
    true
  );
}

// Process every chosen photo one at a time so phone memory stays comfortable.
async function handleFiles(fileList) {
  const chosen = Array.from(fileList || []);
  if (chosen.length === 0 || busy) return;
  const slots = MAX_PHOTOS - results.length;
  if (slots <= 0) {
    setStatus(`Sudah ${MAX_PHOTOS} foto, batas satu sesi. Hapus sebagian atau unduh dulu, lalu lanjutkan.`, true);
    return;
  }
  const files = chosen.slice(0, slots);
  const skipped = chosen.length - files.length;
  busy = true;
  picker.setAttribute("aria-disabled", "true");
  input.disabled = true;
  const failures = [];
  for (let i = 0; i < files.length; i++) {
    setStatus(`Memproses foto ${i + 1} dari ${files.length}…`);
    const file = files[i];
    if (file.type && !file.type.startsWith("image/")) {
      failures.push(file.name || "berkas");
      continue;
    }
    try {
      const name = outputName("jpg");
      const done = await processPhoto(file, effectiveText(), name);
      const item = {
        id: nextId++,
        file,
        name,
        blob: done.blob,
        url: URL.createObjectURL(done.blob),
        width: done.width,
        height: done.height,
      };
      results.push(item);
      addCard(item);
      refreshChrome();
    } catch {
      failures.push(file.name || "foto");
    }
  }
  busy = false;
  picker.removeAttribute("aria-disabled");
  input.disabled = false;
  if (failures.length > 0) {
    setStatus(
      `Tidak bisa membaca: ${failures.join(", ")}. Coba pilih foto dari galeri, atau ubah dulu ke JPG.`,
      true
    );
  } else if (skipped > 0) {
    setStatus(
      `${skipped} foto tidak diproses karena batas ${MAX_PHOTOS} foto per sesi. Unduh atau hapus sebagian dulu.`,
      true
    );
  } else {
    refreshChrome();
  }
}

// Re-render every result with the new watermark text from its original photo.
async function rerenderAll() {
  if (busy || results.length === 0) return;
  busy = true;
  setStatus("Memperbarui watermark dengan teks baru…");
  for (const item of results) {
    try {
      const done = await processPhoto(item.file, effectiveText(), item.name);
      URL.revokeObjectURL(item.url);
      item.blob = done.blob;
      item.url = URL.createObjectURL(done.blob);
      item.width = done.width;
      item.height = done.height;
      item.img.src = item.url;
      item.img.alt = `Foto ${item.name} dengan watermark ${effectiveText()}`;
      item.meta.textContent = `${item.width} × ${item.height} px • JPEG • ${formatSize(item.blob.size)}`;
      item.download.href = item.url;
    } catch {
      setStatus(`Foto ${item.name} tidak bisa diperbarui, hasil sebelumnya tetap dipakai.`, true);
    }
  }
  busy = false;
  refreshChrome();
}

// Mark one bulk-download stage as active, done, or back to pending.
function setStep(step, state) {
  const el = overlay.querySelector(`[data-step="${step}"]`);
  el.className = state || "";
}

// Update the bulk-download progress bar, percent, and detail line.
function setProgress(percent, detail) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  progressBar.style.width = `${value}%`;
  progressPercent.textContent = `${value}%`;
  progressDetail.textContent = detail || "";
}

// Package every result into one ZIP and download it, with a visual progress overlay.
async function downloadAllZip() {
  if (busy || results.length === 0) return;
  busy = true;
  const items = results.slice();
  overlay.hidden = false;
  progressClose.hidden = true;
  progressNote.textContent = "";
  ["prepare", "zip", "save"].forEach((step) => setStep(step, ""));
  setStep("prepare", "active");
  setProgress(4, `${items.length} foto`);
  progressClose.focus();

  try {
    await new Promise((resolve) => setTimeout(resolve, 60));
    setStep("prepare", "done");
    setStep("zip", "active");
    const zipBlob = await createZip(
      items.map((item) => ({ name: item.name, blob: item.blob })),
      (done, total) => setProgress(10 + (done / total) * 75, `${done} dari ${total} foto`)
    );
    setStep("zip", "done");
    setStep("save", "active");
    setProgress(92, formatSize(zipBlob.size));

    const zipName = outputName("zip");
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;
    const zipFile = new File([zipBlob], zipName, { type: "application/zip" });
    if (standalone && navigator.canShare && navigator.canShare({ files: [zipFile] })) {
      await navigator.share({ files: [zipFile], title: "Watermark Maker" });
      progressNote.textContent = "ZIP dibagikan. Simpan ke File, lalu ketuk untuk membuka isinya.";
    } else {
      const url = URL.createObjectURL(zipBlob);
      const link = document.createElement("a");
      link.href = url;
      link.download = zipName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      progressNote.textContent = `${zipName} diunduh. Di iPhone berkasnya masuk ke aplikasi File, ketuk untuk membuka isinya.`;
    }
    setStep("save", "done");
    setProgress(100, `${items.length} foto • ${formatSize(zipBlob.size)}`);
    document.getElementById("progress-title").textContent = "ZIP selesai";
  } catch (err) {
    if (err && err.name === "AbortError") {
      progressNote.textContent = "Dibatalkan. ZIP belum tersimpan, coba lagi kapan pun.";
    } else {
      progressNote.textContent = "ZIP gagal dibuat. Coba kurangi jumlah foto, atau simpan satu per satu.";
    }
    document.getElementById("progress-title").textContent = "Belum selesai";
  }
  progressClose.hidden = false;
  progressClose.focus();
  busy = false;
}

input.addEventListener("change", () => {
  handleFiles(input.files);
  input.value = "";
});

["dragenter", "dragover"].forEach((event) =>
  picker.addEventListener(event, (e) => {
    e.preventDefault();
    picker.classList.add("dragging");
  })
);
["dragleave", "drop"].forEach((event) =>
  picker.addEventListener(event, (e) => {
    e.preventDefault();
    picker.classList.remove("dragging");
  })
);
picker.addEventListener("drop", (e) => handleFiles(e.dataTransfer.files));

let rerenderTimer;
textInput.addEventListener("input", () => {
  textCount.textContent = `${textInput.value.length}/40`;
  try {
    localStorage.setItem("wm-text", textInput.value);
  } catch {}
  clearTimeout(rerenderTimer);
  rerenderTimer = setTimeout(rerenderAll, 500);
});

themeToggle.addEventListener("click", () => {
  const root = document.documentElement;
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const current = root.dataset.theme || (systemDark ? "dark" : "light");
  const next = current === "dark" ? "light" : "dark";
  root.dataset.theme = next;
  try {
    localStorage.setItem("wm-theme", next);
  } catch {}
});

document.getElementById("download-zip").addEventListener("click", downloadAllZip);
document.getElementById("share-all").addEventListener("click", () => shareResults(results.slice()));
progressClose.addEventListener("click", () => {
  overlay.hidden = true;
  document.getElementById("progress-title").textContent = "Menyiapkan ZIP";
});

const clearBtn = document.getElementById("clear-all");
let clearArmed = false;
let clearTimer;
clearBtn.addEventListener("click", () => {
  if (!clearArmed) {
    clearArmed = true;
    clearBtn.textContent = "Yakin hapus semua?";
    clearTimer = setTimeout(() => {
      clearArmed = false;
      clearBtn.textContent = "Hapus Semua";
    }, 3500);
    return;
  }
  clearTimeout(clearTimer);
  clearArmed = false;
  clearBtn.textContent = "Hapus Semua";
  results.forEach((item) => URL.revokeObjectURL(item.url));
  results = [];
  resultsEl.innerHTML = "";
  setStatus("");
  refreshChrome();
});

try {
  const savedText = localStorage.getItem("wm-text");
  if (savedText) {
    textInput.value = savedText.slice(0, 40);
    textCount.textContent = `${textInput.value.length}/40`;
  }
} catch {}

const installButton = document.getElementById("install-button");
const installBanner = document.getElementById("install-banner");
const installOverlay = document.getElementById("install-overlay");
let deferredInstallPrompt = null;

// Detect whether the app already runs installed from the home screen.
function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true
  );
}

// Detect iPhone and iPad, including iPadOS reporting a desktop user agent.
function isIOS() {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

// Detect Safari on iOS, the only iOS browser that can add web apps to the home screen.
function isIOSSafari() {
  return isIOS() && /Safari/.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent);
}

// Show the install entry points unless the app is already installed.
function refreshInstallUI() {
  const installed = isStandalone();
  installButton.hidden = installed;
  let dismissedAt = 0;
  try {
    dismissedAt = Number(localStorage.getItem("wm-install-dismissed")) || 0;
  } catch {}
  const snoozed = Date.now() - dismissedAt < 30 * 24 * 60 * 60 * 1000;
  installBanner.hidden = installed || snoozed || (!deferredInstallPrompt && !isIOS());
}

// Open the manual install guide with steps for the current platform.
function showInstallGuide() {
  const intro = document.getElementById("install-intro");
  const steps = document.getElementById("install-steps");
  const note = document.getElementById("install-note");
  const shareGlyph =
    '<span class="share-glyph"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4m0 0L8.5 7.5M12 4l3.5 3.5"/><path d="M5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7"/></svg></span>';
  let items;
  if (isIOSSafari()) {
    intro.textContent = "Di iPhone dan iPad, pemasangan lewat menu Share Safari:";
    items = [
      `Ketuk ikon Share ${shareGlyph} di Safari.`,
      "Gulir ke bawah, pilih “Tambahkan ke Layar Utama” (Add to Home Screen).",
      "Ketuk “Tambah”. Ikon Watermark Maker muncul di home screen.",
    ];
    note.textContent = "Setelah terpasang, aplikasi bisa dipakai tanpa internet.";
  } else if (isIOS()) {
    intro.textContent = "Browser ini belum bisa memasang web app di iOS. Buka dulu di Safari:";
    items = [
      "Salin alamat wm-maker.bvbritton.bond, lalu buka di Safari.",
      `Di Safari, ketuk ikon Share ${shareGlyph}.`,
      "Pilih “Tambahkan ke Layar Utama” (Add to Home Screen), lalu “Tambah”.",
    ];
    note.textContent = "Di iOS hanya Safari yang bisa menambahkan web app ke home screen.";
  } else if (/Android/.test(navigator.userAgent)) {
    intro.textContent = "Di Android, pemasangan lewat menu browser:";
    items = [
      "Ketuk menu titik tiga di Chrome atau browser kamu.",
      "Pilih “Install app” atau “Tambahkan ke layar utama”.",
      "Konfirmasi “Install”. Ikon Watermark Maker muncul di home screen.",
    ];
    note.textContent = "Setelah terpasang, aplikasi bisa dipakai tanpa internet.";
  } else {
    intro.textContent = "Di komputer, pemasangan lewat browser:";
    items = [
      "Klik ikon install di ujung kanan address bar Chrome atau Edge.",
      "Atau buka menu browser, pilih “Install Watermark Maker”.",
      "Konfirmasi “Install”.",
    ];
    note.textContent = "Setelah terpasang, aplikasi bisa dipakai tanpa internet.";
  }
  steps.innerHTML = items.map((item) => `<li><span>${item}</span></li>`).join("");
  installOverlay.hidden = false;
  document.getElementById("install-close").focus();
}

// Start installation: native prompt where the browser offers one, guide elsewhere.
async function startInstall() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice.catch(() => null);
    deferredInstallPrompt = null;
    refreshInstallUI();
    if (choice && choice.outcome === "accepted") {
      setStatus("Watermark Maker terpasang. Buka dari ikon di home screen kapan pun.");
    }
    return;
  }
  showInstallGuide();
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  refreshInstallUI();
});

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  installButton.hidden = true;
  installBanner.hidden = true;
  setStatus("Watermark Maker terpasang. Buka dari ikon di home screen kapan pun.");
});

installButton.addEventListener("click", startInstall);
document.getElementById("install-banner-button").addEventListener("click", startInstall);
document.getElementById("install-dismiss").addEventListener("click", () => {
  try {
    localStorage.setItem("wm-install-dismissed", String(Date.now()));
  } catch {}
  installBanner.hidden = true;
});
document.getElementById("install-close").addEventListener("click", () => {
  installOverlay.hidden = true;
});
installOverlay.addEventListener("click", (event) => {
  if (event.target === installOverlay) installOverlay.hidden = true;
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") installOverlay.hidden = true;
});
refreshInstallUI();

if ("serviceWorker" in navigator && window.isSecureContext) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}
