// SETTINGS: school, hostels/floors/rooms/beds, wardens, users, user types, board/medium/stream, games, attendance days
import { S, reload, by, hostelName, floorsOf, roomsOf, wardensOf, wName, studentsIn, bedsOfHostel, PAGE_LIST } from "./store.js";
import { add, put, remove, newId, batchSet, batchDelete } from "./firebase.js";
import { $, $$, esc, toast, openModal, closeModal, rerender, radios, checks, properCase, nat, sha256, askConfirm, askPrompt } from "./util.js";

const TABS = [["school", "School"], ["hostels", "Hostels & Floors"], ["wardens", "Wardens"], ["users", "Users"], ["types", "User Types"], ["acad", "Board · Medium · Stream"], ["games", "Category"], ["sports", "Sports"], ["desig", "Designations"], ["locker", "Locker Items"], ["att", "Attendance"]];
let tab = "school";

export async function renderSettings(el) {
  const draw = () => {
    el.innerHTML = `<div class="tabs">${TABS.map(([k, l]) => `<button data-t="${k}" class="${k === tab ? "on" : ""}">${l}</button>`).join("")}</div><div id="stab"></div>`;
    $$(".tabs button", el).forEach(b => (b.onclick = () => { tab = b.dataset.t; draw(); }));
    const box = $("#stab", el), r = () => TABF[tab](box, r);
    S.refresh = r; r();
  };
  draw();
}

const TABF = {
  school: schoolTab, hostels: hostelsTab, wardens: wardensTab, users: usersTab, types: typesTab,
  acad: (b, r) => { b.innerHTML = '<div id="l1"></div><div id="l2"></div><div id="l3"></div>'; const mk = (id, o) => { const x = $("#" + id, b); listEditor(x, () => mk(id, o), o); };
    mk("l1", { col: "boards", title: "Boards", field: "board", hint: "e.g. CBSE, ICSE, State Board. Shown as radio buttons in the student form." });
    mk("l2", { col: "mediums", title: "Medium (language)", field: "medium", hint: "e.g. English, Hindi, Marathi." });
    mk("l3", { col: "streams", title: "Streams (Std 11 & 12)", field: "stream", hint: "e.g. Science, Commerce, Arts." }); },
  games: (b, r) => listEditor(b, r, { col: "categories", title: "Category", field: "category", hint: "Create any category you like, e.g. Young Talent, Proven Talent, Hire Talent. Shown only for DLSS students." }),
  sports: sportsTab,
  locker: (b, r) => listEditor(b, r, { col: "lockerItems", title: "Locker Items", field: "item", hint: "Money is always available by default. Add items like Mobile Phone, Kit, Documents." }),
  desig: (b, r) => listEditor(b, r, { col: "designations", title: "Designations", field: "designation", hint: "Used in Contacts, e.g. Warden, Management, MD, Principal." }),
  att: attTab
};

// ----------------------------------------------------------------- School
function schoolTab(box) {
  const s = S.school;
  box.innerHTML = `<div class="card"><h3>School details</h3><div class="fgrid">
    <label class="fld"><span>School Name</span><input id="sn" value="${esc(s.name || "")}"></label>
    <label class="fld"><span>School Address</span><input id="sa" value="${esc(s.address || "")}"></label>
    <label class="fld"><span>District</span><input id="sd" value="${esc(s.district || "")}"></label>
    <label class="fld"><span>State</span><input id="ss" value="${esc(s.state || "")}"></label>
    <label class="fld"><span>PIN Code</span><input id="sp" class="digits" data-len="6" inputmode="numeric" value="${esc(s.pin || "")}"></label></div>
    <button class="btn pri" id="sv">Save</button></div>`;
  $("#sv", box).onclick = async () => {
    const pin = $("#sp", box).value; if (pin && pin.length !== 6) return toast("PIN code must be 6 digits", true);
    const d = { name: $("#sn", box).value.trim(), address: $("#sa", box).value.trim(), district: properCase($("#sd", box).value), state: properCase($("#ss", box).value), pin };
    try { await put("settings", "school", d); S.school = d; S.refreshBrand && S.refreshBrand(); toast("School details saved"); } catch (e) { toast(e.message, true); }
  };
}

