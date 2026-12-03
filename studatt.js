// One student's attendance: month / week grid, tap to edit, bulk fill, PIN-verified save
import { S, by } from "./store.js";
import { listWhere, batchSet, batchDelete } from "./firebase.js";
import { $, $$, esc, toast, openModal, askPin, sha256, todayISO, pad } from "./util.js";
const MN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], DN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], NX = { "": "P", P: "A", A: "T", T: "" };

export async function openStudentAtt(id, back) {
  const s = by(S.students, id); if (!s) return;
  const recs = {}, rid = {}, ch = {}, today = todayISO(); let y = +today.slice(0, 4), m = +today.slice(5, 7) - 1, view = "month", wk = 0;
  const body = openModal('<div class="skel"><i></i><i></i></div>', "wide");
  try { (await listWhere("attendance", "studentId", "==", id)).forEach(r => { recs[r.date] = r.status; (rid[r.date] ||= []).push(r.id); }); } catch (e) { toast(e.message, true); }
  const iso = d => `${y}-${pad(m + 1)}-${pad(d)}`, cur = k => (k in ch ? ch[k] : recs[k] || "");
  const vis = () => { const n = new Date(y, m + 1, 0).getDate(); wk = Math.min(wk, Math.ceil(n / 7) - 1); return view === "month" ? [...Array(n)].map((_, i) => i + 1) : [...Array(7)].map((_, i) => wk * 7 + i + 1).filter(d => d <= n); };
  const stat = () => {
    const n = new Date(y, m + 1, 0).getDate(), c = k => [...Array(n)].filter((_, i) => cur(iso(i + 1)) === k).length, nc = Object.keys(ch).length;
    $("#ast", body).innerHTML = `<span style="color:var(--ok)">P ${c("P")}</span><span style="color:var(--no)">A ${c("A")}</span><span style="color:var(--tr)">T ${c("T")}</span><span>Unmarked ${n - c("P") - c("A") - c("T")}</span>`;
    $("#asv", body).textContent = nc ? `💾 Save ${nc} change${nc > 1 ? "s" : ""}` : "💾 Save"; $("#asv", body).disabled = !nc;
  };
  const paint = b => { const k = b.dataset.d, v = cur(k); b.className = `cell ${v.toLowerCase()}${k in ch ? " dirty" : ""}`; b.textContent = v || "·"; };
  const draw = () => {
    const days = vis(), n = new Date(y, m + 1, 0).getDate();
    body.innerHTML = `<div class="wz"><div class="wzh"><h2>${esc(s.name)}</h2><div class="row"><button class="btn sm" id="pm" type="button">‹</button><b style="min-width:160px;text-align:center">${MN[m]} ${y}</b><button class="btn sm" id="nm" type="button">›</button><span style="flex:1"></span>
      <button class="btn sm${view === "month" ? " pri" : ""}" data-v="month" type="button">Month</button><button class="btn sm${view === "week" ? " pri" : ""}" data-v="week" type="button">Week</button></div>
      ${view === "week" ? `<div class="row" style="margin-top:6px">${[...Array(Math.ceil(n / 7))].map((_, i) => `<button class="btn sm${i === wk ? " pri" : ""}" data-w="${i}" type="button">Week ${i + 1}</button>`).join("")}</div>` : ""}</div>
    <div class="scrollx"><table class="tbl atbl"><thead><tr><th>Day</th>${days.map(d => `<th>${DN[new Date(y, m, d).getDay()]}</th>`).join("")}</tr><tr><th>Date</th>${days.map(d => `<th>${d}</th>`).join("")}</tr></thead>
    <tbody><tr><th>P·A·T</th>${days.map(d => `<td><button class="cell" data-d="${iso(d)}" type="button"${iso(d) > today ? " disabled" : ""}></button></td>`).join("")}</tr></tbody></table></div>
    <div class="sumbar" id="ast"></div>
    <div class="row"><span class="muted sm">Tap a box: P → A → T → blank. Fill ${view === "month" ? "month" : "week"}:</span><button class="btn sm" data-all="P" type="button">All P</button><button class="btn sm" data-all="A" type="button">All A</button><button class="btn sm" data-all="T" type="button">All T</button><button class="btn sm bad" data-all="" type="button">Clear</button></div>
    <div class="savebar">${back ? '<button class="btn" id="abk" type="button">← Profile</button>' : '<button class="btn" data-close type="button">Close</button>'}<button class="btn pri" id="asv" type="button">💾 Save</button></div></div>`;
    $$(".cell", body).forEach(paint); stat();
  };
  body.onclick = async e => {
    const t = e.target, c = t.closest(".cell"), v = t.closest("[data-v]"), w = t.closest("[data-w]"), a = t.closest("[data-all]");
    if (c && !c.disabled) { const k = c.dataset.d, nv = NX[cur(k)]; nv === (recs[k] || "") ? delete ch[k] : (ch[k] = nv); paint(c); stat(); }
    else if (v) { view = v.dataset.v; draw(); } else if (w) { wk = +w.dataset.w; draw(); }
    else if (a) { vis().forEach(d => { const k = iso(d); if (k > today) return; a.dataset.all === (recs[k] || "") ? delete ch[k] : (ch[k] = a.dataset.all); }); draw(); }
    else if (t.id === "pm" || t.id === "nm") { m += t.id === "pm" ? -1 : 1; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } wk = 0; draw(); }
    else if (t.id === "abk") back();
    else if (t.id === "asv") {
      const keys = Object.keys(ch); if (!keys.length) return;
      if (!await confirmPin()) return;
      try {
        const set = keys.filter(k => ch[k]).map(k => ({ id: `${k}_${id}`, data: { date: k, studentId: id, status: ch[k], hostelId: s.hostelId || "", floorId: s.floorId || "", markedBy: S.me.userId, at: Date.now() } })), del = keys.flatMap(k => (rid[k] || []).concat(`${k}_${id}`).filter(x => !ch[k] || x !== `${k}_${id}`));
        if (set.length) await batchSet("attendance", set); if (del.length) await batchDelete("attendance", del);
        keys.forEach(k => { rid[k] = ch[k] ? [`${k}_${id}`] : []; ch[k] ? (recs[k] = ch[k]) : delete recs[k]; delete ch[k]; }); S.refresh && S.refresh(); toast("Attendance updated"); draw();
      } catch (err) { toast(err.message, true); }
    }
  };
  draw();
}

// asks for the logged-in user's PIN; true only when it is correct
export async function confirmPin() {
  const pin = await askPin(); if (pin === null) return false;
  const u = by(S.users, S.me.id);
  if (!u || (await sha256(`${u.salt}:${u.userId}:${pin}`)) !== u.pinHash) { toast("Wrong PIN — nothing was saved", true); return false; }
  return true;
}
