// Shared helpers: DOM, formatting, date fields, modal, toast, hashing, Excel/PDF export
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const normName = s => String(s ?? "").toLowerCase().replace(/\s+/g, " ").trim();
export const pad = n => String(n).padStart(2, "0");

// ---------- names / dates ----------
export const properCase = s => String(s ?? "").trim().split(/\s+/).filter(Boolean)
  .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ");
export const fullName = (f, m, l) => [f, m, l].map(properCase).filter(Boolean).join(" ");
export const nat = (a, b) => String(a ?? "").localeCompare(String(b ?? ""), undefined, { numeric: true, sensitivity: "base" });
export const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const isoToDMY = iso => { if (!iso) return ""; const [y, m, d] = iso.split("-"); return `${d}/${m}/${y}`; };
export function dmyToISO(s) {
  const m = /^(\d{2})[\/\-.](\d{2})[\/\-.](\d{4})$/.exec(String(s || "").trim());
  if (!m) return null;
  const [, d, mo, y] = m;
  const dt = new Date(+y, +mo - 1, +d);
  if (dt.getFullYear() !== +y || dt.getMonth() !== +mo - 1 || dt.getDate() !== +d) return null;
  return `${y}-${mo}-${d}`;
}
export const addDays = (iso, n) => {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + n);
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
};
export const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000) + 1;

// ---------- date field: numeric keyboard, auto slash, DD/MM/YYYY, calendar button ----------
export function dateField(id, val = "", min = "", max = "") {
  return `<div class="datef"><input type="text" id="${id}" class="dt" inputmode="numeric" maxlength="10" placeholder="DD/MM/YYYY" autocomplete="off" value="${esc(val)}" data-min="${min}" data-max="${max}"><button type="button" class="cal" aria-label="Open calendar">📅</button><input type="date" class="hid" tabindex="-1" aria-hidden="true"></div>`;
}
function openCal(btn) {
  const w = btn.closest(".datef"), t = $(".dt", w), h = $(".hid", w);
  h.value = dmyToISO(t.value) || "";
  h.min = t.dataset.min || ""; h.max = t.dataset.max || "";
  try { h.showPicker(); } catch (e) { h.focus(); h.click(); }
}

// ---------- chips ----------
export function radios(name, items, sel, dis = []) {
  const h = items.map(it => {
    const o = typeof it === "object", v = o ? it.v : it, l = o ? it.l : esc(it), d = dis.includes(String(v));
    return `<label class="chip${d ? " dis" : ""}"><input type="radio" name="${name}" value="${esc(v)}"${String(v) === String(sel ?? "") ? " checked" : ""}${d ? " disabled" : ""}><span>${l}</span></label>`;
  }).join("");
  return `<div class="chips">${h || '<span class="muted sm">Nothing available</span>'}</div>`;
}
export function checks(name, items, sel = []) {
  const h = items.map(it => {
    const o = typeof it === "object", v = o ? it.v : it, l = o ? it.l : esc(it);
    return `<label class="chip"><input type="checkbox" name="${name}" value="${esc(v)}"${sel.includes(String(v)) ? " checked" : ""}><span>${l}</span></label>`;
  }).join("");
  return `<div class="chips">${h || '<span class="muted sm">Nothing available</span>'}</div>`;
}

// ---------- toast / modal ----------
let tt;
export function toast(msg, err) {
  const t = $("#toast"); t.textContent = msg; t.className = "toast show" + (err ? " err" : "");
  clearTimeout(tt); tt = setTimeout(() => (t.className = "toast"), 3200);
}
let mt;
export function openModal(html, cls = "") {
  const m = $("#modal"); clearTimeout(mt);
  m.innerHTML = `<div class="mbox ${cls}"><button class="mclose" data-close type="button" aria-label="Close">✕</button><div class="mbody">${html}</div></div>`;
  m.classList.add("show"); document.body.classList.add("noscroll");
  return $(".mbody", m);
}
export function closeModal() {
  const m = $("#modal"); m.classList.remove("show"); document.body.classList.remove("noscroll");
  clearTimeout(mt); mt = setTimeout(() => { if (!m.classList.contains("show")) m.innerHTML = ""; }, 260);
}
export function rerender(body, html) { const box = body.parentElement, y = box.scrollTop, id = document.activeElement?.id; body.innerHTML = html; box.scrollTop = y; const e = id && document.getElementById(id); if (e) e.focus({ preventScroll: true }); }

