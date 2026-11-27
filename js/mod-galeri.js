/**
 * TAHAP 5 — Modul Galeri Foto Presensi (`js/mod-galeri.js`)
 * Terdaftar via App.registerModule('galeri', { init, onShow, onHide })
 * Target render: #view-galeri
 */
(function () {
  'use strict';

  const MODULE_ID = 'galeri';
  const CONTAINER_SELECTOR = '#view-galeri';
  const STYLE_ID = 'mod-galeri-styles';
  const PAGE_SIZE = 30; // Pagination ketat: maksimal 30 foto per halaman

  // Placeholder SVG ringan untuk gambar gagal muat / koneksi lambat
  const FALLBACK_SVG =
    'data:image/svg+xml;charset=UTF-8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400" width="300" height="400">
        <rect width="300" height="400" fill="#e2e8f0"/>
        <circle cx="150" cy="155" r="38" fill="#cbd5e1"/>
        <path d="M85 265c0-36 29-65 65-65s65 29 65 65" fill="#cbd5e1"/>
        <text x="150" y="325" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#64748b">Foto tidak tersedia</text>
      </svg>`
    );

  // State internal modul
  const state = {
    initialized: false,
    visible: false,
    search: '',
    kategori: 'semua',
    bulan: '',       // YYYY-MM
    tanggal: '',     // YYYY-MM-DD
    sort: 'terbaru', // terbaru | terlama | nama_az
    page: 1,
    allItems: [],
    filteredItems: [],
    activeModalIndex: -1,
    searchTimer: null,
    keydownHandler: null,
    dataEventHandlers: []
  };

  /* =========================================================================
   * 1. INJEKSI CSS TERISOLASI
   * ========================================================================= */
  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .gal-wrap {
        width: 100%;
        max-width: 1280px;
        margin: 0 auto;
        padding: 16px;
        box-sizing: border-box;
        font-family: inherit;
        color: var(--text-primary, #0f172a);
      }

      /* Header & Ringkasan */
      .gal-header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 16px;
      }
      .gal-title-group h2 {
        margin: 0;
        font-size: 1.25rem;
        font-weight: 700;
        line-height: 1.3;
        color: var(--text-primary, #0f172a);
      }
      .gal-subtitle {
        margin: 2px 0 0;
        font-size: 0.84rem;
        color: var(--text-secondary, #64748b);
      }
      .gal-header-actions {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .gal-btn-icon {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 8px 12px;
        border-radius: 10px;
        border: 1px solid var(--border-color, #cbd5e1);
        background: var(--surface-card, #ffffff);
        color: var(--text-primary, #1e293b);
        font-size: 0.84rem;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.15s ease, border-color 0.15s ease;
      }
      .gal-btn-icon:hover {
        background: #f1f5f9;
        border-color: #94a3b8;
      }

      /* Panel Kontrol Filter & Pencarian */
      .gal-controls {
        background: var(--surface-card, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        border-radius: 14px;
        padding: 14px;
        margin-bottom: 16px;
        box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .gal-controls-row {
        display: grid;
        grid-template-columns: repeat(12, 1fr);
        gap: 10px;
      }
      .gal-field {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .gal-field label {
        font-size: 0.75rem;
        font-weight: 600;
        color: var(--text-secondary, #475569);
      }
      .gal-input,
      .gal-select {
        width: 100%;
        box-sizing: border-box;
        padding: 9px 11px;
        border-radius: 9px;
        border: 1px solid var(--border-color, #cbd5e1);
        background: var(--surface-input, #f8fafc);
        color: var(--text-primary, #0f172a);
        font-size: 0.875rem;
        outline: none;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
      }
      .gal-input:focus,
      .gal-select:focus {
        border-color: var(--primary, #2563eb);
        background: #ffffff;
        box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12);
      }
      .gal-col-search   { grid-column: span 4; }
      .gal-col-kategori { grid-column: span 3; }
      .gal-col-bulan    { grid-column: span 2; }
      .gal-col-tanggal  { grid-column: span 2; }
      .gal-col-sort     { grid-column: span 1; min-width: 120px; }

      @media (max-width: 1024px) {
        .gal-col-search   { grid-column: span 6; }
        .gal-col-kategori { grid-column: span 6; }
        .gal-col-bulan    { grid-column: span 4; }
        .gal-col-tanggal  { grid-column: span 4; }
        .gal-col-sort     { grid-column: span 4; }
      }
      @media (max-width: 640px) {
        .gal-col-search,
        .gal-col-kategori,
        .gal-col-bulan,
        .gal-col-tanggal,
        .gal-col-sort {
          grid-column: span 12;
        }
      }

      /* Bar Info Jumlah & Reset */
      .gal-meta-bar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 12px;
        font-size: 0.84rem;
        color: var(--text-secondary, #475569);
      }
      .gal-count-text strong {
        color: var(--text-primary, #0f172a);
      }
      .gal-reset-btn {
        background: transparent;
        border: none;
        color: var(--primary, #2563eb);
        font-size: 0.82rem;
        font-weight: 600;
        cursor: pointer;
        padding: 4px 8px;
        border-radius: 6px;
      }
      .gal-reset-btn:hover {
        background: rgba(37, 99, 235, 0.08);
      }

      /* Grid Foto Portrait 3:4 (4:3 portrait kamera presensi) */
      .gal-grid {
        display: grid;
        grid-template-columns: repeat(5, minmax(0, 1fr));
        gap: 14px;
      }
      @media (max-width: 1120px) {
        .gal-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
      }
      @media (max-width: 820px) {
        .gal-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
      }
      @media (max-width: 540px) {
        .gal-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      }

      /* Kartu Foto */
      .gal-card {
        position: relative;
        width: 100%;
        aspect-ratio: 3 / 4;
        border-radius: 14px;
        overflow: hidden;
        background: #e2e8f0;
        border: 1px solid rgba(15, 23, 42, 0.08);
        cursor: pointer;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.06);
        transition: transform 0.18s ease, box-shadow 0.18s ease;
        user-select: none;
      }
      .gal-card:hover {
        transform: translateY(-2px);
        box-shadow: 0 10px 20px rgba(15, 23, 42, 0.14);
      }
      .gal-card:focus-visible {
        outline: 3px solid var(--primary, #2563eb);
        outline-offset: 2px;
      }

      /* Shimmer saat gambar sedang dimuat */
      .gal-card.is-loading::before {
        content: "";
        position: absolute;
        inset: 0;
        background: linear-gradient(110deg, #e2e8f0 25%, #f1f5f9 45%, #e2e8f0 65%);
        background-size: 200% 100%;
        animation: galShimmer 1.3s infinite linear;
        z-index: 1;
      }
      @keyframes galShimmer {
        0% { background-position: 200% 0; }
        100% { background-position: -200% 0; }
      }

      .gal-card-img {
        width: 100%;
        height: 100%;
        aspect-ratio: 3 / 4;
        object-fit: cover;
        display: block;
        transition: opacity 0.25s ease, transform 0.3s ease;
        opacity: 0;
      }
      .gal-card-img.is-loaded {
        opacity: 1;
      }
      .gal-card:hover .gal-card-img.is-loaded {
        transform: scale(1.03);
      }

      /* Badge Menunggu Sinkron (Antrean Offline) */
      .gal-sync-pill {
        position: absolute;
        top: 8px;
        left: 8px;
        z-index: 3;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 8px;
        border-radius: 999px;
        background: rgba(245, 158, 11, 0.94);
        color: #ffffff;
        font-size: 0.68rem;
        font-weight: 700;
        letter-spacing: 0.01em;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.22);
      }
      .gal-sync-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: #ffffff;
        animation: galPulse 1.2s infinite ease-in-out;
      }
      @keyframes galPulse {
        0%, 100% { opacity: 1; transform: scale(1); }
        50% { opacity: 0.4; transform: scale(0.75); }
      }

      /* Overlay Info Ringkas Bawah Kartu */
      .gal-overlay {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        z-index: 2;
        padding: 28px 10px 10px;
        background: linear-gradient(
          to top,
          rgba(15, 23, 42, 0.92) 0%,
          rgba(15, 23, 42, 0.68) 58%,
          rgba(15, 23, 42, 0) 100%
        );
        color: #ffffff;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .gal-card-name {
        font-size: 0.84rem;
        font-weight: 700;
        line-height: 1.25;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
      }
      .gal-card-meta {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
      }
      .gal-card-time {
        font-size: 0.7rem;
        color: rgba(241, 245, 249, 0.92);
        white-space: nowrap;
      }

      /* Badge Kategori Berwarna */
      .gal-badge {
        display: inline-flex;
        align-items: center;
        padding: 2px 7px;
        border-radius: 999px;
        font-size: 0.67rem;
        font-weight: 700;
        line-height: 1.3;
        white-space: nowrap;
      }
      .gal-badge-hadir       { background: #16a34a; color: #ffffff; }
      .gal-badge-hadir-plg   { background: #0d9488; color: #ffffff; }
      .gal-badge-sakit       { background: #dc2626; color: #ffffff; }
      .gal-badge-izin        { background: #d97706; color: #ffffff; }
      .gal-badge-dinas       { background: #2563eb; color: #ffffff; }
      .gal-badge-dinas-plg   { background: #4f46e5; color: #ffffff; }
      .gal-badge-lainnya     { background: #475569; color: #ffffff; }

      /* Empty State */
      .gal-empty {
        text-align: center;
        padding: 48px 20px;
        background: var(--surface-card, #ffffff);
        border: 1px dashed var(--border-color, #cbd5e1);
        border-radius: 14px;
        color: var(--text-secondary, #64748b);
      }
      .gal-empty-icon {
        font-size: 2.2rem;
        margin-bottom: 8px;
      }
      .gal-empty h3 {
        margin: 0 0 6px;
        font-size: 1rem;
        color: var(--text-primary, #1e293b);
      }
      .gal-empty p {
        margin: 0;
        font-size: 0.86rem;
      }

      /* Pagination */
      .gal-pagination {
        margin-top: 20px;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding-top: 14px;
        border-top: 1px solid var(--border-color, #e2e8f0);
      }
      .gal-page-info {
        font-size: 0.84rem;
        color: var(--text-secondary, #475569);
      }
      .gal-page-controls {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
      }
      .gal-page-btn {
        min-width: 36px;
        height: 36px;
        padding: 0 11px;
        border-radius: 9px;
        border: 1px solid var(--border-color, #cbd5e1);
        background: var(--surface-card, #ffffff);
        color: var(--text-primary, #1e293b);
        font-size: 0.84rem;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .gal-page-btn:hover:not(:disabled) {
        background: #f1f5f9;
        border-color: #94a3b8;
      }
      .gal-page-btn.is-active {
        background: var(--primary, #2563eb);
        border-color: var(--primary, #2563eb);
        color: #ffffff;
      }
      .gal-page-btn:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }
      .gal-page-ellipsis {
        padding: 0 4px;
        color: #64748b;
        font-weight: 700;
      }

      /* Modal Detail Foto */
      .gal-modal-backdrop {
        position: fixed;
        inset: 0;
        z-index: 9999;
        background: rgba(15, 23, 42, 0.78);
        backdrop-filter: blur(4px);
        display: none;
        align-items: center;
        justify-content: center;
        padding: 16px;
        box-sizing: border-box;
      }
      .gal-modal-backdrop.is-open {
        display: flex;
      }
      .gal-modal-dialog {
        width: 100%;
        max-width: 860px;
        max-height: 92vh;
        background: var(--surface-card, #ffffff);
        border-radius: 18px;
        overflow: hidden;
        box-shadow: 0 24px 48px rgba(0, 0, 0, 0.35);
        display: grid;
        grid-template-columns: minmax(260px, 380px) 1fr;
        position: relative;
      }
      @media (max-width: 740px) {
        .gal-modal-dialog {
          grid-template-columns: 1fr;
          max-height: 94vh;
          overflow-y: auto;
        }
      }

      .gal-modal-photo-pane {
        position: relative;
        background: #0f172a;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 12px;
      }
      .gal-modal-photo-box {
        width: 100%;
        max-width: 360px;
        aspect-ratio: 3 / 4;
        border-radius: 12px;
        overflow: hidden;
        background: #1e293b;
        position: relative;
      }
      .gal-modal-photo-box img {
        width: 100%;
        height: 100%;
        aspect-ratio: 3 / 4;
        object-fit: cover;
        display: block;
      }

      .gal-modal-info-pane {
        padding: 20px 22px;
        display: flex;
        flex-direction: column;
        gap: 14px;
        overflow-y: auto;
        max-height: 92vh;
      }
      .gal-modal-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        padding-bottom: 12px;
        border-bottom: 1px solid var(--border-color, #e2e8f0);
      }
      .gal-modal-name {
        margin: 0;
        font-size: 1.15rem;
        font-weight: 700;
        color: var(--text-primary, #0f172a);
      }
      .gal-modal-nip {
        margin: 3px 0 0;
        font-size: 0.84rem;
        color: var(--text-secondary, #64748b);
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      }
      .gal-modal-close {
        width: 34px;
        height: 34px;
        border-radius: 50%;
        border: 1px solid var(--border-color, #cbd5e1);
        background: #f8fafc;
        color: #334155;
        font-size: 1.15rem;
        line-height: 1;
        cursor: pointer;
        flex-shrink: 0;
      }
      .gal-modal-close:hover {
        background: #e2e8f0;
        color: #0f172a;
      }

      .gal-modal-badges {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: center;
      }
      .gal-modal-badges .gal-badge {
        font-size: 0.78rem;
        padding: 4px 10px;
      }
      .gal-badge-sync {
        background: #f59e0b;
        color: #ffffff;
      }

      .gal-detail-list {
        display: grid;
        grid-template-columns: 1fr;
        gap: 10px;
      }
      .gal-detail-item {
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 10px;
        padding: 10px 12px;
      }
      .gal-detail-label {
        font-size: 0.72rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #64748b;
        margin-bottom: 3px;
      }
      .gal-detail-value {
        font-size: 0.9rem;
        color: #0f172a;
        word-break: break-word;
        line-height: 1.45;
      }
      .gal-map-link {
        display: inline-block;
        margin-top: 4px;
        font-size: 0.8rem;
        font-weight: 600;
        color: var(--primary, #2563eb);
        text-decoration: none;
      }
      .gal-map-link:hover {
        text-decoration: underline;
      }

      .gal-modal-footer {
        margin-top: auto;
        padding-top: 12px;
        border-top: 1px solid var(--border-color, #e2e8f0);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .gal-modal-nav {
        display: flex;
        gap: 8px;
      }
    `;
    document.head.appendChild(style);
  }

  /* =========================================================================
   * 2. UTILITAS DATA, FORMAT WIB & NORMALISASI
   * ========================================================================= */
  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Ubah tautan Google Drive (jika ada) menjadi URL gambar langsung yang stabil.
   */
  function normalizePhotoUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return '';
    const trimmed = rawUrl.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('data:image/') || trimmed.startsWith('blob:')) {
      return trimmed;
    }

    // Format https://drive.google.com/file/d/FILE_ID/view atau ?id=FILE_ID
    const driveFileMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    const driveIdMatch = trimmed.match(/drive\.google\.com\/(?:open|uc)\?[^#]*id=([a-zA-Z0-9_-]+)/);
    const fileId = (driveFileMatch && driveFileMatch[1]) || (driveIdMatch && driveIdMatch[1]);
    if (fileId) {
      return `https://lh3.googleusercontent.com/d/${fileId}=w800`;
    }

    return trimmed;
  }

  /**
   * Cari lookup data guru dari App.state jika nama/NIP hanya sebagian di record presensi.
   */
  function getGuruLookup() {
    const map = new Map();
    const list =
      (window.App && App.state && (App.state.guru || App.state.daftarGuru || App.state.users)) || [];
    if (Array.isArray(list)) {
      list.forEach((g) => {
        if (!g) return;
        const nip = String(g.nip || g.id_guru || g.id || '').trim();
        const nama = String(g.nama || g.nama_guru || g.name || '').trim();
        if (nip) map.set(nip, { nama, nip });
      });
    }
    return map;
  }

  /**
   * Parsing tanggal & jam WIB menjadi objek terstruktur dan epoch sortKey (ms).
   */
  function parseWibDateTime(rec) {
    const rawTimestamp =
      rec.timestamp || rec.created_at || rec.waktu_iso || rec.iso || rec.savedAt || '';
    const rawTanggal = String(rec.tanggal || rec.tgl || rec.date || '').trim();
    const rawJam = String(
      rec.jam || rec.waktu || rec.waktu_wib || rec.time || rec.jam_wib || ''
    ).trim();

    let year = 0,
      month = 0,
      day = 0,
      hour = 0,
      minute = 0,
      second = 0;
    let validDate = false;

    // 1. Parsing tanggal eksplisit (YYYY-MM-DD atau DD/MM/YYYY atau DD-MM-YYYY)
    if (rawTanggal) {
      let m = rawTanggal.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
      if (m) {
        year = Number(m[1]);
        month = Number(m[2]);
        day = Number(m[3]);
        validDate = true;
      } else {
        m = rawTanggal.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
        if (m) {
          day = Number(m[1]);
          month = Number(m[2]);
          year = Number(m[3]);
          validDate = true;
        }
      }
    }

    // 2. Parsing jam eksplisit (HH:mm:ss atau HH:mm atau HH.mm)
    let hasExplicitTime = false;
    if (rawJam) {
      const tm = rawJam.match(/(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?/);
      if (tm) {
        hour = Number(tm[1]);
        minute = Number(tm[2]);
        second = Number(tm[3] || 0);
        hasExplicitTime = true;
      }
    }

    // 3. Fallback ke timestamp jika tanggal/jam belum lengkap
    if ((!validDate || !hasExplicitTime) && rawTimestamp) {
      const dt = new Date(rawTimestamp);
      if (!isNaN(dt.getTime())) {
        // Konversi ke komponen WIB (Asia/Jakarta, UTC+7)
        try {
          const parts = new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Asia/Jakarta',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
          }).formatToParts(dt);
          const getPart = (type) => Number((parts.find((p) => p.type === type) || {}).value || 0);
          if (!validDate) {
            year = getPart('year');
            month = getPart('month');
            day = getPart('day');
            validDate = year > 0;
          }
          if (!hasExplicitTime) {
            hour = getPart('hour') % 24;
            minute = getPart('minute');
            second = getPart('second');
            hasExplicitTime = true;
          }
        } catch (_) {
          // Fallback manual UTC+7
          const wib = new Date(dt.getTime() + 7 * 3600 * 1000);
          if (!validDate) {
            year = wib.getUTCFullYear();
            month = wib.getUTCMonth() + 1;
            day = wib.getUTCDate();
            validDate = true;
          }
          if (!hasExplicitTime) {
            hour = wib.getUTCHours();
            minute = wib.getUTCMinutes();
            second = wib.getUTCSeconds();
          }
        }
      }
    }

    const pad = (n) => String(n).padStart(2, '0');
    const isoDate = validDate ? `${year}-${pad(month)}-${pad(day)}` : '';
    const isoMonth = validDate ? `${year}-${pad(month)}` : '';
    const jamSingkat = `${pad(hour)}:${pad(minute)}`;
    const jamLengkap = `${pad(hour)}:${pad(minute)}:${pad(second)}`;

    // Epoch WIB untuk pengurutan akurat Terbaru <-> Terlama
    let sortTime = 0;
    if (validDate) {
      sortTime = Date.UTC(year, month - 1, day, hour - 7, minute, second);
    } else if (rawTimestamp) {
      const parsed = Date.parse(rawTimestamp);
      sortTime = isNaN(parsed) ? 0 : parsed;
    }

    const bulanSingkat = [
      'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
      'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
    ];
    const bulanLengkap = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    const hariNama = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

    let tanggalRingkas = '-';
    let waktuLengkap = '-';

    if (validDate) {
      tanggalRingkas = `${pad(day)} ${bulanSingkat[month - 1] || ''} ${year}, ${jamSingkat} WIB`;
      const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
      waktuLengkap = `${hariNama[dayOfWeek]}, ${day} ${bulanLengkap[month - 1] || ''} ${year} • ${jamLengkap} WIB`;
    }

    return {
      isoDate,
      isoMonth,
      sortTime,
      tanggalRingkas,
      waktuLengkap
    };
  }

  /**
   * Normalisasi kategori presensi ke grup standar & badge berwarna.
   */
  function normalizeKategori(rec) {
    const rawKat = String(
      rec.kategori || rec.status || rec.jenis || rec.jenis_presensi || rec.tipe || ''
    ).trim();
    const rawSesi = String(
      rec.sesi || rec.tipe_absen || rec.sub_kategori || rec.mode || rec.arah || ''
    ).trim();

    const combined = `${rawKat} ${rawSesi}`.toLowerCase();

    if (combined.includes('sakit')) {
      return {
        group: 'sakit',
        sub: 'sakit',
        label: 'Sakit',
        badgeClass: 'gal-badge-sakit'
      };
    }

    if (combined.includes('izin') || combined.includes('ijin') || combined.includes('cuti')) {
      return {
        group: 'izin',
        sub: 'izin',
        label: 'Izin',
        badgeClass: 'gal-badge-izin'
      };
    }

    if (combined.includes('dinas') || combined.includes('dl') || combined.includes('luar')) {
      if (combined.includes('pulang') || combined.includes('keluar') || combined.includes('selesai')) {
        return {
          group: 'dinas_luar',
          sub: 'dinas_luar_pulang',
          label: 'Dinas Luar (Pulang)',
          badgeClass: 'gal-badge-dinas-plg'
        };
      }
      if (combined.includes('datang') || combined.includes('masuk') || combined.includes('berangkat')) {
        return {
          group: 'dinas_luar',
          sub: 'dinas_luar_datang',
          label: 'Dinas Luar (Datang)',
          badgeClass: 'gal-badge-dinas'
        };
      }
      return {
        group: 'dinas_luar',
        sub: 'dinas_luar',
        label: 'Dinas Luar',
        badgeClass: 'gal-badge-dinas'
      };
    }

    if (
      combined.includes('hadir') ||
      combined.includes('datang') ||
      combined.includes('masuk') ||
      combined.includes('pulang') ||
      combined.includes('wfo')
    ) {
      if (combined.includes('pulang') || combined.includes('keluar')) {
        return {
          group: 'hadir',
          sub: 'hadir_pulang',
          label: 'Hadir (Pulang)',
          badgeClass: 'gal-badge-hadir-plg'
        };
      }
      if (combined.includes('datang') || combined.includes('masuk')) {
        return {
          group: 'hadir',
          sub: 'hadir_datang',
          label: 'Hadir (Datang)',
          badgeClass: 'gal-badge-hadir'
        };
      }
      return {
        group: 'hadir',
        sub: 'hadir',
        label: 'Hadir',
        badgeClass: 'gal-badge-hadir'
      };
    }

    return {
      group: 'lainnya',
      sub: 'lainnya',
      label: rawKat || 'Presensi',
      badgeClass: 'gal-badge-lainnya'
    };
  }

  /**
   * Ekstrak koordinat & jarak dengan dukungan berbagai nama properti.
   */
  function parseLokasi(rec) {
    let lat = rec.lat ?? rec.latitude ?? rec.lintang ?? null;
    let lng = rec.lng ?? rec.lon ?? rec.longitude ?? rec.bujur ?? null;

    if ((lat === null || lng === null) && typeof rec.koordinat === 'string') {
      const parts = rec.koordinat.split(',').map((s) => s.trim());
      if (parts.length === 2 && !isNaN(Number(parts[0])) && !isNaN(Number(parts[1]))) {
        lat = Number(parts[0]);
        lng = Number(parts[1]);
      }
    }

    const hasCoords =
      lat !== null &&
      lng !== null &&
      lat !== '' &&
      lng !== '' &&
      !isNaN(Number(lat)) &&
      !isNaN(Number(lng));

    const coordText = hasCoords
      ? `${Number(lat).toFixed(6)}, ${Number(lng).toFixed(6)}`
      : rec.koordinat || '';

    const rawJarak = rec.jarak ?? rec.distance ?? rec.jarak_meter ?? rec.jarak_m ?? null;
    let jarakText = '';
    if (rawJarak !== null && rawJarak !== undefined && String(rawJarak).trim() !== '') {
      const numJarak = Number(rawJarak);
      if (!isNaN(numJarak)) {
        jarakText =
          numJarak >= 1000
            ? `${(numJarak / 1000).toFixed(2)} km dari sekolah`
            : `${Math.round(numJarak)} meter dari sekolah`;
      } else {
        jarakText = String(rawJarak);
      }
    }

    const mapsUrl = hasCoords
      ? `https://www.google.com/maps?q=${encodeURIComponent(`${Number(lat)},${Number(lng)}`)}`
      : '';

    return { hasCoords, coordText, jarakText, mapsUrl };
  }

  /**
   * Ambil antrean foto offline lokal (dari App.state atau localStorage) yang belum tersinkron.
   */
  function readOfflineQueue() {
    const collected = [];
    const seenKeys = new Set();

    const pushItems = (arr) => {
      if (!Array.isArray(arr)) return;
      arr.forEach((item) => {
        if (!item || typeof item !== 'object') return;
        // Skip jika sudah bertanda synced
        if (item.synced === true || item.status_sinkron === 'synced') return;
        const payload = item.payload && typeof item.payload === 'object' ? { ...item, ...item.payload } : item;
        const uniq =
          payload.local_id ||
          payload.client_id ||
          payload.id ||
          `${payload.nip || payload.nama || ''}_${payload.timestamp || payload.tanggal || ''}_${payload.jam || ''}`;
        if (seenKeys.has(uniq)) return;
        seenKeys.add(uniq);
        collected.push({ ...payload, _isOfflinePending: true });
      });
    };

    // 1. Cek properti umum di App.state
    if (window.App && App.state) {
      pushItems(App.state.offlineQueue);
      pushItems(App.state.antreanOffline);
      pushItems(App.state.pendingPresensi);
      pushItems(App.state.queue);
      pushItems(App.state.antrean);
    }

    // 2. Cek fungsi helper App jika ada
    if (window.App && typeof App.getOfflineQueue === 'function') {
      try {
        pushItems(App.getOfflineQueue());
      } catch (_) {}
    }

    // 3. Cek key umum di localStorage
    const candidateKeys = [
      'presensi_offline_queue',
      'offline_presensi_queue',
      'antrean_presensi',
      'presensi_antrean',
      'offlineQueue',
      'app_offline_queue'
    ];
    candidateKeys.forEach((key) => {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          pushItems(parsed);
        } else if (parsed && Array.isArray(parsed.items)) {
          pushItems(parsed.items);
        }
      } catch (_) {}
    });

    return collected;
  }

  /**
   * Gabungkan & normalisasi seluruh foto presensi live + antrean offline.
   */
  function collectGalleryItems() {
    const guruMap = getGuruLookup();
    const liveList =
      window.App && App.state && Array.isArray(App.state.presensi) ? App.state.presensi : [];
    const offlineList = readOfflineQueue();

    const combinedRaw = [
      ...offlineList.map((item) => ({ ...item, _isOfflinePending: true })),
      ...liveList.map((item) => ({ ...item }))
    ];

    const dedupe = new Set();
    const normalized = [];

    combinedRaw.forEach((rec, idx) => {
      if (!rec || typeof rec !== 'object') return;

      const rawFoto =
        rec.foto ||
        rec.foto_url ||
        rec.url_foto ||
        rec.photo ||
        rec.photo_url ||
        rec.image ||
        rec.gambar ||
        rec.fotoBase64 ||
        rec.dataUrl ||
        '';

      const fotoUrl = normalizePhotoUrl(rawFoto);
      // Hanya tampilkan entri presensi yang memiliki foto
      if (!fotoUrl) return;

      const nip = String(rec.nip || rec.nip_guru || rec.id_guru || '').trim();
      const lookup = nip ? guruMap.get(nip) : null;
      const nama = String(
        rec.nama || rec.nama_guru || rec.guru || rec.name || (lookup && lookup.nama) || 'Tanpa Nama'
      ).trim();

      const kat = normalizeKategori(rec);
      const dt = parseWibDateTime(rec);
      const lok = parseLokasi(rec);

      const tempatDinas = String(
        rec.tempat_dinas || rec.tempat || rec.lokasi_dinas || rec.tujuan_dinas || rec.lokasi_kegiatan || ''
      ).trim();
      const catatanDinas = String(
        rec.catatan_dinas || rec.catatan || rec.uraian_dinas || rec.kegiatan || ''
      ).trim();
      const keterangan = String(rec.keterangan || rec.alasan || rec.note || rec.deskripsi || '').trim();

      const isOffline = Boolean(
        rec._isOfflinePending ||
          rec.isOffline ||
          rec.offline ||
          rec.pending ||
          rec.synced === false ||
          rec.status_sinkron === 'pending'
      );

      // Deduplikasi jika item offline sudah masuk juga ke App.state.presensi
      const dedupeKey =
        rec.id ||
        rec.local_id ||
        `${nip}|${nama}|${dt.isoDate}|${dt.sortTime}|${kat.sub}`;
      if (dedupe.has(dedupeKey)) return;
      dedupe.add(dedupeKey);

      const searchBlob = [nama, nip, keterangan, tempatDinas, catatanDinas, kat.label]
        .join(' ')
        .toLowerCase();

      normalized.push({
        uid: `gal_${idx}_${dt.sortTime}`,
        fotoUrl,
        nama,
        nip: nip || '-',
        kategori: kat,
        isoDate: dt.isoDate,
        isoMonth: dt.isoMonth,
        sortTime: dt.sortTime,
        tanggalRingkas: dt.tanggalRingkas,
        waktuLengkap: dt.waktuLengkap,
        lokasi: lok,
        keterangan,
        tempatDinas,
        catatanDinas,
        isOffline,
        searchBlob
      });
    });

    state.allItems = normalized;
    applyFiltersAndSort(false);
  }

  /* =========================================================================
   * 3. FILTER, PENCARIAN & SORTIR
   * ========================================================================= */
  function applyFiltersAndSort(resetPage = true) {
    const q = state.search.trim().toLowerCase();
    const katFilter = state.kategori;
    const bulanFilter = state.bulan;
    const tanggalFilter = state.tanggal;

    let result = state.allItems.filter((item) => {
      if (q && !item.searchBlob.includes(q)) return false;

      if (katFilter !== 'semua') {
        if (katFilter === 'hadir') {
          if (item.kategori.group !== 'hadir') return false;
        } else if (katFilter === 'hadir_datang' || katFilter === 'hadir_pulang') {
          if (item.kategori.sub !== katFilter) return false;
        } else if (katFilter === 'sakit') {
          if (item.kategori.group !== 'sakit') return false;
        } else if (katFilter === 'izin') {
          if (item.kategori.group !== 'izin') return false;
        } else if (katFilter === 'dinas_luar') {
          if (item.kategori.group !== 'dinas_luar') return false;
        } else if (katFilter === 'dinas_luar_datang' || katFilter === 'dinas_luar_pulang') {
          if (item.kategori.sub !== katFilter) return false;
        }
      }

      if (tanggalFilter && item.isoDate !== tanggalFilter) return false;
      if (!tanggalFilter && bulanFilter && item.isoMonth !== bulanFilter) return false;

      return true;
    });

    // Sortir
    result.sort((a, b) => {
      if (state.sort === 'terlama') {
        return a.sortTime - b.sortTime || a.nama.localeCompare(b.nama, 'id');
      }
      if (state.sort === 'nama_az') {
        return a.nama.localeCompare(b.nama, 'id') || b.sortTime - a.sortTime;
      }
      // Default: Terbaru ke Terlama
      return b.sortTime - a.sortTime || a.nama.localeCompare(b.nama, 'id');
    });

    state.filteredItems = result;

    const totalPages = Math.max(1, Math.ceil(result.length / PAGE_SIZE));
    if (resetPage || state.page > totalPages) {
      state.page = 1;
    }
  }

  /* =========================================================================
   * 4. RENDER UI (SHELL, GRID, PAGINATION, MODAL)
   * ========================================================================= */
  function getContainer() {
    return document.querySelector(CONTAINER_SELECTOR);
  }

  function renderShell() {
    const container = getContainer();
    if (!container) return;

    container.innerHTML = `
      <div class="gal-wrap">
        <div class="gal-header">
          <div class="gal-title-group">
            <h2>Galeri Foto Presensi</h2>
            <p class="gal-subtitle">Dokumentasi foto kehadiran guru secara real-time (WIB)</p>
          </div>
          <div class="gal-header-actions">
            <button type="button" class="gal-btn-icon" id="gal-btn-refresh" title="Muat ulang data foto">
              <span>&#x21bb;</span> Muat Ulang
            </button>
          </div>
        </div>

        <section class="gal-controls" aria-label="Pencarian dan Filter Galeri">
          <div class="gal-controls-row">
            <div class="gal-field gal-col-search">
              <label for="gal-search">Cari Guru / NIP / Keterangan</label>
              <input
                id="gal-search"
                type="search"
                class="gal-input"
                placeholder="Ketik nama guru, NIP, atau keterangan..."
                autocomplete="off"
              />
            </div>

            <div class="gal-field gal-col-kategori">
              <label for="gal-kategori">Filter Kategori</label>
              <select id="gal-kategori" class="gal-select">
                <option value="semua">Semua Kategori</option>
                <option value="hadir">Hadir (Datang &amp; Pulang)</option>
                <option value="hadir_datang">&nbsp;&nbsp;↳ Hadir — Datang</option>
                <option value="hadir_pulang">&nbsp;&nbsp;↳ Hadir — Pulang</option>
                <option value="sakit">Sakit</option>
                <option value="izin">Izin</option>
                <option value="dinas_luar">Dinas Luar (Datang &amp; Pulang)</option>
                <option value="dinas_luar_datang">&nbsp;&nbsp;↳ Dinas Luar — Datang</option>
                <option value="dinas_luar_pulang">&nbsp;&nbsp;↳ Dinas Luar — Pulang</option>
              </select>
            </div>

            <div class="gal-field gal-col-bulan">
              <label for="gal-bulan">Bulan (Opsional)</label>
              <input id="gal-bulan" type="month" class="gal-input" />
            </div>

            <div class="gal-field gal-col-tanggal">
              <label for="gal-tanggal">Tanggal (Opsional)</label>
              <input id="gal-tanggal" type="date" class="gal-input" />
            </div>

            <div class="gal-field gal-col-sort">
              <label for="gal-sort">Urutkan</label>
              <select id="gal-sort" class="gal-select">
                <option value="terbaru">Terbaru</option>
                <option value="terlama">Terlama</option>
                <option value="nama_az">Nama A–Z</option>
              </select>
            </div>
          </div>
        </section>

        <div class="gal-meta-bar">
          <div class="gal-count-text" id="gal-count-top">Memuat galeri...</div>
          <button type="button" class="gal-reset-btn" id="gal-btn-reset" hidden>
            Reset Filter
          </button>
        </div>

        <div id="gal-grid-container"></div>
        <div id="gal-pagination-container"></div>
      </div>

      <!-- Modal Detail Foto -->
      <div
        class="gal-modal-backdrop"
        id="gal-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gal-modal-title"
      >
        <div class="gal-modal-dialog" id="gal-modal-dialog">
          <div class="gal-modal-photo-pane">
            <div class="gal-modal-photo-box">
              <img id="gal-modal-img" src="" alt="Foto Presensi" />
            </div>
          </div>
          <div class="gal-modal-info-pane">
            <div class="gal-modal-head">
              <div>
                <h3 class="gal-modal-name" id="gal-modal-title">-</h3>
                <p class="gal-modal-nip" id="gal-modal-nip">NIP: -</p>
              </div>
              <button
                type="button"
                class="gal-modal-close"
                id="gal-modal-close"
                aria-label="Tutup modal detail"
              >&times;</button>
            </div>

            <div class="gal-modal-badges" id="gal-modal-badges"></div>

            <div class="gal-detail-list" id="gal-modal-details"></div>

            <div class="gal-modal-footer">
              <span class="gal-page-info" id="gal-modal-pos"></span>
              <div class="gal-modal-nav">
                <button type="button" class="gal-page-btn" id="gal-modal-prev">&lsaquo; Sebelumnya</button>
                <button type="button" class="gal-page-btn" id="gal-modal-next">Berikutnya &rsaquo;</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    bindControlEvents();
  }

  function hasActiveFilter() {
    return Boolean(
      state.search.trim() ||
        state.kategori !== 'semua' ||
        state.bulan ||
        state.tanggal ||
        state.sort !== 'terbaru'
    );
  }

  function renderGalleryContent() {
    const gridContainer = document.getElementById('gal-grid-container');
    const pagContainer = document.getElementById('gal-pagination-container');
    const countTop = document.getElementById('gal-count-top');
    const resetBtn = document.getElementById('gal-btn-reset');

    if (!gridContainer || !pagContainer || !countTop) return;

    if (resetBtn) {
      resetBtn.hidden = !hasActiveFilter();
    }

    const total = state.filteredItems.length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (state.page > totalPages) state.page = totalPages;
    if (state.page < 1) state.page = 1;

    const startIdx = (state.page - 1) * PAGE_SIZE;
    const endIdx = Math.min(startIdx + PAGE_SIZE, total);
    const pageItems = state.filteredItems.slice(startIdx, endIdx);

    const offlineCount = state.filteredItems.filter((it) => it.isOffline).length;
    const offlineSuffix =
      offlineCount > 0 ? ` (${offlineCount} menunggu sinkron)` : '';

    if (total === 0) {
      countTop.innerHTML = `Menampilkan <strong>0</strong> foto`;
      const isNoDataAtAll = state.allItems.length === 0;
      gridContainer.innerHTML = `
        <div class="gal-empty">
          <div class="gal-empty-icon">&#128247;</div>
          <h3>${isNoDataAtAll ? 'Belum Ada Foto Presensi' : 'Foto Tidak Ditemukan'}</h3>
          <p>${
            isNoDataAtAll
              ? 'Foto presensi guru yang masuk akan tampil otomatis di halaman ini.'
              : 'Coba ubah kata kunci pencarian, kategori, atau rentang tanggal/bulan.'
          }</p>
        </div>
      `;
      pagContainer.innerHTML = '';
      return;
    }

    const rangeText = `Menampilkan <strong>${startIdx + 1}&ndash;${endIdx}</strong> dari <strong>${total}</strong> foto${offlineSuffix}`;
    countTop.innerHTML = rangeText;

    // Render Grid Kartu Foto
    const cardsHtml = pageItems
      .map((item, localIdx) => {
        const globalIdx = startIdx + localIdx;
        const syncBadge = item.isOffline
          ? `<span class="gal-sync-pill"><span class="gal-sync-dot"></span>Menunggu Sinkron</span>`
          : '';

        return `
          <article
            class="gal-card is-loading"
            role="button"
            tabindex="0"
            data-gal-index="${globalIdx}"
            aria-label="Lihat detail foto ${escapeHtml(item.nama)}, ${escapeHtml(item.kategori.label)}"
          >
            ${syncBadge}
            <img
              class="gal-card-img"
              src="${escapeHtml(item.fotoUrl)}"
              alt="Foto presensi ${escapeHtml(item.nama)}"
              loading="lazy"
              decoding="async"
            />
            <div class="gal-overlay">
              <div class="gal-card-name" title="${escapeHtml(item.nama)}">${escapeHtml(item.nama)}</div>
              <div class="gal-card-meta">
                <span class="gal-badge ${item.kategori.badgeClass}">${escapeHtml(item.kategori.label)}</span>
                <span class="gal-card-time">${escapeHtml(item.tanggalRingkas)}</span>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    gridContainer.innerHTML = `<div class="gal-grid">${cardsHtml}</div>`;

    // Pasang handler load/error gambar untuk animasi halus & fallback koneksi lambat
    gridContainer.querySelectorAll('.gal-card-img').forEach((img) => {
      const card = img.closest('.gal-card');
      const markReady = () => {
        img.classList.add('is-loaded');
        if (card) card.classList.remove('is-loading');
      };
      const markError = () => {
        if (img.dataset.fallbackApplied) {
          markReady();
          return;
        }
        img.dataset.fallbackApplied = '1';
        img.src = FALLBACK_SVG;
        markReady();
      };

      if (img.complete) {
        if (img.naturalWidth > 0) markReady();
        else markError();
      } else {
        img.addEventListener('load', markReady, { once: true });
        img.addEventListener('error', markError, { once: true });
      }
    });

    // Render Pagination Ketat (Maksimal 30/halaman)
    renderPagination(pagContainer, startIdx + 1, endIdx, total, totalPages);
  }

  function buildPageNumbers(current, total) {
    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    const pages = [1];
    const left = Math.max(2, current - 1);
    const right = Math.min(total - 1, current + 1);

    if (left > 2) pages.push('...');
    for (let p = left; p <= right; p++) pages.push(p);
    if (right < total - 1) pages.push('...');
    pages.push(total);

    return pages;
  }

  function renderPagination(container, from, to, total, totalPages) {
    const pageList = buildPageNumbers(state.page, totalPages);

    const buttonsHtml = pageList
      .map((p) => {
        if (p === '...') {
          return `<span class="gal-page-ellipsis">&hellip;</span>`;
        }
        const activeClass = p === state.page ? ' is-active' : '';
        return `<button type="button" class="gal-page-btn${activeClass}" data-gal-page="${p}" ${
          p === state.page ? 'aria-current="page"' : ''
        }>${p}</button>`;
      })
      .join('');

    container.innerHTML = `
      <nav class="gal-pagination" aria-label="Navigasi Halaman Galeri">
        <div class="gal-page-info">
          Menampilkan <strong>${from}&ndash;${to}</strong> dari <strong>${total}</strong> foto
          &bull; Halaman ${state.page} dari ${totalPages}
        </div>
        <div class="gal-page-controls">
          <button
            type="button"
            class="gal-page-btn"
            data-gal-page="${state.page - 1}"
            ${state.page <= 1 ? 'disabled' : ''}
          >&lsaquo; Sebelumnya</button>
          ${buttonsHtml}
          <button
            type="button"
            class="gal-page-btn"
            data-gal-page="${state.page + 1}"
            ${state.page >= totalPages ? 'disabled' : ''}
          >Berikutnya &rsaquo;</button>
        </div>
      </nav>
    `;
  }

  /* =========================================================================
   * 5. MODAL DETAIL FOTO
   * ========================================================================= */
  function openModal(index) {
    if (index < 0 || index >= state.filteredItems.length) return;
    state.activeModalIndex = index;

    const item = state.filteredItems[index];
    const modal = document.getElementById('gal-modal');
    const imgEl = document.getElementById('gal-modal-img');
    const titleEl = document.getElementById('gal-modal-title');
    const nipEl = document.getElementById('gal-modal-nip');
    const badgesEl = document.getElementById('gal-modal-badges');
    const detailsEl = document.getElementById('gal-modal-details');
    const posEl = document.getElementById('gal-modal-pos');
    const prevBtn = document.getElementById('gal-modal-prev');
    const nextBtn = document.getElementById('gal-modal-next');

    if (!modal || !imgEl) return;

    imgEl.onerror = () => {
      if (imgEl.dataset.fallbackApplied === item.uid) return;
      imgEl.dataset.fallbackApplied = item.uid;
      imgEl.src = FALLBACK_SVG;
    };
    imgEl.src = item.fotoUrl;
    imgEl.alt = `Foto presensi ${item.nama}`;

    titleEl.textContent = item.nama;
    nipEl.textContent = `NIP: ${item.nip}`;

    badgesEl.innerHTML = `
      <span class="gal-badge ${item.kategori.badgeClass}">${escapeHtml(item.kategori.label)}</span>
      ${
        item.isOffline
          ? `<span class="gal-badge gal-badge-sync">Menunggu Sinkron (Offline)</span>`
          : ''
      }
    `;

    // Susun rincian koordinat & jarak
    let lokasiHtml = 'Tidak tercatat';
    if (item.lokasi.coordText || item.lokasi.jarakText) {
      const parts = [];
      if (item.lokasi.coordText) parts.push(`Koordinat: ${escapeHtml(item.lokasi.coordText)}`);
      if (item.lokasi.jarakText) parts.push(`Jarak: ${escapeHtml(item.lokasi.jarakText)}`);
      lokasiHtml = parts.join('<br/>');
      if (item.lokasi.mapsUrl) {
        lokasiHtml += `<br/><a class="gal-map-link" href="${escapeHtml(
          item.lokasi.mapsUrl
        )}" target="_blank" rel="noopener noreferrer">Buka di Google Maps &rarr;</a>`;
      }
    }

    // Susun Keterangan / Tempat / Catatan Dinas Luar
    const ketBlocks = [];
    if (item.tempatDinas) {
      ketBlocks.push(`<div><strong>Tempat / Lokasi:</strong> ${escapeHtml(item.tempatDinas)}</div>`);
    }
    if (item.catatanDinas) {
      ketBlocks.push(`<div><strong>Catatan Dinas Luar:</strong> ${escapeHtml(item.catatanDinas)}</div>`);
    }
    if (item.keterangan) {
      ketBlocks.push(`<div><strong>Keterangan:</strong> ${escapeHtml(item.keterangan)}</div>`);
    }
    const keteranganHtml = ketBlocks.length > 0 ? ketBlocks.join('') : 'Tidak ada keterangan tambahan.';

    detailsEl.innerHTML = `
      <div class="gal-detail-item">
        <div class="gal-detail-label">Waktu Presensi (WIB)</div>
        <div class="gal-detail-value">${escapeHtml(item.waktuLengkap)}</div>
      </div>
      <div class="gal-detail-item">
        <div class="gal-detail-label">Koordinat &amp; Jarak</div>
        <div class="gal-detail-value">${lokasiHtml}</div>
      </div>
      <div class="gal-detail-item">
        <div class="gal-detail-label">Keterangan / Tempat / Catatan</div>
        <div class="gal-detail-value">${keteranganHtml}</div>
      </div>
    `;

    posEl.textContent = `Foto ${index + 1} dari ${state.filteredItems.length}`;
    prevBtn.disabled = index <= 0;
    nextBtn.disabled = index >= state.filteredItems.length - 1;

    modal.classList.add('is-open');
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    const modal = document.getElementById('gal-modal');
    if (modal) modal.classList.remove('is-open');
    state.activeModalIndex = -1;
    document.body.style.overflow = '';
  }

  /* =========================================================================
   * 6. EVENT LISTENERS
   * ========================================================================= */
  function bindControlEvents() {
    const container = getContainer();
    if (!container) return;

    const searchInput = document.getElementById('gal-search');
    const katSelect = document.getElementById('gal-kategori');
    const bulanInput = document.getElementById('gal-bulan');
    const tanggalInput = document.getElementById('gal-tanggal');
    const sortSelect = document.getElementById('gal-sort');
    const resetBtn = document.getElementById('gal-btn-reset');
    const refreshBtn = document.getElementById('gal-btn-refresh');
    const modal = document.getElementById('gal-modal');
    const modalClose = document.getElementById('gal-modal-close');
    const modalPrev = document.getElementById('gal-modal-prev');
    const modalNext = document.getElementById('gal-modal-next');

    // Pencarian (debounce ringan 180ms)
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        clearTimeout(state.searchTimer);
        state.searchTimer = setTimeout(() => {
          state.search = e.target.value || '';
          applyFiltersAndSort(true);
          renderGalleryContent();
        }, 180);
      });
    }

    if (katSelect) {
      katSelect.addEventListener('change', (e) => {
        state.kategori = e.target.value;
        applyFiltersAndSort(true);
        renderGalleryContent();
      });
    }

    if (bulanInput) {
      bulanInput.addEventListener('change', (e) => {
        state.bulan = e.target.value;
        if (state.bulan && tanggalInput && tanggalInput.value) {
          // Kosongkan filter tanggal spesifik jika pengguna memilih bulan
          state.tanggal = '';
          tanggalInput.value = '';
        }
        applyFiltersAndSort(true);
        renderGalleryContent();
      });
    }

    if (tanggalInput) {
      tanggalInput.addEventListener('change', (e) => {
        state.tanggal = e.target.value;
        if (state.tanggal && bulanInput) {
          state.bulan = state.tanggal.slice(0, 7);
          bulanInput.value = state.bulan;
        }
        applyFiltersAndSort(true);
        renderGalleryContent();
      });
    }

    if (sortSelect) {
      sortSelect.addEventListener('change', (e) => {
        state.sort = e.target.value;
        applyFiltersAndSort(true);
        renderGalleryContent();
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        state.search = '';
        state.kategori = 'semua';
        state.bulan = '';
        state.tanggal = '';
        state.sort = 'terbaru';
        state.page = 1;

        if (searchInput) searchInput.value = '';
        if (katSelect) katSelect.value = 'semua';
        if (bulanInput) bulanInput.value = '';
        if (tanggalInput) tanggalInput.value = '';
        if (sortSelect) sortSelect.value = 'terbaru';

        applyFiltersAndSort(true);
        renderGalleryContent();
      });
    }

    if (refreshBtn) {
      refreshBtn.addEventListener('click', () => {
        refreshData();
      });
    }

    // Delegasi klik kartu foto & tombol pagination
    container.addEventListener('click', (e) => {
      const pageBtn = e.target.closest('[data-gal-page]');
      if (pageBtn && !pageBtn.disabled) {
        const nextPage = Number(pageBtn.dataset.galPage);
        if (!isNaN(nextPage) && nextPage !== state.page) {
          state.page = nextPage;
          renderGalleryContent();
          container.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        return;
      }

      const card = e.target.closest('[data-gal-index]');
      if (card) {
        const idx = Number(card.dataset.galIndex);
        if (!isNaN(idx)) openModal(idx);
      }
    });

    // Aksesibilitas keyboard pada kartu foto (Enter / Space)
    container.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        const card = e.target.closest('[data-gal-index]');
        if (card) {
          e.preventDefault();
          const idx = Number(card.dataset.galIndex);
          if (!isNaN(idx)) openModal(idx);
        }
      }
    });

    // Event Modal Detail
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
      });
    }
    if (modalClose) modalClose.addEventListener('click', closeModal);
    if (modalPrev) {
      modalPrev.addEventListener('click', () => {
        if (state.activeModalIndex > 0) openModal(state.activeModalIndex - 1);
      });
    }
    if (modalNext) {
      modalNext.addEventListener('click', () => {
        if (state.activeModalIndex < state.filteredItems.length - 1) {
          openModal(state.activeModalIndex + 1);
        }
      });
    }
  }

  function attachGlobalListeners() {
    if (!state.keydownHandler) {
      state.keydownHandler = (e) => {
        if (state.activeModalIndex < 0) return;
        if (e.key === 'Escape') {
          closeModal();
        } else if (e.key === 'ArrowLeft' && state.activeModalIndex > 0) {
          openModal(state.activeModalIndex - 1);
        } else if (
          e.key === 'ArrowRight' &&
          state.activeModalIndex < state.filteredItems.length - 1
        ) {
          openModal(state.activeModalIndex + 1);
        }
      };
      document.addEventListener('keydown', state.keydownHandler);
    }
  }

  function detachGlobalListeners() {
    if (state.keydownHandler) {
      document.removeEventListener('keydown', state.keydownHandler);
      state.keydownHandler = null;
    }
  }

  function bindDataRefreshEvents() {
    const onDataChange = () => {
      if (state.visible) refreshData();
    };

    const eventNames = [
      'presensi:updated',
      'presensi:synced',
      'offline:updated',
      'data:loaded',
      'state:updated'
    ];

    eventNames.forEach((evtName) => {
      window.addEventListener(evtName, onDataChange);
      state.dataEventHandlers.push({ target: window, evtName, fn: onDataChange });

      if (window.App && typeof App.on === 'function') {
        try {
          App.on(evtName, onDataChange);
        } catch (_) {}
      }
    });
  }

  function refreshData() {
    collectGalleryItems();
    renderGalleryContent();
  }

  /* =========================================================================
   * 7. SIKLUS HIDUP MODUL (init, onShow, onHide)
   * ========================================================================= */
  function init() {
    if (state.initialized) return;
    injectStyles();
    renderShell();
    bindDataRefreshEvents();
    state.initialized = true;
  }

  function onShow() {
    if (!state.initialized) init();
    state.visible = true;
    attachGlobalListeners();
    refreshData();
  }

  function onHide() {
    state.visible = false;
    closeModal();
    detachGlobalListeners();
  }

  // Registrasi modul ke inti aplikasi
  if (window.App && typeof App.registerModule === 'function') {
    App.registerModule(MODULE_ID, { init, onShow, onHide });
  } else {
    console.error('[mod-galeri] App.registerModule tidak ditemukan. Pastikan js/app.js dimuat lebih dahulu.');
  }
})();