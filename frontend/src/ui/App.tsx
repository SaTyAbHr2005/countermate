import { lazy, Suspense, useEffect, useState } from 'react';
import { ShopApp } from './app/ShopApp';
import { LangContext, UI_LANGS, type UiLang } from './i18n';
import { NotFound } from './NotFound';
import { readPref, writePref } from './prefs';
import { useRoute } from './router';

// The story page carries GSAP, Lenis and Three.js; the app never loads them.
const StoryPage = lazy(() => import('./story/StoryPage'));

function initialLang(): UiLang {
  const saved = readPref('cm-lang');
  return UI_LANGS.includes(saved as UiLang) ? (saved as UiLang) : 'en';
}

export function App() {
  const route = useRoute();
  const [lang, setLang] = useState<UiLang>(initialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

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
