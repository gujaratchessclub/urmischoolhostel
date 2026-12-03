// CONTACTS: A–Z directory with copy / call / WhatsApp; Admin adds, edits and deletes
import { S, by, reload, isAdmin } from "./store.js";
import { add, put, remove, batchDelete } from "./firebase.js";
import { $, $$, esc, toast, openModal, closeModal, fullName, properCase, nat, askConfirm } from "./util.js";

const digits = n => String(n || "").replace(/\D/g, "");
const wa = n => { const d = digits(n); return d.length === 10 ? "91" + d : d; }; // 10-digit numbers get the India code
const desig = c => by(S.designations, c.designationId)?.name || "";

export async function renderContacts(el) {
  const adm = isAdmin(), sel = new Set();
  if (adm && !S.designations.length) { try { for (const n of ["Warden", "Management", "MD", "Principal", "Teacher", "Coach", "Watchmen"]) await add("designations", { name: n }); await reload("designations"); } catch (e) {} }
  let q = "", fd = "", tm, vis = [];
  el.innerHTML = `<div class="row" style="margin-bottom:10px"><div style="flex:1"><h2 style="margin:0">📇 Contacts</h2><div class="muted sm" id="cc"></div></div>${adm ? '<button class="btn pri" id="cadd">＋ Add Contact</button>' : ""}</div>
  <div class="card"><div class="fgrid"><label class="fld"><span>Search</span><input id="cq" placeholder="Name or number" autocomplete="off"></label>
  <label class="fld"><span>Designation</span><select id="cd"><option value="">All designations</option>${[...S.designations].sort((a, b) => nat(a.name, b.name)).map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join("")}</select></label></div></div>
  <div class="card"><div class="row bulkbar${adm ? "" : " hide"}"><label class="allck"><input type="checkbox" id="ckall"> <span>Select all</span></label><span id="selc" class="muted sm"></span><span style="flex:1"></span><button class="btn sm bad" id="delsel" type="button" disabled>🗑 Delete Selected</button></div>
  <div class="twrap"><table class="tbl ctbl"><thead><tr><th>Sr No</th>${adm ? "<th></th>" : ""}<th>Name</th><th>Contact No</th></tr></thead><tbody id="cb"></tbody></table></div></div>`;
  const upd = () => { const a = $("#ckall", el), k = vis.filter(z => sel.has(z.id)).length; $("#selc", el).textContent = sel.size ? `${sel.size} selected` : ""; $("#delsel", el).disabled = !sel.size; a.checked = !!vis.length && k === vis.length; a.indeterminate = k > 0 && k < vis.length; };
  const draw = () => {
    sel.forEach(id => by(S.contacts, id) || sel.delete(id));
    const t = q.toLowerCase(), l = S.contacts.filter(z => (!fd || z.designationId === fd) && (!t || `${z.name} ${z.phone}`.toLowerCase().includes(t))).sort((a, b) => nat(a.name, b.name));
    vis = l; $("#cc", el).textContent = `${l.length} contact${l.length === 1 ? "" : "s"} · sorted A → Z`;
    $("#cb", el).innerHTML = l.map((z, i) => `<tr><td class="sr">${i + 1}</td>${adm ? `<td><input type="checkbox" class="sck" data-ck="${z.id}"${sel.has(z.id) ? " checked" : ""} aria-label="Select contact"></td>` : ""}
      <td>${adm ? `<a class="lnk" data-cm="${z.id}">${esc(z.name)}</a>` : `<b>${esc(z.name)}</b>`}<div class="muted sm">(${esc([desig(z) || "—", z.remarks].filter(Boolean).join(", "))})</div></td>
      <td><div class="cno"><b>${esc(z.phone)}</b><span class="cact"><button class="btn sm" data-cp="${esc(z.phone)}" type="button">📋 Copy</button><a class="btn sm" href="tel:${digits(z.phone)}">📞 Call</a><a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/${wa(z.phone)}">💬 WhatsApp</a></span></div></td></tr>`).join("") || `<tr><td colspan="4" class="muted">No contacts found.</td></tr>`;
    upd();
  };
  S.refresh = draw; draw();
  $("#cq", el).oninput = e => { q = e.target.value; clearTimeout(tm); tm = setTimeout(draw, 120); };
  $("#cd", el).onchange = e => { fd = e.target.value; draw(); };
  $("#ckall", el).onchange = e => { vis.forEach(z => (e.target.checked ? sel.add(z.id) : sel.delete(z.id))); draw(); };
  if (adm) $("#cadd", el).onclick = () => form(null, draw);
  $("#delsel", el).onclick = async () => {
    const ids = [...sel]; if (!ids.length || !await askConfirm(`Delete ${ids.length} selected contact${ids.length === 1 ? "" : "s"}?`)) return;
    try { await batchDelete("contacts", ids); await reload("contacts"); sel.clear(); toast("Contacts deleted"); draw(); } catch (x) { toast(x.message, true); }
  };
  el.onchange = e => { const c = e.target.closest("[data-ck]"); if (c) { c.checked ? sel.add(c.dataset.ck) : sel.delete(c.dataset.ck); upd(); } };
  el.onclick = async e => {
    const cp = e.target.closest("[data-cp]"), cm = e.target.closest("[data-cm]");
    if (cp) { try { await navigator.clipboard.writeText(cp.dataset.cp); toast("Number copied"); } catch (x) { toast("Copy not allowed here — select the number manually", true); } }
    if (cm) {
      const c = by(S.contacts, cm.dataset.cm), body = openModal(`<h3>${esc(c.name)}</h3><p class="muted sm">${esc(desig(c) || "")}</p><div class="savebar"><button class="btn bad" id="cdl" type="button">🗑 Delete</button><button class="btn pri" id="ced" type="button">✏️ Edit</button></div>`);
      $("#ced", body).onclick = () => form(c, draw);
      $("#cdl", body).onclick = async () => { if (!await askConfirm(`Delete contact ${c.name}?`)) return; try { await remove("contacts", c.id); await reload("contacts"); closeModal(); draw(); toast("Contact deleted"); } catch (x) { toast(x.message, true); } };
    }
  };
}

