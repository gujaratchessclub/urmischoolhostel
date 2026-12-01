// STUDENTS: list, add/edit form, profile card, bulk import
import { S, reload, by, hostelName, floorName, roomNo, floorsOf, roomsOf, wardensOf, wName, wardenCovers, typeCat, wardenNames } from "./store.js";
import { listAll, listWhereIn, add, put, newId, batchSet, batchDelete } from "./firebase.js";
import { $, $$, esc, toast, openModal, closeModal, rerender, radios, checks, dateField, properCase, fullName, isoToDMY, dmyToISO, nat, askConfirm } from "./util.js";

const refresh = () => S.refresh && S.refresh();
// removes students and every attendance record that belongs to them
export async function deleteStudents(ids) {
  const recs = await listWhereIn("attendance", "studentId", ids);
  await batchDelete("attendance", recs.map(x => x.id));
  await batchDelete("students", ids);
  await reload("students");
}

// ------------------------------------------------------------------ list page
export async function renderStudents(el) {
  let q = "", fh = "", ft = "", fs = "", tm, vis = []; const sel = new Set();
  el.innerHTML = `
  <div class="row" style="margin-bottom:10px"><button class="btn pri" id="add">+ Add Student</button><button class="btn" id="bulk">⬆ Bulk Import</button></div>
  <div class="card"><div class="row"><input id="q" placeholder="Search name, city, room…" style="flex:2">
    <select id="fh"><option value="">All hostels</option>${S.hostels.map(h => `<option value="${h.id}">${esc(h.name)}</option>`).join("")}</select>
    <select id="ft"><option value="">All types</option><option>Regular</option><option>DLSS</option></select>
    <select id="fs"><option value="">All standards</option>${[...Array(12)].map((_, i) => `<option value="${i + 1}">Std ${i + 1}</option>`).join("")}</select></div></div>
  <div class="card"><div class="row bulkbar"><label class="allck"><input type="checkbox" id="ckall"> <span>Select all</span></label><span id="selc" class="muted sm"></span><span style="flex:1"></span>
    <button class="btn sm bad" id="delsel" type="button" disabled>🗑 Delete Selected</button><button class="btn sm bad" id="delall" type="button">Delete All</button></div>
    <div id="cnt" class="muted sm" style="margin:8px 0 2px"></div><div id="list"></div></div>`;
  const upd = () => {
    const n = sel.size, a = $("#ckall", el), k = vis.filter(s => sel.has(s.id)).length;
    $("#selc", el).textContent = n ? `${n} selected` : ""; $("#delsel", el).disabled = !n;
    a.checked = !!vis.length && k === vis.length; a.indeterminate = k > 0 && k < vis.length;
  };
  const draw = () => {
    sel.forEach(id => by(S.students, id) || sel.delete(id));
    const t = q.toLowerCase();
    const l = S.students.filter(s => (!fh || s.hostelId === fh) && (!ft || s.type === ft) && (!fs || String(s.standard) === fs) &&
      (!t || `${s.name} ${s.city || ""} ${roomNo(s.roomId)} ${s.parentName || ""}`.toLowerCase().includes(t))).sort((a, b) => nat(a.name, b.name));
    vis = l; $("#cnt", el).textContent = `${l.length} student${l.length === 1 ? "" : "s"}`;
    $("#list", el).innerHTML = l.map(s => `<div class="srow"><input type="checkbox" class="sck" data-ck="${s.id}"${sel.has(s.id) ? " checked" : ""} aria-label="Select student"><div class="sinfo"><a class="lnk" data-sid="${s.id}">${esc(s.name)}</a>
      <div class="muted sm">${s.standard ? "Std " + s.standard : ""}${typeCat(s) ? " · " + esc(typeCat(s)) : ""}${s.board ? " · " + esc(s.board) : ""}</div>
      <div class="muted sm">${[hostelName(s.hostelId), floorName(s.floorId), s.roomId ? "Room " + roomNo(s.roomId) : "", s.bedNo ? "Bed " + s.bedNo : ""].filter(Boolean).map(esc).join(" › ") || "No hostel assigned"}</div></div></div>`).join("") || '<p class="muted">No students found.</p>';
    upd();
  };
  $("#q", el).oninput = e => { q = e.target.value; clearTimeout(tm); tm = setTimeout(draw, 140); };
  $("#fh", el).onchange = e => { fh = e.target.value; draw(); };
  $("#ft", el).onchange = e => { ft = e.target.value; draw(); };
  $("#fs", el).onchange = e => { fs = e.target.value; draw(); };
  $("#add", el).onclick = () => openStudentForm(null);
  $("#list", el).onchange = e => { const c = e.target.closest("[data-ck]"); if (!c) return; c.checked ? sel.add(c.dataset.ck) : sel.delete(c.dataset.ck); upd(); };
  $("#ckall", el).onchange = e => { vis.forEach(s => (e.target.checked ? sel.add(s.id) : sel.delete(s.id))); draw(); };
  const run = async ids => {
    const b = [$("#delsel", el), $("#delall", el)]; b.forEach(x => (x.disabled = true)); toast("Deleting… please wait");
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
    if (await askConfirm(`Delete ALL ${S.students.length} students and all their attendance records? This cannot be undone.`, { ok: "Delete All", typed: "DELETE" })) run(S.students.map(s => s.id));
  };
  $("#bulk", el).onclick = () => openBulk();
  S.refresh = draw;
  draw();
}

