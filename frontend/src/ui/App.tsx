import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ShopApp } from './app/ShopApp';
import { LangContext, UI_LANGS, type UiLang } from './i18n';
import { NotFound } from './NotFound';
import { readPref, writePref } from './prefs';
import { useRoute } from './router';

// The story page carries GSAP, Lenis and Three.js; the app never loads them.
const StoryPage = lazy(() => import('./story/StoryPage'));

const TITLES = {
  story: 'CounterMate: what to clear, what to reorder, who to tell',
  app: 'Your shop · CounterMate',
  lost: 'Page not found · CounterMate',
} as const;

function initialLang(): UiLang {
  const saved = readPref('cm-lang');
  return UI_LANGS.includes(saved as UiLang) ? (saved as UiLang) : 'en';
}

export function App() {
  const route = useRoute();
  const [lang, setLang] = useState<UiLang>(initialLang);

  // Only the app is translated; the story and 404 pages are English.
  useEffect(() => {
    document.documentElement.lang = route === 'app' ? lang : 'en';
    document.title = TITLES[route];
  }, [lang, route]);

  // After an in-app navigation, move focus to the new page so screen readers announce it.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const id = setTimeout(() => document.querySelector<HTMLElement>('main')?.focus(), 50);
    return () => clearTimeout(id);
  }, [route]);

  const changeLang = (l: UiLang) => {
    setLang(l);
    writePref('cm-lang', l);
  };

  return (
    <LangContext.Provider value={lang}>
      {route === 'app' && <ShopApp onLang={changeLang} />}
      {route === 'lost' && <NotFound />}
      {route === 'story' && (
        <Suspense fallback={<div className="story-fallback" />}>
          <StoryPage />
        </Suspense>
      )}
    </LangContext.Provider>
  );
}
