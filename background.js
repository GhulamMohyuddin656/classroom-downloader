// Google serves these files to a normal tab but not to chrome.downloads.download(),
// so each link is opened in a background tab, which is closed once we know the outcome.
const pending = new Map();  // url -> job, until a download or a web page arrives
const active = new Map();   // download id -> job

const clean = s => (s || "").replace(/[\\/:*?"<>|~\x00-\x1f]/g, "_").replace(/^[.\s]+|[.\s]+$/g, "").slice(0, 100) || "Classroom files";

function finish(job, ok, error) {
  if (job.done) return;
  job.done = true;
  clearTimeout(job.timer);
  if (pending.get(job.url) === job) pending.delete(job.url);
  if (job.tabId !== undefined) chrome.tabs.remove(job.tabId).catch(() => {});
  try { job.port.postMessage({ key: job.key, ok, error }); } catch (e) {}
}

function discard(id) {
  chrome.downloads.cancel(id, () => {
    void chrome.runtime.lastError;
    chrome.downloads.removeFile(id, () => {
      void chrome.runtime.lastError;
      chrome.downloads.erase({ id });
    });
  });
}

const where = url => {
  try { const u = new URL(url); return " (" + u.host + u.pathname.replace(/[\w-]{20,}/g, "…") + ")"; } catch (e) { return ""; }
};

chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  const job = pending.get(item.url);
  if (!job) return suggest();
  pending.delete(item.url);
  clearTimeout(job.timer);
  if (item.mime === "text/html") {
    discard(item.id);
    suggest();
    return finish(job, false, "Google returned a web page" + where(item.finalUrl || item.url));
  }
  active.set(item.id, job);
  const name = item.filename.split(/[\\/]/).pop();
  suggest({ filename: job.folder + "/" + name, conflictAction: "uniquify" });
  // it may already have ended
  chrome.downloads.search({ id: item.id }, ([i]) => {
    if (i && i.state !== "in_progress") { active.delete(item.id); finish(job, i.state === "complete", i.error); }
  });
});

chrome.downloads.onChanged.addListener(d => {
  const job = active.get(d.id);
  if (!job || !d.state || d.state.current === "in_progress") return;
  active.delete(d.id);
  finish(job, d.state.current === "complete", d.error?.current || "download failed");
});

// A file download never commits a navigation. If a page commits, we got a page instead of the file.
chrome.webNavigation.onCommitted.addListener(e => {
  if (e.frameId !== 0 || !/^https?:/.test(e.url)) return;
  for (const job of pending.values())
    if (job.tabId === e.tabId) return finish(job, false, "Google returned a web page" + where(e.url));
});

// A download aborts its navigation and then shows up in onDeterminingFilename within moments.
// If the navigation failed and no download follows, move on instead of waiting out the full timeout.
chrome.webNavigation.onErrorOccurred.addListener(e => {
  if (e.frameId !== 0) return;
  for (const job of pending.values())
    if (job.tabId === e.tabId) {
      clearTimeout(job.timer);
      job.timer = setTimeout(() => finish(job, false, "Google didn't send the file"), 5000);
    }
});

chrome.runtime.onConnect.addListener(port => {
  port.onMessage.addListener(async msg => {
    if (msg.type !== "download") return;  // other messages are keep-alive pings
    const job = { url: msg.url, key: msg.key, folder: clean(msg.folder), port };
    pending.set(job.url, job);
    job.timer = setTimeout(() => finish(job, false, "Google didn't respond"), 25000);
    try {
      const tab = await chrome.tabs.create({ url: "about:blank", active: false, windowId: port.sender?.tab?.windowId });
      job.tabId = tab.id;
      if (job.done) return chrome.tabs.remove(tab.id);
      await chrome.tabs.update(tab.id, { url: job.url });
    } catch (e) { finish(job, false, String(e.message || e)); }
  });
});
