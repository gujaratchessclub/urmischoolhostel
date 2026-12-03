// LOCKER: items / money students deposit with a staff member. Admin sees all and picks who keeps it; others only their own.
import { S, by, reload, isAdmin, myStudents, hostelName, floorName, roomNo, typeCat } from "./store.js";
import { add, put, remove } from "./firebase.js";
import { $, $$, esc, toast, openModal, closeModal, dateField, dmyToISO, isoToDMY, todayISO, askConfirm, nat, enhanceSelects } from "./util.js";

const detail = s => [typeCat(s), s.board, s.medium, s.standard ? "Std " + s.standard : "", s.stream, hostelName(s.hostelId), floorName(s.floorId), s.roomId ? "Room " + roomNo(s.roomId) : ""].filter(Boolean).join(", ");
const mine = () => (isAdmin() ? S.locker : S.locker.filter(x => x.owner === S.me.userId));

export async function renderLocker(el) {
  let fs = "";
  el.innerHTML = `<div class="row" style="margin-bottom:10px"><div style="flex:1"><h2 style="margin:0">🔐 Locker</h2><div class="muted sm">${isAdmin() ? "All entries · you choose who keeps each item" : "Your entries only · items are saved under your login"}</div></div><button class="btn pri" id="ln">＋ New Entry</button></div>
  <div class="card" id="lsum"></div>
  <div class="card"><div class="row"><label class="fld" style="max-width:220px"><span>Show</span><select id="lf"><option value="">All entries</option><option value="h">Holding (not given back)</option><option value="r">Given back</option></select></label></div>
  <div class="twrap"><table class="tbl"><thead><tr><th>Sr No</th><th>Date of Deposit</th><th>Student Name</th><th>Item</th><th>Money (₹)</th><th>Date of Dispatch</th><th>Remarks</th>${isAdmin() ? "<th>Kept by</th>" : ""}<th></th></tr></thead><tbody id="lb"></tbody></table></div></div>`;
  const draw = () => {
    const all = mine(), l = all.filter(x => !fs || (fs === "h" ? !x.dispatch : !!x.dispatch)).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    const hold = all.filter(x => !x.dispatch), m = {}; hold.forEach(x => (m[x.item] = (m[x.item] || 0) + 1));
    $("#lsum", el).innerHTML = `<h3>Summary of items deposited</h3><div>${Object.entries(m).sort((a, b) => nat(a[0], b[0])).map(([k, v]) => `<span class="tag">${esc(k)}: ${v}</span>`).join("") || '<span class="muted sm">Nothing is being held</span>'}</div>
      <div class="muted sm" style="margin-top:8px">Holding <b>${hold.length}</b> · Money held <b>₹${hold.reduce((n, x) => n + (+x.money || 0), 0)}</b> · Given back <b>${all.length - hold.length}</b></div>`;
    $("#lb", el).innerHTML = l.map((x, i) => { const s = by(S.students, x.studentId); return `<tr><td class="sr">${i + 1}</td><td>${isoToDMY(x.date)}</td><td>${s ? `<a class="lnk" data-sid="${s.id}">${esc(s.name)}</a><div class="muted sm">${esc(detail(s))}</div>` : '<span class="muted">Student removed</span>'}</td>
      <td>${esc(x.item)}</td><td>${x.money ? "₹" + x.money : ""}</td><td>${x.dispatch ? isoToDMY(x.dispatch) : '<span class="pill a" style="padding:3px 10px">Holding</span>'}</td><td>${esc(x.remarks || "")}</td>${isAdmin() ? `<td>${esc(x.owner || "")}</td>` : ""}
      <td class="act"><button class="btn sm" data-e="${x.id}" type="button">✏️</button> <button class="btn sm bad" data-d="${x.id}" type="button">🗑</button></td></tr>`; }).join("") || `<tr><td colspan="9" class="muted">No entries yet.</td></tr>`;
  };
  S.refresh = draw; draw();
  $("#ln", el).onclick = () => form(null, draw);
  $("#lf", el).onchange = e => { fs = e.target.value; draw(); };
  el.onclick = async e => {
    const ed = e.target.closest("[data-e]"), dl = e.target.closest("[data-d]");
    if (ed) form(by(S.locker, ed.dataset.e), draw);
    if (dl) { if (!await askConfirm("Delete this locker entry?")) return; try { await remove("locker", dl.dataset.d); await reload("locker"); draw(); toast("Entry deleted"); } catch (x) { toast(x.message, true); } }
  };
}

function form(e, done) {
  const adm = isAdmin(), nm = (a, b) => nat(a.name, b.name), owner = e?.owner || S.me.userId;
  const items = ["Money", ...S.lockerItems.map(i => i.name).sort(nat)];
  const body = openModal(`<h3>${e ? "Edit" : "New"} Locker Entry</h3><div class="fgrid">
    <label class="fld"><span>Date of Deposit</span>${dateField("ld", isoToDMY(e?.date || todayISO()))}</label>
    <label class="fld"><span>Student</span><select id="ls" class="ss"><option value="">Select student…</option>${[...myStudents()].sort(nm).map(s => `<option value="${s.id}"${e?.studentId === s.id ? " selected" : ""}>${esc(s.name)}${s.roomId ? " · R" + esc(roomNo(s.roomId)) : ""}</option>`).join("")}</select></label>
    <label class="fld"><span>Item</span><select id="li">${items.map(i => `<option${e?.item === i ? " selected" : ""}>${esc(i)}</option>`).join("")}</select></label>
    <label class="fld"><span>Money (₹)</span><input id="lm" class="digits" inputmode="numeric" autocomplete="off" value="${e?.money || ""}"></label>
    <label class="fld"><span>Date of Dispatch (given back)</span>${dateField("lx", e?.dispatch ? isoToDMY(e.dispatch) : "")}</label>
    <label class="fld"><span>Remarks</span><input id="lr" autocomplete="off" value="${esc(e?.remarks || "")}"></label>
    <label class="fld"><span>Kept by</span>${adm ? `<select id="lo">${S.users.map(u => `<option value="${esc(u.userId)}"${owner === u.userId ? " selected" : ""}>${esc(u.userId)} (${esc(u.type)})</option>`).join("")}</select>` : `<input id="lo" value="${esc(S.me.userId)}" readonly>`}</label></div>
    <div class="savebar"><button class="btn" data-close type="button">Cancel</button><button class="btn pri" id="lsv" type="button">Save</button></div>`);
  enhanceSelects(body);
  $("#lsv", body).onclick = async () => {
    const date = dmyToISO($("#ld", body).value), dx = $("#lx", body).value.trim(), dispatch = dx ? dmyToISO(dx) : "", sid = $("#ls", body).value, item = $("#li", body).value, money = +$("#lm", body).value || 0;
    if (!date) return toast("Enter a valid deposit date", true); if (!sid) return toast("Select a student", true);
    if (item === "Money" && !money) return toast("Enter the money amount", true);
    if (dx && (!dispatch || dispatch < date)) return toast("Dispatch date must be a valid date on or after the deposit date", true);
    const data = { date, studentId: sid, item, money, dispatch, remarks: $("#lr", body).value.trim(), owner: adm ? $("#lo", body).value : S.me.userId };
    try { e ? await put("locker", e.id, data) : await add("locker", { ...data, by: S.me.userId, createdAt: Date.now() }); await reload("locker"); closeModal(); toast("Locker entry saved"); done(); } catch (x) { toast(x.message, true); }
  };
}