// ----------------------------------------------------------------- Hostels, floors, rooms, beds
function hostelsTab(box, r) {
  const floorBlock = f => {
    const rooms = roomsOf(f.id), ws = wardensOf(f.id), beds = rooms.reduce((n, x) => n + (+x.beds || 0), 0);
    return `<div class="floor"><div class="fhead"><div><b>${esc(f.name)}</b> <span class="muted sm">${rooms.length} rooms · ${beds} beds · ${ws.length} warden${ws.length === 1 ? "" : "s"} · ${studentsIn("floorId", f.id).length} students</span></div>
      <div><button class="btn sm" data-a="aw" data-id="${f.id}">+ Warden</button> <button class="btn sm" data-a="rf" data-id="${f.id}">Rename</button> <button class="btn sm bad" data-a="df" data-id="${f.id}">Delete</button></div></div>
      <div>${ws.map(w => `<button class="tag" style="border:0;cursor:pointer" data-a="ew" data-id="${w.id}">👤 ${esc(wName(w))}</button>`).join("")}</div>
      <div style="margin-top:6px">${rooms.map(x => `<button class="rchip" data-a="er" data-id="${x.id}">${esc(x.roomNo)} <small>${x.beds}🛏</small></button>`).join("") || '<span class="muted sm">No rooms yet</span>'}</div>
      <div class="addrow"><input placeholder="Room from" data-rf="${f.id}"><input placeholder="to (optional)" data-rt="${f.id}"><input placeholder="Beds" type="number" min="1" data-rb="${f.id}"><button class="btn sm pri" data-a="ar" data-id="${f.id}">+ Rooms</button></div></div>`;
  };
  const hostelCard = h => `<div class="card hcard"><div class="hhead"><div><b style="font-size:17px">${esc(h.name)}</b> <span class="tag">${esc(h.gender)}</span>
    <div class="muted sm">${floorsOf(h.id).length} floors · ${S.rooms.filter(x => x.hostelId === h.id).length} rooms · ${bedsOfHostel(h.id)} beds · ${studentsIn("hostelId", h.id).length} students</div></div>
    <div><button class="btn sm" data-a="eh" data-id="${h.id}">Edit</button> <button class="btn sm bad" data-a="dh" data-id="${h.id}">Delete</button></div></div>
    <div class="row"><input placeholder="New floor name (e.g. Ground, 1st)" data-fin="${h.id}"><button class="btn sm pri" data-a="af" data-id="${h.id}">+ Floor</button></div>
    ${floorsOf(h.id).map(floorBlock).join("")}</div>`;

  box.innerHTML = `<div class="card"><h3>Add Hostel</h3><div class="row"><input id="hn" placeholder="Hostel name" onkeydown="if(event.key==='Enter')document.getElementById('ah').click()"></div>
    <div class="fld" style="margin-top:8px"><span>Gender</span>${radios("hg", ["Male", "Female", "Both"], "Male")}</div><button class="btn pri" id="ah" data-a="ah">Add Hostel</button></div>
    ${[...S.hostels].sort((a, b) => nat(a.name, b.name)).map(hostelCard).join("") || '<p class="muted">No hostels yet. Add one above, then add floors → rooms → beds.</p>'}`;

  const done = async (...cols) => { await reload(...cols); r(); };
  const val = (attr, id) => box.querySelector(`[${attr}="${id}"]`).value.trim();
  const A = {
    async ah() {
      const name = $("#hn", box).value.trim(); if (!name) throw new Error("Enter hostel name");
      if (S.hostels.some(h => h.name.toLowerCase() === name.toLowerCase())) throw new Error("Hostel already exists");
      await add("hostels", { name, gender: $('input[name="hg"]:checked', box).value }); await done("hostels");
    },
    eh(id) {
      const h = by(S.hostels, id), body = openModal(`<h3>Edit Hostel</h3><label class="fld"><span>Name</span><input id="en" value="${esc(h.name)}"></label><div class="fld"><span>Gender</span>${radios("eg", ["Male", "Female", "Both"], h.gender)}</div><div class="savebar"><button class="btn pri" id="es">Save</button></div>`);
      $("#es", body).onclick = async () => {
        const name = $("#en", body).value.trim(), g = $('input[name="eg"]:checked', body).value; if (!name) return toast("Enter name", true);
        if (g !== "Both" && studentsIn("hostelId", id).some(s => s.gender && s.gender !== g)) return toast(`Hostel has students of the other gender`, true);
        await put("hostels", id, { name, gender: g }); closeModal(); await done("hostels");
      };
    },
    async dh(id) {
      if (studentsIn("hostelId", id).length) throw new Error("Remove or move this hostel's students first");
      if (S.wardens.some(w => w.hostelId === id)) throw new Error("Delete this hostel's wardens first");
      if (!await askConfirm("Delete this hostel with all its floors and rooms?")) return;
      await batchDelete("rooms", S.rooms.filter(x => x.hostelId === id).map(x => x.id)); await batchDelete("floors", S.floors.filter(x => x.hostelId === id).map(x => x.id));
      await remove("hostels", id); await done("hostels", "floors", "rooms");
    },
    async af(id) {
      const name = val("data-fin", id); if (!name) throw new Error("Enter floor name");
      if (floorsOf(id).some(f => f.name.toLowerCase() === name.toLowerCase())) throw new Error("Floor already exists");
      await add("floors", { hostelId: id, name, order: Date.now() }); await done("floors");
    },
    async rf(id) { const f = by(S.floors, id), n = await askPrompt("Rename floor", f.name); if (n && n.trim()) { await put("floors", id, { name: n.trim() }); await done("floors"); } },
    async df(id) {
      if (studentsIn("floorId", id).length) throw new Error("This floor has students");
      if (wardensOf(id).length) throw new Error("Delete the floor's wardens first");
      if (!await askConfirm("Delete this floor and its rooms?")) return;
      await batchDelete("rooms", roomsOf(id).map(x => x.id)); await remove("floors", id); await done("floors", "rooms");
    },
    async ar(id) {
      const f = by(S.floors, id), a = val("data-rf", id), b = val("data-rt", id), beds = +val("data-rb", id);
      if (!a) throw new Error("Enter room number"); if (!(beds >= 1)) throw new Error("Enter number of beds (1 or more)");
      let nums = [a];
      if (b) {
        const x = +a, y = +b; if (!Number.isInteger(x) || !Number.isInteger(y) || y < x) throw new Error("For a range use whole numbers, 'to' ≥ 'from'");
        if (y - x > 199) throw new Error("Add at most 200 rooms at a time"); nums = Array.from({ length: y - x + 1 }, (_, i) => String(x + i));
      }
      const have = new Set(roomsOf(id).map(x => String(x.roomNo).toLowerCase())), fresh = nums.filter(n => !have.has(n.toLowerCase()));
      await batchSet("rooms", fresh.map(n => ({ id: newId("rooms"), data: { hostelId: f.hostelId, floorId: id, roomNo: n, beds } })));
      toast(`${fresh.length} room(s) added${fresh.length < nums.length ? ` (${nums.length - fresh.length} already existed)` : ""}`); await done("rooms");
    },
    er(id) {
      const rm = by(S.rooms, id), occ = studentsIn("roomId", id), minBeds = Math.max(occ.length, ...occ.map(s => +s.bedNo || 0), 1);
      const body = openModal(`<h3>Room ${esc(rm.roomNo)}</h3><label class="fld"><span>Room No</span><input id="rn" value="${esc(rm.roomNo)}"></label><label class="fld"><span>Beds (min ${minBeds}, ${occ.length} students living here)</span><input id="rbd" type="number" min="${minBeds}" value="${rm.beds}"></label>
        <div class="savebar"><button class="btn pri" id="rs">Save</button><button class="btn bad" id="rd">Delete room</button></div>`);
      $("#rs", body).onclick = async () => {
        const no = $("#rn", body).value.trim(), b = +$("#rbd", body).value; if (!no) return toast("Enter room number", true);
        if (!(b >= minBeds)) return toast(`Beds cannot be less than ${minBeds}`, true);
        if (roomsOf(rm.floorId).some(x => x.id !== id && String(x.roomNo).toLowerCase() === no.toLowerCase())) return toast("Room number already exists on this floor", true);
        await put("rooms", id, { roomNo: no, beds: b }); closeModal(); await done("rooms");
      };
      $("#rd", body).onclick = async () => { if (occ.length) return toast("Room has students", true); if (!await askConfirm("Delete this room?")) return; await remove("rooms", id); closeModal(); await done("rooms"); };
    },
    aw(id) { const f = by(S.floors, id); wardenModal(null, { hostelId: f.hostelId, floorId: id }); },
    ew(id) { wardenModal(by(S.wardens, id)); }
  };
  box.onclick = async e => { const b = e.target.closest("[data-a]"); if (!b) return; try { await A[b.dataset.a](b.dataset.id); } catch (err) { toast(err.message, true); } };
}