// ---------- global input behaviour ----------
export function initGlobalUI() {
  document.addEventListener("click", e => {
    if (e.target.closest("[data-close]") || e.target.id === "modal") closeModal();
    const c = e.target.closest(".cal"); if (c) openCal(c);
  });
  document.addEventListener("input", e => {
    const t = e.target;
    if (t.classList.contains("dt")) {
      const adding = !String(e.inputType || "").startsWith("delete");
      const d = t.value.replace(/\D/g, "").slice(0, 8);
      let s = d.slice(0, 2);
      if (d.length > 2) s += "/" + d.slice(2, 4); else if (adding && d.length === 2) s += "/";
      if (d.length > 4) s += "/" + d.slice(4); else if (adding && d.length === 4) s += "/";
      t.value = s; t.classList.remove("bad");
    }
    if (t.classList.contains("uid")) t.value = t.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (t.classList.contains("digits")) t.value = t.value.replace(/\D/g, "").slice(0, +t.dataset.len || 10);
  });
  document.addEventListener("change", e => {
    const h = e.target;
    if (h.classList.contains("hid")) {
      const t = $(".dt", h.parentElement); t.value = isoToDMY(h.value);
      t.dispatchEvent(new Event("input", { bubbles: true })); t.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });
  document.addEventListener("focusout", e => {
    const t = e.target;
    if (t.classList.contains("pcase")) t.value = properCase(t.value);
    if (t.classList.contains("dt") && t.value && !dmyToISO(t.value)) { t.classList.add("bad"); toast("Enter a valid date as DD/MM/YYYY", true); }
  });
}

// ---------- crypto ----------
export async function sha256(str) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
}

// ---------- export (Excel / PDF / share) ----------
const libs = {};
const load = src => libs[src] || (libs[src] = new Promise((res, rej) => {
  const s = document.createElement("script"); s.src = src; s.onload = res;
  s.onerror = () => rej(new Error("Could not load " + src + " (check internet)")); document.head.appendChild(s);
}));
const XLSX_URL = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
const JSPDF_URL = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
const AUTOT_URL = "https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js";

export async function exportData({ format, mode, title, subtitle, headers, rows, fileBase }) {
  let blob, ext;
  if (format === "xlsx") {
    await load(XLSX_URL);
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    ws["!cols"] = headers.map((h, i) => ({ wch: Math.min(42, Math.max(String(h).length, ...rows.map(r => String(r[i] ?? "").length)) + 2) }));
    ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: headers.length - 1 } }) };
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Data");
    blob = new Blob([XLSX.write(wb, { bookType: "xlsx", type: "array" })], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    ext = "xlsx";
  } else {
    await load(JSPDF_URL); await load(AUTOT_URL);
    const n = headers.length, wide = n > 14;
    const doc = new window.jspdf.jsPDF({ orientation: n > 6 ? "landscape" : "portrait", unit: "pt", format: wide ? "a3" : "a4" });
    doc.setFontSize(14); doc.text(title, 30, 30);
    doc.setFontSize(9); doc.setTextColor(100); doc.text(subtitle || "", 30, 46);
    doc.autoTable({
      head: [headers], body: rows, startY: 56, margin: { left: 30, right: 30, bottom: 30 },
      styles: { fontSize: wide ? 6.5 : n > 9 ? 7.5 : 9, cellPadding: 3, overflow: "linebreak" },
      headStyles: { fillColor: [30, 64, 120] }, alternateRowStyles: { fillColor: [244, 247, 252] },
      didDrawPage: d => { doc.setFontSize(8); doc.text(`Page ${doc.internal.getNumberOfPages()}`, doc.internal.pageSize.getWidth() - 60, doc.internal.pageSize.getHeight() - 14); }
    });
    blob = doc.output("blob"); ext = "pdf";
  }
  const name = `${fileBase}_${todayISO()}.${ext}`;
  if (mode === "share") {
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title }); return; }
      catch (e) { if (e.name === "AbortError") return; }
    }
    toast("Sharing not supported on this device — downloading instead");
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 8000);
}

