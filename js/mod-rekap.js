/* ============================================================================
 * MODUL REKAP & LAPORAN KEHADIRAN GURU — SMP N 1 MEKARJAYA
 * File       : js/mod-rekap.js
 * Registrasi : App.registerModule('rekap', { init, onShow, onHide })
 * Target DOM : #view-rekap
 * ============================================================================ */

(function () {
  'use strict';

  const MODULE_ID = 'rekap';
  const CONTAINER_ID = 'view-rekap';
  const STYLE_ID = 'mod-rekap-styles';

  // Konstanta aturan jam kerja (dalam menit sejak 00:00)
  const FALLBACK_DATANG_MENIT = 10 * 60 + 20; // 10:20
  const FALLBACK_PULANG_MENIT = 13 * 60 + 10; // 13:10

  // Data resmi Kop Surat & Tanda Tangan
  const KOP_SURAT = {
    baris1: 'PEMERINTAH KABUPATEN PANDEGLANG',
    baris2: 'DINAS PENDIDIKAN, KEPEMUDAAN DAN OLAHRAGA',
    baris3: 'SMP N 1 MEKARJAYA',
    baris4: 'Jln.Cibiuk KM.01 Desa Medong, Kec.Mekarjaya – Kab. Pandeglang ( 42252 )',
    defaultLogoPemkab: 'assets/logo-pemkab.png',
    defaultLogoSekolah: 'assets/logo-sekolah.png'
  };

  const TANDA_TANGAN = {
    kiri: {
      pengantar: 'Mengetahui,',
      jabatan: 'Kepala Sekolah,',
      nama: 'R. Dudi Romdiansah, M.Pd',
      nip: 'NIP. 19701102 199702 1 001'
    },
    kanan: {
      kota: 'Mekarjaya',
      jabatan: 'Wakasek Kurikulum,',
      nama: 'Yana Fakhriyana, S.Pd',
      nip: 'NIP. 19760904 200801 1 007'
    }
  };

  const NAMA_BULAN = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const NAMA_HARI = [
    'Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'
  ];

  // State internal modul
  const state = {
    initialized: false,
    shellRendered: false,
    mode: 'bulanan', // 'mingguan' | 'bulanan' | 'tahunan' | 'custom'
    weekAnchorDate: '', // YYYY-MM-DD (otomatis diselaraskan ke Senin-Minggu)
    bulan: 0, // 0..11
    tahun: 2026,
    customStart: '',
    customEnd: '',
    search: '',
    kategori: 'Semua', // 'Semua' | 'Hadir' | 'Sakit' | 'Izin' | 'Dinas Luar'
    sortBy: 'nama_asc', // 'nama_asc' | 'hadir_desc' | 'jam_desc' | 'absen_desc'
    activeTab: 'rekap', // 'rekap' | 'detail'
    detailGroupBy: 'tanggal', // 'tanggal' | 'kategori'
    exporting: false,
    lastComputed: null
  };

  /* ==========================================================================
   * 1. UTILITAS WAKTU (WIB / Asia/Jakarta) & FORMATTER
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
        month: parseInt(parts.month, 10), // 1..12
        day: parseInt(parts.day, 10),
        hour: parseInt(parts.hour, 10) % 24,
        minute: parseInt(parts.minute, 10),
        dateStr: parts.year + '-' + parts.month + '-' + parts.day
      };
    } catch (e) {
      // Fallback manual UTC+7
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

  function getMondaySundayRange(anchorYMD) {
    const d = parseYMD(anchorYMD) || parseYMD(getTodayWIBStr());
    const dayOfWeek = d.getUTCDay(); // 0=Minggu, 1=Senin..6=Sabtu
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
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

  function getISOWeekNumber(utcDate) {
    const d = new Date(Date.UTC(utcDate.getUTCFullYear(), utcDate.getUTCMonth(), utcDate.getUTCDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  }

  function formatTanggalIndo(ymd, withDayName) {
    const d = parseYMD(ymd);
    if (!d) return ymd || '-';
    const day = String(d.getUTCDate()).padStart(2, '0');
    const bulan = NAMA_BULAN[d.getUTCMonth()];
    const tahun = d.getUTCFullYear();
    const base = day + ' ' + bulan + ' ' + tahun;
    if (withDayName) {
      return NAMA_HARI[d.getUTCDay()] + ', ' + base;
    }
    return base;
  }

  function formatTanggalCetakWIB() {
    const p = getWIBParts(new Date());
    return String(p.day).padStart(2, '0') + ' ' + NAMA_BULAN[p.month - 1] + ' ' + p.year;
  }

  function getSelectedDateRange() {
    let start = '';
    let end = '';
    let label = '';
    let subLabel = '';

    if (state.mode === 'mingguan') {
      const wk = getMondaySundayRange(state.weekAnchorDate);
      start = wk.start;
      end = wk.end;
      label = 'Mingguan (Pekan ' + wk.isoWeek + ')';
      subLabel = formatTanggalIndo(start, true) + ' s.d. ' + formatTanggalIndo(end, true);
    } else if (state.mode === 'bulanan') {
      const y = state.tahun;
      const m = state.bulan; // 0..11
      const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      start = y + '-' + String(m + 1).padStart(2, '0') + '-01';
      end = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(lastDay).padStart(2, '0');
      label = 'Bulanan — ' + NAMA_BULAN[m] + ' ' + y;
      subLabel = formatTanggalIndo(start) + ' s.d. ' + formatTanggalIndo(end);
    } else if (state.mode === 'tahunan') {
      const y = state.tahun;
      start = y + '-01-01';
      end = y + '-12-31';
      label = 'Tahunan — Tahun ' + y;
      subLabel = '01 Januari ' + y + ' s.d. 31 Desember ' + y;
    } else {
      start = state.customStart || getTodayWIBStr();
      end = state.customEnd || start;
      if (start > end) {
        const tmp = start;
        start = end;
        end = tmp;
      }
      label = 'Rentang Tanggal Custom';
      subLabel = formatTanggalIndo(start) + ' s.d. ' + formatTanggalIndo(end);
    }

    const dStart = parseYMD(start);
    const dEnd = parseYMD(end);
    const totalHari = dStart && dEnd
      ? Math.max(1, Math.floor((dEnd.getTime() - dStart.getTime()) / 86400000) + 1)
      : 1;
    const jumlahPekan = Math.max(1, totalHari / 7);

    return {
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

    // Format ISO datetime
    if (/^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}/.test(str)) {
      const parsedDate = new Date(str);
      if (!isNaN(parsedDate.getTime()) && (str.includes('Z') || /[+-]\d{2}:?\d{2}$/.test(str))) {
        const p = getWIBParts(parsedDate);
        return p.hour * 60 + p.minute;
      }
      const tm = str.match(/[T\s](\d{1,2}):(\d{2})/);
      if (tm) return parseInt(tm[1], 10) * 60 + parseInt(tm[2], 10);
    }

    // Format HH:mm, HH:mm:ss, HH.mm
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

  function formatMinutesToClock(menit) {
    if (menit === null || menit === undefined || isNaN(menit)) return '-';
    const h = Math.floor(menit / 60);
    const m = Math.round(menit % 60);
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  }

  function formatDurasi(totalMenit) {
    const mins = Math.max(0, Math.round(totalMenit || 0));
    const jam = Math.floor(mins / 60);
    const sisa = mins % 60;
    if (jam === 0 && sisa === 0) return '0 jam';
    if (sisa === 0) return jam + ' jam';
    if (jam === 0) return sisa + ' mnt';
    return jam + ' jam ' + sisa + ' mnt';
  }

  function formatDurasiRingkas(totalMenit) {
    const mins = Math.max(0, Math.round(totalMenit || 0));
    const jam = Math.floor(mins / 60);
    const sisa = mins % 60;
    if (jam === 0 && sisa === 0) return '0 jam';
    if (sisa === 0) return jam + ' jam';
    return jam + 'j ' + sisa + 'm';
  }

  function formatRataPekan(menitPerPekan) {
    const jamDesimal = Math.max(0, (menitPerPekan || 0) / 60);
    if (jamDesimal === 0) return '0 jam';
    return jamDesimal.toFixed(1).replace('.', ',') + ' jam';
  }

  function escapeHtml(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg, type) {
    if (window.App && typeof window.App.toast === 'function') {
      window.App.toast(msg, type);
    } else if (window.App && typeof window.App.showToast === 'function') {
      window.App.showToast(msg, type);
    } else if (window.App && typeof window.App.notify === 'function') {
      window.App.notify(msg, type);
    } else {
      console.log('[mod-rekap]', msg);
    }
  }

  /* ==========================================================================
   * 2. ADAPTOR DATA & NORMALISASI (KOMPATIBEL DENGAN BERBAGAI SKEMA APP.STATE)
   * ========================================================================== */

  function getAppConfig() {
    return (window.App && window.App.state && window.App.state.config) ? window.App.state.config : {};
  }

  function getLogoSources() {
    const cfg = getAppConfig();
    return {
      pemkabPrimary: cfg.logo_pemkab || '',
      pemkabFallback: KOP_SURAT.defaultLogoPemkab,
      sekolahPrimary: cfg.logo_sekolah || '',
      sekolahFallback: KOP_SURAT.defaultLogoSekolah
    };
  }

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
    const combined = [rawKat, rawStatus, rawTipe]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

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
   * 3. MESIN PERHITUNGAN KEHADIRAN & DURASI JAM KERJA
   * ========================================================================== */

  function computeDurationForSession(inMin, outMin, tanggalYMD, todayWIB) {
    const hasIn = inMin !== null && inMin !== undefined;
    const hasOut = outMin !== null && outMin !== undefined;

    if (hasIn && hasOut) {
      return {
        durasiMenit: Math.max(0, outMin - inMin),
        effectiveIn: inMin,
        effectiveOut: outMin,
        noteIn: '',
        noteOut: '',
        statusLabel: 'Lengkap'
      };
    }

    // Lupa presensi datang (hanya ada pulang) -> datang diasumsikan 10:20
    if (!hasIn && hasOut) {
      const dur = Math.max(0, outMin - FALLBACK_DATANG_MENIT);
      return {
        durasiMenit: dur,
        effectiveIn: FALLBACK_DATANG_MENIT,
        effectiveOut: outMin,
        noteIn: 'Est. 10:20 (Lupa Datang)',
        noteOut: '',
        statusLabel: dur === 0 ? 'Lupa Datang (Anti-minus 0j)' : 'Lupa Datang (Est. 10:20)'
      };
    }

    // Lupa presensi pulang (hanya ada datang hingga berganti hari) -> pulang diasumsikan 13:10
    if (hasIn && !hasOut) {
      const sudahBergantiHari = tanggalYMD < todayWIB;
      if (sudahBergantiHari) {
        // Pengaman anti-minus: jika datang > 13:10 dan lupa pulang, durasi 0 jam
        const dur = inMin > FALLBACK_PULANG_MENIT ? 0 : Math.max(0, FALLBACK_PULANG_MENIT - inMin);
        return {
          durasiMenit: dur,
          effectiveIn: inMin,
          effectiveOut: FALLBACK_PULANG_MENIT,
          noteIn: '',
          noteOut: inMin > FALLBACK_PULANG_MENIT
            ? 'Est. 13:10 (Anti-minus 0j)'
            : 'Est. 13:10 (Lupa Pulang)',
          statusLabel: inMin > FALLBACK_PULANG_MENIT
            ? 'Lupa Pulang (>13:10, 0 jam)'
            : 'Lupa Pulang (Est. 13:10)'
        };
      }
      // Masih hari yang sama (belum berganti hari)
      return {
        durasiMenit: 0,
        effectiveIn: inMin,
        effectiveOut: null,
        noteIn: '',
        noteOut: 'Belum Pulang',
        statusLabel: 'Belum Pulang'
      };
    }

    return {
      durasiMenit: 0,
      effectiveIn: null,
      effectiveOut: null,
      noteIn: '',
      noteOut: '',
      statusLabel: '-'
    };
  }

  function computeRekapData() {
    const range = getSelectedDateRange();
    const todayWIB = getTodayWIBStr();
    const teachers = normalizeTeacherList(readRawTeachers());
    const rawLogs = readRawAttendance();

    // Peta indeks guru (by id, by nip, by nama lowercase)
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
          daily: new Map() // tanggal -> { hadir, dl, sakit, izin }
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
      // Guru tidak ada di master, tetap buatkan entri agar data tidak hilang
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
          hadir: { active: false, ins: [], outs: [], notes: [] },
          dl: { active: false, ins: [], outs: [], notes: [] },
          sakit: { active: false, notes: [], waktu: null },
          izin: { active: false, notes: [], waktu: null }
        });
      }
      return teacherEntry.daily.get(tanggal);
    }

    // Proses setiap record presensi dalam rentang tanggal
    rawLogs.forEach(function (rec) {
      if (!rec || typeof rec !== 'object') return;
      const tanggal = extractRecordDateYMD(rec);
      if (!tanggal) return;
      if (tanggal < range.start || tanggal > range.end) return;

      const teacherEntry = findOrCreateTeacher(rec);
      const dayBucket = ensureDayBucket(teacherEntry, tanggal);
      const kategori = normalizeKategori(rec.kategori || rec.category, rec.status, rec.jenis_kehadiran);
      const catatan = String(rec.keterangan || rec.catatan || rec.alasan || rec.note || '').trim();

      if (kategori === 'Sakit') {
        dayBucket.sakit.active = true;
        if (catatan) dayBucket.sakit.notes.push(catatan);
        const w = parseMinutes(rec.waktu || rec.jam || rec.time || rec.timestamp || rec.created_at);
        if (w !== null && dayBucket.sakit.waktu === null) dayBucket.sakit.waktu = w;
        return;
      }

      if (kategori === 'Izin') {
        dayBucket.izin.active = true;
        if (catatan) dayBucket.izin.notes.push(catatan);
        const w = parseMinutes(rec.waktu || rec.jam || rec.time || rec.timestamp || rec.created_at);
        if (w !== null && dayBucket.izin.waktu === null) dayBucket.izin.waktu = w;
        return;
      }

      const target = kategori === 'Dinas Luar' ? dayBucket.dl : dayBucket.hadir;
      target.active = true;
      if (catatan) target.notes.push(catatan);

      // Dukungan format baris tergabung (jam_datang & jam_pulang di satu record)
      const directIn = parseMinutes(rec.jam_datang || rec.waktu_datang || rec.datang || rec.check_in || rec.masuk);
      const directOut = parseMinutes(rec.jam_pulang || rec.waktu_pulang || rec.pulang || rec.check_out || rec.keluar);

      if (directIn !== null || directOut !== null) {
        if (directIn !== null) target.ins.push(directIn);
        if (directOut !== null) target.outs.push(directOut);
      } else {
        // Format log per kejadian (datang / pulang)
        const arah = normalizeArah(
          rec.tipe || rec.jenis || rec.sesi || rec.arah || rec.jenis_presensi || rec.mode,
          rec.status,
          rec.kategori
        );
        const waktuMin = parseMinutes(
          rec.waktu || rec.jam || rec.time || rec.pukul || rec.timestamp || rec.created_at
        );
        if (arah === 'pulang') {
          if (waktuMin !== null) target.outs.push(waktuMin);
        } else {
          // Default dianggap datang jika tidak tercantum arah eksplisit
          if (waktuMin !== null) target.ins.push(waktuMin);
        }
      }
    });

    // Hitung agregasi per guru & bangun Log Detail Harian
    const allTeachersSummary = [];
    const allDetailLogs = [];

    teacherMap.forEach(function (tEntry) {
      let countHadir = 0;
      let countSakit = 0;
      let countIzin = 0;
      let countDL = 0;
      let totalMenitKerja = 0;

      const sortedDates = Array.from(tEntry.daily.keys()).sort();

      sortedDates.forEach(function (tanggal) {
        const b = tEntry.daily.get(tanggal);

        // 1. Hadir (Datang+Pulang=1, Datang saja=1, Pulang saja=1)
        if (b.hadir.active) {
          countHadir += 1;
          const inMin = b.hadir.ins.length ? Math.min.apply(null, b.hadir.ins) : null;
          const outMin = b.hadir.outs.length ? Math.max.apply(null, b.hadir.outs) : null;
          const calc = computeDurationForSession(inMin, outMin, tanggal, todayWIB);
          totalMenitKerja += calc.durasiMenit;

          allDetailLogs.push({
            tanggal: tanggal,
            guruId: tEntry.id,
            nama: tEntry.nama,
            nip: tEntry.nip,
            kategori: 'Hadir',
            jamDatangAsli: inMin,
            jamPulangAsli: outMin,
            jamDatangEfektif: calc.effectiveIn,
            jamPulangEfektif: calc.effectiveOut,
            noteIn: calc.noteIn,
            noteOut: calc.noteOut,
            statusWaktu: calc.statusLabel,
            durasiMenit: calc.durasiMenit,
            catatan: Array.from(new Set(b.hadir.notes)).join('; ')
          });
        }

        // 2. Dinas Luar (aturan sama seperti Hadir, durasi digabung ke Total Jam Kerja)
        if (b.dl.active) {
          countDL += 1;
          const inMin = b.dl.ins.length ? Math.min.apply(null, b.dl.ins) : null;
          const outMin = b.dl.outs.length ? Math.max.apply(null, b.dl.outs) : null;
          const calc = computeDurationForSession(inMin, outMin, tanggal, todayWIB);
          totalMenitKerja += calc.durasiMenit;

          allDetailLogs.push({
            tanggal: tanggal,
            guruId: tEntry.id,
            nama: tEntry.nama,
            nip: tEntry.nip,
            kategori: 'Dinas Luar',
            jamDatangAsli: inMin,
            jamPulangAsli: outMin,
            jamDatangEfektif: calc.effectiveIn,
            jamPulangEfektif: calc.effectiveOut,
            noteIn: calc.noteIn,
            noteOut: calc.noteOut,
            statusWaktu: calc.statusLabel,
            durasiMenit: calc.durasiMenit,
            catatan: Array.from(new Set(b.dl.notes)).join('; ')
          });
        }

        // 3. Sakit
        if (b.sakit.active) {
          countSakit += 1;
          allDetailLogs.push({
            tanggal: tanggal,
            guruId: tEntry.id,
            nama: tEntry.nama,
            nip: tEntry.nip,
            kategori: 'Sakit',
            jamDatangAsli: b.sakit.waktu,
            jamPulangAsli: null,
            jamDatangEfektif: null,
            jamPulangEfektif: null,
            noteIn: '',
            noteOut: '',
            statusWaktu: 'Keterangan Sakit',
            durasiMenit: 0,
            catatan: Array.from(new Set(b.sakit.notes)).join('; ')
          });
        }

        // 4. Izin
        if (b.izin.active) {
          countIzin += 1;
          allDetailLogs.push({
            tanggal: tanggal,
            guruId: tEntry.id,
            nama: tEntry.nama,
            nip: tEntry.nip,
            kategori: 'Izin',
            jamDatangAsli: b.izin.waktu,
            jamPulangAsli: null,
            jamDatangEfektif: null,
            jamPulangEfektif: null,
            noteIn: '',
            noteOut: '',
            statusWaktu: 'Keterangan Izin',
            durasiMenit: 0,
            catatan: Array.from(new Set(b.izin.notes)).join('; ')
          });
        }
      });

      const rataMenitPerPekan = totalMenitKerja / range.jumlahPekan;

      allTeachersSummary.push({
        id: tEntry.id,
        nama: tEntry.nama,
        nip: tEntry.nip,
        jabatan: tEntry.jabatan,
        hadir: countHadir,
        sakit: countSakit,
        izin: countIzin,
        dl: countDL,
        ketidakhadiran: countSakit + countIzin,
        totalMenit: totalMenitKerja,
        rataMenitPerPekan: rataMenitPerPekan
      });
    });

    // Terapkan filter Pencarian & Kategori secara real-time
    const q = state.search.trim().toLowerCase();
    const kat = state.kategori;

    const filteredSummary = allTeachersSummary.filter(function (row) {
      if (q) {
        const matchNama = row.nama.toLowerCase().includes(q);
        const matchNip = row.nip.toLowerCase().includes(q);
        if (!matchNama && !matchNip) return false;
      }
      if (kat === 'Hadir') return row.hadir > 0;
      if (kat === 'Sakit') return row.sakit > 0;
      if (kat === 'Izin') return row.izin > 0;
      if (kat === 'Dinas Luar') return row.dl > 0;
      return true;
    });

    // Terapkan Sortir
    filteredSummary.sort(function (a, b) {
      if (state.sortBy === 'hadir_desc') {
        return (b.hadir - a.hadir) || (b.dl - a.dl) || a.nama.localeCompare(b.nama, 'id');
      }
      if (state.sortBy === 'jam_desc') {
        return (b.totalMenit - a.totalMenit) || a.nama.localeCompare(b.nama, 'id');
      }
      if (state.sortBy === 'absen_desc') {
        return (b.ketidakhadiran - a.ketidakhadiran) || (b.sakit - a.sakit) || a.nama.localeCompare(b.nama, 'id');
      }
      return a.nama.localeCompare(b.nama, 'id');
    });

    // Filter Log Detail Harian
    const filteredDetails = allDetailLogs.filter(function (log) {
      if (q) {
        const matchNama = log.nama.toLowerCase().includes(q);
        const matchNip = log.nip.toLowerCase().includes(q);
        if (!matchNama && !matchNip) return false;
      }
      if (kat !== 'Semua' && log.kategori !== kat) return false;
      return true;
    });

    // Sort log detail: tanggal terbaru dulu, lalu nama A-Z
    filteredDetails.sort(function (a, b) {
      if (a.tanggal !== b.tanggal) return a.tanggal < b.tanggal ? 1 : -1;
      return a.nama.localeCompare(b.nama, 'id');
    });

    // Totals agregat
    const totals = filteredSummary.reduce(function (acc, r) {
      acc.hadir += r.hadir;
      acc.sakit += r.sakit;
      acc.izin += r.izin;
      acc.dl += r.dl;
      acc.totalMenit += r.totalMenit;
      return acc;
    }, { hadir: 0, sakit: 0, izin: 0, dl: 0, totalMenit: 0 });

    totals.avgMenitPerPekanPerGuru = filteredSummary.length > 0
      ? (totals.totalMenit / range.jumlahPekan) / filteredSummary.length
      : 0;

    const result = {
      range: range,
      rows: filteredSummary,
      details: filteredDetails,
      totals: totals,
      totalMasterGuru: allTeachersSummary.length
    };

    state.lastComputed = result;
    return result;
  }

  /* ==========================================================================
   * 4. PEMUATAN LOGO AMAN (BASE64 & ARRAYBUFFER UNTUK PRINT, PDF, DOCX)
   * ========================================================================== */

  function dataUrlToUint8Array(dataUrl) {
    const parts = dataUrl.split(',');
    if (parts.length < 2) return null;
    const binary = atob(parts[1]);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  function loadImageViaCanvas(src) {
    return new Promise(function (resolve) {
      if (!src) return resolve(null);
      const img = new Image();
      if (!/^data:/i.test(src)) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = function () {
        const w = img.naturalWidth || img.width || 120;
        const h = img.naturalHeight || img.height || 120;
        try {
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const pngDataUrl = canvas.toDataURL('image/png');
          const bytes = dataUrlToUint8Array(pngDataUrl);
          resolve({
            dataUrl: pngDataUrl,
            uint8Array: bytes,
            arrayBuffer: bytes ? bytes.buffer : null,
            width: w,
            height: h,
            format: 'PNG',
            docxType: 'png'
          });
        } catch (err) {
          // Canvas tainted: jika sumber sudah dataURL langsung decode
          if (/^data:image\/(png|jpe?g);base64,/i.test(src)) {
            const isPng = /^data:image\/png/i.test(src);
            const bytes = dataUrlToUint8Array(src);
            resolve({
              dataUrl: src,
              uint8Array: bytes,
              arrayBuffer: bytes ? bytes.buffer : null,
              width: w,
              height: h,
              format: isPng ? 'PNG' : 'JPEG',
              docxType: isPng ? 'png' : 'jpg'
            });
          } else {
            resolve(null);
          }
        }
      };
      img.onerror = function () {
        resolve(null);
      };
      img.src = src;
    });
  }

  async function loadSingleLogoSafe(src) {
    if (!src || typeof src !== 'string') return null;

    // Jika sudah berupa data URL
    if (/^data:image\//i.test(src)) {
      const viaCanvas = await loadImageViaCanvas(src);
      if (viaCanvas) return viaCanvas;
      if (/^data:image\/(png|jpe?g);base64,/i.test(src)) {
        const isPng = /^data:image\/png/i.test(src);
        const bytes = dataUrlToUint8Array(src);
        return {
          dataUrl: src,
          uint8Array: bytes,
          arrayBuffer: bytes ? bytes.buffer : null,
          width: 120,
          height: 120,
          format: isPng ? 'PNG' : 'JPEG',
          docxType: isPng ? 'png' : 'jpg'
        };
      }
      return null;
    }

    // Coba fetch blob terlebih dahulu agar aman terhadap CORS & format file
    try {
      const resp = await fetch(src, { cache: 'force-cache' });
      if (resp.ok) {
        const blob = await resp.blob();
        const dataUrl = await new Promise(function (res, rej) {
          const reader = new FileReader();
          reader.onload = function () { res(reader.result); };
          reader.onerror = rej;
          reader.readAsDataURL(blob);
        });
        if (dataUrl) {
          const normalized = await loadImageViaCanvas(dataUrl);
          if (normalized) return normalized;
        }
      }
    } catch (e) {
      // Lanjut fallback Image + Canvas
    }

    return await loadImageViaCanvas(src);
  }

  async function loadBothLogosSafe() {
    const src = getLogoSources();
    const pemkab = (await loadSingleLogoSafe(src.pemkabPrimary)) ||
                   (await loadSingleLogoSafe(src.pemkabFallback));
    const sekolah = (await loadSingleLogoSafe(src.sekolahPrimary)) ||
                    (await loadSingleLogoSafe(src.sekolahFallback));
    return { pemkab: pemkab, sekolah: sekolah };
  }

  function fitBox(naturalW, naturalH, maxW, maxH) {
    const w = naturalW || 1;
    const h = naturalH || 1;
    const ratio = Math.min(maxW / w, maxH / h);
    return {
      width: Math.max(1, w * ratio),
      height: Math.max(1, h * ratio)
    };
  }

  function buildExportFilename(ext) {
    const data = state.lastComputed || computeRekapData();
    const cleanRange = (data.range.start + '_sd_' + data.range.end).replace(/[^0-9a-zA-Z_-]/g, '');
    return 'Rekap_Kehadiran_Guru_SMPN1_Mekarjaya_' + cleanRange + '.' + ext;
  }

  /* ==========================================================================
   * 5. EKSPOR: CETAK A4 (PRINT OUT)
   * ========================================================================== */

  async function handlePrintA4() {
    if (state.exporting) return;
    state.exporting = true;
    setExportButtonsLoading(true, 'Menyiapkan Cetak...');

    try {
      const data = state.lastComputed || computeRekapData();
      const logos = await loadBothLogosSafe();
      const tanggalCetak = formatTanggalCetakWIB();
      const logoSrc = getLogoSources();

      const pemkabSrc = logos.pemkab ? logos.pemkab.dataUrl : (logoSrc.pemkabPrimary || logoSrc.pemkabFallback);
      const sekolahSrc = logos.sekolah ? logos.sekolah.dataUrl : (logoSrc.sekolahPrimary || logoSrc.sekolahFallback);

      const rowsHtml = data.rows.length
        ? data.rows.map(function (r, idx) {
            return (
              '<tr>' +
                '<td class="tc">' + (idx + 1) + '</td>' +
                '<td class="tl">' +
                  '<div class="nama">' + escapeHtml(r.nama) + '</div>' +
                  '<div class="nip">NIP. ' + escapeHtml(r.nip) + '</div>' +
                '</td>' +
                '<td class="tc">' + r.hadir + '</td>' +
                '<td class="tc">' + r.sakit + '</td>' +
                '<td class="tc">' + r.izin + '</td>' +
                '<td class="tc">' + r.dl + '</td>' +
                '<td class="tr">' + escapeHtml(formatDurasi(r.totalMenit)) + '</td>' +
                '<td class="tr">' + escapeHtml(formatRataPekan(r.rataMenitPerPekan)) + '</td>' +
              '</tr>'
            );
          }).join('')
        : '<tr><td colspan="8" class="tc" style="padding:16px;">Tidak ada data kehadiran pada periode ini.</td></tr>';

      const footHtml = data.rows.length
        ? (
          '<tfoot><tr>' +
            '<td colspan="2" class="tr"><strong>TOTAL / RATA-RATA (' + data.rows.length + ' Guru)</strong></td>' +
            '<td class="tc"><strong>' + data.totals.hadir + '</strong></td>' +
            '<td class="tc"><strong>' + data.totals.sakit + '</strong></td>' +
            '<td class="tc"><strong>' + data.totals.izin + '</strong></td>' +
            '<td class="tc"><strong>' + data.totals.dl + '</strong></td>' +
            '<td class="tr"><strong>' + escapeHtml(formatDurasi(data.totals.totalMenit)) + '</strong></td>' +
            '<td class="tr"><strong>' + escapeHtml(formatRataPekan(data.totals.avgMenitPerPekanPerGuru)) + '</strong></td>' +
          '</tr></tfoot>'
        )
        : '';

      const filterNote = state.kategori !== 'Semua'
        ? '<div class="sub-filter">Filter Kategori: ' + escapeHtml(state.kategori) + '</div>'
        : '';

      const htmlDoc =
        '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8">' +
        '<title>Rekap Kehadiran Guru - SMP N 1 Mekarjaya</title>' +
        '<style>' +
          '@page { size: A4 portrait; margin: 14mm 15mm 15mm 15mm; }' +
          '* { box-sizing: border-box; }' +
          'body { margin: 0; font-family: "Times New Roman", Times, Georgia, serif; color: #111827; font-size: 10.5pt; -webkit-print-color-adjust: exact; print-color-adjust: exact; }' +
          '.kop { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding-bottom: 8px; border-bottom: 3px solid #000; position: relative; }' +
          '.kop::after { content: ""; position: absolute; left: 0; right: 0; bottom: -6px; border-bottom: 1px solid #000; }' +
          '.kop-logo { width: 22mm; height: 24mm; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }' +
          '.kop-logo img { max-width: 100%; max-height: 100%; object-fit: contain; }' +
          '.kop-text { flex: 1; text-align: center; line-height: 1.28; }' +
          '.kop-b1 { font-size: 11.5pt; font-weight: 700; letter-spacing: 0.4px; }' +
          '.kop-b2 { font-size: 11pt; font-weight: 700; letter-spacing: 0.3px; }' +
          '.kop-b3 { font-size: 16pt; font-weight: 800; letter-spacing: 0.8px; margin: 2px 0; }' +
          '.kop-b4 { font-size: 8.8pt; font-style: italic; }' +
          '.doc-title { text-align: center; margin: 18px 0 12px; }' +
          '.doc-title h1 { margin: 0; font-size: 12.5pt; font-weight: 700; letter-spacing: 0.6px; text-decoration: underline; }' +
          '.doc-title .periode { margin-top: 4px; font-size: 10pt; font-family: Arial, Helvetica, sans-serif; }' +
          '.doc-title .sub-filter { margin-top: 2px; font-size: 9pt; color: #475569; font-family: Arial, Helvetica, sans-serif; }' +
          'table.data { width: 100%; border-collapse: collapse; margin-top: 8px; font-family: Arial, Helvetica, sans-serif; font-size: 8.8pt; }' +
          'table.data th, table.data td { border: 1px solid #64748b; padding: 5px 6px; vertical-align: middle; }' +
          'table.data thead th { background-color: #e8eef7; color: #0f172a; font-weight: 700; text-align: center; }' +
          'table.data tfoot td { background-color: #f8fafc; }' +
          'table.data tr { page-break-inside: avoid; }' +
          '.tc { text-align: center; } .tl { text-align: left; } .tr { text-align: right; white-space: nowrap; }' +
          '.nama { font-weight: 600; color: #0f172a; }' +
          '.nip { font-size: 7.8pt; color: #475569; margin-top: 1px; }' +
          '.footnote { margin-top: 7px; font-size: 8pt; color: #475569; font-family: Arial, Helvetica, sans-serif; }' +
          '.ttd-wrap { margin-top: 24px; display: flex; justify-content: space-between; page-break-inside: avoid; break-inside: avoid; font-size: 10.5pt; line-height: 1.4; }' +
          '.ttd-col { width: 42%; text-align: left; }' +
          '.ttd-col.left { padding-left: 6mm; }' +
          '.ttd-col.right { padding-left: 4mm; }' +
          '.ttd-space { height: 22mm; }' +
          '.ttd-nama { font-weight: 700; text-decoration: underline; }' +
        '</style></head><body>' +
          '<header class="kop">' +
            '<div class="kop-logo">' + (pemkabSrc ? '<img src="' + pemkabSrc + '" alt="Logo Pemkab" onerror="this.style.display=\'none\'">' : '') + '</div>' +
            '<div class="kop-text">' +
              '<div class="kop-b1">' + escapeHtml(KOP_SURAT.baris1) + '</div>' +
              '<div class="kop-b2">' + escapeHtml(KOP_SURAT.baris2) + '</div>' +
              '<div class="kop-b3">' + escapeHtml(KOP_SURAT.baris3) + '</div>' +
              '<div class="kop-b4">' + escapeHtml(KOP_SURAT.baris4) + '</div>' +
            '</div>' +
            '<div class="kop-logo">' + (sekolahSrc ? '<img src="' + sekolahSrc + '" alt="Logo Sekolah" onerror="this.style.display=\'none\'">' : '') + '</div>' +
          '</header>' +
          '<section class="doc-title">' +
            '<h1>REKAP KEHADIRAN GURU</h1>' +
            '<div class="periode">Periode: ' + escapeHtml(data.range.fullTitle) + '</div>' +
            filterNote +
          '</section>' +
          '<table class="data">' +
            '<thead><tr>' +
              '<th style="width:5%;">No</th>' +
              '<th style="width:31%;">Nama &amp; NIP</th>' +
              '<th style="width:8%;">Hadir</th>' +
              '<th style="width:7%;">Sakit</th>' +
              '<th style="width:7%;">Izin</th>' +
              '<th style="width:9%;">Dinas Luar</th>' +
              '<th style="width:17%;">Total Jam Kerja</th>' +
              '<th style="width:16%;">Rata-rata / Pekan</th>' +
            '</tr></thead>' +
            '<tbody>' + rowsHtml + '</tbody>' +
            footHtml +
          '</table>' +
          '<div class="footnote">Catatan: Durasi kerja menggabungkan Hadir &amp; Dinas Luar. Lupa datang dihitung pukul 10:20; lupa pulang (berganti hari) dihitung pukul 13:10 dengan pengaman anti-minus (0 jam). Periode mencakup ' + data.range.totalHari + ' hari (' + data.range.jumlahPekan.toFixed(2).replace('.', ',') + ' pekan).</div>' +
          '<section class="ttd-wrap">' +
            '<div class="ttd-col left">' +
              '<div>' + escapeHtml(TANDA_TANGAN.kiri.pengantar) + '</div>' +
              '<div>' + escapeHtml(TANDA_TANGAN.kiri.jabatan) + '</div>' +
              '<div class="ttd-space"></div>' +
              '<div class="ttd-nama">' + escapeHtml(TANDA_TANGAN.kiri.nama) + '</div>' +
              '<div>' + escapeHtml(TANDA_TANGAN.kiri.nip) + '</div>' +
            '</div>' +
            '<div class="ttd-col right">' +
              '<div>' + escapeHtml(TANDA_TANGAN.kanan.kota + ', ' + tanggalCetak) + '</div>' +
              '<div>' + escapeHtml(TANDA_TANGAN.kanan.jabatan) + '</div>' +
              '<div class="ttd-space"></div>' +
              '<div class="ttd-nama">' + escapeHtml(TANDA_TANGAN.kanan.nama) + '</div>' +
              '<div>' + escapeHtml(TANDA_TANGAN.kanan.nip) + '</div>' +
            '</div>' +
          '</section>' +
        '</body></html>';

      // Cetak via iframe tersembunyi agar tidak mengganggu halaman utama
      const existingFrame = document.getElementById('rk-print-iframe');
      if (existingFrame) existingFrame.remove();

      const iframe = document.createElement('iframe');
      iframe.id = 'rk-print-iframe';
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);

      const frameDoc = iframe.contentWindow.document;
      frameDoc.open();
      frameDoc.write(htmlDoc);
      frameDoc.close();

      setTimeout(function () {
        try {
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
        } catch (err) {
          const w = window.open('', '_blank');
          if (w) {
            w.document.write(htmlDoc);
            w.document.close();
            w.focus();
            setTimeout(function () { w.print(); }, 300);
          }
        }
      }, 350);
    } catch (err) {
      console.error('[mod-rekap] Gagal cetak:', err);
      showToast('Gagal menyiapkan halaman cetak.', 'error');
    } finally {
      state.exporting = false;
      setExportButtonsLoading(false);
    }
  }

  /* ==========================================================================
   * 6. EKSPOR: UNDUH PDF (jsPDF + autoTable — KERTAS A4)
   * ========================================================================== */

  async function handleExportPDF() {
    if (state.exporting) return;

    const JsPDFCtor = (window.jspdf && window.jspdf.jsPDF) ? window.jspdf.jsPDF : window.jsPDF;
    if (typeof JsPDFCtor !== 'function') {
      showToast('Library jsPDF belum termuat di halaman.', 'error');
      return;
    }

    state.exporting = true;
    setExportButtonsLoading(true, 'Membuat PDF...');

    try {
      const data = state.lastComputed || computeRekapData();
      const logos = await loadBothLogosSafe();
      const tanggalCetak = formatTanggalCetakWIB();

      const doc = new JsPDFCtor({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      const pageW = doc.internal.pageSize.getWidth(); // 210
      const pageH = doc.internal.pageSize.getHeight(); // 297
      const marginL = 15;
      const marginR = 15;
      const centerX = pageW / 2;

      // --- KOP SURAT RESMI ---
      const logoBoxW = 21;
      const logoBoxH = 23;
      const kopTopY = 11;

      if (logos.pemkab && logos.pemkab.dataUrl) {
        const fitL = fitBox(logos.pemkab.width, logos.pemkab.height, logoBoxW, logoBoxH);
        const offsetX = marginL + (logoBoxW - fitL.width) / 2;
        const offsetY = kopTopY + (logoBoxH - fitL.height) / 2;
        doc.addImage(logos.pemkab.dataUrl, logos.pemkab.format, offsetX, offsetY, fitL.width, fitL.height);
      }

      if (logos.sekolah && logos.sekolah.dataUrl) {
        const fitR = fitBox(logos.sekolah.width, logos.sekolah.height, logoBoxW, logoBoxH);
        const offsetX = (pageW - marginR - logoBoxW) + (logoBoxW - fitR.width) / 2;
        const offsetY = kopTopY + (logoBoxH - fitR.height) / 2;
        doc.addImage(logos.sekolah.dataUrl, logos.sekolah.format, offsetX, offsetY, fitR.width, fitR.height);
      }

      doc.setTextColor(17, 24, 39);
      doc.setFont('times', 'bold');
      doc.setFontSize(11);
      doc.text(KOP_SURAT.baris1, centerX, 15.5, { align: 'center' });

      doc.setFontSize(10.5);
      doc.text(KOP_SURAT.baris2, centerX, 20.5, { align: 'center' });

      doc.setFontSize(15.5);
      doc.text(KOP_SURAT.baris3, centerX, 27, { align: 'center' });

      doc.setFont('times', 'italic');
      doc.setFontSize(8.5);
      doc.text(KOP_SURAT.baris4, centerX, 32.5, { align: 'center' });

      // Garis batas bawah ganda tebal-tipis
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.95);
      doc.line(marginL, 36.2, pageW - marginR, 36.2);
      doc.setLineWidth(0.3);
      doc.line(marginL, 37.5, pageW - marginR, 37.5);

      // --- JUDUL DOKUMEN ---
      doc.setFont('times', 'bold');
      doc.setFontSize(12);
      doc.text('REKAP KEHADIRAN GURU', centerX, 45, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.2);
      doc.setTextColor(51, 65, 85);
      doc.text('Periode: ' + data.range.fullTitle, centerX, 50.2, { align: 'center' });

      let tableStartY = 55;
      if (state.kategori !== 'Semua') {
        doc.setFontSize(8.5);
        doc.text('Filter Kategori: ' + state.kategori, centerX, 54.5, { align: 'center' });
        tableStartY = 58.5;
      }

      // --- TABEL DATA ---
      const tableBody = data.rows.length
        ? data.rows.map(function (r, idx) {
            return [
              String(idx + 1),
              r.nama + '\nNIP. ' + r.nip,
              String(r.hadir),
              String(r.sakit),
              String(r.izin),
              String(r.dl),
              formatDurasi(r.totalMenit),
              formatRataPekan(r.rataMenitPerPekan)
            ];
          })
        : [['-', 'Tidak ada data kehadiran pada periode ini.', '-', '-', '-', '-', '-', '-']];

      const tableFoot = data.rows.length
        ? [[
            { content: 'TOTAL / RATA-RATA (' + data.rows.length + ' Guru)', colSpan: 2, styles: { halign: 'right', fontStyle: 'bold' } },
            { content: String(data.totals.hadir), styles: { halign: 'center', fontStyle: 'bold' } },
            { content: String(data.totals.sakit), styles: { halign: 'center', fontStyle: 'bold' } },
            { content: String(data.totals.izin), styles: { halign: 'center', fontStyle: 'bold' } },
            { content: String(data.totals.dl), styles: { halign: 'center', fontStyle: 'bold' } },
            { content: formatDurasi(data.totals.totalMenit), styles: { halign: 'right', fontStyle: 'bold' } },
            { content: formatRataPekan(data.totals.avgMenitPerPekanPerGuru), styles: { halign: 'right', fontStyle: 'bold' } }
          ]]
        : undefined;

      const autoTableConfig = {
        startY: tableStartY,
        margin: { left: marginL, right: marginR, bottom: 16 },
        head: [[
          'No', 'Nama & NIP', 'Hadir', 'Sakit', 'Izin', 'Dinas Luar', 'Total Jam Kerja', 'Rata-rata / Pekan'
        ]],
        body: tableBody,
        foot: tableFoot,
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 8.3,
          cellPadding: 2.4,
          textColor: [15, 23, 42],
          lineColor: [148, 163, 184],
          lineWidth: 0.2,
          valign: 'middle'
        },
        headStyles: {
          fillColor: [232, 238, 247],
          textColor: [15, 23, 42],
          fontStyle: 'bold',
          halign: 'center',
          lineColor: [100, 116, 139],
          lineWidth: 0.25
        },
        footStyles: {
          fillColor: [248, 250, 252],
          textColor: [15, 23, 42],
          lineColor: [100, 116, 139],
          lineWidth: 0.25
        },
        columnStyles: {
          0: { cellWidth: 9, halign: 'center' },
          1: { cellWidth: 57, halign: 'left' },
          2: { cellWidth: 14, halign: 'center' },
          3: { cellWidth: 13, halign: 'center' },
          4: { cellWidth: 13, halign: 'center' },
          5: { cellWidth: 18, halign: 'center' },
          6: { cellWidth: 29, halign: 'right' },
          7: { cellWidth: 27, halign: 'right' }
        }
      };

      if (typeof doc.autoTable === 'function') {
        doc.autoTable(autoTableConfig);
      } else if (window.jspdf && typeof window.jspdf.autoTable === 'function') {
        window.jspdf.autoTable(doc, autoTableConfig);
      } else if (typeof window.autoTable === 'function') {
        window.autoTable(doc, autoTableConfig);
      } else {
        throw new Error('Plugin jspdf-autotable belum termuat.');
      }

      let curY = (doc.lastAutoTable && doc.lastAutoTable.finalY) ? doc.lastAutoTable.finalY : tableStartY + 20;

      // Catatan kaki perhitungan
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text(
        'Catatan: Durasi kerja menggabungkan Hadir & Dinas Luar. Lupa datang dihitung 10:20; lupa pulang (berganti hari) dihitung 13:10 (anti-minus 0 jam).',
        marginL,
        curY + 5
      );

      // --- BLOK TANDA TANGAN RESMI (2 KOLOM SEJAJAR, RATA KIRI DI DALAM BLOK) ---
      let sigY = curY + 15;
      if (sigY + 42 > pageH - 12) {
        doc.addPage();
        sigY = 22;
      }

      const leftSigX = 22;
      const rightSigX = 126;

      doc.setTextColor(17, 24, 39);
      doc.setFont('times', 'normal');
      doc.setFontSize(10.5);

      // Kolom Kiri
      doc.text(TANDA_TANGAN.kiri.pengantar, leftSigX, sigY);
      doc.text(TANDA_TANGAN.kiri.jabatan, leftSigX, sigY + 5.2);

      // Kolom Kanan
      doc.text(TANDA_TANGAN.kanan.kota + ', ' + tanggalCetak, rightSigX, sigY);
      doc.text(TANDA_TANGAN.kanan.jabatan, rightSigX, sigY + 5.2);

      // Nama Pejabat (Tebal + garis bawah tipis rapi)
      const nameY = sigY + 26;
      doc.setFont('times', 'bold');
      doc.text(TANDA_TANGAN.kiri.nama, leftSigX, nameY);
      const wNamaKiri = doc.getTextWidth(TANDA_TANGAN.kiri.nama);
      doc.setLineWidth(0.25);
      doc.line(leftSigX, nameY + 0.8, leftSigX + wNamaKiri, nameY + 0.8);

      doc.text(TANDA_TANGAN.kanan.nama, rightSigX, nameY);
      const wNamaKanan = doc.getTextWidth(TANDA_TANGAN.kanan.nama);
      doc.line(rightSigX, nameY + 0.8, rightSigX + wNamaKanan, nameY + 0.8);

      // NIP Pejabat
      doc.setFont('times', 'normal');
      doc.text(TANDA_TANGAN.kiri.nip, leftSigX, nameY + 5);
      doc.text(TANDA_TANGAN.kanan.nip, rightSigX, nameY + 5);

      doc.save(buildExportFilename('pdf'));
      showToast('File PDF berhasil diunduh.', 'success');
    } catch (err) {
      console.error('[mod-rekap] Gagal ekspor PDF:', err);
      showToast('Gagal membuat PDF: ' + (err.message || 'kesalahan tak terduga'), 'error');
    } finally {
      state.exporting = false;
      setExportButtonsLoading(false);
    }
  }

  /* ==========================================================================
   * 7. EKSPOR: UNDUH DOCX (library `docx` — KERTAS A4)
   * ========================================================================== */

  async function handleExportDOCX() {
    if (state.exporting) return;

    const docxLib = window.docx;
    if (!docxLib || !docxLib.Document || !docxLib.Packer) {
      showToast('Library docx belum termuat di halaman.', 'error');
      return;
    }

    state.exporting = true;
    setExportButtonsLoading(true, 'Membuat DOCX...');

    try {
      const data = state.lastComputed || computeRekapData();
      const logos = await loadBothLogosSafe();
      const tanggalCetak = formatTanggalCetakWIB();

      const {
        Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
        ImageRun, WidthType, AlignmentType, BorderStyle, VerticalAlign,
        TableLayoutType
      } = docxLib;

      const noBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
      const allNoBorders = { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder };
      const thinGrayBorder = { style: BorderStyle.SINGLE, size: 4, color: '94A3B8' };
      const headBorder = { style: BorderStyle.SINGLE, size: 6, color: '64748B' };
      const kopBottomBorder = {
        style: BorderStyle.THICK_THIN_SMALL_GAP || BorderStyle.DOUBLE || 'thickThinSmallGap',
        size: 18,
        color: '000000'
      };

      function buildLogoCell(logoObj, widthDxa) {
        const children = [];
        if (logoObj && logoObj.uint8Array) {
          const fit = fitBox(logoObj.width, logoObj.height, 64, 70);
          children.push(new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
            children: [
              new ImageRun({
                data: logoObj.uint8Array,
                transformation: {
                  width: Math.round(fit.width),
                  height: Math.round(fit.height)
                },
                type: logoObj.docxType || 'png'
              })
            ]
          }));
        } else {
          children.push(new Paragraph({ text: '' }));
        }

        return new TableCell({
          width: { size: widthDxa, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          borders: { top: noBorder, left: noBorder, right: noBorder, bottom: kopBottomBorder },
          margins: { top: 40, bottom: 120, left: 40, right: 40 },
          children: children
        });
      }

      // --- KOP SURAT RESMI (3 KOLOM + GARIS BAWAH GANDA TEBAL-TIPIS) ---
      const kopTable = new Table({
        width: { size: 10206, type: WidthType.DXA },
        layout: TableLayoutType ? TableLayoutType.FIXED : undefined,
        rows: [
          new TableRow({
            cantSplit: true,
            children: [
              buildLogoCell(logos.pemkab, 1500),
              new TableCell({
                width: { size: 7206, type: WidthType.DXA },
                verticalAlign: VerticalAlign.CENTER,
                borders: { top: noBorder, left: noBorder, right: noBorder, bottom: kopBottomBorder },
                margins: { top: 40, bottom: 120, left: 60, right: 60 },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 20 },
                    children: [new TextRun({ text: KOP_SURAT.baris1, font: 'Times New Roman', size: 22, bold: true })]
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 20 },
                    children: [new TextRun({ text: KOP_SURAT.baris2, font: 'Times New Roman', size: 21, bold: true })]
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 20, after: 40 },
                    children: [new TextRun({ text: KOP_SURAT.baris3, font: 'Times New Roman', size: 32, bold: true })]
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 0 },
                    children: [new TextRun({ text: KOP_SURAT.baris4, font: 'Times New Roman', size: 17, italics: true })]
                  })
                ]
              }),
              buildLogoCell(logos.sekolah, 1500)
            ]
          })
        ]
      });

      // --- JUDUL DOKUMEN ---
      const titleParagraphs = [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 260, after: 60 },
          children: [
            new TextRun({
              text: 'REKAP KEHADIRAN GURU',
              font: 'Times New Roman',
              size: 24,
              bold: true,
              underline: {}
            })
          ]
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 0, after: state.kategori !== 'Semua' ? 40 : 180 },
          children: [
            new TextRun({
              text: 'Periode: ' + data.range.fullTitle,
              font: 'Arial',
              size: 19,
              color: '334155'
            })
          ]
        })
      ];

      if (state.kategori !== 'Semua') {
        titleParagraphs.push(new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 0, after: 180 },
          children: [
            new TextRun({
              text: 'Filter Kategori: ' + state.kategori,
              font: 'Arial',
              size: 17,
              color: '475569'
            })
          ]
        }));
      }

      // --- TABEL DATA ---
      const colWidths = [520, 3186, 820, 760, 760, 1020, 1620, 1520]; // Total = 10206 DXA
      const headers = ['No', 'Nama & NIP', 'Hadir', 'Sakit', 'Izin', 'Dinas Luar', 'Total Jam Kerja', 'Rata-rata / Pekan'];

      const headerRow = new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: headers.map(function (text, i) {
          return new TableCell({
            width: { size: colWidths[i], type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            shading: { fill: 'E8EEF7' },
            borders: { top: headBorder, bottom: headBorder, left: headBorder, right: headBorder },
            margins: { top: 80, bottom: 80, left: 80, right: 80 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [new TextRun({ text: text, font: 'Arial', size: 17, bold: true, color: '0F172A' })]
              })
            ]
          });
        })
      });

      function makeDataCell(text, widthDxa, align, isBold, fillHex) {
        return new TableCell({
          width: { size: widthDxa, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          shading: fillHex ? { fill: fillHex } : undefined,
          borders: { top: thinGrayBorder, bottom: thinGrayBorder, left: thinGrayBorder, right: thinGrayBorder },
          margins: { top: 70, bottom: 70, left: 80, right: 80 },
          children: [
            new Paragraph({
              alignment: align,
              spacing: { before: 0, after: 0 },
              children: [new TextRun({ text: String(text), font: 'Arial', size: 17, bold: !!isBold, color: '0F172A' })]
            })
          ]
        });
      }

      const dataRows = data.rows.length
        ? data.rows.map(function (r, idx) {
            const nameCell = new TableCell({
              width: { size: colWidths[1], type: WidthType.DXA },
              verticalAlign: VerticalAlign.CENTER,
              borders: { top: thinGrayBorder, bottom: thinGrayBorder, left: thinGrayBorder, right: thinGrayBorder },
              margins: { top: 70, bottom: 70, left: 80, right: 80 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  spacing: { before: 0, after: 20 },
                  children: [new TextRun({ text: r.nama, font: 'Arial', size: 17, bold: true, color: '0F172A' })]
                }),
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  spacing: { before: 0, after: 0 },
                  children: [new TextRun({ text: 'NIP. ' + r.nip, font: 'Arial', size: 15, color: '475569' })]
                })
              ]
            });

            return new TableRow({
              cantSplit: true,
              children: [
                makeDataCell(idx + 1, colWidths[0], AlignmentType.CENTER),
                nameCell,
                makeDataCell(r.hadir, colWidths[2], AlignmentType.CENTER),
                makeDataCell(r.sakit, colWidths[3], AlignmentType.CENTER),
                makeDataCell(r.izin, colWidths[4], AlignmentType.CENTER),
                makeDataCell(r.dl, colWidths[5], AlignmentType.CENTER),
                makeDataCell(formatDurasi(r.totalMenit), colWidths[6], AlignmentType.RIGHT),
                makeDataCell(formatRataPekan(r.rataMenitPerPekan), colWidths[7], AlignmentType.RIGHT)
              ]
            });
          })
        : [
            new TableRow({
              children: [
                new TableCell({
                  columnSpan: 8,
                  width: { size: 10206, type: WidthType.DXA },
                  borders: { top: thinGrayBorder, bottom: thinGrayBorder, left: thinGrayBorder, right: thinGrayBorder },
                  margins: { top: 140, bottom: 140, left: 80, right: 80 },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [new TextRun({ text: 'Tidak ada data kehadiran pada periode ini.', font: 'Arial', size: 17, color: '475569' })]
                    })
                  ]
                })
              ]
            })
          ];

      const tableRows = [headerRow].concat(dataRows);

      if (data.rows.length) {
        tableRows.push(new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              columnSpan: 2,
              width: { size: colWidths[0] + colWidths[1], type: WidthType.DXA },
              verticalAlign: VerticalAlign.CENTER,
              shading: { fill: 'F8FAFC' },
              borders: { top: headBorder, bottom: headBorder, left: headBorder, right: headBorder },
              margins: { top: 80, bottom: 80, left: 80, right: 80 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.RIGHT,
                  spacing: { before: 0, after: 0 },
                  children: [new TextRun({ text: 'TOTAL / RATA-RATA (' + data.rows.length + ' Guru)', font: 'Arial', size: 17, bold: true })]
                })
              ]
            }),
            makeDataCell(data.totals.hadir, colWidths[2], AlignmentType.CENTER, true, 'F8FAFC'),
            makeDataCell(data.totals.sakit, colWidths[3], AlignmentType.CENTER, true, 'F8FAFC'),
            makeDataCell(data.totals.izin, colWidths[4], AlignmentType.CENTER, true, 'F8FAFC'),
            makeDataCell(data.totals.dl, colWidths[5], AlignmentType.CENTER, true, 'F8FAFC'),
            makeDataCell(formatDurasi(data.totals.totalMenit), colWidths[6], AlignmentType.RIGHT, true, 'F8FAFC'),
            makeDataCell(formatRataPekan(data.totals.avgMenitPerPekanPerGuru), colWidths[7], AlignmentType.RIGHT, true, 'F8FAFC')
          ]
        }));
      }

      const dataTable = new Table({
        width: { size: 10206, type: WidthType.DXA },
        layout: TableLayoutType ? TableLayoutType.FIXED : undefined,
        rows: tableRows
      });

      const footnotePara = new Paragraph({
        spacing: { before: 120, after: 360 },
        children: [
          new TextRun({
            text: 'Catatan: Durasi kerja menggabungkan Hadir & Dinas Luar. Lupa datang dihitung pukul 10:20; lupa pulang (berganti hari) dihitung pukul 13:10 dengan pengaman anti-minus (0 jam).',
            font: 'Arial',
            size: 15,
            italics: true,
            color: '475569'
          })
        ]
      });

      // --- BLOK TANDA TANGAN RESMI (2 KOLOM SEJAJAR, RATA KIRI DI DALAM BLOK) ---
      const ttdTable = new Table({
        width: { size: 10206, type: WidthType.DXA },
        layout: TableLayoutType ? TableLayoutType.FIXED : undefined,
        rows: [
          new TableRow({
            cantSplit: true,
            children: [
              new TableCell({
                width: { size: 4600, type: WidthType.DXA },
                borders: allNoBorders,
                margins: { top: 0, bottom: 0, left: 320, right: 100 },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.LEFT,
                    spacing: { before: 0, after: 40 },
                    children: [new TextRun({ text: TANDA_TANGAN.kiri.pengantar, font: 'Times New Roman', size: 21 })]
                  }),
                  new Paragraph({
                    alignment: AlignmentType.LEFT,
                    spacing: { before: 0, after: 1080 },
                    children: [new TextRun({ text: TANDA_TANGAN.kiri.jabatan, font: 'Times New Roman', size: 21 })]
                  }),
                  new Paragraph({
                    alignment: AlignmentType.LEFT,
                    spacing: { before: 0, after: 30 },
                    children: [new TextRun({ text: TANDA_TANGAN.kiri.nama, font: 'Times New Roman', size: 21, bold: true, underline: {} })]
                  }),
                  new Paragraph({
                    alignment: AlignmentType.LEFT,
                    spacing: { before: 0, after: 0 },
                    children: [new TextRun({ text: TANDA_TANGAN.kiri.nip, font: 'Times New Roman', size: 21 })]
                  })
                ]
              }),
              new TableCell({
                width: { size: 1206, type: WidthType.DXA },
                borders: allNoBorders,
                children: [new Paragraph({ text: '' })]
              }),
              new TableCell({
                width: { size: 4400, type: WidthType.DXA },
                borders: allNoBorders,
                margins: { top: 0, bottom: 0, left: 200, right: 0 },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.LEFT,
                    spacing: { before: 0, after: 40 },
                    children: [new TextRun({ text: TANDA_TANGAN.kanan.kota + ', ' + tanggalCetak, font: 'Times New Roman', size: 21 })]
                  }),
                  new Paragraph({
                    alignment: AlignmentType.LEFT,
                    spacing: { before: 0, after: 1080 },
                    children: [new TextRun({ text: TANDA_TANGAN.kanan.jabatan, font: 'Times New Roman', size: 21 })]
                  }),
                  new Paragraph({
                    alignment: AlignmentType.LEFT,
                    spacing: { before: 0, after: 30 },
                    children: [new TextRun({ text: TANDA_TANGAN.kanan.nama, font: 'Times New Roman', size: 21, bold: true, underline: {} })]
                  }),
                  new Paragraph({
                    alignment: AlignmentType.LEFT,
                    spacing: { before: 0, after: 0 },
                    children: [new TextRun({ text: TANDA_TANGAN.kanan.nip, font: 'Times New Roman', size: 21 })]
                  })
                ]
              })
            ]
          })
        ]
      });

      const doc = new Document({
        sections: [{
          properties: {
            page: {
              size: { width: 11906, height: 16838 }, // A4 Portrait
              margin: { top: 720, right: 850, bottom: 850, left: 850 }
            }
          },
          children: [kopTable].concat(titleParagraphs, [dataTable, footnotePara, ttdTable])
        }]
      });

      const blob = await Packer.toBlob(doc);
      const filename = buildExportFilename('docx');

      if (typeof window.saveAs === 'function') {
        window.saveAs(blob, filename);
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        setTimeout(function () {
          URL.revokeObjectURL(url);
          a.remove();
        }, 500);
      }

      showToast('File DOCX berhasil diunduh.', 'success');
    } catch (err) {
      console.error('[mod-rekap] Gagal ekspor DOCX:', err);
      showToast('Gagal membuat DOCX: ' + (err.message || 'kesalahan tak terduga'), 'error');
    } finally {
      state.exporting = false;
      setExportButtonsLoading(false);
    }
  }

  /* ==========================================================================
   * 8. STYLING TERISOLASI & RENDERING ANTARMUKA (#view-rekap)
   * ========================================================================== */

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .rk-wrap { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #0f172a; padding: 16px; max-width: 1280px; margin: 0 auto; }
      .rk-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
      .rk-title-group h2 { margin: 0; font-size: 1.35rem; font-weight: 700; color: #0f172a; }
      .rk-title-group p { margin: 4px 0 0; font-size: 0.88rem; color: #475569; }
      .rk-actions { display: flex; flex-wrap: wrap; gap: 8px; }
      .rk-btn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 8px; font-size: 0.85rem; font-weight: 600; cursor: pointer; border: 1px solid #cbd5e1; background: #ffffff; color: #1e293b; transition: all 0.15s ease; }
      .rk-btn:hover:not(:disabled) { background: #f8fafc; border-color: #94a3b8; }
      .rk-btn:disabled { opacity: 0.6; cursor: not-allowed; }
      .rk-btn-primary { background: #1d4ed8; border-color: #1d4ed8; color: #ffffff; }
      .rk-btn-primary:hover:not(:disabled) { background: #1e40af; border-color: #1e40af; }
      .rk-btn-pdf { background: #dc2626; border-color: #dc2626; color: #ffffff; }
      .rk-btn-pdf:hover:not(:disabled) { background: #b91c1c; border-color: #b91c1c; }
      .rk-btn-docx { background: #0f766e; border-color: #0f766e; color: #ffffff; }
      .rk-btn-docx:hover:not(:disabled) { background: #115e59; border-color: #115e59; }

      .rk-card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-bottom: 16px; box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04); }
      .rk-mode-tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 14px; }
      .rk-mode-btn { padding: 7px 14px; border-radius: 999px; border: 1px solid #cbd5e1; background: #f8fafc; color: #334155; font-size: 0.84rem; font-weight: 600; cursor: pointer; transition: all 0.15s; }
      .rk-mode-btn.active { background: #0f172a; border-color: #0f172a; color: #ffffff; }

      .rk-filter-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; align-items: end; }
      .rk-field { display: flex; flex-direction: column; gap: 5px; }
      .rk-field label { font-size: 0.78rem; font-weight: 600; color: #475569; text-transform: uppercase; letter-spacing: 0.03em; }
      .rk-input, .rk-select { width: 100%; padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 0.88rem; color: #0f172a; background: #ffffff; box-sizing: border-box; }
      .rk-input:focus, .rk-select:focus { outline: none; border-color: #2563eb; box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12); }

      .rk-period-bar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; padding: 10px 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; margin-bottom: 14px; }
      .rk-period-nav { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
      .rk-period-badge { font-size: 0.84rem; font-weight: 600; color: #1e40af; background: #eff6ff; border: 1px solid #bfdbfe; padding: 5px 10px; border-radius: 8px; }

      .rk-kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-bottom: 16px; }
      .rk-kpi { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; }
      .rk-kpi-label { font-size: 0.76rem; font-weight: 600; color: #64748b; text-transform: uppercase; }
      .rk-kpi-val { font-size: 1.35rem; font-weight: 700; color: #0f172a; margin-top: 4px; }
      .rk-kpi-sub { font-size: 0.78rem; color: #64748b; margin-top: 2px; }

      .rk-view-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 12px; border-bottom: 1px solid #e2e8f0; padding-bottom: 10px; }
      .rk-view-tabs { display: flex; gap: 8px; flex-wrap: wrap; }
      .rk-tab-btn { padding: 8px 14px; border-radius: 8px; border: 1px solid transparent; background: transparent; color: #475569; font-size: 0.88rem; font-weight: 600; cursor: pointer; }
      .rk-tab-btn.active { background: #eff6ff; color: #1d4ed8; border-color: #bfdbfe; }
      .rk-tab-count { display: inline-block; margin-left: 6px; padding: 1px 7px; border-radius: 999px; font-size: 0.75rem; background: #e2e8f0; color: #334155; }
      .rk-tab-btn.active .rk-tab-count { background: #1d4ed8; color: #ffffff; }

      .rk-table-wrap { width: 100%; overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 10px; }
      .rk-table { width: 100%; border-collapse: collapse; font-size: 0.86rem; min-width: 760px; }
      .rk-table th { background: #f1f5f9; color: #1e293b; font-weight: 700; text-align: left; padding: 10px 12px; border-bottom: 1px solid #cbd5e1; white-space: nowrap; }
      .rk-table td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; vertical-align: middle; }
      .rk-table tbody tr:hover { background: #f8fafc; }
      .rk-table tfoot td { background: #f8fafc; font-weight: 700; border-top: 2px solid #cbd5e1; }
      .rk-num { text-align: center !important; }
      .rk-right { text-align: right !important; white-space: nowrap; }
      .rk-teacher-name { font-weight: 600; color: #0f172a; }
      .rk-teacher-nip { font-size: 0.78rem; color: #64748b; margin-top: 2px; }
      .rk-row-clickable { cursor: pointer; }

      .rk-pill { display: inline-block; padding: 2px 9px; border-radius: 999px; font-size: 0.78rem; font-weight: 600; }
      .rk-pill-hadir { background: #dcfce7; color: #166534; }
      .rk-pill-sakit { background: #fef3c7; color: #92400e; }
      .rk-pill-izin { background: #e0f2fe; color: #075985; }
      .rk-pill-dl { background: #ede9fe; color: #5b21b6; }
      .rk-pill-warn { background: #ffedd5; color: #9a3412; font-size: 0.72rem; margin-left: 4px; }
      .rk-pill-muted { background: #f1f5f9; color: #475569; font-size: 0.72rem; margin-left: 4px; }

      .rk-group-block { margin-bottom: 16px; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; }
      .rk-group-header { background: #f8fafc; padding: 10px 14px; font-weight: 700; font-size: 0.9rem; color: #1e293b; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; }
      .rk-empty { text-align: center; padding: 32px 16px; color: #64748b; font-size: 0.92rem; }
      .rk-rule-note { margin-top: 12px; padding: 10px 12px; background: #f8fafc; border-left: 3px solid #3b82f6; border-radius: 6px; font-size: 0.8rem; color: #475569; }
      .rk-sub-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 0.82rem; color: #475569; }
      .rk-chip-btn { padding: 5px 10px; border-radius: 6px; border: 1px solid #cbd5e1; background: #ffffff; color: #334155; font-size: 0.8rem; font-weight: 600; cursor: pointer; }
      .rk-chip-btn.active { background: #1e293b; color: #ffffff; border-color: #1e293b; }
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
      <div class="rk-wrap">
        <div class="rk-header">
          <div class="rk-title-group">
            <h2>Rekap &amp; Laporan Kehadiran Guru</h2>
            <p id="rk-header-periode">Memuat periode...</p>
          </div>
          <div class="rk-actions">
            <button type="button" class="rk-btn" id="rk-btn-refresh" title="Muat ulang data terbaru">&#8635; Muat Ulang</button>
            <button type="button" class="rk-btn rk-btn-primary" id="rk-btn-print">&#128424; Cetak A4</button>
            <button type="button" class="rk-btn rk-btn-pdf" id="rk-btn-pdf">&#128196; Unduh PDF</button>
            <button type="button" class="rk-btn rk-btn-docx" id="rk-btn-docx">&#128221; Unduh DOCX</button>
          </div>
        </div>

        <div class="rk-card">
          <div class="rk-mode-tabs" id="rk-mode-tabs">
            <button type="button" class="rk-mode-btn" data-mode="mingguan">Mingguan (Senin–Minggu)</button>
            <button type="button" class="rk-mode-btn" data-mode="bulanan">Bulanan</button>
            <button type="button" class="rk-mode-btn" data-mode="tahunan">Tahunan</button>
            <button type="button" class="rk-mode-btn" data-mode="custom">Rentang Custom</button>
          </div>

          <div class="rk-period-bar" id="rk-period-controls"></div>

          <div class="rk-filter-grid">
            <div class="rk-field">
              <label for="rk-search">Cari Nama / NIP</label>
              <input type="text" id="rk-search" class="rk-input" placeholder="Ketik nama guru atau NIP..." autocomplete="off">
            </div>
            <div class="rk-field">
              <label for="rk-kategori">Filter Kategori</label>
              <select id="rk-kategori" class="rk-select">
                <option value="Semua">Semua Kategori</option>
                <option value="Hadir">Hadir</option>
                <option value="Sakit">Sakit</option>
                <option value="Izin">Izin</option>
                <option value="Dinas Luar">Dinas Luar</option>
              </select>
            </div>
            <div class="rk-field">
              <label for="rk-sort">Sortir Urutan</label>
              <select id="rk-sort" class="rk-select">
                <option value="nama_asc">Nama (A - Z)</option>
                <option value="hadir_desc">Hadir Terbanyak</option>
                <option value="jam_desc">Jam Kerja Terlama</option>
                <option value="absen_desc">Ketidakhadiran Terbanyak</option>
              </select>
            </div>
          </div>
        </div>

        <div class="rk-kpi-grid" id="rk-kpi-grid"></div>

        <div class="rk-card">
          <div class="rk-view-bar">
            <div class="rk-view-tabs">
              <button type="button" class="rk-tab-btn" id="rk-tab-rekap" data-tab="rekap">
                Rekap Per Guru <span class="rk-tab-count" id="rk-count-rekap">0</span>
              </button>
              <button type="button" class="rk-tab-btn" id="rk-tab-detail" data-tab="detail">
                Log Detail Harian <span class="rk-tab-count" id="rk-count-detail">0</span>
              </button>
            </div>
            <div class="rk-sub-toggle" id="rk-detail-group-wrap" style="display:none;">
              <span>Kelompokkan:</span>
              <button type="button" class="rk-chip-btn" data-group="tanggal">Tanggal</button>
              <button type="button" class="rk-chip-btn" data-group="kategori">Kategori</button>
            </div>
          </div>

          <div id="rk-content-area"></div>

          <div class="rk-rule-note">
            <strong>Aturan Perhitungan:</strong>
            1 Hari Hadir / Dinas Luar = Datang+Pulang, Datang saja, atau Pulang saja.
            Durasi kerja menggabungkan <strong>Hadir</strong> &amp; <strong>Dinas Luar</strong>;
            lupa datang dihitung pukul <code>10:20</code>;
            lupa pulang hingga berganti hari dihitung pukul <code>13:10</code>
            (pengaman anti-minus: jika datang &gt; <code>13:10</code> dan lupa pulang, durasi <code>0 jam</code>).
          </div>
        </div>
      </div>
    `;

    bindStaticEvents();
    state.shellRendered = true;
  }

  function bindStaticEvents() {
    const container = getContainer();
    if (!container) return;

    // Mode periode
    const modeTabs = container.querySelector('#rk-mode-tabs');
    if (modeTabs) {
      modeTabs.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-mode]');
        if (!btn) return;
        state.mode = btn.getAttribute('data-mode');
        renderPeriodControls();
        updateDynamicView();
      });
    }

    // Pencarian real-time
    const searchInput = container.querySelector('#rk-search');
    if (searchInput) {
      searchInput.value = state.search;
      searchInput.addEventListener('input', function (e) {
        state.search = e.target.value;
        updateDynamicView();
      });
    }

    // Filter kategori real-time
    const katSelect = container.querySelector('#rk-kategori');
    if (katSelect) {
      katSelect.value = state.kategori;
      katSelect.addEventListener('change', function (e) {
        state.kategori = e.target.value;
        updateDynamicView();
      });
    }

    // Sortir real-time
    const sortSelect = container.querySelector('#rk-sort');
    if (sortSelect) {
      sortSelect.value = state.sortBy;
      sortSelect.addEventListener('change', function (e) {
        state.sortBy = e.target.value;
        updateDynamicView();
      });
    }

    // Tab Rekap vs Log Detail Harian
    container.querySelectorAll('[data-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.activeTab = btn.getAttribute('data-tab');
        updateDynamicView();
      });
    });

    // Grouping Log Detail (Tanggal vs Kategori)
    const groupWrap = container.querySelector('#rk-detail-group-wrap');
    if (groupWrap) {
      groupWrap.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-group]');
        if (!btn) return;
        state.detailGroupBy = btn.getAttribute('data-group');
        updateDynamicView();
      });
    }

    // Tombol Aksi
    const btnRefresh = container.querySelector('#rk-btn-refresh');
    if (btnRefresh) {
      btnRefresh.addEventListener('click', function () {
        updateDynamicView();
        showToast('Data rekap diperbarui.', 'info');
      });
    }

    const btnPrint = container.querySelector('#rk-btn-print');
    if (btnPrint) btnPrint.addEventListener('click', handlePrintA4);

    const btnPdf = container.querySelector('#rk-btn-pdf');
    if (btnPdf) btnPdf.addEventListener('click', handleExportPDF);

    const btnDocx = container.querySelector('#rk-btn-docx');
    if (btnDocx) btnDocx.addEventListener('click', handleExportDOCX);
  }

  function setExportButtonsLoading(loading, labelText) {
    const container = getContainer();
    if (!container) return;
    ['#rk-btn-print', '#rk-btn-pdf', '#rk-btn-docx'].forEach(function (sel) {
      const btn = container.querySelector(sel);
      if (btn) btn.disabled = !!loading;
    });
    const headerPeriode = container.querySelector('#rk-header-periode');
    if (headerPeriode && loading && labelText) {
      headerPeriode.setAttribute('data-prev', headerPeriode.textContent);
      headerPeriode.textContent = labelText;
    } else if (headerPeriode && !loading && headerPeriode.getAttribute('data-prev')) {
      headerPeriode.textContent = headerPeriode.getAttribute('data-prev');
      headerPeriode.removeAttribute('data-prev');
    }
  }

  function renderPeriodControls() {
    const container = getContainer();
    if (!container) return;

    // Tandai tombol mode aktif
    container.querySelectorAll('#rk-mode-tabs [data-mode]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-mode') === state.mode);
    });

    const bar = container.querySelector('#rk-period-controls');
    if (!bar) return;

    const nowYear = getWIBParts(new Date()).year;
    const yearOptions = [];
    for (let y = nowYear + 1; y >= nowYear - 6; y--) {
      yearOptions.push('<option value="' + y + '"' + (y === state.tahun ? ' selected' : '') + '>' + y + '</option>');
    }

    if (state.mode === 'mingguan') {
      const wk = getMondaySundayRange(state.weekAnchorDate);
      bar.innerHTML = `
        <div class="rk-period-nav">
          <button type="button" class="rk-btn" id="rk-week-prev">&lsaquo; Pekan Lalu</button>
          <input type="date" id="rk-week-anchor" class="rk-input" style="width:auto;" value="${escapeHtml(wk.start)}" title="Pilih tanggal pada pekan yang diinginkan">
          <button type="button" class="rk-btn" id="rk-week-next">Pekan Berikut &rsaquo;</button>
          <button type="button" class="rk-btn" id="rk-week-now">Pekan Ini</button>
        </div>
        <span class="rk-period-badge">Pekan ${wk.isoWeek}: ${escapeHtml(formatTanggalIndo(wk.start, true))} &ndash; ${escapeHtml(formatTanggalIndo(wk.end, true))}</span>
      `;

      bar.querySelector('#rk-week-prev').addEventListener('click', function () {
        state.weekAnchorDate = addDaysYMD(wk.start, -7);
        renderPeriodControls();
        updateDynamicView();
      });
      bar.querySelector('#rk-week-next').addEventListener('click', function () {
        state.weekAnchorDate = addDaysYMD(wk.start, 7);
        renderPeriodControls();
        updateDynamicView();
      });
      bar.querySelector('#rk-week-now').addEventListener('click', function () {
        state.weekAnchorDate = getTodayWIBStr();
        renderPeriodControls();
        updateDynamicView();
      });
      bar.querySelector('#rk-week-anchor').addEventListener('change', function (e) {
        if (e.target.value) {
          state.weekAnchorDate = e.target.value;
          renderPeriodControls();
          updateDynamicView();
        }
      });
    } else if (state.mode === 'bulanan') {
      const monthOpts = NAMA_BULAN.map(function (nama, idx) {
        return '<option value="' + idx + '"' + (idx === state.bulan ? ' selected' : '') + '>' + nama + '</option>';
      }).join('');

      bar.innerHTML = `
        <div class="rk-period-nav">
          <label for="rk-sel-bulan" style="font-size:0.84rem;font-weight:600;color:#334155;">Bulan:</label>
          <select id="rk-sel-bulan" class="rk-select" style="width:auto;min-width:140px;">${monthOpts}</select>
          <label for="rk-sel-tahun" style="font-size:0.84rem;font-weight:600;color:#334155;">Tahun:</label>
          <select id="rk-sel-tahun" class="rk-select" style="width:auto;min-width:96px;">${yearOptions.join('')}</select>
        </div>
        <span class="rk-period-badge">${escapeHtml(NAMA_BULAN[state.bulan] + ' ' + state.tahun)}</span>
      `;

      bar.querySelector('#rk-sel-bulan').addEventListener('change', function (e) {
        state.bulan = parseInt(e.target.value, 10);
        renderPeriodControls();
        updateDynamicView();
      });
      bar.querySelector('#rk-sel-tahun').addEventListener('change', function (e) {
        state.tahun = parseInt(e.target.value, 10);
        renderPeriodControls();
        updateDynamicView();
      });
    } else if (state.mode === 'tahunan') {
      bar.innerHTML = `
        <div class="rk-period-nav">
          <label for="rk-sel-tahun-only" style="font-size:0.84rem;font-weight:600;color:#334155;">Pilih Tahun:</label>
          <select id="rk-sel-tahun-only" class="rk-select" style="width:auto;min-width:110px;">${yearOptions.join('')}</select>
        </div>
        <span class="rk-period-badge">Tahun ${state.tahun} (01 Jan &ndash; 31 Des ${state.tahun})</span>
      `;

      bar.querySelector('#rk-sel-tahun-only').addEventListener('change', function (e) {
        state.tahun = parseInt(e.target.value, 10);
        renderPeriodControls();
        updateDynamicView();
      });
    } else {
      bar.innerHTML = `
        <div class="rk-period-nav">
          <label for="rk-custom-start" style="font-size:0.84rem;font-weight:600;color:#334155;">Dari:</label>
          <input type="date" id="rk-custom-start" class="rk-input" style="width:auto;" value="${escapeHtml(state.customStart)}">
          <label for="rk-custom-end" style="font-size:0.84rem;font-weight:600;color:#334155;">Sampai:</label>
          <input type="date" id="rk-custom-end" class="rk-input" style="width:auto;" value="${escapeHtml(state.customEnd)}">
        </div>
        <span class="rk-period-badge">${escapeHtml(formatTanggalIndo(state.customStart))} &ndash; ${escapeHtml(formatTanggalIndo(state.customEnd))}</span>
      `;

      bar.querySelector('#rk-custom-start').addEventListener('change', function (e) {
        if (e.target.value) {
          state.customStart = e.target.value;
          if (state.customEnd && state.customStart > state.customEnd) {
            state.customEnd = state.customStart;
          }
          renderPeriodControls();
          updateDynamicView();
        }
      });
      bar.querySelector('#rk-custom-end').addEventListener('change', function (e) {
        if (e.target.value) {
          state.customEnd = e.target.value;
          if (state.customStart && state.customEnd < state.customStart) {
            state.customStart = state.customEnd;
          }
          renderPeriodControls();
          updateDynamicView();
        }
      });
    }
  }

  function renderKategoriPill(kat) {
    if (kat === 'Hadir') return '<span class="rk-pill rk-pill-hadir">Hadir</span>';
    if (kat === 'Sakit') return '<span class="rk-pill rk-pill-sakit">Sakit</span>';
    if (kat === 'Izin') return '<span class="rk-pill rk-pill-izin">Izin</span>';
    if (kat === 'Dinas Luar') return '<span class="rk-pill rk-pill-dl">Dinas Luar</span>';
    return '<span class="rk-pill rk-pill-muted">' + escapeHtml(kat) + '</span>';
  }

  function renderRekapTableHtml(data) {
    if (!data.rows.length) {
      return '<div class="rk-empty">Tidak ada data guru yang sesuai dengan filter pada periode ini.</div>';
    }

    const bodyHtml = data.rows.map(function (r, idx) {
      return `
        <tr class="rk-row-clickable" data-inspect-name="${escapeHtml(r.nama)}" title="Klik untuk melihat log detail ${escapeHtml(r.nama)}">
          <td class="rk-num">${idx + 1}</td>
          <td>
            <div class="rk-teacher-name">${escapeHtml(r.nama)}</div>
            <div class="rk-teacher-nip">NIP. ${escapeHtml(r.nip)}</div>
          </td>
          <td class="rk-num"><span class="rk-pill rk-pill-hadir">${r.hadir}</span></td>
          <td class="rk-num"><span class="rk-pill rk-pill-sakit">${r.sakit}</span></td>
          <td class="rk-num"><span class="rk-pill rk-pill-izin">${r.izin}</span></td>
          <td class="rk-num"><span class="rk-pill rk-pill-dl">${r.dl}</span></td>
          <td class="rk-right"><strong>${escapeHtml(formatDurasi(r.totalMenit))}</strong></td>
          <td class="rk-right">${escapeHtml(formatRataPekan(r.rataMenitPerPekan))}</td>
        </tr>
      `;
    }).join('');

    return `
      <div class="rk-table-wrap">
        <table class="rk-table">
          <thead>
            <tr>
              <th class="rk-num" style="width:48px;">No</th>
              <th>Nama &amp; NIP</th>
              <th class="rk-num">Hadir</th>
              <th class="rk-num">Sakit</th>
              <th class="rk-num">Izin</th>
              <th class="rk-num">Dinas Luar</th>
              <th class="rk-right">Total Jam Kerja</th>
              <th class="rk-right">Rata-rata / Pekan</th>
            </tr>
          </thead>
          <tbody>${bodyHtml}</tbody>
          <tfoot>
            <tr>
              <td colspan="2" class="rk-right">TOTAL / RATA-RATA (${data.rows.length} Guru)</td>
              <td class="rk-num">${data.totals.hadir}</td>
              <td class="rk-num">${data.totals.sakit}</td>
              <td class="rk-num">${data.totals.izin}</td>
              <td class="rk-num">${data.totals.dl}</td>
              <td class="rk-right">${escapeHtml(formatDurasi(data.totals.totalMenit))}</td>
              <td class="rk-right">${escapeHtml(formatRataPekan(data.totals.avgMenitPerPekanPerGuru))}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    `;
  }

  function renderDetailLogsHtml(data) {
    if (!data.details.length) {
      return '<div class="rk-empty">Belum ada log presensi harian yang sesuai dengan filter pada periode ini.</div>';
    }

    const groups = new Map();

    if (state.detailGroupBy === 'kategori') {
      const order = ['Hadir', 'Dinas Luar', 'Sakit', 'Izin'];
      order.forEach(function (k) { groups.set(k, []); });
      data.details.forEach(function (item) {
        if (!groups.has(item.kategori)) groups.set(item.kategori, []);
        groups.get(item.kategori).push(item);
      });
    } else {
      data.details.forEach(function (item) {
        if (!groups.has(item.tanggal)) groups.set(item.tanggal, []);
        groups.get(item.tanggal).push(item);
      });
    }

    let html = '';
    groups.forEach(function (items, groupKey) {
      if (!items.length) return;
      const headerTitle = state.detailGroupBy === 'kategori'
        ? groupKey
        : formatTanggalIndo(groupKey, true);

      const rowsHtml = items.map(function (log, idx) {
        const isKerja = log.kategori === 'Hadir' || log.kategori === 'Dinas Luar';
        const jamDatangTxt = isKerja
          ? (log.jamDatangAsli !== null
              ? formatMinutesToClock(log.jamDatangAsli)
              : '<span class="rk-pill rk-pill-warn">' + escapeHtml(log.noteIn || 'Est. 10:20') + '</span>')
          : (log.jamDatangAsli !== null ? formatMinutesToClock(log.jamDatangAsli) : '-');

        const jamPulangTxt = isKerja
          ? (log.jamPulangAsli !== null
              ? formatMinutesToClock(log.jamPulangAsli)
              : '<span class="rk-pill ' + (log.noteOut === 'Belum Pulang' ? 'rk-pill-muted' : 'rk-pill-warn') + '">' +
                  escapeHtml(log.noteOut || '-') +
                '</span>')
          : '-';

        return `
          <tr>
            <td class="rk-num">${idx + 1}</td>
            ${state.detailGroupBy === 'kategori' ? '<td style="white-space:nowrap;">' + escapeHtml(formatTanggalIndo(log.tanggal)) + '</td>' : ''}
            <td>
              <div class="rk-teacher-name">${escapeHtml(log.nama)}</div>
              <div class="rk-teacher-nip">NIP. ${escapeHtml(log.nip)}</div>
            </td>
            <td class="rk-num">${renderKategoriPill(log.kategori)}</td>
            <td class="rk-num">${jamDatangTxt}</td>
            <td class="rk-num">${jamPulangTxt}</td>
            <td class="rk-right"><strong>${isKerja ? escapeHtml(formatDurasiRingkas(log.durasiMenit)) : '-'}</strong></td>
            <td>${escapeHtml(log.catatan || log.statusWaktu || '-')}</td>
          </tr>
        `;
      }).join('');

      html += `
        <div class="rk-group-block">
          <div class="rk-group-header">
            <span>${escapeHtml(headerTitle)}</span>
            <span class="rk-pill rk-pill-muted">${items.length} catatan</span>
          </div>
          <div class="rk-table-wrap" style="border:none;border-radius:0;">
            <table class="rk-table">
              <thead>
                <tr>
                  <th class="rk-num" style="width:44px;">No</th>
                  ${state.detailGroupBy === 'kategori' ? '<th>Tanggal</th>' : ''}
                  <th>Nama &amp; NIP</th>
                  <th class="rk-num">Kategori</th>
                  <th class="rk-num">Datang</th>
                  <th class="rk-num">Pulang</th>
                  <th class="rk-right">Durasi</th>
                  <th>Keterangan</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        </div>
      `;
    });

    return html;
  }

  function updateDynamicView() {
    const container = getContainer();
    if (!container || !state.shellRendered) return;

    const data = computeRekapData();

    // Update header periode
    const headerPeriode = container.querySelector('#rk-header-periode');
    if (headerPeriode && !state.exporting) {
      headerPeriode.textContent =
        'Periode: ' + data.range.fullTitle + ' • ' +
        data.range.totalHari + ' hari (' + data.range.jumlahPekan.toFixed(2).replace('.', ',') + ' pekan)';
    }

    // Update KPI Cards
    const kpiGrid = container.querySelector('#rk-kpi-grid');
    if (kpiGrid) {
      kpiGrid.innerHTML = `
        <div class="rk-kpi">
          <div class="rk-kpi-label">Guru Ditampilkan</div>
          <div class="rk-kpi-val">${data.rows.length}</div>
          <div class="rk-kpi-sub">dari ${data.totalMasterGuru} guru terdaftar</div>
        </div>
        <div class="rk-kpi">
          <div class="rk-kpi-label">Total Hadir</div>
          <div class="rk-kpi-val" style="color:#166534;">${data.totals.hadir}</div>
          <div class="rk-kpi-sub">hari kehadiran</div>
        </div>
        <div class="rk-kpi">
          <div class="rk-kpi-label">Dinas Luar</div>
          <div class="rk-kpi-val" style="color:#5b21b6;">${data.totals.dl}</div>
          <div class="rk-kpi-sub">hari tugas luar</div>
        </div>
        <div class="rk-kpi">
          <div class="rk-kpi-label">Sakit / Izin</div>
          <div class="rk-kpi-val" style="color:#92400e;">${data.totals.sakit} / ${data.totals.izin}</div>
          <div class="rk-kpi-sub">total ${data.totals.sakit + data.totals.izin} ketidakhadiran</div>
        </div>
        <div class="rk-kpi">
          <div class="rk-kpi-label">Rata-rata / Pekan</div>
          <div class="rk-kpi-val" style="color:#1d4ed8;">${escapeHtml(formatRataPekan(data.totals.avgMenitPerPekanPerGuru))}</div>
          <div class="rk-kpi-sub">Total: ${escapeHtml(formatDurasiRingkas(data.totals.totalMenit))}</div>
        </div>
      `;
    }

    // Update Tab aktif & counter
    const countRekap = container.querySelector('#rk-count-rekap');
    const countDetail = container.querySelector('#rk-count-detail');
    if (countRekap) countRekap.textContent = String(data.rows.length);
    if (countDetail) countDetail.textContent = String(data.details.length);

    container.querySelectorAll('[data-tab]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === state.activeTab);
    });

    const groupWrap = container.querySelector('#rk-detail-group-wrap');
    if (groupWrap) {
      groupWrap.style.display = state.activeTab === 'detail' ? 'inline-flex' : 'none';
      groupWrap.querySelectorAll('[data-group]').forEach(function (btn) {
        btn.classList.toggle('active', btn.getAttribute('data-group') === state.detailGroupBy);
      });
    }

    // Render area konten
    const contentArea = container.querySelector('#rk-content-area');
    if (contentArea) {
      if (state.activeTab === 'rekap') {
        contentArea.innerHTML = renderRekapTableHtml(data);
        // Klik baris guru untuk membuka Log Detail Harian guru tersebut
        contentArea.querySelectorAll('tr[data-inspect-name]').forEach(function (tr) {
          tr.addEventListener('click', function () {
            const nama = tr.getAttribute('data-inspect-name') || '';
            state.search = nama;
            state.activeTab = 'detail';
            const searchInput = container.querySelector('#rk-search');
            if (searchInput) searchInput.value = nama;
            updateDynamicView();
          });
        });
      } else {
        contentArea.innerHTML = renderDetailLogsHtml(data);
      }
    }
  }

  /* ==========================================================================
   * 9. LIFECYCLE MODUL (init, onShow, onHide) & REGISTRASI
   * ========================================================================== */

  function initDefaultDates() {
    const now = getWIBParts(new Date());
    state.tahun = now.year;
    state.bulan = now.month - 1;
    state.weekAnchorDate = now.dateStr;
    state.customStart = now.year + '-' + String(now.month).padStart(2, '0') + '-01';
    state.customEnd = now.dateStr;
  }

  function init() {
    if (state.initialized) return;
    injectStyles();
    initDefaultDates();
    renderShell();
    renderPeriodControls();
    updateDynamicView();
    state.initialized = true;
  }

  function onShow() {
    if (!state.initialized) {
      init();
      return;
    }
    if (!state.shellRendered || !document.querySelector('#view-rekap .rk-wrap')) {
      renderShell();
      renderPeriodControls();
    }
    updateDynamicView();
  }

  function onHide() {
    const frame = document.getElementById('rk-print-iframe');
    if (frame) frame.remove();
  }

  // Daftarkan modul ke App
  if (window.App && typeof window.App.registerModule === 'function') {
    window.App.registerModule(MODULE_ID, {
      init: init,
      onShow: onShow,
      onHide: onHide
    });
  } else {
    console.error('[mod-rekap] App.registerModule tidak ditemukan. Pastikan js/app.js dimuat lebih dulu.');
  }
})();