// ----------------------------------------------------------------- Wardens
export async function createUser({ userId, pin, type, wardenId }) {
  userId = (userId || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{3,20}$/.test(userId)) throw new Error("User ID: 3-20 capital letters / digits");
  if (!/^\d{6}$/.test(pin)) throw new Error("PIN must be exactly 6 digits");
  if (S.users.some(u => u.userId === userId)) throw new Error("User ID already exists");
  const salt = crypto.randomUUID(), pinHash = await sha256(`${salt}:${userId}:${pin}`);
  const id = await add("users", { userId, salt, pinHash, type, wardenId: wardenId || "", active: true, createdAt: Date.now() });
  await reload("users"); return id;
}

function wardensTab(box, r) {
  box.innerHTML = `<div class="row" style="margin-bottom:10px"><button class="btn pri" id="nw">+ Add Warden</button></div>` +
    ([...S.wardens].sort((a, b) => nat(wName(a), wName(b))).map(w => {
      const u = S.users.find(x => x.wardenId === w.id), rooms = (w.roomIds || []).map(id => by(S.rooms, id)?.roomNo).filter(Boolean).sort(nat);
      return `<div class="card"><div class="hhead"><div><b>${esc(wName(w))}</b><div class="muted sm">📞 ${esc(w.contact || "—")} · ${esc(hostelName(w.hostelId))} › ${esc(by(S.floors, w.floorId)?.name || "")}</div>
        <div class="muted sm">Rooms: ${rooms.length ? esc(rooms.join(", ")) + ` (${rooms.length})` : "All rooms on floor"}</div><div class="muted sm">Login: ${u ? "<b>" + esc(u.userId) + "</b>" : "not created"}</div></div>
        <div><button class="btn sm" data-e="${w.id}">Edit</button> <button class="btn sm bad" data-d="${w.id}">Delete</button></div></div></div>`;
    }).join("") || '<p class="muted">No wardens yet. Add them here or from a floor in Hostels & Floors.</p>');
  $("#nw", box).onclick = () => wardenModal(null);
  box.onclick = async e => {
    const ed = e.target.closest("[data-e]"), dl = e.target.closest("[data-d]");
    if (ed) wardenModal(by(S.wardens, ed.dataset.e));
    if (dl) {
      const w = by(S.wardens, dl.dataset.d); if (!await askConfirm(`Delete warden ${wName(w)} and their login?`)) return;
      try {
        await batchDelete("users", S.users.filter(u => u.wardenId === w.id).map(u => u.id)); await remove("wardens", w.id);
        const aff = S.students.filter(s => (s.wardenIds || []).includes(w.id)).map(s => ({ id: s.id, data: { wardenIds: s.wardenIds.filter(x => x !== w.id) } }));
        await batchSet("students", aff); await reload("wardens", "users", "students"); r();
      } catch (err) { toast(err.message, true); }
    }
  };
}

