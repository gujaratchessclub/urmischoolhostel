// STUDENTS: list, add/edit form, profile card, bulk import
import { S, reload, by, hostelName, floorName, roomNo, floorsOf, roomsOf, wardensOf, wName, wardenCovers, typeCat, wardenNames, isAdmin, myStudents, sportOf } from "./store.js";
import { openStudentAtt } from "./studatt.js";
import { listAll, listWhereIn, add, put, newId, batchSet, batchDelete } from "./firebase.js";
import { $, $$, esc, toast, openModal, closeModal, rerender, radios, checks, dateField, properCase, fullName, isoToDMY, dmyToISO, nat, askConfirm, normName, enhanceSelects, exportData } from "./util.js";

const refresh = () => S.refresh && S.refresh();
// removes students and every attendance record that belongs to them
export async function deleteStudents(ids) {
  if (!isAdmin()) throw new Error("Only Admin can delete students");
  const recs = await listWhereIn("attendance", "studentId", ids);
  await batchDelete("attendance", recs.map(x => x.id));
  await batchDelete("students", ids);
  await reload("students");
}

// ------------------------------------------------------------------ list page
const CM = { az: (a, b) => nat(a.name, b.name), za: (a, b) => nat(b.name, a.name), sl: (a, b) => (+a.standard || 99) - (+b.standard || 99), sh: (a, b) => (+b.standard || 0) - (+a.standard || 0) };
const profRows = s => [["Name", s.name], ["Type", s.type], ["Category", s.category], ["Sport", s.sport ? s.sport + (sportOf(s)?.code ? ` (${sportOf(s).code})` : "") : ""], ["Date of Birth", isoToDMY(s.dob)], ["Gender", s.gender], ["City", s.city], ["Date of Joining", isoToDMY(s.doj)], ["Board", s.board], ["Medium", s.medium], ["Standard", s.standard], ["Stream", s.stream], ["Hostel", hostelName(s.hostelId)], ["Floor", floorName(s.floorId)], ["Room No", roomNo(s.roomId)], ["Bed No", s.bedNo], ["Warden", wardenNames(s)], ["Contact No 1", s.parentContact], ["Contact Person 1", s.parentName], ["Contact No 2", s.parentContact2], ["Contact Person 2", s.parentName2], ["Remarks", s.remarks]].filter(([, v]) => v);
function profileJpg(s, rows) {
  const W = 900, pad = 36, lh = 40, H = 150 + rows.length * lh + 30, k = 2, c = document.createElement("canvas");
  c.width = W * k; c.height = H * k; const g = c.getContext("2d"); g.scale(k, k);
  g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
  const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, "#1e4078"); gr.addColorStop(1, "#4f8cff"); g.fillStyle = gr; g.fillRect(0, 0, W, 110);
  g.fillStyle = "#fff"; g.font = "700 30px Arial"; g.fillText(s.name, pad, 56, W - 2 * pad); g.font = "16px Arial"; g.fillText(S.school.name || "Hostel Manager", pad, 88);
  rows.forEach(([l, v], i) => { const y = 150 + i * lh; if (i % 2) { g.fillStyle = "#f3f6fc"; g.fillRect(0, y - 27, W, lh); } g.fillStyle = "#5b6b86"; g.font = "600 17px Arial"; g.fillText(l, pad, y); g.fillStyle = "#111"; g.font = "17px Arial"; g.fillText(String(v), 300, y, W - 300 - pad); });
  c.toBlob(async b => {
    const f = new File([b], `${s.name}.jpg`, { type: "image/jpeg" });
    if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], title: s.name }); return; } catch (e) {} }
    const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, "image/jpeg", 0.95);
}
export async function renderStudents(el) {
  const F = {}, adm = isAdmin(); let q = "", tm, vis = []; const sel = new Set();
  const nmL = a => a.map(z => [z.name, z.name]), U = k => [...new Set(myStudents().map(s => s[k]).filter(Boolean))].sort(nat).map(v => [v, v]);
  const FS = [["hostel", "Hostel", S.hostels.map(h => [h.id, h.name])], ["floor", "Floor", S.floors.map(f => [f.id, `${hostelName(f.hostelId)} › ${f.name}`])],
    ["warden", "Warden", S.wardens.map(w => [w.id, wardenNames({ wardenIds: [w.id] })])], ["room", "Room No", [...S.rooms].sort((a, b) => nat(roomNo(a.id), roomNo(b.id))).map(r => [r.id, "Room " + roomNo(r.id)])],
    ["board", "Board", nmL(S.boards)], ["medium", "Medium", nmL(S.mediums)], ["std", "Standard", [...Array(12)].map((_, i) => [String(i + 1), "Std " + (i + 1)])], ["stream", "Stream", nmL(S.streams)],
    ["type", "Type", [["Regular", "Regular"], ["DLSS", "DLSS"]]], ["gender", "Gender", [["Male", "Male"], ["Female", "Female"]]], ["city", "City", U("city")], ["cat", "Category", nmL(S.categories)], ["sport", "Sport", nmL(S.sports)]];
  const SO = '<option value="az">Name A → Z</option><option value="za">Name Z → A</option><option value="sl">Standard low → high</option><option value="sh">Standard high → low</option>';
  el.innerHTML = `
  <div class="row${adm ? "" : " hide"}" style="margin-bottom:10px"><button class="btn pri" id="add">+ Add Student</button><button class="btn" id="bulk">⬆ Bulk Import</button></div>
  <div class="card"><div class="row"><input id="q" placeholder="🔎 Search name, city, room, contact…" style="flex:2" autocomplete="off"><button class="btn sm" id="fclr" type="button">Clear filters</button></div>
    <div class="fgrid" style="margin-top:10px"><label class="fld"><span>Sort 1</span><select data-f="s1">${SO}</select></label><label class="fld"><span>Sort 2</span><select data-f="s2"><option value="">None</option>${SO}</select></label>
    ${FS.map(([k, l, o]) => `<label class="fld"><span>${l}</span><select class="ss" data-f="${k}"><option value="">All</option>${o.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join("")}</select></label>`).join("")}
    <label class="fld"><span>Date of Birth from</span>${dateField("dbf")}</label><label class="fld"><span>Date of Birth to</span>${dateField("dbt")}</label></div></div>
  <div class="card"><div class="row bulkbar${adm ? "" : " hide"}"><label class="allck"><input type="checkbox" id="ckall"> <span>Select all</span></label><span id="selc" class="muted sm"></span><span style="flex:1"></span>
    <button class="btn sm bad" id="delsel" type="button" disabled>🗑 Delete Selected</button><button class="btn sm bad" id="delall" type="button">Delete All</button></div>
    <div id="cnt" class="muted sm" style="margin:8px 0 2px"></div><div id="list"></div></div>`;
  enhanceSelects(el);
  const upd = () => {
    const n = sel.size, a = $("#ckall", el), k = vis.filter(s => sel.has(s.id)).length;
    $("#selc", el).textContent = n ? `${n} selected` : ""; $("#delsel", el).disabled = !n;
    a.checked = !!vis.length && k === vis.length; a.indeterminate = k > 0 && k < vis.length;
  };
  const read = () => { $$("[data-f]", el).forEach(z => (F[z.dataset.f] = z.value)); F.df = dmyToISO($("#dbf", el).value) || ""; F.dt = dmyToISO($("#dbt", el).value) || ""; };
  const ph = n => (n ? `<div class="cno"><span>${esc(n)}</span><span class="cact"><button class="ib" data-cp="${esc(n)}" title="Copy" type="button">📋</button><a class="ib" href="tel:${esc(n)}" title="Call">📞</a><a class="ib" target="_blank" rel="noopener" href="https://wa.me/${n.length === 10 ? "91" + n : n}" title="WhatsApp">💬</a></span></div>` : "");
  const HD = ["Sr No", ...(adm ? [""] : []), "Student Name", "Type", "Date of Birth", "Gender", "City", "Sport", "Hostel", "Floor", "Room No", "Bed No", "Warden", "Contact No 1", "Contact Person 1", "Contact No 2", "Contact Person 2", "Date of Joining", "Remarks"];
  const draw = () => {
    sel.forEach(id => by(S.students, id) || sel.delete(id));
    const t = q.toLowerCase(), keys = [F.s1 || "az", F.s2].filter(Boolean);
    const l = myStudents().filter(s => (!F.hostel || s.hostelId === F.hostel) && (!F.floor || s.floorId === F.floor) && (!F.warden || (s.wardenIds || []).includes(F.warden)) && (!F.room || s.roomId === F.room) &&
      (!F.board || s.board === F.board) && (!F.medium || s.medium === F.medium) && (!F.std || String(s.standard) === F.std) && (!F.stream || s.stream === F.stream) && (!F.type || s.type === F.type) &&
      (!F.gender || s.gender === F.gender) && (!F.city || s.city === F.city) && (!F.cat || s.category === F.cat) && (!F.sport || s.sport === F.sport) && (!F.df || (s.dob && s.dob >= F.df)) && (!F.dt || (s.dob && s.dob <= F.dt)) &&
      (!t || `${s.name} ${s.city || ""} ${roomNo(s.roomId)} ${s.parentName || ""} ${s.parentContact || ""} ${s.parentContact2 || ""}`.toLowerCase().includes(t)))
      .sort((a, b) => { for (const k of keys) { const r = CM[k](a, b); if (r) return r; } return nat(a.name, b.name); });
    vis = l; $("#cnt", el).textContent = `${l.length} student${l.length === 1 ? "" : "s"}`;
    $("#list", el).innerHTML = l.length ? `<div class="twrap"><table class="tbl stbl"><thead><tr>${HD.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${l.map((s, i) => `<tr><td class="sr">${i + 1}</td>${adm ? `<td><input type="checkbox" class="sck" data-ck="${s.id}"${sel.has(s.id) ? " checked" : ""} aria-label="Select student"></td>` : ""}
      <td class="nmc"><a class="lnk" data-sid="${s.id}">${esc(s.name)}</a><div class="muted sm">${[s.board, s.medium, s.standard ? "Std " + s.standard : "", s.stream, s.category].filter(Boolean).map(esc).join(", ")}</div></td>
      <td>${esc(s.type || "")}</td><td>${isoToDMY(s.dob)}</td><td>${esc(s.gender || "")}</td><td>${esc(s.city || "")}</td><td>${esc(s.sport || "")}</td><td>${esc(hostelName(s.hostelId))}</td><td>${esc(floorName(s.floorId))}</td><td>${esc(roomNo(s.roomId))}</td><td>${esc(s.bedNo || "")}</td><td>${esc(wardenNames(s))}</td>
      <td>${ph(s.parentContact)}</td><td>${esc(s.parentName || "")}</td><td>${ph(s.parentContact2)}</td><td>${esc(s.parentName2 || "")}</td><td>${isoToDMY(s.doj)}</td><td>${esc(s.remarks || "")}</td></tr>`).join("")}</tbody></table></div>` : '<p class="muted">No students found.</p>';
    upd();
  };
  const go = () => { read(); draw(); };
  $("#q", el).oninput = e => { q = e.target.value; clearTimeout(tm); tm = setTimeout(draw, 140); };
  $$("[data-f]", el).forEach(z => z.addEventListener("change", go)); $("#dbf", el).addEventListener("input", go); $("#dbt", el).addEventListener("input", go);
  $("#fclr", el).onclick = () => { $$("[data-f]", el).forEach(z => { z.value = z.dataset.f === "s1" ? "az" : ""; z.dispatchEvent(new Event("change")); }); $("#dbf", el).value = $("#dbt", el).value = ""; q = ""; $("#q", el).value = ""; $$(".ssi", el).forEach(z => (z.value = "")); go(); };
  $("#add", el).onclick = () => openStudentForm(null);
  $("#list", el).onchange = e => { const c = e.target.closest("[data-ck]"); if (!c) return; c.checked ? sel.add(c.dataset.ck) : sel.delete(c.dataset.ck); upd(); };
  $("#list", el).onclick = e => { const cp = e.target.closest("[data-cp]"); if (cp) navigator.clipboard.writeText(cp.dataset.cp).then(() => toast("Number copied"), () => toast("Copy not allowed here", true)); };
  $("#ckall", el).onchange = e => { vis.forEach(s => (e.target.checked ? sel.add(s.id) : sel.delete(s.id))); draw(); };
  const run = async ids => {
    const b = [$("#delsel", el), $("#delall", el)]; b.forEach(z => (z.disabled = true)); toast("Deleting… please wait");
    try { await deleteStudents(ids); sel.clear(); toast(`${ids.length} student${ids.length === 1 ? "" : "s"} deleted`); }
    catch (err) { toast(err.message, true); }
    $("#delall", el).disabled = false; draw();
  };
  $("#delsel", el).onclick = async () => {
    const ids = [...sel]; if (!ids.length) return;
    if (await askConfirm(`Delete ${ids.length} selected student${ids.length === 1 ? "" : "s"}? Their attendance records will also be deleted. This cannot be undone.`)) run(ids);
  };
  $("#delall", el).onclick = async () => {
    if (!S.students.length) return toast("There are no students to delete", true);
    if (await askConfirm(`Delete ALL ${S.students.length} students and all their attendance records? This cannot be undone.`, { ok: "Delete All", typed: "DELETE" })) run(S.students.map(z => z.id));
  };
  $("#bulk", el).onclick = () => openBulk();
  S.refresh = draw; read(); draw();
}

