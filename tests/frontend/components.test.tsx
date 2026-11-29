import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import { todayIso } from '../../shared/core/dates';
import { summarize, triageAll } from '../../shared/core/triage';
import { loadSampleShop } from '../../shared/data/sampleShops';
import { AccountSheet } from '../../frontend/src/ui/app/AccountSheet';
import { Board, Today } from '../../frontend/src/ui/app/Board';
import { reasonFor } from '../../frontend/src/ui/app/reasons';
import { Sheet } from '../../frontend/src/ui/app/Sheet';
import { TopBar } from '../../frontend/src/ui/app/TopBar';
import { useToast } from '../../frontend/src/ui/app/useToast';

const { shop, items } = loadSampleShop('kirana');
const results = triageAll(items, { today: todayIso(), defaultLeadDays: shop.defaultLeadDays });
const summary = summarize(results);
const slip = (r: (typeof results)[number]) => <span>{r.item.name}</span>;

afterEach(() => vi.unstubAllGlobals());

describe('Today and Board', () => {
  it('shows money at risk, the top actions and one section per non-empty lane', async () => {
    const onClear = vi.fn();
    const { container } = render(
      <main>
        <Today summary={summary} renderSlip={slip} />
        <Board
          shop={shop}
          results={results}
          summary={summary}
          renderSlip={slip}
          onClear={onClear}
          onAddSupplier={vi.fn()}
          onOrderSent={vi.fn()}
        />
      </main>,
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'Money at risk this week' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(summary.topActions[0]!.item.name).length).toBeGreaterThan(0);
    expect(screen.getByText('Clear now')).toBeInTheDocument();
    // The demo shop has no supplier number yet, so the board offers to add one.
    expect(screen.getByRole('button', { name: 'Add supplier’s number' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear and start over' }));
    expect(onClear).toHaveBeenCalledOnce();
    expect((await axe(container)).violations).toHaveLength(0);
  });
});

describe('TopBar', () => {
  it('shows only the controls that apply and reports clicks', async () => {
    const onAccount = vi.fn();
    const onDashboard = vi.fn();
    const props = {
      shopName: 'Laxmi General Store',
      locality: 'Sector 14',
      hasBoard: true,
      onLang: vi.fn(),
      onDashboard,
      onAccount,
      onAddStock: vi.fn(),
    };
    const { rerender } = render(<TopBar {...props} account="signedOut" />);
    expect(screen.queryByRole('button', { name: 'Shop details' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await userEvent.click(screen.getByRole('button', { name: 'Dashboard' }));
    expect(onAccount).toHaveBeenCalledOnce();
    expect(onDashboard).toHaveBeenCalledOnce();

    rerender(<TopBar {...props} account="off" hasBoard={false} />);
    expect(screen.queryByRole('button', { name: 'Sign in' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Dashboard' })).not.toBeInTheDocument();
  });
});

describe('AccountSheet', () => {
  const signedIn = { kind: 'signedIn' as const, shop: null };

  it('deletes shop data only after the owner confirms', async () => {
    const onDelete = vi.fn();
    vi.stubGlobal('confirm', vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true));
    render(
      <AccountSheet
        status={signedIn}
        error=""
        isDemo={false}
        onSignOut={vi.fn()}
        onDelete={onDelete}
      />,
    );
    const del = screen.getByRole('button', { name: 'Delete my shop data' });
    await userEvent.click(del);
    expect(onDelete).not.toHaveBeenCalled();
    await userEvent.click(del);
    expect(onDelete).toHaveBeenCalledOnce();
  });

  it('shows the sign-in error to a signed-out visitor', () => {
    render(
      <AccountSheet
        status={{ kind: 'signedOut', clientId: 'abc' }}
        error="Sign-in could not be verified."
        isDemo={false}
        onSignOut={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Sign-in could not be verified.');
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeInTheDocument();
  });
});

describe('useToast', () => {
  it('shows a message and clears it after the timeout', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useToast(1000));
    act(() => result.current[1]('Saved'));
    expect(result.current[0]).toBe('Saved');
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current[0]).toBe('');
    vi.useRealTimers();
  });
});

describe('Sheet', () => {
  it('names each stacked sheet by its own title', () => {
    render(
      <>
        <Sheet open onClose={vi.fn()} title="Dashboard">
          <p>Sales</p>
        </Sheet>
        <Sheet open onClose={vi.fn()} title="Sign in">
          <p>Google</p>
        </Sheet>
      </>,
    );
    const [first, second] = document.querySelectorAll('dialog');
    const label = (d: Element | undefined) =>
      document.getElementById(d!.getAttribute('aria-labelledby')!)?.textContent;
    expect(label(first)).toBe('Dashboard');
    expect(label(second)).toBe('Sign in');
  });
});

describe('reasonFor', () => {
  it('tells a Hindi reader when less than a day of stock is left', () => {
    const low = results.find((r) => r.lane === 'reorder' && (r.daysOfCover ?? 0) < 1)!;
    expect(reasonFor(low, 'hi')).toMatch(/^एक दिन से भी कम/);
    expect(reasonFor(low, 'en')).toBe(low.reason);
  });
});
