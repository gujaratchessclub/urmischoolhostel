// In-memory cache of all Firestore collections + lookup helpers
import { listAll, getOne } from "./firebase.js";
import { fullName, nat } from "./util.js";

export const PAGE_LIST = [["home", "Home"], ["students", "Students"], ["attendance", "Attendance"], ["reports", "Reports"], ["contacts", "Contacts"], ["locker", "Locker"], ["settings", "Settings"], ["history", "Login History"]];
export const DEFAULT_TYPES = [
  ["Admin", ["home", "students", "attendance", "reports", "contacts", "settings", "history"]],
  ["Principal", ["home", "students", "attendance", "reports", "contacts", "locker"]],
  ["MD", ["home", "students", "attendance", "reports", "contacts", "locker"]],
  ["Management", ["home", "students", "attendance", "reports", "contacts", "locker"]],
  ["Warden", ["home", "students", "attendance", "contacts", "locker"]],
  ["Teacher", ["home", "students", "attendance", "contacts", "locker"]],
  ["Coach", ["home", "attendance", "contacts", "locker"]],
  ["Watchmen", ["home", "attendance", "contacts", "locker"]]
];

export const S = {
  school: {}, app: { attendanceDaysBack: 7 },
  userTypes: [], users: [], hostels: [], floors: [], rooms: [], wardens: [],
  boards: [], mediums: [], streams: [], categories: [], sports: [], students: [], contacts: [], designations: [], lockerItems: [], locker: [],
  me: null, refresh: null, refreshBrand: null
};
const COLS = ["userTypes", "users", "hostels", "floors", "rooms", "wardens", "boards", "mediums", "streams", "categories", "sports", "students", "contacts", "designations", "lockerItems", "locker"];

export async function loadAll() {
  const [school, app, ...rest] = await Promise.all([getOne("settings", "school"), getOne("settings", "app"), ...COLS.map(listAll)]);
  S.school = school; S.app = { attendanceDaysBack: 7, ...app };
  COLS.forEach((c, i) => (S[c] = rest[i]));
}
export async function reload(...names) { await Promise.all(names.map(async n => { S[n] = await listAll(n); })); }

export const by = (arr, id) => arr.find(x => x.id === id);
export const hostelName = id => by(S.hostels, id)?.name || "";
export const floorName = id => by(S.floors, id)?.name || "";
export const roomNo = id => by(S.rooms, id)?.roomNo || "";
export const wName = w => (w ? fullName(w.firstName, w.middleName, w.lastName) : "");
export const floorsOf = hid => S.floors.filter(f => f.hostelId === hid).sort((a, b) => (a.order || 0) - (b.order || 0));
export const roomsOf = fid => S.rooms.filter(r => r.floorId === fid).sort((a, b) => nat(a.roomNo, b.roomNo));
export const wardensOf = fid => S.wardens.filter(w => w.floorId === fid);
export const bedsOfHostel = hid => S.rooms.filter(r => r.hostelId === hid).reduce((n, r) => n + (+r.beds || 0), 0);
export const studentsIn = (key, id) => S.students.filter(s => s[key] === id);
// A warden with no rooms ticked has access to every room on the floor
export const wardenCovers = (w, roomId) => !w.roomIds || w.roomIds.length === 0 || w.roomIds.includes(roomId);
export const sportOf = s => S.sports.find(x => x.name === s.sport);
export const typeCat = s => (s.type ? (s.type === "DLSS" ? [s.type, s.category, sportOf(s)?.code || s.sport].filter(Boolean).join("/") : s.type) : "");
export const wardenNames = s => (s.wardenIds || []).map(id => wName(by(S.wardens, id))).filter(Boolean).join(", ");

export function can(page) {
  if (!S.me) return false;
  if (S.me.type === "Admin") return true;
  const t = S.userTypes.find(x => x.name === S.me.type);
  return !!t && (t.pages || []).includes(page);
}

export const isAdmin = () => S.me?.type === "Admin";
// a warden only ever sees the students assigned to them (by warden link, or by floor + rooms they cover)
export const myStudents = () => {
  if (S.me?.type !== "Warden") return S.students;
  const w = S.me.wardenId && by(S.wardens, S.me.wardenId); if (!w) return [];
  return S.students.filter(s => (s.wardenIds || []).includes(w.id) || (s.floorId === w.floorId && wardenCovers(w, s.roomId)));
};