// ------------------------------------------------------------------ profile card
export function showProfile(id) {
  const s = by(S.students, id); if (!s) return toast("Student not found", true);
  const r = (k, v) => `<dt>${k}</dt><dd>${v ? esc(v) : "—"}</dd>`;
  const body = openModal(`<div class="pcard"><h2>${esc(s.name)}</h2><div class="muted sm" style="margin-bottom:10px">${esc(typeCat(s))}</div><dl>
    ${r("Date of Birth", isoToDMY(s.dob))}${r("Gender", s.gender)}${r("City", s.city)}${r("Date of Joining", isoToDMY(s.doj))}
    ${r("Board", s.board)}${r("Medium", s.medium)}${r("Standard", s.standard)}${r("Stream", s.stream)}
    ${r("Type", s.type)}${r("Category", s.category)}${r("Sport", s.sport)}
    ${r("Hostel", hostelName(s.hostelId))}${r("Floor", floorName(s.floorId))}${r("Room No", roomNo(s.roomId))}${r("Bed No", s.bedNo)}${r("Warden", wardenNames(s))}
    ${r("Parent Name", s.parentName)}${r("Parent Contact", s.parentContact)}${r("Remarks", s.remarks)}</dl></div>
    <div class="row" style="margin-top:10px"><button class="btn sm" id="pcp" type="button">📋 Copy details</button><button class="btn sm" id="pwa" type="button">💬 WhatsApp</button><button class="btn sm" id="pxl" type="button">📊 Excel</button><button class="btn sm" id="pjp" type="button">🖼 JPG</button></div>
  <div class="savebar"><button class="btn" id="pa">📅 Attendance</button><button class="btn pri${isAdmin() ? "" : " hide"}" id="pe">✏️ Edit</button><button class="btn bad${isAdmin() ? "" : " hide"}" id="pd">🗑 Delete</button></div>`);
  $("#pe", body).onclick = () => openStudentForm(s);
  const pr = profRows(s), txt = pr.map(([l, v]) => `${l}: ${v}`).join("\n");
  $("#pcp", body).onclick = () => navigator.clipboard.writeText(txt).then(() => toast("Details copied"), () => toast("Copy not allowed here", true));
  $("#pwa", body).onclick = () => window.open("https://wa.me/?text=" + encodeURIComponent(txt), "_blank");
  $("#pxl", body).onclick = () => exportData({ format: "xlsx", title: s.name, subtitle: "Student profile", headers: ["Field", "Value"], rows: pr, fileBase: "student_" + s.name.replace(/\s+/g, "_") }).catch(e => toast(e.message, true));
  $("#pjp", body).onclick = () => profileJpg(s, pr);
  $("#pa", body).onclick = () => openStudentAtt(s.id, () => showProfile(s.id));
  $("#pd", body).onclick = async () => {
    if (!await askConfirm(`Delete ${s.name}? Their attendance records will also be deleted.`)) return;
    try {
      await deleteStudents([s.id]);
      closeModal(); toast("Student deleted"); refresh();
    } catch (e) { toast(e.message, true); }
  };
}

