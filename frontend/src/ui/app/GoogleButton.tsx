import { useEffect, useRef, useState } from 'react';

interface GoogleId {
  initialize: (opts: { client_id: string; callback: (r: { credential?: string }) => void }) => void;
  renderButton: (el: HTMLElement, opts: Record<string, string | number>) => void;
}
declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } };
  }
}

const GIS_SRC = 'https://accounts.google.com/gsi/client';
let loading: Promise<GoogleId> | null = null;

/** Loads Google Identity Services once, only when a sign-in button is shown. */
function loadGis(): Promise<GoogleId> {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  loading ??= new Promise<GoogleId>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = GIS_SRC;
    s.async = true;
    s.onload = () =>
      window.google?.accounts?.id ? resolve(window.google.accounts.id) : reject(new Error('gis'));
    s.onerror = () => {
      loading = null;
      reject(new Error('gis'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

interface GoogleButtonProps {
  clientId: string;
  onCredential: (credential: string) => void;
  failedText: string;
}

/** Google's own "Sign in with Google" button; the ID token goes to our server to verify. */
export function GoogleButton({ clientId, onCredential, failedText }: GoogleButtonProps) {
  const host = useRef<HTMLDivElement>(null);
  const callback = useRef(onCredential);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    callback.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    loadGis()
      .then((gis) => {
        if (!live || !host.current) return;
        gis.initialize({
          client_id: clientId,
          callback: (r) => r.credential && callback.current(r.credential),
        });
        gis.renderButton(host.current, {
          theme: 'outline',
          size: 'large',
          text: 'signin_with',
          shape: 'rectangular',
          width: 280,
        });
        // Google draws a clickable frame over its button once it loads. If the
        // browser blocks that frame (or the site address is not allowed for
        // this client), the button would look fine but do nothing on click.
        timer = setTimeout(() => {
          const frame = host.current?.querySelector('iframe');
          if (live && (!frame || frame.offsetHeight === 0)) setFailed(true);
        }, 6000);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [clientId]);

  return failed ? (
    <p className="notice" data-tone="error">
      {failedText}
    </p>
  ) : (
    <div ref={host} className="gsi-host" />
  );
}
