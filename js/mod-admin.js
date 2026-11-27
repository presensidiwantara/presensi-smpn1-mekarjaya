/**
 * ============================================================================
 * MODUL PANEL ADMIN: PRESENSI GURU — SMP N 1 MEKARJAYA
 * File: js/mod-admin.js (Tahap 3)
 * Fitur: Auto-Lock Keamanan, Branding & Kompresi Logo (<30KB), Kunci GPS Sekolah,
 *        Manajemen Data Guru, Kode Akses & URL Server, serta Reset Data Ganda.
 * ============================================================================
 */

(function () {
  "use strict";

  const VIEW_ID = "view-admin";

  // State internal modul (selalu di-reset saat onHide)
  let isUnlocked = false;
  let verifiedAdminCode = "";
  let activeSubTab = "branding";
  let guruSearchQuery = "";
  let editingGuruId = "";
  let gpsTestingResult = null;
  let gpsAccuracyWarning = "";

  // Draft logo sementara sebelum disimpan ke server
  let pendingLogos = {
    logo_sekolah: null,
    logo_pemkab: null,
    app_icon: null
  };

  /**
   * Menyuntikkan CSS khusus komponen Panel Admin sekali saja.
   */
  function injectAdminStyles() {
    if (document.getElementById("mod-admin-styles")) return;

    const style = document.createElement("style");
    style.id = "mod-admin-styles";
    style.textContent = `
      .admin-lock-wrap {
        max-width: 420px;
        margin: 18px auto;
      }
      .admin-lock-icon {
        width: 68px;
        height: 68px;
        border-radius: 20px;
        background: linear-gradient(135deg, var(--navy-900), var(--navy-700));
        color: var(--gold-400);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 1.75rem;
        margin: 0 auto 14px auto;
        box-shadow: var(--shadow-md);
      }
      .admin-topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        background: var(--navy-900);
        color: #ffffff;
        padding: 12px 16px;
        border-radius: var(--radius-lg);
        margin-bottom: 14px;
        border-left: 4px solid var(--gold-400);
      }
      .admin-topbar-info {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
      }
      .admin-topbar-title {
        font-size: 0.95rem;
        font-weight: 800;
        color: #ffffff;
      }
      .admin-topbar-sub {
        font-size: 0.75rem;
        color: #cbd5e1;
      }
      .admin-tabs-scroll {
        display: flex;
        gap: 8px;
        overflow-x: auto;
        padding-bottom: 6px;
        margin-bottom: 14px;
        scrollbar-width: none;
      }
      .admin-tabs-scroll::-webkit-scrollbar {
        display: none;
      }
      .admin-subtab-btn {
        flex: 0 0 auto;
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 9px 14px;
        border-radius: var(--radius-full);
        border: 1.5px solid var(--border-strong);
        background: #ffffff;
        color: var(--text-secondary);
        font-family: inherit;
        font-size: 0.82rem;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.18s ease;
        white-space: nowrap;
      }
      .admin-subtab-btn.active {
        background: var(--navy-900);
        color: #ffffff;
        border-color: var(--navy-900);
        box-shadow: var(--shadow-sm);
      }
      .admin-logo-grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 12px;
        margin-bottom: 16px;
      }
      @media (min-width: 640px) {
        .admin-logo-grid {
          grid-template-columns: repeat(3, 1fr);
        }
      }
      .admin-logo-box {
        border: 1.5px dashed var(--border-strong);
        border-radius: var(--radius-md);
        padding: 12px;
        text-align: center;
        background: #f8fafc;
      }
      .admin-logo-preview {
        width: 72px;
        height: 72px;
        object-fit: contain;
        border-radius: 12px;
        background: #ffffff;
        border: 1px solid var(--border-color);
        padding: 6px;
        margin: 0 auto 8px auto;
        display: block;
      }
      .admin-logo-meta {
        font-size: 0.72rem;
        color: var(--text-secondary);
        margin-bottom: 8px;
        min-height: 16px;
      }
      .admin-coord-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
      }
      .admin-alert-box {
        padding: 11px 13px;
        border-radius: var(--radius-md);
        font-size: 0.82rem;
        margin-bottom: 14px;
        line-height: 1.45;
      }
      .admin-alert-info {
        background: var(--info-100);
        color: #075985;
        border: 1px solid #bae6fd;
      }
      .admin-alert-warning {
        background: var(--warning-100);
        color: #92400e;
        border: 1px solid #fde68a;
      }
      .admin-alert-success {
        background: var(--success-100);
        color: #065f46;
        border: 1px solid #a7f3d0;
      }
      .admin-alert-danger {
        background: var(--danger-100);
        color: #991b1b;
        border: 1px solid #fecaca;
      }
      .guru-list-container {
        display: flex;
        flex-direction: column;
        gap: 10px;
        margin-top: 12px;
      }
      .guru-item-card {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 12px 14px;
        border: 1px solid var(--border-color);
        border-radius: var(--radius-md);
        background: #ffffff;
        transition: border-color 0.18s ease;
      }
      .guru-item-card:hover {
        border-color: var(--navy-700);
      }
      .guru-item-info {
        min-width: 0;
        flex: 1;
      }
      .guru-item-name {
        font-size: 0.94rem;
        font-weight: 800;
        color: var(--navy-900);
        word-break: break-word;
      }
      .guru-item-nip {
        font-size: 0.78rem;
        color: var(--text-secondary);
        margin-top: 2px;
      }
      .guru-item-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      .input-with-toggle {
        position: relative;
        display: flex;
        align-items: center;
      }
      .input-with-toggle .form-control {
        padding-right: 42px;
      }
      .btn-toggle-eye {
        position: absolute;
        right: 8px;
        width: 32px;
        height: 32px;
        border: none;
        background: transparent;
        color: var(--text-secondary);
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .reset-option-card {
        border: 1px solid var(--border-color);
        border-radius: var(--radius-md);
        padding: 14px;
        margin-bottom: 12px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        background: #ffffff;
      }
      .reset-option-card.is-critical {
        border-color: #fca5a5;
        background: #fef2f2;
      }
      .reset-option-title {
        font-size: 0.9rem;
        font-weight: 800;
        color: var(--navy-900);
      }
      .reset-option-card.is-critical .reset-option-title {
        color: var(--danger-600);
      }
      .reset-option-desc {
        font-size: 0.78rem;
        color: var(--text-secondary);
        margin-top: 2px;
      }
    `;
    document.head.appendChild(style);
  }

  /**
   * Helper memformat ukuran byte Base64 menjadi KB.
   */
  function estimateBase64Bytes(dataUrl) {
    if (!dataUrl || typeof dataUrl !== "string") return 0;
    const base64Part = dataUrl.split(",")[1] || dataUrl;
    return Math.round((base64Part.length * 3) / 4);
  }

  /**
   * Mengompres gambar menggunakan App.utils.compressImage hingga maksimal 240px
   * dan dipastikan ukuran < 30KB agar 100% aman tersimpan di Google Sheets.
   */
  async function compressLogoUnder30KB(file) {
    const steps = [
      { maxWidth: 240, quality: 0.78 },
      { maxWidth: 210, quality: 0.65 },
      { maxWidth: 180, quality: 0.55 },
      { maxWidth: 150, quality: 0.45 }
    ];

    let resultDataUrl = "";
    for (let i = 0; i < steps.length; i++) {
      resultDataUrl = await App.utils.compressImage(
        file,
        steps[i].maxWidth,
        steps[i].quality
      );
      const byteSize = estimateBase64Bytes(resultDataUrl);
      if (byteSize > 0 && byteSize < 30000) {
        return {
          dataUrl: resultDataUrl,
          sizeKB: (byteSize / 1024).toFixed(1)
        };
      }
    }

    const finalBytes = estimateBase64Bytes(resultDataUrl);
    if (finalBytes >= 30000) {
      throw new Error("Ukuran gambar setelah kompresi masih melebihi 30KB. Gunakan gambar yang lebih sederhana.");
    }

    return {
      dataUrl: resultDataUrl,
      sizeKB: (finalBytes / 1024).toFixed(1)
    };
  }

  /**
   * ==========================================================================
   * 1. RENDER LAYAR KUNCI ADMIN
   * ==========================================================================
   */
  function renderLockScreen() {
    const container = document.getElementById(VIEW_ID);
    if (!container) return;

    const esc = App.utils.escapeHtml;
    const subtitle = (App.state.config && App.state.config.app_subtitle) || "SMP N 1 Mekarjaya";

    container.innerHTML =
      '<div class="admin-lock-wrap">' +
      '<div class="card" style="text-align: center; border-top: 4px solid var(--gold-500);">' +
      '<div class="admin-lock-icon"><i class="fa-solid fa-shield-halved"></i></div>' +
      '<h2 style="font-size: 1.15rem; font-weight: 800; color: var(--navy-900); margin-bottom: 4px;">Area Terbatas Administrator</h2>' +
      '<p style="font-size: 0.83rem; color: var(--text-secondary); margin-bottom: 18px;">' +
      esc(subtitle) +
      " — Masukkan Kode Akses Admin untuk mengelola pengaturan sistem." +
      "</p>" +
      '<form id="admin-unlock-form" novalidate>' +
      '<div class="form-group">' +
      '<label for="admin-code-input" class="form-label">Kode Akses Admin</label>' +
      '<div class="input-with-toggle">' +
      '<input type="password" id="admin-code-input" class="form-control" placeholder="Masukkan kode admin..." autocomplete="off" required />' +
      '<button type="button" class="btn-toggle-eye" id="btn-toggle-lock-code" aria-label="Tampilkan Kode">' +
      '<i class="fa-solid fa-eye"></i>' +
      "</button>" +
      "</div>" +
      "</div>" +
      '<div id="admin-lock-error" class="admin-alert-box admin-alert-danger hidden" style="text-align: left;"></div>' +
      '<button type="submit" class="btn btn-primary btn-block">' +
      '<i class="fa-solid fa-unlock-keyhole"></i>' +
      "<span>Buka Panel Admin</span>" +
      "</button>" +
      "</form>" +
      '<p style="font-size: 0.75rem; color: var(--text-muted); margin-top: 14px;">' +
      '<i class="fa-solid fa-lock"></i> Panel akan otomatis terkunci kembali saat Anda berpindah menu.' +
      "</p>" +
      "</div>" +
      "</div>";

    const form = document.getElementById("admin-unlock-form");
    const input = document.getElementById("admin-code-input");
    const errBox = document.getElementById("admin-lock-error");
    const toggleBtn = document.getElementById("btn-toggle-lock-code");

    if (toggleBtn && input) {
      toggleBtn.addEventListener("click", function () {
        const isPwd = input.type === "password";
        input.type = isPwd ? "text" : "password";
        toggleBtn.innerHTML = isPwd
          ? '<i class="fa-solid fa-eye-slash"></i>'
          : '<i class="fa-solid fa-eye"></i>';
      });
    }

    if (form && input) {
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        const entered = String(input.value || "").trim();
        const expected = String(
          (App.state.config && App.state.config.admin_code) || "diwantara02"
        ).trim();

        if (entered !== "" && entered === expected) {
          App.playSound("success");
          isUnlocked = true;
          verifiedAdminCode = entered;
          activeSubTab = "branding";
          pendingLogos = { logo_sekolah: null, logo_pemkab: null, app_icon: null };
          gpsTestingResult = null;
          gpsAccuracyWarning = "";
          renderAdminDashboard();
        } else {
          App.playSound("error");
          if (errBox) {
            errBox.textContent = "Kode Akses Admin tidak valid. Silakan coba kembali.";
            errBox.classList.remove("hidden");
          }
          input.focus();
          input.select();
        }
      });
    }
  }

  /**
   * ==========================================================================
   * 2. RENDER SHELL DASHBOARD ADMIN & SUB-TAB
   * ==========================================================================
   */
  function renderAdminDashboard() {
    if (!isUnlocked) {
      renderLockScreen();
      return;
    }

    const container = document.getElementById(VIEW_ID);
    if (!container) return;

    const tabs = [
      { id: "branding", icon: "fa-school", label: "Identitas & Logo" },
      { id: "lokasi", icon: "fa-location-crosshairs", label: "Lokasi GPS" },
      { id: "guru", icon: "fa-users-gear", label: "Data Guru" },
      { id: "keamanan", icon: "fa-key", label: "Keamanan & Server" },
      { id: "reset", icon: "fa-triangle-exclamation", label: "Reset Data" }
    ];

    let tabsHtml = '<div class="admin-tabs-scroll" role="tablist">';
    tabs.forEach((t) => {
      const activeCls = activeSubTab === t.id ? " active" : "";
      tabsHtml +=
        '<button type="button" class="admin-subtab-btn' +
        activeCls +
        '" data-admin-tab="' +
        t.id +
        '">' +
        '<i class="fa-solid ' +
        t.icon +
        '"></i><span>' +
        t.label +
        "</span></button>";
    });
    tabsHtml += "</div>";

    container.innerHTML =
      '<div class="admin-topbar">' +
      '<div class="admin-topbar-info">' +
      '<i class="fa-solid fa-user-shield" style="font-size: 1.25rem; color: var(--gold-400);"></i>' +
      "<div>" +
      '<div class="admin-topbar-title">Panel Administrator</div>' +
      '<div class="admin-topbar-sub">Sesi Aktif • Terkunci otomatis saat keluar menu</div>' +
      "</div>" +
      "</div>" +
      '<button type="button" id="btn-admin-manual-lock" class="btn btn-gold btn-sm">' +
      '<i class="fa-solid fa-lock"></i><span>Kunci</span>' +
      "</button>" +
      "</div>" +
      tabsHtml +
      '<div id="admin-subtab-content"></div>';

    // Bind tombol kunci manual
    const lockBtn = document.getElementById("btn-admin-manual-lock");
    if (lockBtn) {
      lockBtn.addEventListener("click", function () {
        App.playSound("click");
        lockAndClearAdmin();
        renderLockScreen();
        App.utils.showToast("Panel Admin telah dikunci.", "info");
      });
    }

    // Bind tombol navigasi sub-tab
    const subTabButtons = container.querySelectorAll(".admin-subtab-btn");
    subTabButtons.forEach((btn) => {
      btn.addEventListener("click", function () {
        const target = btn.getAttribute("data-admin-tab");
        if (target && target !== activeSubTab) {
          App.playSound("click");
          activeSubTab = target;
          renderAdminDashboard();
        }
      });
    });

    // Render konten sub-tab aktif
    if (activeSubTab === "branding") {
      renderSubTabBranding();
    } else if (activeSubTab === "lokasi") {
      renderSubTabLokasi();
    } else if (activeSubTab === "guru") {
      renderSubTabGuru();
    } else if (activeSubTab === "keamanan") {
      renderSubTabKeamanan();
    } else if (activeSubTab === "reset") {
      renderSubTabReset();
    }
  }

  /**
   * ==========================================================================
   * SUB-TAB A: IDENTITAS & BRANDING GLOBAL
   * ==========================================================================
   */
  function renderSubTabBranding() {
    const target = document.getElementById("admin-subtab-content");
    if (!target) return;

    const cfg = App.state.config || {};
    const esc = App.utils.escapeHtml;

    const resolvePreview = (key, fallbackPath) => {
      if (pendingLogos[key] !== null) {
        return pendingLogos[key] || window.__FALLBACK_LOGO_URI;
      }
      if (cfg[key]) {
        return window.AppConfig.resolveAssetUrl(cfg[key]);
      }
      return window.AppConfig.resolveAssetUrl(fallbackPath);
    };

    const getMetaText = (key) => {
      if (pendingLogos[key] === "") return "Direset ke default";
      if (pendingLogos[key]) {
        const kb = (estimateBase64Bytes(pendingLogos[key]) / 1024).toFixed(1);
        return "Siap simpan (" + kb + " KB)";
      }
      if (cfg[key]) {
        const kb = (estimateBase64Bytes(cfg[key]) / 1024).toFixed(1);
        return kb > 0 ? "Tersimpan (" + kb + " KB)" : "Tersimpan di server";
      }
      return "Menggunakan aset default";
    };

    target.innerHTML =
      '<div class="card">' +
      '<div class="card-header">' +
      '<h3 class="card-title"><i class="fa-solid fa-school"></i> Identitas & Branding Global</h3>' +
      '<span class="badge badge-navy">Sinkron Semua Perangkat</span>' +
      "</div>" +
      '<form id="form-admin-branding">' +
      '<div class="form-group">' +
      '<label class="form-label" for="cfg-app-title">Judul Program (Header)</label>' +
      '<input type="text" id="cfg-app-title" class="form-control" value="' + esc(cfg.app_title || "PRESENSI GURU") + '" required />' +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="cfg-app-subtitle">Sub-Judul Program (Nama Sekolah)</label>' +
      '<input type="text" id="cfg-app-subtitle" class="form-control" value="' + esc(cfg.app_subtitle || "SMP N 1 Mekarjaya") + '" required />' +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="cfg-splash-title">Judul Splash Screen</label>' +
      '<input type="text" id="cfg-splash-title" class="form-control" value="' + esc(cfg.splash_title || "PRESENSI GURU") + '" required />' +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="cfg-splash-subtitle">Sub-Judul Splash Screen</label>' +
      '<input type="text" id="cfg-splash-subtitle" class="form-control" value="' + esc(cfg.splash_subtitle || "SMP N 1 Mekarjaya") + '" required />' +
      "</div>" +
      '<div class="form-label" style="margin-top: 16px; margin-bottom: 8px;">Logo & Ikon Aplikasi (Otomatis Kompresi Maks 240px &lt; 30KB)</div>' +
      '<div class="admin-logo-grid">' +
      // Logo Sekolah
      '<div class="admin-logo-box">' +
      '<div style="font-weight: 700; font-size: 0.8rem; margin-bottom: 6px;">Logo Sekolah</div>' +
      '<img id="prev-logo-sekolah" class="admin-logo-preview" src="' + esc(resolvePreview("logo_sekolah", "assets/logo-sekolah.png")) + '" onerror="this.onerror=null;this.src=window.__FALLBACK_LOGO_URI;" alt="Logo Sekolah" />' +
      '<div id="meta-logo-sekolah" class="admin-logo-meta">' + esc(getMetaText("logo_sekolah")) + "</div>" +
      '<input type="file" id="file-logo-sekolah" accept="image/*" class="hidden" />' +
      '<div style="display: flex; gap: 6px; justify-content: center;">' +
      '<button type="button" class="btn btn-outline btn-sm" data-pick-logo="logo_sekolah"><i class="fa-solid fa-upload"></i> Pilih</button>' +
      '<button type="button" class="btn btn-outline btn-sm" data-clear-logo="logo_sekolah" title="Reset Default"><i class="fa-solid fa-rotate-left"></i></button>' +
      "</div>" +
      "</div>" +
      // Logo Pemkab
      '<div class="admin-logo-box">' +
      '<div style="font-weight: 700; font-size: 0.8rem; margin-bottom: 6px;">Logo Pemkab</div>' +
      '<img id="prev-logo-pemkab" class="admin-logo-preview" src="' + esc(resolvePreview("logo_pemkab", "assets/logo-pemkab.png")) + '" onerror="this.onerror=null;this.src=window.__FALLBACK_LOGO_URI;" alt="Logo Pemkab" />' +
      '<div id="meta-logo-pemkab" class="admin-logo-meta">' + esc(getMetaText("logo_pemkab")) + "</div>" +
      '<input type="file" id="file-logo-pemkab" accept="image/*" class="hidden" />' +
      '<div style="display: flex; gap: 6px; justify-content: center;">' +
      '<button type="button" class="btn btn-outline btn-sm" data-pick-logo="logo_pemkab"><i class="fa-solid fa-upload"></i> Pilih</button>' +
      '<button type="button" class="btn btn-outline btn-sm" data-clear-logo="logo_pemkab" title="Reset Default"><i class="fa-solid fa-rotate-left"></i></button>' +
      "</div>" +
      "</div>" +
      // Icon Aplikasi
      '<div class="admin-logo-box">' +
      '<div style="font-weight: 700; font-size: 0.8rem; margin-bottom: 6px;">Icon Aplikasi</div>' +
      '<img id="prev-app-icon" class="admin-logo-preview" src="' + esc(resolvePreview("app_icon", "assets/app-icon.png")) + '" onerror="this.onerror=null;this.src=window.__FALLBACK_LOGO_URI;" alt="Icon Aplikasi" />' +
      '<div id="meta-app-icon" class="admin-logo-meta">' + esc(getMetaText("app_icon")) + "</div>" +
      '<input type="file" id="file-app-icon" accept="image/*" class="hidden" />' +
      '<div style="display: flex; gap: 6px; justify-content: center;">' +
      '<button type="button" class="btn btn-outline btn-sm" data-pick-logo="app_icon"><i class="fa-solid fa-upload"></i> Pilih</button>' +
      '<button type="button" class="btn btn-outline btn-sm" data-clear-logo="app_icon" title="Reset Default"><i class="fa-solid fa-rotate-left"></i></button>' +
      "</div>" +
      "</div>" +
      "</div>" +
      '<button type="submit" id="btn-save-branding" class="btn btn-primary btn-block">' +
      '<i class="fa-solid fa-cloud-arrow-up"></i>' +
      "<span>Simpan Identitas & Branding Global</span>" +
      "</button>" +
      "</form>" +
      "</div>";

    const keyToDomSuffix = {
      logo_sekolah: "logo-sekolah",
      logo_pemkab: "logo-pemkab",
      app_icon: "app-icon"
    };

    Object.keys(keyToDomSuffix).forEach((key) => {
      const suffix = keyToDomSuffix[key];
      const pickBtn = target.querySelector('[data-pick-logo="' + key + '"]');
      const clearBtn = target.querySelector('[data-clear-logo="' + key + '"]');
      const fileInput = document.getElementById("file-" + suffix);
      const prevImg = document.getElementById("prev-" + suffix);
      const metaEl = document.getElementById("meta-" + suffix);

      if (pickBtn && fileInput) {
        pickBtn.addEventListener("click", () => {
          App.playSound("click");
          fileInput.click();
        });
      }

      if (clearBtn) {
        clearBtn.addEventListener("click", () => {
          App.playSound("click");
          pendingLogos[key] = "";
          if (prevImg) prevImg.src = window.__FALLBACK_LOGO_URI;
          if (metaEl) metaEl.textContent = "Akan direset ke default";
        });
      }

      if (fileInput) {
        fileInput.addEventListener("change", async function () {
          const file = fileInput.files && fileInput.files[0];
          if (!file) return;

          try {
            if (metaEl) metaEl.textContent = "Mengompres gambar...";
            const compressed = await compressLogoUnder30KB(file);
            pendingLogos[key] = compressed.dataUrl;
            if (prevImg) prevImg.src = compressed.dataUrl;
            if (metaEl) metaEl.textContent = "Siap simpan (" + compressed.sizeKB + " KB)";
            App.playSound("success");
            App.utils.showToast("Gambar berhasil dikompres (" + compressed.sizeKB + " KB).", "success");
          } catch (err) {
            App.playSound("error");
            if (metaEl) metaEl.textContent = "Gagal kompres gambar";
            App.utils.showToast(err.message || "Gagal memproses gambar.", "error");
          }
        });
      }
    });

    const form = document.getElementById("form-admin-branding");
    if (form) {
      form.addEventListener("submit", async function (e) {
        e.preventDefault();
        if (!navigator.onLine) {
          App.utils.showToast("Perangkat offline. Hubungkan ke internet untuk menyimpan ke server.", "warning");
          return;
        }

        const btn = document.getElementById("btn-save-branding");
        const payloadConfig = {
          app_title: String(document.getElementById("cfg-app-title").value || "").trim() || "PRESENSI GURU",
          app_subtitle: String(document.getElementById("cfg-app-subtitle").value || "").trim() || "SMP N 1 Mekarjaya",
          splash_title: String(document.getElementById("cfg-splash-title").value || "").trim() || "PRESENSI GURU",
          splash_subtitle: String(document.getElementById("cfg-splash-subtitle").value || "").trim() || "SMP N 1 Mekarjaya"
        };

        if (pendingLogos.logo_sekolah !== null) payloadConfig.logo_sekolah = pendingLogos.logo_sekolah;
        if (pendingLogos.logo_pemkab !== null) payloadConfig.logo_pemkab = pendingLogos.logo_pemkab;
        if (pendingLogos.app_icon !== null) payloadConfig.app_icon = pendingLogos.app_icon;

        if (btn) {
          btn.disabled = true;
          btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>Menyimpan ke Server...</span>';
        }

        try {
          const res = await App.apiPost("saveConfig", {
            admin_code: verifiedAdminCode,
            config: payloadConfig
          });

          if (res && res.status === "ok") {
            App.playSound("success");
            App.state.config = Object.assign({}, App.state.config, res.config || payloadConfig);
            pendingLogos = { logo_sekolah: null, logo_pemkab: null, app_icon: null };
            await App.offlineDB.saveBootstrapCache({
              config: App.state.config,
              guru: App.state.guru,
              presensi: App.state.presensi,
              server_time_wib: App.state.serverTimeWib
            });
            App.applyBranding();
            App.emit("data-updated", App.state);
            App.utils.showToast("Identitas & branding berhasil disimpan untuk semua perangkat.", "success");
            renderSubTabBranding();
          } else {
            App.playSound("error");
            App.utils.showToast((res && res.message) || "Gagal menyimpan konfigurasi branding.", "error");
          }
        } catch (err) {
          App.playSound("error");
          App.utils.showToast("Kesalahan jaringan saat menyimpan branding: " + err.message, "error");
        } finally {
          if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i><span>Simpan Identitas & Branding Global</span>';
          }
        }
      });
    }
  }

  /**
   * ==========================================================================
   * SUB-TAB B: KUNCI LOKASI PUSAT SEKOLAH (ANTI-ERROR)
   * ==========================================================================
   */
  function renderSubTabLokasi() {
    const target = document.getElementById("admin-subtab-content");
    if (!target) return;

    const cfg = App.state.config || {};
    const esc = App.utils.escapeHtml;
    const isLocked = String(cfg.location_locked || "false").toLowerCase() === "true";

    const currentLat = String(cfg.center_lat || "").replace(/,/g, ".");
    const currentLng = String(cfg.center_lng || "").replace(/,/g, ".");
    const currentRadius = String(cfg.radius_m || "500").replace(/,/g, ".");

    const lockBadgeHtml = isLocked
      ? '<span class="badge badge-success"><i class="fa-solid fa-lock"></i> Terkunci Aktif</span>'
      : '<span class="badge badge-warning"><i class="fa-solid fa-lock-open"></i> Belum Terkunci</span>';

    const warningHtml = gpsAccuracyWarning
      ? '<div class="admin-alert-box admin-alert-warning"><i class="fa-solid fa-triangle-exclamation"></i> ' + esc(gpsAccuracyWarning) + "</div>"
      : "";

    let testResultHtml = "";
    if (gpsTestingResult) {
      const boxCls = gpsTestingResult.inRange ? "admin-alert-success" : "admin-alert-danger";
      const statusLabel = gpsTestingResult.inRange
        ? "DALAM RADIUS SEKOLAH (Valid untuk Presensi Hadir)"
        : "DI LUAR RADIUS SEKOLAH (Melebihi Batas Radius)";

      testResultHtml =
        '<div class="admin-alert-box ' + boxCls + '" style="margin-top: 12px;">' +
        '<div style="font-weight: 800; margin-bottom: 4px;"><i class="fa-solid fa-ruler-combined"></i> Hasil Uji Jarak GPS:</div>' +
        "<div>• Posisi HP Anda: <strong>" + esc(gpsTestingResult.userLat) + ", " + esc(gpsTestingResult.userLng) + "</strong> (Akurasi ±" + esc(gpsTestingResult.accuracy) + " m)</div>" +
        "<div>• Jarak ke Titik Sekolah: <strong>" + esc(gpsTestingResult.distanceM) + " meter</strong> (Batas: " + esc(gpsTestingResult.radiusM) + " m)</div>" +
        '<div style="margin-top: 4px; font-weight: 700;">Status: ' + esc(statusLabel) + "</div>" +
        "</div>";
    }

    target.innerHTML =
      '<div class="card">' +
      '<div class="card-header">' +
      '<h3 class="card-title"><i class="fa-solid fa-location-crosshairs"></i> Titik Pusat Lokasi Sekolah</h3>' +
      lockBadgeHtml +
      "</div>" +
      '<div class="admin-alert-box admin-alert-info">' +
      '<i class="fa-solid fa-circle-info"></i> Koordinat wajib menggunakan pemisah desimal <strong>titik (.)</strong>, contoh: <code>-6.917464</code> dan <code>107.619123</code>.' +
      "</div>" +
      warningHtml +
      '<div style="margin-bottom: 14px; display: flex; gap: 8px; flex-wrap: wrap;">' +
      '<button type="button" id="btn-gps-capture" class="btn btn-gold btn-sm"' + (isLocked ? " disabled" : "") + ">" +
      '<i class="fa-solid fa-satellite-dish"></i>' +
      "<span>Ambil Titik GPS Saat Ini</span>" +
      "</button>" +
      (isLocked
        ? '<button type="button" id="btn-gps-unlock" class="btn btn-outline btn-sm">' +
          '<i class="fa-solid fa-lock-open"></i>' +
          "<span>Buka Kunci</span>" +
          "</button>"
        : "") +
      "</div>" +
      '<form id="form-admin-lokasi" novalidate>' +
      '<div class="admin-coord-grid">' +
      '<div class="form-group">' +
      '<label class="form-label" for="loc-lat">Latitude Pusat</label>' +
      '<input type="text" inputmode="decimal" id="loc-lat" class="form-control" placeholder="-6.xxxxxx" value="' + esc(currentLat) + '"' + (isLocked ? " disabled" : "") + " />" +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="loc-lng">Longitude Pusat</label>' +
      '<input type="text" inputmode="decimal" id="loc-lng" class="form-control" placeholder="107.xxxxxx" value="' + esc(currentLng) + '"' + (isLocked ? " disabled" : "") + " />" +
      "</div>" +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="loc-radius">Radius Toleransi Kehadiran (Meter)</label>' +
      '<input type="text" inputmode="numeric" id="loc-radius" class="form-control" placeholder="500" value="' + esc(currentRadius) + '"' + (isLocked ? " disabled" : "") + " />" +
      "</div>" +
      (!isLocked
        ? '<button type="submit" id="btn-save-lock-lokasi" class="btn btn-primary btn-block" style="margin-bottom: 10px;">' +
          '<i class="fa-solid fa-lock"></i>' +
          "<span>Simpan & Kunci Lokasi untuk Semua Perangkat</span>" +
          "</button>"
        : "") +
      "</form>" +
      '<button type="button" id="btn-test-distance" class="btn btn-outline btn-block">' +
      '<i class="fa-solid fa-person-walking-arrow-right"></i>' +
      "<span>Uji Jarak Saya Sekarang</span>" +
      "</button>" +
      testResultHtml +
      "</div>";

    // Ambil GPS Saat Ini
    const btnCapture = document.getElementById("btn-gps-capture");
    if (btnCapture) {
      btnCapture.addEventListener("click", function () {
        App.playSound("click");
        if (!("geolocation" in navigator)) {
          App.utils.showToast("Perangkat/browser ini tidak mendukung GPS Geolocation.", "error");
          return;
        }

        btnCapture.disabled = true;
        btnCapture.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>Mengunci Satelit GPS...</span>';

        navigator.geolocation.getCurrentPosition(
          function (pos) {
            const lat = Number(pos.coords.latitude.toFixed(7));
            const lng = Number(pos.coords.longitude.toFixed(7));
            const acc = Math.round(pos.coords.accuracy || 0);

            const latInput = document.getElementById("loc-lat");
            const lngInput = document.getElementById("loc-lng");
            if (latInput) latInput.value = String(lat).replace(/,/g, ".");
            if (lngInput) lngInput.value = String(lng).replace(/,/g, ".");

            if (acc > 50) {
              gpsAccuracyWarning =
                "Peringatan Akurasi GPS: Akurasi saat ini ±" +
                acc +
                " meter (lebih dari 50 meter). Disarankan berpindah ke halaman terbuka lalu ambil ulang titik GPS agar lebih presisi.";
              App.playSound("error");
            } else {
              gpsAccuracyWarning = "";
              App.playSound("success");
              App.utils.showToast("Titik GPS berhasil diambil (Akurasi ±" + acc + " meter).", "success");
            }

            btnCapture.disabled = false;
            btnCapture.innerHTML = '<i class="fa-solid fa-satellite-dish"></i><span>Ambil Titik GPS Saat Ini</span>';

            // Perbarui peringatan tanpa menghapus nilai input yang baru diambil
            const existingWarn = target.querySelector(".admin-alert-warning");
            if (existingWarn) existingWarn.remove();
            if (gpsAccuracyWarning) {
              const warnDiv = document.createElement("div");
              warnDiv.className = "admin-alert-box admin-alert-warning";
              warnDiv.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> ' + esc(gpsAccuracyWarning);
              const infoBox = target.querySelector(".admin-alert-info");
              if (infoBox && infoBox.parentNode) {
                infoBox.parentNode.insertBefore(warnDiv, infoBox.nextSibling);
              }
            }
          },
          function (err) {
            btnCapture.disabled = false;
            btnCapture.innerHTML = '<i class="fa-solid fa-satellite-dish"></i><span>Ambil Titik GPS Saat Ini</span>';
            App.playSound("error");
            let msg = "Gagal membaca lokasi GPS.";
            if (err.code === 1) msg = "Izin akses lokasi ditolak oleh pengguna/browser.";
            else if (err.code === 2) msg = "Sinyal lokasi GPS tidak tersedia.";
            else if (err.code === 3) msg = "Waktu pencarian sinyal GPS habis (timeout).";
            App.utils.showToast(msg, "error");
          },
          {
            enableHighAccuracy: true,
            timeout: 15000,
            maximumAge: 0
          }
        );
      });
    }

    // Buka Kunci Lokasi
    const btnUnlock = document.getElementById("btn-gps-unlock");
    if (btnUnlock) {
      btnUnlock.addEventListener("click", function () {
        App.playSound("click");
        App.state.config.location_locked = "false";
        gpsAccuracyWarning = "";
        renderSubTabLokasi();
        App.utils.showToast("Kunci lokasi dibuka. Silakan sesuaikan koordinat lalu klik Simpan & Kunci.", "info");
      });
    }

    // Simpan & Kunci Lokasi
    const formLokasi = document.getElementById("form-admin-lokasi");
    if (formLokasi) {
      formLokasi.addEventListener("submit", async function (e) {
        e.preventDefault();
        if (!navigator.onLine) {
          App.utils.showToast("Perangkat sedang offline. Hubungkan internet untuk mengunci lokasi ke server.", "warning");
          return;
        }

        const rawLat = document.getElementById("loc-lat").value;
        const rawLng = document.getElementById("loc-lng").value;
        const rawRad = document.getElementById("loc-radius").value;

        const parsedLat = App.utils.parseCoord(rawLat);
        const parsedLng = App.utils.parseCoord(rawLng);
        const parsedRad = Number(String(rawRad || "").trim().replace(/,/g, "."));

        if (parsedLat === null || parsedLat < -90 || parsedLat > 90) {
          App.playSound("error");
          App.utils.showToast("Latitude tidak valid. Gunakan angka desimal titik (-90 s.d. 90).", "error");
          return;
        }

        if (parsedLng === null || parsedLng < -180 || parsedLng > 180) {
          App.playSound("error");
          App.utils.showToast("Longitude tidak valid. Gunakan angka desimal titik (-180 s.d. 180).", "error");
          return;
        }

        if (!Number.isFinite(parsedRad) || parsedRad < 10 || parsedRad > 50000) {
          App.playSound("error");
          App.utils.showToast("Radius harus berupa angka antara 10 hingga 50.000 meter.", "error");
          return;
        }

        const btnSave = document.getElementById("btn-save-lock-lokasi");
        if (btnSave) {
          btnSave.disabled = true;
          btnSave.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>Mengunci Lokasi...</span>';
        }

        const payloadConfig = {
          center_lat: String(parsedLat),
          center_lng: String(parsedLng),
          radius_m: String(Math.round(parsedRad)),
          location_locked: "true"
        };

        try {
          const res = await App.apiPost("saveConfig", {
            admin_code: verifiedAdminCode,
            config: payloadConfig
          });

          if (res && res.status === "ok") {
            App.playSound("success");
            App.state.config = Object.assign({}, App.state.config, res.config || payloadConfig);
            gpsAccuracyWarning = "";
            await App.offlineDB.saveBootstrapCache({
              config: App.state.config,
              guru: App.state.guru,
              presensi: App.state.presensi,
              server_time_wib: App.state.serverTimeWib
            });
            App.emit("data-updated", App.state);
            App.utils.showToast("Titik pusat sekolah berhasil disimpan & dikunci untuk semua perangkat.", "success");
            renderSubTabLokasi();
          } else {
            App.playSound("error");
            App.utils.showToast((res && res.message) || "Gagal menyimpan titik lokasi.", "error");
          }
        } catch (err) {
          App.playSound("error");
          App.utils.showToast("Gagal menghubungi server: " + err.message, "error");
        } finally {
          if (btnSave) {
            btnSave.disabled = false;
            btnSave.innerHTML = '<i class="fa-solid fa-lock"></i><span>Simpan & Kunci Lokasi untuk Semua Perangkat</span>';
          }
        }
      });
    }

    // Uji Jarak Saya Sekarang
    const btnTest = document.getElementById("btn-test-distance");
    if (btnTest) {
      btnTest.addEventListener("click", function () {
        App.playSound("click");
        const targetLat = App.utils.parseCoord(document.getElementById("loc-lat").value);
        const targetLng = App.utils.parseCoord(document.getElementById("loc-lng").value);
        const targetRad = Number(String(document.getElementById("loc-radius").value || "500").replace(/,/g, ".")) || 500;

        if (targetLat === null || targetLng === null) {
          App.utils.showToast("Isi atau simpan titik koordinat sekolah terlebih dahulu sebelum menguji jarak.", "warning");
          return;
        }

        if (!("geolocation" in navigator)) {
          App.utils.showToast("Browser tidak mendukung GPS Geolocation.", "error");
          return;
        }

        btnTest.disabled = true;
        btnTest.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>Mengukur Jarak GPS...</span>';

        navigator.geolocation.getCurrentPosition(
          function (pos) {
            const uLat = Number(pos.coords.latitude.toFixed(7));
            const uLng = Number(pos.coords.longitude.toFixed(7));
            const acc = Math.round(pos.coords.accuracy || 0);
            const dist = App.utils.haversineMeters(uLat, uLng, targetLat, targetLng);

            gpsTestingResult = {
              userLat: String(uLat),
              userLng: String(uLng),
              accuracy: String(acc),
              distanceM: String(dist),
              radiusM: String(Math.round(targetRad)),
              inRange: dist <= targetRad
            };

            App.playSound("success");
            renderSubTabLokasi();
          },
          function () {
            btnTest.disabled = false;
            btnTest.innerHTML = '<i class="fa-solid fa-person-walking-arrow-right"></i><span>Uji Jarak Saya Sekarang</span>';
            App.playSound("error");
            App.utils.showToast("Gagal mendapatkan posisi GPS perangkat saat ini.", "error");
          },
          {
            enableHighAccuracy: true,
            timeout: 15000,
            maximumAge: 0
          }
        );
      });
    }
  }

  /**
   * ==========================================================================
   * SUB-TAB C: MANAJEMEN DATA GURU
   * ==========================================================================
   */
  function renderSubTabGuru() {
    const target = document.getElementById("admin-subtab-content");
    if (!target) return;

    const esc = App.utils.escapeHtml;
    const allGuru = Array.isArray(App.state.guru) ? App.state.guru : [];
    const editingObj = editingGuruId
      ? allGuru.find((g) => g.id === editingGuruId) || null
      : null;

    const q = guruSearchQuery.trim().toLowerCase();
    const filteredGuru = q
      ? allGuru.filter(
          (g) =>
            String(g.nama || "").toLowerCase().includes(q) ||
            String(g.nip || "").toLowerCase().includes(q)
        )
      : allGuru;

    let listHtml = "";
    if (filteredGuru.length === 0) {
      listHtml =
        '<div style="text-align: center; padding: 24px 12px; color: var(--text-muted); font-size: 0.85rem;">' +
        (allGuru.length === 0
          ? "Belum ada data guru terdaftar. Tambahkan melalui formulir di atas."
          : "Tidak ada guru yang cocok dengan kata kunci pencarian.") +
        "</div>";
    } else {
      listHtml = '<div class="guru-list-container">';
      filteredGuru.forEach((g) => {
        const nipLabel = g.nip ? "NIP. " + g.nip : "NIP: -";
        listHtml +=
          '<div class="guru-item-card">' +
          '<div class="guru-item-info">' +
          '<div class="guru-item-name">' + esc(g.nama) + "</div>" +
          '<div class="guru-item-nip">' + esc(nipLabel) + "</div>" +
          "</div>" +
          '<div class="guru-item-actions">' +
          '<button type="button" class="btn btn-outline btn-sm" data-edit-guru="' + esc(g.id) + '" title="Edit Guru">' +
          '<i class="fa-solid fa-pen-to-square"></i>' +
          "</button>" +
          '<button type="button" class="btn btn-danger btn-sm" data-del-guru="' + esc(g.id) + '" title="Hapus Guru">' +
          '<i class="fa-solid fa-trash-can"></i>' +
          "</button>" +
          "</div>" +
          "</div>";
      });
      listHtml += "</div>";
    }

    target.innerHTML =
      '<div class="card">' +
      '<div class="card-header">' +
      '<h3 class="card-title"><i class="fa-solid fa-user-plus"></i> ' +
      (editingObj ? "Edit Data Guru" : "Tambah Guru Baru") +
      "</h3>" +
      '<span class="badge badge-navy">' + allGuru.length + " Guru</span>" +
      "</div>" +
      '<form id="form-admin-guru">' +
      '<div class="form-group">' +
      '<label class="form-label" for="guru-nama-input">Nama Lengkap & Gelar</label>' +
      '<input type="text" id="guru-nama-input" class="form-control" placeholder="Contoh: Drs. Ahmad Suryana, M.Pd." value="' +
      esc(editingObj ? editingObj.nama : "") +
      '" required />' +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="guru-nip-input">NIP (Opsional / Kosongkan jika Honorer)</label>' +
      '<input type="text" id="guru-nip-input" class="form-control" placeholder="Contoh: 197804122005011008" value="' +
      esc(editingObj ? editingObj.nip : "") +
      '" />' +
      "</div>" +
      '<div style="display: flex; gap: 8px;">' +
      '<button type="submit" id="btn-save-guru" class="btn btn-primary" style="flex: 1;">' +
      '<i class="fa-solid fa-floppy-disk"></i>' +
      "<span>" + (editingObj ? "Simpan Perubahan" : "Simpan Data Guru") + "</span>" +
      "</button>" +
      (editingObj
        ? '<button type="button" id="btn-cancel-edit-guru" class="btn btn-outline">Batal</button>'
        : "") +
      "</div>" +
      "</form>" +
      "</div>" +
      '<div class="card">' +
      '<div class="card-header">' +
      '<h3 class="card-title"><i class="fa-solid fa-address-book"></i> Daftar Guru Terdaftar</h3>' +
      "</div>" +
      '<div class="form-group" style="margin-bottom: 6px;">' +
      '<input type="search" id="guru-search-input" class="form-control" placeholder="Cari nama guru atau NIP..." value="' +
      esc(guruSearchQuery) +
      '" />' +
      "</div>" +
      listHtml +
      "</div>";

    // Simpan / Update Guru
    const formGuru = document.getElementById("form-admin-guru");
    if (formGuru) {
      formGuru.addEventListener("submit", async function (e) {
        e.preventDefault();
        if (!navigator.onLine) {
          App.utils.showToast("Perangkat sedang offline. Hubungkan internet untuk menyimpan data guru.", "warning");
          return;
        }

        const nama = String(document.getElementById("guru-nama-input").value || "").trim();
        const nip = String(document.getElementById("guru-nip-input").value || "").trim();

        if (!nama) {
          App.playSound("error");
          App.utils.showToast("Nama lengkap guru wajib diisi.", "error");
          return;
        }

        const btnSave = document.getElementById("btn-save-guru");
        if (btnSave) {
          btnSave.disabled = true;
          btnSave.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>Menyimpan...</span>';
        }

        try {
          const res = await App.apiPost("saveGuru", {
            admin_code: verifiedAdminCode,
            guru: {
              id: editingGuruId || "",
              nama: nama,
              nip: nip
            }
          });

          if (res && res.status === "ok") {
            App.playSound("success");
            App.state.guru = Array.isArray(res.guru) ? res.guru : App.state.guru;
            editingGuruId = "";
            await App.offlineDB.saveBootstrapCache({
              config: App.state.config,
              guru: App.state.guru,
              presensi: App.state.presensi,
              server_time_wib: App.state.serverTimeWib
            });
            App.emit("data-updated", App.state);
            App.utils.showToast(res.message || "Data guru berhasil disimpan.", "success");
            renderSubTabGuru();
          } else {
            App.playSound("error");
            App.utils.showToast((res && res.message) || "Gagal menyimpan data guru.", "error");
          }
        } catch (err) {
          App.playSound("error");
          App.utils.showToast("Gagal terhubung ke server: " + err.message, "error");
        } finally {
          if (btnSave) {
            btnSave.disabled = false;
            btnSave.innerHTML = '<i class="fa-solid fa-floppy-disk"></i><span>Simpan Data Guru</span>';
          }
        }
      });
    }

    // Batal Edit
    const btnCancelEdit = document.getElementById("btn-cancel-edit-guru");
    if (btnCancelEdit) {
      btnCancelEdit.addEventListener("click", function () {
        App.playSound("click");
        editingGuruId = "";
        renderSubTabGuru();
      });
    }

    // Pencarian cepat
    const searchInput = document.getElementById("guru-search-input");
    if (searchInput) {
      searchInput.addEventListener("input", function () {
        guruSearchQuery = searchInput.value;
        const caretPos = searchInput.selectionStart;
        renderSubTabGuru();
        const refreshedInput = document.getElementById("guru-search-input");
        if (refreshedInput) {
          refreshedInput.focus();
          refreshedInput.setSelectionRange(caretPos, caretPos);
        }
      });
    }

    // Tombol Edit per baris
    target.querySelectorAll("[data-edit-guru]").forEach((btn) => {
      btn.addEventListener("click", function () {
        App.playSound("click");
        editingGuruId = btn.getAttribute("data-edit-guru") || "";
        renderSubTabGuru();
        const nameInput = document.getElementById("guru-nama-input");
        if (nameInput) nameInput.focus();
      });
    });

    // Tombol Hapus per baris (wajib confirmDialog)
    target.querySelectorAll("[data-del-guru]").forEach((btn) => {
      btn.addEventListener("click", function () {
        const id = btn.getAttribute("data-del-guru");
        const guruObj = allGuru.find((g) => g.id === id);
        const guruName = guruObj ? guruObj.nama : "guru ini";

        App.playSound("click");
        App.utils.confirmDialog(
          "Hapus Data Guru",
          'Apakah Anda yakin ingin menghapus "' + guruName + '" dari daftar guru? Tindakan ini akan langsung diperbarui ke server.',
          async function () {
            if (!navigator.onLine) {
              App.utils.showToast("Perangkat sedang offline. Tidak dapat menghapus data.", "warning");
              return;
            }

            try {
              const res = await App.apiPost("deleteGuru", {
                admin_code: verifiedAdminCode,
                id: id
              });

              if (res && res.status === "ok") {
                App.playSound("success");
                if (editingGuruId === id) editingGuruId = "";
                App.state.guru = Array.isArray(res.guru) ? res.guru : App.state.guru;
                await App.offlineDB.saveBootstrapCache({
                  config: App.state.config,
                  guru: App.state.guru,
                  presensi: App.state.presensi,
                  server_time_wib: App.state.serverTimeWib
                });
                App.emit("data-updated", App.state);
                App.utils.showToast("Data guru berhasil dihapus.", "success");
                renderSubTabGuru();
              } else {
                App.playSound("error");
                App.utils.showToast((res && res.message) || "Gagal menghapus data guru.", "error");
              }
            } catch (err) {
              App.playSound("error");
              App.utils.showToast("Kesalahan jaringan saat menghapus guru: " + err.message, "error");
            }
          },
          { confirmText: "Ya, Hapus", danger: true }
        );
      });
    });
  }

  /**
   * ==========================================================================
   * SUB-TAB D: KEAMANAN KODE AKSES & SERVER
   * ==========================================================================
   */
  function renderSubTabKeamanan() {
    const target = document.getElementById("admin-subtab-content");
    if (!target) return;

    const cfg = App.state.config || {};
    const esc = App.utils.escapeHtml;
    const activeApiUrl = window.AppConfig.getApiUrl() || cfg.web_app_url || "";

    target.innerHTML =
      '<div class="card">' +
      '<div class="card-header">' +
      '<h3 class="card-title"><i class="fa-solid fa-key"></i> Kode Akses Aplikasi & Admin</h3>' +
      "</div>" +
      '<form id="form-admin-codes">' +
      '<div class="form-group">' +
      '<label class="form-label" for="sec-setup-code">Kode Akses First Time Setup (Aktivasi Awal Perangkat)</label>' +
      '<div class="input-with-toggle">' +
      '<input type="password" id="sec-setup-code" class="form-control" value="' + esc(cfg.setup_code || "diwantara01") + '" required />' +
      '<button type="button" class="btn-toggle-eye" data-toggle-pwd="sec-setup-code"><i class="fa-solid fa-eye"></i></button>' +
      "</div>" +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="sec-admin-code">Kode Akses Menu Admin (Harus berbeda dari kode setup)</label>' +
      '<div class="input-with-toggle">' +
      '<input type="password" id="sec-admin-code" class="form-control" value="' + esc(cfg.admin_code || "diwantara02") + '" required />' +
      '<button type="button" class="btn-toggle-eye" data-toggle-pwd="sec-admin-code"><i class="fa-solid fa-eye"></i></button>' +
      "</div>" +
      "</div>" +
      '<button type="submit" id="btn-save-codes" class="btn btn-primary btn-block">' +
      '<i class="fa-solid fa-shield-check"></i>' +
      "<span>Simpan Perubahan Kode Akses</span>" +
      "</button>" +
      "</form>" +
      "</div>" +
      '<div class="card">' +
      '<div class="card-header">' +
      '<h3 class="card-title"><i class="fa-solid fa-server"></i> Koneksi Web App Google Sheets</h3>' +
      "</div>" +
      '<div class="form-group">' +
      '<label class="form-label" for="sec-webapp-url">URL Web App Google Apps Script (/exec)</label>' +
      '<input type="url" id="sec-webapp-url" class="form-control" placeholder="https://script.google.com/macros/s/.../exec" value="' + esc(activeApiUrl) + '" />' +
      "</div>" +
      '<div id="server-test-feedback" class="admin-alert-box admin-alert-info hidden"></div>' +
      '<div style="display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px;">' +
      '<button type="button" id="btn-test-webapp" class="btn btn-outline btn-sm" style="flex: 1;">' +
      '<i class="fa-solid fa-plug-circle-check"></i><span>Tes Koneksi</span>' +
      "</button>" +
      '<button type="button" id="btn-save-webapp" class="btn btn-primary btn-sm" style="flex: 1;">' +
      '<i class="fa-solid fa-floppy-disk"></i><span>Simpan & Kunci Lokal</span>' +
      "</button>" +
      "</div>" +
      '<div class="admin-alert-box admin-alert-info" style="margin-bottom: 0;">' +
      '<i class="fa-solid fa-circle-info"></i> <strong>Info Sinkronisasi:</strong> Tombol di atas menyimpan URL pada perangkat ini dan menyinkronkannya ke sheet <code>Config</code> server. Agar perangkat baru otomatis terhubung tanpa pengaturan ulang, pastikan URL juga ditempel pada <code>DEFAULT_API_URL</code> di file <code>js/config.js</code>.' +
      "</div>" +
      "</div>";

    // Toggle lihat/sembunyikan kode
    target.querySelectorAll("[data-toggle-pwd]").forEach((btn) => {
      btn.addEventListener("click", function () {
        const targetId = btn.getAttribute("data-toggle-pwd");
        const inp = document.getElementById(targetId);
        if (!inp) return;
        const isPwd = inp.type === "password";
        inp.type = isPwd ? "text" : "password";
        btn.innerHTML = isPwd
          ? '<i class="fa-solid fa-eye-slash"></i>'
          : '<i class="fa-solid fa-eye"></i>';
      });
    });

    // Simpan perubahan kode akses
    const formCodes = document.getElementById("form-admin-codes");
    if (formCodes) {
      formCodes.addEventListener("submit", async function (e) {
        e.preventDefault();
        if (!navigator.onLine) {
          App.utils.showToast("Perangkat sedang offline. Tidak dapat memperbarui kode akses.", "warning");
          return;
        }

        const newSetupCode = String(document.getElementById("sec-setup-code").value || "").trim();
        const newAdminCode = String(document.getElementById("sec-admin-code").value || "").trim();

        if (!newSetupCode || !newAdminCode) {
          App.playSound("error");
          App.utils.showToast("Kode Akses Setup dan Kode Akses Admin tidak boleh kosong.", "error");
          return;
        }

        if (newSetupCode.length < 4 || newAdminCode.length < 4) {
          App.playSound("error");
          App.utils.showToast("Kode akses minimal terdiri dari 4 karakter.", "error");
          return;
        }

        if (newSetupCode === newAdminCode) {
          App.playSound("error");
          App.utils.showToast("Kode Akses First Time Setup dan Kode Akses Admin tidak boleh sama.", "error");
          return;
        }

        const btnSave = document.getElementById("btn-save-codes");
        if (btnSave) {
          btnSave.disabled = true;
          btnSave.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>Menyimpan Kode...</span>';
        }

        try {
          const res = await App.apiPost("saveConfig", {
            admin_code: verifiedAdminCode,
            config: {
              setup_code: newSetupCode,
              admin_code: newAdminCode
            }
          });

          if (res && res.status === "ok") {
            App.playSound("success");
            verifiedAdminCode = newAdminCode;
            App.state.config = Object.assign({}, App.state.config, res.config || {
              setup_code: newSetupCode,
              admin_code: newAdminCode
            });
            await App.offlineDB.saveBootstrapCache({
              config: App.state.config,
              guru: App.state.guru,
              presensi: App.state.presensi,
              server_time_wib: App.state.serverTimeWib
            });
            App.utils.showToast("Kode akses berhasil diperbarui dan disinkronkan ke server.", "success");
          } else {
            App.playSound("error");
            App.utils.showToast((res && res.message) || "Gagal memperbarui kode akses.", "error");
          }
        } catch (err) {
          App.playSound("error");
          App.utils.showToast("Kesalahan jaringan: " + err.message, "error");
        } finally {
          if (btnSave) {
            btnSave.disabled = false;
            btnSave.innerHTML = '<i class="fa-solid fa-shield-check"></i><span>Simpan Perubahan Kode Akses</span>';
          }
        }
      });
    }

    // Tes koneksi Web App URL
    const btnTestUrl = document.getElementById("btn-test-webapp");
    const feedbackBox = document.getElementById("server-test-feedback");
    if (btnTestUrl) {
      btnTestUrl.addEventListener("click", async function () {
        App.playSound("click");
        const rawUrl = String(document.getElementById("sec-webapp-url").value || "").trim();
        if (!/^https:\/\/script\.google\.com\/.+/i.test(rawUrl) && !/^https?:\/\/.+/i.test(rawUrl)) {
          App.utils.showToast("Masukkan URL Web App Google Apps Script yang valid (https://...).", "error");
          return;
        }

        btnTestUrl.disabled = true;
        btnTestUrl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>Menguji...</span>';

        const startMs = Date.now();
        try {
          const testUrl = new URL(rawUrl);
          testUrl.searchParams.set("action", "bootstrap");
          const resp = await fetch(testUrl.toString(), { method: "GET", redirect: "follow" });
          const data = await resp.json();
          const elapsed = Date.now() - startMs;

          if (data && data.status === "ok") {
            App.playSound("success");
            if (feedbackBox) {
              feedbackBox.className = "admin-alert-box admin-alert-success";
              feedbackBox.innerHTML =
                '<i class="fa-solid fa-circle-check"></i> <strong>Koneksi Berhasil!</strong> (' +
                elapsed +
                " ms)<br/>Waktu Server WIB: <code>" +
                esc(data.server_time_wib || "-") +
                "</code> • Guru terdaftar: <strong>" +
                (Array.isArray(data.guru) ? data.guru.length : 0) +
                "</strong>";
              feedbackBox.classList.remove("hidden");
            }
          } else {
            throw new Error((data && data.message) || "Respons server tidak valid.");
          }
        } catch (err) {
          App.playSound("error");
          if (feedbackBox) {
            feedbackBox.className = "admin-alert-box admin-alert-danger";
            feedbackBox.innerHTML =
              '<i class="fa-solid fa-circle-xmark"></i> <strong>Koneksi Gagal:</strong> ' +
              esc(err.message);
            feedbackBox.classList.remove("hidden");
          }
        } finally {
          btnTestUrl.disabled = false;
          btnTestUrl.innerHTML = '<i class="fa-solid fa-plug-circle-check"></i><span>Tes Koneksi</span>';
        }
      });
    }

    // Simpan & Kunci Lokal URL Web App + sinkron ke Config server
    const btnSaveUrl = document.getElementById("btn-save-webapp");
    if (btnSaveUrl) {
      btnSaveUrl.addEventListener("click", async function () {
        App.playSound("click");
        const rawUrl = String(document.getElementById("sec-webapp-url").value || "").trim();
        if (!/^https?:\/\/.+/i.test(rawUrl)) {
          App.utils.showToast("URL Web App tidak valid.", "error");
          return;
        }

        window.AppConfig.setApiUrl(rawUrl);
        App.state.config.web_app_url = rawUrl;

        if (navigator.onLine) {
          btnSaveUrl.disabled = true;
          btnSaveUrl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>Menyimpan...</span>';
          try {
            const res = await App.apiPost("saveConfig", {
              admin_code: verifiedAdminCode,
              config: { web_app_url: rawUrl }
            });
            if (res && res.status === "ok") {
              App.playSound("success");
              await App.syncBootstrap(true);
              App.utils.showToast("URL Web App disimpan di perangkat & disinkronkan ke server.", "success");
            } else {
              App.utils.showToast("Tersimpan di perangkat lokal, namun gagal sinkron ke Config server.", "warning");
            }
          } catch (err) {
            App.utils.showToast("URL Web App dikunci di perangkat lokal.", "info");
          } finally {
            btnSaveUrl.disabled = false;
            btnSaveUrl.innerHTML = '<i class="fa-solid fa-floppy-disk"></i><span>Simpan & Kunci Lokal</span>';
          }
        } else {
          App.playSound("success");
          App.utils.showToast("URL Web App berhasil disimpan & dikunci di perangkat ini.", "success");
        }
      });
    }
  }

  /**
   * ==========================================================================
   * SUB-TAB E: RESET PROGRAM (KONFIRMASI GANDA KETIK "RESET")
   * ==========================================================================
   */
  function renderSubTabReset() {
    const target = document.getElementById("admin-subtab-content");
    if (!target) return;

    target.innerHTML =
      '<div class="card">' +
      '<div class="card-header">' +
      '<h3 class="card-title" style="color: var(--danger-600);"><i class="fa-solid fa-triangle-exclamation"></i> Reset Data & Pemulihan Sistem</h3>' +
      "</div>" +
      '<div class="admin-alert-box admin-alert-warning">' +
      '<i class="fa-solid fa-shield-exclamation"></i> <strong>Perhatian:</strong> Penghapusan data bersifat permanen pada Google Sheets. Pastikan Anda telah mengekspor laporan rekap sebelum melakukan reset.' +
      "</div>" +
      '<div class="reset-option-card">' +
      "<div>" +
      '<div class="reset-option-title">1. Reset Data Presensi Saja</div>' +
      '<div class="reset-option-desc">Menghapus seluruh riwayat absensi di sheet Presensi. Data guru & pengaturan tetap aman.</div>' +
      "</div>" +
      '<button type="button" class="btn btn-outline btn-sm" data-reset-target="presensi" data-reset-label="Reset Data Presensi Saja">Reset</button>' +
      "</div>" +
      '<div class="reset-option-card">' +
      "<div>" +
      '<div class="reset-option-title">2. Reset Data Guru Saja</div>' +
      '<div class="reset-option-desc">Menghapus seluruh daftar guru di sheet Guru. Riwayat presensi lama & pengaturan tetap ada.</div>' +
      "</div>" +
      '<button type="button" class="btn btn-outline btn-sm" data-reset-target="guru" data-reset-label="Reset Data Guru Saja">Reset</button>' +
      "</div>" +
      '<div class="reset-option-card">' +
      "<div>" +
      '<div class="reset-option-title">3. Reset Pengaturan ke Default</div>' +
      '<div class="reset-option-desc">Mengembalikan judul, logo, koordinat GPS, dan kode akses ke nilai bawaan pabrik.</div>' +
      "</div>" +
      '<button type="button" class="btn btn-outline btn-sm" data-reset-target="config" data-reset-label="Reset Pengaturan ke Default">Reset</button>' +
      "</div>" +
      '<div class="reset-option-card is-critical">' +
      "<div>" +
      '<div class="reset-option-title">4. Reset Keseluruhan (Semua Data)</div>' +
      '<div class="reset-option-desc">Menghapus seluruh data Presensi, Data Guru, dan mengembalikan Config ke awal.</div>' +
      "</div>" +
      '<button type="button" class="btn btn-danger btn-sm" data-reset-target="all" data-reset-label="Reset Keseluruhan (Semua Data)">Reset Total</button>' +
      "</div>" +
      "</div>";

    target.querySelectorAll("[data-reset-target]").forEach((btn) => {
      btn.addEventListener("click", function () {
        const resetTarget = btn.getAttribute("data-reset-target");
        const resetLabel = btn.getAttribute("data-reset-label");
        openDoubleConfirmResetModal(resetTarget, resetLabel);
      });
    });
  }

  /**
   * Modal konfirmasi ganda yang mewajibkan pengetikan kata "RESET".
   */
  function openDoubleConfirmResetModal(resetTarget, resetLabel) {
    App.playSound("click");
    const esc = App.utils.escapeHtml;

    const modalHtml =
      '<div class="modal-header">' +
      '<h3 class="modal-title" style="color: var(--danger-600);"><i class="fa-solid fa-triangle-exclamation"></i> Konfirmasi Ganda Reset</h3>' +
      '<button type="button" class="modal-close-btn" id="btn-close-reset-modal" aria-label="Tutup"><i class="fa-solid fa-xmark"></i></button>' +
      "</div>" +
      '<div class="modal-body">' +
      '<p style="margin-bottom: 10px;">Anda akan menjalankan perintah: <strong>' + esc(resetLabel) + "</strong>.</p>" +
      '<p style="margin-bottom: 12px; font-size: 0.84rem;">Untuk mencegah ketidaksengajaan, ketik kata <strong style="color: var(--danger-600);">RESET</strong> dengan huruf kapital pada kolom di bawah ini:</p>' +
      '<input type="text" id="input-confirm-reset-word" class="form-control" placeholder="Ketik RESET di sini..." autocomplete="off" />' +
      '<div id="reset-modal-err" class="admin-alert-box admin-alert-danger hidden" style="margin-top: 10px; margin-bottom: 0;"></div>' +
      "</div>" +
      '<div class="modal-footer">' +
      '<button type="button" class="btn btn-outline btn-sm" id="btn-cancel-reset-modal">Batal</button>' +
      '<button type="button" class="btn btn-danger btn-sm" id="btn-exec-reset-modal" disabled>' +
      '<i class="fa-solid fa-trash"></i><span>Eksekusi Reset</span>' +
      "</button>" +
      "</div>";

    App.openModal(modalHtml);

    const inputWord = document.getElementById("input-confirm-reset-word");
    const btnExec = document.getElementById("btn-exec-reset-modal");
    const btnCancel = document.getElementById("btn-cancel-reset-modal");
    const btnClose = document.getElementById("btn-close-reset-modal");
    const errBox = document.getElementById("reset-modal-err");

    if (inputWord && btnExec) {
      inputWord.focus();
      inputWord.addEventListener("input", function () {
        const val = String(inputWord.value || "").trim();
        btnExec.disabled = val !== "RESET";
      });
    }

    if (btnCancel) btnCancel.addEventListener("click", () => App.closeModal());
    if (btnClose) btnClose.addEventListener("click", () => App.closeModal());

    if (btnExec) {
      btnExec.addEventListener("click", async function () {
        if (String(inputWord.value || "").trim() !== "RESET") {
          return;
        }

        if (!navigator.onLine) {
          if (errBox) {
            errBox.textContent = "Perangkat sedang offline. Reset membutuhkan koneksi ke server.";
            errBox.classList.remove("hidden");
          }
          return;
        }

        btnExec.disabled = true;
        btnExec.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>Memproses...</span>';

        try {
          const res = await App.apiPost("resetData", {
            admin_code: verifiedAdminCode,
            target: resetTarget
          });

          if (res && res.status === "ok") {
            App.playSound("success");
            if (res.config) {
              App.state.config = Object.assign({}, App.state.config, res.config);
              verifiedAdminCode = App.state.config.admin_code || verifiedAdminCode;
            }
            if (Array.isArray(res.guru)) App.state.guru = res.guru;
            if (Array.isArray(res.presensi)) App.state.presensi = res.presensi;

            await App.offlineDB.saveBootstrapCache({
              config: App.state.config,
              guru: App.state.guru,
              presensi: App.state.presensi,
              server_time_wib: App.state.serverTimeWib
            });

            App.applyBranding();
            App.emit("data-updated", App.state);
            App.closeModal();
            App.utils.showToast(res.message || "Reset data berhasil dijalankan.", "success");
            renderSubTabReset();
          } else {
            App.playSound("error");
            btnExec.disabled = false;
            btnExec.innerHTML = '<i class="fa-solid fa-trash"></i><span>Eksekusi Reset</span>';
            if (errBox) {
              errBox.textContent = (res && res.message) || "Gagal menjalankan reset data.";
              errBox.classList.remove("hidden");
            }
          }
        } catch (err) {
          App.playSound("error");
          btnExec.disabled = false;
          btnExec.innerHTML = '<i class="fa-solid fa-trash"></i><span>Eksekusi Reset</span>';
          if (errBox) {
            errBox.textContent = "Kesalahan jaringan: " + err.message;
            errBox.classList.remove("hidden");
          }
        }
      });
    }
  }

  /**
   * Mengunci akses Admin secara penuh dan menghapus DOM panel admin.
   */
  function lockAndClearAdmin() {
    isUnlocked = false;
    verifiedAdminCode = "";
    editingGuruId = "";
    guruSearchQuery = "";
    gpsTestingResult = null;
    gpsAccuracyWarning = "";
    pendingLogos = { logo_sekolah: null, logo_pemkab: null, app_icon: null };

    const container = document.getElementById(VIEW_ID);
    if (container) {
      container.innerHTML = "";
    }
  }

  /**
   * ==========================================================================
   * 3. LIFECYCLE MODUL (init, onShow, onHide)
   * ==========================================================================
   */
  function init() {
    injectAdminStyles();
    lockAndClearAdmin();
  }

  function onShow() {
    injectAdminStyles();
    // Selalu wajib mulai dalam kondisi terkunci setiap kali tab Admin dibuka
    isUnlocked = false;
    verifiedAdminCode = "";
    renderLockScreen();
  }

  function onHide() {
    // Wajib langsung di-reset ke terkunci dan hapus DOM panel admin
    lockAndClearAdmin();
  }

  App.registerModule("admin", {
    init: init,
    onShow: onShow,
    onHide: onHide
  });
})();