// ------------------------------------------------------------------ profile card
export function showProfile(id) {
  const s = by(S.students, id); if (!s) return toast("Student not found", true);
  const r = (k, v) => `<dt>${k}</dt><dd>${v ? esc(v) : "—"}</dd>`;
  const body = openModal(`<div class="pcard"><h2>${esc(s.name)}</h2><div class="muted sm" style="margin-bottom:10px">${esc(typeCat(s))}</div><dl>
    ${r("Date of Birth", isoToDMY(s.dob))}${r("Gender", s.gender)}${r("City", s.city)}${r("Date of Joining", isoToDMY(s.doj))}
    ${r("Board", s.board)}${r("Medium", s.medium)}${r("Standard", s.standard)}${r("Stream", s.stream)}
    ${r("Type", s.type)}${r("Category", s.category)}
    ${r("Hostel", hostelName(s.hostelId))}${r("Floor", floorName(s.floorId))}${r("Room No", roomNo(s.roomId))}${r("Bed No", s.bedNo)}${r("Warden", wardenNames(s))}
    ${r("Parent Name", s.parentName)}${r("Parent Contact", s.parentContact)}${r("Remarks", s.remarks)}</dl></div>
    <div class="savebar"><button class="btn pri" id="pe">✏️ Edit</button><button class="btn bad" id="pd">🗑 Delete</button></div>`);
  $("#pe", body).onclick = () => openStudentForm(s);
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
  const f = s ? {
    id: s.id, fn: s.firstName || "", mn: s.middleName || "", ln: s.lastName || "", dobT: isoToDMY(s.dob), gender: s.gender || "", city: s.city || "", dojT: isoToDMY(s.doj),
    board: s.board || "", medium: s.medium || "", standard: s.standard || "", stream: s.stream || "", type: s.type || "", category: s.category || "",
    hostelId: s.hostelId || "", floorId: s.floorId || "", roomId: s.roomId || "", bedNo: s.bedNo || "", wardenIds: [...(s.wardenIds || [])],
    pn: s.parentName || "", pc: s.parentContact || "", rem: s.remarks || ""
  } : { fn: "", mn: "", ln: "", dobT: "", gender: "", city: "", dojT: "", board: "", medium: "", standard: "", stream: "", type: "", category: "", hostelId: "", floorId: "", roomId: "", bedNo: "", wardenIds: [], pn: "", pc: "", rem: "" };
  const body = openModal("", "full");
  const legacy = s && !s.firstName ? (s.name || "") : ""; // imported with full name only
  const KEYS = { gender: "gender", board: "board", medium: "medium", std: "standard", stream: "stream", type: "type", cat: "category", hostel: "hostelId", floor: "floorId", room: "roomId", bed: "bedNo" };

  const sync = () => {
    ["fn", "mn", "ln", "city", "pn", "pc", "rem"].forEach(k => { const e = $("#" + k, body); if (e) f[k] = e.value; });
    const d = $("#dob", body), j = $("#doj", body); if (d) f.dobT = d.value; if (j) f.dojT = j.value;
  };
  const others = rid => S.students.filter(x => x.roomId === rid && x.id !== f.id);
  const wardensForRoom = rid => S.wardens.filter(w => w.floorId === f.floorId && wardenCovers(w, rid)).map(w => w.id);

  function setField(n, v) {
    switch (n) {
      case "std": f.standard = v ? +v : ""; if (!(f.standard >= 11)) f.stream = ""; break;
      case "type": f.type = v; if (v !== "DLSS") f.category = ""; break;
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
    <h4>Hostel</h4>
    ${grp("Hostel", "hostel", radios("hostel", hostels.map(h => ({ v: h.id, l: `${esc(h.name)} <small>${esc(h.gender)}</small>` })), f.hostelId))}
    ${f.hostelId ? grp("Floor", "floor", radios("floor", floors.map(x => ({ v: x.id, l: esc(x.name) })), f.floorId)) : ""}
    ${f.floorId ? grp("Room No", "room", radios("room", rooms.map(r => { const free = r.beds - others(r.id).length; return { v: r.id, l: `${esc(r.roomNo)} <small>${free}/${r.beds} free</small>` }; }), f.roomId, rooms.filter(r => r.beds - others(r.id).length <= 0).map(r => r.id))) : ""}
    ${room ? grp("Bed No", "bed", radios("bed", [...Array(+room.beds)].map((_, i) => String(i + 1)), f.bedNo, takenBeds)) : ""}
    ${f.floorId ? `<div class="fld"><span>Warden (tick one or more)</span>${checks("ward", wardens.map(w => ({ v: w.id, l: esc(wName(w)) })), f.wardenIds)}${wardens.length ? "" : '<div class="muted sm">No wardens assigned to this floor yet (Settings → Wardens).</div>'}</div>` : ""}
    <h4>Parents</h4>
    <div class="fgrid">${inp("pn", "Parents Name", f.pn, 'class="pcase"')}${inp("pc", "Contact Number (10 digits)", f.pc, 'class="digits" data-len="10" inputmode="numeric"')}</div>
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
    if (f.pc && !/^\d{10}$/.test(f.pc)) return toast("Parent contact must be exactly 10 digits", true);
    try {
      const fresh = await listAll("students");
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
        board: f.board, medium: f.medium, standard: f.standard, stream: f.stream, type: f.type, category: f.category,
        hostelId: f.hostelId, floorId: f.floorId, roomId: f.roomId, bedNo: f.bedNo, wardenIds: f.wardenIds,
        parentName: properCase(f.pn), parentContact: f.pc, remarks: f.rem.trim()
      };
      if (s) await put("students", s.id, data); else await add("students", { ...data, createdAt: Date.now() });
      await reload("students"); closeModal(); toast("Student saved"); refresh();
    } catch (err) { toast(err.message, true); }
  };
}

