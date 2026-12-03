// ATTENDANCE: take / edit attendance (P / A / T) per hostel + floor
import { myStudents, S, by, roomNo, floorName, floorsOf, wardenCovers, typeCat, hostelName, sportOf } from "./store.js";
import { confirmPin } from "./studatt.js";
import { listWhere, batchSet } from "./firebase.js";
import { $, $$, esc, toast, dateField, isoToDMY, dmyToISO, todayISO, addDays, nat, radios } from "./util.js";

export async function renderAttendance(el) {
  const w = S.me.wardenId ? by(S.wardens, S.me.wardenId) : null; // wardens only see their own floor / rooms
  const maxD = todayISO(), minD = addDays(maxD, -(+S.app.attendanceDaysBack || 0));
  const hostels = (w ? S.hostels.filter(h => h.id === w.hostelId) : [...S.hostels]).sort((a, b) => nat(a.name, b.name));
  const st = { date: maxD, hostel: w ? w.hostelId : hostels.length === 1 ? hostels[0].id : "", floor: w ? w.floorId : "", type: "", cat: "", std: "", sort: "room" };
  let saved = {}, marks = {};

  const floorOpts = () => {
    if (!st.hostel) return '<option value="">Select hostel first</option>';
    const fl = floorsOf(st.hostel).filter(f => !w || f.id === w.floorId);
    return (w ? "" : '<option value="">All floors</option>') + fl.map(f => `<option value="${f.id}"${f.id === st.floor ? " selected" : ""}>${esc(f.name)}</option>`).join("");
  };
  const catWrap = () => st.type === "DLSS" ? `<div class="fld"><span>Category</span>${radios("cat", [{ v: "", l: "All" }, ...S.categories.map(c => ({ v: c.name, l: esc(c.name) }))], st.cat)}</div>` : "";

  el.innerHTML = `
  <div class="card">
    <div class="fgrid">
      <div class="fld"><span>Date</span>${dateField("adate", isoToDMY(st.date), minD, maxD)}<div class="muted sm" id="adh">Allowed: ${isoToDMY(minD)} to ${isoToDMY(maxD)} (last ${+S.app.attendanceDaysBack || 0} days)</div></div>
      <label class="fld"><span>Hostel</span><select id="ah">${hostels.length === 1 ? "" : '<option value="">Select hostel</option>'}${hostels.map(h => `<option value="${h.id}"${h.id === st.hostel ? " selected" : ""}>${esc(h.name)}</option>`).join("")}</select></label>
      <label class="fld"><span>Floor</span><select id="af">${floorOpts()}</select></label>
      <label class="fld"><span>Sort</span><select id="as"><option value="room">Room wise (then A–Z)</option><option value="az">Alphabetical A → Z</option><option value="za">Alphabetical Z → A</option><option value="stdl">Standard low → high</option><option value="stdh">Standard high → low</option></select></label>
    </div>
    <div class="fld"><span>Type</span>${radios("type", [{ v: "", l: "All" }, "Regular", "DLSS"], st.type)}</div>
    <div id="catw">${catWrap()}</div>
    <label class="fld"><span>Standard</span><select id="astd"><option value="">All standards</option>${[...Array(12)].map((_, i) => `<option value="${i + 1}">Std ${i + 1}</option>`).join("")}</select></label>
  </div>
  <div class="row"><button class="btn sm" id="allp">Mark all Present</button><button class="btn sm" id="clr">Clear marks</button></div>
  <div class="sumbar" id="sum"></div>
  <div id="alist"></div>
  <div class="savebar"><button class="btn pri" id="asave">💾 Save Attendance</button></div>`;

  const detail = s => [floorName(s.floorId), s.bedNo ? "Bed " + s.bedNo : "", s.type, sportOf(s)?.code || s.sport, s.category, s.board, s.medium, s.standard ? "Std " + s.standard : "", s.stream, hostelName(s.hostelId), s.gender].filter(Boolean).join(" · ") || "—";
  const cmpName = (a, b) => nat(a.name, b.name);
  const cmpRoom = (a, b) => { const ra = roomNo(a.roomId), rb = roomNo(b.roomId); if (!ra && rb) return 1; if (ra && !rb) return -1; return nat(ra, rb) || cmpName(a, b); };
  const SORTS = { room: cmpRoom, az: cmpName, za: (a, b) => cmpName(b, a), stdl: (a, b) => ((+a.standard || 99) - (+b.standard || 99)) || cmpName(a, b), stdh: (a, b) => ((+b.standard || 0) - (+a.standard || 0)) || cmpName(a, b) };

  const rows = () => {
    if (!st.hostel) return [];
    let l = w ? [...myStudents()] : myStudents().filter(s => s.hostelId === st.hostel); // a warden sees every student assigned to them, even without room / bed
    if (st.floor && !w) l = l.filter(s => s.floorId === st.floor);
    if (st.type) l = l.filter(s => s.type === st.type);
    if (st.type === "DLSS" && st.cat) l = l.filter(s => s.category === st.cat);
    if (st.std) l = l.filter(s => String(s.standard) === st.std);
    return l.sort(SORTS[st.sort]);
  };

  const summary = l => {
    const k = x => l.filter(s => marks[s.id] === x).length;
    $("#sum", el).innerHTML = `<span style="color:var(--ok)">P ${k("P")}</span><span style="color:var(--no)">A ${k("A")}</span><span style="color:var(--tr)">T ${k("T")}</span><span>Unmarked ${l.filter(s => !marks[s.id]).length}</span><span>Total ${l.length}</span>`;
  };
  const draw = () => {
    const l = rows();
    $("#alist", el).innerHTML = !st.hostel ? '<div class="card muted">Select a hostel (and floor) to see students.</div>' :
      `<div class="ahead"><div>Sr</div><div>Room</div><div>Student Name</div><div style="text-align:center">P · A · T</div></div>` +
      (l.map((s, i) => `<div class="arow"><div>${i + 1}</div><div><b>${esc(roomNo(s.roomId) || "–")}</b></div>
        <div class="nm"><a class="lnk" data-sid="${s.id}">${esc(s.name)}</a><small>${esc(detail(s))}</small></div>
        <div class="seg">${["P", "A", "T"].map(v => `<label><input type="radio" name="a_${s.id}" value="${v}"${marks[s.id] === v ? " checked" : ""}><span class="${v.toLowerCase()}">${v}</span></label>`).join("")}</div></div>`).join("") || '<div class="card muted">No students match these filters.</div>');
    summary(l);
  };
  S.refresh = draw;

  const loadRecs = async () => {
    const r = await listWhere("attendance", "date", "==", st.date);
    saved = {}; r.forEach(x => (saved[x.studentId] = x.status)); marks = { ...saved }; draw();
  };
  S.refresh = async () => { // another screen changed records: reload, keep marks not yet saved here
    const keep = {}; Object.keys(marks).forEach(k => { if (marks[k] !== saved[k]) keep[k] = marks[k]; });
    try { await loadRecs(); } catch (e) {} Object.assign(marks, keep); draw();
  };
  const inRange = () => st.date >= minD && st.date <= maxD;

  $("#adate", el).addEventListener("input", async e => {
    if (e.target.value.length !== 10) return;
    const iso = dmyToISO(e.target.value); if (!iso) return toast("Invalid date", true);
    st.date = iso;
    $("#adh", el).style.color = inRange() ? "" : "var(--no)";
    if (!inRange()) toast(`Attendance can only be taken for the last ${+S.app.attendanceDaysBack || 0} days`, true);
    try { await loadRecs(); } catch (err) { toast(err.message, true); }
  });
  el.addEventListener("change", e => {
    const t = e.target;
    if (t.id === "ah") { st.hostel = t.value; st.floor = w ? w.floorId : ""; $("#af", el).innerHTML = floorOpts(); draw(); }
    else if (t.id === "af") { st.floor = t.value; draw(); }
    else if (t.id === "as") { st.sort = t.value; draw(); }
    else if (t.id === "astd") { st.std = t.value; draw(); }
    else if (t.name === "type") { st.type = t.value; st.cat = ""; $("#catw", el).innerHTML = catWrap(); draw(); }
    else if (t.name === "cat") { st.cat = t.value; draw(); }
    else if (t.name && t.name.startsWith("a_")) { marks[t.name.slice(2)] = t.value; summary(rows()); }
  });
  $("#allp", el).onclick = () => { rows().forEach(s => (marks[s.id] = "P")); draw(); };
  $("#clr", el).onclick = () => { marks = { ...saved }; draw(); toast("Reverted to saved attendance"); };
  $("#asave", el).onclick = async () => {
    if (!inRange()) return toast(`Date must be between ${isoToDMY(minD)} and ${isoToDMY(maxD)}`, true);
    const items = rows().filter(s => marks[s.id]).map(s => ({ id: `${st.date}_${s.id}`, data: { date: st.date, studentId: s.id, status: marks[s.id], hostelId: s.hostelId || "", floorId: s.floorId || "", markedBy: S.me.userId, at: Date.now() } }));
    if (!items.length) return toast("Mark at least one student first", true);
    if (!await confirmPin()) return;
    try { await batchSet("attendance", items); items.forEach(i => (saved[i.data.studentId] = i.data.status)); toast(`Attendance saved for ${items.length} students`); }
    catch (err) { toast(err.message, true); }
  };
  try { await loadRecs(); } catch (err) { toast(err.message, true); }
}
