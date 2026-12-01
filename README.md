# Hostel Manager (GitHub Pages + Firebase Firestore)

Static web app: no build step. Upload every file in this folder to a GitHub repo and turn on **Settings → Pages → Deploy from branch (main, /root)**.

## One-time Firebase setup (project `chessx-4e0ec`)
1. **Build → Firestore Database → Create database** (production mode).
2. **Build → Authentication → Sign-in method → Anonymous → Enable.** (The app signs in anonymously so rules can block outsiders.)
3. **Firestore → Rules**, paste and publish:
```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} { allow read, write: if request.auth != null; }
  }
}
```
4. Open the site. The first page you open shows **Create Admin Login**.

## Firestore collections and the pages that use them
| Collection | What it stores | Used by |
|---|---|---|
| `users` | userId, salt, pinHash (SHA-256), type, wardenId, active | Login, Settings → Users / Wardens |
| `userTypes` | name, pages[] allowed | Navigation, Settings → User Types |
| `settings/school` | name, address, district, state, pin | Settings → School, header, reports |
| `settings/app` | attendanceDaysBack | Settings → Attendance, Attendance page |
| `hostels` | name, gender (Male/Female/Both) | Settings, Students, Attendance, Home, Reports |
| `floors` | hostelId, name, order | Settings, Students, Attendance |
| `rooms` | hostelId, floorId, roomNo, beds | Settings, Students (capacity check), Attendance |
| `wardens` | names, contact, hostelId, floorId, roomIds[] | Settings, Students (warden tick-boxes), Attendance (warden sees own floor) |
| `boards`, `mediums`, `streams`, `categories` | name | Settings → radio options in Students form |
| `students` | all student answers (hostel/floor/room/bed stored as ids) | Students, Attendance, Home, Reports |
| `attendance` | doc id `YYYY-MM-DD_studentId` → date, studentId, status P/A/T, markedBy | Attendance, Home, Reports |

## How the rules you asked for are enforced
- Students ≤ beds: a bed can be given to only one student, a room cannot hold more students than its beds, and a hostel with no free beds rejects new students.
- Only **First Name** is mandatory for a student.
- Names are always stored as "First Letter Capital" (form and bulk import).
- Session lasts 30 minutes from login, then auto logout.

## Security notes (important)
- The Firebase web config is not a secret; Firestore **rules** are what protect data. The rules above only require the app's anonymous sign-in, so anyone who opens your site can technically read the database through the browser console. PINs are stored hashed, but 6-digit PINs can be brute-forced offline if someone downloads the hashes.
- For stronger protection later, move login to Firebase Authentication (email/password using `USERID@yourschool.local`) and write rules by role.
