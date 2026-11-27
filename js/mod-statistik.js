/* ============================================================================
 * MODUL STATISTIK, LEADERBOARD & ANALISIS AI — SMP N 1 MEKARJAYA
 * File       : js/mod-statistik.js
 * Registrasi : App.registerModule('statistik', { init, onShow, onHide })
 * Target DOM : #view-statistik
 * ============================================================================ */

(function () {
  'use strict';

  const MODULE_ID = 'statistik';
  const CONTAINER_ID = 'view-statistik';
  const STYLE_ID = 'mod-statistik-styles';

  // Konstanta Standar & Aturan Waktu (dalam menit sejak 00:00)
  const STANDAR_JAM_MINGGU = 37.5;
  const FALLBACK_DATANG_MENIT = 10 * 60 + 20; // 10:20 (620)
  const FALLBACK_PULANG_MENIT = 13 * 60 + 10; // 13:10 (790)
  const PATOKAN_DATANG_MENIT = 7 * 60 + 40;   // 07:40 (460)

  // Patokan jam pulang hari kerja (Senin-Jumat; Sabtu & Minggu tidak dihitung)
  const PATOKAN_PULANG_BY_DOW = {
    1: 15 * 60 + 10, // Senin  : 15:10 (910)
    2: 15 * 60 + 10, // Selasa : 15:10 (910)
    3: 15 * 60 + 10, // Rabu   : 15:10 (910)
    4: 13 * 60 + 10, // Kamis  : 13:10 (790)
    5: 11 * 60 + 0   // Jumat  : 11:00 (660)
  };

  const NAMA_BULAN = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const NAMA_HARI = [
    'Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'
  ];

  const NAMA_HARI_SENIN_MINGGU = [
    'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'
  ];

  // Definisi Kategori & Subkategori Filter
  const KATEGORI_CONFIG = {
    durasi: {
      label: 'Durasi Jam Kerja',
      subs: [
        { id: 'terlama', label: 'Terlama' },
        { id: 'tersingkat', label: 'Tersingkat' }
      ],
      ruleNote: 'Menggabungkan durasi Hadir (Datang–Pulang) + Dinas Luar (Datang–Pulang). Lupa datang = 10:20, lupa pulang (berganti hari) = 13:10, anti-minus 0 jam.'
    },
    kedatangan: {
      label: 'Waktu Kedatangan',
      subs: [
        { id: 'awal', label: 'Awal' },
        { id: 'terlambat', label: 'Terlambat' },
        { id: 'waktu_terlambat', label: 'Waktu Keterlambatan' }
      ],
      ruleNote: 'Patokan jam masuk resmi: pukul 07:40 WIB (dihitung dari presensi datang yang tercatat).'
    },
    kepulangan: {
      label: 'Waktu Kepulangan',
      subs: [
        { id: 'awal', label: 'Awal' },
        { id: 'akhir', label: 'Akhir' }
      ],
      ruleNote: 'Patokan jam pulang: Senin–Rabu 15:10, Kamis 13:10, Jumat 11:00 WIB. Sabtu & Minggu tidak dihitung dalam pulang awal maupun pulang akhir.'
    },
    kehadiran: {
      label: 'Kehadiran',
      subs: [
        { id: 'sering_hadir', label: 'Sering Hadir' },
        { id: 'jarang_hadir', label: 'Jarang Hadir' }
      ],
      ruleNote: 'Sering Hadir diurutkan dari total hari Hadir + Dinas Luar terbanyak; Jarang Hadir dari total hari Sakit + Izin terbanyak.'
    }
  };

  // State internal modul
  const state = {
    initialized: false,
    shellRendered: false,
    visible: false,
    periodMode: 'pekan_berjalan', // 'pekan_berjalan' | 'mingguan' | 'bulanan' | 'tahunan'
    weekAnchorDate: '',
    bulan: 0,
    tahun: 2026,
    search: '',
    kategori: 'durasi',      // 'durasi' | 'kedatangan' | 'kepulangan' | 'kehadiran'
    subkategori: 'terlama',  // sesuai KATEGORI_CONFIG
    charts: {
      performance: null,
      attendance: null,
      modalDaily: null
    },
    aiGroupCache: new Map(),      // periodKey -> string
    aiGroupLoading: false,
    aiIndividualCache: new Map(), // `${periodKey}|${teacherId}` -> string
    modalState: {
      open: false,
      teacherId: null,
      sourceMode: 'period' // 'period' | 'prev_week'
    },
    lastPeriodStats: null,
    lastPrevWeekStats: null
  };

  /* ==========================================================================
   * 1. UTILITAS WAKTU WIB & FORMATTER
   * ========================================================================== */

  function getWIBParts(dateObj) {
    const d = dateObj || new Date();
    try {
      const fmt = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      });
      const parts = {};
      fmt.formatToParts(d).forEach(function (p) {
        if (p.type !== 'literal') parts[p.type] = p.value;
      });
      return {
        year: parseInt(parts.year, 10),
        month: parseInt(parts.month, 10),
        day: parseInt(parts.day, 10),
        hour: parseInt(parts.hour, 10) % 24,
        minute: parseInt(parts.minute, 10),
        dateStr: parts.year + '-' + parts.month + '-' + parts.day
      };
    } catch (e) {
      const utcMs = d.getTime() + d.getTimezoneOffset() * 60000;
      const wib = new Date(utcMs + 7 * 3600000);
      const y = wib.getFullYear();
      const m = String(wib.getMonth() + 1).padStart(2, '0');
      const day = String(wib.getDate()).padStart(2, '0');
      return {
        year: y,
        month: wib.getMonth() + 1,
        day: wib.getDate(),
        hour: wib.getHours(),
        minute: wib.getMinutes(),
        dateStr: y + '-' + m + '-' + day
      };
    }
  }

  function getTodayWIBStr() {
    return getWIBParts(new Date()).dateStr;
  }

  function parseYMD(ymd) {
    if (!ymd || typeof ymd !== 'string') return null;
    const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    return new Date(Date.UTC(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10)));
  }

  function formatYMDFromUTC(d) {
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function addDaysYMD(ymd, deltaDays) {
    const d = parseYMD(ymd);
    if (!d) return ymd;
    d.setUTCDate(d.getUTCDate() + deltaDays);
    return formatYMDFromUTC(d);
  }

  function getISOWeekNumber(utcDate) {
    const d = new Date(Date.UTC(utcDate.getUTCFullYear(), utcDate.getUTCMonth(), utcDate.getUTCDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  }

  function getMondaySundayRange(anchorYMD) {
    const d = parseYMD(anchorYMD) || parseYMD(getTodayWIBStr());
    const dow = d.getUTCDay(); // 0=Minggu, 1=Senin..6=Sabtu
    const diffToMonday = dow === 0 ? -6 : 1 - dow;
    const monday = new Date(d.getTime());
    monday.setUTCDate(d.getUTCDate() + diffToMonday);
    const sunday = new Date(monday.getTime());
    sunday.setUTCDate(monday.getUTCDate() + 6);
    return {
      start: formatYMDFromUTC(monday),
      end: formatYMDFromUTC(sunday),
      isoWeek: getISOWeekNumber(monday)
    };
  }

  function getPreviousWeekRange() {
    const today = getTodayWIBStr();
    const currentWeek = getMondaySundayRange(today);
    const prevMonday = addDaysYMD(currentWeek.start, -7);
    const prevSunday = addDaysYMD(currentWeek.start, -1);
    const dMon = parseYMD(prevMonday);
    return {
      key: 'prev_' + prevMonday + '_' + prevSunday,
      start: prevMonday,
      end: prevSunday,
      isoWeek: dMon ? getISOWeekNumber(dMon) : 0,
      label: 'Pekan Sebelumnya',
      subLabel: formatTanggalIndo(prevMonday) + ' s.d. ' + formatTanggalIndo(prevSunday),
      totalHari: 7,
      jumlahPekan: 1
    };
  }

  function formatTanggalIndo(ymd, withDay) {
    const d = parseYMD(ymd);
    if (!d) return ymd || '-';
    const day = String(d.getUTCDate()).padStart(2, '0');
    const bulan = NAMA_BULAN[d.getUTCMonth()];
    const tahun = d.getUTCFullYear();
    const base = day + ' ' + bulan + ' ' + tahun;
    return withDay ? (NAMA_HARI[d.getUTCDay()] + ', ' + base) : base;
  }

  function getSelectedPeriodRange() {
    const today = getTodayWIBStr();
    let start = '';
    let end = '';
    let label = '';
    let subLabel = '';

    if (state.periodMode === 'pekan_berjalan') {
      const wk = getMondaySundayRange(today);
      start = wk.start;
      end = wk.end;
      label = 'Pekan Berjalan (Pekan ' + wk.isoWeek + ')';
      subLabel = formatTanggalIndo(start) + ' s.d. ' + formatTanggalIndo(end);
    } else if (state.periodMode === 'mingguan') {
      const wk = getMondaySundayRange(state.weekAnchorDate || today);
      start = wk.start;
      end = wk.end;
      label = 'Mingguan (Pekan ' + wk.isoWeek + ')';
      subLabel = formatTanggalIndo(start) + ' s.d. ' + formatTanggalIndo(end);
    } else if (state.periodMode === 'bulanan') {
      const y = state.tahun;
      const m = state.bulan;
      const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      start = y + '-' + String(m + 1).padStart(2, '0') + '-01';
      end = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(lastDay).padStart(2, '0');
      label = 'Bulanan — ' + NAMA_BULAN[m] + ' ' + y;
      subLabel = formatTanggalIndo(start) + ' s.d. ' + formatTanggalIndo(end);
    } else {
      const y = state.tahun;
      start = y + '-01-01';
      end = y + '-12-31';
      label = 'Tahunan — Tahun ' + y;
      subLabel = '01 Januari ' + y + ' s.d. 31 Desember ' + y;
    }

    const dStart = parseYMD(start);
    const dEnd = parseYMD(end);
    const totalHari = (dStart && dEnd)
      ? Math.max(1, Math.floor((dEnd.getTime() - dStart.getTime()) / 86400000) + 1)
      : 7;
    const jumlahPekan = (state.periodMode === 'pekan_berjalan' || state.periodMode === 'mingguan')
      ? 1
      : Math.max(1, totalHari / 7);

    return {
      key: state.periodMode + '_' + start + '_' + end,
      start: start,
      end: end,
      label: label,
      subLabel: subLabel,
      fullTitle: label + ' (' + subLabel + ')',
      totalHari: totalHari,
      jumlahPekan: jumlahPekan
    };
  }

  function parseMinutes(timeVal) {
    if (timeVal === null || timeVal === undefined || timeVal === '') return null;
    if (typeof timeVal === 'number' && !isNaN(timeVal)) {
      if (timeVal >= 0 && timeVal < 1440) return Math.round(timeVal);
      const d = new Date(timeVal);
      if (!isNaN(d.getTime())) {
        const p = getWIBParts(d);
        return p.hour * 60 + p.minute;
      }
      return null;
    }
    const str = String(timeVal).trim();
    if (!str) return null;

    if (/^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}/.test(str)) {
      const parsedDate = new Date(str);
      if (!isNaN(parsedDate.getTime()) && (str.includes('Z') || /[+-]\d{2}:?\d{2}$/.test(str))) {
        const p = getWIBParts(parsedDate);
        return p.hour * 60 + p.minute;
      }
      const tm = str.match(/[T\s](\d{1,2}):(\d{2})/);
      if (tm) return parseInt(tm[1], 10) * 60 + parseInt(tm[2], 10);
    }

    const m = str.match(/^(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?$/);
    if (m) {
      const h = parseInt(m[1], 10);
      const min = parseInt(m[2], 10);
      if (h >= 0 && h <= 23 && min >= 0 && min <= 59) {
        return h * 60 + min;
      }
    }
    return null;
  }

  function formatClock(menit) {
    if (menit === null || menit === undefined || isNaN(menit)) return '-';
    const rounded = Math.max(0, Math.round(menit));
    const h = Math.floor(rounded / 60);
    const m = rounded % 60;
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  }

  function formatDurasiJamMenit(totalMenit) {
    const mins = Math.max(0, Math.round(totalMenit || 0));
    const jam = Math.floor(mins / 60);
    const sisa = mins % 60;
    if (jam === 0 && sisa === 0) return '0 jam';
    if (sisa === 0) return jam + ' jam';
    if (jam === 0) return sisa + ' mnt';
    return jam + ' jam ' + sisa + ' mnt';
  }

  function formatJamDesimal(totalMenit) {
    const jam = Math.max(0, (totalMenit || 0) / 60);
    return jam.toFixed(1).replace('.', ',') + ' jam';
  }

  function formatMenitBulat(menit) {
    const m = Math.max(0, Math.round(menit || 0));
    if (m < 60) return m + ' menit';
    const j = Math.floor(m / 60);
    const s = m % 60;
    return s === 0 ? (j + ' jam') : (j + ' jam ' + s + ' mnt');
  }

  function escapeHtml(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getInitials(nama) {
    const parts = String(nama || 'G').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  function showToast(msg, type) {
    if (window.App && typeof window.App.toast === 'function') {
      window.App.toast(msg, type);
    } else if (window.App && typeof window.App.showToast === 'function') {
      window.App.showToast(msg, type);
    } else if (window.App && typeof window.App.notify === 'function') {
      window.App.notify(msg, type);
    } else {
      console.log('[mod-statistik]', msg);
    }
  }

  /* ==========================================================================
   * 2. LENCANA KINERJA MINGGUAN (STANDAR 37,5 JAM/MINGGU)
   * ========================================================================== */

  function getWeeklyPerformanceBadge(avgWeeklyMinutes) {
    const hours = Math.max(0, (avgWeeklyMinutes || 0) / 60);
    if (hours > 40) {
      return {
        key: 'sangat_baik',
        label: 'Sangat Baik',
        color: '#059669',
        bg: '#d1fae5',
        border: '#6ee7b7'
      };
    }
    if (hours >= 37.5) {
      return {
        key: 'baik',
        label: 'Baik',
        color: '#2563eb',
        bg: '#dbeafe',
        border: '#93c5fd'
      };
    }
    if (hours >= 35) {
      return {
        key: 'cukup_baik',
        label: 'Cukup Baik',
        color: '#d97706',
        bg: '#fef3c7',
        border: '#fcd34d'
      };
    }
    return {
      key: 'kurang_baik',
      label: 'Kurang Baik',
      color: '#dc2626',
      bg: '#fee2e2',
      border: '#fca5a5'
    };
  }

  function renderBadgeHtml(badge, extraText) {
    const suffix = extraText ? ' (' + escapeHtml(extraText) + ')' : '';
    return (
      '<span class="st-badge" style="color:' + badge.color + ';background:' + badge.bg + ';border-color:' + badge.border + ';">' +
        '<span class="st-badge-dot" style="background:' + badge.color + ';"></span>' +
        escapeHtml(badge.label) + suffix +
      '</span>'
    );
  }

  /* ==========================================================================
   * 3. ADAPTOR DATA & NORMALISASI APP.STATE
   * ========================================================================== */

  function readRawTeachers() {
    const appState = (window.App && window.App.state) ? window.App.state : {};
    const candidates = [
      appState.guru,
      appState.gurus,
      appState.dataGuru,
      appState.masterGuru,
      appState.teachers
    ];
    for (let i = 0; i < candidates.length; i++) {
      if (Array.isArray(candidates[i])) return candidates[i];
    }
    if (window.App && typeof window.App.getGuru === 'function') {
      const res = window.App.getGuru();
      if (Array.isArray(res)) return res;
    }
    return [];
  }

  function readRawAttendance() {
    const appState = (window.App && window.App.state) ? window.App.state : {};
    const candidates = [
      appState.presensi,
      appState.absensi,
      appState.kehadiran,
      appState.logs,
      appState.riwayat,
      appState.attendance,
      appState.dataPresensi
    ];
    for (let i = 0; i < candidates.length; i++) {
      if (Array.isArray(candidates[i])) return candidates[i];
    }
    if (window.App && typeof window.App.getPresensi === 'function') {
      const res = window.App.getPresensi();
      if (Array.isArray(res)) return res;
    }
    return [];
  }

  function normalizeKategori(rawKat, rawStatus, rawTipe) {
    const combined = [rawKat, rawStatus, rawTipe].filter(Boolean).join(' ').toLowerCase();
    if (/\bdinas\s*luar\b|\bdl\b/.test(combined)) return 'Dinas Luar';
    if (/\bsakit\b/.test(combined)) return 'Sakit';
    if (/\bizin\b|\bijin\b/.test(combined)) return 'Izin';
    if (/\bhadir\b|\bmasuk\b|\bdatang\b|\bpulang\b|\bkeluar\b/.test(combined)) return 'Hadir';
    return 'Hadir';
  }

  function normalizeArah(rawArah, rawStatus, rawKat) {
    const primary = String(rawArah || '').toLowerCase();
    if (/pulang|keluar|out|selesai/.test(primary)) return 'pulang';
    if (/datang|masuk|in|mulai/.test(primary)) return 'datang';
    const combined = (String(rawStatus || '') + ' ' + String(rawKat || '')).toLowerCase();
    if (/pulang|keluar|out/.test(combined)) return 'pulang';
    if (/datang|masuk|in/.test(combined)) return 'datang';
    return null;
  }

  function extractRecordDateYMD(rec) {
    const direct = rec.tanggal || rec.tgl || rec.date || rec.hari;
    if (direct && typeof direct === 'string') {
      const isoMatch = direct.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (isoMatch) return isoMatch[1] + '-' + isoMatch[2] + '-' + isoMatch[3];
      const dmyMatch = direct.match(/^(\d{2})[/-](\d{2})[/-](\d{4})/);
      if (dmyMatch) return dmyMatch[3] + '-' + dmyMatch[2] + '-' + dmyMatch[1];
    }
    const ts = rec.timestamp || rec.created_at || rec.createdAt || rec.waktu_lengkap || rec.datetime;
    if (ts) {
      const d = new Date(ts);
      if (!isNaN(d.getTime())) return getWIBParts(d).dateStr;
    }
    return null;
  }

  function normalizeTeacherList(rawTeachers) {
    return rawTeachers.map(function (t, idx) {
      const id = String(t.id || t.guru_id || t.guruId || t.nip || ('guru_' + idx));
      const nama = String(t.nama || t.name || t.nama_guru || t.namaLengkap || 'Tanpa Nama').trim();
      const nip = String(t.nip || t.nuptk || '-').trim() || '-';
      return {
        id: id,
        nama: nama,
        nip: nip,
        jabatan: String(t.jabatan || t.mapel || t.role || '').trim()
      };
    });
  }

  /* ==========================================================================
   * 4. MESIN PERHITUNGAN STATISTIK & METRIK PER GURU
   * ========================================================================== */

  function computeSessionDuration(inMin, outMin, tanggalYMD, todayWIB) {
    const hasIn = inMin !== null && inMin !== undefined;
    const hasOut = outMin !== null && outMin !== undefined;

    if (hasIn && hasOut) {
      return Math.max(0, outMin - inMin);
    }
    // Lupa datang -> 10:20
    if (!hasIn && hasOut) {
      return Math.max(0, outMin - FALLBACK_DATANG_MENIT);
    }
    // Lupa pulang hingga berganti hari -> 13:10, anti-minus
    if (hasIn && !hasOut) {
      if (tanggalYMD < todayWIB) {
        return inMin > FALLBACK_PULANG_MENIT ? 0 : Math.max(0, FALLBACK_PULANG_MENIT - inMin);
      }
      return 0;
    }
    return 0;
  }

  function computeStatsForRange(range) {
    const todayWIB = getTodayWIBStr();
    const teachers = normalizeTeacherList(readRawTeachers());
    const rawLogs = readRawAttendance();

    const teacherMap = new Map();
    const byId = new Map();
    const byNip = new Map();
    const byName = new Map();

    function registerTeacher(t) {
      if (!teacherMap.has(t.id)) {
        teacherMap.set(t.id, {
          id: t.id,
          nama: t.nama,
          nip: t.nip,
          jabatan: t.jabatan || '',
          daily: new Map()
        });
      }
      const entry = teacherMap.get(t.id);
      byId.set(String(t.id), entry);
      if (t.nip && t.nip !== '-') byNip.set(String(t.nip).replace(/\s+/g, ''), entry);
      if (t.nama) byName.set(t.nama.toLowerCase(), entry);
      return entry;
    }

    teachers.forEach(registerTeacher);

    function findOrCreateTeacher(rec) {
      const rid = rec.guru_id || rec.guruId || rec.id_guru || rec.user_id || rec.userId;
      if (rid !== undefined && rid !== null && byId.has(String(rid))) {
        return byId.get(String(rid));
      }
      const rnip = rec.nip ? String(rec.nip).replace(/\s+/g, '') : '';
      if (rnip && byNip.has(rnip)) {
        return byNip.get(rnip);
      }
      const rnama = String(rec.nama || rec.nama_guru || rec.name || '').trim();
      if (rnama && byName.has(rnama.toLowerCase())) {
        return byName.get(rnama.toLowerCase());
      }
      const fallbackId = String(rid || rnip || rnama || ('anon_' + teacherMap.size));
      return registerTeacher({
        id: fallbackId,
        nama: rnama || ('Guru #' + fallbackId),
        nip: rec.nip ? String(rec.nip).trim() : '-'
      });
    }

    function ensureDayBucket(teacherEntry, tanggal) {
      if (!teacherEntry.daily.has(tanggal)) {
        teacherEntry.daily.set(tanggal, {
          tanggal: tanggal,
          hadir: { active: false, ins: [], outs: [] },
          dl: { active: false, ins: [], outs: [] },
          sakit: false,
          izin: false
        });
      }
      return teacherEntry.daily.get(tanggal);
    }

    // Kumpulkan log pada rentang tanggal terpilih
    rawLogs.forEach(function (rec) {
      if (!rec || typeof rec !== 'object') return;
      const tanggal = extractRecordDateYMD(rec);
      if (!tanggal) return;
      if (tanggal < range.start || tanggal > range.end) return;

      const tEntry = findOrCreateTeacher(rec);
      const b = ensureDayBucket(tEntry, tanggal);
      const kategori = normalizeKategori(rec.kategori || rec.category, rec.status, rec.jenis_kehadiran);

      if (kategori === 'Sakit') {
        b.sakit = true;
        return;
      }
      if (kategori === 'Izin') {
        b.izin = true;
        return;
      }

      const target = kategori === 'Dinas Luar' ? b.dl : b.hadir;
      target.active = true;

      const directIn = parseMinutes(rec.jam_datang || rec.waktu_datang || rec.datang || rec.check_in || rec.masuk);
      const directOut = parseMinutes(rec.jam_pulang || rec.waktu_pulang || rec.pulang || rec.check_out || rec.keluar);

      if (directIn !== null || directOut !== null) {
        if (directIn !== null) target.ins.push(directIn);
        if (directOut !== null) target.outs.push(directOut);
      } else {
        const arah = normalizeArah(
          rec.tipe || rec.jenis || rec.sesi || rec.arah || rec.jenis_presensi || rec.mode,
          rec.status,
          rec.kategori
        );
        const wMin = parseMinutes(rec.waktu || rec.jam || rec.time || rec.pukul || rec.timestamp || rec.created_at);
        if (arah === 'pulang') {
          if (wMin !== null) target.outs.push(wMin);
        } else {
          if (wMin !== null) target.ins.push(wMin);
        }
      }
    });

    // Hitung seluruh metrik per guru
    const teacherMetrics = [];
    const badgeCounts = {
      sangat_baik: 0,
      baik: 0,
      cukup_baik: 0,
      kurang_baik: 0
    };
    const groupTotals = {
      hadir: 0,
      dl: 0,
      sakit: 0,
      izin: 0,
      totalMenitKerja: 0
    };

    teacherMap.forEach(function (tEntry) {
      let countHadir = 0;
      let countDL = 0;
      let countSakit = 0;
      let countIzin = 0;
      let totalMenitKerja = 0;

      // Metrik Kedatangan (Patokan 07:40)
      let arrivalDaysCount = 0;
      let sumArrivalClock = 0;
      let totalEarlyInMins = 0;
      let earlyInDaysCount = 0;
      let lateInDaysCount = 0;
      let totalLateInMins = 0;

      // Metrik Kepulangan (Sen-Rab 15:10, Kam 13:10, Jum 11:00; Sab & Min TIDAK dihitung)
      let weekdayOutDaysCount = 0;
      let sumWeekdayOutClock = 0;
      let totalEarlyOutMins = 0;
      let earlyOutDaysCount = 0;
      let totalLateOutMins = 0;
      let lateOutDaysCount = 0;

      // Pola jam kerja per hari dalam sepekan (index 0=Senin .. 6=Minggu)
      const dayOfWeekMinutes = [0, 0, 0, 0, 0, 0, 0];
      const dayOfWeekOccurrences = [0, 0, 0, 0, 0, 0, 0];
      const dailyRecordsList = [];

      const sortedDates = Array.from(tEntry.daily.keys()).sort();

      sortedDates.forEach(function (tanggal) {
        const b = tEntry.daily.get(tanggal);
        const dObj = parseYMD(tanggal);
        const dow = dObj ? dObj.getUTCDay() : 1; // 0=Minggu, 1=Senin..6=Sabtu
        const monSunIdx = dow === 0 ? 6 : dow - 1;

        let dayWorkMins = 0;
        const dayIns = [];
        const dayOuts = [];

        if (b.hadir.active) {
          countHadir += 1;
          const inMin = b.hadir.ins.length ? Math.min.apply(null, b.hadir.ins) : null;
          const outMin = b.hadir.outs.length ? Math.max.apply(null, b.hadir.outs) : null;
          dayWorkMins += computeSessionDuration(inMin, outMin, tanggal, todayWIB);
          if (inMin !== null) dayIns.push(inMin);
          if (outMin !== null) dayOuts.push(outMin);
        }

        if (b.dl.active) {
          countDL += 1;
          const inMin = b.dl.ins.length ? Math.min.apply(null, b.dl.ins) : null;
          const outMin = b.dl.outs.length ? Math.max.apply(null, b.dl.outs) : null;
          dayWorkMins += computeSessionDuration(inMin, outMin, tanggal, todayWIB);
          if (inMin !== null) dayIns.push(inMin);
          if (outMin !== null) dayOuts.push(outMin);
        }

        if (b.sakit) countSakit += 1;
        if (b.izin) countIzin += 1;

        totalMenitKerja += dayWorkMins;
        dayOfWeekMinutes[monSunIdx] += dayWorkMins;
        dayOfWeekOccurrences[monSunIdx] += 1;

        // Evaluasi Kedatangan (patokan 07:40)
        const earliestIn = dayIns.length ? Math.min.apply(null, dayIns) : null;
        if (earliestIn !== null) {
          arrivalDaysCount += 1;
          sumArrivalClock += earliestIn;
          if (earliestIn < PATOKAN_DATANG_MENIT) {
            totalEarlyInMins += (PATOKAN_DATANG_MENIT - earliestIn);
            earlyInDaysCount += 1;
          } else if (earliestIn > PATOKAN_DATANG_MENIT) {
            lateInDaysCount += 1;
            totalLateInMins += (earliestIn - PATOKAN_DATANG_MENIT);
          }
        }

        // Evaluasi Kepulangan (Sen-Jum saja; Sabtu=6 dan Minggu=0 TIDAK dihitung)
        const latestOut = dayOuts.length ? Math.max.apply(null, dayOuts) : null;
        if (latestOut !== null && dow >= 1 && dow <= 5) {
          const targetOut = PATOKAN_PULANG_BY_DOW[dow];
          weekdayOutDaysCount += 1;
          sumWeekdayOutClock += latestOut;
          if (latestOut < targetOut) {
            totalEarlyOutMins += (targetOut - latestOut);
            earlyOutDaysCount += 1;
          } else if (latestOut > targetOut) {
            totalLateOutMins += (latestOut - targetOut);
            lateOutDaysCount += 1;
          }
        }

        dailyRecordsList.push({
          tanggal: tanggal,
          hari: NAMA_HARI[dow],
          monSunIdx: monSunIdx,
          hadir: b.hadir.active,
          dl: b.dl.active,
          sakit: b.sakit,
          izin: b.izin,
          inMin: earliestIn,
          outMin: latestOut,
          workMins: dayWorkMins
        });
      });

      const avgWeeklyMinutes = totalMenitKerja / range.jumlahPekan;
      const badge = getWeeklyPerformanceBadge(avgWeeklyMinutes);
      badgeCounts[badge.key] += 1;

      groupTotals.hadir += countHadir;
      groupTotals.dl += countDL;
      groupTotals.sakit += countSakit;
      groupTotals.izin += countIzin;
      groupTotals.totalMenitKerja += totalMenitKerja;

      const avgEarlyInMins = arrivalDaysCount > 0 ? (totalEarlyInMins / arrivalDaysCount) : 0;
      const avgLateInMins = lateInDaysCount > 0 ? (totalLateInMins / lateInDaysCount) : 0;
      const avgArrivalClock = arrivalDaysCount > 0 ? (sumArrivalClock / arrivalDaysCount) : null;

      const avgEarlyOutMins = weekdayOutDaysCount > 0 ? (totalEarlyOutMins / weekdayOutDaysCount) : 0;
      const avgLateOutMins = weekdayOutDaysCount > 0 ? (totalLateOutMins / weekdayOutDaysCount) : 0;
      const avgWeekdayOutClock = weekdayOutDaysCount > 0 ? (sumWeekdayOutClock / weekdayOutDaysCount) : null;

      // Untuk grafik mini harian Senin-Minggu (jika periode > 1 pekan, hitung rata-rata per hari kerja dalam sepekan)
      const isSingleWeek = range.jumlahPekan <= 1.01;
      const weeklyPatternHours = dayOfWeekMinutes.map(function (mins, idx) {
        if (isSingleWeek) return Number((mins / 60).toFixed(2));
        const occ = Math.max(1, Math.round(range.jumlahPekan));
        return Number(((mins / occ) / 60).toFixed(2));
      });

      teacherMetrics.push({
        id: tEntry.id,
        nama: tEntry.nama,
        nip: tEntry.nip,
        jabatan: tEntry.jabatan,
        hadir: countHadir,
        dl: countDL,
        sakit: countSakit,
        izin: countIzin,
        totalKehadiranAktif: countHadir + countDL,
        totalKetidakhadiran: countSakit + countIzin,
        totalMenitKerja: totalMenitKerja,
        avgWeeklyMinutes: avgWeeklyMinutes,
        badge: badge,
        // Kedatangan
        arrivalDaysCount: arrivalDaysCount,
        avgArrivalClock: avgArrivalClock,
        avgEarlyInMins: avgEarlyInMins,
        earlyInDaysCount: earlyInDaysCount,
        lateInDaysCount: lateInDaysCount,
        avgLateInMins: avgLateInMins,
        totalLateInMins: totalLateInMins,
        // Kepulangan
        weekdayOutDaysCount: weekdayOutDaysCount,
        avgWeekdayOutClock: avgWeekdayOutClock,
        avgEarlyOutMins: avgEarlyOutMins,
        earlyOutDaysCount: earlyOutDaysCount,
        avgLateOutMins: avgLateOutMins,
        lateOutDaysCount: lateOutDaysCount,
        // Detail harian
        weeklyPatternHours: weeklyPatternHours,
        dailyRecords: dailyRecordsList
      });
    });

    return {
      range: range,
      teachers: teacherMetrics,
      badgeCounts: badgeCounts,
      totals: groupTotals
    };
  }

  /* ==========================================================================
   * 5. LEADERBOARD PEKANAN (TOP 3 — DATA PEKAN SEBELUMNYA)
   * ========================================================================== */

  function buildWeeklyLeaderboardData(prevWeekStats) {
    const list = prevWeekStats.teachers || [];

    // 1. Durasi Jam Kerja Terlama
    const topDurasi = list
      .filter(function (t) { return t.totalMenitKerja > 0; })
      .sort(function (a, b) {
        return (b.totalMenitKerja - a.totalMenitKerja) || a.nama.localeCompare(b.nama, 'id');
      })
      .slice(0, 3)
      .map(function (t) {
        return {
          teacher: t,
          metricMain: formatDurasiJamMenit(t.totalMenitKerja),
          metricSub: t.badge.label + ' (' + formatJamDesimal(t.avgWeeklyMinutes) + ')'
        };
      });

    // 2. Waktu Kedatangan Paling Awal (rata-rata menit sebelum 07:40)
    const topDatangAwal = list
      .filter(function (t) { return t.arrivalDaysCount > 0 && t.avgEarlyInMins > 0; })
      .sort(function (a, b) {
        return (b.avgEarlyInMins - a.avgEarlyInMins) ||
               (a.avgArrivalClock - b.avgArrivalClock) ||
               a.nama.localeCompare(b.nama, 'id');
      })
      .slice(0, 3)
      .map(function (t) {
        return {
          teacher: t,
          metricMain: Math.round(t.avgEarlyInMins) + ' mnt lebih awal',
          metricSub: 'Rerata masuk ' + formatClock(t.avgArrivalClock) + ' WIB'
        };
      });

    // 3. Waktu Kepulangan Paling Akhir (rata-rata menit setelah jam pulang Sen-Jum)
    const topPulangAkhir = list
      .filter(function (t) { return t.weekdayOutDaysCount > 0 && t.avgLateOutMins > 0; })
      .sort(function (a, b) {
        return (b.avgLateOutMins - a.avgLateOutMins) ||
               (b.weekdayOutDaysCount - a.weekdayOutDaysCount) ||
               a.nama.localeCompare(b.nama, 'id');
      })
      .slice(0, 3)
      .map(function (t) {
        return {
          teacher: t,
          metricMain: '+' + Math.round(t.avgLateOutMins) + ' mnt setelah jadwal',
          metricSub: 'Rerata pulang ' + formatClock(t.avgWeekdayOutClock) + ' WIB'
        };
      });

    // 4. Guru Paling Rajin (Kehadiran Hadir + Dinas Luar terbanyak)
    const topRajin = list
      .filter(function (t) { return t.totalKehadiranAktif > 0; })
      .sort(function (a, b) {
        return (b.totalKehadiranAktif - a.totalKehadiranAktif) ||
               (b.totalMenitKerja - a.totalMenitKerja) ||
               a.nama.localeCompare(b.nama, 'id');
      })
      .slice(0, 3)
      .map(function (t) {
        return {
          teacher: t,
          metricMain: t.totalKehadiranAktif + ' hari aktif',
          metricSub: t.hadir + ' Hadir, ' + t.dl + ' Dinas Luar'
        };
      });

    return [
      {
        id: 'lb_durasi',
        title: 'Durasi Jam Kerja Terlama',
        icon: '&#9201;',
        accent: '#059669',
        items: topDurasi
      },
      {
        id: 'lb_datang',
        title: 'Kedatangan Paling Awal',
        icon: '&#127749;',
        accent: '#2563eb',
        items: topDatangAwal
      },
      {
        id: 'lb_pulang',
        title: 'Kepulangan Paling Akhir',
        icon: '&#127750;',
        accent: '#7c3aed',
        items: topPulangAkhir
      },
      {
        id: 'lb_rajin',
        title: 'Guru Paling Rajin',
        icon: '&#127942;',
        accent: '#d97706',
        items: topRajin
      }
    ];
  }

  /* ==========================================================================
   * 6. FILTER & SORTIR DAFTAR GURU BERDASARKAN KATEGORI & SUBKATEGORI
   * ========================================================================== */

  function getRankedTeachers(periodStats) {
    const q = state.search.trim().toLowerCase();
    const list = (periodStats.teachers || []).filter(function (t) {
      if (!q) return true;
      return t.nama.toLowerCase().includes(q) || t.nip.toLowerCase().includes(q);
    });

    const kat = state.kategori;
    const sub = state.subkategori;

    list.sort(function (a, b) {
      if (kat === 'durasi') {
        if (sub === 'tersingkat') {
          return (a.totalMenitKerja - b.totalMenitKerja) || a.nama.localeCompare(b.nama, 'id');
        }
        return (b.totalMenitKerja - a.totalMenitKerja) || a.nama.localeCompare(b.nama, 'id');
      }

      if (kat === 'kedatangan') {
        if (sub === 'awal') {
          if (a.arrivalDaysCount === 0 && b.arrivalDaysCount > 0) return 1;
          if (b.arrivalDaysCount === 0 && a.arrivalDaysCount > 0) return -1;
          return (b.avgEarlyInMins - a.avgEarlyInMins) || a.nama.localeCompare(b.nama, 'id');
        }
        if (sub === 'terlambat') {
          return (b.lateInDaysCount - a.lateInDaysCount) ||
                 (b.avgLateInMins - a.avgLateInMins) ||
                 a.nama.localeCompare(b.nama, 'id');
        }
        // waktu_terlambat
        return (b.avgLateInMins - a.avgLateInMins) ||
               (b.lateInDaysCount - a.lateInDaysCount) ||
               a.nama.localeCompare(b.nama, 'id');
      }

      if (kat === 'kepulangan') {
        if (a.weekdayOutDaysCount === 0 && b.weekdayOutDaysCount > 0) return 1;
        if (b.weekdayOutDaysCount === 0 && a.weekdayOutDaysCount > 0) return -1;
        if (sub === 'awal') {
          return (b.avgEarlyOutMins - a.avgEarlyOutMins) || a.nama.localeCompare(b.nama, 'id');
        }
        // akhir
        return (b.avgLateOutMins - a.avgLateOutMins) || a.nama.localeCompare(b.nama, 'id');
      }

      if (kat === 'kehadiran') {
        if (sub === 'jarang_hadir') {
          return (b.totalKetidakhadiran - a.totalKetidakhadiran) ||
                 (b.sakit - a.sakit) ||
                 a.nama.localeCompare(b.nama, 'id');
        }
        // sering_hadir
        return (b.totalKehadiranAktif - a.totalKehadiranAktif) ||
               (b.totalMenitKerja - a.totalMenitKerja) ||
               a.nama.localeCompare(b.nama, 'id');
      }

      return a.nama.localeCompare(b.nama, 'id');
    });

    return list.map(function (t) {
      return {
        teacher: t,
        metric: formatSpecificMetric(t, kat, sub)
      };
    });
  }

  function formatSpecificMetric(t, kat, sub) {
    if (kat === 'durasi') {
      return {
        primary: formatDurasiJamMenit(t.totalMenitKerja),
        secondary: 'Rerata ' + formatJamDesimal(t.avgWeeklyMinutes) + '/pekan • ' + t.totalKehadiranAktif + ' hari kerja',
        tone: sub === 'tersingkat' && t.avgWeeklyMinutes < STANDAR_JAM_MINGGU * 60 ? 'warn' : 'primary'
      };
    }

    if (kat === 'kedatangan') {
      if (sub === 'awal') {
        if (t.arrivalDaysCount === 0) {
          return { primary: 'Belum ada data datang', secondary: '-', tone: 'muted' };
        }
        return {
          primary: Math.round(t.avgEarlyInMins) + ' menit lebih awal',
          secondary: 'Rerata masuk ' + formatClock(t.avgArrivalClock) + ' WIB (' + t.earlyInDaysCount + '/' + t.arrivalDaysCount + ' hari < 07:40)',
          tone: t.avgEarlyInMins > 0 ? 'good' : 'muted'
        };
      }
      if (sub === 'terlambat') {
        return {
          primary: t.lateInDaysCount + ' kali terlambat',
          secondary: t.arrivalDaysCount > 0
            ? ('dari ' + t.arrivalDaysCount + ' kedatangan • Rerata masuk ' + formatClock(t.avgArrivalClock) + ' WIB')
            : 'Belum ada data kedatangan',
          tone: t.lateInDaysCount > 0 ? 'danger' : 'good'
        };
      }
      // waktu_terlambat
      return {
        primary: t.lateInDaysCount > 0 ? ('Rerata +' + Math.round(t.avgLateInMins) + ' menit') : '0 menit (Tepat waktu)',
        secondary: t.lateInDaysCount > 0
          ? (t.lateInDaysCount + 'x terlambat • Total telat ' + formatMenitBulat(t.totalLateInMins))
          : ('Rerata masuk ' + formatClock(t.avgArrivalClock) + ' WIB'),
        tone: t.lateInDaysCount > 0 ? 'danger' : 'good'
      };
    }

    if (kat === 'kepulangan') {
      if (t.weekdayOutDaysCount === 0) {
        return {
          primary: 'Belum ada data pulang Sen–Jum',
          secondary: 'Sabtu & Minggu dikecualikan',
          tone: 'muted'
        };
      }
      if (sub === 'awal') {
        return {
          primary: Math.round(t.avgEarlyOutMins) + ' menit lebih awal',
          secondary: 'Rerata pulang ' + formatClock(t.avgWeekdayOutClock) + ' WIB (' + t.earlyOutDaysCount + '/' + t.weekdayOutDaysCount + ' hari Sen–Jum)',
          tone: t.avgEarlyOutMins > 0 ? 'warn' : 'good'
        };
      }
      // akhir
      return {
        primary: '+' + Math.round(t.avgLateOutMins) + ' menit setelah jadwal',
        secondary: 'Rerata pulang ' + formatClock(t.avgWeekdayOutClock) + ' WIB (' + t.lateOutDaysCount + '/' + t.weekdayOutDaysCount + ' hari Sen–Jum)',
        tone: t.avgLateOutMins > 0 ? 'primary' : 'muted'
      };
    }

    // kehadiran
    if (sub === 'jarang_hadir') {
      return {
        primary: t.totalKetidakhadiran + ' hari tidak hadir',
        secondary: 'Sakit: ' + t.sakit + ' hari • Izin: ' + t.izin + ' hari',
        tone: t.totalKetidakhadiran > 0 ? 'warn' : 'good'
      };
    }
    return {
      primary: t.totalKehadiranAktif + ' hari aktif',
      secondary: 'Hadir: ' + t.hadir + ' hari • Dinas Luar: ' + t.dl + ' hari',
      tone: 'good'
    };
  }

  /* ==========================================================================
   * 7. INTEGRASI ANALISIS AI (KELOMPOK & INDIVIDU)
   * ========================================================================== */

  function extractAIText(res) {
    if (!res) return '';
    if (typeof res === 'string') return res.trim();
    const candidates = [
      res.analysis,
      res.analisis,
      res.catatan,
      res.insight,
      res.summary,
      res.text,
      res.content,
      res.message,
      res.result,
      res.reply,
      res.data && res.data.analysis,
      res.data && res.data.analisis,
      res.data && res.data.text,
      res.data && res.data.message,
      res.data && res.data.result
    ];
    for (let i = 0; i < candidates.length; i++) {
      if (typeof candidates[i] === 'string' && candidates[i].trim()) {
        return candidates[i].trim();
      }
    }
    return '';
  }

  function formatAITextToHtml(rawText) {
    const escaped = escapeHtml(rawText || '');
    const paragraphs = escaped.split(/\n{2,}/);
    return paragraphs.map(function (para) {
      const lines = para.split('\n').map(function (line) {
        return line.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
      });
      return '<p style="margin:0 0 10px;line-height:1.6;">' + lines.join('<br>') + '</p>';
    }).join('');
  }

  function buildFallbackGroupAI(periodStats) {
    const totalGuru = periodStats.teachers.length;
    const memenuhi = periodStats.badgeCounts.sangat_baik + periodStats.badgeCounts.baik;
    const persen = totalGuru > 0 ? Math.round((memenuhi / totalGuru) * 100) : 0;
    const avgGroupHrs = totalGuru > 0
      ? ((periodStats.totals.totalMenitKerja / periodStats.range.jumlahPekan) / totalGuru) / 60
      : 0;

    return (
      'Pada periode **' + periodStats.range.fullTitle + '**, tercatat **' + memenuhi + ' dari ' + totalGuru +
      ' guru (' + persen + '%)** telah mencapai atau melampaui standar minimal kinerja **37,5 jam per minggu** ' +
      'dengan rata-rata jam kerja kelompok sebesar **' + avgGroupHrs.toFixed(1).replace('.', ',') + ' jam/pekan**.\n\n' +
      'Total kontribusi kehadiran aktif mencapai **' + (periodStats.totals.hadir + periodStats.totals.dl) +
      ' hari** (' + periodStats.totals.hadir + ' Hadir dan ' + periodStats.totals.dl + ' Dinas Luar), ' +
      'sementara ketidakhadiran tercatat sebanyak **' + periodStats.totals.sakit + ' Sakit** dan **' +
      periodStats.totals.izin + ' Izin**. Apresiasi tinggi bagi guru dengan predikat *Sangat Baik* dan *Baik*; ' +
      'pendampingan kolaboratif dan konsistensi presensi datang maupun pulang akan semakin mengoptimalkan capaian tim sekolah.'
    );
  }

  function buildFallbackIndividualAI(t, range) {
    const avgHrs = (t.avgWeeklyMinutes / 60).toFixed(1).replace('.', ',');
    const selisih = ((t.avgWeeklyMinutes / 60) - STANDAR_JAM_MINGGU);
    const selisihTxt = selisih >= 0
      ? ('melampaui standar 37,5 jam sebesar +' + selisih.toFixed(1).replace('.', ',') + ' jam/pekan')
      : ('masih terpaut ' + Math.abs(selisih).toFixed(1).replace('.', ',') + ' jam dari standar 37,5 jam/pekan');

    const ketepatanTxt = t.arrivalDaysCount > 0
      ? (t.lateInDaysCount === 0
          ? 'Kedisiplinan waktu kedatangan sangat terjaga dengan rata-rata masuk pukul ' + formatClock(t.avgArrivalClock) + ' WIB tanpa keterlambatan.'
          : 'Tercatat rata-rata kedatangan pukul ' + formatClock(t.avgArrivalClock) + ' WIB (' + t.lateInDaysCount + ' kali melewati 07:40 WIB).')
      : 'Belum terdapat catatan presensi kedatangan pada periode ini.';

    return (
      '**' + t.nama + '** menunjukkan capaian kinerja kategori **' + t.badge.label + '** pada periode **' +
      range.label + '** dengan rata-rata beban kerja **' + avgHrs + ' jam/pekan** (' + selisihTxt + ').\n\n' +
      ketepatanTxt + ' Selama periode ini tercatat **' + t.hadir + ' hari Hadir**, **' + t.dl +
      ' hari Dinas Luar**, serta **' + (t.sakit + t.izin) + ' hari Sakit/Izin**. ' +
      'Pertahankan semangat dedikasi dan pastikan presensi datang maupun pulang selalu tercatat tepat waktu untuk menjaga akurasi rekap kinerja.'
    );
  }

  async function requestGroupAIAnalysis(forceRefresh) {
    const periodStats = state.lastPeriodStats || computeStatsForRange(getSelectedPeriodRange());
    const periodKey = periodStats.range.key;

    if (!forceRefresh && state.aiGroupCache.has(periodKey)) {
      renderGroupAIPanel(state.aiGroupCache.get(periodKey), false);
      return;
    }

    if (state.aiGroupLoading) return;
    state.aiGroupLoading = true;
    renderGroupAIPanel('', true);

    const totalGuru = periodStats.teachers.length;
    const summaryPayload = {
      periode: periodStats.range.fullTitle,
      totalGuru: totalGuru,
      standarJamMingguan: STANDAR_JAM_MINGGU,
      distribusiLencana: periodStats.badgeCounts,
      totalHadir: periodStats.totals.hadir,
      totalDinasLuar: periodStats.totals.dl,
      totalSakit: periodStats.totals.sakit,
      totalIzin: periodStats.totals.izin,
      rataRataJamKerjaPerPekan: totalGuru > 0
        ? Number((((periodStats.totals.totalMenitKerja / periodStats.range.jumlahPekan) / totalGuru) / 60).toFixed(2))
        : 0,
      top5Durasi: periodStats.teachers
        .slice()
        .sort(function (a, b) { return b.avgWeeklyMinutes - a.avgWeeklyMinutes; })
        .slice(0, 5)
        .map(function (t) {
          return {
            nama: t.nama,
            jamPerPekan: Number((t.avgWeeklyMinutes / 60).toFixed(2)),
            lencana: t.badge.label
          };
        })
    };

    try {
      let aiText = '';
      if (window.App && typeof window.App.apiPost === 'function') {
        const res = await window.App.apiPost('analyzeAI', {
          mode: 'group',
          summary: summaryPayload
        });
        aiText = extractAIText(res);
      }
      if (!aiText) {
        aiText = buildFallbackGroupAI(periodStats);
      }
      state.aiGroupCache.set(periodKey, aiText);
      renderGroupAIPanel(aiText, false);
    } catch (err) {
      console.warn('[mod-statistik] Fallback analisis AI kelompok:', err);
      const fallback = buildFallbackGroupAI(periodStats);
      state.aiGroupCache.set(periodKey, fallback);
      renderGroupAIPanel(fallback, false);
    } finally {
      state.aiGroupLoading = false;
    }
  }

  async function requestIndividualAIAnalysis(teacherObj, range, forceRefresh) {
    const cacheKey = range.key + '|' + teacherObj.id;
    const box = document.getElementById('st-modal-ai-body');
    const btn = document.getElementById('st-modal-ai-refresh');

    if (!forceRefresh && state.aiIndividualCache.has(cacheKey)) {
      if (box) box.innerHTML = formatAITextToHtml(state.aiIndividualCache.get(cacheKey));
      return;
    }

    if (btn) btn.disabled = true;
    if (box) {
      box.innerHTML = '<div class="st-ai-loading"><span class="st-spinner"></span> Menyusun catatan evaluasi AI personal...</div>';
    }

    const dataGuruPayload = {
      nama: teacherObj.nama,
      nip: teacherObj.nip,
      periode: range.fullTitle,
      standarMinimalMingguan: STANDAR_JAM_MINGGU,
      totalJamKerjaPeriode: Number((teacherObj.totalMenitKerja / 60).toFixed(2)),
      rataRataJamKerjaMingguan: Number((teacherObj.avgWeeklyMinutes / 60).toFixed(2)),
      lencanaKinerja: teacherObj.badge.label,
      kehadiran: {
        hadir: teacherObj.hadir,
        dinasLuar: teacherObj.dl,
        sakit: teacherObj.sakit,
        izin: teacherObj.izin
      },
      kedatangan: {
        patokan: '07:40',
        rataRataJamMasuk: formatClock(teacherObj.avgArrivalClock),
        rataRataLebihAwalMenit: Math.round(teacherObj.avgEarlyInMins),
        jumlahTerlambat: teacherObj.lateInDaysCount,
        rataRataTerlambatMenit: Math.round(teacherObj.avgLateInMins)
      },
      kepulanganSeninJumat: {
        rataRataJamPulang: formatClock(teacherObj.avgWeekdayOutClock),
        rataRataPulangAwalMenit: Math.round(teacherObj.avgEarlyOutMins),
        rataRataPulangAkhirMenit: Math.round(teacherObj.avgLateOutMins)
      },
      polaJamHarianSeninMinggu: NAMA_HARI_SENIN_MINGGU.map(function (hari, idx) {
        return { hari: hari, jam: teacherObj.weeklyPatternHours[idx] };
      })
    };

    try {
      let aiText = '';
      if (window.App && typeof window.App.apiPost === 'function') {
        const res = await window.App.apiPost('analyzeAI', {
          mode: 'individual',
          dataGuru: dataGuruPayload
        });
        aiText = extractAIText(res);
      }
      if (!aiText) {
        aiText = buildFallbackIndividualAI(teacherObj, range);
      }
      state.aiIndividualCache.set(cacheKey, aiText);
      if (box && state.modalState.open && state.modalState.teacherId === teacherObj.id) {
        box.innerHTML = formatAITextToHtml(aiText);
      }
    } catch (err) {
      console.warn('[mod-statistik] Fallback analisis AI individu:', err);
      const fallback = buildFallbackIndividualAI(teacherObj, range);
      state.aiIndividualCache.set(cacheKey, fallback);
      if (box && state.modalState.open && state.modalState.teacherId === teacherObj.id) {
        box.innerHTML = formatAITextToHtml(fallback);
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  /* ==========================================================================
   * 8. VISUALISASI GRAFIK INTERAKTIF (Chart.js)
   * ========================================================================== */

  function destroyMainCharts() {
    if (state.charts.performance) {
      try { state.charts.performance.destroy(); } catch (e) {}
      state.charts.performance = null;
    }
    if (state.charts.attendance) {
      try { state.charts.attendance.destroy(); } catch (e) {}
      state.charts.attendance = null;
    }
  }

  function destroyModalChart() {
    if (state.charts.modalDaily) {
      try { state.charts.modalDaily.destroy(); } catch (e) {}
      state.charts.modalDaily = null;
    }
  }

  function renderCharts(periodStats) {
    const perfCanvas = document.getElementById('st-chart-performance');
    const attCanvas = document.getElementById('st-chart-attendance');
    const perfFallback = document.getElementById('st-chart-perf-fallback');
    const attFallback = document.getElementById('st-chart-att-fallback');

    destroyMainCharts();

    const ChartCtor = window.Chart;
    if (typeof ChartCtor !== 'function') {
      if (perfCanvas) perfCanvas.style.display = 'none';
      if (attCanvas) attCanvas.style.display = 'none';
      if (perfFallback) {
        perfFallback.style.display = 'block';
        perfFallback.innerHTML =
          '<div class="st-empty-chart">Sangat Baik: <strong>' + periodStats.badgeCounts.sangat_baik +
          '</strong> • Baik: <strong>' + periodStats.badgeCounts.baik +
          '</strong> • Cukup Baik: <strong>' + periodStats.badgeCounts.cukup_baik +
          '</strong> • Kurang Baik: <strong>' + periodStats.badgeCounts.kurang_baik + '</strong></div>';
      }
      if (attFallback) {
        attFallback.style.display = 'block';
        attFallback.innerHTML =
          '<div class="st-empty-chart">Hadir: <strong>' + periodStats.totals.hadir +
          '</strong> • Dinas Luar: <strong>' + periodStats.totals.dl +
          '</strong> • Sakit: <strong>' + periodStats.totals.sakit +
          '</strong> • Izin: <strong>' + periodStats.totals.izin + '</strong></div>';
      }
      return;
    }

    if (perfCanvas) {
      perfCanvas.style.display = 'block';
      if (perfFallback) perfFallback.style.display = 'none';
      state.charts.performance = new ChartCtor(perfCanvas.getContext('2d'), {
        type: 'bar',
        data: {
          labels: [
            'Sangat Baik (>40j)',
            'Baik (37,5–40j)',
            'Cukup Baik (35–37,4j)',
            'Kurang Baik (<35j)'
          ],
          datasets: [{
            label: 'Jumlah Guru',
            data: [
              periodStats.badgeCounts.sangat_baik,
              periodStats.badgeCounts.baik,
              periodStats.badgeCounts.cukup_baik,
              periodStats.badgeCounts.kurang_baik
            ],
            backgroundColor: ['#059669', '#2563eb', '#d97706', '#dc2626'],
            borderRadius: 8,
            maxBarThickness: 48
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: function (ctx) {
                  return ' ' + ctx.parsed.y + ' guru';
                }
              }
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              ticks: { precision: 0, color: '#475569' },
              grid: { color: '#f1f5f9' }
            },
            x: {
              ticks: { color: '#334155', font: { size: 11 } },
              grid: { display: false }
            }
          }
        }
      });
    }

    if (attCanvas) {
      attCanvas.style.display = 'block';
      if (attFallback) attFallback.style.display = 'none';
      state.charts.attendance = new ChartCtor(attCanvas.getContext('2d'), {
        type: 'doughnut',
        data: {
          labels: ['Hadir', 'Dinas Luar', 'Sakit', 'Izin'],
          datasets: [{
            data: [
              periodStats.totals.hadir,
              periodStats.totals.dl,
              periodStats.totals.sakit,
              periodStats.totals.izin
            ],
            backgroundColor: ['#16a34a', '#7c3aed', '#f59e0b', '#0284c7'],
            borderWidth: 2,
            borderColor: '#ffffff'
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '62%',
          plugins: {
            legend: {
              position: 'bottom',
              labels: { color: '#334155', boxWidth: 12, padding: 14, font: { size: 12 } }
            },
            tooltip: {
              callbacks: {
                label: function (ctx) {
                  return ' ' + ctx.label + ': ' + ctx.parsed + ' hari';
                }
              }
            }
          }
        }
      });
    }
  }

  function renderModalDailyChart(teacherObj, range) {
    const canvas = document.getElementById('st-modal-daily-chart');
    const fallbackBox = document.getElementById('st-modal-daily-fallback');
    destroyModalChart();

    const values = teacherObj.weeklyPatternHours;
    const ChartCtor = window.Chart;

    if (!canvas || typeof ChartCtor !== 'function') {
      if (canvas) canvas.style.display = 'none';
      if (fallbackBox) {
        fallbackBox.style.display = 'grid';
        fallbackBox.innerHTML = NAMA_HARI_SENIN_MINGGU.map(function (hari, i) {
          return (
            '<div class="st-mini-day">' +
              '<div class="st-mini-day-name">' + hari.slice(0, 3) + '</div>' +
              '<div class="st-mini-day-val">' + values[i].toFixed(1).replace('.', ',') + 'j</div>' +
            '</div>'
          );
        }).join('');
      }
      return;
    }

    canvas.style.display = 'block';
    if (fallbackBox) fallbackBox.style.display = 'none';

    const isSingleWeek = range.jumlahPekan <= 1.01;
    state.charts.modalDaily = new ChartCtor(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: NAMA_HARI_SENIN_MINGGU,
        datasets: [{
          label: isSingleWeek ? 'Jam Kerja Harian' : 'Rerata Jam / Hari',
          data: values,
          backgroundColor: values.map(function (v, idx) {
            if (idx >= 5) return v > 0 ? '#8b5cf6' : '#cbd5e1';
            return v >= 7.5 ? '#059669' : (v > 0 ? '#2563eb' : '#e2e8f0');
          }),
          borderRadius: 6,
          maxBarThickness: 34
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: function (ctx) {
                return ' ' + ctx.parsed.y.toFixed(1).replace('.', ',') + ' jam';
              }
            }
          }
        },
        scales: {
          y: {
            beginAtZero: true,
            suggestedMax: 9,
            ticks: {
              color: '#475569',
              callback: function (v) { return v + 'j'; }
            },
            grid: { color: '#f1f5f9' }
          },
          x: {
            ticks: { color: '#334155', font: { size: 11 } },
            grid: { display: false }
          }
        }
      }
    });
  }

  /* ==========================================================================
   * 9. STYLING TERISOLASI & RENDERING ANTARMUKA (#view-statistik)
   * ========================================================================== */

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .st-wrap { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #0f172a; padding: 16px; max-width: 1280px; margin: 0 auto; }
      .st-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 18px; }
      .st-header h2 { margin: 0; font-size: 1.38rem; font-weight: 700; color: #0f172a; }
      .st-header p { margin: 4px 0 0; font-size: 0.88rem; color: #475569; }
      .st-btn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 8px; font-size: 0.84rem; font-weight: 600; cursor: pointer; border: 1px solid #cbd5e1; background: #ffffff; color: #1e293b; transition: all 0.15s ease; }
      .st-btn:hover:not(:disabled) { background: #f8fafc; border-color: #94a3b8; }
      .st-btn:disabled { opacity: 0.6; cursor: not-allowed; }
      .st-btn-ai { background: linear-gradient(135deg, #2563eb, #4f46e5); border-color: #2563eb; color: #ffffff; }
      .st-btn-ai:hover:not(:disabled) { background: linear-gradient(135deg, #1d4ed8, #4338ca); }

      .st-section-card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 18px; margin-bottom: 18px; box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04); }
      .st-section-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 14px; }
      .st-section-title { margin: 0; font-size: 1.05rem; font-weight: 700; color: #0f172a; display: flex; align-items: center; gap: 8px; }
      .st-section-sub { font-size: 0.82rem; color: #64748b; }

      /* Leaderboard Podium */
      .st-lb-banner { background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); color: #ffffff; border-radius: 14px; padding: 18px; margin-bottom: 18px; }
      .st-lb-banner-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 14px; }
      .st-lb-banner-head h3 { margin: 0; font-size: 1.08rem; font-weight: 700; color: #f8fafc; }
      .st-lb-tag { font-size: 0.78rem; font-weight: 600; background: rgba(255, 255, 255, 0.14); color: #e2e8f0; padding: 4px 10px; border-radius: 999px; }
      .st-lb-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(255px, 1fr)); gap: 12px; }
      .st-lb-card { background: rgba(255, 255, 255, 0.07); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 12px; padding: 14px; backdrop-filter: blur(4px); }
      .st-lb-card-title { font-size: 0.86rem; font-weight: 700; color: #f1f5f9; margin-bottom: 10px; display: flex; align-items: center; gap: 6px; border-bottom: 1px solid rgba(255, 255, 255, 0.1); padding-bottom: 8px; }
      .st-lb-list { display: flex; flex-direction: column; gap: 8px; }
      .st-lb-item { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 9px; background: rgba(15, 23, 42, 0.55); border: 1px solid rgba(255, 255, 255, 0.08); cursor: pointer; transition: transform 0.14s ease, background 0.14s ease; }
      .st-lb-item:hover { background: rgba(37, 99, 235, 0.35); transform: translateY(-1px); }
      .st-medal { width: 26px; height: 26px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 0.78rem; font-weight: 800; flex-shrink: 0; }
      .st-medal-1 { background: linear-gradient(135deg, #fbbf24, #d97706); color: #1e293b; }
      .st-medal-2 { background: linear-gradient(135deg, #e2e8f0, #94a3b8); color: #0f172a; }
      .st-medal-3 { background: linear-gradient(135deg, #fdba74, #c2410c); color: #ffffff; }
      .st-lb-info { min-width: 0; flex: 1; }
      .st-lb-name { font-size: 0.85rem; font-weight: 600; color: #ffffff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .st-lb-metric { font-size: 0.76rem; color: #93c5fd; font-weight: 600; margin-top: 1px; }
      .st-lb-sub { font-size: 0.7rem; color: #cbd5e1; }
      .st-lb-empty { font-size: 0.8rem; color: #94a3b8; padding: 12px 4px; text-align: center; }

      /* Filter Periode */
      .st-period-tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
      .st-pill-btn { padding: 7px 14px; border-radius: 999px; border: 1px solid #cbd5e1; background: #f8fafc; color: #334155; font-size: 0.83rem; font-weight: 600; cursor: pointer; transition: all 0.15s; }
      .st-pill-btn.active { background: #0f172a; border-color: #0f172a; color: #ffffff; }
      .st-period-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 10px 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; margin-bottom: 14px; }
      .st-period-badge { font-size: 0.83rem; font-weight: 600; color: #1e40af; background: #eff6ff; border: 1px solid #bfdbfe; padding: 5px 10px; border-radius: 8px; }

      /* KPI Cards */
      .st-kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; }
      .st-kpi { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; }
      .st-kpi-label { font-size: 0.75rem; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.03em; }
      .st-kpi-val { font-size: 1.3rem; font-weight: 800; color: #0f172a; margin-top: 4px; }
      .st-kpi-sub { font-size: 0.77rem; color: #475569; margin-top: 2px; }

      /* Charts & AI Group */
      .st-charts-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 16px; margin-bottom: 16px; }
      .st-chart-box { border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; background: #ffffff; }
      .st-chart-box h4 { margin: 0 0 10px; font-size: 0.92rem; font-weight: 700; color: #1e293b; }
      .st-canvas-wrap { position: relative; height: 225px; width: 100%; }
      .st-empty-chart { padding: 24px 12px; text-align: center; color: #475569; font-size: 0.85rem; }

      .st-ai-panel { background: linear-gradient(135deg, #eff6ff 0%, #f5f3ff 100%); border: 1px solid #c7d2fe; border-radius: 12px; padding: 16px; }
      .st-ai-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
      .st-ai-title { font-size: 0.95rem; font-weight: 700; color: #1e3a8a; display: flex; align-items: center; gap: 7px; }
      .st-ai-body { font-size: 0.88rem; color: #1e293b; line-height: 1.6; }
      .st-ai-loading { display: flex; align-items: center; gap: 8px; color: #3730a3; font-weight: 500; font-size: 0.86rem; padding: 8px 0; }
      .st-spinner { width: 16px; height: 16px; border: 2px solid #93c5fd; border-top-color: #1d4ed8; border-radius: 50%; animation: stSpin 0.75s linear infinite; display: inline-block; }
      @keyframes stSpin { to { transform: rotate(360deg); } }

      /* Filter Kategori & Daftar Peringkat Guru */
      .st-filter-controls { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; margin-bottom: 12px; }
      .st-field { display: flex; flex-direction: column; gap: 5px; }
      .st-field label { font-size: 0.76rem; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 0.03em; }
      .st-input, .st-select { width: 100%; padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 0.88rem; color: #0f172a; background: #ffffff; box-sizing: border-box; }
      .st-input:focus, .st-select:focus { outline: none; border-color: #2563eb; box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12); }
      .st-rule-banner { padding: 9px 12px; background: #f8fafc; border-left: 3px solid #2563eb; border-radius: 6px; font-size: 0.81rem; color: #334155; margin-bottom: 14px; }

      .st-rank-list { display: flex; flex-direction: column; gap: 8px; }
      .st-rank-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 14px; border: 1px solid #e2e8f0; border-radius: 10px; background: #ffffff; cursor: pointer; transition: all 0.15s ease; }
      .st-rank-row:hover { border-color: #93c5fd; background: #f8fafc; transform: translateX(2px); }
      .st-rank-left { display: flex; align-items: center; gap: 12px; min-width: 220px; flex: 1; }
      .st-rank-num { width: 30px; height: 30px; border-radius: 8px; background: #f1f5f9; color: #334155; font-weight: 700; font-size: 0.84rem; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
      .st-rank-num.top1 { background: #fef3c7; color: #92400e; }
      .st-rank-num.top2 { background: #e2e8f0; color: #1e293b; }
      .st-rank-num.top3 { background: #ffedd5; color: #9a3412; }
      .st-teacher-name { font-weight: 700; font-size: 0.92rem; color: #0f172a; }
      .st-teacher-nip { font-size: 0.78rem; color: #64748b; margin-top: 2px; }
      .st-rank-right { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; justify-content: flex-end; }
      .st-metric-box { text-align: right; }
      .st-metric-main { font-size: 0.9rem; font-weight: 700; color: #0f172a; }
      .st-metric-main.good { color: #059669; }
      .st-metric-main.warn { color: #d97706; }
      .st-metric-main.danger { color: #dc2626; }
      .st-metric-main.primary { color: #2563eb; }
      .st-metric-main.muted { color: #64748b; }
      .st-metric-sub { font-size: 0.76rem; color: #64748b; margin-top: 1px; }

      .st-badge { display: inline-flex; align-items: center; gap: 5px; padding: 3px 10px; border-radius: 999px; font-size: 0.76rem; font-weight: 700; border: 1px solid transparent; white-space: nowrap; }
      .st-badge-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }

      /* Modal Analisis Individu */
      .st-modal-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.62); backdrop-filter: blur(3px); z-index: 9999; display: none; align-items: center; justify-content: center; padding: 16px; overflow-y: auto; }
      .st-modal-backdrop.open { display: flex; }
      .st-modal { background: #ffffff; border-radius: 16px; width: 100%; max-width: 760px; max-height: 90vh; overflow-y: auto; box-shadow: 0 20px 45px rgba(15, 23, 42, 0.28); border: 1px solid #e2e8f0; animation: stModalIn 0.18s ease-out; }
      @keyframes stModalIn { from { opacity: 0; transform: translateY(10px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
      .st-modal-header { padding: 18px 20px; border-bottom: 1px solid #e2e8f0; display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; position: sticky; top: 0; background: #ffffff; z-index: 2; }
      .st-modal-id { display: flex; align-items: center; gap: 12px; }
      .st-avatar { width: 46px; height: 46px; border-radius: 12px; background: linear-gradient(135deg, #1d4ed8, #4f46e5); color: #ffffff; font-weight: 800; font-size: 1.05rem; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
      .st-modal-close { width: 34px; height: 34px; border-radius: 8px; border: 1px solid #cbd5e1; background: #f8fafc; color: #334155; font-size: 1.2rem; line-height: 1; cursor: pointer; }
      .st-modal-close:hover { background: #e2e8f0; }
      .st-modal-body { padding: 18px 20px; }

      .st-progress-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; margin-bottom: 16px; }
      .st-progress-top { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; font-size: 0.85rem; margin-bottom: 8px; }
      .st-progress-track { height: 10px; background: #e2e8f0; border-radius: 999px; overflow: hidden; }
      .st-progress-fill { height: 100%; border-radius: 999px; transition: width 0.3s ease; }

      .st-modal-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-bottom: 16px; }
      .st-stat-tile { border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; background: #ffffff; }
      .st-stat-tile-lbl { font-size: 0.73rem; font-weight: 700; color: #64748b; text-transform: uppercase; }
      .st-stat-tile-val { font-size: 1.05rem; font-weight: 700; color: #0f172a; margin-top: 3px; }
      .st-stat-tile-sub { font-size: 0.74rem; color: #64748b; margin-top: 2px; }

      .st-mini-days { display: none; grid-template-columns: repeat(7, 1fr); gap: 6px; margin-top: 8px; }
      .st-mini-day { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 4px; text-align: center; }
      .st-mini-day-name { font-size: 0.74rem; font-weight: 700; color: #475569; }
      .st-mini-day-val { font-size: 0.86rem; font-weight: 700; color: #0f172a; margin-top: 3px; }
    `;
    document.head.appendChild(style);
  }

  function getContainer() {
    return document.getElementById(CONTAINER_ID);
  }

  function renderShell() {
    const container = getContainer();
    if (!container) return;

    container.innerHTML = `
      <div class="st-wrap">
        <div class="st-header">
          <div>
            <h2>Statistik &amp; Evaluasi Kinerja Guru</h2>
            <p id="st-header-sub">Standar minimal kinerja individu: 37,5 jam per minggu (Senin–Minggu)</p>
          </div>
          <div>
            <button type="button" class="st-btn" id="st-btn-refresh">&#8635; Muat Ulang Statistik</button>
          </div>
        </div>

        <!-- 1. LEADERBOARD PEKANAN (TOP 3 — PEKAN SEBELUMNYA) -->
        <section class="st-lb-banner" aria-label="Leaderboard Pekan Sebelumnya">
          <div class="st-lb-banner-head">
            <h3>&#11088; Leaderboard Pekanan — Top 3 Guru Terbaik</h3>
            <span class="st-lb-tag" id="st-lb-period-tag">Pekan Sebelumnya</span>
          </div>
          <div class="st-lb-grid" id="st-lb-grid"></div>
        </section>

        <!-- 2. FILTER PERIODE WAKTU & RINGKASAN KPI -->
        <section class="st-section-card">
          <div class="st-section-head">
            <h3 class="st-section-title">Periode Analisis Kinerja</h3>
            <span class="st-section-sub">Berlaku untuk grafik, analisis AI kelompok, dan peringkat kategori</span>
          </div>
          <div class="st-period-tabs" id="st-period-tabs">
            <button type="button" class="st-pill-btn" data-pmode="pekan_berjalan">Pekan Berjalan</button>
            <button type="button" class="st-pill-btn" data-pmode="mingguan">Mingguan</button>
            <button type="button" class="st-pill-btn" data-pmode="bulanan">Bulanan</button>
            <button type="button" class="st-pill-btn" data-pmode="tahunan">Tahunan</button>
          </div>
          <div class="st-period-bar" id="st-period-controls"></div>
          <div class="st-kpi-grid" id="st-kpi-grid"></div>
        </section>

        <!-- 3. VISUALISASI GRAFIK INTERAKTIF & ANALISIS AI KELOMPOK -->
        <section class="st-section-card">
          <div class="st-section-head">
            <h3 class="st-section-title">Visualisasi Kinerja &amp; Kehadiran Kelompok</h3>
            <span class="st-section-sub" id="st-chart-period-label">-</span>
          </div>
          <div class="st-charts-grid">
            <div class="st-chart-box">
              <h4>Distribusi Lencana Kinerja Mingguan (Standar 37,5 Jam)</h4>
              <div class="st-canvas-wrap">
                <canvas id="st-chart-performance"></canvas>
                <div id="st-chart-perf-fallback" style="display:none;"></div>
              </div>
            </div>
            <div class="st-chart-box">
              <h4>Komposisi Kehadiran Kelompok</h4>
              <div class="st-canvas-wrap">
                <canvas id="st-chart-attendance"></canvas>
                <div id="st-chart-att-fallback" style="display:none;"></div>
              </div>
            </div>
          </div>

          <div class="st-ai-panel">
            <div class="st-ai-head">
              <div class="st-ai-title">&#10024; Analisis AI Kelompok</div>
              <button type="button" class="st-btn st-btn-ai" id="st-btn-ai-group">&#8635; Perbarui Analisis AI</button>
            </div>
            <div class="st-ai-body" id="st-ai-group-body">Menyiapkan analisis kelompok...</div>
          </div>
        </section>

        <!-- 4. FILTER KATEGORI, SUBKATEGORI & DAFTAR PERINGKAT GURU -->
        <section class="st-section-card">
          <div class="st-section-head">
            <h3 class="st-section-title">Peringkat &amp; Rincian Metrik Guru</h3>
            <span class="st-section-sub">Klik nama guru untuk membuka Modal Analisis Individu &amp; Catatan AI</span>
          </div>

          <div class="st-filter-controls">
            <div class="st-field">
              <label for="st-search">Cari Guru (Nama / NIP)</label>
              <input type="text" id="st-search" class="st-input" placeholder="Ketik nama atau NIP guru..." autocomplete="off">
            </div>
            <div class="st-field">
              <label for="st-kategori">Kategori Analisis</label>
              <select id="st-kategori" class="st-select">
                <option value="durasi">1. Durasi Jam Kerja</option>
                <option value="kedatangan">2. Waktu Kedatangan (Patokan 07:40)</option>
                <option value="kepulangan">3. Waktu Kepulangan (Senin–Jumat)</option>
                <option value="kehadiran">4. Kehadiran</option>
              </select>
            </div>
            <div class="st-field">
              <label for="st-subkategori">Subkategori Urutan</label>
              <select id="st-subkategori" class="st-select"></select>
            </div>
          </div>

          <div class="st-rule-banner" id="st-category-rule"></div>
          <div class="st-rank-list" id="st-rank-list"></div>
        </section>

        <!-- 5. MODAL ANALISIS INDIVIDU LENGKAP + CATATAN AI -->
        <div class="st-modal-backdrop" id="st-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="st-modal-name">
          <div class="st-modal">
            <div class="st-modal-header">
              <div class="st-modal-id">
                <div class="st-avatar" id="st-modal-avatar">GR</div>
                <div>
                  <h3 id="st-modal-name" style="margin:0;font-size:1.1rem;font-weight:700;color:#0f172a;">-</h3>
                  <div id="st-modal-nip" style="font-size:0.8rem;color:#64748b;margin-top:2px;">NIP. -</div>
                  <div id="st-modal-badges" style="margin-top:6px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;"></div>
                </div>
              </div>
              <button type="button" class="st-modal-close" id="st-modal-close" title="Tutup">&times;</button>
            </div>

            <div class="st-modal-body">
              <div class="st-progress-card">
                <div class="st-progress-top">
                  <span style="font-weight:700;color:#1e293b;">Capaian Standar Jam Kerja Mingguan (37,5 Jam)</span>
                  <span id="st-modal-std-text" style="font-weight:700;color:#1d4ed8;">-</span>
                </div>
                <div class="st-progress-track">
                  <div class="st-progress-fill" id="st-modal-std-bar" style="width:0%;background:#2563eb;"></div>
                </div>
              </div>

              <div class="st-chart-box" style="margin-bottom:16px;">
                <h4 id="st-modal-chart-title">Ringkasan Jam Kerja Harian (Senin–Minggu)</h4>
                <div class="st-canvas-wrap" style="height:175px;">
                  <canvas id="st-modal-daily-chart"></canvas>
                  <div class="st-mini-days" id="st-modal-daily-fallback"></div>
                </div>
              </div>

              <div class="st-modal-grid" id="st-modal-stats-grid"></div>

              <div class="st-ai-panel">
                <div class="st-ai-head">
                  <div class="st-ai-title">&#10024; Catatan Evaluasi AI Personal</div>
                  <button type="button" class="st-btn st-btn-ai" id="st-modal-ai-refresh">&#8635; Perbarui Catatan AI</button>
                </div>
                <div class="st-ai-body" id="st-modal-ai-body">Memuat evaluasi personal...</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    populateSubcategoryOptions();
    bindStaticEvents();
    state.shellRendered = true;
  }

  function populateSubcategoryOptions() {
    const container = getContainer();
    if (!container) return;
    const subSel = container.querySelector('#st-subkategori');
    if (!subSel) return;

    const cfg = KATEGORI_CONFIG[state.kategori] || KATEGORI_CONFIG.durasi;
    const validIds = cfg.subs.map(function (s) { return s.id; });
    if (validIds.indexOf(state.subkategori) === -1) {
      state.subkategori = cfg.subs[0].id;
    }

    subSel.innerHTML = cfg.subs.map(function (s) {
      return '<option value="' + s.id + '"' + (s.id === state.subkategori ? ' selected' : '') + '>' + escapeHtml(s.label) + '</option>';
    }).join('');
  }

  function bindStaticEvents() {
    const container = getContainer();
    if (!container) return;

    // Tombol refresh global
    const btnRefresh = container.querySelector('#st-btn-refresh');
    if (btnRefresh) {
      btnRefresh.addEventListener('click', function () {
        refreshAll(true);
        showToast('Data statistik diperbarui.', 'info');
      });
    }

    // Tab Periode
    const periodTabs = container.querySelector('#st-period-tabs');
    if (periodTabs) {
      periodTabs.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-pmode]');
        if (!btn) return;
        state.periodMode = btn.getAttribute('data-pmode');
        renderPeriodControls();
        refreshPeriodView(true);
      });
    }

    // Pencarian Guru
    const searchInput = container.querySelector('#st-search');
    if (searchInput) {
      searchInput.value = state.search;
      searchInput.addEventListener('input', function (e) {
        state.search = e.target.value;
        renderRankedTeacherList();
      });
    }

    // Kategori & Subkategori
    const katSel = container.querySelector('#st-kategori');
    if (katSel) {
      katSel.value = state.kategori;
      katSel.addEventListener('change', function (e) {
        state.kategori = e.target.value;
        populateSubcategoryOptions();
        renderRankedTeacherList();
      });
    }

    const subSel = container.querySelector('#st-subkategori');
    if (subSel) {
      subSel.addEventListener('change', function (e) {
        state.subkategori = e.target.value;
        renderRankedTeacherList();
      });
    }

    // Tombol Perbarui Analisis AI Kelompok
    const btnAiGroup = container.querySelector('#st-btn-ai-group');
    if (btnAiGroup) {
      btnAiGroup.addEventListener('click', function () {
        requestGroupAIAnalysis(true);
      });
    }

    // Tutup Modal
    const backdrop = container.querySelector('#st-modal-backdrop');
    const closeBtn = container.querySelector('#st-modal-close');
    if (closeBtn) closeBtn.addEventListener('click', closeIndividualModal);
    if (backdrop) {
      backdrop.addEventListener('click', function (e) {
        if (e.target === backdrop) closeIndividualModal();
      });
    }

    // Refresh AI Personal di dalam Modal
    const modalAiBtn = container.querySelector('#st-modal-ai-refresh');
    if (modalAiBtn) {
      modalAiBtn.addEventListener('click', function () {
        if (!state.modalState.open || !state.modalState.teacherId) return;
        const sourceStats = state.modalState.sourceMode === 'prev_week'
          ? state.lastPrevWeekStats
          : state.lastPeriodStats;
        if (!sourceStats) return;
        const found = sourceStats.teachers.find(function (t) { return t.id === state.modalState.teacherId; });
        if (found) {
          requestIndividualAIAnalysis(found, sourceStats.range, true);
        }
      });
    }
  }

  function renderPeriodControls() {
    const container = getContainer();
    if (!container) return;

    container.querySelectorAll('#st-period-tabs [data-pmode]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-pmode') === state.periodMode);
    });

    const bar = container.querySelector('#st-period-controls');
    if (!bar) return;

    const nowYear = getWIBParts(new Date()).year;
    const yearOptions = [];
    for (let y = nowYear + 1; y >= nowYear - 6; y--) {
      yearOptions.push('<option value="' + y + '"' + (y === state.tahun ? ' selected' : '') + '>' + y + '</option>');
    }

    if (state.periodMode === 'pekan_berjalan') {
      const wk = getMondaySundayRange(getTodayWIBStr());
      bar.innerHTML =
        '<span class="st-period-badge">Pekan Berjalan (Pekan ' + wk.isoWeek + '): ' +
        escapeHtml(formatTanggalIndo(wk.start, true)) + ' &ndash; ' + escapeHtml(formatTanggalIndo(wk.end, true)) + '</span>';
    } else if (state.periodMode === 'mingguan') {
      const wk = getMondaySundayRange(state.weekAnchorDate || getTodayWIBStr());
      bar.innerHTML = `
        <button type="button" class="st-btn" id="st-wk-prev">&lsaquo; Pekan Lalu</button>
        <input type="date" id="st-wk-date" class="st-input" style="width:auto;" value="${escapeHtml(wk.start)}">
        <button type="button" class="st-btn" id="st-wk-next">Pekan Berikut &rsaquo;</button>
        <span class="st-period-badge">Pekan ${wk.isoWeek}: ${escapeHtml(formatTanggalIndo(wk.start))} &ndash; ${escapeHtml(formatTanggalIndo(wk.end))}</span>
      `;
      bar.querySelector('#st-wk-prev').addEventListener('click', function () {
        state.weekAnchorDate = addDaysYMD(wk.start, -7);
        renderPeriodControls();
        refreshPeriodView(true);
      });
      bar.querySelector('#st-wk-next').addEventListener('click', function () {
        state.weekAnchorDate = addDaysYMD(wk.start, 7);
        renderPeriodControls();
        refreshPeriodView(true);
      });
      bar.querySelector('#st-wk-date').addEventListener('change', function (e) {
        if (e.target.value) {
          state.weekAnchorDate = e.target.value;
          renderPeriodControls();
          refreshPeriodView(true);
        }
      });
    } else if (state.periodMode === 'bulanan') {
      const monthOpts = NAMA_BULAN.map(function (nama, idx) {
        return '<option value="' + idx + '"' + (idx === state.bulan ? ' selected' : '') + '>' + nama + '</option>';
      }).join('');
      bar.innerHTML = `
        <label for="st-sel-bulan" style="font-size:0.83rem;font-weight:600;color:#334155;">Bulan:</label>
        <select id="st-sel-bulan" class="st-select" style="width:auto;min-width:140px;">${monthOpts}</select>
        <label for="st-sel-tahun" style="font-size:0.83rem;font-weight:600;color:#334155;">Tahun:</label>
        <select id="st-sel-tahun" class="st-select" style="width:auto;min-width:96px;">${yearOptions.join('')}</select>
        <span class="st-period-badge">${escapeHtml(NAMA_BULAN[state.bulan] + ' ' + state.tahun)}</span>
      `;
      bar.querySelector('#st-sel-bulan').addEventListener('change', function (e) {
        state.bulan = parseInt(e.target.value, 10);
        renderPeriodControls();
        refreshPeriodView(true);
      });
      bar.querySelector('#st-sel-tahun').addEventListener('change', function (e) {
        state.tahun = parseInt(e.target.value, 10);
        renderPeriodControls();
        refreshPeriodView(true);
      });
    } else {
      bar.innerHTML = `
        <label for="st-sel-tahun-only" style="font-size:0.83rem;font-weight:600;color:#334155;">Tahun:</label>
        <select id="st-sel-tahun-only" class="st-select" style="width:auto;min-width:110px;">${yearOptions.join('')}</select>
        <span class="st-period-badge">Tahun ${state.tahun} (01 Jan &ndash; 31 Des ${state.tahun})</span>
      `;
      bar.querySelector('#st-sel-tahun-only').addEventListener('change', function (e) {
        state.tahun = parseInt(e.target.value, 10);
        renderPeriodControls();
        refreshPeriodView(true);
      });
    }
  }

  function renderLeaderboardSection(prevWeekStats) {
    const container = getContainer();
    if (!container) return;

    const tagEl = container.querySelector('#st-lb-period-tag');
    if (tagEl) {
      tagEl.textContent = 'Pekan Sebelumnya (Pekan ' + prevWeekStats.range.isoWeek + ': ' + prevWeekStats.range.subLabel + ')';
    }

    const gridEl = container.querySelector('#st-lb-grid');
    if (!gridEl) return;

    const categories = buildWeeklyLeaderboardData(prevWeekStats);
    gridEl.innerHTML = categories.map(function (cat) {
      const itemsHtml = cat.items.length
        ? cat.items.map(function (item, idx) {
            const rank = idx + 1;
            return `
              <div class="st-lb-item" data-lb-teacher="${escapeHtml(item.teacher.id)}" title="Klik untuk melihat analisis ${escapeHtml(item.teacher.nama)}">
                <span class="st-medal st-medal-${rank}">#${rank}</span>
                <div class="st-lb-info">
                  <div class="st-lb-name">${escapeHtml(item.teacher.nama)}</div>
                  <div class="st-lb-metric">${escapeHtml(item.metricMain)}</div>
                  <div class="st-lb-sub">${escapeHtml(item.metricSub)}</div>
                </div>
              </div>
            `;
          }).join('')
        : '<div class="st-lb-empty">Belum ada data pada pekan sebelumnya.</div>';

      return `
        <div class="st-lb-card">
          <div class="st-lb-card-title"><span>${cat.icon}</span> ${escapeHtml(cat.title)}</div>
          <div class="st-lb-list">${itemsHtml}</div>
        </div>
      `;
    }).join('');

    gridEl.querySelectorAll('[data-lb-teacher]').forEach(function (el) {
      el.addEventListener('click', function () {
        const tid = el.getAttribute('data-lb-teacher');
        openIndividualModal(tid, 'prev_week');
      });
    });
  }

  function renderGroupAIPanel(text, isLoading) {
    const bodyEl = document.getElementById('st-ai-group-body');
    const btnEl = document.getElementById('st-btn-ai-group');
    if (!bodyEl) return;

    if (btnEl) btnEl.disabled = !!isLoading;

    if (isLoading) {
      bodyEl.innerHTML = '<div class="st-ai-loading"><span class="st-spinner"></span> Menganalisis data kinerja dan kehadiran kelompok...</div>';
    } else {
      bodyEl.innerHTML = formatAITextToHtml(text);
    }
  }

  function renderRankedTeacherList() {
    const container = getContainer();
    if (!container || !state.lastPeriodStats) return;

    const ruleEl = container.querySelector('#st-category-rule');
    const cfg = KATEGORI_CONFIG[state.kategori] || KATEGORI_CONFIG.durasi;
    if (ruleEl) ruleEl.textContent = cfg.ruleNote;

    const listEl = container.querySelector('#st-rank-list');
    if (!listEl) return;

    const ranked = getRankedTeachers(state.lastPeriodStats);
    if (!ranked.length) {
      listEl.innerHTML = '<div class="st-empty-chart">Tidak ada guru yang cocok dengan kata kunci pencarian.</div>';
      return;
    }

    listEl.innerHTML = ranked.map(function (entry, idx) {
      const t = entry.teacher;
      const rank = idx + 1;
      const topClass = rank === 1 ? ' top1' : (rank === 2 ? ' top2' : (rank === 3 ? ' top3' : ''));
      return `
        <div class="st-rank-row" data-rank-teacher="${escapeHtml(t.id)}">
          <div class="st-rank-left">
            <span class="st-rank-num${topClass}">${rank}</span>
            <div>
              <div class="st-teacher-name">${escapeHtml(t.nama)}</div>
              <div class="st-teacher-nip">NIP. ${escapeHtml(t.nip)}</div>
            </div>
          </div>
          <div class="st-rank-right">
            <div class="st-metric-box">
              <div class="st-metric-main ${entry.metric.tone}">${escapeHtml(entry.metric.primary)}</div>
              <div class="st-metric-sub">${escapeHtml(entry.metric.secondary)}</div>
            </div>
            <div>
              ${renderBadgeHtml(t.badge, formatJamDesimal(t.avgWeeklyMinutes) + '/mgg')}
            </div>
          </div>
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('[data-rank-teacher]').forEach(function (row) {
      row.addEventListener('click', function () {
        const tid = row.getAttribute('data-rank-teacher');
        openIndividualModal(tid, 'period');
      });
    });
  }

  function refreshPeriodView(triggerAI) {
    const container = getContainer();
    if (!container) return;

    const range = getSelectedPeriodRange();
    const periodStats = computeStatsForRange(range);
    state.lastPeriodStats = periodStats;

    const chartLbl = container.querySelector('#st-chart-period-label');
    if (chartLbl) chartLbl.textContent = range.fullTitle;

    // Update KPI Ringkasan Kelompok
    const kpiGrid = container.querySelector('#st-kpi-grid');
    if (kpiGrid) {
      const totalGuru = periodStats.teachers.length;
      const memenuhi = periodStats.badgeCounts.sangat_baik + periodStats.badgeCounts.baik;
      const persenMemenuhi = totalGuru > 0 ? Math.round((memenuhi / totalGuru) * 100) : 0;
      const avgWeeklyMenitGroup = totalGuru > 0
        ? (periodStats.totals.totalMenitKerja / range.jumlahPekan) / totalGuru
        : 0;

      kpiGrid.innerHTML = `
        <div class="st-kpi">
          <div class="st-kpi-label">Memenuhi Standar (&ge; 37,5j)</div>
          <div class="st-kpi-val" style="color:#059669;">${memenuhi} / ${totalGuru} Guru</div>
          <div class="st-kpi-sub">${persenMemenuhi}% mencapai target mingguan</div>
        </div>
        <div class="st-kpi">
          <div class="st-kpi-label">Rerata Jam Kerja / Pekan</div>
          <div class="st-kpi-val" style="color:#1d4ed8;">${escapeHtml(formatJamDesimal(avgWeeklyMenitGroup))}</div>
          <div class="st-kpi-sub">Total: ${escapeHtml(formatDurasiJamMenit(periodStats.totals.totalMenitKerja))}</div>
        </div>
        <div class="st-kpi">
          <div class="st-kpi-label">Predikat Sangat Baik (&gt;40j)</div>
          <div class="st-kpi-val" style="color:#059669;">${periodStats.badgeCounts.sangat_baik} Guru</div>
          <div class="st-kpi-sub">Baik: ${periodStats.badgeCounts.baik} • Cukup: ${periodStats.badgeCounts.cukup_baik} • Kurang: ${periodStats.badgeCounts.kurang_baik}</div>
        </div>
        <div class="st-kpi">
          <div class="st-kpi-label">Total Kehadiran Aktif</div>
          <div class="st-kpi-val">${periodStats.totals.hadir + periodStats.totals.dl} Hari</div>
          <div class="st-kpi-sub">${periodStats.totals.hadir} Hadir, ${periodStats.totals.dl} DL, ${periodStats.totals.sakit} Sakit, ${periodStats.totals.izin} Izin</div>
        </div>
      `;
    }

    renderCharts(periodStats);
    renderRankedTeacherList();

    if (triggerAI) {
      requestGroupAIAnalysis(false);
    }
  }

  function refreshAll(triggerAI) {
    const prevWeekStats = computeStatsForRange(getPreviousWeekRange());
    state.lastPrevWeekStats = prevWeekStats;
    renderLeaderboardSection(prevWeekStats);
    refreshPeriodView(triggerAI);
  }

  /* ==========================================================================
   * 10. MODAL ANALISIS INDIVIDU + CATATAN AI PERSONAL
   * ========================================================================== */

  function openIndividualModal(teacherId, sourceMode) {
    const sourceStats = sourceMode === 'prev_week'
      ? state.lastPrevWeekStats
      : state.lastPeriodStats;
    if (!sourceStats) return;

    const teacherObj = sourceStats.teachers.find(function (t) { return t.id === teacherId; });
    if (!teacherObj) return;

    state.modalState = {
      open: true,
      teacherId: teacherObj.id,
      sourceMode: sourceMode
    };

    const backdrop = document.getElementById('st-modal-backdrop');
    if (!backdrop) return;

    document.getElementById('st-modal-avatar').textContent = getInitials(teacherObj.nama);
    document.getElementById('st-modal-name').textContent = teacherObj.nama;
    document.getElementById('st-modal-nip').textContent = 'NIP. ' + teacherObj.nip + (teacherObj.jabatan ? ' • ' + teacherObj.jabatan : '');

    const badgesEl = document.getElementById('st-modal-badges');
    badgesEl.innerHTML =
      renderBadgeHtml(teacherObj.badge) +
      '<span class="st-period-badge">' + escapeHtml(sourceStats.range.fullTitle) + '</span>';

    // Capaian standar mingguan (37,5 jam)
    const weeklyHours = teacherObj.avgWeeklyMinutes / 60;
    const pct = Math.min(100, Math.round((weeklyHours / STANDAR_JAM_MINGGU) * 100));
    document.getElementById('st-modal-std-text').textContent =
      formatJamDesimal(teacherObj.avgWeeklyMinutes) + ' / 37,5 jam per minggu (' + pct + '%)';

    const barEl = document.getElementById('st-modal-std-bar');
    barEl.style.width = pct + '%';
    barEl.style.background = teacherObj.badge.color;

    // Judul & Grafik Harian Senin-Minggu
    const isSingleWeek = sourceStats.range.jumlahPekan <= 1.01;
    document.getElementById('st-modal-chart-title').textContent = isSingleWeek
      ? 'Grafik Jam Kerja Harian (Senin–Minggu)'
      : 'Pola Rata-rata Jam Kerja per Hari (Senin–Minggu)';
    renderModalDailyChart(teacherObj, sourceStats.range);

    // Statistik Rinci Individu
    const gridEl = document.getElementById('st-modal-stats-grid');
    gridEl.innerHTML = `
      <div class="st-stat-tile">
        <div class="st-stat-tile-lbl">Total Jam Kerja</div>
        <div class="st-stat-tile-val">${escapeHtml(formatDurasiJamMenit(teacherObj.totalMenitKerja))}</div>
        <div class="st-stat-tile-sub">Rerata ${escapeHtml(formatJamDesimal(teacherObj.avgWeeklyMinutes))}/pekan</div>
      </div>
      <div class="st-stat-tile">
        <div class="st-stat-tile-lbl">Kehadiran Aktif</div>
        <div class="st-stat-tile-val">${teacherObj.totalKehadiranAktif} Hari</div>
        <div class="st-stat-tile-sub">${teacherObj.hadir} Hadir • ${teacherObj.dl} Dinas Luar</div>
      </div>
      <div class="st-stat-tile">
        <div class="st-stat-tile-lbl">Sakit &amp; Izin</div>
        <div class="st-stat-tile-val">${teacherObj.sakit} / ${teacherObj.izin} Hari</div>
        <div class="st-stat-tile-sub">Total ${teacherObj.totalKetidakhadiran} ketidakhadiran</div>
      </div>
      <div class="st-stat-tile">
        <div class="st-stat-tile-lbl">Kedatangan (07:40)</div>
        <div class="st-stat-tile-val">${escapeHtml(formatClock(teacherObj.avgArrivalClock))} WIB</div>
        <div class="st-stat-tile-sub">Awal: ${Math.round(teacherObj.avgEarlyInMins)}m • Telat: ${teacherObj.lateInDaysCount}x</div>
      </div>
      <div class="st-stat-tile">
        <div class="st-stat-tile-lbl">Kepulangan (Sen–Jum)</div>
        <div class="st-stat-tile-val">${escapeHtml(formatClock(teacherObj.avgWeekdayOutClock))} WIB</div>
        <div class="st-stat-tile-sub">Awal: ${Math.round(teacherObj.avgEarlyOutMins)}m • Akhir: +${Math.round(teacherObj.avgLateOutMins)}m</div>
      </div>
    `;

    backdrop.classList.add('open');
    document.body.style.overflow = 'hidden';

    // Muat Catatan Evaluasi AI Personal secara otomatis
    requestIndividualAIAnalysis(teacherObj, sourceStats.range, false);
  }

  function closeIndividualModal() {
    state.modalState.open = false;
    state.modalState.teacherId = null;
    destroyModalChart();
    const backdrop = document.getElementById('st-modal-backdrop');
    if (backdrop) backdrop.classList.remove('open');
    document.body.style.overflow = '';
  }

  /* ==========================================================================
   * 11. LIFECYCLE MODUL (init, onShow, onHide) & REGISTRASI
   * ========================================================================== */

  function initDefaultState() {
    const now = getWIBParts(new Date());
    state.tahun = now.year;
    state.bulan = now.month - 1;
    state.weekAnchorDate = now.dateStr;
  }

  function onKeyDown(e) {
    if (e.key === 'Escape' && state.modalState.open) {
      closeIndividualModal();
    }
  }

  function init() {
    if (state.initialized) return;
    injectStyles();
    initDefaultState();
    renderShell();
    renderPeriodControls();
    refreshAll(false);
    document.addEventListener('keydown', onKeyDown);
    state.initialized = true;
  }

  function onShow() {
    state.visible = true;
    if (!state.initialized) {
      init();
      requestGroupAIAnalysis(false);
      return;
    }
    if (!state.shellRendered || !document.querySelector('#view-statistik .st-wrap')) {
      renderShell();
      renderPeriodControls();
    }
    refreshAll(true);
  }

  function onHide() {
    state.visible = false;
    closeIndividualModal();
    destroyMainCharts();
  }

  // Registrasi modul ke inti aplikasi
  if (window.App && typeof window.App.registerModule === 'function') {
    window.App.registerModule(MODULE_ID, {
      init: init,
      onShow: onShow,
      onHide: onHide
    });
  } else {
    console.error('[mod-statistik] App.registerModule tidak ditemukan. Pastikan js/app.js dimuat lebih dulu.');
  }
})();