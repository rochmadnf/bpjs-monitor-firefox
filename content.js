(() => {
  "use strict";

  const api = globalThis.browser ?? globalThis.chrome;

  if (!api?.runtime) {
    return;
  }

  const SCRIPT_ID = "bpjs-monitor-inject-script";

  injectScript();
  registerMessageListener();

  function injectScript() {
    if (document.getElementById(SCRIPT_ID)) {
      return;
    }

    const script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.src = api.runtime.getURL("inject.js");
    script.async = false;

    script.onload = () => {
      script.remove();
    };

    script.onerror = () => {
      console.error("[BPJS Monitor] Failed to inject inject.js");
      script.remove();
    };

    (document.head || document.documentElement).appendChild(script);
  }

  function registerMessageListener() {
    window.addEventListener(
      "message",
      async (event) => {
        if (event.source !== window) return;

        const data = event.data;

        if (!data || typeof data !== "object") return;
        if (data.type !== "BPJS_MONITOR") return;
        if (!data.payload) return;

        try {
          await api.runtime.sendMessage({
            action: "SEND_TELEGRAM",
            payload: data.payload,
          });
        } catch (error) {
          console.error("[BPJS Monitor] Failed to send message.", error);
        }
      },
      false,
    );
  }
})();