function form(c, done) {
  if (!isAdmin()) return toast("Only Admin can add contacts", true);
  const fld = (id, l, v = "", x = "") => `<label class="fld"><span>${l}</span><input id="${id}" value="${esc(v)}" autocomplete="off" ${x}></label>`;
  const body = openModal(`<h3>${c ? "Edit" : "Add"} Contact</h3><div class="fgrid">${fld("cf", "First Name", c?.firstName)}${fld("cm", "Middle Name", c?.middleName)}${fld("cl", "Last Name", c?.lastName)}${fld("cn", "Name (auto)", c?.name, "readonly")}
    <label class="fld"><span>Designation</span><select id="cd2"><option value="">Select…</option>${[...S.designations].sort((a, b) => nat(a.name, b.name)).map(d => `<option value="${d.id}"${c?.designationId === d.id ? " selected" : ""}>${esc(d.name)}</option>`).join("")}</select></label>
    ${fld("cp", "Contact No", c?.phone, 'inputmode="numeric" maxlength="10"')}${fld("cr", "Remarks", c?.remarks)}</div>
    <div class="muted sm">Designations come from Settings → Designations.</div><div class="savebar"><button class="btn" data-close>Cancel</button><button class="btn pri" id="cs">Save</button></div>`);
  const g = id => $("#" + id, body).value.trim();
  body.oninput = e => { if (["cf", "cm", "cl"].includes(e.target.id)) $("#cn", body).value = fullName(g("cf"), g("cm"), g("cl")); if (e.target.id === "cp") e.target.value = digits(e.target.value).slice(0, 10); };
  $("#cs", body).onclick = async () => {
    const fn = properCase(g("cf")), mn = properCase(g("cm")), ln = properCase(g("cl")), ph = digits(g("cp"));
    if (!fn) return toast("First Name is required", true); if (!g("cd2")) return toast("Select a designation", true); if (ph.length !== 10) return toast("Contact No must be 10 digits", true);
    const data = { firstName: fn, middleName: mn, lastName: ln, name: fullName(fn, mn, ln), designationId: g("cd2"), phone: ph, remarks: g("cr") };
    try { c ? await put("contacts", c.id, data) : await add("contacts", { ...data, createdAt: Date.now() }); await reload("contacts"); closeModal(); toast("Contact saved"); done(); } catch (e) { toast(e.message, true); }
  };
}
