/**
 * ============================================================================
 * MESIN UTAMA & SISTEM PLUGIN MODULAR: PRESENSI GURU — SMP N 1 MEKARJAYA
 * Mengelola State, Navigasi Tab, IndexedDB Offline Queue, Sync GAS,
 * Efek Suara Web Audio API, dan Utilitas Standar WIB.
 * ============================================================================
 */

(function () {
  "use strict";

  const VALID_TABS = ["admin", "presensi", "galeri", "rekap", "statistik"];

  const DEFAULT_CONFIG_STATE = {
    app_title: "PRESENSI GURU",
    app_subtitle: "SMP N 1 Mekarjaya",
    splash_title: "PRESENSI GURU",
    splash_subtitle: "SMP N 1 Mekarjaya",
    setup_code: "diwantara01",
    admin_code: "diwantara02",
    center_lat: "",
    center_lng: "",
    radius_m: "500",
    location_locked: "false",
    logo_sekolah: "",
    logo_pemkab: "",
    app_icon: "",
    web_app_url: ""
  };

  /**
   * ==========================================================================
   * 1. EVENT BUS INTERNAL
   * ==========================================================================
   */
  const listeners = {};

  function on(eventName, callback) {
    if (typeof callback !== "function") return;
    if (!listeners[eventName]) {
      listeners[eventName] = [];
    }
    listeners[eventName].push(callback);
  }

  function off(eventName, callback) {
    if (!listeners[eventName]) return;
    listeners[eventName] = listeners[eventName].filter((fn) => fn !== callback);
  }

  function emit(eventName, payload) {
    if (!listeners[eventName]) return;
    listeners[eventName].forEach((fn) => {
      try {
        fn(payload);
      } catch (err) {
        console.error("[App Event Error][" + eventName + "]:", err);
      }
    });
  }

  /**
   * ==========================================================================
   * 2. SISTEM OFFLINE INDEXEDDB (App.offlineDB)
   * ==========================================================================
   */
  const offlineDB = (function () {
    const DB_NAME = "PresensiGuruSMPN1MekarjayaDB";
    const DB_VERSION = 1;
    const STORE_CACHE = "cache";
    const STORE_OUTBOX = "outbox";
    let dbPromise = null;

    function open() {
      if (dbPromise) return dbPromise;

      dbPromise = new Promise((resolve, reject) => {
        if (!("indexedDB" in window)) {
          reject(new Error("IndexedDB tidak didukung di browser ini."));
          return;
        }

        const req = indexedDB.open(DB_NAME, DB_VERSION);

        req.onupgradeneeded = function (event) {
          const db = event.target.result;
          if (!db.objectStoreNames.contains(STORE_CACHE)) {
            db.createObjectStore(STORE_CACHE, { keyPath: "key" });
          }
          if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
            db.createObjectStore(STORE_OUTBOX, {
              keyPath: "local_id",
              autoIncrement: true
            });
          }
        };

        req.onsuccess = function (event) {
          resolve(event.target.result);
        };

        req.onerror = function (event) {
          dbPromise = null;
          reject(event.target.error || new Error("Gagal membuka IndexedDB."));
        };
      });

      return dbPromise;
    }

    async function saveBootstrapCache(data) {
      try {
        const db = await open();
        return await new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_CACHE, "readwrite");
          const store = tx.objectStore(STORE_CACHE);
          store.put({
            key: "bootstrap",
            data: data,
            saved_at: Date.now()
          });
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error);
        });
      } catch (err) {
        return false;
      }
    }

    async function getBootstrapCache() {
      try {
        const db = await open();
        return await new Promise((resolve) => {
          const tx = db.transaction(STORE_CACHE, "readonly");
          const store = tx.objectStore(STORE_CACHE);
          const req = store.get("bootstrap");
          req.onsuccess = () => resolve(req.result ? req.result.data : null);
          req.onerror = () => resolve(null);
        });
      } catch (err) {
        return null;
      }
    }

    async function enqueueOutbox(action, payload) {
      const db = await open();
      const wib = utils.getWibNow();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_OUTBOX, "readwrite");
        const store = tx.objectStore(STORE_OUTBOX);
        const item = {
          action: action,
          payload: payload,
          queued_at_wib: wib.dateStr + " " + wib.timeStr
        };
        const req = store.add(item);
        req.onsuccess = () => resolve(req.result);
        tx.onerror = () => reject(tx.error);
      });
    }

    async function getAllOutbox() {
      try {
        const db = await open();
        return await new Promise((resolve) => {
          const tx = db.transaction(STORE_OUTBOX, "readonly");
          const store = tx.objectStore(STORE_OUTBOX);
          const req = store.getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => resolve([]);
        });
      } catch (err) {
        return [];
      }
    }

    async function removeOutboxItem(localId) {
      try {
        const db = await open();
        return await new Promise((resolve) => {
          const tx = db.transaction(STORE_OUTBOX, "readwrite");
          const store = tx.objectStore(STORE_OUTBOX);
          store.delete(localId);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        });
      } catch (err) {
        return false;
      }
    }

    async function countOutbox() {
      const items = await getAllOutbox();
      return items.length;
    }

    async function flushOutbox(options) {
      const opts = options || {};
      if (!navigator.onLine || !window.AppConfig.isApiConfigured()) {
        return { processed: 0, remaining: await countOutbox() };
      }

      const items = await getAllOutbox();
      if (!items.length) {
        updateOutboxIndicator(0);
        return { processed: 0, remaining: 0 };
      }

      let processed = 0;

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        try {
          const res = await apiPost(item.action, item.payload);
          if (res && res.status === "ok") {
            await removeOutboxItem(item.local_id);
            processed++;
          } else if (
            res &&
            res.status === "error" &&
            typeof res.message === "string" &&
            res.message.toLowerCase().includes("sudah mengirim presensi")
          ) {
            // Hapus dari antrean jika server menyatakan duplikat harian agar antrean tidak macet
            await removeOutboxItem(item.local_id);
            utils.showToast(res.message, "warning");
          } else {
            // Hentikan sementara jika server mengalami gangguan sementara
            break;
          }
        } catch (err) {
          break;
        }
      }

      const remaining = await countOutbox();
      updateOutboxIndicator(remaining);

      if (processed > 0) {
        utils.showToast(
          processed + " antrean presensi offline berhasil disinkronkan ke server.",
          "success"
        );
        if (!opts.skipSyncAfter) {
          await syncBootstrap(true);
        }
      }

      return { processed: processed, remaining: remaining };
    }

    return {
      open: open,
      saveBootstrapCache: saveBootstrapCache,
      getBootstrapCache: getBootstrapCache,
      enqueueOutbox: enqueueOutbox,
      getAllOutbox: getAllOutbox,
      removeOutboxItem: removeOutboxItem,
      countOutbox: countOutbox,
      flushOutbox: flushOutbox
    };
  })();

  /**
   * ==========================================================================
   * 3. EFEK SUARA WEB AUDIO API (App.playSound)
   * ==========================================================================
   */
  let sharedAudioCtx = null;

  function getAudioContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === "suspended") {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  }

  function playSound(type) {
    try {
      const ctx = getAudioContext();
      if (!ctx) return;

      const now = ctx.currentTime;

      if (type === "click") {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(760, now);
        osc.frequency.exponentialRampToValueAtTime(360, now + 0.045);

        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.05);
      } else if (type === "success") {
        const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const start = now + idx * 0.075;
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, start);

          gain.gain.setValueAtTime(0.001, start);
          gain.gain.linearRampToValueAtTime(0.11, start + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.25);
        });
      } else if (type === "error") {
        const freqs = [240, 185];
        freqs.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const start = now + idx * 0.11;
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(freq, start);

          gain.gain.setValueAtTime(0.08, start);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.1);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.11);
        });
      } else if (type === "shutter") {
        // Simulasi suara rana kamera mekanis singkat (white noise + low click)
        const bufferSize = Math.floor(ctx.sampleRate * 0.06);
        const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
        }

        const noise = ctx.createBufferSource();
        noise.buffer = noiseBuffer;

        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(1800, now);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        noise.start(now);
        noise.stop(now + 0.065);
      }
    } catch (err) {
      // Abaikan jika Web Audio API diblokir
    }
  }

  /**
   * ==========================================================================
   * 4. UTILITAS STANDAR (App.utils)
   * ==========================================================================
   */
  const utils = {
    /**
     * Membersihkan koma menjadi titik dan memvalidasi angka koordinat presisi.
     * Mengembalikan Number valid atau null jika kosong/tidak valid.
     */
    parseCoord: function (val) {
      if (val === null || val === undefined || val === "") return null;
      const cleaned = String(val).trim().replace(/,/g, ".");
      if (!cleaned) return null;
      const num = Number(cleaned);
      if (!Number.isFinite(num)) return null;
      if (num < -180 || num > 180) return null;
      return num;
    },

    /**
     * Menghitung jarak akurat antar dua titik koordinat (meter) dengan rumus Haversine.
     */
    haversineMeters: function (lat1, lng1, lat2, lng2) {
      const pLat1 = utils.parseCoord(lat1);
      const pLng1 = utils.parseCoord(lng1);
      const pLat2 = utils.parseCoord(lat2);
      const pLng2 = utils.parseCoord(lng2);

      if (pLat1 === null || pLng1 === null || pLat2 === null || pLng2 === null) {
        return NaN;
      }

      const R = 6371000; // Radius bumi rata-rata dalam meter
      const toRad = (deg) => (deg * Math.PI) / 180;
      const dLat = toRad(pLat2 - pLat1);
      const dLng = toRad(pLng2 - pLng1);

      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(pLat1)) *
          Math.cos(toRad(pLat2)) *
          Math.sin(dLng / 2) *
          Math.sin(dLng / 2);

      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      return Math.round(R * c);
    },

    /**
     * Mengembalikan waktu saat ini secara akurat dalam zona waktu Asia/Jakarta (WIB).
     */
    getWibNow: function () {
      const now = new Date();
      const tz = "Asia/Jakarta";

      const partsFormatter = new Intl.DateTimeFormat("en-GB", {
        timeZone: tz,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
      });

      const parts = partsFormatter.formatToParts(now);
      const map = {};
      parts.forEach((p) => {
        map[p.type] = p.value;
      });

      const hour = map.hour === "24" ? "00" : map.hour;
      const dateStr = map.year + "-" + map.month + "-" + map.day;
      const timeStr = hour + ":" + map.minute + ":" + map.second;

      const dayShortEn = new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        weekday: "short"
      }).format(now);

      const dayMap = {
        Sun: "Minggu",
        Mon: "Senin",
        Tue: "Selasa",
        Wed: "Rabu",
        Thu: "Kamis",
        Fri: "Jumat",
        Sat: "Sabtu"
      };

      const monthNamesId = [
        "Januari",
        "Februari",
        "Maret",
        "April",
        "Mei",
        "Juni",
        "Juli",
        "Agustus",
        "September",
        "Oktober",
        "November",
        "Desember"
      ];

      const dayName = dayMap[dayShortEn] || "";
      const dayNum = parseInt(map.day, 10);
      const monthName = monthNamesId[parseInt(map.month, 10) - 1] || map.month;
      const displayFull =
        dayName + ", " + dayNum + " " + monthName + " " + map.year + " • " + timeStr + " WIB";

      return {
        dateStr: dateStr,
        dayName: dayName,
        timeStr: timeStr,
        timestampIso: dateStr + "T" + timeStr + "+07:00",
        displayFull: displayFull
      };
    },

    /**
     * Mengompres File, Blob, Image, atau Canvas menjadi Base64 JPEG ringan.
     */
    compressImage: function (fileOrCanvas, maxWidth, quality) {
      const targetMaxW = Number(maxWidth) || 800;
      const targetQuality = typeof quality === "number" ? quality : 0.78;

      return new Promise((resolve, reject) => {
        function processSourceElement(sourceEl, srcW, srcH) {
          let width = srcW;
          let height = srcH;

          if (width > targetMaxW) {
            height = Math.round((height * targetMaxW) / width);
            width = targetMaxW;
          }

          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;

          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(sourceEl, 0, 0, width, height);

          const dataUrl = canvas.toDataURL("image/jpeg", targetQuality);
          resolve(dataUrl);
        }

        if (fileOrCanvas instanceof HTMLCanvasElement) {
          processSourceElement(
            fileOrCanvas,
            fileOrCanvas.width || targetMaxW,
            fileOrCanvas.height || targetMaxW
          );
          return;
        }

        if (fileOrCanvas instanceof HTMLImageElement) {
          if (fileOrCanvas.complete && fileOrCanvas.naturalWidth > 0) {
            processSourceElement(
              fileOrCanvas,
              fileOrCanvas.naturalWidth,
              fileOrCanvas.naturalHeight
            );
          } else {
            fileOrCanvas.onload = () =>
              processSourceElement(
                fileOrCanvas,
                fileOrCanvas.naturalWidth,
                fileOrCanvas.naturalHeight
              );
            fileOrCanvas.onerror = () => reject(new Error("Gagal memuat elemen gambar."));
          }
          return;
        }

        if (fileOrCanvas instanceof Blob) {
          const reader = new FileReader();
          reader.onload = function (e) {
            const img = new Image();
            img.onload = function () {
              processSourceElement(img, img.naturalWidth, img.naturalHeight);
            };
            img.onerror = function () {
              reject(new Error("File gambar tidak valid."));
            };
            img.src = e.target.result;
          };
          reader.onerror = function () {
            reject(new Error("Gagal membaca file gambar."));
          };
          reader.readAsDataURL(fileOrCanvas);
          return;
        }

        reject(new Error("Tipe input gambar tidak didukung untuk kompresi."));
      });
    },

    /**
     * Menampilkan notifikasi toast melayang.
     */
    showToast: function (msg, type, duration) {
      const container = document.getElementById("toast-container");
      if (!container) return;

      const toastType = type || "info";
      const timeoutMs = Number(duration) || 3400;

      const iconMap = {
        success: "fa-circle-check",
        error: "fa-circle-exclamation",
        warning: "fa-triangle-exclamation",
        info: "fa-circle-info"
      };

      const toast = document.createElement("div");
      toast.className = "toast-item toast-" + toastType;
      toast.innerHTML =
        '<i class="fa-solid ' +
        (iconMap[toastType] || iconMap.info) +
        '"></i><span>' +
        escapeHtml(String(msg || "")) +
        "</span>";

      container.appendChild(toast);

      setTimeout(() => {
        toast.style.opacity = "0";
        toast.style.transform = "translateY(-8px)";
        toast.style.transition = "all 0.25s ease";
        setTimeout(() => {
          if (toast.parentNode) {
            toast.parentNode.removeChild(toast);
          }
        }, 260);
      }, timeoutMs);
    },

    /**
     * Menampilkan dialog konfirmasi global berbasis Promise / callback.
     */
    confirmDialog: function (title, message, onConfirm, options) {
      const opts = options || {};
      const confirmText = opts.confirmText || "Ya, Lanjutkan";
      const cancelText = opts.cancelText || "Batal";
      const confirmClass = opts.danger ? "btn-danger" : "btn-primary";

      return new Promise((resolve) => {
        const html =
          '<div class="modal-header">' +
          '<h3 class="modal-title">' +
          escapeHtml(title || "Konfirmasi") +
          "</h3>" +
          '<button type="button" class="modal-close-btn" id="modal-btn-x" aria-label="Tutup">' +
          '<i class="fa-solid fa-xmark"></i>' +
          "</button>" +
          "</div>" +
          '<div class="modal-body">' +
          escapeHtml(message || "") +
          "</div>" +
          '<div class="modal-footer">' +
          '<button type="button" class="btn btn-outline btn-sm" id="modal-btn-cancel">' +
          escapeHtml(cancelText) +
          "</button>" +
          '<button type="button" class="btn ' +
          confirmClass +
          ' btn-sm" id="modal-btn-ok">' +
          escapeHtml(confirmText) +
          "</button>" +
          "</div>";

        openModal(html);

        const cleanup = (confirmed) => {
          closeModal();
          if (confirmed && typeof onConfirm === "function") {
            onConfirm();
          }
          resolve(confirmed);
        };

        const btnOk = document.getElementById("modal-btn-ok");
        const btnCancel = document.getElementById("modal-btn-cancel");
        const btnX = document.getElementById("modal-btn-x");

        if (btnOk) {
          btnOk.addEventListener("click", () => {
            playSound("click");
            cleanup(true);
          });
        }
        if (btnCancel) {
          btnCancel.addEventListener("click", () => {
            playSound("click");
            cleanup(false);
          });
        }
        if (btnX) {
          btnX.addEventListener("click", () => cleanup(false));
        }
      });
    },

    escapeHtml: escapeHtml
  };

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /**
   * ==========================================================================
   * 5. MODAL GLOBAL HELPER
   * ==========================================================================
   */
  function openModal(innerHtml) {
    const modal = document.getElementById("global-modal");
    const dialog = document.getElementById("global-modal-dialog");
    if (!modal || !dialog) return;
    dialog.innerHTML = innerHtml;
    modal.classList.remove("hidden");
  }

  function closeModal() {
    const modal = document.getElementById("global-modal");
    const dialog = document.getElementById("global-modal-dialog");
    if (!modal || !dialog) return;
    modal.classList.add("hidden");
    dialog.innerHTML = "";
  }

  /**
   * ==========================================================================
   * 6. KOMUNIKASI API GOOGLE APPS SCRIPT & SINKRONISASI
   * ==========================================================================
   */
  const state = {
    config: Object.assign({}, DEFAULT_CONFIG_STATE),
    guru: [],
    presensi: [],
    isOnline: navigator.onLine,
    isSyncing: false,
    activeTab: "presensi",
    outboxCount: 0,
    serverTimeWib: ""
  };

  async function apiGet(action, params) {
    const baseUrl = window.AppConfig.getApiUrl();
    if (!baseUrl) {
      throw new Error("URL Web App Google Apps Script belum diatur.");
    }

    const urlObj = new URL(baseUrl);
    urlObj.searchParams.set("action", action || "bootstrap");
    if (params && typeof params === "object") {
      Object.keys(params).forEach((k) => {
        if (params[k] !== undefined && params[k] !== null) {
          urlObj.searchParams.set(k, String(params[k]));
        }
      });
    }

    const response = await fetch(urlObj.toString(), {
      method: "GET",
      redirect: "follow"
    });

    if (!response.ok) {
      throw new Error("HTTP Error " + response.status);
    }

    return await response.json();
  }

  async function apiPost(action, payload) {
  const baseUrl =
    (window.AppConfig && typeof window.AppConfig.getApiUrl === "function"
      ? window.AppConfig.getApiUrl()
      : "") ||
    window.DEFAULT_API_URL ||
    "";

  if (!baseUrl) {
    throw new Error("URL Web App Google Apps Script belum diatur.");
  }

  const cleanPayload = payload && typeof payload === "object" ? payload : {};
  const bodyObj = Object.assign(
    {},
    cleanPayload,
    { action: action, payload: cleanPayload }
  );

  const response = await fetch(baseUrl, {
    method: "POST",
    redirect: "follow",
    headers: {
      "Content-Type": "text/plain;charset=utf-8"
    },
    body: JSON.stringify(bodyObj)
  });

  if (!response.ok) {
    throw new Error("HTTP Error " + response.status);
  }

  const rawText = await response.text();
  let result;
  try {
    result = JSON.parse(rawText);
  } catch (e) {
    throw new Error("Server GAS mengembalikan respons non-JSON (cek fungsi doPost di Code.gs).");
  }

  if (result && (result.success === false || result.ok === false || result.status === "error")) {
    throw new Error(result.error || result.message || "Gagal memproses permintaan di server.");
  }

  return result;
}

  function applyBranding() {
    const cfg = state.config || DEFAULT_CONFIG_STATE;
    const appTitle = cfg.app_title || "PRESENSI GURU";
    const appSubtitle = cfg.app_subtitle || "SMP N 1 Mekarjaya";
    const splashTitle = cfg.splash_title || appTitle;
    const splashSubtitle = cfg.splash_subtitle || appSubtitle;

    document.title = appTitle + " — " + appSubtitle;

    const setText = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };

    setText("splash-title-text", splashTitle);
    setText("splash-subtitle-text", splashSubtitle);
    setText("setup-title-text", appTitle);
    setText("setup-subtitle-text", appSubtitle + " — Aktivasi Perangkat");
    setText("header-title-text", appTitle);
    setText("header-subtitle-text", appSubtitle);

    const logoSrc = cfg.logo_sekolah
      ? window.AppConfig.resolveAssetUrl(cfg.logo_sekolah)
      : window.AppConfig.resolveAssetUrl("assets/logo-sekolah.png");

    ["splash-logo-img", "setup-logo-img", "header-logo-img"].forEach((imgId) => {
      const imgEl = document.getElementById(imgId);
      if (imgEl && logoSrc) {
        imgEl.src = logoSrc;
      }
    });
  }

  function updateNetworkIndicator() {
    state.isOnline = navigator.onLine;
    const pill = document.getElementById("network-status-pill");
    const label = document.getElementById("network-status-label");
    if (!pill || !label) return;

    if (state.isOnline) {
      pill.classList.remove("is-offline");
      pill.classList.add("is-online");
      label.textContent = "Online";
    } else {
      pill.classList.remove("is-online");
      pill.classList.add("is-offline");
      label.textContent = "Offline";
    }
  }

  function updateOutboxIndicator(count) {
    state.outboxCount = Number(count) || 0;
    const badge = document.getElementById("outbox-count-badge");
    if (!badge) return;

    if (state.outboxCount > 0) {
      badge.textContent = String(state.outboxCount);
      badge.classList.remove("hidden");
    } else {
      badge.textContent = "0";
      badge.classList.add("hidden");
    }
  }

  function setSyncingState(isSyncing) {
    state.isSyncing = Boolean(isSyncing);
    const btn = document.getElementById("btn-header-sync");
    if (btn) {
      btn.classList.toggle("is-syncing", state.isSyncing);
      btn.disabled = state.isSyncing;
    }
  }

  async function syncBootstrap(silent) {
    // Muat cache lokal terlebih dahulu agar tampilan langsung terisi
    const cached = await offlineDB.getBootstrapCache();
    if (cached && typeof cached === "object") {
      if (cached.config) {
        state.config = Object.assign({}, DEFAULT_CONFIG_STATE, cached.config);
      }
      if (Array.isArray(cached.guru)) {
        state.guru = cached.guru;
      }
      if (Array.isArray(cached.presensi)) {
        state.presensi = cached.presensi;
      }
      if (cached.server_time_wib) {
        state.serverTimeWib = cached.server_time_wib;
      }
      applyBranding();
    }

    const pendingCount = await offlineDB.countOutbox();
    updateOutboxIndicator(pendingCount);

    if (!navigator.onLine) {
      if (!silent) {
        utils.showToast("Perangkat sedang offline. Menampilkan data cache lokal.", "warning");
      }
      emit("data-updated", state);
      return state;
    }

    if (!window.AppConfig.isApiConfigured()) {
      if (!silent) {
        utils.showToast("URL Web App GAS belum diatur di js/config.js atau menu Admin.", "info");
      }
      emit("data-updated", state);
      return state;
    }

    setSyncingState(true);
    try {
      // Kirim antrean offline jika ada sebelum mengambil data terbaru
      if (pendingCount > 0) {
        await offlineDB.flushOutbox({ skipSyncAfter: true });
      }

      const res = await apiGet("bootstrap");
      if (res && res.status === "ok") {
        state.config = Object.assign({}, DEFAULT_CONFIG_STATE, res.config || {});
        state.guru = Array.isArray(res.guru) ? res.guru : [];
        state.presensi = Array.isArray(res.presensi) ? res.presensi : [];
        state.serverTimeWib = res.server_time_wib || "";

        await offlineDB.saveBootstrapCache({
          config: state.config,
          guru: state.guru,
          presensi: state.presensi,
          server_time_wib: state.serverTimeWib
        });

        applyBranding();
        emit("data-updated", state);

        if (!silent) {
          utils.showToast("Data berhasil disinkronkan dengan server.", "success");
        }
      } else if (res && res.message && !silent) {
        utils.showToast(res.message, "error");
      }
    } catch (err) {
      if (!silent) {
        utils.showToast("Gagal terhubung ke server. Menggunakan cache offline.", "warning");
      }
      emit("data-updated", state);
    } finally {
      setSyncingState(false);
    }

    return state;
  }

  /**
   * ==========================================================================
   * 7. SISTEM PLUGIN MODULAR & NAVIGASI TAB (App.registerModule, App.navigate)
   * ==========================================================================
   */
  const modules = {};
  let isAppStarted = false;

  function renderDefaultModuleStub(tabName) {
    const viewEl = document.getElementById("view-" + tabName);
    if (!viewEl || viewEl.innerHTML.trim() !== "") return;

    const labels = {
      presensi: { icon: "fa-fingerprint", title: "Modul Presensi Guru", desc: "Siap menerima modul formulir & kamera presensi pada tahap berikutnya." },
      galeri: { icon: "fa-images", title: "Modul Galeri Kehadiran", desc: "Siap menampilkan dokumentasi foto presensi harian pada tahap berikutnya." },
      rekap: { icon: "fa-table-list", title: "Modul Rekap & Laporan", desc: "Siap menampilkan tabel rekapitulasi serta ekspor PDF/DOCX pada tahap berikutnya." },
      statistik: { icon: "fa-chart-pie", title: "Modul Statistik & Analisis AI", desc: "Siap menampilkan grafik kehadiran & evaluasi cerdas pada tahap berikutnya." },
      admin: { icon: "fa-user-shield", title: "Modul Panel Admin", desc: "Siap menampilkan pengelolaan data guru, lokasi GPS, & pengaturan pada tahap berikutnya." }
    };

    const info = labels[tabName] || { icon: "fa-layer-group", title: tabName, desc: "" };
    viewEl.innerHTML =
      '<div class="card">' +
      '<div class="card-header">' +
      '<h2 class="card-title"><i class="fa-solid ' + info.icon + '"></i> ' + escapeHtml(info.title) + "</h2>" +
      '<span class="badge badge-navy">Pondasi Siap</span>' +
      "</div>" +
      '<p style="color: var(--text-secondary); font-size: 0.9rem;">' + escapeHtml(info.desc) + "</p>" +
      "</div>";
  }

  function registerModule(name, moduleObj) {
    const tabName = String(name || "").trim().toLowerCase();
    if (!VALID_TABS.includes(tabName)) {
      console.warn("[App.registerModule] Nama tab tidak dikenali:", name);
      return;
    }

    modules[tabName] = {
      init: typeof moduleObj.init === "function" ? moduleObj.init : function () {},
      onShow: typeof moduleObj.onShow === "function" ? moduleObj.onShow : function () {},
      onHide: typeof moduleObj.onHide === "function" ? moduleObj.onHide : function () {},
      initialized: false
    };

    // Bersihkan stub bawaan jika modul nyata mendaftar
    const viewEl = document.getElementById("view-" + tabName);
    if (viewEl) {
      viewEl.innerHTML = "";
    }

    if (isAppStarted) {
      modules[tabName].init();
      modules[tabName].initialized = true;
      if (state.activeTab === tabName) {
        modules[tabName].onShow();
      }
    }
  }

  function navigate(tabName, options) {
    const target = String(tabName || "").trim().toLowerCase();
    const opts = options || {};
    if (!VALID_TABS.includes(target)) return;

    const prevTab = state.activeTab;

    // Panggil onHide() pada modul sebelumnya (penting untuk mengunci ulang tab Admin otomatis)
    if (prevTab && prevTab !== target && modules[prevTab]) {
      try {
        modules[prevTab].onHide();
      } catch (err) {
        console.error("[Module onHide Error][" + prevTab + "]:", err);
      }
    }

    // Perbarui visibilitas section
    VALID_TABS.forEach((tab) => {
      const sec = document.getElementById("view-" + tab);
      if (sec) {
        sec.classList.toggle("hidden", tab !== target);
      }
    });

    // Perbarui status aktif tombol navigasi bawah
    const navButtons = document.querySelectorAll(".bottom-nav .nav-item");
    navButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-tab") === target);
    });

    state.activeTab = target;

    if (!opts.silentSound) {
      playSound("click");
    }

    if (modules[target]) {
      if (!modules[target].initialized) {
        try {
          modules[target].init();
          modules[target].initialized = true;
        } catch (err) {
          console.error("[Module init Error][" + target + "]:", err);
        }
      }
      try {
        modules[target].onShow();
      } catch (err) {
        console.error("[Module onShow Error][" + target + "]:", err);
      }
    } else {
      renderDefaultModuleStub(target);
    }

    emit("tab-changed", { from: prevTab, to: target });
  }

  /**
   * ==========================================================================
   * 8. ALUR STARTUP, SPLASH SCREEN, FIRST TIME SETUP & FULLSCREEN API
   * ==========================================================================
   */
  function requestSafeFullscreen() {
    try {
      const docEl = document.documentElement;
      const reqFs =
        docEl.requestFullscreen ||
        docEl.webkitRequestFullscreen ||
        docEl.mozRequestFullScreen ||
        docEl.msRequestFullscreen;

      if (typeof reqFs === "function" && !document.fullscreenElement) {
        const promise = reqFs.call(docEl);
        if (promise && typeof promise.catch === "function") {
          promise.catch(() => {
            // Fallback aman untuk iOS Safari / browser yang membatasi fullscreen
          });
        }
      }
    } catch (err) {
      // Abaikan secara aman jika tidak didukung perangkat
    }
  }

  function enterMainShell() {
    const setupScreen = document.getElementById("setup-screen");
    const appShell = document.getElementById("app-shell");

    if (setupScreen) setupScreen.classList.add("hidden");
    if (appShell) appShell.classList.remove("hidden");

    isAppStarted = true;

    // Inisialisasi seluruh modul yang sudah terdaftar
    VALID_TABS.forEach((tab) => {
      if (modules[tab] && !modules[tab].initialized) {
        try {
          modules[tab].init();
          modules[tab].initialized = true;
        } catch (err) {
          console.error("[Module init Error][" + tab + "]:", err);
        }
      }
    });

    // Default tab aktif saat masuk: Presensi
    navigate("presensi", { silentSound: true });
  }

  function setupFirstTimeGate() {
    const setupScreen = document.getElementById("setup-screen");
    const setupForm = document.getElementById("setup-form");
    const codeInput = document.getElementById("setup-code-input");
    const errorBox = document.getElementById("setup-error-box");

    if (!setupScreen || !setupForm || !codeInput) {
      enterMainShell();
      return;
    }

    setupScreen.classList.remove("hidden");

    setupForm.addEventListener("submit", function (e) {
      e.preventDefault();
      const entered = String(codeInput.value || "").trim();
      const expected = String(state.config.setup_code || "diwantara01").trim();

      if (entered === expected && entered !== "") {
        playSound("success");
        if (errorBox) errorBox.classList.add("hidden");
        window.AppConfig.setSetupVerified(true);
        requestSafeFullscreen();
        enterMainShell();
      } else {
        playSound("error");
        if (errorBox) {
          errorBox.textContent = "Kode akses salah. Silakan periksa kembali kode sekolah Anda.";
          errorBox.classList.remove("hidden");
        }
        codeInput.focus();
      }
    });
  }

  function registerServiceWorkerSafely() {
    if (
      "serviceWorker" in navigator &&
      (window.location.protocol === "https:" ||
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1")
    ) {
      navigator.serviceWorker.register("./sw.js").catch(() => {
        // Abaikan jika registrasi SW gagal pada lingkungan lokal tertentu
      });
    }
  }

  function bindGlobalUiEvents() {
    // Klik tombol navigasi bawah
    const navButtons = document.querySelectorAll(".bottom-nav .nav-item");
    navButtons.forEach((btn) => {
      btn.addEventListener("click", function () {
        const targetTab = btn.getAttribute("data-tab");
        if (targetTab) {
          navigate(targetTab);
        }
      });
    });

    // Tombol sinkronisasi manual di Header
    const btnSync = document.getElementById("btn-header-sync");
    if (btnSync) {
      btnSync.addEventListener("click", async function () {
        playSound("click");
        if (!navigator.onLine) {
          utils.showToast("Tidak dapat sinkronisasi saat perangkat offline.", "warning");
          return;
        }
        await offlineDB.flushOutbox({ skipSyncAfter: true });
        await syncBootstrap(false);
      });
    }

    // Pemantau status koneksi jaringan
    window.addEventListener("online", async function () {
      updateNetworkIndicator();
      utils.showToast("Koneksi internet kembali online. Memeriksa sinkronisasi...", "info");
      await offlineDB.flushOutbox();
    });

    window.addEventListener("offline", function () {
      updateNetworkIndicator();
      utils.showToast("Koneksi terputus. Aplikasi beralih ke mode offline.", "warning");
    });

    // Tutup modal global saat klik area backdrop
    const modalBackdrop = document.getElementById("global-modal");
    if (modalBackdrop) {
      modalBackdrop.addEventListener("click", function (e) {
        if (e.target === modalBackdrop) {
          closeModal();
        }
      });
    }
  }

  async function bootstrapApp() {
    registerServiceWorkerSafely();
    updateNetworkIndicator();
    bindGlobalUiEvents();

    // Sinkronisasi awal (memuat cache IndexedDB + mengambil data server jika online)
    await syncBootstrap(true);

    // Tahan splash screen minimal 1.2 detik agar animasi tampil profesional
    setTimeout(() => {
      const splash = document.getElementById("splash-screen");
      if (splash) {
        splash.classList.add("splash-fade-out");
        setTimeout(() => {
          splash.classList.add("hidden");
        }, 460);
      }

      if (window.AppConfig.isSetupVerified()) {
        enterMainShell();
      } else {
        setupFirstTimeGate();
      }
    }, 1200);
  }

  /**
   * ==========================================================================
   * 9. EKSPOS OBJEK GLOBAL window.App
   * ==========================================================================
   */
  window.App = {
    state: state,
    modules: modules,
    offlineDB: offlineDB,
    utils: utils,
    registerModule: registerModule,
    navigate: navigate,
    syncBootstrap: syncBootstrap,
    apiGet: apiGet,
    apiPost: apiPost,
    playSound: playSound,
    applyBranding: applyBranding,
    openModal: openModal,
    closeModal: closeModal,
    on: on,
    off: off,
    emit: emit
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrapApp);
  } else {
    bootstrapApp();
  }
})();
