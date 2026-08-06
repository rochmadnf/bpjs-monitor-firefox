const API_BASE = "https://api.telegram.org";

const DEFAULT_TIMEOUT = 15000;

/**
 * Build Telegram API URL
 */
function buildApiUrl(token, method) {
  return `${API_BASE}/bot${token}/${method}`;
}

/**
 * Membuat FormData dasar
 */
function createFormData(config) {
  const form = new FormData();

  form.append("chat_id", config.chatId);

  if (config.threadId) {
    form.append("message_thread_id", config.threadId);
  }

  return form;
}

/**
 * Request ke Telegram dengan timeout
 */
async function requestTelegram(url, body, timeout = DEFAULT_TIMEOUT) {
  const controller = new AbortController();

  const timer = setTimeout(() => {
    controller.abort();
  }, timeout);

  try {
    const response = await fetch(url, {
      method: "POST",
      body,
      signal: controller.signal,
    });

    let result;

    try {
      result = await response.json();
    } catch {
      throw {
        status: response.status,
        description: "Invalid response from Telegram.",
      };
    }

    if (!response.ok || !result.ok) {
      throw {
        status: response.status,
        description: result.description ?? "Telegram request failed.",
      };
    }

    return result;
  } catch (error) {
    if (error.name === "AbortError") {
      throw {
        status: 408,
        description: "Request timeout.",
      };
    }

    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Kirim pesan text
 */
export async function sendMessage(config, text) {
  const form = createFormData(config);

  form.append("text", text);

  return requestTelegram(buildApiUrl(config.botToken, "sendMessage"), form);
}

/**
 * Test koneksi Telegram
 */
export async function testConnection(config) {
  return sendMessage(config, "✅ BPJS Monitor\n\nConfiguration successful.");
}

/**
 * Kirim file JSON
 */
export async function sendDocument(config, filename, payload, caption = "") {
  const blob = new Blob([JSON.stringify(payload, null, 4)], {
    type: "application/json",
  });

  const form = createFormData(config);

  form.append("caption", caption);

  form.append("document", blob, filename);

  return requestTelegram(buildApiUrl(config.botToken, "sendDocument"), form);
}

/**
 * Ubah error Telegram menjadi pesan yang mudah dipahami
 */
export function getTelegramError(error) {
  switch (error.status) {
    case 400:
      return "Chat ID atau Topic ID tidak valid.";

    case 401:
      return "Bot Token tidak valid.";

    case 403:
      return "Bot belum ditambahkan ke grup atau tidak memiliki izin.";

    case 404:
      return "Method Telegram tidak ditemukan.";

    case 408:
      return "Request timeout. Periksa koneksi internet.";

    case 429:
      return "Terlalu banyak request ke Telegram. Silakan coba beberapa saat lagi.";

    case 500:
    case 502:
    case 503:
      return "Server Telegram sedang bermasalah.";

    default:
      return error.description ?? "Terjadi kesalahan yang tidak diketahui.";
  }
}