// ---------- in-app dialogs (confirm()/prompt() are blocked silently in some browsers) ----------
function dialog(inner, setup) {
  return new Promise(res => {
    const d = document.createElement("div"); d.className = "dlg"; d.innerHTML = `<div class="dbox">${inner}</div>`;
    document.body.appendChild(d); requestAnimationFrame(() => d.classList.add("show"));
    const done = v => { d.classList.remove("show"); setTimeout(() => d.remove(), 200); res(v); };
    const get = setup(d);
    d.onclick = e => { const b = e.target.closest("[data-r]"); if (b) done(b.dataset.r === "1" ? get() : null); else if (e.target === d) done(null); };
    d.onkeydown = e => { if (e.key === "Enter" && e.target.tagName === "INPUT") { const ok = d.querySelector('[data-r="1"]'); if (!ok.disabled) ok.click(); } if (e.key === "Escape") done(null); };
  });
}
export const askConfirm = async (msg, { ok = "Delete", danger = true, typed = "" } = {}) => !!(await dialog(
  `<p>${esc(msg)}</p>${typed ? `<input class="dtype" placeholder="Type ${esc(typed)} to confirm" autocomplete="off">` : ""}<div class="dbar"><button class="btn" data-r="0" type="button">Cancel</button><button class="btn ${danger ? "danger" : "pri"}" data-r="1" type="button"${typed ? " disabled" : ""}>${esc(ok)}</button></div>`,
  d => { const b = d.querySelector('[data-r="1"]'), t = d.querySelector(".dtype"); if (t) { t.oninput = () => (b.disabled = t.value.trim().toUpperCase() !== typed); t.focus(); } else b.focus(); return () => true; }));
export const askPrompt = (title, val = "") => dialog(
  `<p><b>${esc(title)}</b></p><input class="dtype" value="${esc(val)}" autocomplete="off"><div class="dbar"><button class="btn" data-r="0" type="button">Cancel</button><button class="btn pri" data-r="1" type="button">Save</button></div>`,
  d => { const t = d.querySelector(".dtype"); t.focus(); t.select(); return () => t.value; });

// animated number for dashboard stats
export function countUp(el) {
  const n = parseInt(el.textContent, 10); if (!(n > 0)) return;
  const t0 = performance.now(), D = 700;
  const f = t => { const p = Math.min(1, (t - t0) / D); el.textContent = Math.round(n * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f); else el.textContent = n; };
  requestAnimationFrame(f);
}

export const askPin = () => dialog(`<p><b>Enter your PIN to confirm</b></p><input class="dtype digits" data-len="6" type="password" inputmode="numeric" maxlength="6" autocomplete="off"><div class="dbar"><button class="btn" data-r="0" type="button">Cancel</button><button class="btn pri" data-r="1" type="button">Confirm</button></div>`,
  d => { const t = d.querySelector(".dtype"); t.focus(); return () => t.value; });

// ---------- searchable dropdown: add class "ss" to a <select>, then call enhanceSelects(container)
export function enhanceSelects(root = document) {
  $$("select.ss", root).forEach(sel => {
    if (sel._ss) return; sel._ss = 1;
    const box = document.createElement("div"), inp = document.createElement("input"), list = document.createElement("div");
    box.className = "ssb"; inp.className = "ssi"; list.className = "ssl"; inp.autocomplete = "off"; inp.placeholder = sel.options[0]?.textContent || "Select";
    sel.style.display = "none"; sel.after(box); box.append(inp, list);
    const sync = () => { const o = sel.selectedOptions[0]; inp.value = o && o.value ? o.textContent : ""; };
    const draw = q => { const t = q.toLowerCase(); list.innerHTML = [...sel.options].filter(o => !t || o.textContent.toLowerCase().includes(t)).slice(0, 250).map(o => `<div data-v="${esc(o.value)}">${esc(o.textContent) || "—"}</div>`).join("") || '<div class="muted">No match</div>'; };
    const pick = d => { sel.value = d.dataset.v; sel.dispatchEvent(new Event("change", { bubbles: true })); sync(); box.classList.remove("open"); inp.blur(); };
    inp.onfocus = () => { inp.select(); draw(""); box.classList.add("open"); };
    inp.oninput = () => draw(inp.value);
    inp.onblur = () => setTimeout(() => { box.classList.remove("open"); sync(); }, 120);
    list.onmousedown = e => { const d = e.target.closest("[data-v]"); if (d) { e.preventDefault(); pick(d); } };
    inp.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); const f = list.querySelector("[data-v]"); if (f) pick(f); } if (e.key === "Escape") { inp.blur(); } };
    sync();
  });
}
// ---------- keyboard: Enter in a pop-up box presses its main button, Esc closes it (Tab, Ctrl+Z/Y/C/V/X work natively)
document.addEventListener("keydown", e => {
  if (e.key === "Enter" && e.target.matches?.("input:not([type=checkbox]):not([type=radio]):not(.ssi):not(.dtype), select")) {
    const m = e.target.closest(".mbox"), b = m && m.querySelector(".savebar .btn.pri"); if (b && !b.disabled) { e.preventDefault(); b.click(); }
  }
  if (e.key === "Escape" && !$(".dlg.show")) { const m = $("#modal.show"); if (m) closeModal(); }
});
