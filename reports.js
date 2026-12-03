// REPORTS: attendance report + full students database, with filter / sort and Excel / PDF / share
import { S, hostelName, floorName, roomNo, floorsOf, typeCat, wardenNames, myStudents, sportOf } from "./store.js";
import { queryRange } from "./firebase.js";
import { $, esc, toast, dateField, isoToDMY, dmyToISO, todayISO, addDays, daysBetween, nat, exportData, pad } from "./util.js";

const sel = (id, label, opts) => `<label class="fld"><span>${label}</span><select id="${id}"><option value="">All</option>${opts.map(o => typeof o === "object" ? `<option value="${esc(o.v)}">${esc(o.l)}</option>` : `<option>${esc(o)}</option>`).join("")}</select></label>`;
const STD = [...Array(12)].map((_, i) => ({ v: String(i + 1), l: "Std " + (i + 1) }));
const cell = c => { const [a, ...t] = String(c).split("\n"); return `<td${/^[PAT]$/.test(a) ? ` class="s${a}"` : ""}>${esc(a)}${t.length ? `<br><small class="muted">${esc(t.join(" "))}</small>` : ""}</td>`; };
const MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const v = (el, id) => $("#" + id, el).value;

export async function renderReports(el) {
  let tab = "att", built = null;
  el.innerHTML = `<div class="tabs"><button data-t="att">Attendance Report</button><button data-t="day">Day-wise Report</button><button data-t="stu">Students Data</button></div><div id="rb"></div>`;
  const tabs = [...el.querySelectorAll(".tabs button")];
  const show = t => { tab = t; built = null; tabs.forEach(b => b.classList.toggle("on", b.dataset.t === t)); (t === "att" ? attTab : t === "day" ? dayTab : stuTab)($("#rb", el)); };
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
    $("#prev", box).innerHTML = `<div class="muted sm" style="margin-bottom:6px">${b.rows.length} rows</div><div class="scrollx"><table class="tbl"><thead><tr>${b.headers.map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${b.rows.slice(0, 300).map(r => `<tr>${r.map(cell).join("")}</tr>`).join("")}</tbody></table></div>${b.rows.length > 300 ? '<div class="muted sm">Preview shows first 300 rows — downloads contain everything.</div>' : ""}`;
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
        let l = myStudents().filter(s => (!f.h || s.hostelId === f.h) && (!f.fl || s.floorId === f.fl) && (!f.ty || s.type === f.ty) && (!f.c || s.category === f.c) && (!f.s || String(s.standard) === f.s));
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

  // ---------------- day-wise report (weekly / monthly / quarterly / half-yearly / yearly / custom)
  function dayTab(box) {
    const opts = (n, f) => [...Array(n)].map((_, i) => `<option value="${i}">${f(i)}</option>`).join(""), now = new Date();
    box.innerHTML = `<div class="card"><div class="fgrid">
      <label class="fld"><span>Report</span><select id="dp"><option value="m">Monthly</option><option value="w">Weekly (week 1–52)</option><option value="q">Quarterly</option><option value="h">Half-yearly</option><option value="y">Yearly</option><option value="c">Custom From – To</option></select></label>
      <label class="fld" id="dyw"><span>Year</span><input id="dy" class="digits" data-len="4" inputmode="numeric" value="${now.getFullYear()}"></label>
      <label class="fld" id="dsw"><span>Month</span><select id="ds">${opts(12, i => MN[i])}</select></label>
      <div class="fld hide" id="dfw"><span>From</span>${dateField("df", isoToDMY(addDays(todayISO(), -29)))}</div><div class="fld hide" id="dtw"><span>To</span>${dateField("dt", isoToDMY(todayISO()))}</div>
      <label class="fld"><span>Student</span><select id="dst"><option value="">All students</option>${[...myStudents()].sort((a, b) => nat(a.name, b.name)).map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join("")}</select></label>
      ${sel("dh", "Hostel", S.hostels.map(h => ({ v: h.id, l: h.name })))}${sel("dty", "Type", ["Regular", "DLSS"])}${sel("dsd", "Standard", STD)}
      <label class="fld"><span>Sort</span><select id="dso"><option value="room">Room wise</option><option value="az">Name A → Z</option><option value="za">Name Z → A</option><option value="stdl">Standard low → high</option></select></label></div>
      <button class="btn pri" id="gen">Generate Report</button></div><div id="prev"></div>`;
    $("#ds", box).value = String(now.getMonth());
    const sub = () => { const p = v(box, "dp"); $("#dsw", box).classList.toggle("hide", p === "y" || p === "c"); $("#dyw", box).classList.toggle("hide", p === "c"); ["dfw", "dtw"].forEach(i => $("#" + i, box).classList.toggle("hide", p !== "c"));
      const o = { m: [12, i => MN[i], "Month"], w: [52, i => "Week " + (i + 1), "Week"], q: [4, i => "Q" + (i + 1), "Quarter"], h: [2, i => "H" + (i + 1), "Half"] }[p]; if (o) { $("#ds", box).innerHTML = opts(o[0], o[1]); $("#dsw span", box).textContent = o[2]; } };
    $("#dp", box).onchange = sub;
    const range = () => {
      const p = v(box, "dp"), y = +v(box, "dy"), k = +v(box, "ds") || 0, P = (mo, d) => `${y}-${pad(mo)}-${pad(d)}`;
      if (p === "c") return [dmyToISO(v(box, "df")), dmyToISO(v(box, "dt"))];
      if (p === "m") return [P(k + 1, 1), P(k + 1, new Date(y, k + 1, 0).getDate())];
      if (p === "w") { const s0 = addDays(`${y}-01-01`, k * 7); return [s0, k === 51 ? `${y}-12-31` : addDays(s0, 6)]; }
      if (p === "q") return [P(k * 3 + 1, 1), P(k * 3 + 3, new Date(y, k * 3 + 3, 0).getDate())];
      if (p === "h") return k ? [P(7, 1), P(12, 31)] : [P(1, 1), P(6, 30)];
      return [P(1, 1), P(12, 31)];
    };
    $("#gen", box).onclick = async () => {
      const [from, to] = range(); if (!from || !to || to < from || from.length !== 10) return toast("Check the period / dates", true);
      const dates = []; for (let d = from; d <= to && dates.length < 400; d = addDays(d, 1)) dates.push(d);
      try {
        const recs = await queryRange("attendance", "date", from, to), mp = {}; recs.forEach(r => ((mp[r.studentId] ||= {})[r.date] = r.status));
        const f = { st: v(box, "dst"), h: v(box, "dh"), ty: v(box, "dty"), sd: v(box, "dsd"), so: v(box, "dso") }, nm = (a, b) => nat(a.name, b.name);
        const l = myStudents().filter(s => (!f.st || s.id === f.st) && (!f.h || s.hostelId === f.h) && (!f.ty || s.type === f.ty) && (!f.sd || String(s.standard) === f.sd))
          .sort({ room: (a, b) => nat(roomNo(a.roomId) || "~", roomNo(b.roomId) || "~") || nm(a, b), az: nm, za: (a, b) => nm(b, a), stdl: (a, b) => ((+a.standard || 99) - (+b.standard || 99)) || nm(a, b) }[f.so]);
        const one = from.slice(0, 7) === to.slice(0, 7), T = { P: 0, A: 0, T: 0 };
        const rows = l.map((s, i) => { const c = { P: 0, A: 0, T: 0 }, cells = dates.map(d => { const x = (mp[s.id] || {})[d] || ""; if (x) c[x]++; return x; }); T.P += c.P; T.A += c.A; T.T += c.T;
          return [i + 1, `${s.name}\n${[s.type, s.board, s.medium, s.standard ? "Std " + s.standard : "", s.stream, sportOf(s)?.code || s.sport, floorName(s.floorId), s.roomId ? "Rm " + roomNo(s.roomId) : ""].filter(Boolean).join("/")}`, ...cells, c.P, c.A, c.T]; });
        rows.push(["", "TOTAL (present per day)", ...dates.map(d => l.filter(s => (mp[s.id] || {})[d] === "P").length), T.P, T.A, T.T]);
        built = { title: `${S.school.name || "Hostel"} — Day-wise Attendance`, subtitle: `${isoToDMY(from)} to ${isoToDMY(to)} · ${l.length} student${l.length === 1 ? "" : "s"}`,
          headers: ["Sr No", "Student", ...dates.map(d => (one ? +d.slice(8) : `${+d.slice(8)}/${+d.slice(5, 7)}`)), "P", "A", "T"], rows, fileBase: "daywise_attendance" };
        preview(box, built); if (!$("#fmt", box)) exportBar(box, () => built);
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
      let l = myStudents().filter(s => (!f.h || s.hostelId === f.h) && (!f.fl || s.floorId === f.fl) && (!f.t || s.type === f.t) && (!f.c || s.category === f.c) && (!f.s || String(s.standard) === f.s) &&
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
