// HOME: today's status dashboard (reads students, rooms, hostels + today's attendance)
import { myStudents, S, hostelName, floorName, roomNo, floorsOf, typeCat, by, wardenCovers, sportOf } from "./store.js";
import { listWhere } from "./firebase.js";
import { $, esc, todayISO, isoToDMY, dmyToISO, dateField, nat } from "./util.js";

export async function renderHome(el) {
  S.refresh = () => renderHome(el);
  const real = todayISO(), today = S.homeDate || real; // today = the date picked on Home
  const att = await listWhere("attendance", "date", "==", today);
  const warden = S.me.type === "Warden", wd = warden ? by(S.wardens, S.me.wardenId) : null; // wardens only see their own hostel / floor / rooms
  const rooms = warden ? (wd ? S.rooms.filter(r => r.floorId === wd.floorId && wardenCovers(wd, r.id)) : []) : S.rooms;
  const hostels = warden ? S.hostels.filter(x => wd && x.id === wd.hostelId) : S.hostels;
  const st = myStudents(), ids = new Set(st.map(s => s.id));
  const status = {};
  att.forEach(a => { if (ids.has(a.studentId)) status[a.studentId] = a.status; });
  const c = { P: 0, A: 0, T: 0 };
  Object.values(status).forEach(v => { if (c[v] !== undefined) c[v]++; });
  const marked = c.P + c.A + c.T, unmarked = st.length - marked;
  const totalBeds = rooms.reduce((n, r) => n + (+r.beds || 0), 0);
  const housed = st.filter(s => s.roomId).length;
  const link = s => `<a class="lnk" data-sid="${s.id}">${esc(s.name)}</a>`;
  const where = s => [hostelName(s.hostelId), floorName(s.floorId), s.roomId ? "Room " + roomNo(s.roomId) : ""].filter(Boolean).join(" › ");
  const list = (arr, empty) => arr.length ? arr.sort((a, b) => nat(a.name, b.name)).map(s => `<div class="li"><span>${link(s)}<div class="muted sm">${esc(where(s))}${typeCat(s) ? " · " + esc(typeCat(s)) : ""}</div></span></div>`).join("") : `<p class="muted sm">${empty}</p>`;
  const pc = n => (st.length ? (n / st.length) * 100 : 0);

  const hostelRows = [...hostels].sort((a, b) => nat(a.name, b.name)).map(h => {
    const hs = st.filter(s => s.hostelId === h.id), beds = rooms.filter(r => r.hostelId === h.id).reduce((n, r) => n + (+r.beds || 0), 0);
    const k = x => hs.filter(s => status[s.id] === x).length;
    return `<tr><td><b>${esc(h.name)}</b><div class="muted sm">${esc(h.gender)}</div></td><td>${wd ? 1 : floorsOf(h.id).length}</td><td>${rooms.filter(r => r.hostelId === h.id).length}</td><td>${beds}</td><td>${hs.length}</td><td>${Math.max(0, beds - hs.filter(s => s.roomId).length)}</td><td style="color:var(--ok)">${k("P")}</td><td style="color:var(--no)">${k("A")}</td><td style="color:var(--tr)">${k("T")}</td></tr>`;
  }).join("");

  const count = (arr, fn) => { const m = {}; arr.forEach(x => { const k = fn(x); if (k) m[k] = (m[k] || 0) + 1; }); return m; };
  const chips = m => Object.entries(m).sort((a, b) => nat(a[0], b[0])).map(([k, v]) => `<span class="tag">${esc(k)}: ${v}</span>`).join("") || '<span class="muted sm">No data yet</span>';

  const absent = st.filter(s => status[s.id] === "A"), tour = st.filter(s => status[s.id] === "T");
  const notMarked = st.filter(s => !status[s.id] && s.hostelId);
  const bdays = st.filter(s => s.dob && s.dob.slice(5) === real.slice(5));
  const noBed = st.filter(s => !s.roomId);
  const recent = [...st].filter(s => s.createdAt).sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);

  const key = s => (s.type === "DLSS" ? "DLSS" + (sportOf(s)?.code || s.sport ? "/" + (sportOf(s)?.code || s.sport) : "") : s.type || "Not set");
  const nz = n => (n ? n : "–");
  const cnt = arr => { const o = { n: arr.length, P: 0, A: 0, T: 0 }; arr.forEach(s => { const v = status[s.id]; if (v) o[v]++; }); return o; };
  const trow = (label, o, cls = "") => `<tr class="${cls}"><td>${label}</td><td>${o.n}</td><td class="cp">${nz(o.P)}</td><td class="ca">${nz(o.A)}</td><td class="ct">${nz(o.T)}</td></tr>`;
  const table = (title, first, rows) => `<div class="card shot"><h3>${title}</h3><div class="scrollx"><table class="tbl sumt"><thead><tr><th>${first}</th><th>Student</th><th>P</th><th>A</th><th>T</th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="muted">No students</td></tr>'}${trow("Total", cnt(st), "tot")}</tbody></table></div></div>`;
  const byKey = fn => { const m = {}; st.forEach(s => (m[fn(s)] ||= []).push(s)); return Object.keys(m).sort(nat).map(k => trow(`<b>${esc(k)}</b>`, cnt(m[k]))).join(""); };
  const typeSport = () => { const tm = {}; st.forEach(s => (tm[s.type || "Not set"] ||= []).push(s)); return Object.keys(tm).sort(nat).map(t => { const g = {}; tm[t].forEach(s => (g[key(s)] ||= []).push(s)); return Object.keys(g).sort(nat).map(k => trow(esc(k), cnt(g[k]))).join("") + trow(`Total of ${esc(t)}`, cnt(tm[t]), "sub"); }).join(""); };
  const pills = (arr, k) => arr.length ? [...arr].sort((a, b) => nat(roomNo(a.roomId) || "~", roomNo(b.roomId) || "~") || nat(a.name, b.name)).map(s => `<span class="pill ${k}">${s.roomId ? "R" + esc(roomNo(s.roomId)) + " " : ""}${esc(s.name)}</span>`).join("") : '<span class="muted sm">Nobody</span>';
  const shot = `<h3 class="sech">📸 Attendance summary · ${isoToDMY(today)}</h3>` +
    table("Type wise summary", "Type", byKey(s => s.type || "Not set")) + table("Standard wise summary", "Standard", byKey(s => (s.standard ? "Std " + s.standard : "Not set"))) +
    table("Hostel wise summary", "Hostel", byKey(s => hostelName(s.hostelId) || "No hostel")) + table("Hostel + Floor wise summary", "Hostel › Floor", byKey(s => `${hostelName(s.hostelId) || "No hostel"} › ${floorName(s.floorId) || "—"}`)) +
    table("Type + Sport wise summary", "Type › Sport", typeSport()) +
    `<div class="card shot"><h4>In tournament (${tour.length})</h4><div>${pills(tour, "t")}</div><h4>Absent (${absent.length})</h4><div>${pills(absent, "a")}</div></div>`;
  const hr = new Date().getHours(), greet = hr < 12 ? "Good Morning" : hr < 17 ? "Good Afternoon" : "Good Evening", who = String(S.me.userId || "").toUpperCase();
  const r0 = new Date(real + "T00:00:00"), up = st.filter(s => s.dob).map(s => { const [, m, d] = s.dob.split("-").map(Number); let t = new Date(r0.getFullYear(), m - 1, d); if (t < r0) t = new Date(r0.getFullYear() + 1, m - 1, d); return { s, d: Math.round((t - r0) / 864e5) }; }).filter(x => x.d > 0 && x.d <= 30).sort((a, b) => a.d - b.d || nat(a.s.name, b.s.name));
  el.innerHTML = `
  <section class="hero"><div class="heroin"><h2 class="greet">${greet}, <span>${esc(who)}</span> <small>RADHE RADHE 🙏</small></h2><div class="hdate"><span class="muted sm">Show data for</span>${dateField("hd", isoToDMY(today))}</div><div class="muted sm">${esc(S.school.name || "Set your school details in Settings")}</div></div><div class="heroact"><button class="btn pri" data-go="attendance">✅ Take Attendance</button><button class="btn ghost" data-go="students">🎓 Students</button></div></section>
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
  <div class="card"><h3>🎂 Today Student Birthday Summary (${bdays.length})</h3>${list(bdays, "No birthdays today")}</div>
  <div class="card"><h3>🎁 Upcoming Birthdays · next 30 days (${up.length})</h3>${up.map(x => `<div class="li"><span>${link(x.s)}<div class="muted sm">${isoToDMY(x.s.dob)} · ${x.d === 1 ? "tomorrow" : "in " + x.d + " days"}${x.s.standard ? " · Std " + x.s.standard : ""}</div></span></div>`).join("") || '<p class="muted sm">No birthdays in the next 30 days</p>'}</div>
  <div class="card"><h3>Student summary</h3>
    <div class="muted sm">By type / category</div><div>${chips(count(st, s => typeCat(s)))}</div>
    <div class="muted sm" style="margin-top:8px">By standard</div><div>${chips(count(st, s => s.standard && "Std " + s.standard))}</div>
    <div class="muted sm" style="margin-top:8px">By gender</div><div>${chips(count(st, s => s.gender))}</div></div>
  <div class="card"><h3>Needs attention</h3>
    <div class="li"><span>Students without a bed/room</span><b>${noBed.length}</b></div>
    <div class="li"><span>Students missing parent contact</span><b>${st.filter(s => !s.parentContact).length}</b></div>
    <div class="li"><span>Rooms with no warden assigned</span><b>${rooms.filter(r => !S.wardens.some(w => w.floorId === r.floorId && (!w.roomIds?.length || w.roomIds.includes(r.id)))).length}</b></div></div>
  <div class="card"><h3>Recently added</h3>${list(recent, "No students yet")}</div>${shot}`;
  $("#hd", el).addEventListener("input", e => { const iso = dmyToISO(e.target.value); if (e.target.value.length === 10 && iso) { S.homeDate = iso; renderHome(el); } });
}
