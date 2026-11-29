import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import { App } from '../../frontend/src/ui/App';
import { account, AccountError } from '../../frontend/src/services/accountClient';
import { loadSampleShop } from '../../shared/data/sampleShops';

function respond(routes: Record<string, unknown>) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const key = `${init?.method ?? 'GET'} ${url.split('?')[0]}`;
    if (!(key in routes)) return new Response('{}', { status: 404 });
    const body = routes[key];
    return body instanceof Response ? body : Response.json(body);
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('account client', () => {
  it('passes the server error message through', async () => {
    vi.stubGlobal(
      'fetch',
      respond({
        'GET /api/snapshots': Response.json({ error: 'Please sign in.' }, { status: 401 }),
      }),
    );
    await expect(account.snapshots()).rejects.toThrow(new AccountError('Please sign in.'));
  });

  it('reports a lost connection in plain words', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(account.status()).rejects.toThrow(/No connection/);
  });

  it('sends JSON bodies with the right method', async () => {
    const fetchMock = respond({ 'PATCH /api/promotions': { updated: true } });
    vi.stubGlobal('fetch', fetchMock);
    await account.recordSold('a'.repeat(24), 3);
    const [, init] = fetchMock.mock.calls[0]!;
    expect(init?.method).toBe('PATCH');
    expect(JSON.parse(String(init?.body))).toEqual({ id: 'a'.repeat(24), soldUnits: 3 });
  });
});

describe('sign-in and history in the app', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('offers Google sign-in when accounts are configured', async () => {
    vi.stubGlobal(
      'fetch',
      respond({
        'GET /api/auth': { signedIn: false, googleClientId: 'abc.apps.googleusercontent.com' },
      }),
    );
    history.replaceState(null, '', '/app?demo=kirana');
    render(<App />);
    await userEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    expect(screen.getByRole('heading', { name: 'Keep your shop’s history' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute(
      'href',
      '/privacy.html',
    );
  });

  it('hides sign-in when accounts are off', async () => {
    vi.stubGlobal('fetch', respond({ 'GET /api/auth': { signedIn: false, googleClientId: null } }));
    history.replaceState(null, '', '/app?demo=kirana');
    render(<App />);
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'Sign in' })).not.toBeInTheDocument();
  });

  it('shows the demo shop’s sales trends and offer results', async () => {
    vi.stubGlobal('fetch', respond({ 'GET /api/auth': { signedIn: false, googleClientId: null } }));
    history.replaceState(null, '', '/app?demo=kirana');
    const { container } = render(<App />);
    await userEvent.click(screen.getByRole('button', { name: 'Dashboard' }));
    expect(screen.getByRole('heading', { name: 'Sales, last 14 days' })).toBeInTheDocument();
    expect(screen.getByText(/recovered from 4 offers/)).toBeInTheDocument();
    expect((await axe(container)).violations).toHaveLength(0);
  });

  it('saves only changes the owner makes, never the stock already on the device', async () => {
    const fetchMock = respond({
      'GET /api/auth': { signedIn: true, shop: null },
      'GET /api/snapshots': { snapshots: [] },
      'GET /api/promotions': { promotions: [] },
      'POST /api/snapshots': { saved: '2026-11-29' },
    });
    vi.stubGlobal('fetch', fetchMock);
    localStorage.setItem(
      'cm-shop',
      JSON.stringify({
        shop: { name: 'Anand Stores', locality: 'Main road', language: 'en', defaultLeadDays: 2 },
        items: [
          {
            id: 'x1',
            name: 'Parle-G',
            category: 'grocery',
            qty: 40,
            unit: 'pkt',
            sellPrice: 10,
            soldLast7Days: 14,
          },
          {
            id: 'x2',
            name: 'Old bread',
            category: 'bakery',
            qty: 3,
            unit: 'pkt',
            sellPrice: 40,
            soldLast7Days: 7,
            expiryDate: '2026-01-01',
          },
        ],
      }),
    );
    vi.stubGlobal('confirm', () => true);
    history.replaceState(null, '', '/app');
    render(<App />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/auth', expect.anything()));
    await new Promise((r) => setTimeout(r, 1800));
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);

    await userEvent.click(screen.getAllByRole('button', { name: 'Remove from shelf' })[0]!);
    await waitFor(
      () => expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(true),
      { timeout: 3000 },
    );
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!;
    expect(JSON.parse(String(post[1]?.body)).items.map((i: { name: string }) => i.name)).toEqual([
      'Parle-G',
    ]);
  });

  it('never syncs a demo shop saved on the device', async () => {
    const fetchMock = respond({
      'GET /api/auth': { signedIn: true, shop: null },
      'GET /api/snapshots': { snapshots: [] },
      'GET /api/promotions': { promotions: [] },
    });
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('confirm', () => true);
    // A demo saved on this device, reopened without ?demo, must still count as a demo.
    localStorage.setItem(
      'cm-shop',
      JSON.stringify({ ...loadSampleShop('kirana'), demo: 'kirana' }),
    );
    history.replaceState(null, '', '/app');
    render(<App />);
    await userEvent.click(
      screen.getAllByRole('button', { name: 'Remove from shelf' })[0] ??
        screen.getAllByRole('button', { name: /Make/ })[0]!,
    );
    await new Promise((r) => setTimeout(r, 1800));
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });
});

describe('without signing in', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('keeps a guest’s own stock only for this visit and asks them to sign in for history', async () => {
    vi.stubGlobal(
      'fetch',
      respond({
        'GET /api/auth': { signedIn: false, googleClientId: 'abc.apps.googleusercontent.com' },
      }),
    );
    history.replaceState(null, '', '/app');
    render(<App />);
    await userEvent.click(screen.getAllByRole('button', { name: 'Add stock' })[0]!);
    await userEvent.click(screen.getByRole('button', { name: /Paste from Excel/ }));
    await userEvent.type(
      screen.getByLabelText('Paste your cells here'),
      'Item,Qty,Unit,Price{enter}Tea,4,pkt,10',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Check the list' }));
    await userEvent.click(screen.getByRole('button', { name: 'Use these items' }));

    expect(sessionStorage.getItem('cm-shop')).toContain('Tea');
    expect(localStorage.getItem('cm-shop')).toBeNull();
    expect(await screen.findByText(/kept only until you close this page/)).toBeInTheDocument();

    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'Dashboard' }));
    expect(
      screen.getByRole('heading', { name: 'Sign in to see your sales over time' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Sales turnover' })).not.toBeInTheDocument();
  });

  it('shows the demo shop’s full year of sales', async () => {
    vi.stubGlobal('fetch', respond({ 'GET /api/auth': { signedIn: false, googleClientId: null } }));
    history.replaceState(null, '', '/app?demo=kirana');
    render(<App />);
    await userEvent.click(screen.getByRole('button', { name: 'Dashboard' }));
    await userEvent.click(await screen.findByRole('button', { name: '12 months' }));
    expect(await screen.findByText('Turnover per month')).toBeInTheDocument();
    expect(screen.getByText('Top items by turnover')).toBeInTheDocument();
    expect(screen.getByRole('table')).toHaveTextContent('Nov');
    await userEvent.click(screen.getByRole('button', { name: 'This month' }));
    expect(await screen.findByText('Turnover per day')).toBeInTheDocument();
  });
});
