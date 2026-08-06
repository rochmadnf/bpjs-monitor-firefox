import { loadConfig, saveConfig, validateConfig } from "../lib/storage.js";

const api = globalThis.browser ?? globalThis.chrome;

const form = document.getElementById("configForm");

const botToken = document.getElementById("botToken");
const chatId = document.getElementById("chatId");
const threadId = document.getElementById("threadId");

const enabled = document.getElementById("enabled");
const sendAsDocument = document.getElementById("sendAsDocument");
const debug = document.getElementById("debug");

const btnSave = document.getElementById("btnSave");
const btnTest = document.getElementById("btnTest");

const status = document.getElementById("status");
const message = document.getElementById("message");

initialize();

async function initialize() {
  try {
    const config = await loadConfig();

    botToken.value = config.botToken ?? "";
    chatId.value = config.chatId ?? "";
    threadId.value = config.threadId ?? "";

    enabled.checked = Boolean(config.enabled);
    sendAsDocument.checked = Boolean(config.sendAsDocument);
    debug.checked = Boolean(config.debug);

    updateStatus(config);

    message.textContent = "Configuration loaded.";
  } catch (error) {
    console.error(error);
    message.textContent = error.message;
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  setBusy(true);

  try {
    const config = {
      botToken: botToken.value.trim(),
      chatId: chatId.value.trim(),
      threadId: threadId.value.trim(),
      enabled: enabled.checked,
      sendAsDocument: sendAsDocument.checked,
      debug: debug.checked,
    };

    validateConfig(config);

    await saveConfig(config);

    updateStatus(config);

    message.textContent = "Configuration saved.";
  } catch (error) {
    console.error(error);
    message.textContent = error.message;
  } finally {
    setBusy(false);
  }
});

btnTest.addEventListener("click", async () => {
  setBusy(true);

  try {
    const config = {
      botToken: botToken.value.trim(),
      chatId: chatId.value.trim(),
      threadId: threadId.value.trim(),
      enabled: enabled.checked,
      sendAsDocument: sendAsDocument.checked,
      debug: debug.checked,
    };

    validateConfig(config);

    await saveConfig(config);

    const response = await api.runtime.sendMessage({
      action: "TEST_TELEGRAM",
    });

    if (response?.ok) {
      message.textContent = "Test message sent successfully.";
    } else {
      message.textContent = "Failed to send test message.";
    }
  } catch (error) {
    console.error(error);
    message.textContent = error.message;
  } finally {
    setBusy(false);
  }
});

function updateStatus(config) {
  const ready = config.enabled && config.botToken && config.chatId;

  status.classList.toggle("online", ready);
  status.classList.toggle("offline", !ready);

  status.textContent = ready ? "Connected" : "Not Configured";
}

function setBusy(busy) {
  btnSave.disabled = busy;
  btnTest.disabled = busy;

  botToken.disabled = busy;
  chatId.disabled = busy;

  enabled.disabled = busy;
  sendAsDocument.disabled = busy;
  debug.disabled = busy;
}
