import { useEffect, useState } from 'react';

/** The current path, starting from `initial` (the route being rendered, also on the server), and a navigate function. */
export function usePath(initial: string) {
  const [path, setPath] = useState(initial);
  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const navigate = (to: string) => {
    const url = new URL(to, window.location.origin);
    // Keep a shared result on the same certificate, drop it when switching states.
    if (url.pathname === window.location.pathname) {
      url.search = window.location.search;
    }
    url.hash = '';
    window.history.pushState(null, '', `${url.pathname}${url.search}`);
    setPath(url.pathname);
    window.scrollTo({ top: 0 });
  };
  return [path, navigate] as const;
}
