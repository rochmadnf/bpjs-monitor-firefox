(() => {
  "use strict";

  const TARGET_ENDPOINT = "/EntriDaftarDokkel/getPeserta";
  const POLLING_INTERVAL = 300;
  const MAX_WAIT_TIME = 30000;

  let lastFingerprint = "";
  let installed = false;

  waitForJQuery();

  function waitForJQuery() {
    const startedAt = Date.now();

    const timer = setInterval(() => {
      if (installed) {
        clearInterval(timer);
        return;
      }

      const $ = window.jQuery;

      if ($?.ajax) {
        clearInterval(timer);
        installHook($);
        return;
      }

      if (Date.now() - startedAt >= MAX_WAIT_TIME) {
        clearInterval(timer);
        console.warn("[BPJS Monitor] jQuery was not detected.");
      }
    }, POLLING_INTERVAL);
  }

  function installHook($) {
    if (installed || $.ajax.__bpjsMonitorHooked === true) {
      installed = true;
      return;
    }

    const originalAjax = $.ajax;

    function wrappedAjax(options = {}) {
      const originalSuccess = options.success;

      options.success = function (...args) {
        const result =
          typeof originalSuccess === "function"
            ? originalSuccess.apply(this, args)
            : undefined;

        try {
          const url = String(options.url || "");

          if (!url.includes(TARGET_ENDPOINT)) {
            return result;
          }

          queueMicrotask(processPeserta);
        } catch (error) {
          console.error("[BPJS Monitor]", error);
        }

        return result;
      };

      return originalAjax.call(this, options);
    }

    Object.defineProperty(wrappedAjax, "__bpjsMonitorHooked", {
      value: true,
      configurable: false,
      enumerable: false,
      writable: false,
    });

    $.ajax = wrappedAjax;
    installed = true;

    console.info("[BPJS Monitor] AJAX hook installed.");
  }

  function processPeserta() {
    try {
      const peserta = window.dataPesertaCari;

      if (!peserta || typeof peserta !== "object") {
        return;
      }

      const fingerprint = JSON.stringify(peserta);

      if (fingerprint === lastFingerprint) {
        return;
      }

      lastFingerprint = fingerprint;

      window.postMessage(
        {
          type: "BPJS_MONITOR",
          payload: structuredClone(peserta),
        },
        window.location.origin,
      );
    } catch (error) {
      console.error("[BPJS Monitor]", error);
    }
  }
})();
