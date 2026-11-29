import { takeGoogleReturn } from '../../frontend/src/services/googleRedirect';

function arrive(hash: string, saved?: { state: string; nonce: string }) {
  sessionStorage.clear();
  if (saved) sessionStorage.setItem('cm-oauth', JSON.stringify(saved));
  history.replaceState(null, '', `/app${hash}`);
}

describe('returning from Google sign-in', () => {
  it('ignores a normal visit', () => {
    arrive('');
    expect(takeGoogleReturn()).toBeNull();
  });

  it('hands over the token and nonce when the state matches, then clears the address bar', () => {
    arrive('#id_token=tok.en.value&state=s1', { state: 's1', nonce: 'n1' });
    expect(takeGoogleReturn()).toEqual({
      kind: 'credential',
      credential: 'tok.en.value',
      nonce: 'n1',
    });
    expect(location.hash).toBe('');
    expect(sessionStorage.getItem('cm-oauth')).toBeNull();
  });

  it('refuses a return this browser did not start', () => {
    arrive('#id_token=tok.en.value&state=forged', { state: 's1', nonce: 'n1' });
    expect(takeGoogleReturn()).toMatchObject({ kind: 'error' });
    arrive('#id_token=tok.en.value&state=s1');
    expect(takeGoogleReturn()).toMatchObject({ kind: 'error' });
  });

  it('reports a cancelled sign-in plainly', () => {
    arrive('#error=access_denied&state=s1', { state: 's1', nonce: 'n1' });
    expect(takeGoogleReturn()).toEqual({ kind: 'error', message: 'Sign-in was cancelled.' });
  });
});
