// LOGIN HISTORY: records login / logout / auto-logout / failed attempts in Firestore (collection hm_loginHistory)
import { S } from "./store.js";
import { add, queryRange } from "./firebase.js";
import { $, esc, toast, dateField, isoToDMY, dmyToISO, todayISO, addDays, daysBetween, pad, nat, exportData } from "./util.js";

const EV = { login: "✅ Login", logout: "🚪 Logout", "auto-logout": "⏱ Auto logout (30 min)", failed: "⚠️ Failed attempt" };

const device = () => {
  const u = navigator.userAgent;
  const os = ((/(Android|iPhone|iPad|Windows|Mac OS X|Linux)/.exec(u) || [])[1] || "Unknown").replace(" OS X", "");
  const br = /Edg\//.test(u) ? "Edge" : /OPR\//.test(u) ? "Opera" : /Chrome\//.test(u) ? "Chrome" : /Firefox\//.test(u) ? "Firefox" : /Safari\//.test(u) ? "Safari" : "Browser";
  return `${os} · ${br}`;
};

// Fire-and-forget: history problems must never block login/logout
export function logEvent(userId, type, event, note = "") {
  add("loginHistory", { userId, type, event, note, day: todayISO(), at: Date.now(), device: device() }).catch(() => {});
}

const fmtTime = ms => {
  const d = new Date(ms); let h = d.getHours(); const ap = h >= 12 ? "PM" : "AM"; h = h % 12 || 12;
  return `${pad(h)}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ${ap}`;
};
const fmtDate = ms => { const d = new Date(ms); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };

export async function renderHistory(el) {
  el.innerHTML = `<div class="card"><h3>Login History</h3><div class="fgrid">
    <div class="fld"><span>From</span>${dateField("hf", isoToDMY(addDays(todayISO(), -6)))}</div>
    <div class="fld"><span>To</span>${dateField("ht", isoToDMY(todayISO()))}</div>
    <label class="fld"><span>User ID</span><select id="hu"><option value="">All users</option>${[...S.users].sort((a, b) => nat(a.userId, b.userId)).map(u => `<option>${esc(u.userId)}</option>`).join("")}</select></label>
    <label class="fld"><span>Event</span><select id="he"><option value="">All events</option>${Object.entries(EV).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label></div>
    <button class="btn pri" id="hg">Show History</button></div><div id="hp"></div>`;
  let built = null;
  const show = async () => {
    const from = dmyToISO($("#hf", el).value), to = dmyToISO($("#ht", el).value);
    if (!from || !to) return toast("Enter valid From and To dates", true);
    if (to < from) return toast("'To' date is before 'From' date", true);
    if (daysBetween(from, to) > 366) return toast("Choose 366 days or less", true);
    try {
      const u = $("#hu", el).value, e = $("#he", el).value;
      const recs = (await queryRange("loginHistory", "day", from, to)).filter(r => (!u || r.userId === u) && (!e || r.event === e)).sort((a, b) => b.at - a.at);
      const headers = ["Sr No", "Date", "Time", "User ID", "User Type", "Event", "Note", "Device"];
      const rows = recs.map((r, i) => [i + 1, fmtDate(r.at), fmtTime(r.at), r.userId || "", r.type || "", EV[r.event] || r.event, r.note || "", r.device || ""]);
      built = { title: `${S.school.name || "Hostel"} — Login History`, subtitle: `${isoToDMY(from)} to ${isoToDMY(to)}${u ? " · " + u : ""}`, headers, rows, fileBase: "login_history" };
      const n = k => recs.filter(r => r.event === k).length;
      $("#hp", el).innerHTML = `<div class="sumbar"><span style="color:var(--ok)">Logins ${n("login")}</span><span>Logouts ${n("logout")}</span><span style="color:var(--tr)">Auto logouts ${n("auto-logout")}</span><span style="color:var(--no)">Failed ${n("failed")}</span></div>
        <div class="scrollx"><table class="tbl"><thead><tr>${headers.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.slice(0, 500).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="8" class="muted">No history in this period.</td></tr>`}</tbody></table></div>
        ${rows.length > 500 ? '<div class="muted sm">Showing latest 500 — downloads contain everything.</div>' : ""}
        <div class="card" style="margin-top:12px"><div class="row"><select id="hfmt" style="max-width:170px"><option value="xlsx">Excel (.xlsx)</option><option value="pdf">PDF</option></select><button class="btn pri" id="hdl">⬇ Download</button><button class="btn" id="hsh">📤 Share</button></div></div>`;
      const run = mode => exportData({ format: $("#hfmt", el).value, mode, ...built }).catch(err => toast(err.message, true));
      $("#hdl", el).onclick = () => run("download"); $("#hsh", el).onclick = () => run("share");
    } catch (err) { toast(err.message, true); }
  };
  $("#hg", el).onclick = show;
  show();
}
