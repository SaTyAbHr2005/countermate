import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import { App } from '../../frontend/src/ui/App';
import { routeFor } from '../../frontend/src/ui/router';

function at(path: string) {
  history.replaceState(null, '', path);
  localStorage.clear();
}

describe('routes', () => {
  it('maps paths to pages', () => {
    expect(routeFor('/')).toBe('story');
    expect(routeFor('/app')).toBe('app');
    expect(routeFor('/app/')).toBe('app');
    expect(routeFor('/nope')).toBe('lost');
  });
});

describe('the app', () => {
  it('shows the empty state with ways to add stock', async () => {
    at('/app');
    const { container } = render(<App />);
    expect(
      screen.getByRole('heading', { level: 1, name: 'No stock loaded yet' }),
    ).toBeInTheDocument();
    expect((await axe(container)).violations).toHaveLength(0);
  });

  it('opens the demo shop with money at risk and a sorted board', async () => {
    at('/app?demo=kirana');
    const { container } = render(<App />);
    expect(screen.getByText('Laxmi General Store')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Money at risk this week' }),
    ).toBeInTheDocument();
    const board = screen.getByRole('region', { name: 'Your shelf, sorted' });
    expect(within(board).getByText('Clear now')).toBeInTheDocument();
    expect(
      within(board).getAllByRole('link', { name: 'Send list to supplier' })[0],
    ).toHaveAttribute('href', expect.stringMatching(/^https:\/\/wa\.me\//));
    expect((await axe(container)).violations).toHaveLength(0);
  });

  it('switches the interface to Hindi', async () => {
    at('/app?demo=kirana');
    render(<App />);
    await userEvent.selectOptions(screen.getByLabelText('Language'), 'hi');
    expect(
      screen.getByRole('heading', { level: 1, name: 'इस हफ़्ते दाँव पर पैसा' }),
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('hi');
  });

  it('opens an offer with a message and a poster', async () => {
    at('/app?demo=kirana');
    render(<App />);
    await userEvent.click(screen.getAllByRole('button', { name: 'Make offer' })[0]!);
    expect(await screen.findByRole('link', { name: 'Send on WhatsApp' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^https:\/\/wa\.me\/\?text=/),
    );
    expect(screen.getByRole('button', { name: 'Print poster' })).toBeInTheDocument();
  });

  it('checks a pasted sheet before using it', async () => {
    at('/app');
    render(<App />);
    await userEvent.click(screen.getAllByRole('button', { name: 'Add stock' })[0]!);
    await userEvent.click(screen.getByRole('button', { name: /Paste from Excel/ }));
    await userEvent.type(
      screen.getByLabelText('Paste your cells here'),
      'Item,Qty,Unit,Price{enter}Parle-G,40,pkt,10{enter},5,pkt,10',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Check the list' }));
    expect(screen.getByText(/1 items ready/)).toBeInTheDocument();
    expect(screen.getByText(/Row 3/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Use these items' }));
    expect(screen.getAllByRole('button', { name: 'Parle-G' }).length).toBeGreaterThan(0);
  });
});

describe('not found', () => {
  it('offers a way back to the shop', async () => {
    at('/missing-page');
    const { container } = render(<App />);
    expect(
      screen.getByRole('heading', { name: 'This page fell off the wall.' }),
    ).toBeInTheDocument();
    expect((await axe(container)).violations).toHaveLength(0);
  });
});
