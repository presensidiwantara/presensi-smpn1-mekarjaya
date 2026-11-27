/**
 * ============================================================================
 * MODUL PRESENSI UTAMA: PRESENSI GURU — SMP N 1 MEKARJAYA
 * File: js/mod-presensi.js (Tahap 4)
 * Fitur: Waktu Real-Time WIB, GPS WatchPosition & Radius Sekolah, Kamera Live
 *        4:3 Portrait (Anti-Galeri), Form Kehadiran Dinamis, Penghitung 30 Kata,
 *        Validasi Anti-Duplikasi Harian, dan Antrean Offline IndexedDB.
 * ============================================================================
 */

(function () {
  "use strict";

  const VIEW_ID = "view-presensi";
  const LAST_GURU_STORAGE_KEY = "presensi_mekarjaya_last_guru_id";

  // State internal modul
  let clockTimerId = null;
  let gpsWatchId = null;
  let activeMediaStream = null;
  let currentFacingMode = "user"; // Default kamera depan

  let gpsState = {
    lat: null,
    lng: null,
    accuracy: null,
    distanceM: null,
    status: "searching", // searching | ready | error
    errorMsg: ""
  };

  let cameraState = {
    isStreaming: false,
    capturedDataUrl: "",
    errorMsg: ""
  };

  let formState = {
    guruSearch: "",
    guruId: "",
    kategori: "Hadir", // Hadir | Sakit | Izin | Dinas Luar
    subKategori: "Datang", // Datang | Pulang
    keterangan: "",
    tempat: "",
    catatan: "",
    isSubmitting: false
  };

  let outboxSnapshot = [];

  /**
   * Menyuntikkan CSS khusus Modul Presensi sekali saja.
   */
  function injectPresensiStyles() {
    if (document.getElementById("mod-presensi-styles")) return;

    const style = document.createElement("style");
    style.id = "mod-presensi-styles";
    style.textContent = `
      .prs-wib-banner {
        background: linear-gradient(135deg, var(--navy-900) 0%, var(--navy-700) 100%);
        color: #ffffff;
        border-radius: var(--radius-lg);
        padding: 16px 18px;
        margin-bottom: 14px;
        box-shadow: var(--shadow-md);
        border-left: 5px solid var(--gold-400);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .prs-wib-date {
        font-size: 0.84rem;
        font-weight: 600;
        color: #e2e8f0;
        margin-bottom: 2px;
      }
      .prs-wib-clock {
        font-size: 1.5rem;
        font-weight: 800;
        letter-spacing: 0.04em;
        color: var(--gold-400);
        font-variant-numeric: tabular-nums;
        line-height: 1.2;
      }
      .prs-wib-badge {
        background: rgba(255, 255, 255, 0.12);
        border: 1px solid rgba(255, 255, 255, 0.2);
        padding: 6px 10px;
        border-radius: var(--radius-md);
        font-size: 0.72rem;
        font-weight: 700;
        text-align: center;
        color: #ffffff;
        flex-shrink: 0;
      }
      .prs-gps-box {
        border-radius: var(--radius-md);
        padding: 12px 14px;
        font-size: 0.84rem;
        border: 1px solid var(--border-color);
        background: #f8fafc;
      }
      .prs-gps-box.is-in-range {
        background: var(--success-100);
        border-color: #6ee7b7;
        color: #065f46;
      }
      .prs-gps-box.is-out-range {
        background: var(--danger-100);
        border-color: #fca5a5;
        color: #991b1b;
      }
      .prs-gps-box.is-warning {
        background: var(--warning-100);
        border-color: #fcd34d;
        color: #92400e;
      }
      .prs-gps-coords {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 0.8rem;
        font-weight: 700;
        margin-bottom: 4px;
      }
      .prs-gps-distance {
        font-weight: 800;
        font-size: 0.88rem;
      }
      .prs-camera-stage {
        position: relative;
        width: 100%;
        max-width: 340px;
        margin: 0 auto 14px auto;
        aspect-ratio: 3 / 4;
        border-radius: var(--radius-lg);
        overflow: hidden;
        background: #090e1a;
        border: 2px solid var(--navy-800);
        box-shadow: var(--shadow-md);
      }
      .prs-camera-video,
      .prs-camera-photo {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
      .prs-camera-video.is-mirrored {
        transform: scaleX(-1);
      }
      .prs-camera-overlay-top {
        position: absolute;
        top: 10px;
        left: 10px;
        right: 10px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        z-index: 3;
      }
      .prs-cam-pill {
        background: rgba(9, 14, 26, 0.72);
        color: #ffffff;
        font-size: 0.72rem;
        font-weight: 700;
        padding: 5px 10px;
        border-radius: var(--radius-full);
        display: inline-flex;
        align-items: center;
        gap: 6px;
        backdrop-filter: blur(4px);
      }
      .prs-cam-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #10b981;
      }
      .prs-btn-switch-cam {
        width: 36px;
        height: 36px;
        border-radius: 50%;
        border: 1px solid rgba(255, 255, 255, 0.28);
        background: rgba(9, 14, 26, 0.75);
        color: #ffffff;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 0.95rem;
      }
      .prs-camera-guide {
        position: absolute;
        inset: 14px;
        border: 1.5px dashed rgba(255, 255, 255, 0.32);
        border-radius: var(--radius-md);
        pointer-events: none;
        z-index: 2;
      }
      .prs-camera-placeholder {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 20px;
        text-align: center;
        color: #cbd5e1;
        font-size: 0.84rem;
        gap: 10px;
      }
      .prs-camera-actions {
        display: flex;
        justify-content: center;
        gap: 10px;
        max-width: 340px;
        margin: 0 auto;
      }
      .prs-kat-grid {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 10px;
        margin-bottom: 14px;
      }
      .prs-kat-card {
        border: 2px solid var(--border-color);
        border-radius: var(--radius-md);
        padding: 13px 10px;
        background: #ffffff;
        cursor: pointer;
        text-align: center;
        transition: all 0.18s ease;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;
        font-family: inherit;
      }
      .prs-kat-card i {
        font-size: 1.3rem;
        color: var(--navy-700);
      }
      .prs-kat-card-title {
        font-size: 0.9rem;
        font-weight: 800;
        color: var(--navy-900);
      }
      .prs-kat-card-sub {
        font-size: 0.71rem;
        color: var(--text-secondary);
      }
      .prs-kat-card.active {
        border-color: var(--navy-900);
        background: var(--navy-50);
        box-shadow: 0 3px 10px rgba(30, 58, 138, 0.12);
      }
      .prs-kat-card.active i {
        color: var(--gold-600);
      }
      .prs-subkat-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
        margin-bottom: 14px;
      }
      .prs-subkat-btn {
        padding: 11px 12px;
        border-radius: var(--radius-md);
        border: 1.5px solid var(--border-strong);
        background: #ffffff;
        color: var(--text-secondary);
        font-family: inherit;
        font-size: 0.88rem;
        font-weight: 700;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        transition: all 0.18s ease;
      }
      .prs-subkat-btn.active {
        background: var(--navy-900);
        color: #ffffff;
        border-color: var(--navy-900);
      }
      .prs-word-counter {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 0.78rem;
        font-weight: 700;
        margin-top: 6px;
        padding: 6px 10px;
        border-radius: var(--radius-sm);
      }
      .prs-word-counter.is-insufficient {
        background: var(--warning-100);
        color: #92400e;
      }
      .prs-word-counter.is-sufficient {
        background: var(--success-100);
        color: #065f46;
      }
      .prs-daily-status-box {
        background: #f8fafc;
        border: 1px solid var(--border-color);
        border-radius: var(--radius-md);
        padding: 10px 12px;
        margin-bottom: 14px;
        font-size: 0.8rem;
      }
      .prs-status-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 6px;
      }
      .prs-radius-alert {
        background: var(--danger-100);
        color: #991b1b;
        border: 1.5px solid #f87171;
        border-radius: var(--radius-md);
        padding: 11px 13px;
        font-size: 0.84rem;
        font-weight: 700;
        margin-bottom: 14px;
        display: flex;
        align-items: flex-start;
        gap: 9px;
      }
    `;
    document.head.appendChild(style);
  }

  /**
   * ==========================================================================
   * 1. UTILITAS INTERNAL (KOORDINAT, KATA, DUPLIKASI HARIAN, DEVICE INFO)
   * ==========================================================================
   */
  function formatCoordDisplay(num) {
    if (num === null || num === undefined || !Number.isFinite(num)) return "";
    return Number(num).toFixed(6).replace(/,/g, ".");
  }

  function countWords(text) {
    const cleaned = String(text || "").trim();
    if (!cleaned) return 0;
    return cleaned.split(/\s+/).filter(Boolean).length;
  }

  function getDeviceInfoSummary() {
    const ua = navigator.userAgent || "";
    const platform = navigator.platform || "Unknown";
    let browser = "Browser";
    if (/Edg\//i.test(ua)) browser = "Edge";
    else if (/Chrome\//i.test(ua)) browser = "Chrome";
    else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = "Safari";
    else if (/Firefox\//i.test(ua)) browser = "Firefox";

    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ? "Mobile" : "Desktop";
    return isMobile + " | " + platform + " | " + browser;
  }

  function getSchoolGeoConfig() {
    const cfg = App.state.config || {};
    const centerLat = App.utils.parseCoord(cfg.center_lat);
    const centerLng = App.utils.parseCoord(cfg.center_lng);
    const parsedRad = Number(String(cfg.radius_m || "500").trim().replace(/,/g, "."));
    const radiusM = Number.isFinite(parsedRad) && parsedRad > 0 ? Math.round(parsedRad) : 500;

    return {
      centerLat: centerLat,
      centerLng: centerLng,
      radiusM: radiusM,
      isConfigured: centerLat !== null && centerLng !== null
    };
  }

  function recalculateDistance() {
    const school = getSchoolGeoConfig();
    if (
      school.isConfigured &&
      gpsState.lat !== null &&
      gpsState.lng !== null
    ) {
      const dist = App.utils.haversineMeters(
        gpsState.lat,
        gpsState.lng,
        school.centerLat,
        school.centerLng
      );
      gpsState.distanceM = Number.isFinite(dist) ? dist : null;
    } else {
      gpsState.distanceM = null;
    }
  }

  /**
   * Mengecek apakah guru terpilih sudah memiliki presensi dengan jenis yang sama
   * pada tanggal WIB hari ini (baik di data server maupun di antrean offline).
   */
  function findTodayDuplicateRecord(guruId, kategori, subKategori) {
    if (!guruId) return null;

    const todayWib = App.utils.getWibNow().dateStr;
    const targetKat = String(kategori || "").trim().toLowerCase();
    const targetSub = String(subKategori || "").trim().toLowerCase();

    const isMatch = (recKatRaw, recSubRaw) => {
      const rKat = String(recKatRaw || "").trim().toLowerCase();
      const rSub = String(recSubRaw || "").trim().toLowerCase();
      if (targetKat === "sakit" || targetKat === "izin") {
        return rKat === targetKat;
      }
      return rKat === targetKat && rSub === targetSub;
    };

    // 1. Cek data dari server / cache bootstrap
    const serverRecords = Array.isArray(App.state.presensi) ? App.state.presensi : [];
    for (let i = 0; i < serverRecords.length; i++) {
      const rec = serverRecords[i];
      if (
        String(rec.tanggal || "").trim() === todayWib &&
        String(rec.guru_id || "").trim() === guruId &&
        isMatch(rec.kategori, rec.sub_kategori)
      ) {
        return { source: "server", waktu: rec.waktu || "" };
      }
    }

    // 2. Cek antrean offline di IndexedDB Outbox
    for (let i = 0; i < outboxSnapshot.length; i++) {
      const item = outboxSnapshot[i];
      if (item && item.action === "submitPresensi" && item.payload) {
        const p = item.payload;
        const queuedDate = String(item.queued_at_wib || "").substring(0, 10);
        if (
          queuedDate === todayWib &&
          String(p.guru_id || "").trim() === guruId &&
          isMatch(p.kategori, p.sub_kategori)
        ) {
          return { source: "offline", waktu: String(item.queued_at_wib || "").substring(11) };
        }
      }
    }

    return null;
  }

  /**
   * Mengambil daftar seluruh presensi guru terpilih pada tanggal WIB hari ini.
   */
  function getTodayRecordsForGuru(guruId) {
    if (!guruId) return [];
    const todayWib = App.utils.getWibNow().dateStr;
    const list = [];

    const serverRecords = Array.isArray(App.state.presensi) ? App.state.presensi : [];
    serverRecords.forEach((rec) => {
      if (
        String(rec.tanggal || "").trim() === todayWib &&
        String(rec.guru_id || "").trim() === guruId
      ) {
        const label = rec.sub_kategori
          ? rec.kategori + " - " + rec.sub_kategori
          : rec.kategori;
        list.push({
          label: label,
          waktu: rec.waktu || "",
          offline: false
        });
      }
    });

    outboxSnapshot.forEach((item) => {
      if (item && item.action === "submitPresensi" && item.payload) {
        const p = item.payload;
        const queuedDate = String(item.queued_at_wib || "").substring(0, 10);
        if (queuedDate === todayWib && String(p.guru_id || "").trim() === guruId) {
          const label = p.sub_kategori
            ? p.kategori + " - " + p.sub_kategori
            : p.kategori;
          list.push({
            label: label,
            waktu: String(item.queued_at_wib || "").substring(11),
            offline: true
          });
        }
      }
    });

    return list;
  }

  async function refreshOutboxSnapshot() {
    outboxSnapshot = await App.offlineDB.getAllOutbox();
    const badge = document.getElementById("outbox-count-badge");
    App.state.outboxCount = outboxSnapshot.length;
    if (badge) {
      if (outboxSnapshot.length > 0) {
        badge.textContent = String(outboxSnapshot.length);
        badge.classList.remove("hidden");
      } else {
        badge.textContent = "0";
        badge.classList.add("hidden");
      }
    }
  }

  /**
   * ==========================================================================
   * 2. WAKTU REAL-TIME WIB
   * ==========================================================================
   */
  function updateClockDom() {
    const wib = App.utils.getWibNow();
    const dateEl = document.getElementById("prs-wib-date-text");
    const clockEl = document.getElementById("prs-wib-clock-text");

    if (dateEl) {
      const parts = wib.displayFull.split("•");
      dateEl.textContent = (parts[0] || "").trim();
    }
    if (clockEl) {
      clockEl.textContent = wib.timeStr + " WIB";
    }
  }

  function startClockTimer() {
    stopClockTimer();
    updateClockDom();
    clockTimerId = setInterval(updateClockDom, 1000);
  }

  function stopClockTimer() {
    if (clockTimerId !== null) {
      clearInterval(clockTimerId);
      clockTimerId = null;
    }
  }

  /**
   * ==========================================================================
   * 3. PELACAKAN GPS OTOMATIS (watchPosition)
   * ==========================================================================
   */
  function startGpsWatch() {
    stopGpsWatch();

    if (!("geolocation" in navigator)) {
      gpsState.status = "error";
      gpsState.errorMsg = "Perangkat atau browser ini tidak mendukung GPS Geolocation.";
      updateGpsDom();
      return;
    }

    gpsState.status = gpsState.lat !== null ? "ready" : "searching";
    gpsState.errorMsg = "";
    updateGpsDom();

    gpsWatchId = navigator.geolocation.watchPosition(
      function (pos) {
        gpsState.lat = App.utils.parseCoord(pos.coords.latitude.toFixed(6));
        gpsState.lng = App.utils.parseCoord(pos.coords.longitude.toFixed(6));
        gpsState.accuracy = Math.round(pos.coords.accuracy || 0);
        gpsState.status = "ready";
        gpsState.errorMsg = "";
        recalculateDistance();
        updateGpsDom();
        updateDynamicFormSections();
      },
      function (err) {
        gpsState.status = "error";
        if (err.code === 1) {
          gpsState.errorMsg = "Izin lokasi GPS ditolak. Aktifkan izin lokasi pada browser/HP Anda.";
        } else if (err.code === 2) {
          gpsState.errorMsg = "Sinyal satelit GPS tidak ditemukan. Pastikan GPS/Lokasi HP aktif.";
        } else {
          gpsState.errorMsg = "Waktu pencarian GPS habis. Tekan tombol Segarkan GPS.";
        }
        updateGpsDom();
        updateDynamicFormSections();
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 15000
      }
    );
  }

  function stopGpsWatch() {
    if (gpsWatchId !== null && "geolocation" in navigator) {
      navigator.geolocation.clearWatch(gpsWatchId);
      gpsWatchId = null;
    }
  }

  function forceRefreshGpsOnce() {
    App.playSound("click");
    if (!("geolocation" in navigator)) {
      App.utils.showToast("Browser tidak mendukung GPS.", "error");
      return;
    }

    const btn = document.getElementById("btn-prs-refresh-gps");
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>Melacak...</span>';
    }

    navigator.geolocation.getCurrentPosition(
      function (pos) {
        gpsState.lat = App.utils.parseCoord(pos.coords.latitude.toFixed(6));
        gpsState.lng = App.utils.parseCoord(pos.coords.longitude.toFixed(6));
        gpsState.accuracy = Math.round(pos.coords.accuracy || 0);
        gpsState.status = "ready";
        gpsState.errorMsg = "";
        recalculateDistance();
        updateGpsDom();
        updateDynamicFormSections();
        App.playSound("success");
        App.utils.showToast("Koordinat GPS berhasil diperbarui.", "success");

        if (btn) {
          btn.disabled = false;
          btn.innerHTML = '<i class="fa-solid fa-rotate"></i><span>Segarkan GPS</span>';
        }
      },
      function (err) {
        gpsState.status = "error";
        gpsState.errorMsg =
          err.code === 1
            ? "Izin lokasi GPS ditolak oleh perangkat."
            : "Gagal mengunci sinyal GPS saat ini.";
        updateGpsDom();
        updateDynamicFormSections();
        App.playSound("error");
        App.utils.showToast(gpsState.errorMsg, "error");

        if (btn) {
          btn.disabled = false;
          btn.innerHTML = '<i class="fa-solid fa-rotate"></i><span>Segarkan GPS</span>';
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 15000
      }
    );
  }

  function updateGpsDom() {
    const box = document.getElementById("prs-gps-status-box");
    if (!box) return;

    const esc = App.utils.escapeHtml;
    const school = getSchoolGeoConfig();

    if (!school.isConfigured) {
      box.className = "prs-gps-box is-warning";
      const coordLine =
        gpsState.lat !== null && gpsState.lng !== null
          ? '<div class="prs-gps-coords">Koordinat Anda: ' +
            formatCoordDisplay(gpsState.lat) +
            ", " +
            formatCoordDisplay(gpsState.lng) +
            " (±" +
            gpsState.accuracy +
            " m)</div>"
          : "";
      box.innerHTML =
        coordLine +
        '<div class="prs-gps-distance"><i class="fa-solid fa-triangle-exclamation"></i> Peringatan: Titik pusat lokasi sekolah belum diatur oleh Admin.</div>' +
        '<div style="font-size: 0.76rem; margin-top: 3px;">Presensi kategori Hadir memerlukan koordinat sekolah yang telah dikunci Admin.</div>';
      return;
    }

    if (gpsState.status === "searching" && gpsState.lat === null) {
      box.className = "prs-gps-box";
      box.innerHTML =
        '<div style="display: flex; align-items: center; gap: 8px; font-weight: 700; color: var(--navy-800);">' +
        '<i class="fa-solid fa-satellite-dish fa-beat"></i>' +
        "<span>Sedang mengunci titik koordinat GPS Anda...</span>" +
        "</div>" +
        '<div style="font-size: 0.76rem; color: var(--text-secondary); margin-top: 3px;">Pusat Sekolah: ' +
        formatCoordDisplay(school.centerLat) +
        ", " +
        formatCoordDisplay(school.centerLng) +
        " (Radius: " +
        school.radiusM +
        " m)</div>";
      return;
    }

    if (gpsState.status === "error" && gpsState.lat === null) {
      box.className = "prs-gps-box is-out-range";
      box.innerHTML =
        '<div class="prs-gps-distance"><i class="fa-solid fa-location-crosshairs"></i> ' +
        esc(gpsState.errorMsg || "Gagal mendeteksi lokasi GPS.") +
        "</div>";
      return;
    }

    const coordStr = formatCoordDisplay(gpsState.lat) + ", " + formatCoordDisplay(gpsState.lng);
    const dist = gpsState.distanceM;
    const inRange = dist !== null && dist <= school.radiusM;

    box.className = "prs-gps-box " + (inRange ? "is-in-range" : "is-out-range");
    box.innerHTML =
      '<div class="prs-gps-coords"><i class="fa-solid fa-location-dot"></i> ' +
      esc(coordStr) +
      ' <span style="font-weight: 500;">(Akurasi ±' +
      esc(String(gpsState.accuracy || 0)) +
      " m)</span></div>" +
      '<div class="prs-gps-distance">' +
      (inRange
        ? '<i class="fa-solid fa-circle-check"></i> Jarak: ' + dist + " meter — Dalam Radius Sekolah (Maks " + school.radiusM + " m)"
        : '<i class="fa-solid fa-circle-xmark"></i> Jarak: ' + dist + " meter — Di Luar Radius Sekolah (Maks " + school.radiusM + " m)") +
      "</div>";
  }

  /**
   * ==========================================================================
   * 4. KAMERA LIVE RASIO 4:3 PORTRAIT (BLOKIR GALERI)
   * ==========================================================================
   */
  async function startCamera() {
    stopCamera();

    if (cameraState.capturedDataUrl) {
      updateCameraDom();
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      cameraState.isStreaming = false;
      cameraState.errorMsg = "Browser atau perangkat ini tidak mendukung akses kamera langsung.";
      updateCameraDom();
      return;
    }

    cameraState.errorMsg = "";
    updateCameraDom();

    try {
      const constraints = {
        audio: false,
        video: {
          facingMode: { ideal: currentFacingMode },
          width: { ideal: 960 },
          height: { ideal: 1280 }
        }
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      activeMediaStream = stream;
      cameraState.isStreaming = true;
      cameraState.errorMsg = "";
      updateCameraDom();

      const videoEl = document.getElementById("prs-camera-video");
      if (videoEl) {
        videoEl.srcObject = stream;
        await videoEl.play().catch(() => {});
      }
    } catch (err) {
      cameraState.isStreaming = false;
      if (err && err.name === "NotAllowedError") {
        cameraState.errorMsg = "Izin kamera ditolak. Izinkan akses kamera pada pengaturan browser Anda.";
      } else if (err && err.name === "NotFoundError") {
        cameraState.errorMsg = "Perangkat kamera tidak ditemukan pada HP/komputer ini.";
      } else {
        cameraState.errorMsg = "Kamera sedang digunakan aplikasi lain atau gagal dibuka.";
      }
      updateCameraDom();
    }
  }

  function stopCamera() {
    if (activeMediaStream) {
      try {
        activeMediaStream.getTracks().forEach((track) => track.stop());
      } catch (err) {
        // Abaikan error saat menghentikan track
      }
      activeMediaStream = null;
    }
    const videoEl = document.getElementById("prs-camera-video");
    if (videoEl) {
      videoEl.srcObject = null;
    }
    cameraState.isStreaming = false;
  }

  function switchCameraFacing() {
    App.playSound("click");
    currentFacingMode = currentFacingMode === "user" ? "environment" : "user";
    cameraState.capturedDataUrl = "";
    startCamera();
  }

  /**
   * Memotong frame video menjadi rasio 4:3 portrait (lebar:tinggi = 3:4)
   * menggunakan HTML5 Canvas saat tombol "Ambil Foto" ditekan.
   */
  function capturePortrait4x3Photo() {
    const videoEl = document.getElementById("prs-camera-video");
    if (!videoEl || !cameraState.isStreaming || !videoEl.videoWidth || !videoEl.videoHeight) {
      App.playSound("error");
      App.utils.showToast("Kamera belum siap. Tunggu gambar muncul terlebih dahulu.", "warning");
      return;
    }

    App.playSound("shutter");

    const vw = videoEl.videoWidth;
    const vh = videoEl.videoHeight;
    const targetRatio = 3 / 4; // Lebar : Tinggi = 3 : 4 (4:3 portrait)

    let sx = 0;
    let sy = 0;
    let sw = vw;
    let sh = vh;

    if (vw / vh > targetRatio) {
      // Video lebih lebar dari 3:4 -> potong kiri dan kanan secara simetris
      sh = vh;
      sw = Math.round(vh * targetRatio);
      sx = Math.round((vw - sw) / 2);
      sy = 0;
    } else {
      // Video lebih tinggi dari 3:4 -> potong atas dan bawah secara simetris
      sw = vw;
      sh = Math.round(vw / targetRatio);
      sx = 0;
      sy = Math.round((vh - sh) / 2);
    }

    const outWidth = 600;
    const outHeight = 800; // Rasio presisi 3:4 portrait

    const canvas = document.createElement("canvas");
    canvas.width = outWidth;
    canvas.height = outHeight;

    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(0, 0, outWidth, outHeight);

    ctx.save();
    if (currentFacingMode === "user") {
      ctx.translate(outWidth, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, outWidth, outHeight);
    ctx.restore();

    cameraState.capturedDataUrl = canvas.toDataURL("image/jpeg", 0.82);
    stopCamera();
    updateCameraDom();
    updateSubmitButtonState();
    App.utils.showToast("Swafoto 4:3 portrait berhasil diambil.", "success");
  }

  function retakePhoto() {
    App.playSound("click");
    cameraState.capturedDataUrl = "";
    updateSubmitButtonState();
    startCamera();
  }

  function updateCameraDom() {
    const stage = document.getElementById("prs-camera-stage");
    const actions = document.getElementById("prs-camera-actions");
    if (!stage || !actions) return;

    const esc = App.utils.escapeHtml;

    if (cameraState.capturedDataUrl) {
      stage.innerHTML =
        '<div class="prs-camera-overlay-top">' +
        '<span class="prs-cam-pill"><i class="fa-solid fa-check-circle" style="color:#10b981;"></i> HASIL FOTO 4:3</span>' +
        "</div>" +
        '<img src="' + cameraState.capturedDataUrl + '" alt="Hasil Foto Presensi" class="prs-camera-photo" />';

      actions.innerHTML =
        '<button type="button" id="btn-prs-retake-photo" class="btn btn-outline btn-block">' +
        '<i class="fa-solid fa-camera-rotate"></i>' +
        "<span>Foto Ulang</span>" +
        "</button>";

      const btnRetake = document.getElementById("btn-prs-retake-photo");
      if (btnRetake) {
        btnRetake.addEventListener("click", retakePhoto);
      }
      return;
    }

    if (cameraState.errorMsg) {
      stage.innerHTML =
        '<div class="prs-camera-placeholder">' +
        '<i class="fa-solid fa-video-slash" style="font-size: 2rem; color: #f87171;"></i>' +
        '<div style="font-weight: 700; color: #ffffff;">Kamera Tidak Aktif</div>' +
        "<div>" + esc(cameraState.errorMsg) + "</div>" +
        "</div>";

      actions.innerHTML =
        '<button type="button" id="btn-prs-retry-cam" class="btn btn-primary btn-block">' +
        '<i class="fa-solid fa-video"></i>' +
        "<span>Aktifkan Kamera</span>" +
        "</button>";

      const btnRetry = document.getElementById("btn-prs-retry-cam");
      if (btnRetry) {
        btnRetry.addEventListener("click", function () {
          App.playSound("click");
          startCamera();
        });
      }
      return;
    }

    const mirrorCls = currentFacingMode === "user" ? " is-mirrored" : "";
    const camModeLabel = currentFacingMode === "user" ? "Kamera Depan (4:3)" : "Kamera Belakang (4:3)";

    stage.innerHTML =
      '<div class="prs-camera-overlay-top">' +
      '<span class="prs-cam-pill"><span class="prs-cam-dot"></span> ' + camModeLabel + "</span>" +
      '<button type="button" id="btn-prs-switch-cam" class="prs-btn-switch-cam" title="Ganti Kamera Depan/Belakang" aria-label="Ganti Kamera">' +
      '<i class="fa-solid fa-camera-rotate"></i>' +
      "</button>" +
      "</div>" +
      '<div class="prs-camera-guide"></div>' +
      '<video id="prs-camera-video" class="prs-camera-video' + mirrorCls + '" autoplay playsinline muted></video>';

    actions.innerHTML =
      '<button type="button" id="btn-prs-capture-photo" class="btn btn-gold btn-block">' +
      '<i class="fa-solid fa-camera"></i>' +
      "<span>Ambil Foto</span>" +
      "</button>";

    const btnSwitch = document.getElementById("btn-prs-switch-cam");
    if (btnSwitch) {
      btnSwitch.addEventListener("click", switchCameraFacing);
    }

    const btnCapture = document.getElementById("btn-prs-capture-photo");
    if (btnCapture) {
      btnCapture.addEventListener("click", capturePortrait4x3Photo);
    }

    const videoEl = document.getElementById("prs-camera-video");
    if (videoEl && activeMediaStream) {
      videoEl.srcObject = activeMediaStream;
      videoEl.play().catch(() => {});
    }
  }

  /**
   * ==========================================================================
   * 5. RENDER UI UTAMA & FORM ISIAN PRESENSI
   * ==========================================================================
   */
  function renderFullView() {
    const container = document.getElementById(VIEW_ID);
    if (!container) return;

    const wib = App.utils.getWibNow();
    const datePart = (wib.displayFull.split("•")[0] || "").trim();

    container.innerHTML =
      // 1A. KARTU WAKTU REAL-TIME WIB
      '<div class="prs-wib-banner">' +
      "<div>" +
      '<div id="prs-wib-date-text" class="prs-wib-date">' + App.utils.escapeHtml(datePart) + "</div>" +
      '<div id="prs-wib-clock-text" class="prs-wib-clock">' + App.utils.escapeHtml(wib.timeStr) + " WIB</div>" +
      "</div>" +
      '<div class="prs-wib-badge">' +
      '<i class="fa-regular fa-clock" style="display:block; font-size:1rem; margin-bottom:2px;"></i>' +
      "ZONA WIB" +
      "</div>" +
      "</div>" +

      // 1B. KARTU TAG LOKASI GPS OTOMATIS
      '<div class="card">' +
      '<div class="card-header">' +
      '<h2 class="card-title"><i class="fa-solid fa-location-crosshairs"></i> Tag Lokasi GPS Otomatis</h2>' +
      '<button type="button" id="btn-prs-refresh-gps" class="btn btn-outline btn-sm">' +
      '<i class="fa-solid fa-rotate"></i><span>Segarkan GPS</span>' +
      "</button>" +
      "</div>" +
      '<div id="prs-gps-status-box" class="prs-gps-box"></div>' +
      "</div>" +

      // 1C. KAMERA LIVE RASIO 4:3 PORTRAIT
      '<div class="card">' +
      '<div class="card-header">' +
      '<h2 class="card-title"><i class="fa-solid fa-camera"></i> Swafoto Kamera Langsung</h2>' +
      '<span class="badge badge-navy">Rasio 4:3 Portrait</span>' +
      "</div>" +
      '<div id="prs-camera-stage" class="prs-camera-stage"></div>' +
      '<div id="prs-camera-actions" class="prs-camera-actions"></div>' +
      "</div>" +

      // 2. FORM ISIAN PRESENSI (DI BAWAH WAKTU, LOKASI, DAN KAMERA)
      '<div class="card">' +
      '<div class="card-header">' +
      '<h2 class="card-title"><i class="fa-solid fa-file-signature"></i> Formulir Kehadiran Guru</h2>' +
      "</div>" +
      '<form id="form-submit-presensi" novalidate>' +
      // Dropdown Nama Guru + Kotak Filter Cepat
      '<div class="form-group">' +
      '<label class="form-label" for="prs-guru-search">Pilih Nama Guru</label>' +
      '<input type="search" id="prs-guru-search" class="form-control" style="margin-bottom: 8px;" placeholder="Ketik nama atau NIP untuk menyaring cepat..." value="' +
      App.utils.escapeHtml(formState.guruSearch) +
      '" />' +
      '<select id="prs-guru-select" class="form-control" required></select>' +
      "</div>" +

      // Status Presensi Hari Ini untuk Guru Terpilih
      '<div id="prs-daily-status-container"></div>' +

      // Pilihan Keterangan (4 Tombol Kartu Interaktif)
      '<div class="form-group">' +
      '<label class="form-label">Pilih Keterangan Kehadiran</label>' +
      '<div class="prs-kat-grid" id="prs-kategori-grid">' +
      renderCategoryCardHtml("Hadir", "fa-user-check", "Hadir", "Datang / Pulang") +
      renderCategoryCardHtml("Sakit", "fa-notes-medical", "Sakit", "Bebas radius") +
      renderCategoryCardHtml("Izin", "fa-envelope-open-text", "Izin", "Bebas radius") +
      renderCategoryCardHtml("Dinas Luar", "fa-briefcase", "Dinas Luar", "Datang / Pulang") +
      "</div>" +
      "</div>" +

      // Wadah Sub-Pilihan & Input Dinamis
      '<div id="prs-dynamic-fields"></div>' +

      // Tombol Kirim Presensi
      '<button type="submit" id="btn-prs-submit" class="btn btn-primary btn-block" style="padding: 14px 18px; font-size: 0.96rem;">' +
      '<i class="fa-solid fa-paper-plane"></i>' +
      "<span>Kirim Presensi Sekarang</span>" +
      "</button>" +
      "</form>" +
      "</div>";

    // Bind tombol Segarkan GPS
    const btnRefreshGps = document.getElementById("btn-prs-refresh-gps");
    if (btnRefreshGps) {
      btnRefreshGps.addEventListener("click", forceRefreshGpsOnce);
    }

    // Populate dropdown guru & bind pencarian
    populateGuruDropdown();
    const searchInput = document.getElementById("prs-guru-search");
    const guruSelect = document.getElementById("prs-guru-select");

    if (searchInput) {
      searchInput.addEventListener("input", function () {
        formState.guruSearch = searchInput.value;
        populateGuruDropdown();
        renderDailyStatusBox();
        updateSubmitButtonState();
      });
    }

    if (guruSelect) {
      guruSelect.addEventListener("change", function () {
        App.playSound("click");
        formState.guruId = guruSelect.value;
        try {
          if (formState.guruId) {
            localStorage.setItem(LAST_GURU_STORAGE_KEY, formState.guruId);
          }
        } catch (err) {
          // Abaikan error localStorage
        }
        renderDailyStatusBox();
        updateSubmitButtonState();
      });
    }

    // Bind klik 4 kartu kategori
    container.querySelectorAll("[data-prs-kat]").forEach((cardBtn) => {
      cardBtn.addEventListener("click", function () {
        const chosen = cardBtn.getAttribute("data-prs-kat");
        if (!chosen) return;
        App.playSound("click");
        formState.kategori = chosen;
        if (chosen === "Hadir" || chosen === "Dinas Luar") {
          if (formState.subKategori !== "Datang" && formState.subKategori !== "Pulang") {
            formState.subKategori = "Datang";
          }
        } else {
          formState.subKategori = "";
        }

        container.querySelectorAll("[data-prs-kat]").forEach((el) => {
          el.classList.toggle("active", el.getAttribute("data-prs-kat") === chosen);
        });

        updateDynamicFormSections();
      });
    });

    // Bind submit form
    const formEl = document.getElementById("form-submit-presensi");
    if (formEl) {
      formEl.addEventListener("submit", handlePresensiSubmit);
    }

    updateGpsDom();
    updateCameraDom();
    renderDailyStatusBox();
    updateDynamicFormSections();
  }

  function renderCategoryCardHtml(katValue, iconClass, title, subtitle) {
    const activeCls = formState.kategori === katValue ? " active" : "";
    return (
      '<button type="button" class="prs-kat-card' +
      activeCls +
      '" data-prs-kat="' +
      katValue +
      '">' +
      '<i class="fa-solid ' +
      iconClass +
      '"></i>' +
      '<span class="prs-kat-card-title">' +
      title +
      "</span>" +
      '<span class="prs-kat-card-sub">' +
      subtitle +
      "</span>" +
      "</button>"
    );
  }

  function populateGuruDropdown() {
    const selectEl = document.getElementById("prs-guru-select");
    if (!selectEl) return;

    const esc = App.utils.escapeHtml;
    const allGuru = Array.isArray(App.state.guru) ? App.state.guru : [];
    const query = formState.guruSearch.trim().toLowerCase();

    const filtered = query
      ? allGuru.filter(
          (g) =>
            String(g.nama || "").toLowerCase().includes(query) ||
            String(g.nip || "").toLowerCase().includes(query)
        )
      : allGuru;

    if (allGuru.length === 0) {
      selectEl.innerHTML = '<option value="">-- Belum ada data guru (Hubungi Admin) --</option>';
      formState.guruId = "";
      return;
    }

    if (filtered.length === 0) {
      selectEl.innerHTML = '<option value="">-- Tidak ditemukan guru yang cocok --</option>';
      formState.guruId = "";
      return;
    }

    // Pulihkan pilihan terakhir jika belum dipilih
    if (!formState.guruId) {
      try {
        const savedLast = localStorage.getItem(LAST_GURU_STORAGE_KEY);
        if (savedLast && filtered.some((g) => g.id === savedLast)) {
          formState.guruId = savedLast;
        }
      } catch (err) {
        // Abaikan error localStorage
      }
    }

    // Jika hasil filter hanya 1 orang atau pilihan lama tidak ada di daftar terfilter
    if (filtered.length === 1) {
      formState.guruId = filtered[0].id;
    } else if (formState.guruId && !filtered.some((g) => g.id === formState.guruId)) {
      formState.guruId = "";
    }

    let optionsHtml = '<option value="">-- Pilih Nama Guru (' + filtered.length + " tersedia) --</option>";
    filtered.forEach((g) => {
      const label = g.nip ? g.nama + " (NIP. " + g.nip + ")" : g.nama;
      const selectedAttr = g.id === formState.guruId ? " selected" : "";
      optionsHtml += '<option value="' + esc(g.id) + '"' + selectedAttr + ">" + esc(label) + "</option>";
    });

    selectEl.innerHTML = optionsHtml;
  }

  function renderDailyStatusBox() {
    const box = document.getElementById("prs-daily-status-container");
    if (!box) return;

    if (!formState.guruId) {
      box.innerHTML = "";
      return;
    }

    const esc = App.utils.escapeHtml;
    const todayItems = getTodayRecordsForGuru(formState.guruId);

    if (todayItems.length === 0) {
      box.innerHTML =
        '<div class="prs-daily-status-box">' +
        '<span style="color: var(--text-secondary);"><i class="fa-regular fa-calendar-check"></i> Status Hari Ini: <strong>Belum ada presensi tercatat</strong></span>' +
        "</div>";
      return;
    }

    let chipsHtml = "";
    todayItems.forEach((item) => {
      const badgeCls = item.offline ? "badge-warning" : "badge-success";
      const suffix = item.offline ? " (Antrean Offline)" : "";
      chipsHtml +=
        '<span class="badge ' +
        badgeCls +
        '"><i class="fa-solid fa-check"></i> ' +
        esc(item.label) +
        (item.waktu ? " • " + esc(item.waktu) : "") +
        esc(suffix) +
        "</span>";
    });

    box.innerHTML =
      '<div class="prs-daily-status-box">' +
      '<div style="font-weight: 700; color: var(--navy-900);"><i class="fa-solid fa-clipboard-check"></i> Presensi Tercatat Hari Ini:</div>' +
      '<div class="prs-status-chips">' +
      chipsHtml +
      "</div>" +
      "</div>";
  }

  function updateDynamicFormSections() {
    const container = document.getElementById("prs-dynamic-fields");
    if (!container) return;

    const esc = App.utils.escapeHtml;
    const kat = formState.kategori;
    let html = "";

    if (kat === "Hadir") {
      const school = getSchoolGeoConfig();
      const outOfRadius =
        !school.isConfigured ||
        gpsState.lat === null ||
        gpsState.lng === null ||
        gpsState.distanceM === null ||
        gpsState.distanceM > school.radiusM;

      html +=
        '<div class="form-group">' +
        '<label class="form-label">Jenis Presensi Hadir</label>' +
        '<div class="prs-subkat-row">' +
        '<button type="button" class="prs-subkat-btn' + (formState.subKategori === "Datang" ? " active" : "") + '" data-prs-subkat="Datang">' +
        '<i class="fa-solid fa-right-to-bracket"></i><span>Datang</span>' +
        "</button>" +
        '<button type="button" class="prs-subkat-btn' + (formState.subKategori === "Pulang" ? " active" : "") + '" data-prs-subkat="Pulang">' +
        '<i class="fa-solid fa-right-from-bracket"></i><span>Pulang</span>' +
        "</button>" +
        "</div>" +
        "</div>";

      if (outOfRadius) {
        const detailReason = !school.isConfigured
          ? "Titik koordinat sekolah belum dikunci oleh Admin."
          : gpsState.lat === null || gpsState.lng === null
          ? "Sinyal GPS belum terkunci. Pastikan lokasi HP aktif dan tekan Segarkan GPS."
          : "Jarak Anda saat ini " + gpsState.distanceM + " meter (melebihi batas radius " + school.radiusM + " meter).";

        html +=
          '<div class="prs-radius-alert">' +
          '<i class="fa-solid fa-triangle-exclamation" style="margin-top:2px;"></i>' +
          "<div><div>Anda di luar radius sekolah</div>" +
          '<div style="font-weight: 500; font-size: 0.78rem; margin-top: 2px;">' + esc(detailReason) + "</div></div>" +
          "</div>";
      }
    } else if (kat === "Sakit") {
      html +=
        '<div class="form-group">' +
        '<label class="form-label" for="prs-input-keterangan">Keterangan Sakit <span style="color:var(--danger-600);">*</span></label>' +
        '<textarea id="prs-input-keterangan" class="form-control" rows="3" placeholder="Tuliskan keterangan sakit atau keluhan kesehatan Anda..." required>' +
        esc(formState.keterangan) +
        "</textarea>" +
        "</div>";
    } else if (kat === "Izin") {
      html +=
        '<div class="form-group">' +
        '<label class="form-label" for="prs-input-keterangan">Keterangan Izin <span style="color:var(--danger-600);">*</span></label>' +
        '<textarea id="prs-input-keterangan" class="form-control" rows="3" placeholder="Tuliskan keperluan atau alasan izin Anda..." required>' +
        esc(formState.keterangan) +
        "</textarea>" +
        "</div>";
    } else if (kat === "Dinas Luar") {
      html +=
        '<div class="form-group">' +
        '<label class="form-label">Jenis Presensi Dinas Luar (Bebas Radius Sekolah)</label>' +
        '<div class="prs-subkat-row">' +
        '<button type="button" class="prs-subkat-btn' + (formState.subKategori === "Datang" ? " active" : "") + '" data-prs-subkat="Datang">' +
        '<i class="fa-solid fa-right-to-bracket"></i><span>Datang</span>' +
        "</button>" +
        '<button type="button" class="prs-subkat-btn' + (formState.subKategori === "Pulang" ? " active" : "") + '" data-prs-subkat="Pulang">' +
        '<i class="fa-solid fa-right-from-bracket"></i><span>Pulang</span>' +
        "</button>" +
        "</div>" +
        "</div>";

      if (formState.subKategori === "Datang") {
        html +=
          '<div class="form-group">' +
          '<label class="form-label" for="prs-input-keterangan">Kegiatan yang Dilakukan <span style="color:var(--danger-600);">*</span></label>' +
          '<input type="text" id="prs-input-keterangan" class="form-control" placeholder="Contoh: Rapat Koordinasi Kurikulum MGMP..." value="' +
          esc(formState.keterangan) +
          '" required />' +
          "</div>" +
          '<div class="form-group">' +
          '<label class="form-label" for="prs-input-tempat">Tempat Kegiatan <span style="color:var(--danger-600);">*</span></label>' +
          '<input type="text" id="prs-input-tempat" class="form-control" placeholder="Contoh: Dinas Pendidikan Kabupaten / Aula Kecamatan..." value="' +
          esc(formState.tempat) +
          '" required />' +
          "</div>";
      } else {
        const words = countWords(formState.catatan);
        const isEnough = words >= 30;
        const counterCls = isEnough ? "is-sufficient" : "is-insufficient";

        html +=
          '<div class="form-group">' +
          '<label class="form-label" for="prs-input-catatan">Catatan Kegiatan yang Telah Dilakukan <span style="color:var(--danger-600);">* (Minimal 30 Kata)</span></label>' +
          '<textarea id="prs-input-catatan" class="form-control" rows="4" placeholder="Uraikan secara lengkap hasil dan ringkasan kegiatan dinas luar yang telah Anda laksanakan hari ini (minimal 30 kata)..." required>' +
          esc(formState.catatan) +
          "</textarea>" +
          '<div id="prs-catatan-word-counter" class="prs-word-counter ' + counterCls + '">' +
          '<span>' + (isEnough ? '<i class="fa-solid fa-circle-check"></i> Syarat minimal 30 kata terpenuhi' : '<i class="fa-solid fa-pen-nib"></i> Minimal 30 kata untuk mengirim') + "</span>" +
          "<span>" + words + " / 30 kata</span>" +
          "</div>" +
          "</div>";
      }
    }

    container.innerHTML = html;

    // Bind sub-kategori buttons
    container.querySelectorAll("[data-prs-subkat]").forEach((btn) => {
      btn.addEventListener("click", function () {
        const sub = btn.getAttribute("data-prs-subkat");
        if (!sub) return;
        App.playSound("click");
        formState.subKategori = sub;
        updateDynamicFormSections();
      });
    });

    // Bind input dinamis
    const ketInput = document.getElementById("prs-input-keterangan");
    if (ketInput) {
      ketInput.addEventListener("input", function () {
        formState.keterangan = ketInput.value;
        updateSubmitButtonState();
      });
    }

    const tempatInput = document.getElementById("prs-input-tempat");
    if (tempatInput) {
      tempatInput.addEventListener("input", function () {
        formState.tempat = tempatInput.value;
        updateSubmitButtonState();
      });
    }

    const catatanInput = document.getElementById("prs-input-catatan");
    if (catatanInput) {
      catatanInput.addEventListener("input", function () {
        formState.catatan = catatanInput.value;
        const words = countWords(formState.catatan);
        const isEnough = words >= 30;
        const counterEl = document.getElementById("prs-catatan-word-counter");
        if (counterEl) {
          counterEl.className = "prs-word-counter " + (isEnough ? "is-sufficient" : "is-insufficient");
          counterEl.innerHTML =
            "<span>" +
            (isEnough
              ? '<i class="fa-solid fa-circle-check"></i> Syarat minimal 30 kata terpenuhi'
              : '<i class="fa-solid fa-pen-nib"></i> Minimal 30 kata untuk mengirim') +
            "</span><span>" +
            words +
            " / 30 kata</span>";
        }
        updateSubmitButtonState();
      });
    }

    updateSubmitButtonState();
  }

  /**
   * Mengatur status tombol kirim secara real-time (termasuk aturan >= 30 kata
   * pada Dinas Luar - Pulang).
   */
  function updateSubmitButtonState() {
    const btnSubmit = document.getElementById("btn-prs-submit");
    if (!btnSubmit) return;

    if (formState.isSubmitting) {
      btnSubmit.disabled = true;
      return;
    }

    // Aturan khusus Dinas Luar - Pulang: tombol kirim hanya aktif jika >= 30 kata
    if (formState.kategori === "Dinas Luar" && formState.subKategori === "Pulang") {
      const words = countWords(formState.catatan);
      btnSubmit.disabled = words < 30;
      return;
    }

    btnSubmit.disabled = false;
  }

  /**
   * ==========================================================================
   * 6. VALIDASI & PENGIRIMAN PRESENSI (ONLINE + OFFLINE INDEXEDDB)
   * ==========================================================================
   */
  async function handlePresensiSubmit(e) {
    e.preventDefault();
    if (formState.isSubmitting) return;

    // 1. Validasi Nama Guru
    const guruId = String(formState.guruId || "").trim();
    if (!guruId) {
      App.playSound("error");
      App.utils.showToast("Silakan pilih Nama Guru terlebih dahulu.", "error");
      return;
    }

    const guruObj = (App.state.guru || []).find((g) => g.id === guruId);
    const namaGuru = guruObj ? guruObj.nama : "";
    const nipGuru = guruObj ? guruObj.nip : "";

    // 2. Validasi Foto Wajib Diambil
    if (!cameraState.capturedDataUrl) {
      App.playSound("error");
      App.utils.showToast("Swafoto 4:3 portrait wajib diambil sebelum mengirim presensi.", "error");
      return;
    }

    // 3. Validasi Kategori, Sub-Kategori, Radius, dan Kolom Wajib
    const kat = formState.kategori;
    const subKat = kat === "Hadir" || kat === "Dinas Luar" ? formState.subKategori : "";

    if (kat === "Hadir") {
      const school = getSchoolGeoConfig();
      if (
        !school.isConfigured ||
        gpsState.lat === null ||
        gpsState.lng === null ||
        gpsState.distanceM === null ||
        gpsState.distanceM > school.radiusM
      ) {
        App.playSound("error");
        App.utils.showToast("Anda di luar radius sekolah", "error");
        return;
      }
    } else if (kat === "Sakit") {
      if (!String(formState.keterangan || "").trim()) {
        App.playSound("error");
        App.utils.showToast("Keterangan Sakit wajib diisi.", "error");
        return;
      }
    } else if (kat === "Izin") {
      if (!String(formState.keterangan || "").trim()) {
        App.playSound("error");
        App.utils.showToast("Keterangan Izin wajib diisi.", "error");
        return;
      }
    } else if (kat === "Dinas Luar") {
      if (subKat === "Datang") {
        if (!String(formState.keterangan || "").trim()) {
          App.playSound("error");
          App.utils.showToast("Kegiatan yang Dilakukan wajib diisi.", "error");
          return;
        }
        if (!String(formState.tempat || "").trim()) {
          App.playSound("error");
          App.utils.showToast("Tempat Kegiatan wajib diisi.", "error");
          return;
        }
      } else if (subKat === "Pulang") {
        const wordTotal = countWords(formState.catatan);
        if (wordTotal < 30) {
          App.playSound("error");
          App.utils.showToast(
            "Catatan kegiatan minimal 30 kata (saat ini baru " + wordTotal + " kata).",
            "error"
          );
          return;
        }
      }
    }

    // 4. Validasi Anti-Duplikasi Harian (Client + Antrean Offline)
    await refreshOutboxSnapshot();
    const duplicate = findTodayDuplicateRecord(guruId, kat, subKat);
    if (duplicate) {
      const displayJenis = subKat ? kat + " - " + subKat : kat;
      App.playSound("error");
      App.utils.showToast(
        "Anda sudah mengirim presensi " + displayJenis + " hari ini.",
        "error"
      );
      return;
    }

    // 5. Susun Payload sesuai skema Code.gs
    const payload = {
      guru_id: guruId,
      nama: namaGuru,
      nip: nipGuru,
      kategori: kat,
      sub_kategori: subKat,
      keterangan:
        kat === "Sakit" || kat === "Izin" || (kat === "Dinas Luar" && subKat === "Datang")
          ? String(formState.keterangan || "").trim()
          : "",
      tempat:
        kat === "Dinas Luar" && subKat === "Datang"
          ? String(formState.tempat || "").trim()
          : "",
      catatan:
        kat === "Dinas Luar" && subKat === "Pulang"
          ? String(formState.catatan || "").trim()
          : "",
      lat: gpsState.lat !== null ? formatCoordDisplay(gpsState.lat) : "",
      lng: gpsState.lng !== null ? formatCoordDisplay(gpsState.lng) : "",
      jarak_m: gpsState.distanceM !== null ? String(gpsState.distanceM) : "",
      foto_base64: cameraState.capturedDataUrl,
      device_info: getDeviceInfoSummary()
    };

    const btnSubmit = document.getElementById("btn-prs-submit");
    formState.isSubmitting = true;
    if (btnSubmit) {
      btnSubmit.disabled = true;
      btnSubmit.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>Mengirim Presensi...</span>';
    }

    const saveToOfflineQueue = async () => {
      await App.offlineDB.enqueueOutbox("submitPresensi", payload);
      await refreshOutboxSnapshot();
      resetFormAfterSuccess();
      App.playSound("success");
      App.utils.showToast(
        "Presensi tersimpan lokal (Mode Offline) dan akan otomatis terkirim saat sinyal ditemukan.",
        "warning",
        4600
      );
    };

    try {
      if (!navigator.onLine || !window.AppConfig.isApiConfigured()) {
        await saveToOfflineQueue();
        return;
      }

      const res = await App.apiPost("submitPresensi", payload);

      if (res && res.status === "ok") {
        App.playSound("success");
        if (res.data) {
          App.state.presensi = Array.isArray(App.state.presensi) ? App.state.presensi : [];
          App.state.presensi.push(res.data);
        }
        resetFormAfterSuccess();
        App.utils.showToast(res.message || "Presensi berhasil terkirim dan tercatat.", "success");
        await App.syncBootstrap(true);
      } else if (res && res.status === "error") {
        // Error validasi resmi dari server (misal duplikasi harian)
        App.playSound("error");
        App.utils.showToast(res.message || "Presensi ditolak oleh server.", "error");
      } else {
        // Respons tidak terduga -> amankan ke antrean offline
        await saveToOfflineQueue();
      }
    } catch (err) {
      // Gagal jaringan saat proses kirim -> amankan ke IndexedDB Outbox
      await saveToOfflineQueue();
    } finally {
      formState.isSubmitting = false;
      if (btnSubmit) {
        btnSubmit.innerHTML = '<i class="fa-solid fa-paper-plane"></i><span>Kirim Presensi Sekarang</span>';
      }
      updateSubmitButtonState();
    }
  }

  function resetFormAfterSuccess() {
    cameraState.capturedDataUrl = "";
    formState.keterangan = "";
    formState.tempat = "";
    formState.catatan = "";
    renderDailyStatusBox();
    updateDynamicFormSections();
    startCamera();
  }

  /**
   * ==========================================================================
   * 7. LIFECYCLE MODUL (init, onShow, onHide)
   * ==========================================================================
   */
  function onDataUpdated() {
    if (App.state.activeTab !== "presensi") return;
    recalculateDistance();
    updateGpsDom();
    populateGuruDropdown();
    renderDailyStatusBox();
    updateDynamicFormSections();
  }

  function init() {
    injectPresensiStyles();
    App.on("data-updated", onDataUpdated);
  }

  async function onShow() {
    injectPresensiStyles();
    await refreshOutboxSnapshot();
    renderFullView();
    startClockTimer();
    startGpsWatch();
    startCamera();
  }

  function onHide() {
    // Wajib matikan kamera, GPS watch, dan timer saat berpindah menu
    stopCamera();
    stopGpsWatch();
    stopClockTimer();
  }

  App.registerModule("presensi", {
    init: init,
    onShow: onShow,
    onHide: onHide
  });
})();