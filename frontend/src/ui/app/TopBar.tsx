import { ChartLine, Moon, Plus, Store, Sun, UserRound } from 'lucide-react';
import { BrandMark } from '../Brand';
import { UI_LANG_NAMES, UI_LANGS, useLang, useT, type UiLang } from '../i18n';
import { useTheme } from '../prefs';
import { navigate } from '../router';
import type { AccountStatus } from './useAccount';

interface TopBarProps {
  shopName?: string;
  locality?: string;
  account: AccountStatus['kind'];
  hasBoard: boolean;
  onLang: (lang: UiLang) => void;
  onDashboard: () => void;
  onAccount: () => void;
  onShopDetails?: () => void;
  onAddStock: () => void;
}

const icon = { size: 22, strokeWidth: 1.75, 'aria-hidden': true } as const;

/** Shop name, language, dashboard, account, shop details, theme and Add stock. */
export function TopBar(props: TopBarProps) {
  const t = useT();
  const lang = useLang();
  const [theme, toggleTheme] = useTheme();
  const { account } = props;

  return (
    <header className="topbar">
      <div className="topbar-in">
        <a
          className="brand"
          href="/"
          onClick={(e) => {
            e.preventDefault();
            navigate('/');
          }}
        >
          <BrandMark />
          <span className="brand-text">
            <span className="brand-name">{props.shopName ?? 'CounterMate'}</span>
            <span className="brand-sub">{props.locality || 'CounterMate'}</span>
          </span>
        </a>
        <label className="sr-only" htmlFor="ui-lang">
          {t.language}
        </label>
        <select id="ui-lang" value={lang} onChange={(e) => props.onLang(e.target.value as UiLang)}>
          {UI_LANGS.map((l) => (
            <option key={l} value={l}>
              {UI_LANG_NAMES[l]}
            </option>
          ))}
        </select>
        {props.hasBoard && (
          <button type="button" className="btn btn-ghost btn-icon" onClick={props.onDashboard}>
            <ChartLine {...icon} />
            <span className="sr-only">{t.history}</span>
          </button>
        )}
        {account === 'signedOut' && (
          <button type="button" className="btn btn-ghost" onClick={props.onAccount}>
            {t.signIn}
          </button>
        )}
        {account === 'signedIn' && (
          <button type="button" className="btn btn-ghost btn-icon" onClick={props.onAccount}>
            <UserRound {...icon} />
            <span className="sr-only">{t.signOut}</span>
          </button>
        )}
        {props.onShopDetails && (
          <button type="button" className="btn btn-ghost btn-icon" onClick={props.onShopDetails}>
            <Store {...icon} />
            <span className="sr-only">{t.shopDetails}</span>
          </button>
        )}
        <button type="button" className="btn btn-ghost btn-icon" onClick={toggleTheme}>
          {theme === 'dark' ? <Sun {...icon} /> : <Moon {...icon} />}
          <span className="sr-only">{theme === 'dark' ? t.toLight : t.toDark}</span>
        </button>
        <button type="button" className="btn btn-primary desk-only" onClick={props.onAddStock}>
          <Plus size={20} strokeWidth={2} aria-hidden="true" />
          {t.addStock}
        </button>
      </div>
    </header>
  );
}