// ------------------------------------------------------------------ add / edit form
export function openStudentForm(s) {
  if (!isAdmin()) return toast("Only Admin can add or edit students", true);
  const f = s ? {
    id: s.id, fn: s.firstName || "", mn: s.middleName || "", ln: s.lastName || "", dobT: isoToDMY(s.dob), gender: s.gender || "", city: s.city || "", dojT: isoToDMY(s.doj),
    board: s.board || "", medium: s.medium || "", standard: s.standard || "", stream: s.stream || "", type: s.type || "", category: s.category || "", sport: s.sport || "",
    hostelId: s.hostelId || "", floorId: s.floorId || "", roomId: s.roomId || "", bedNo: s.bedNo || "", wardenIds: [...(s.wardenIds || [])],
    pn: s.parentName || "", pc: s.parentContact || "", pn2: s.parentName2 || "", pc2: s.parentContact2 || "", rem: s.remarks || ""
  } : { fn: "", mn: "", ln: "", dobT: "", gender: "", city: "", dojT: "", board: "", medium: "", standard: "", stream: "", type: "", category: "", sport: "", hostelId: "", floorId: "", roomId: "", bedNo: "", wardenIds: [], pn: "", pc: "", pn2: "", pc2: "", rem: "" };
  const body = openModal("", "full");
  const legacy = s && !s.firstName ? (s.name || "") : ""; // imported with full name only
  const KEYS = { gender: "gender", board: "board", medium: "medium", std: "standard", stream: "stream", type: "type", cat: "category", sport: "sport", hostel: "hostelId", floor: "floorId", room: "roomId", bed: "bedNo" };

  const sync = () => {
    ["fn", "mn", "ln", "city", "pn", "pc", "pn2", "pc2", "rem"].forEach(k => { const e = $("#" + k, body); if (e) f[k] = e.value; });
    const d = $("#dob", body), j = $("#doj", body); if (d) f.dobT = d.value; if (j) f.dojT = j.value;
  };
  const others = rid => S.students.filter(x => x.roomId === rid && x.id !== f.id);
  const wardensForRoom = rid => S.wardens.filter(w => w.floorId === f.floorId && wardenCovers(w, rid)).map(w => w.id);

  function setField(n, v) {
    switch (n) {
      case "std": f.standard = v ? +v : ""; if (!(f.standard >= 11)) f.stream = ""; break;
      case "type": f.type = v; if (v !== "DLSS") f.category = f.sport = ""; break;
      case "gender": f.gender = v; { const h = by(S.hostels, f.hostelId); if (h && v && h.gender !== "Both" && h.gender !== v) { f.hostelId = f.floorId = f.roomId = f.bedNo = ""; f.wardenIds = []; } } break;
      case "hostel": f.hostelId = v; f.floorId = f.roomId = f.bedNo = ""; f.wardenIds = []; break;
      case "floor": f.floorId = v; f.roomId = f.bedNo = ""; f.wardenIds = []; break;
      case "room": f.roomId = v; f.bedNo = ""; f.wardenIds = v ? wardensForRoom(v) : []; break;
      case "bed": f.bedNo = v ? +v : ""; break;
      default: f[KEYS[n]] = v;
    }
  }

  const inp = (id, label, v, extra = "") => `<label class="fld"><span>${label}</span><input id="${id}" value="${esc(v)}" ${extra}></label>`;
  const grp = (label, name, inner) => `<div class="fld"><span>${label}<a class="clr" data-clr="${name}">clear</a></span>${inner}</div>`;

  const html = () => {
    const hostels = S.hostels.filter(h => !f.gender || h.gender === "Both" || h.gender === f.gender).sort((a, b) => nat(a.name, b.name));
    const floors = f.hostelId ? floorsOf(f.hostelId) : [];
    const rooms = f.floorId ? roomsOf(f.floorId) : [];
    const room = by(S.rooms, f.roomId);
    const takenBeds = room ? others(room.id).map(x => String(x.bedNo)) : [];
    const wardens = f.floorId ? wardensOf(f.floorId) : [];
    return `<h2>${s ? "Edit" : "Add"} Student</h2>
    <h4>Personal</h4>
    <div class="fgrid">
      ${inp("fn", "First Name *", f.fn, 'class="pcase" autocomplete="off"')}${inp("mn", "Middle Name", f.mn, 'class="pcase"')}${inp("ln", "Last Name", f.ln, 'class="pcase"')}
      <label class="fld"><span>Student Name (auto)${legacy && !f.fn ? ' <small class="muted">— imported as full name; add First / Middle / Last to split it</small>' : ""}</span><input id="sn" readonly value="${esc(fullName(f.fn, f.mn, f.ln) || legacy)}"></label>
      <div class="fld"><span>Date of Birth</span>${dateField("dob", f.dobT)}</div>
      ${grp("Gender", "gender", radios("gender", ["Male", "Female"], f.gender))}
      ${inp("city", "City", f.city, 'class="pcase"')}
      <div class="fld"><span>Date of Joining</span>${dateField("doj", f.dojT)}</div>
    </div>
    <h4>School</h4>
    ${grp("Board", "board", radios("board", S.boards.map(b => b.name), f.board))}
    ${grp("Medium", "medium", radios("medium", S.mediums.map(b => b.name), f.medium))}
    ${grp("Standard", "std", radios("std", [...Array(12)].map((_, i) => String(i + 1)), f.standard))}
    ${f.standard >= 11 ? grp("Stream", "stream", radios("stream", S.streams.map(b => b.name), f.stream)) : ""}
    <h4>Sports</h4>
    ${grp("Type", "type", radios("type", ["Regular", "DLSS"], f.type))}
    ${f.type === "DLSS" ? grp("Category (Game / Sport)", "cat", radios("cat", S.categories.map(b => b.name), f.category)) : ""}
    ${f.type === "DLSS" ? grp("Sport", "sport", radios("sport", S.sports.map(z => ({ v: z.name, l: `${esc(z.name)} <small>${esc(z.code || "")}</small>` })), f.sport)) : ""}
    <h4>Hostel</h4>
    ${grp("Hostel", "hostel", radios("hostel", hostels.map(h => ({ v: h.id, l: `${esc(h.name)} <small>${esc(h.gender)}</small>` })), f.hostelId))}
    ${f.hostelId ? grp("Floor", "floor", radios("floor", floors.map(x => ({ v: x.id, l: esc(x.name) })), f.floorId)) : ""}
    ${f.floorId ? grp("Room No", "room", radios("room", rooms.map(r => { const free = r.beds - others(r.id).length; return { v: r.id, l: `${esc(r.roomNo)} <small>${free}/${r.beds} free</small>` }; }), f.roomId, rooms.filter(r => r.beds - others(r.id).length <= 0).map(r => r.id))) : ""}
    ${room ? grp("Bed No", "bed", radios("bed", [...Array(+room.beds)].map((_, i) => String(i + 1)), f.bedNo, takenBeds)) : ""}
    ${f.floorId ? `<div class="fld"><span>Warden (tick one or more)</span>${checks("ward", wardens.map(w => ({ v: w.id, l: esc(wName(w)) })), f.wardenIds)}${wardens.length ? "" : '<div class="muted sm">No wardens assigned to this floor yet (Settings → Wardens).</div>'}</div>` : ""}
    <h4>Parents</h4>
    <div class="fgrid">${inp("pn", "Parents Name", f.pn, 'class="pcase"')}${inp("pc", "Contact No 1 (10 digits)", f.pc, 'class="digits" data-len="10" inputmode="numeric"')}</div>
    <div class="fgrid">${inp("pn2", "Contact Person Name 2", f.pn2, 'class="pcase"')}${inp("pc2", "Contact No 2 (10 digits)", f.pc2, 'class="digits" data-len="10" inputmode="numeric"')}</div>
    <label class="fld"><span>Remarks</span><textarea id="rem" rows="3">${esc(f.rem)}</textarea></label>
    <div class="savebar"><button class="btn pri" id="save">Save</button><button class="btn" data-close>Cancel</button></div>`;
  };
  const draw = () => rerender(body, html());
  draw();

  body.oninput = e => { if (["fn", "mn", "ln"].includes(e.target.id)) $("#sn", body).value = fullName($("#fn", body).value, $("#mn", body).value, $("#ln", body).value) || legacy; };
  body.onchange = e => {
    const t = e.target; if (!t.name) return;
    sync();
    if (t.name === "ward") f.wardenIds = $$('input[name="ward"]:checked', body).map(x => x.value);
    else setField(t.name, t.value);
    draw();
  };
  body.onclick = async e => {
    const c = e.target.closest("[data-clr]");
    if (c) { sync(); setField(c.dataset.clr, ""); return draw(); }
    if (e.target.id !== "save") return;
    sync();
    const first = properCase(f.fn);
    if (!first && !legacy) return toast("First Name is required", true);
    const dob = f.dobT ? dmyToISO(f.dobT) : "", doj = f.dojT ? dmyToISO(f.dojT) : "";
    if (f.dobT && !dob) return toast("Date of Birth is not a valid date", true);
    if (f.dojT && !doj) return toast("Date of Joining is not a valid date", true);
    if (f.pc && !/^\d{10}$/.test(f.pc)) return toast("Contact No 1 must be exactly 10 digits", true);
    if (f.pc2 && !/^\d{10}$/.test(f.pc2)) return toast("Contact No 2 must be exactly 10 digits", true);
    try {
      const fresh = await listAll("students");
      const mine = normName(first ? fullName(f.fn, f.mn, f.ln) : legacy), dup = fresh.find(z => z.id !== f.id && normName(z.name) === mine);
      if (dup) return toast(`Student "${dup.name}" already exists`, true);
      if (f.roomId) {
        const rm = by(S.rooms, f.roomId), oth = fresh.filter(x => x.roomId === f.roomId && x.id !== f.id);
        if (oth.length >= rm.beds) return toast(`Room ${rm.roomNo} is full (${rm.beds} beds)`, true);
        const clash = f.bedNo && oth.find(x => x.bedNo === f.bedNo);
        if (clash) return toast(`Bed ${f.bedNo} is already given to ${clash.name}`, true);
      } else if (f.hostelId) {
        const cap = S.rooms.filter(r => r.hostelId === f.hostelId).reduce((n, r) => n + (+r.beds || 0), 0);
        if (fresh.filter(x => x.hostelId === f.hostelId && x.id !== f.id).length >= cap) return toast("This hostel has no free beds", true);
      }
      const data = {
        firstName: first, middleName: properCase(f.mn), lastName: properCase(f.ln), name: first ? fullName(f.fn, f.mn, f.ln) : legacy, dob, gender: f.gender, city: properCase(f.city), doj,
        board: f.board, medium: f.medium, standard: f.standard, stream: f.stream, type: f.type, category: f.category, sport: f.sport,
        hostelId: f.hostelId, floorId: f.floorId, roomId: f.roomId, bedNo: f.bedNo, wardenIds: f.wardenIds,
        parentName: properCase(f.pn), parentContact: f.pc, parentName2: properCase(f.pn2), parentContact2: f.pc2, remarks: f.rem.trim()
      };
      if (s) await put("students", s.id, data); else await add("students", { ...data, createdAt: Date.now() });
      await reload("students"); closeModal(); toast("Student saved"); refresh();
    } catch (err) { toast(err.message, true); }
  };
}

