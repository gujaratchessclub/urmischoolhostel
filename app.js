// App shell: first-run admin setup, login, 30-minute session, live clock, navigation
import { connect, authStatus, listAll, add, put } from "./firebase.js";
import { S, loadAll, can, DEFAULT_TYPES } from "./store.js";
import { $, $$, esc, pad, toast, sha256, initGlobalUI, closeModal, countUp } from "./util.js";
import { renderHome } from "./home.js";
import { renderStudents, showProfile } from "./students.js";
import { renderContacts } from "./contacts.js";
import { renderLocker } from "./locker.js";
import { renderAttendance } from "./attendance.js";
import { renderReports } from "./reports.js";
import { renderSettings } from "./settings.js";
import { renderHistory, logEvent } from "./history.js";

const PAGES = {
  home: ["Home", "🏠", renderHome], students: ["Students", "🎓", renderStudents], contacts: ["Contacts", "📇", renderContacts], locker: ["Locker", "🔐", renderLocker],
  attendance: ["Attendance", "✅", renderAttendance], reports: ["Reports", "📊", renderReports],
  settings: ["Settings", "⚙️", renderSettings], history: ["Login History", "🕘", renderHistory]
};
const KEY = "hms_session", SESSION_MS = 30 * 60 * 1000;
let exp = 0, clock = null, current = "home";

const showOnly = id => { ["auth", "app", "boot"].forEach(x => $("#" + x)?.classList.toggle("hide", x !== id)); };
const readSession = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.exp > Date.now() ? s : null; } catch (e) { return null; } };

async function boot() {
  initGlobalUI();
  try {
    await connect();
    const users = await listAll("users");
    if (!users.length) return showSetup();
    const sess = readSession();
    if (sess) { const u = users.find(x => x.id === sess.id && x.active !== false); if (u) { exp = sess.exp; return startApp(u); } }
    showLogin();
  } catch (e) {
    $("#boot").innerHTML = `<div class="card" style="max-width:420px"><h3>Could not connect to Firebase</h3><p class="muted sm">${esc(e.message)}</p><p class="sm"><b>${esc(authStatus())}</b></p><p class="sm">Check that Firestore is created in your Firebase project, Anonymous sign-in is enabled and the security rules are published (see README.md).</p></div>`;
  }
}

// ---------- first run: create Admin ----------
function showSetup() {
  showOnly("auth");
  $("#auth").innerHTML = `<form class="authcard" id="f" autocomplete="off">
    <h1>Create Admin Login</h1><p class="muted sm">First-time setup. This account controls everything; other user types are created later from Settings.</p>
    <label>User ID (capital letters + digits)</label><input id="uid" class="uid" maxlength="20" placeholder="e.g. ADMIN1" required>
    <label>PIN (exactly 6 digits)</label><input id="pin" class="digits" data-len="6" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password" required>
    <label>Confirm PIN</label><input id="cpin" class="digits" data-len="6" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password" required>
    <label>User Type</label><input value="Admin" readonly>
    <button class="btn pri">Create Admin</button></form>`;
  $("#f").onsubmit = async e => {
    e.preventDefault();
    const uid = $("#uid").value, pin = $("#pin").value, c = $("#cpin").value;
    if (uid.length < 3) return toast("User ID needs at least 3 characters", true);
    if (!/^\d{6}$/.test(pin)) return toast("PIN must be exactly 6 digits", true);
    if (pin !== c) return toast("PIN and Confirm PIN do not match", true);
    try {
      if ((await listAll("users")).length) { toast("An admin already exists — please log in", true); return showLogin(); }
      const salt = crypto.randomUUID(), pinHash = await sha256(`${salt}:${uid}:${pin}`);
      const id = await add("users", { userId: uid, salt, pinHash, type: "Admin", wardenId: "", active: true, createdAt: Date.now() });
      for (const [name, pages] of DEFAULT_TYPES) await add("userTypes", { name, pages });
      await put("settings", "app", { attendanceDaysBack: 7 });
      startSession({ id, userId: uid, type: "Admin" });
    } catch (err) { toast(err.message, true); }
  };
}

