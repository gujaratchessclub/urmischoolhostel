// Firebase / Firestore connection + tiny data helpers (used by every page)
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getFirestore, collection, doc, getDocs, getDoc, setDoc, addDoc, deleteDoc, query, where, writeBatch }
  from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyBApKwOIjF4pk0PJZBJo7GM8a7a8ECRIxU",
  authDomain: "chessx-4e0ec.firebaseapp.com",
  projectId: "chessx-4e0ec",
  storageBucket: "chessx-4e0ec.firebasestorage.app",
  messagingSenderId: "888357289080",
  appId: "1:888357289080:web:5ecdf9890bf09408eac18d",
  measurementId: "G-XBRF1H45K8"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
const P = "hm_"; // prefix so this app never mixes with other data in the same Firebase project
const auth = getAuth(app);

// Anonymous sign-in lets Firestore rules say "only requests from this app" (request.auth != null).
let authErr = "";
export async function connect() {
  try { await auth.authStateReady?.(); } catch (e) {}
  if (auth.currentUser) return;
  try { await signInAnonymously(auth); }
  catch (e) { authErr = e.code || e.message; console.warn("Anonymous sign-in unavailable:", authErr); }
}
// plain-words reason shown on the "Could not connect" screen
export function authStatus() {
  if (auth.currentUser) return "Anonymous sign-in: OK. So the problem is the Firestore rules or the database (check that the rules are Published, in the project chessx-4e0ec, database (default)).";
  const hint = { "auth/operation-not-allowed": "Anonymous is not enabled: Firebase → Authentication → Sign-in method → Anonymous → Enable.",
    "auth/unauthorized-domain": "Add this website address in Firebase → Authentication → Settings → Authorized domains.",
    "auth/admin-restricted-operation": "Anonymous is not enabled: Firebase → Authentication → Sign-in method → Anonymous → Enable.",
    "auth/network-request-failed": "Network problem. Check internet and try again." }[authErr] || "Check Anonymous sign-in, Authorized domains and any restriction on the API key (Google Cloud → Credentials).";
  return `Anonymous sign-in FAILED (${authErr || "no response"}). ${hint}`;
}

const rows = s => s.docs.map(d => ({ id: d.id, ...d.data() }));
export const listAll = async c => rows(await getDocs(collection(db, P + c)));
export const listWhere = async (c, f, op, v) => rows(await getDocs(query(collection(db, P + c), where(f, op, v))));
export const queryRange = async (c, f, a, b) =>
  rows(await getDocs(query(collection(db, P + c), where(f, ">=", a), where(f, "<=", b))));
export async function getOne(c, id) { const s = await getDoc(doc(db, P + c, id)); return s.exists() ? s.data() : {}; }
export async function add(c, data) { return (await addDoc(collection(db, P + c), data)).id; }
export const put = (c, id, data) => setDoc(doc(db, P + c, id), data, { merge: true });
export const remove = (c, id) => deleteDoc(doc(db, P + c, id));
export const newId = c => doc(collection(db, P + c)).id;

async function chunked(items, fn) {
  for (let i = 0; i < items.length; i += 400) {
    const b = writeBatch(db);
    items.slice(i, i + 400).forEach(it => fn(b, it));
    await b.commit();
  }
}
export const batchSet = (c, items) => chunked(items, (b, it) => b.set(doc(db, P + c, it.id), it.data, { merge: true }));
export const batchDelete = (c, ids) => chunked(ids, (b, id) => b.delete(doc(db, P + c, id)));

// "in" queries accept 30 values at most, so run chunks in parallel
export async function listWhereIn(c, field, vals) {
  const jobs = []; for (let i = 0; i < vals.length; i += 30) jobs.push(listWhere(c, field, "in", vals.slice(i, i + 30)));
  return (await Promise.all(jobs)).flat();
}
