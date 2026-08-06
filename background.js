import { enqueue } from "./lib/queue.js";
import { loadConfig, validateConfig } from "./lib/storage.js";
import { getTelegramError, sendDocument, sendMessage } from "./lib/telegram.js";

const api = globalThis.browser ?? globalThis.chrome;

if (!api?.runtime || !api?.storage) {
  throw new Error("WebExtension API is not available.");
}

const STATE_KEY = "bpjsMonitorState";
const DEFAULT_TEST_MESSAGE = "✅ BPJS Monitor\n\nConfiguration successful.";
const DUPLICATE_TRACKER = {
  queued: "",
};

let statePromise = readState();

api.runtime.onMessage.addListener((message, sender) => {
  if (!message || typeof message !== "object") {
    return undefined;
  }

  switch (message.action) {
    case "SEND_TELEGRAM":
      return handleSendTelegram(message.payload, sender);

    case "TEST_TELEGRAM":
      return handleTestTelegram();

    default:
      return undefined;
  }
});

async function handleSendTelegram(payload) {
  const config = await loadConfig();

  if (!config.enabled) {
    return { ok: false, skipped: true, reason: "disabled" };
  }

  validateConfig(config);

  const normalizedPayload = normalizePayload(payload);

  if (!normalizedPayload) {
    return { ok: false, skipped: true, reason: "empty-payload" };
  }

  const fingerprint = buildFingerprint(normalizedPayload);
  const state = await statePromise;

  if (
    fingerprint === state.lastDeliveredFingerprint ||
    fingerprint === DUPLICATE_TRACKER.queued
  ) {
    return { ok: true, skipped: true, reason: "duplicate" };
  }

  DUPLICATE_TRACKER.queued = fingerprint;

  try {
    await enqueueTelegramTask(async () => {
      await sendPayload(config, normalizedPayload);
      await persistState({
        ...state,
        lastDeliveredFingerprint: fingerprint,
        lastDeliveredAt: new Date().toISOString(),
      });
    });

    return { ok: true, sent: true };
  } catch (error) {
    const friendly = formatTelegramError(error);
    console.error("[BPJS Monitor] Telegram send failed:", friendly, error);
    throw error;
  } finally {
    if (DUPLICATE_TRACKER.queued === fingerprint) {
      DUPLICATE_TRACKER.queued = "";
    }
  }
}

async function handleTestTelegram() {
  const config = await loadConfig();
  validateConfig(config);

  await enqueueTelegramTask(async () => {
    await sendMessage(config, DEFAULT_TEST_MESSAGE);
  });

  return { ok: true, sent: true };
}

async function sendPayload(config, payload) {
  const filename = buildFilename(payload);

  if (config.sendAsDocument !== false) {
    await sendDocument(
      config,
      filename,
      payload,
      "Data Peserta BPJS [" + payload.nama + "_" + payload.noKartu + "]",
    );
    return;
  }

  await sendMessage(config, formatPayloadAsText(payload));
}

function enqueueTelegramTask(task) {
  return new Promise((resolve, reject) => {
    enqueue(async () => {
      try {
        const result = await task();
        resolve(result);
      } catch (error) {
        reject(error);
        throw error;
      }
    });
  });
}

function normalizePayload(payload) {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  if (Array.isArray(payload)) {
    return payload.length > 0 ? payload : null;
  }

  return Object.keys(payload).length > 0 ? payload : null;
}

function buildFingerprint(payload) {
  return stableStringify(payload);
}

function stableStringify(value) {
  const seen = new WeakSet();

  const walk = (input) => {
    if (input === null || typeof input !== "object") {
      return input;
    }

    if (seen.has(input)) {
      throw new Error("Circular payload is not supported.");
    }

    seen.add(input);

    if (Array.isArray(input)) {
      return input.map(walk);
    }

    const output = {};
    for (const key of Object.keys(input).sort()) {
      output[key] = walk(input[key]);
    }
    return output;
  };

  return JSON.stringify(walk(value));
}

function buildFilename(payload) {
  const noKartu = sanitizeFilenamePart(
    firstNonEmpty(
      payload?.noKartu,
      payload?.no_kartu,
      payload?.noKartuBpjs,
      payload?.noKartuBPJS,
      payload?.nik,
      "peserta",
    ),
  );

  const nama = sanitizeFilenamePart(
    firstNonEmpty(
      payload?.nama,
      payload?.namaPasien,
      payload?.nama_peserta,
      payload?.namaPeserta,
      "tanpa_nama",
    ),
  );

  return `peserta_${noKartu}_${nama}.json`;
}

function formatPayloadAsText(payload) {
  const summary = [];

  const fields = [
    ["No. Kartu", payload?.noKartu ?? payload?.no_kartu],
    ["NIK", payload?.nik],
    ["Nama", payload?.nama ?? payload?.namaPasien ?? payload?.nama_peserta],
    [
      "Tanggal Lahir",
      payload?.tglLahir ?? payload?.tanggalLahir ?? payload?.tgl_lahir,
    ],
    ["Jenis Kelamin", payload?.jenisKelamin ?? payload?.jk],
    ["Status Peserta", payload?.statusPeserta ?? payload?.status_peserta],
    ["Hak Kelas", payload?.hakKelas ?? payload?.kelasRawat ?? payload?.kelas],
    ["Faskes", payload?.faskes ?? payload?.namaFaskes ?? payload?.ppk],
    ["Alamat", payload?.alamat],
    ["No. HP", payload?.noHp ?? payload?.telepon ?? payload?.phone],
  ];

  for (const [label, value] of fields) {
    const text = normalizeTextValue(value);
    if (text) {
      summary.push(`${label}: ${text}`);
    }
  }

  if (summary.length === 0) {
    return JSON.stringify(payload, null, 2);
  }

  return ["Data Peserta BPJS", "", ...summary].join("\n");
}

function formatTelegramError(error) {
  if (error && typeof error === "object" && "status" in error) {
    return getTelegramError(error);
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Terjadi kesalahan yang tidak diketahui.";
}

function normalizeTextValue(value) {
  if (value === null || value === undefined) {
    return "";
  }

  const text = String(value).trim();
  return text;
}

function firstNonEmpty(...values) {
  for (const value of values) {
    const text = normalizeTextValue(value);
    if (text) {
      return text;
    }
  }

  return "";
}

function sanitizeFilenamePart(value) {
  const safe = normalizeTextValue(value)
    .replace(/[<>:"/\\|?*\u0000-\u001F]+/g, "_")
    .replace(/\s+/g, "_")
    .replace(/^_+|_+$/g, "");

  if (!safe) {
    return "unknown";
  }

  return safe.slice(0, 80);
}

async function readState() {
  const result = await api.storage.local.get(STATE_KEY);

  return {
    lastDeliveredFingerprint: "",
    lastDeliveredAt: "",
    ...(result[STATE_KEY] || {}),
  };
}

async function persistState(state) {
  await api.storage.local.set({
    [STATE_KEY]: state,
  });

  statePromise = Promise.resolve(state);
}