// ------------------------------------------------------------------ bulk import
const COLS = [["full", "Student Name (full name)"], ["fn", "First Name"], ["mn", "Middle Name"], ["ln", "Last Name"], ["dob", "Date of Birth (DD/MM/YYYY)"], ["gender", "Gender (Male / Female)"], ["city", "City"], ["doj", "Date of Joining (DD/MM/YYYY)"],
  ["board", "Board"], ["medium", "Medium"], ["std", "Standard (1-12)"], ["stream", "Stream"], ["type", "Type (Regular / DLSS)"], ["cat", "Category"], ["sport", "Sport (name or code)"],
  ["hostel", "Hostel"], ["floor", "Floor"], ["room", "Room No"], ["bed", "Bed No"], ["ward", "Warden (full names, comma separated)"], ["pn", "Parents Name"], ["pc", "Parent Contact (10 digits)"], ["rem", "Remarks"]];

function buildRow(num, v, taken, count, names) {
  const errs = [], first = properCase(v.fn), parts = !!(v.fn || v.mn || v.ln);
  if (parts) { if (!first) errs.push("First name missing"); } else if (!v.full) errs.push("Student name missing");
  const nm = parts ? fullName(v.fn, v.mn, v.ln) : properCase(v.full); // full name only → split later by hand
  const key = normName(nm); if (key) { if (names.has(key)) errs.push(names.get(key) === "db" ? "Student already exists" : `Duplicate of row ${names.get(key)}`); else names.set(key, num); }
  const d = { firstName: first, middleName: properCase(v.mn), lastName: properCase(v.ln), name: nm, city: properCase(v.city), parentName: properCase(v.pn), remarks: v.rem,
    gender: "", dob: "", doj: "", board: "", medium: "", standard: "", stream: "", type: "", category: "", sport: "", hostelId: "", floorId: "", roomId: "", bedNo: "", wardenIds: [], parentContact: "" };
  if (v.dob) { const x = dmyToISO(v.dob); x ? (d.dob = x) : errs.push("DOB invalid"); }
  if (v.doj) { const x = dmyToISO(v.doj); x ? (d.doj = x) : errs.push("Joining date invalid"); }
  if (v.gender) { const g = v.gender[0].toLowerCase(); g === "m" ? (d.gender = "Male") : g === "f" ? (d.gender = "Female") : errs.push("Gender must be Male/Female"); }
  const match = (arr, val, label) => { if (!val) return ""; const m = arr.find(x => x.name.toLowerCase() === val.toLowerCase()); if (!m) { errs.push(`${label} "${val}" not in Settings`); return ""; } return m.name; };
  d.board = match(S.boards, v.board, "Board"); d.medium = match(S.mediums, v.medium, "Medium");
  if (v.std) { const n = +v.std; Number.isInteger(n) && n >= 1 && n <= 12 ? (d.standard = n) : errs.push("Standard must be 1-12"); }
  if (v.stream) { if (!(d.standard >= 11)) errs.push("Stream only for Std 11/12"); else d.stream = match(S.streams, v.stream, "Stream"); }
  if (v.type) { const t = v.type.toLowerCase(); t === "regular" ? (d.type = "Regular") : t === "dlss" ? (d.type = "DLSS") : errs.push("Type must be Regular/DLSS"); }
  if (v.cat) { if (d.type !== "DLSS") errs.push("Category only for DLSS"); else d.category = match(S.categories, v.cat, "Category"); }
  if (v.sport) { if (d.type !== "DLSS") errs.push("Sport only for DLSS"); else { const m = S.sports.find(z => z.name.toLowerCase() === v.sport.toLowerCase() || (z.code || "").toLowerCase() === v.sport.toLowerCase()); m ? (d.sport = m.name) : errs.push(`Sport "${v.sport}" not in Settings`); } }
  if (v.pc) { const p = v.pc.replace(/\D/g, ""); p.length === 10 ? (d.parentContact = p) : errs.push("Contact must be 10 digits"); }
  if (v.hostel) {
    const h = S.hostels.find(x => x.name.toLowerCase() === v.hostel.toLowerCase());
    if (!h) errs.push(`Hostel "${v.hostel}" not found`);
    else {
      d.hostelId = h.id;
      if (d.gender && h.gender !== "Both" && h.gender !== d.gender) errs.push(`Hostel is for ${h.gender}`);
      if (v.floor) {
        const fl = floorsOf(h.id).find(x => x.name.toLowerCase() === v.floor.toLowerCase());
        if (!fl) errs.push(`Floor "${v.floor}" not found`);
        else {
          d.floorId = fl.id;
          if (v.room) {
            const rm = roomsOf(fl.id).find(r => String(r.roomNo).toLowerCase() === v.room.toLowerCase());
            if (!rm) errs.push(`Room "${v.room}" not found`);
            else {
              d.roomId = rm.id;
              if ((count[rm.id] || 0) >= rm.beds) errs.push(`Room ${rm.roomNo} full`);
              else if (v.bed) { const b = +v.bed; if (!Number.isInteger(b) || b < 1 || b > rm.beds) errs.push(`Bed must be 1-${rm.beds}`); else if (taken.has(`${rm.id}:${b}`)) errs.push(`Bed ${b} taken`); else d.bedNo = b; }
            }
          } else if (v.bed) errs.push("Bed given without room");
        }
      } else if (v.room || v.bed) errs.push("Floor missing");
    }
  } else if (v.floor || v.room || v.bed) errs.push("Hostel missing");
  if (v.ward) {
    v.ward.split(/[,;]/).map(x => x.trim().toLowerCase()).filter(Boolean).forEach(n => {
      const w = S.wardens.find(x => wName(x).toLowerCase() === n && (!d.floorId || x.floorId === d.floorId));
      w ? d.wardenIds.push(w.id) : errs.push(`Warden "${n}" not found`);
    });
  } else if (d.roomId) d.wardenIds = S.wardens.filter(w => w.floorId === d.floorId && wardenCovers(w, d.roomId)).map(w => w.id);
  if (!errs.length && d.roomId) { count[d.roomId] = (count[d.roomId] || 0) + 1; if (d.bedNo) taken.add(`${d.roomId}:${d.bedNo}`); }
  return { num, data: d, errs };
}

