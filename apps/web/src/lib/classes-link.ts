// Classes' "Practise on Play" opens /link/classes#code=CODE (a fragment, so the one-time code is never sent to a
// server in a URL). Sign-in can leave the page (Google), so the code waits in sessionStorage until the learner
// is signed in, when screens/auth/LinkClasses.tsx posts it to /api/classes/link. After linking, Home shows a
// confirmation once.
const CODE = 'stemina.classesLink';
const LINKED = 'stemina.classesLinked';

/** On /link/classes: keep the code from the URL fragment and take it out of the address bar. */
export function rememberClassesCodeFromHash() {
  const code = new URLSearchParams(window.location.hash.slice(1)).get('code')?.trim().slice(0, 100);
  if (!code) return;
  try { sessionStorage.setItem(CODE, code); } catch { return; /* storage blocked: the code stays in memory only */ }
  history.replaceState(history.state, '', window.location.pathname + window.location.search);
}

/** The remembered code (cleared by clearClassesCode once the link request has answered). */
export function readClassesCode() {
  try { return sessionStorage.getItem(CODE); } catch { return null; }
}

export function clearClassesCode() {
  try { sessionStorage.removeItem(CODE); } catch { /* nothing to clear */ }
}

export function markClassesLinked() {
  try { sessionStorage.setItem(LINKED, '1'); } catch { /* the confirmation is skipped */ }
}

/** Whether the account was just linked (Home clears it once shown). */
export function readClassesLinked() {
  try { return sessionStorage.getItem(LINKED) === '1'; } catch { return false; }
}

export function clearClassesLinked() {
  try { sessionStorage.removeItem(LINKED); } catch { /* nothing to clear */ }
}