function wardenModal(w, def = {}) {
  const f = w ? { fn: w.firstName || "", mn: w.middleName || "", ln: w.lastName || "", ct: w.contact || "", hostelId: w.hostelId || "", floorId: w.floorId || "", roomIds: [...(w.roomIds || [])] }
    : { fn: "", mn: "", ln: "", ct: "", hostelId: def.hostelId || "", floorId: def.floorId || "", roomIds: [] };
  const hasLogin = w && S.users.some(u => u.wardenId === w.id), lg = { u: "", p: "", c: "" };
  const body = openModal("", "full");
  const sync = () => { [["fn", "fn"], ["mn", "mn"], ["ln", "ln"], ["ct", "ct"]].forEach(([id, k]) => { const e = $("#w" + id, body); if (e) f[k] = e.value; }); ["u", "p", "c"].forEach(k => { const e = $("#wl" + k, body); if (e) lg[k] = e.value; }); };
  const html = () => {
    const fl = f.hostelId ? floorsOf(f.hostelId) : [], rooms = f.floorId ? roomsOf(f.floorId) : [];
    return `<h2>${w ? "Edit" : "Add"} Warden</h2><div class="fgrid">
      <label class="fld"><span>First Name *</span><input id="wfn" class="pcase" value="${esc(f.fn)}"></label><label class="fld"><span>Middle Name</span><input id="wmn" class="pcase" value="${esc(f.mn)}"></label>
      <label class="fld"><span>Last Name</span><input id="wln" class="pcase" value="${esc(f.ln)}"></label><label class="fld"><span>Contact No (10 digits)</span><input id="wct" class="digits" data-len="10" inputmode="numeric" value="${esc(f.ct)}"></label>
      <label class="fld"><span>Hostel *</span><select id="whs"><option value="">Select</option>${S.hostels.map(h => `<option value="${h.id}"${h.id === f.hostelId ? " selected" : ""}>${esc(h.name)}</option>`).join("")}</select></label>
      <label class="fld"><span>Floor *</span><select id="wfl"><option value="">Select</option>${fl.map(x => `<option value="${x.id}"${x.id === f.floorId ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label></div>
    ${f.floorId ? `<div class="fld"><span>Rooms responsible for <span class="muted sm">(leave all unticked = every room on the floor)</span></span>
      <div class="row" style="margin-bottom:6px"><button class="btn sm" type="button" data-all="1">Select all</button><button class="btn sm" type="button" data-all="0">Clear</button></div>
      ${checks("wr", rooms.map(x => { const oth = S.wardens.filter(o => o.floorId === f.floorId && o.id !== w?.id && o.roomIds?.includes(x.id)).map(wName); return { v: x.id, l: `${esc(x.roomNo)} <small>${x.beds}🛏${oth.length ? " · " + esc(oth.join(", ")) : ""}</small>` }; }), f.roomIds)}</div>` : ""}
    ${hasLogin ? '<p class="muted sm">This warden already has a login (see Users tab).</p>' : `<h4>Create Login (optional)</h4><p class="muted sm">User type will be Warden.</p><div class="fgrid">
      <label class="fld"><span>User ID</span><input id="wlu" class="uid" maxlength="20" value="${esc(lg.u)}"></label><label class="fld"><span>PIN (6 digits)</span><input id="wlp" class="digits" data-len="6" type="password" inputmode="numeric" value="${esc(lg.p)}"></label>
      <label class="fld"><span>Confirm PIN</span><input id="wlc" class="digits" data-len="6" type="password" inputmode="numeric" value="${esc(lg.c)}"></label></div>`}
    <div class="savebar"><button class="btn pri" id="wsv">Save</button><button class="btn" data-close>Cancel</button></div>`;
  };
  const draw = () => rerender(body, html()); draw();
  body.onchange = e => {
    sync(); const t = e.target;
    if (t.id === "whs") { f.hostelId = t.value; f.floorId = ""; f.roomIds = []; draw(); }
    else if (t.id === "wfl") { f.floorId = t.value; f.roomIds = []; draw(); }
    else if (t.name === "wr") f.roomIds = $$('input[name="wr"]:checked', body).map(x => x.value);
  };
  body.onclick = async e => {
    const all = e.target.closest("[data-all]");
    if (all) { sync(); f.roomIds = all.dataset.all === "1" ? roomsOf(f.floorId).map(x => x.id) : []; return draw(); }
    if (e.target.id !== "wsv") return;
    sync();
    const fn = properCase(f.fn); if (!fn) return toast("First Name is required", true);
    if (f.ct && !/^\d{10}$/.test(f.ct)) return toast("Contact must be 10 digits", true);
    if (!f.hostelId || !f.floorId) return toast("Select hostel and floor", true);
    const wantLogin = !hasLogin && (lg.u || lg.p || lg.c);
    if (wantLogin) {
      if (!/^[A-Z0-9]{3,20}$/.test(lg.u)) return toast("User ID: 3-20 capital letters / digits", true);
      if (!/^\d{6}$/.test(lg.p)) return toast("PIN must be exactly 6 digits", true);
      if (lg.p !== lg.c) return toast("PIN and Confirm PIN do not match", true);
      if (S.users.some(u => u.userId === lg.u)) return toast("User ID already exists", true);
    }
    try {
      const data = { firstName: fn, middleName: properCase(f.mn), lastName: properCase(f.ln), contact: f.ct, hostelId: f.hostelId, floorId: f.floorId, roomIds: f.roomIds };
      let id = w?.id; if (w) await put("wardens", id, data); else id = await add("wardens", { ...data, createdAt: Date.now() });
      if (wantLogin) await createUser({ userId: lg.u, pin: lg.p, type: "Warden", wardenId: id });
      await reload("wardens", "users"); closeModal(); toast("Warden saved"); S.refresh && S.refresh();
    } catch (err) { toast(err.message, true); }
  };
}

// ----------------------------------------------------------------- Users
function usersTab(box, r) {
  const types = S.userTypes.map(t => t.name);
  box.innerHTML = `<div class="card"><h3>Create User</h3><div class="fgrid">
    <label class="fld"><span>User ID</span><input id="nu" class="uid" maxlength="20"></label>
    <label class="fld"><span>User Type</span><select id="nt">${types.map(t => `<option>${esc(t)}</option>`).join("")}</select></label>
    <label class="fld"><span>PIN (6 digits)</span><input id="np" class="digits" data-len="6" type="password" inputmode="numeric"></label>
    <label class="fld"><span>Confirm PIN</span><input id="nc" class="digits" data-len="6" type="password" inputmode="numeric"></label>
    <label class="fld" id="nwl" style="display:none"><span>Link to warden</span><select id="nw"><option value="">None</option>${S.wardens.map(w => `<option value="${w.id}">${esc(wName(w))} — ${esc(hostelName(w.hostelId))}</option>`).join("")}</select></label></div>
    <button class="btn pri" id="cu">Create User</button></div>
    <div class="card"><h3>All Users (${S.users.length})</h3>${[...S.users].sort((a, b) => nat(a.userId, b.userId)).map(u => `<div class="li"><span><b>${esc(u.userId)}</b> <span class="tag">${esc(u.type)}</span>${u.active === false ? '<span class="tag" style="background:#fde3e3;color:var(--no)">disabled</span>' : ""}<div class="muted sm">${u.wardenId ? "Warden: " + esc(wName(by(S.wardens, u.wardenId))) : ""}</div></span>
      <span><button class="btn sm" data-p="${u.id}">Reset PIN</button> <button class="btn sm" data-t="${u.id}">${u.active === false ? "Enable" : "Disable"}</button> <button class="btn sm bad" data-d="${u.id}">Delete</button></span></div>`).join("")}</div>`;
  const tsel = $("#nt", box), upd = () => ($("#nwl", box).style.display = tsel.value === "Warden" ? "" : "none"); tsel.onchange = upd; upd();
  $("#cu", box).onclick = async () => {
    const p = $("#np", box).value; if (p !== $("#nc", box).value) return toast("PIN and Confirm PIN do not match", true);
    try { await createUser({ userId: $("#nu", box).value, pin: p, type: tsel.value, wardenId: tsel.value === "Warden" ? $("#nw", box).value : "" }); toast("User created"); r(); } catch (e) { toast(e.message, true); }
  };
  const admins = () => S.users.filter(u => u.type === "Admin" && u.active !== false).length;
  box.onclick = async e => {
    const p = e.target.closest("[data-p]"), t = e.target.closest("[data-t]"), d = e.target.closest("[data-d]");
    try {
      if (p) {
        const u = by(S.users, p.dataset.p), body = openModal(`<h3>Reset PIN — ${esc(u.userId)}</h3><label class="fld"><span>New PIN (6 digits)</span><input id="rp" class="digits" data-len="6" type="password" inputmode="numeric"></label><label class="fld"><span>Confirm PIN</span><input id="rc" class="digits" data-len="6" type="password" inputmode="numeric"></label><div class="savebar"><button class="btn pri" id="rs">Save</button></div>`);
        $("#rs", body).onclick = async () => {
          const a = $("#rp", body).value; if (!/^\d{6}$/.test(a)) return toast("PIN must be exactly 6 digits", true); if (a !== $("#rc", body).value) return toast("PINs do not match", true);
          const salt = crypto.randomUUID(); await put("users", u.id, { salt, pinHash: await sha256(`${salt}:${u.userId}:${a}`) }); await reload("users"); closeModal(); toast("PIN updated");
        };
      }
      if (t) { const u = by(S.users, t.dataset.t); if (u.id === S.me.id) throw new Error("You cannot disable your own login"); if (u.type === "Admin" && u.active !== false && admins() < 2) throw new Error("Keep at least one active Admin"); await put("users", u.id, { active: u.active === false }); await reload("users"); r(); }
      if (d) { const u = by(S.users, d.dataset.d); if (u.id === S.me.id) throw new Error("You cannot delete yourself"); if (u.type === "Admin" && admins() < 2) throw new Error("Keep at least one active Admin"); if (!await askConfirm(`Delete user ${u.userId}?`)) return; await remove("users", u.id); await reload("users"); r(); }
    } catch (err) { toast(err.message, true); }
  };
}

// ----------------------------------------------------------------- User types
function typesTab(box, r) {
  box.innerHTML = `<div class="card"><h3>Add User Type</h3><div class="row"><input id="tn" placeholder="e.g. Accountant"><button class="btn pri" id="ta">Add</button></div></div>` +
    S.userTypes.map(t => `<div class="card"><div class="hhead"><b>${esc(t.name)}</b>${t.name === "Admin" ? '<span class="tag">full access</span>' : `<button class="btn sm bad" data-d="${t.id}">Delete</button>`}</div>
      <div class="muted sm">Pages this type can open:</div>${checks("pg_" + t.id, PAGE_LIST.map(([k, l]) => ({ v: k, l })), t.name === "Admin" ? PAGE_LIST.map(p => p[0]) : t.pages || []).replace(t.name === "Admin" ? /<input /g : /$^/, t.name === "Admin" ? "<input disabled " : "")}</div>`).join("");
  $("#ta", box).onclick = async () => {
    const n = $("#tn", box).value.trim(); if (!n) return toast("Enter a name", true); if (S.userTypes.some(t => t.name.toLowerCase() === n.toLowerCase())) return toast("Type already exists", true);
    try { await add("userTypes", { name: n, pages: ["home"] }); await reload("userTypes"); r(); } catch (e) { toast(e.message, true); }
  };
  box.onchange = async e => {
    const t = e.target; if (!t.name?.startsWith("pg_")) return;
    const id = t.name.slice(3); const pages = $$(`input[name="${t.name}"]:checked`, box).map(x => x.value);
    try { await put("userTypes", id, { pages }); await reload("userTypes"); toast("Access updated"); } catch (err) { toast(err.message, true); }
  };
  box.onclick = async e => {
    const d = e.target.closest("[data-d]"); if (!d) return; const t = by(S.userTypes, d.dataset.d);
    if (S.users.some(u => u.type === t.name)) return toast("Users still have this type", true);
    if (!await askConfirm(`Delete type ${t.name}?`)) return;
    try { await remove("userTypes", t.id); await reload("userTypes"); r(); } catch (err) { toast(err.message, true); }
  };
}

// ----------------------------------------------------------------- generic name lists (board, medium, stream, category)
function listEditor(box, r, { col, title, field, hint }) {
  const items = [...S[col]].sort((a, b) => nat(a.name, b.name));
  box.innerHTML = `<div class="card"><h3>${title}</h3><p class="muted sm">${hint}</p><div class="row"><input id="ni_${col}" placeholder="Name"><button class="btn pri" data-add="1">Add</button></div></div>
    <div class="card">${items.map(i => `<div class="li"><span>${esc(i.name)} <span class="muted sm">(${studentsIn(field, i.name).length} students)</span></span><span><button class="btn sm" data-e="${i.id}">Edit</button> <button class="btn sm bad" data-d="${i.id}">Delete</button></span></div>`).join("") || '<p class="muted">Nothing created yet.</p>'}</div>`;
  box.onclick = async e => {
    try {
      if (e.target.closest("[data-add]")) {
        const n = $("#ni_" + col, box).value.trim(); if (!n) throw new Error("Enter a name"); if (S[col].some(x => x.name.toLowerCase() === n.toLowerCase())) throw new Error("Already exists");
        await add(col, { name: n }); await reload(col); r();
      }
      const ed = e.target.closest("[data-e]"), dl = e.target.closest("[data-d]");
      if (ed) {
        const it = by(S[col], ed.dataset.e), n = await askPrompt("Rename", it.name); if (!n || !n.trim() || n.trim() === it.name) return;
        if (S[col].some(x => x.id !== it.id && x.name.toLowerCase() === n.trim().toLowerCase())) throw new Error("Already exists");
        await put(col, it.id, { name: n.trim() });
        await batchSet("students", studentsIn(field, it.name).map(s => ({ id: s.id, data: { [field]: n.trim() } }))); await reload(col, "students"); r();
      }
      if (dl) {
        const it = by(S[col], dl.dataset.d), used = studentsIn(field, it.name).length; if (used) throw new Error(`${used} students use "${it.name}" — change them first`);
        if (!await askConfirm(`Delete "${it.name}"?`)) return; await remove(col, it.id); await reload(col); r();
      }
    } catch (err) { toast(err.message, true); }
  };
}

// ----------------------------------------------------------------- Attendance rule
function attTab(box) {
  box.innerHTML = `<div class="card"><h3>Attendance back-days</h3><p class="muted sm">How many days back attendance can be taken or edited (0 = today only). Future dates are never allowed.</p>
    <div class="row"><input id="ad" type="number" min="0" max="365" value="${+S.app.attendanceDaysBack || 0}"><button class="btn pri" id="sv">Save</button><button class="btn" id="cl">Clear (today only)</button></div></div>`;
  const save = async n => { try { await put("settings", "app", { attendanceDaysBack: n }); S.app.attendanceDaysBack = n; $("#ad", box).value = n; toast(`Saved: ${n} day(s) back`); } catch (e) { toast(e.message, true); } };
  $("#sv", box).onclick = () => { const n = Math.floor(+$("#ad", box).value); if (!(n >= 0 && n <= 365)) return toast("Enter 0 to 365", true); save(n); };
  $("#cl", box).onclick = () => save(0);
}

// ----------------------------------------------------------------- Sports (name + code, e.g. Basketball (BB))
function sportsTab(box, r) {
  const items = [...S.sports].sort((a, b) => nat(a.name, b.name));
  box.innerHTML = `<div class="card"><h3>Sports</h3><p class="muted sm">e.g. Basketball with code BB. Shown only for DLSS students.</p><div class="row"><input id="sn_" placeholder="Sport name"><input id="sc_" class="uid" maxlength="6" placeholder="Code (BB)" style="max-width:130px"><button class="btn pri" data-add="1">Add</button></div></div>
    <div class="card">${items.map(i => `<div class="li"><span>${esc(i.name)} <span class="tag">${esc(i.code || "")}</span> <span class="muted sm">(${studentsIn("sport", i.name).length} students)</span></span><span><button class="btn sm" data-e="${i.id}">Edit</button> <button class="btn sm bad" data-d="${i.id}">Delete</button></span></div>`).join("") || '<p class="muted">Nothing created yet.</p>'}</div>`;
  const chk = (n, c, id) => {
    if (!n) throw new Error("Enter sport name"); if (!c) throw new Error("Enter sport code");
    if (S.sports.some(x => x.id !== id && (x.name.toLowerCase() === n.toLowerCase() || x.code === c))) throw new Error("Sport name or code already exists");
  };
  box.onclick = async e => {
    try {
      if (e.target.closest("[data-add]")) { const n = properCase($("#sn_", box).value), c = $("#sc_", box).value; chk(n, c); await add("sports", { name: n, code: c }); await reload("sports"); r(); }
      const ed = e.target.closest("[data-e]"), dl = e.target.closest("[data-d]");
      if (ed) {
        const it = by(S.sports, ed.dataset.e), body = openModal(`<h3>Edit Sport</h3><label class="fld"><span>Name</span><input id="en_" value="${esc(it.name)}"></label><label class="fld"><span>Code</span><input id="ec_" class="uid" maxlength="6" value="${esc(it.code || "")}"></label><div class="savebar"><button class="btn pri" id="es_">Save</button></div>`);
        $("#es_", body).onclick = async () => {
          try {
            const n = properCase($("#en_", body).value), c = $("#ec_", body).value; chk(n, c, it.id);
            await put("sports", it.id, { name: n, code: c });
            if (n !== it.name) await batchSet("students", studentsIn("sport", it.name).map(s => ({ id: s.id, data: { sport: n } })));
            await reload("sports", "students"); closeModal(); r();
          } catch (err) { toast(err.message, true); }
        };
      }
      if (dl) {
        const it = by(S.sports, dl.dataset.d), used = studentsIn("sport", it.name).length; if (used) throw new Error(`${used} students use "${it.name}" — change them first`);
        if (!await askConfirm(`Delete "${it.name}"?`)) return; await remove("sports", it.id); await reload("sports"); r();
      }
    } catch (err) { toast(err.message, true); }
  };
}