const HINT = { full: "Paste full names here — or skip and fill First / Middle / Last in the next questions. If First/Middle/Last are filled, they decide the name.", fn: "First names are mandatory if you fill this question.", dob: "Format DD/MM/YYYY", doj: "Format DD/MM/YYYY", gender: "Male or Female (M / F also works)", type: "Regular or DLSS", cat: "Only for DLSS students", sport: "Only for DLSS students. Sport name or its code (e.g. BB).", ward: "Full names, comma separated. Leave empty to auto-assign from the room." };

function openBulk() {
  if (!isAdmin()) return toast("Only Admin can import students", true);
  const body = openModal("", "wide");
  const st = { i: 0, cols: Object.fromEntries(COLS.map(([k]) => [k, ""])), rows: [] };
  const lines = t => String(t).replace(/\r/g, "").split("\n");
  const cnt = t => { const a = lines(t).map(z => z.trim()); while (a.length && !a[a.length - 1]) a.pop(); return a.length; };
  const nums = t => Array.from({ length: Math.max(lines(t).length, 1) }, (_, i) => i + 1).join("\n");

  function question() {
    body.onclick = null;
    const [k, l] = COLS[st.i], last = st.i === COLS.length - 1;
    body.innerHTML = `<div class="wz"><div class="wzh"><h2>Bulk Import</h2><div class="muted sm">Question ${st.i + 1} of ${COLS.length}</div><div class="pbar"><i style="width:${((st.i + 1) / COLS.length) * 100}%"></i></div></div>
    <div class="wzs"><h3>${esc(l)}</h3><p class="muted sm">${esc(HINT[k] || "One answer per line. Leave a line empty to keep that student blank for this question.")}</p>
    <div class="ta"><pre class="gut" id="gut">${nums(st.cols[k])}</pre><textarea id="qa" wrap="off" spellcheck="false" autocomplete="off" autocapitalize="off" placeholder="Paste or type answers, one per line">${esc(st.cols[k])}</textarea></div>
    <div class="muted sm" style="margin-top:6px"><b id="qc">${cnt(st.cols[k])}</b> records · saved as you type</div></div>
    <div class="savebar"><button class="btn" id="qp"${st.i ? "" : " disabled"}>← Previous</button><button class="btn" id="qs">Skip</button><button class="btn pri" id="qn">${last ? "Finish → Summary" : "Save & Next →"}</button></div></div>`;
    const ta = $("#qa", body), g = $("#gut", body);
    ta.oninput = () => { st.cols[k] = ta.value; $("#qc", body).textContent = cnt(ta.value); g.textContent = nums(ta.value); };
    ta.onscroll = () => (g.scrollTop = ta.scrollTop);
    const go = d => { st.i += d; st.i >= COLS.length ? summary() : question(); };
    $("#qp", body).onclick = () => go(-1); $("#qn", body).onclick = () => go(1);
    $("#qs", body).onclick = () => { st.cols[k] = ""; go(1); };
    ta.focus({ preventScroll: true });
  }

  function summary() {
    const a = COLS.map(([k]) => lines(st.cols[k]).map(z => z.trim())), n = Math.max(0, ...COLS.map(([k]) => cnt(st.cols[k])));
    st.rows = Array.from({ length: n }, (_, i) => Object.fromEntries(COLS.map(([k], j) => [k, a[j][i] || ""])));
    show();
  }
  const validate = () => {
    const taken = new Set(S.students.filter(z => z.roomId && z.bedNo).map(z => `${z.roomId}:${z.bedNo}`)), count = {}, names = new Map();
    S.students.forEach(z => { if (z.roomId) count[z.roomId] = (count[z.roomId] || 0) + 1; names.set(normName(z.name), "db"); });
    return st.rows.map((v, i) => buildRow(i + 1, v, taken, count, names));
  };
  function show() {
    const old = $(".sumtbl", body), sy = old?.scrollTop || 0, sx = old?.scrollLeft || 0;
    const out = validate(), ok = out.filter(r => !r.errs.length), SC = COLS.filter(([k]) => k !== "full");
    body.innerHTML = `<div class="wz"><div class="wzh"><h2>Summary</h2><div class="muted sm"><b style="color:var(--ok)">${ok.length} ready</b> · <b style="color:var(--no)">${out.length - ok.length} with problems</b> · ${out.length} rows. Rows with problems are skipped — edit or delete them. Scroll the table sideways and down to check everything.</div></div>
    <div class="scrollx sumtbl"><table class="tbl"><thead><tr><th>Sr</th><th>Edit</th><th>Status</th><th>Student Name</th>${SC.map(([, l]) => `<th>${esc(l)}</th>`).join("")}</tr></thead><tbody>${out.map((r, i) => `<tr class="${r.errs.length ? "bad" : ""}"><td>${i + 1}</td><td class="act"><button class="btn sm" data-ed="${i}" type="button">✏️</button> <button class="btn sm bad" data-rm="${i}" type="button">🗑</button></td><td>${r.errs.length ? `<span style="color:var(--no)">${esc(r.errs.join("; "))}</span>` : '<span style="color:var(--ok)">✔ OK</span>'}</td><td><b>${esc(r.data.name)}</b></td>${SC.map(([k]) => `<td>${esc(st.rows[i][k])}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="${SC.length + 4}" class="muted">No rows — go back and paste some answers.</td></tr>`}</tbody></table></div>
    <div class="savebar"><button class="btn" id="sb">← Questions</button><button class="btn pri" id="sgo"${ok.length ? "" : " disabled"}>Import ${ok.length} valid</button></div></div>`;
    const nw = $(".sumtbl", body); nw.scrollTop = sy; nw.scrollLeft = sx;
    body.onclick = e => {
      const ed = e.target.closest("[data-ed]"), rm = e.target.closest("[data-rm]");
      if (rm) { st.rows.splice(+rm.dataset.rm, 1); return show(); }
      if (ed) return edit(+ed.dataset.ed);
      if (e.target.id === "sb") { st.i = COLS.length - 1; return question(); }
      if (e.target.id === "sgo") doImport(ok, e.target);
    };
  }
  function edit(i) {
    const v = st.rows[i];
    body.innerHTML = `<div class="wz"><div class="wzh"><h2>Edit row ${i + 1}</h2></div><div class="wzs"><div class="fgrid">${COLS.map(([k, l]) => `<label class="fld"><span>${esc(l)}</span><input data-k="${k}" value="${esc(v[k])}" autocomplete="off"></label>`).join("")}</div></div><div class="savebar"><button class="btn" id="ec">Cancel</button><button class="btn pri" id="es">Save row</button></div></div>`;
    body.onclick = e => { if (e.target.id === "ec") show(); if (e.target.id === "es") { $$("[data-k]", body).forEach(z => (v[z.dataset.k] = z.value.trim())); show(); } };
  }
  async function doImport(ok, b) {
    b.disabled = true; b.textContent = "Importing…";
    try { await batchSet("students", ok.map(r => ({ id: newId("students"), data: { ...r.data, createdAt: Date.now() } }))); await reload("students"); closeModal(); toast(`${ok.length} students imported`); refresh(); }
    catch (err) { toast(err.message, true); b.disabled = false; b.textContent = `Import ${ok.length} valid`; }
  }
  reload("students").catch(() => {}); question();
}
