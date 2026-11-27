/**
 * ============================================================================
 * KONFIGURASI GLOBAL APLIKASI: PRESENSI GURU — SMP N 1 MEKARJAYA
 * Mengatur URL Web App Google Apps Script & Base Path Aset
 * ============================================================================
 */

window.DEFAULT_API_URL = "https://script.google.com/macros/s/AKfycbwdI6_Movl0MAgv0GgQaQB2DmDb1NYAABkto1L0OvvMuI7sgmwk0eJwIcqOGy2ypdCL/exec";
window.APP_BASE_URL = "https://script.google.com/macros/s/AKfycbwdI6_Movl0MAgv0GgQaQB2DmDb1NYAABkto1L0OvvMuI7sgmwk0eJwIcqOGy2ypdCL/exec";

window.AppConfig = (function () {
  const STORAGE_KEYS = {
    API_URL: "presensi_mekarjaya_api_url",
    SETUP_VERIFIED: "presensi_mekarjaya_setup_verified"
  };

  function isValidHttpUrl(url) {
    if (!url || typeof url !== "string") return false;
    const trimmed = url.trim();
    if (!trimmed || trimmed === "https://script.google.com/macros/s/AKfycbwdI6_Movl0MAgv0GgQaQB2DmDb1NYAABkto1L0OvvMuI7sgmwk0eJwIcqOGy2ypdCL/exec" return false;
    return /^https?:\/\/.+/i.test(trimmed);
  }

  function getApiUrl() {
    try {
      const localUrl = localStorage.getItem(STORAGE_KEYS.API_URL);
      if (isValidHttpUrl(localUrl)) {
        return localUrl.trim();
      }
    } catch (e) {
      // Abaikan jika akses localStorage dibatasi
    }
    return isValidHttpUrl(window.DEFAULT_API_URL)
      ? window.DEFAULT_API_URL.trim()
      : "";
  }

  function setApiUrl(newUrl) {
    try {
      const trimmed = String(newUrl || "").trim();
      if (isValidHttpUrl(trimmed)) {
        localStorage.setItem(STORAGE_KEYS.API_URL, trimmed);
      } else {
        localStorage.removeItem(STORAGE_KEYS.API_URL);
      }
    } catch (e) {
      // Abaikan error penyimpanan
    }
  }

  function isApiConfigured() {
    return Boolean(getApiUrl());
  }

  function resolveAssetUrl(path) {
    if (!path) return "";
    const str = String(path).trim();
    if (
      str.startsWith("data:") ||
      str.startsWith("blob:") ||
      /^https?:\/\//i.test(str)
    ) {
      return str;
    }
    const base = String(window.APP_BASE_URL || "").trim().replace(/\/+$/, "");
    const cleanPath = str.replace(/^\/+/, "");
    return base ? base + "/" + cleanPath : cleanPath;
  }

  function isSetupVerified() {
    try {
      return localStorage.getItem(STORAGE_KEYS.SETUP_VERIFIED) === "true";
    } catch (e) {
      return false;
    }
  }

  function setSetupVerified(flag) {
    try {
      if (flag) {
        localStorage.setItem(STORAGE_KEYS.SETUP_VERIFIED, "true");
      } else {
        localStorage.removeItem(STORAGE_KEYS.SETUP_VERIFIED);
      }
    } catch (e) {
      // Abaikan error penyimpanan
    }
  }

  return {
    STORAGE_KEYS: STORAGE_KEYS,
    getApiUrl: getApiUrl,
    setApiUrl: setApiUrl,
    isApiConfigured: isApiConfigured,
    resolveAssetUrl: resolveAssetUrl,
    isSetupVerified: isSetupVerified,
    setSetupVerified: setSetupVerified
  };
})();
