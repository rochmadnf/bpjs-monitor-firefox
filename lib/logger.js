const PREFIX = "[BPJS Monitor]";

let debugEnabled = false;

function format(level, args) {
  return [`${PREFIX} [${level}]`, ...args];
}

export function setDebug(enabled) {
  debugEnabled = Boolean(enabled);
}

export function isDebugEnabled() {
  return debugEnabled;
}

export const logger = {
  debug(...args) {
    if (!debugEnabled) return;
    console.debug(...format("DEBUG", args));
  },

  info(...args) {
    if (!debugEnabled) return;
    console.info(...format("INFO", args));
  },

  warn(...args) {
    if (!debugEnabled) return;
    console.warn(...format("WARN", args));
  },

  error(...args) {
    console.error(...format("ERROR", args));
  },
};