// ------------------------------------------------------------------ bulk import
const COLS = [["full", "Student Name (full name)"], ["fn", "First Name"], ["mn", "Middle Name"], ["ln", "Last Name"], ["dob", "Date of Birth (DD/MM/YYYY)"], ["gender", "Gender (Male / Female)"], ["city", "City"], ["doj", "Date of Joining (DD/MM/YYYY)"],
  ["board", "Board"], ["medium", "Medium"], ["std", "Standard (1-12)"], ["stream", "Stream"], ["type", "Type (Regular / DLSS)"], ["cat", "Category"],
  ["hostel", "Hostel"], ["floor", "Floor"], ["room", "Room No"], ["bed", "Bed No"], ["ward", "Warden (full names, comma separated)"], ["pn", "Parents Name"], ["pc", "Parent Contact (10 digits)"], ["rem", "Remarks"]];

function buildRow(num, v, taken, count) {
  const errs = [], first = properCase(v.fn), parts = !!(v.fn || v.mn || v.ln);
  if (parts) { if (!first) errs.push("First name missing"); } else if (!v.full) errs.push("Student name missing");
  const nm = parts ? fullName(v.fn, v.mn, v.ln) : properCase(v.full); // full name only → split later by hand
  const d = { firstName: first, middleName: properCase(v.mn), lastName: properCase(v.ln), name: nm, city: properCase(v.city), parentName: properCase(v.pn), remarks: v.rem,
    gender: "", dob: "", doj: "", board: "", medium: "", standard: "", stream: "", type: "", category: "", hostelId: "", floorId: "", roomId: "", bedNo: "", wardenIds: [], parentContact: "" };
  if (v.dob) { const x = dmyToISO(v.dob); x ? (d.dob = x) : errs.push("DOB invalid"); }
  if (v.doj) { const x = dmyToISO(v.doj); x ? (d.doj = x) : errs.push("Joining date invalid"); }
  if (v.gender) { const g = v.gender[0].toLowerCase(); g === "m" ? (d.gender = "Male") : g === "f" ? (d.gender = "Female") : errs.push("Gender must be Male/Female"); }
  const match = (arr, val, label) => { if (!val) return ""; const m = arr.find(x => x.name.toLowerCase() === val.toLowerCase()); if (!m) { errs.push(`${label} "${val}" not in Settings`); return ""; } return m.name; };
  d.board = match(S.boards, v.board, "Board"); d.medium = match(S.mediums, v.medium, "Medium");
  if (v.std) { const n = +v.std; Number.isInteger(n) && n >= 1 && n <= 12 ? (d.standard = n) : errs.push("Standard must be 1-12"); }
  if (v.stream) { if (!(d.standard >= 11)) errs.push("Stream only for Std 11/12"); else d.stream = match(S.streams, v.stream, "Stream"); }
  if (v.type) { const t = v.type.toLowerCase(); t === "regular" ? (d.type = "Regular") : t === "dlss" ? (d.type = "DLSS") : errs.push("Type must be Regular/DLSS"); }
  if (v.cat) { if (d.type !== "DLSS") errs.push("Category only for DLSS"); else d.category = match(S.categories, v.cat, "Category"); }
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

function openBulk() {
  const body = openModal("", "full");
  body.innerHTML = `<h2>Bulk Import Students</h2>
  <p class="muted sm">Paste <b>one student per line</b> in each box — line 1 of every box belongs to student 1, line 2 to student 2, and so on. Keep a line empty to skip that answer. Names are converted to "First Letter Capital" automatically, whatever case you paste.</p>
  ${COLS.map(([k, l]) => `<label class="fld"><span>${l}</span><textarea id="b_${k}" rows="4" wrap="off" placeholder="One per line"></textarea></label>`).join("")}
  <div id="bprev"></div>
  <div class="savebar"><button class="btn" id="bchk">Validate</button><button class="btn pri" id="bgo" disabled>Import</button></div>`;
  let ok = [], auto = false;
  const syncName = () => { // First/Middle/Last pasted → Student Name fills itself and locks; otherwise paste full names there
    const f = $("#b_full", body), L = ["fn", "mn", "ln"].map(k => $("#b_" + k, body).value.replace(/\r/g, "").split("\n")), has = L.some(a => a.some(x => x.trim()));
    if (has) { const n = Math.max(...L.map(a => a.length)); f.value = Array.from({ length: n }, (_, i) => fullName(L[0][i], L[1][i], L[2][i])).join("\n"); }
    else if (auto) f.value = "";
    auto = has; f.readOnly = has; f.classList.toggle("autof", has);
    f.placeholder = has ? "Filled automatically from First / Middle / Last" : "Paste full names here, one per line";
  };
  ["fn", "mn", "ln"].forEach(k => $("#b_" + k, body).addEventListener("input", syncName)); syncName();
  $("#bchk", body).onclick = async () => {
    try { await reload("students"); } catch (e) {}
    const cols = {}; let n = 0;
    COLS.forEach(([k]) => {
      const a = $("#b_" + k, body).value.replace(/\r/g, "").split("\n").map(x => x.trim());
      while (a.length && !a[a.length - 1]) a.pop(); cols[k] = a; n = Math.max(n, a.length);
    });
    const taken = new Set(S.students.filter(s => s.roomId && s.bedNo).map(s => `${s.roomId}:${s.bedNo}`)), count = {};
    S.students.forEach(s => { if (s.roomId) count[s.roomId] = (count[s.roomId] || 0) + 1; });
    const out = [];
    for (let i = 0; i < n; i++) {
      const v = Object.fromEntries(COLS.map(([k]) => [k, cols[k][i] || ""]));
      if (Object.values(v).some(Boolean)) out.push(buildRow(i + 1, v, taken, count));
    }
    ok = out.filter(r => !r.errs.length);
    $("#bprev", body).innerHTML = out.length ? `<div class="card"><b>${ok.length} ready</b> · <b style="color:var(--no)">${out.length - ok.length} with problems</b>
      <div class="scrollx" style="margin-top:8px"><table class="tbl"><thead><tr><th>#</th><th>Name</th><th>Status</th></tr></thead><tbody>${out.map(r => `<tr><td>${r.num}</td><td>${esc(r.data.name)}</td><td>${r.errs.length ? `<span style="color:var(--no)">${esc(r.errs.join("; "))}</span>` : '<span style="color:var(--ok)">✔ OK</span>'}</td></tr>`).join("")}</tbody></table></div></div>` : '<p class="muted">Nothing to import — paste some data first.</p>';
    const go = $("#bgo", body); go.disabled = !ok.length; go.textContent = ok.length ? `Import ${ok.length} valid` : "Import";
  };
  $("#bgo", body).onclick = async () => {
    try {
      await batchSet("students", ok.map(r => ({ id: newId("students"), data: { ...r.data, createdAt: Date.now() } })));
      await reload("students"); closeModal(); toast(`${ok.length} students imported`); refresh();
    } catch (e) { toast(e.message, true); }
  };
}
