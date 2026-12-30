// A question typed in the chat box on stemina.com.au opens /sign-in#ask=QUESTION (a fragment, so it is never sent to
// a server). Sign-in can leave the page (Google) and a new account goes through onboarding, so the question
// waits in sessionStorage until Home loads, which hands it to Ask Mina as the first turn.
const KEY = 'stemina.ask';

/** On the sign-in page: keep the question from the URL fragment and take it out of the address bar. */
export function rememberAskFromHash() {
  const text = new URLSearchParams(window.location.hash.slice(1)).get('ask')?.trim().slice(0, 500);
  if (!text) return;
  try { sessionStorage.setItem(KEY, text); } catch { return; /* storage blocked: the question is dropped */ }
  history.replaceState(history.state, '', window.location.pathname + window.location.search);
}

/** The remembered question, once. */
export function takeRememberedAsk() {
  try {
    const text = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return text;
  } catch { return null; }
}
