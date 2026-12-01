// REPORTS: attendance report + full students database, with filter / sort and Excel / PDF / share
import { S, hostelName, floorName, roomNo, floorsOf, typeCat, wardenNames } from "./store.js";
import { queryRange } from "./firebase.js";
import { $, esc, toast, dateField, isoToDMY, dmyToISO, todayISO, addDays, daysBetween, nat, exportData } from "./util.js";

const sel = (id, label, opts) => `<label class="fld"><span>${label}</span><select id="${id}"><option value="">All</option>${opts.map(o => typeof o === "object" ? `<option value="${esc(o.v)}">${esc(o.l)}</option>` : `<option>${esc(o)}</option>`).join("")}</select></label>`;
const STD = [...Array(12)].map((_, i) => ({ v: String(i + 1), l: "Std " + (i + 1) }));
const v = (el, id) => $("#" + id, el).value;

export async function renderReports(el) {
  let tab = "att", built = null;
  el.innerHTML = `<div class="tabs"><button data-t="att">Attendance Report</button><button data-t="stu">Students Data</button></div><div id="rb"></div>`;
  const tabs = [...el.querySelectorAll(".tabs button")];
  const show = t => { tab = t; built = null; tabs.forEach(b => b.classList.toggle("on", b.dataset.t === t)); (t === "att" ? attTab : stuTab)($("#rb", el)); };
  tabs.forEach(b => (b.onclick = () => show(b.dataset.t)));
  show("att");

  function exportBar(box, gen) {
    box.insertAdjacentHTML("beforeend", `<div class="card"><div class="row"><select id="fmt" style="max-width:170px"><option value="xlsx">Excel (.xlsx)</option><option value="pdf">PDF</option></select>
      <button class="btn pri" id="dl">⬇ Download</button><button class="btn" id="sh">📤 Share</button></div><div class="muted sm" style="margin-top:6px">Column widths and page size adjust automatically. Share opens your phone's share sheet.</div></div>`);
    const run = async mode => {
      try { if (!built) built = gen(); await exportData({ format: v(box, "fmt"), mode, ...built }); }
      catch (e) { toast(e.message, true); }
    };
    $("#dl", box).onclick = () => run("download"); $("#sh", box).onclick = () => run("share");
  }
  const preview = (box, b) => {
    $("#prev", box).innerHTML = `<div class="muted sm" style="margin-bottom:6px">${b.rows.length} rows</div><div class="scrollx"><table class="tbl"><thead><tr>${b.headers.map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${b.rows.slice(0, 300).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>${b.rows.length > 300 ? '<div class="muted sm">Preview shows first 300 rows — downloads contain everything.</div>' : ""}`;
  };

  // ---------------- attendance report
  function attTab(box) {
    box.innerHTML = `<div class="card"><div class="fgrid">
      <div class="fld"><span>From</span>${dateField("rf", isoToDMY(addDays(todayISO(), -6)))}</div>
      <div class="fld"><span>To</span>${dateField("rt", isoToDMY(todayISO()))}</div>
      ${sel("rh", "Hostel", S.hostels.map(h => ({ v: h.id, l: h.name })))}${sel("rfl", "Floor", [])}
      ${sel("rty", "Type", ["Regular", "DLSS"])}${sel("rc", "Category", S.categories.map(c => c.name))}${sel("rs", "Standard", STD)}
      <label class="fld"><span>Sort</span><select id="rso"><option value="room">Room wise (then A–Z)</option><option value="az">Alphabetical A → Z</option><option value="za">Alphabetical Z → A</option><option value="stdl">Standard low → high</option><option value="stdh">Standard high → low</option></select></label></div>
      <button class="btn pri" id="gen">Generate Report</button></div><div id="prev"></div>`;
    $("#rh", box).onchange = e => { $("#rfl", box).innerHTML = '<option value="">All</option>' + (e.target.value ? floorsOf(e.target.value).map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join("") : ""); };
    let data = null;
    $("#gen", box).onclick = async () => {
      const from = dmyToISO(v(box, "rf")), to = dmyToISO(v(box, "rt"));
      if (!from || !to) return toast("Enter valid From and To dates", true);
      if (to < from) return toast("'To' date is before 'From' date", true);
      const days = daysBetween(from, to); if (days > 366) return toast("Please choose a range of 366 days or less", true);
      try {
        const recs = await queryRange("attendance", "date", from, to);
        const f = { h: v(box, "rh"), fl: v(box, "rfl"), ty: v(box, "rty"), c: v(box, "rc"), s: v(box, "rs"), so: v(box, "rso") };
        let l = S.students.filter(s => (!f.h || s.hostelId === f.h) && (!f.fl || s.floorId === f.fl) && (!f.ty || s.type === f.ty) && (!f.c || s.category === f.c) && (!f.s || String(s.standard) === f.s));
        const nm = (a, b) => nat(a.name, b.name);
        const room = (a, b) => { const x = roomNo(a.roomId), y = roomNo(b.roomId); if (!x && y) return 1; if (x && !y) return -1; return nat(x, y) || nm(a, b); };
        l.sort({ room, az: nm, za: (a, b) => nm(b, a), stdl: (a, b) => ((+a.standard || 99) - (+b.standard || 99)) || nm(a, b), stdh: (a, b) => ((+b.standard || 0) - (+a.standard || 0)) || nm(a, b) }[f.so]);
        const m = {}; recs.forEach(r => { (m[r.studentId] ||= { P: 0, A: 0, T: 0 })[r.status]++; if (from === to) m[r.studentId].s = r.status; });
        const single = from === to, label = { P: "Present", A: "Absent", T: "Tournament" };
        const headers = single ? ["Sr No", "Room No", "Student Name", "Std", "Type/Category", "Hostel", "Floor", "Status"]
          : ["Sr No", "Room No", "Student Name", "Std", "Type/Category", "Hostel", "Floor", "Present", "Absent", "Tournament", "Not Marked", "Total Days", "Present %"];
        const out = l.map((s, i) => {
          const c = m[s.id] || { P: 0, A: 0, T: 0 }, base = [i + 1, roomNo(s.roomId), s.name, s.standard || "", typeCat(s), hostelName(s.hostelId), floorName(s.floorId)];
          if (single) return [...base, label[c.s] || "Not Marked"];
          const done = c.P + c.A + c.T;
          return [...base, c.P, c.A, c.T, Math.max(0, days - done), days, done ? Math.round((c.P / done) * 100) + "%" : "—"];
        });
        const sub = `${single ? "Date: " + isoToDMY(from) : `Period: ${isoToDMY(from)} to ${isoToDMY(to)}`}${f.h ? " · " + hostelName(f.h) : ""}${f.ty ? " · " + f.ty : ""}${f.c ? "/" + f.c : ""}${f.s ? " · Std " + f.s : ""}`;
        data = { title: `${S.school.name || "Hostel"} — Attendance Report`, subtitle: sub, headers, rows: out, fileBase: "attendance_report" };
        built = data; preview(box, data);
        if (!$("#fmt", box)) exportBar(box, () => built);
      } catch (e) { toast(e.message, true); }
    };
  }

  // ---------------- students data
  const STU_HEAD = ["Sr No", "Student Name", "First Name", "Middle Name", "Last Name", "Date of Birth", "Gender", "City", "Date of Joining", "Board", "Medium", "Standard", "Stream", "Type", "Category", "Sport", "Hostel", "Floor", "Room No", "Bed No", "Warden", "Parents Name", "Parent Contact", "Remarks"];
  function stuTab(box) {
    const uniq = k => [...new Set(S.students.map(s => s[k]).filter(Boolean))].sort(nat);
    box.innerHTML = `<div class="card"><div class="fgrid">
      <label class="fld"><span>Search</span><input id="sq" placeholder="Name, city, parent…"></label>
      ${sel("sh2", "Hostel", S.hostels.map(h => ({ v: h.id, l: h.name })))}${sel("sf", "Floor", [])}
      ${sel("st", "Type", ["Regular", "DLSS"])}${sel("sc", "Category", S.categories.map(c => c.name))}${sel("ss", "Standard", STD)}
      ${sel("sg", "Gender", ["Male", "Female"])}${sel("sb", "Board", uniq("board"))}${sel("sm", "Medium", uniq("medium"))}${sel("sst", "Stream", uniq("stream"))}
      <label class="fld"><span>Sort</span><select id="sso"><option value="az">Name A → Z</option><option value="za">Name Z → A</option><option value="stdl">Standard low → high</option><option value="stdh">Standard high → low</option><option value="room">Room wise</option><option value="dojn">Joining date: newest first</option><option value="dojo">Joining date: oldest first</option></select></label></div>
      <button class="btn pri" id="gen">Show / Refresh Data</button></div><div id="prev"></div>`;
    $("#sh2", box).onchange = e => { $("#sf", box).innerHTML = '<option value="">All</option>' + (e.target.value ? floorsOf(e.target.value).map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join("") : ""); };
    $("#gen", box).onclick = () => {
      const q = v(box, "sq").toLowerCase(), f = { h: v(box, "sh2"), fl: v(box, "sf"), t: v(box, "st"), c: v(box, "sc"), s: v(box, "ss"), g: v(box, "sg"), b: v(box, "sb"), m: v(box, "sm"), st: v(box, "sst"), so: v(box, "sso") };
      let l = S.students.filter(s => (!f.h || s.hostelId === f.h) && (!f.fl || s.floorId === f.fl) && (!f.t || s.type === f.t) && (!f.c || s.category === f.c) && (!f.s || String(s.standard) === f.s) &&
        (!f.g || s.gender === f.g) && (!f.b || s.board === f.b) && (!f.m || s.medium === f.m) && (!f.st || s.stream === f.st) && (!q || `${s.name} ${s.city || ""} ${s.parentName || ""}`.toLowerCase().includes(q)));
      const nm = (a, b) => nat(a.name, b.name);
      l.sort({ az: nm, za: (a, b) => nm(b, a), stdl: (a, b) => ((+a.standard || 99) - (+b.standard || 99)) || nm(a, b), stdh: (a, b) => ((+b.standard || 0) - (+a.standard || 0)) || nm(a, b),
        room: (a, b) => { const x = roomNo(a.roomId), y = roomNo(b.roomId); if (!x && y) return 1; if (x && !y) return -1; return nat(x, y) || nm(a, b); },
        dojn: (a, b) => (b.doj || "").localeCompare(a.doj || ""), dojo: (a, b) => (a.doj || "9").localeCompare(b.doj || "9") }[f.so]);
      const rows = l.map((s, i) => [i + 1, s.name, s.firstName, s.middleName, s.lastName, isoToDMY(s.dob), s.gender, s.city, isoToDMY(s.doj), s.board, s.medium, s.standard, s.stream, s.type, s.category, s.sport,
        hostelName(s.hostelId), floorName(s.floorId), roomNo(s.roomId), s.bedNo, wardenNames(s), s.parentName, s.parentContact, s.remarks].map(x => x ?? ""));
      built = { title: `${S.school.name || "Hostel"} — Students Database`, subtitle: `${rows.length} students · generated ${isoToDMY(todayISO())}`, headers: STU_HEAD, rows, fileBase: "students_database" };
      preview(box, built);
      if (!$("#fmt", box)) exportBar(box, () => built);
    };
  }
}
