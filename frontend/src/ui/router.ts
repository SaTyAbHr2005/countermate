import { useEffect, useState } from 'react';

/** The whole app has three places: the story page, the app and "not found". */
export type Route = 'story' | 'app' | 'lost';

export function routeFor(path: string): Route {
  const p = path.replace(/\/+$/, '') || '/';
  if (p === '/') return 'story';
  if (p === '/app') return 'app';
  return 'lost';
}

export function navigate(to: string) {
  history.pushState(null, '', to);
  dispatchEvent(new PopStateEvent('popstate'));
  scrollTo(0, 0);
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => routeFor(location.pathname));
  useEffect(() => {
    const onPop = () => setRoute(routeFor(location.pathname));
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);
  return route;
}
