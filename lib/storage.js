const api = globalThis.browser ?? globalThis.chrome;

export const DEFAULT_CONFIG = {
  botToken: "",
  chatId: "",
  threadId: "",
  enabled: true,
  debug: false,
  sendAsDocument: true,
};

const STORAGE_KEY = "config";

export async function loadConfig() {
  const result = await api.storage.local.get(STORAGE_KEY);

  return {
    ...DEFAULT_CONFIG,
    ...(result[STORAGE_KEY] || {}),
  };
}

export async function saveConfig(config) {
  await api.storage.local.set({
    [STORAGE_KEY]: {
      ...DEFAULT_CONFIG,
      ...config,
    },
  });
}

export async function resetConfig() {
  await api.storage.local.remove(STORAGE_KEY);
}

export async function isConfigured() {
  const config = await loadConfig();

  return config.botToken.trim() !== "" && config.chatId.trim() !== "";
}

export function validateConfig(config) {
  if (!config.botToken.trim()) {
    throw new Error("Bot Token wajib diisi.");
  }

  if (!config.chatId.trim()) {
    throw new Error("Chat ID wajib diisi.");
  }

  if (!/^[-0-9]+$/.test(config.chatId)) {
    throw new Error("Chat ID tidak valid.");
  }

  if (config.threadId && !/^[0-9]+$/.test(config.threadId)) {
    throw new Error("Topic ID tidak valid.");
  }

  return true;
}
