(() => {
  const files = new Map(); // key -> {key, kind, id, rk, name, course, checked, status}
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const course = () => (location.pathname.match(/\/(?:c|w)\/([^/]+)/) || [])[1] || "other";
  const account = () => (location.pathname.match(/\/u\/(\d+)/) || [])[1] || new URLSearchParams(location.search).get("authuser") || "0";

  function parse(href) {
    let u; try { u = new URL(href); } catch { return null; }
    const rk = u.searchParams.get("resourcekey"), office = u.searchParams.get("rtpof") === "true";
    let m;
    if (u.hostname === "docs.google.com" && (m = u.pathname.match(/\/(document|spreadsheets|presentation)(?:\/u\/\d+)?\/d\/([\w-]{15,})/)))
      return { kind: m[1], id: m[2], rk, office };
    if (u.hostname === "drive.google.com") {
      if (u.pathname.includes("/folders/")) return null;
      m = u.pathname.match(/\/file(?:\/u\/\d+)?\/d\/([\w-]{15,})/);
      const id = m ? m[1] : (/\/(open|uc)$/.test(u.pathname) && u.searchParams.get("id"));
      if (id) return { kind: "file", id, rk };
    }
    return null;
  }

  // Several ways to fetch the same file, best guess first. An uploaded .docx often has a
  // docs.google.com link (rtpof=true) but can't be "exported", only downloaded from Drive.
  function urlsFor(f) {
    const id = f.id;
    const raw = [
      // exactly what Drive's own download button requests
      `https://drive.usercontent.google.com/download?id=${id}&export=download`,
      `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`,
      `https://drive.google.com/uc?export=download&id=${id}&confirm=t`,
    ];
    const exp = {
      document: `https://docs.google.com/document/d/${id}/export?format=docx`,
      spreadsheets: `https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`,
      presentation: `https://docs.google.com/presentation/d/${id}/export/pptx?`,
    };
    const list = f.kind === "file" ? [...raw, exp.document, exp.presentation, exp.spreadsheets]
      : f.office ? [...raw, exp[f.kind]] : [exp[f.kind], ...raw];
    const accounts = [...new Set([account(), "0", "1", "2", "3"])];
    const rk = f.rk ? "&resourcekey=" + encodeURIComponent(f.rk) : "";
    return accounts.flatMap((n, i) => (i ? [f.kind === "file" || f.office ? raw[0] : exp[f.kind]] : f.kind === "file" || f.office ? raw : [exp[f.kind], raw[0]])
      .map(u => u + "&authuser=" + n + rk));
  }

  function nameOf(a) {
    const t = (a.innerText || "").split("\n").map(s => s.trim()).filter(Boolean)[0];
    return t || a.getAttribute("aria-label") || a.title || "";
  }

  function scan() {
    let changed = false;
    for (const a of document.querySelectorAll("a[href]")) {
      if (!a.getClientRects().length) continue; // skip hidden views of other classes
      const p = parse(a.href);
      if (!p) continue;
      const key = course() + "|" + p.id, name = nameOf(a), old = files.get(key);
      if (!old) { files.set(key, { ...p, key, name: name || "File " + p.id.slice(0, 8), course: course(), checked: true, status: "" }); changed = true; }
      else if (name && old.name.startsWith("File ")) { old.name = name; changed = true; }
    }
    if (changed) render();
  }

  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
  <style>
    * { box-sizing: border-box; font-family: system-ui, sans-serif; }
    #fab { position: fixed; right: 20px; bottom: 84px; z-index: 2147483647; background: #1a73e8; color: #fff; border: 0; border-radius: 24px; padding: 12px 18px; font-size: 14px; font-weight: 600; cursor: pointer; box-shadow: 0 2px 8px #0004; }
    #panel { position: fixed; right: 20px; bottom: 136px; z-index: 2147483647; width: 360px; max-height: calc(100vh - 150px); overflow-y: auto; background: #fff; color: #202124; border-radius: 14px; box-shadow: 0 4px 24px #0004; display: flex; flex-direction: column; font-size: 13px; }
    #panel[hidden] { display: none; }
    header, footer, .tools { padding: 10px 14px; }
    header { font-size: 15px; font-weight: 600; display: flex; justify-content: space-between; align-items: center; }
    .tools { display: flex; flex-direction: column; gap: 8px; border-bottom: 1px solid #e8eaed; }
    .row { display: flex; gap: 6px; }
    input[type=text] { width: 100%; padding: 7px 9px; border: 1px solid #dadce0; border-radius: 8px; background: #fff; color: #202124; }
    button.s { background: #f1f3f4; color: #202124; border: 0; border-radius: 8px; padding: 7px 10px; cursor: pointer; font-size: 12px; }
    #list { overflow-y: auto; flex: 1; min-height: 110px; }
    .f { display: flex; gap: 10px; align-items: center; padding: 8px 14px; cursor: pointer; }
    .f:hover { background: #f8f9fa; }
    .f span { flex: 1; overflow-wrap: anywhere; }
    .f small { color: #5f6368; max-width: 110px; }
    .empty { padding: 20px 14px; color: #5f6368; line-height: 1.5; }
    footer { border-top: 1px solid #e8eaed; }
    label.fold { display: block; color: #5f6368; margin-bottom: 8px; }
    label.fold input { margin-top: 4px; }
    #go { width: 100%; background: #1a73e8; color: #fff; border: 0; border-radius: 9px; padding: 10px; font-weight: 600; cursor: pointer; }
    button:disabled { opacity: .5; cursor: default !important; }
  </style>
  <button id="fab">⬇ Download files</button>
  <div id="panel" hidden>
    <header>Classroom files <button class="s" id="close">✕</button></header>
    <div class="tools">
      <div class="row"><button class="s" id="expand">Find all files (opens posts)</button><button class="s" id="clear">Clear list</button></div>
      <input type="text" id="search" placeholder="Search, e.g. .docx or lecture">
      <div class="row"><button class="s" id="all">Select all</button><button class="s" id="none">Select none</button></div>
    </div>
    <div id="list"></div>
    <footer>
      <label class="fold">Save to Downloads /<input type="text" id="folder"></label>
      <button id="go"></button>
    </footer>
  </div>`;
  const $ = id => root.getElementById(id);
  let busy = false, folderFor = null;

  const mine = () => [...files.values()].filter(f => f.course === course());
  const shown = () => mine().filter(f => f.name.toLowerCase().includes($("search").value.trim().toLowerCase()));

  function render() {
    if ($("panel").hidden) return;
    if (folderFor !== course()) {
      folderFor = course();
      $("folder").value = document.title.replace(/^(Classwork for |People in |Stream for )/i, "").replace(/\s*[-–|]\s*Google Classroom$/i, "").trim() || "Classroom files";
    }
    const list = $("list"), vis = shown();
    list.textContent = "";
    if (!vis.length) {
      const d = document.createElement("div"); d.className = "empty";
      d.textContent = mine().length ? "No files match your search." : "No files found yet. Open the Classwork tab and click “Find all files”, or open posts yourself and scroll. Files appear here as they load.";
      list.append(d);
    }
    for (const f of vis) {
      const l = document.createElement("label"); l.className = "f";
      const c = document.createElement("input"); c.type = "checkbox"; c.checked = f.checked; c.disabled = busy;
      c.onchange = () => { f.checked = c.checked; count(); };
      const s = document.createElement("span"); s.textContent = f.name;
      const t = document.createElement("small"); t.textContent = f.status;
      l.append(c, s, t); list.append(l);
    }
    count();
  }
  function count() {
    const n = shown().filter(f => f.checked).length;
    $("go").textContent = busy ? "Downloading…" : `Download ${n} file${n === 1 ? "" : "s"}`;
    $("go").disabled = busy || !n;
  }

  let stop = false, expanding = false;
  async function expandAll() {
    if (expanding) { stop = true; return; }
    expanding = true; stop = false;
    const b = $("expand"), label = b.textContent, start = course(), seen = new WeakSet();
    try {
      for (let idle = 0; idle < 3 && !stop && course() === start; ) {
        const next = [...document.querySelectorAll('[aria-expanded="false"]')].find(e =>
          !seen.has(e) && e.getClientRects().length && !e.hasAttribute("aria-haspopup") &&
          !e.closest('header, nav, [role=navigation], [role=menu], [role=menubar], [role=combobox], [role=listbox]') &&
          !e.matches('[role=combobox], input') &&
          !/more options|menu|filter|account|apps/i.test(e.getAttribute("aria-label") || ""));
        b.textContent = "Searching… (click to stop)";
        if (next) {
          idle = 0; seen.add(next);
          next.scrollIntoView({ block: "center" }); next.click();
        } else {
          idle++;
          const links = [...document.querySelectorAll("a[href]")].filter(e => e.getClientRects().length);
          links.at(-1)?.scrollIntoView();
        }
        await sleep(900); scan();
      }
    } finally { expanding = false; b.textContent = label; }
  }

  async function download() {
    const todo = shown().filter(f => f.checked);
    busy = true;
    todo.forEach(f => f.status = "waiting");
    render();
    let port;
    try { port = chrome.runtime.connect(); } catch {
      busy = false; todo.forEach(f => f.status = "refresh this page"); return render();
    }
    const waiters = new Map();
    port.onMessage.addListener(m => waiters.get(m.key)?.(m));
    port.onDisconnect.addListener(() => waiters.forEach(w => w({ ok: false, error: "interrupted, try again" })));
    const ping = setInterval(() => { try { port.postMessage({ type: "ping" }); } catch {} }, 15000);
    const folder = $("folder").value, queue = [...todo];
    // One request at a time per worker, 3 workers: fast without tripping Google's rate limits
    const byUrl = new Set();
    await Promise.all([0, 1, 2].map(async () => {
      for (let f; (f = queue.shift()); ) {
        f.status = "downloading…"; render();
        let r, first;
        for (const url of urlsFor(f)) {
          r = await new Promise(res => {
            waiters.set(f.key, res);
            try { port.postMessage({ type: "download", key: f.key, url, folder }); }
            catch { res({ ok: false, error: "interrupted, try again" }); }
          });
          first ||= r.error;
          if (r.ok || /interrupted|USER_CANCELED|FILE_/.test(r.error || "")) break;
          await sleep(300);
        }
        waiters.delete(f.key);
        f.status = r.ok ? "✅ done" : "❌ " + (first || r.error || "failed");
        if (r.ok) f.checked = false;
        render();
        await sleep(400);
      }
    }));
    clearInterval(ping); port.disconnect();
    busy = false; render();
  }

  $("fab").onclick = () => { $("panel").hidden = !$("panel").hidden; scan(); render(); };
  $("close").onclick = () => { $("panel").hidden = true; };
  $("expand").onclick = expandAll;
  $("clear").onclick = () => { if (busy) return; mine().forEach(f => files.delete(f.key)); render(); };
  $("search").oninput = render;
  $("all").onclick = () => { if (busy) return; shown().forEach(f => f.checked = true); render(); };
  $("none").onclick = () => { if (busy) return; shown().forEach(f => f.checked = false); render(); };
  $("go").onclick = download;

  document.body.append(host);
  let last = course();
  setInterval(() => {
    scan();
    if (course() !== last) { last = course(); render(); }
  }, 1200);
})();
