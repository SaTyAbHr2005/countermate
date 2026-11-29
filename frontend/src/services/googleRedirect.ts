/**
 * Google sign-in by redirect (OpenID Connect, id_token response). No iframe
 * or popup is involved, so it works in browsers that block third-party frames
 * and cookies. `state` guards the return against forged links; `nonce` is
 * checked by the server against the one inside Google's signed token.
 */
const KEY = 'cm-oauth';
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/** Where Google sends the owner back; must be listed under Authorized redirect URIs. */
export const redirectUri = () => `${location.origin}/app`;

export function startGoogleSignIn(clientId: string) {
  const state = randomToken();
  const nonce = randomToken();
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ state, nonce }));
  } catch {
    /* without storage the return cannot be checked, and sign-in will refuse it */
  }
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri(),
    response_type: 'id_token',
    scope: 'openid profile',
    prompt: 'select_account',
    state,
    nonce,
  });
  location.assign(`${AUTH_URL}?${params}`);
}

export type GoogleReturn =
  { kind: 'credential'; credential: string; nonce: string } | { kind: 'error'; message: string };

/**
 * Reads Google's reply from the address bar once, then removes it so the token
 * never stays in history or gets shared by copying the link.
 */
export function takeGoogleReturn(): GoogleReturn | null {
  const hash = new URLSearchParams(location.hash.slice(1));
  if (!hash.has('id_token') && !hash.has('error')) return null;
  history.replaceState(null, '', location.pathname + location.search);

  let saved: { state?: string; nonce?: string } = {};
  try {
    saved = JSON.parse(sessionStorage.getItem(KEY) ?? '{}');
    sessionStorage.removeItem(KEY);
  } catch {
    /* treated as a mismatch below */
  }

  if (hash.has('error')) {
    return hash.get('error') === 'access_denied'
      ? { kind: 'error', message: 'Sign-in was cancelled.' }
      : { kind: 'error', message: 'Google could not sign you in. Try again.' };
  }
  const credential = hash.get('id_token');
  if (!credential || !saved.state || !saved.nonce || hash.get('state') !== saved.state) {
    return { kind: 'error', message: 'That sign-in link was not started here. Try again.' };
  }
  return { kind: 'credential', credential, nonce: saved.nonce };
}
