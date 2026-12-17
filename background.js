const pending = new Map();  // url -> job, until Chrome asks for a filename
const rejected = new Set(); // ids that turned out to be an error page; never leave these on disk
function discard(id) {
  chrome.downloads.cancel(id, () => {
    void chrome.runtime.lastError;
    chrome.downloads.removeFile(id, () => {
      void chrome.runtime.lastError;
      chrome.downloads.erase({ id });
    });
  });
}
const active = new Map();   // download id -> job

const clean = s => (s || "").replace(/[\\/:*?"<>|~\x00-\x1f]/g, "_").replace(/^[.\s]+|[.\s]+$/g, "").slice(0, 100) || "Classroom files";

function finish(job, ok, error) {
  if (job.done) return;
  job.done = true;
  pending.delete(job.url);
  try { job.port.postMessage({ key: job.key, ok, error }); } catch (e) {}
}

chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  const job = item.byExtensionId === chrome.runtime.id && (active.get(item.id) || pending.get(item.url));
  if (!job) return suggest();
  pending.delete(item.url);
  if (item.mime === "text/html") {
    rejected.add(item.id);
    active.delete(item.id);
    discard(item.id);
    suggest();
    finish(job, false, "no access, or downloading is disabled");
    return;
  }
  const name = item.filename.split(/[\\/]/).pop();
  suggest({ filename: job.folder + "/" + name, conflictAction: "uniquify" });
});

chrome.downloads.onChanged.addListener(d => {
  if (rejected.has(d.id) && d.state?.current === "complete") return discard(d.id);
  const job = active.get(d.id);
  if (!job || !d.state || d.state.current === "in_progress") return;
  active.delete(d.id);
  finish(job, d.state.current === "complete", d.error?.current || "download failed");
});

chrome.runtime.onConnect.addListener(port => {
  port.onMessage.addListener(msg => {
    if (msg.type !== "download") return;  // other messages are keep-alive pings
    const job = { url: msg.url, key: msg.key, folder: clean(msg.folder), port };
    pending.set(job.url, job);
    chrome.downloads.download({ url: job.url }, id => {
      if (id === undefined) return finish(job, false, chrome.runtime.lastError?.message);
      if (rejected.has(id)) return;
      active.set(id, job);
      // the download may have ended before we learned its id
      chrome.downloads.search({ id }, ([i]) => {
        if (i && i.state !== "in_progress") { active.delete(id); finish(job, i.state === "complete", i.error); }
      });
    });
  });
});