// ---------- login ----------
function showLogin(msg) {
  showOnly("auth");
  $("#auth").innerHTML = `<form class="authcard" id="f" autocomplete="off">
    <h1>Hostel Manager</h1><p class="muted sm">${esc(msg || "Please log in to continue")}</p>
    <label>User ID</label><input id="uid" class="uid" maxlength="20" required>
    <label>PIN</label><input id="pin" class="digits" data-len="6" type="password" inputmode="numeric" maxlength="6" autocomplete="current-password" required>
    <button class="btn pri">Login</button></form>`;
  $("#f").onsubmit = async e => {
    e.preventDefault();
    const uid = $("#uid").value, pin = $("#pin").value;
    try {
      const users = await listAll("users");
      const u = users.find(x => x.userId === uid && x.active !== false);
      const ok = u && (await sha256(`${u.salt}:${u.userId}:${pin}`)) === u.pinHash;
      if (!ok) { logEvent(uid, u ? u.type : "", "failed", u ? "Wrong PIN" : "Unknown User ID"); return toast("Invalid User ID or PIN", true); }
      startSession(u);
    } catch (err) { toast(err.message, true); }
  };
}

function startSession(u) {
  exp = Date.now() + SESSION_MS;
  logEvent(u.userId, u.type, "login");
  localStorage.setItem(KEY, JSON.stringify({ id: u.id, exp }));
  startApp(u);
}

async function startApp(u) {
  showOnly("boot"); $("#boot").textContent = "Loading…";
  try { await loadAll(); } catch (e) { toast(e.message, true); return showLogin(); }
  S.me = { id: u.id, userId: u.userId, type: u.type, wardenId: u.wardenId || "" };
  S.refreshBrand = () => ($("#brand").textContent = S.school.name || "Hostel Manager");
  S.refreshBrand();
  $("#who").textContent = `${u.userId} · ${u.type}`;
  $("#nav").innerHTML = Object.entries(PAGES).filter(([k]) => can(k)).map(([k, [l, i]]) => `<button data-p="${k}"><i>${i}</i><span>${l}</span></button>`).join("");
  showOnly("app");
  clearInterval(clock); tick(); clock = setInterval(tick, 1000);
  go("home");
}

function tick() {
  const d = new Date(); let h = d.getHours(); const ap = h >= 12 ? "PM" : "AM"; h = h % 12 || 12;
  $("#ctime").textContent = `${pad(h)}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ${ap}`;
  $("#cdate").textContent = `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()]} · ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  const left = exp - Date.now();
  if (left <= 0) return logout(true);
  const el = $("#sess"); el.textContent = `Auto logout in ${pad(Math.floor(left / 60000))}:${pad(Math.floor((left % 60000) / 1000))}`;
  el.classList.toggle("warn", left < 120000);
}

export function logout(expired) {
  if (S.me) logEvent(S.me.userId, S.me.type, expired ? "auto-logout" : "logout", expired ? "Session ended after 30 minutes" : "");
  clearInterval(clock); localStorage.removeItem(KEY); closeModal(); S.me = null; S.refresh = null;
  showLogin(expired ? "Session expired after 30 minutes. Please log in again." : "You have been logged out");
}

async function go(p) {
  if (!S.me) return;
  if (!PAGES[p] || !can(p)) { if (PAGES[p]) toast("You don't have access to that page", true); p = Object.keys(PAGES).find(can) || "home"; }
  current = p; history.replaceState(null, "", "#/" + p);
  $$("#nav button").forEach(b => b.classList.toggle("on", b.dataset.p === p));
  const el = $("#page"); el.classList.remove("pg"); el.innerHTML = '<div class="skel"><i></i><i></i><i></i></div>'; window.scrollTo(0, 0);
  S.refresh = () => go(current);
  try { await PAGES[p][2](el); el.classList.remove("pg"); void el.offsetWidth; el.classList.add("pg"); $$(".stat b", el).forEach(countUp); } catch (e) { console.error(e); el.innerHTML = `<div class="card"><h3>Something went wrong</h3><p class="muted sm">${esc(e.message)}</p></div>`; }
}

document.addEventListener("click", e => {
  const nav = e.target.closest("#nav button"); if (nav) return go(nav.dataset.p);
  const g = e.target.closest("[data-go]"); if (g) return go(g.dataset.go);
  const s = e.target.closest("[data-sid]"); if (s) { e.preventDefault(); showProfile(s.dataset.sid); }
});
$("#logout").onclick = () => logout(false);
window.addEventListener("hashchange", () => { const p = location.hash.replace("#/", ""); if (S.me && p !== current) go(p); });

boot();
