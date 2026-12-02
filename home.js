// HOME: today's status dashboard (reads students, rooms, hostels + today's attendance)
import { myStudents, S, hostelName, floorName, roomNo, floorsOf, bedsOfHostel, typeCat } from "./store.js";
import { listWhere } from "./firebase.js";
import { esc, todayISO, isoToDMY, nat } from "./util.js";

export async function renderHome(el) {
  S.refresh = () => renderHome(el);
  const today = todayISO();
  const att = await listWhere("attendance", "date", "==", today);
  const st = myStudents(), ids = new Set(st.map(s => s.id));
  const status = {};
  att.forEach(a => { if (ids.has(a.studentId)) status[a.studentId] = a.status; });
  const c = { P: 0, A: 0, T: 0 };
  Object.values(status).forEach(v => { if (c[v] !== undefined) c[v]++; });
  const marked = c.P + c.A + c.T, unmarked = st.length - marked;
  const totalBeds = S.rooms.reduce((n, r) => n + (+r.beds || 0), 0);
  const housed = st.filter(s => s.roomId).length;
  const link = s => `<a class="lnk" data-sid="${s.id}">${esc(s.name)}</a>`;
  const where = s => [hostelName(s.hostelId), floorName(s.floorId), s.roomId ? "Room " + roomNo(s.roomId) : ""].filter(Boolean).join(" › ");
  const list = (arr, empty) => arr.length ? arr.sort((a, b) => nat(a.name, b.name)).map(s => `<div class="li"><span>${link(s)}<div class="muted sm">${esc(where(s))}${typeCat(s) ? " · " + esc(typeCat(s)) : ""}</div></span></div>`).join("") : `<p class="muted sm">${empty}</p>`;
  const pc = n => (st.length ? (n / st.length) * 100 : 0);

  const hostelRows = [...S.hostels].sort((a, b) => nat(a.name, b.name)).map(h => {
    const hs = st.filter(s => s.hostelId === h.id), beds = bedsOfHostel(h.id);
    const k = x => hs.filter(s => status[s.id] === x).length;
    return `<tr><td><b>${esc(h.name)}</b><div class="muted sm">${esc(h.gender)}</div></td><td>${floorsOf(h.id).length}</td><td>${S.rooms.filter(r => r.hostelId === h.id).length}</td><td>${beds}</td><td>${hs.length}</td><td>${Math.max(0, beds - hs.filter(s => s.roomId).length)}</td><td style="color:var(--ok)">${k("P")}</td><td style="color:var(--no)">${k("A")}</td><td style="color:var(--tr)">${k("T")}</td></tr>`;
  }).join("");

  const count = (arr, fn) => { const m = {}; arr.forEach(x => { const k = fn(x); if (k) m[k] = (m[k] || 0) + 1; }); return m; };
  const chips = m => Object.entries(m).sort((a, b) => nat(a[0], b[0])).map(([k, v]) => `<span class="tag">${esc(k)}: ${v}</span>`).join("") || '<span class="muted sm">No data yet</span>';

  const absent = st.filter(s => status[s.id] === "A"), tour = st.filter(s => status[s.id] === "T");
  const notMarked = st.filter(s => !status[s.id] && s.hostelId);
  const bdays = st.filter(s => s.dob && s.dob.slice(5) === today.slice(5));
  const noBed = st.filter(s => !s.roomId);
  const recent = [...st].filter(s => s.createdAt).sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);

  el.innerHTML = `
  <div class="row" style="margin-bottom:10px"><div style="flex:1"><h2 style="margin:0">Today · ${isoToDMY(today)}</h2><div class="muted sm">${esc(S.school.name || "Set your school details in Settings")}</div></div>
    <button class="btn pri" data-go="attendance">Take Attendance</button><button class="btn" data-go="students">Students</button></div>
  <div class="stats">
    <div class="stat pr"><b>${st.length}</b><span>Total students</span></div>
    <div class="stat ok"><b>${c.P}</b><span>Present today</span></div>
    <div class="stat no"><b>${c.A}</b><span>Absent today</span></div>
    <div class="stat tr"><b>${c.T}</b><span>In tournament</span></div>
    <div class="stat"><b>${unmarked}</b><span>Attendance not marked</span></div>
    <div class="stat"><b>${totalBeds}</b><span>Total beds</span></div>
    <div class="stat"><b>${housed}</b><span>Beds occupied</span></div>
    <div class="stat"><b>${Math.max(0, totalBeds - housed)}</b><span>Beds vacant</span></div>
  </div>
  <div class="card"><h3>Attendance progress</h3>
    <div class="bar"><i style="width:${pc(c.P)}%;background:var(--ok)"></i><i style="width:${pc(c.A)}%;background:var(--no)"></i><i style="width:${pc(c.T)}%;background:var(--tr)"></i></div>
    <div class="muted sm" style="margin-top:6px">${marked} of ${st.length} marked${unmarked ? ` · <b style="color:var(--no)">${unmarked} pending</b>` : " · all done 🎉"}</div></div>
  <div class="card"><h3>Hostel-wise status</h3><div class="scrollx"><table class="tbl"><thead><tr><th>Hostel</th><th>Floors</th><th>Rooms</th><th>Beds</th><th>Students</th><th>Vacant</th><th>P</th><th>A</th><th>T</th></tr></thead><tbody>${hostelRows || '<tr><td colspan="9" class="muted">No hostels created yet — add them in Settings.</td></tr>'}</tbody></table></div></div>
  <div class="card"><h3>Absent today (${absent.length})</h3>${list(absent, "Nobody marked absent")}</div>
  <div class="card"><h3>In tournament (${tour.length})</h3>${list(tour, "Nobody in tournament")}</div>
  <div class="card"><h3>Attendance still pending (${notMarked.length})</h3>${notMarked.length > 12 ? `<p class="muted sm">${notMarked.length} hostel students not marked yet — open Attendance.</p>` : list(notMarked, "Everyone is marked ✔")}</div>
  <div class="card"><h3>🎂 Birthdays today (${bdays.length})</h3>${list(bdays, "No birthdays today")}</div>
  <div class="card"><h3>Student summary</h3>
    <div class="muted sm">By type / category</div><div>${chips(count(st, s => typeCat(s)))}</div>
    <div class="muted sm" style="margin-top:8px">By standard</div><div>${chips(count(st, s => s.standard && "Std " + s.standard))}</div>
    <div class="muted sm" style="margin-top:8px">By gender</div><div>${chips(count(st, s => s.gender))}</div></div>
  <div class="card"><h3>Needs attention</h3>
    <div class="li"><span>Students without a bed/room</span><b>${noBed.length}</b></div>
    <div class="li"><span>Students missing parent contact</span><b>${st.filter(s => !s.parentContact).length}</b></div>
    <div class="li"><span>Rooms with no warden assigned</span><b>${S.rooms.filter(r => !S.wardens.some(w => w.floorId === r.floorId && (!w.roomIds?.length || w.roomIds.includes(r.id)))).length}</b></div></div>
  <div class="card"><h3>Recently added</h3>${list(recent, "No students yet")}</div>`;
}
