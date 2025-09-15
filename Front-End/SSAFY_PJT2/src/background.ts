chrome.runtime.onInstalled.addListener(() => {
  console.log('[BG] Extension installed');
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "OPEN_OPTIONS") {
    console.log("[bg] OPEN_OPTIONS");
    chrome.runtime.openOptionsPage();
  }
});