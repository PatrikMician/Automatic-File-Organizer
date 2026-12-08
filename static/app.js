"use strict";

const $ = (s) => document.querySelector(s);
let state = { path: "", items: [], selected: new Set(), sort: { key: "name", dir: 1 }, filter: "", view: "details", tile: 96 };
let lastPlanKey = "";

const ICONS = {
  "Složka": "📁", "Obrázky": "🖼️", "Dokumenty": "📄", "Hudba": "🎵", "Videa": "🎬",
  "Archivy": "🗜️", "Kód": "💻", "Programy": "⚙️", "Ostatní": "📦",
};

// ------------------------------------------------------------- pomocné
async function api(url, opts = {}) {
  const res = await fetch(url, opts);
  let data = null;
  try { data = await res.json(); } catch (_) { /* ne-JSON odpověď */ }
  if (!res.ok) throw new Error((data && data.error) || `Chyba ${res.status}`);
  return data;
}
const post = (url, body) => api(url, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});

function fmtSize(n) {
  if (n == null) return "—";
  const u = ["B", "KB", "MB", "GB"]; let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(i ? 1 : 0)} ${u[i]}`;
}
function toast(msg, error = false) {
  const t = $("#toast");
  t.textContent = msg; t.className = "toast show" + (error ? " error" : "");
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.className = "toast"), 2800);
}
function esc(s) { const d = document.createElement("div"); d.textContent = s; return d.innerHTML; }
// Vlastní dialog místo prompt()/confirm() (ty ve vlastním okně aplikace nemusí fungovat).
function ask({ title, message = "", input = false, value = "", ok = "OK", danger = false }) {
  return new Promise((resolve) => {
    const dlg = $("#dlg-ask"), inp = $("#ask-input"), btn = $("#ask-ok");
    $("#ask-title").textContent = title; $("#ask-msg").textContent = message;
    $("#ask-msg").hidden = !message;
    inp.hidden = !input; inp.value = value;
    btn.textContent = ok; btn.classList.toggle("danger", danger);
    dlg.returnValue = "";
    $("#ask-cancel").onclick = () => dlg.close("cancel");
    dlg.onclose = () => resolve(dlg.returnValue === "ok" ? (input ? inp.value.trim() : true) : null);
    dlg.showModal();
    if (input) { inp.focus(); inp.select(); }
  });
}
const guard = (fn) => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message, true); } };

// ------------------------------------------------------------- načtení
async function load(path = state.path) {
  const data = await api(`/api/list?path=${encodeURIComponent(path)}`);
  state.path = data.path; state.items = data.items; state.selected.clear();
  renderCrumbs(data.breadcrumbs); renderList(); loadTree(); loadStats();
}

function renderCrumbs(crumbs) {
  const el = $("#breadcrumbs"); el.innerHTML = "";
  crumbs.forEach((c, i) => {
    if (i) el.insertAdjacentHTML("beforeend", '<span class="sep">›</span>');
    const b = document.createElement("button");
    b.textContent = c.name; b.onclick = guard(() => load(c.path));
    el.appendChild(b);
  });
}

// ------------------------------------------------------------- pohledy a řazení (jako v Průzkumníku)
const VIEWS = [
  { id: "xl", label: "Největší ikony", icon: "🖼️", kind: "grid", tile: 240 },
  { id: "lg", label: "Velké ikony", icon: "🖼️", kind: "grid", tile: 160 },
  { id: "md", label: "Střední ikony", icon: "▫️", kind: "grid", tile: 96 },
  { id: "sm", label: "Malé ikony", icon: "▪️", kind: "small" },
  { id: "list", label: "Seznam", icon: "☰", kind: "list" },
  { id: "details", label: "Podrobnosti", icon: "▤", kind: "details" },
  { id: "tiles", label: "Dlaždice", icon: "▦", kind: "tiles" },
  { id: "content", label: "Obsah", icon: "≣", kind: "content" },
];
const SORTS = [["name", "Název"], ["modified", "Datum změny"], ["category", "Typ"], ["size", "Velikost"]];
const PREF_KEY = "organizer-prefs-v1";
const TILE_MIN = 64, TILE_MAX = 300;
const viewDef = () => VIEWS.find((v) => v.id === state.view) || VIEWS.find((v) => v.id === "details");

function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(PREF_KEY) || "{}");
    if (VIEWS.some((v) => v.id === p.view)) state.view = p.view;
    if (p.tile >= TILE_MIN && p.tile <= TILE_MAX) state.tile = p.tile;
    if (SORTS.some(([k]) => k === p.sortKey)) state.sort.key = p.sortKey;
    if (p.sortDir === 1 || p.sortDir === -1) state.sort.dir = p.sortDir;
  } catch (_) { /* úložiště nemusí být dostupné */ }
}
function savePrefs() {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify({ view: state.view, tile: state.tile, sortKey: state.sort.key, sortDir: state.sort.dir }));
  } catch (_) { /* nevadí */ }
}

function sortedItems() {
  const { key, dir } = state.sort;
  const f = state.filter.toLowerCase();
  const byName = (a, b) => a.name.localeCompare(b.name, "cs", { numeric: true, sensitivity: "base" });
  return state.items.filter((i) => i.name.toLowerCase().includes(f)).sort((a, b) => {
    if (a.is_dir !== b.is_dir) return a.is_dir ? -1 : 1;   // složky vždy nahoře
    let r;
    if (key === "name") r = byName(a, b);
    else if (key === "modified") r = a.mtime - b.mtime;
    else if (key === "size") r = (a.size ?? -1) - (b.size ?? -1);
    else r = a.category.localeCompare(b.category, "cs") || a.ext.localeCompare(b.ext);
    return r ? r * dir : byName(a, b);
  });
}

function iconEl(it) {
  const s = document.createElement("span");
  s.className = "ico"; s.textContent = ICONS[it.category] || "📦";
  return s;
}
function thumbEl(it, px, useImg) {
  if (!(useImg && !it.is_dir && it.category === "Obrázky")) return iconEl(it);
  const im = document.createElement("img");
  const want = px * (window.devicePixelRatio || 1);
  const s = want <= 128 ? 128 : want <= 256 ? 256 : 512;   // několik velikostí kvůli mezipaměti
  im.loading = "lazy"; im.alt = "";
  im.src = `/api/thumb?path=${encodeURIComponent(it.path)}&s=${s}&v=${it.mtime}`;
  im.addEventListener("error", () => im.replaceWith(iconEl(it)));
  return im;
}

function onItemClick(it, e) {
  if (e.ctrlKey || e.metaKey) {
    state.selected.has(it.path) ? state.selected.delete(it.path) : state.selected.add(it.path);
  } else {
    state.selected.clear(); state.selected.add(it.path);
  }
  refreshSelection(); updateStatus();
}
function refreshSelection() {
  document.querySelectorAll("[data-path]").forEach((el) => el.classList.toggle("selected", state.selected.has(el.dataset.path)));
}
const openItem = (it) => guard(() => (it.is_dir ? load(it.path) : openFile(it)))();

function detailsRow(it) {
  const tr = document.createElement("tr");
  tr.dataset.path = it.path;
  tr.innerHTML = `
    <td><div class="name-cell"><span class="icon">${ICONS[it.category] || "📦"}</span>${esc(it.name)}</div></td>
    <td>${esc(it.category)}</td>
    <td class="num">${fmtSize(it.size)}</td>
    <td>${esc(it.modified)}</td>`;
  tr.onclick = (e) => onItemClick(it, e);
  tr.ondblclick = () => openItem(it);
  return tr;
}

function gridItem(it, v) {
  const el = document.createElement("div");
  el.className = "gi"; el.dataset.path = it.path;
  el.title = `${it.name}\n${it.category}${it.size != null ? " · " + fmtSize(it.size) : ""}\n${it.modified}`;
  const px = ["xl", "lg", "md"].includes(v.id) ? state.tile : { sm: 24, list: 20, tiles: 48, content: 40 }[v.id];
  const useImg = !["sm", "list"].includes(v.id);
  const thumb = document.createElement("div"); thumb.className = "thumb";
  thumb.appendChild(thumbEl(it, px, useImg));
  const text = document.createElement("div"); text.className = "gtext";
  let meta = "";
  if (v.id === "tiles") meta = `<div class="gmeta">${esc(it.category)}</div>` + (it.size != null ? `<div class="gmeta">${fmtSize(it.size)}</div>` : "");
  if (v.id === "content") meta = `<div class="gmeta">${esc(it.category)}${it.size != null ? " · " + fmtSize(it.size) : ""} · ${esc(it.modified)}</div>`;
  text.innerHTML = `<div class="gname">${esc(it.name)}</div>${meta}`;
  el.append(thumb, text);
  el.onclick = (e) => onItemClick(it, e);
  el.ondblclick = () => openItem(it);
  return el;
}

function renderList() {
  const items = sortedItems(), v = viewDef(), isDetails = v.kind === "details";
  const body = $("#file-list"), grid = $("#grid");
  body.innerHTML = ""; grid.innerHTML = "";
  $("#empty").hidden = items.length > 0;
  document.querySelector("table.files").hidden = !isDetails;
  grid.hidden = isDetails;
  grid.className = "grid v-" + v.id;
  grid.style.setProperty("--tile", state.tile + "px");
  for (const it of items) (isDetails ? body : grid).appendChild(isDetails ? detailsRow(it) : gridItem(it, v));
  refreshSelection(); updateStatus(); renderToolbarUI();
}

function renderToolbarUI() {
  const v = viewDef();
  document.querySelectorAll("#dd-view .mi").forEach((b) => b.classList.toggle("on", b.dataset.view === v.id));
  document.querySelectorAll("#dd-sort .mi[data-sort]").forEach((b) => b.classList.toggle("on", b.dataset.sort === state.sort.key));
  document.querySelectorAll("#dd-sort .mi[data-dir]").forEach((b) => b.classList.toggle("on", +b.dataset.dir === state.sort.dir));
  document.querySelectorAll("th[data-sort]").forEach((th) => {
    th.classList.toggle("sorted-asc", th.dataset.sort === state.sort.key && state.sort.dir === 1);
    th.classList.toggle("sorted-desc", th.dataset.sort === state.sort.key && state.sort.dir === -1);
  });
  $("#size-wrap").hidden = v.kind !== "grid";
  $("#tile-size").value = state.tile;
}

function closeMenus() { document.querySelectorAll(".dd .menu").forEach((m) => (m.hidden = true)); }
function buildMenus() {
  const sortMenu = $("#dd-sort .menu"), viewMenu = $("#dd-view .menu");
  sortMenu.innerHTML = SORTS.map(([k, l]) => `<button class="mi" data-sort="${k}"><span class="dot"></span>${l}</button>`).join("")
    + '<hr><button class="mi" data-dir="1"><span class="dot"></span>Vzestupně</button>'
    + '<button class="mi" data-dir="-1"><span class="dot"></span>Sestupně</button>';
  viewMenu.innerHTML = VIEWS.map((v) => `<button class="mi" data-view="${v.id}"><span class="dot"></span><span class="mi-ico">${v.icon}</span>${v.label}</button>`).join("");
  sortMenu.onclick = (e) => {
    const b = e.target.closest(".mi"); if (!b) return;
    if (b.dataset.sort) state.sort.key = b.dataset.sort;
    if (b.dataset.dir) state.sort.dir = +b.dataset.dir;
    savePrefs(); renderList();
  };
  viewMenu.onclick = (e) => {
    const b = e.target.closest(".mi"); if (!b) return;
    const v = VIEWS.find((x) => x.id === b.dataset.view);
    state.view = v.id; if (v.tile) state.tile = v.tile;
    savePrefs(); renderList();
  };
  for (const [btn, dd] of [["#btn-sort", "#dd-sort"], ["#btn-view", "#dd-view"]]) {
    $(btn).onclick = (e) => {
      e.stopPropagation();
      const menu = $(dd + " .menu"), open = menu.hidden;
      closeMenus(); menu.hidden = !open;
    };
  }
  document.addEventListener("click", closeMenus);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenus(); });

  // velikost ikon: posuvník a Ctrl + kolečko myši
  const apply = (n, final) => {
    state.tile = Math.max(TILE_MIN, Math.min(TILE_MAX, n));
    $("#grid").style.setProperty("--tile", state.tile + "px"); $("#tile-size").value = state.tile;
    if (final) { savePrefs(); renderList(); }
  };
  $("#tile-size").oninput = (e) => apply(+e.target.value, false);
  $("#tile-size").onchange = (e) => apply(+e.target.value, true);
  $("#dropzone").addEventListener("wheel", (e) => {
    if (!e.ctrlKey || viewDef().kind !== "grid") return;
    e.preventDefault();
    apply(state.tile + (e.deltaY < 0 ? 16 : -16), false);
    clearTimeout(buildMenus._t); buildMenus._t = setTimeout(() => apply(state.tile, true), 250);
  }, { passive: false });
  $("#dropzone").addEventListener("click", (e) => {   // klik do prázdného místa zruší výběr
    if (e.target.id === "dropzone" || e.target.id === "grid") { state.selected.clear(); refreshSelection(); updateStatus(); }
  });
}

function updateStatus() {
  const n = state.items.length, s = state.selected.size;
  $("#status").textContent = `${n} položek` + (s ? ` · vybráno ${s}` : "");
}

async function loadTree() {
  const t = await api("/api/tree");
  const el = $("#tree"); el.innerHTML = "";
  const build = (node, parent) => {
    const row = document.createElement("div");
    row.className = "tree-item" + (node.path === state.path ? " active" : "");
    row.textContent = "📁 " + node.name;
    row.onclick = guard(() => load(node.path));
    parent.appendChild(row);
    if (node.children.length) {
      const box = document.createElement("div"); box.className = "tree-children";
      node.children.forEach((c) => build(c, box)); parent.appendChild(box);
    }
  };
  build(t, el);
}

async function loadStats() {
  const s = await api(`/api/stats?path=${encodeURIComponent(state.path)}`);
  const el = $("#stats");
  if (!s.total) { el.innerHTML = '<div class="stat-row muted">Žádné soubory</div>'; return; }
  el.innerHTML = Object.entries(s.counts).sort((a, b) => b[1] - a[1]).map(([k, v]) =>
    `<div class="stat-row"><span>${ICONS[k] || "📦"} ${esc(k)}</span>
     <div class="stat-bar"><i style="width:${(v / s.total) * 100}%"></i></div><span class="n">${v}</span></div>`).join("");
}

// ------------------------------------------------------------- náhled souboru
function openFile(it) {
  const url = `/api/preview?path=${encodeURIComponent(it.path)}`;
  $("#view-title").textContent = it.name;
  const body = $("#view-body"); body.innerHTML = "";
  if (["Obrázky"].includes(it.category) && it.ext !== "heic") body.innerHTML = `<img src="${url}" alt="">`;
  else if (it.category === "Videa") body.innerHTML = `<video src="${url}" controls></video>`;
  else if (it.category === "Hudba") body.innerHTML = `<audio src="${url}" controls></audio>`;
  else if (["txt", "md", "py", "js", "html", "css", "json", "csv", "xml", "sql"].includes(it.ext)) {
    fetch(url).then((r) => r.text()).then((t) => { const p = document.createElement("pre"); p.textContent = t.slice(0, 20000); body.appendChild(p); });
  } else body.innerHTML = `<p>Pro tento typ není náhled. <a href="/api/download?path=${encodeURIComponent(it.path)}">Stáhnout soubor</a></p>`;
  $("#dlg-view").showModal();
}

// ------------------------------------------------------------- akce
const selectedOne = () => {
  if (state.selected.size !== 1) { toast("Vyber právě jednu položku", true); return null; }
  return [...state.selected][0];
};

$("#btn-up").onclick = guard(() => load(state.path.split("/").slice(0, -1).join("/")));
$("#btn-upload").onclick = () => $("#file-input").click();
$("#file-input").onchange = guard(async (e) => { await upload(e.target.files); e.target.value = ""; });

$("#btn-mkdir").onclick = guard(async () => {
  const name = await ask({ title: "Nová složka", input: true, ok: "Vytvořit" });
  if (!name) return;
  await post("/api/mkdir", { path: state.path, name });
  await load();
});
$("#btn-rename").onclick = guard(async () => {
  const p = selectedOne(); if (!p) return;
  const old = p.split("/").pop();
  const name = await ask({ title: "Přejmenovat", input: true, value: old, ok: "Přejmenovat" });
  if (!name || name === old) return;
  await post("/api/rename", { path: p, name });
  await load();
});
$("#btn-delete").onclick = guard(async () => {
  if (!state.selected.size) return toast("Nic není vybráno", true);
  if (!(await ask({ title: "Smazat položky", message: `Opravdu smazat ${state.selected.size} položek? Tuto akci nelze vrátit.`, ok: "Smazat", danger: true }))) return;
  await post("/api/delete", { paths: [...state.selected] });
  toast("Smazáno"); await load();
});
$("#btn-undo").onclick = guard(async () => {
  if (!(await ask({ title: "Zpět", message: "Vrátit poslední automatické uspořádání?", ok: "Vrátit" }))) return;
  const r = await post("/api/organize/undo", {});
  toast(`Vráceno ${r.restored} souborů`); await load();
});

document.querySelectorAll("th[data-sort]").forEach((th) => {
  th.onclick = () => {
    const k = th.dataset.sort;
    state.sort = { key: k, dir: state.sort.key === k ? -state.sort.dir : 1 };
    savePrefs(); renderList();
  };
});
$("#search").oninput = (e) => { state.filter = e.target.value; renderList(); };

// ------------------------------------------------------------- nahrávání (drag & drop)
async function upload(files) {
  if (!files.length) return;
  const fd = new FormData(); fd.append("path", state.path);
  [...files].forEach((f) => fd.append("files", f));
  const r = await api("/api/upload", { method: "POST", body: fd });
  toast(`Nahráno souborů: ${r.saved}`); await load();
}
const dz = $("#dropzone");
["dragenter", "dragover"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add("dragging"); }));
["dragleave", "drop"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove("dragging"); }));
dz.addEventListener("drop", guard((e) => upload(e.dataTransfer.files)));

// ------------------------------------------------------------- organizér
const orgOptions = () => ({
  path: state.path,
  mode: document.querySelector("input[name=mode]:checked").value,
  recursive: $("#opt-recursive").checked,
  cleanup: $("#opt-cleanup").checked,
  size_limit_mb: parseFloat($("#size-limit").value) || 10,
});
const optKey = () => JSON.stringify(orgOptions());

$("#btn-organize").onclick = () => {
  $("#preview-box").hidden = true; $("#btn-run").disabled = true;
  $("#dlg-organize").showModal();
};
$("#dlg-organize").addEventListener("change", () => { $("#btn-run").disabled = optKey() !== lastPlanKey; });

$("#btn-preview").onclick = guard(async () => {
  const o = orgOptions();
  const r = await post("/api/organize/preview", o);
  lastPlanKey = optKey();
  $("#preview-box").hidden = false;
  $("#preview-summary").innerHTML = r.count
    ? Object.entries(r.summary).map(([k, v]) => `<span class="chip">${esc(k)}: ${v}</span>`).join("")
    : '<span class="muted">Není co přesouvat – vše je už uspořádané.</span>';
  $("#preview-list").innerHTML = r.plan.slice(0, 200).map((m) =>
    `<div><span>${esc(m.name)}</span><span>→ ${esc(m.folder)}/</span></div>`).join("");
  $("#btn-run").disabled = r.count === 0;
});

$("#btn-run").onclick = guard(async () => {
  const r = await post("/api/organize/run", orgOptions());
  $("#dlg-organize").close();
  toast(`Přesunuto souborů: ${r.moved}. Lze vrátit tlačítkem Zpět.`);
  await load();
});

loadPrefs(); buildMenus();
load().catch((e) => toast(e.message, true));
