// ExtensionPay 3.1.3 — integración para WEBTALKER (MV3)
importScripts('lib/ExtPay.js');
const extpay = ExtPay('webtalker');
extpay.startBackground();

// WEBTALKER · service worker (MV3)

// Abre el Side Panel al pulsar el icono (esto también concede activeTab a la pestaña actual)
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

// Parada centralizada: chrome.tts.stop() detiene la voz actual y vacía toda la cola.
// Se repite brevemente para cubrir el caso de una llamada speak() que estuviera
// llegando al motor justo cuando Chrome comunica el cierre del panel.
function stopPanelActivity() {
  try { chrome.tts.stop(); } catch (_) {}
  setTimeout(() => { try { chrome.tts.stop(); } catch (_) {} }, 100);
  setTimeout(() => { try { chrome.tts.stop(); } catch (_) {} }, 300);

  chrome.tabs.query({}, (tabs) => {
    for (const t of tabs) {
      if (t.id == null) continue;
      chrome.tabs.sendMessage(t.id, { type: 'WT_PICKER', on: false }).catch(() => {});
    }
  });
}

// Chrome 142+: evento oficial que se dispara al cerrar el Side Panel.
// Es más fiable que depender únicamente de pagehide/beforeunload o del puerto.
if (chrome.sidePanel.onClosed) {
  chrome.sidePanel.onClosed.addListener(() => {
    stopPanelActivity();
  });
}

// Compatibilidad y respaldo: si el documento del panel se descarga y se rompe
// su conexión, también detenemos inmediatamente la locución.
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'wt-panel') return;
  port.onDisconnect.addListener(() => {
    stopPanelActivity();
  });
});

chrome.runtime.onInstalled.addListener(async () => {
  const supported = ['es', 'en', 'fr', 'de', 'it', 'pt', 'zh', 'ro', 'ja'];
  const browserLang = (chrome.i18n.getUILanguage?.() || 'es').split('-')[0].toLowerCase();
  const defaultUi = supported.includes(browserLang) ? browserLang : 'es';

  const { wt_settings } = await chrome.storage.local.get('wt_settings');
  if (!wt_settings) {
    await chrome.storage.local.set({
      wt_settings: {
        lang: 'auto',
        uiLang: defaultUi,
        gender: 'female',
        voiceName: 'auto',
        rate: 1,
        volume: 1,
        muted: false,
        theme: 'light',
        introCollapsed: false,
      },
    });
  }
});