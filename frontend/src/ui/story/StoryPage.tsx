import { useEffect, useId, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { ArrowRight, FileSpreadsheet } from 'lucide-react';
import '@fontsource/kalam/latin-400.css';
import '@fontsource/kalam/devanagari-400.css';
import { todayIso } from '../../../../shared/core/dates';
import { parseInventoryCsv, MAX_BYTES } from '../../../../shared/core/ingest';
import { buildPromoOffers } from '../../../../shared/core/offers';
import { templateFor, type PromoOffer } from '../../../../shared/core/promo';
import type { Lang } from '../../../../shared/core/schema';
import { rupees } from '../../../../shared/core/templates';
import { summarize, triageAll, type TriageResult } from '../../../../shared/core/triage';
import { loadSampleShop } from '../../../../shared/data/sampleShops';
import { BrandMark } from '../Brand';
import { BLANK_SHOP, readSavedShop, storeShop } from '../app/useShop';
import { navigate } from '../router';
import type { Bill, HandbillScene } from './handbills';
import './story.css';

gsap.registerPlugin(ScrollTrigger);

const REPO = 'https://github.com/SaTyAbHr2005/countermate';

/** The demo kirana, triaged exactly as the app does it, so every figure here is real. */
function useDemo() {
  return useMemo(() => {
    const { shop, items } = loadSampleShop('kirana');
    const results = triageAll(items, { today: todayIso(), defaultLeadDays: shop.defaultLeadDays });
    const offers = buildPromoOffers(results);
    const by = (lane: TriageResult['lane']) => results.find((r) => r.lane === lane);
    const clearance = offers.find((o) => o.kind === 'clearance') as Extract<
      PromoOffer,
      { kind: 'clearance' }
    >;
    const bundle = offers.find((o) => o.kind === 'bundle');
    return {
      shop,
      items,
      summary: summarize(results),
      clear: by('clear'),
      dead: by('dead'),
      reorder: by('reorder'),
      clearance,
      bundle,
    };
  }, []);
}

const prefersReduced = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const REGISTER = [
  { hand: 'Britannia bread — 18 pkt — exp kal', lane: 'clear' },
  { hand: 'Paneer 200g — 10 — 2 din', lane: 'clear' },
  { hand: 'Maggi 70g — 6 pkt @14', lane: 'reorder' },
  { hand: 'Hair oil 200ml — 9 — nahi bika', lane: 'dead' },
  { hand: 'Toor dal 1kg — 40 kg', lane: 'overstock' },
  { hand: 'Parle-G — 60 pkt', lane: 'healthy' },
];

const STOCK: Record<string, string> = {
  clear: '#F6D44B',
  reorder: '#A7DDBF',
  dead: '#F4AFC0',
  overstock: '#E2D3AE',
  healthy: '#FFFFFF',
};

const PRESS_LANGS: { lang: Lang; label: string }[] = [
  { lang: 'en', label: 'English' },
  { lang: 'hi', label: 'हिन्दी' },
  { lang: 'hi-Latn', label: 'Hinglish' },
];

function DropSheet() {
  const id = useId();
  const [error, setError] = useState('');
  const [over, setOver] = useState(false);

  const take = (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_BYTES)
      return setError('That file is over 1 MB. Split it into smaller sheets.');
    file
      .text()
      .then((text) => {
        const res = parseInventoryCsv(text);
        if (res.fatal || res.items.length === 0) {
          setError(res.fatal ?? 'No usable rows found. Check the headings and try again.');
          return;
        }
        // Keep an existing shop profile; only the stock list is replaced.
        if (readSavedShop() && !confirm('This replaces your current stock list. Continue?')) return;
        const shop = readSavedShop() ?? BLANK_SHOP;
        // Kept for this visit; the app keeps it longer once the owner signs in.
        if (!storeShop(JSON.stringify({ shop, items: res.items }), false)) {
          setError('This browser is not saving data (private mode?). Open the demo shop instead.');
          return;
        }
        navigate('/app');
      })
      .catch(() => setError('That file could not be read. Save it as CSV and try again.'));
  };

  return (
    <div className="s-drop-wrap">
      {/* The label opens the file picker for keyboard and touch; dragging a file onto it is an extra. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <label
        htmlFor={id}
        className="s-drop"
        data-over={over}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          take(e.dataTransfer.files[0]);
        }}
      >
        <FileSpreadsheet size={22} strokeWidth={1.75} aria-hidden="true" />
        Drop your stock sheet here
        <input
          id={id}
          className="sr-only"
          type="file"
          accept=".csv,.tsv,.txt,text/csv,text/plain"
          onChange={(e) => take(e.target.files?.[0])}
        />
      </label>
      <p className="s-drop-error" role="alert">
        {error}
      </p>
    </div>
  );
}

function OpenDemo({ light = false }: { light?: boolean }) {
  return (
    <a
      className={`btn ${light ? 's-btn-paper' : 's-btn-canary'}`}
      href="/app?demo=kirana"
      onClick={(e) => {
        e.preventDefault();
        navigate('/app?demo=kirana');
      }}
    >
      Open the demo shop
      <ArrowRight size={20} strokeWidth={2} aria-hidden="true" />
    </a>
  );
}

export default function StoryPage() {
  const demo = useDemo();
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [pressLang, setPressLang] = useState<Lang>('hi-Latn');
  const [typed, setTyped] = useState({ key: '', n: 0 });
  const pressText = demo.clearance
    ? templateFor(demo.clearance, { shop: demo.shop, language: pressLang })
    : '';

  // Typewriter for the WhatsApp bubble; instant for reduced motion.
  const reduced = prefersReduced();
  useEffect(() => {
    if (reduced) return;
    let n = 0;
    const total = Array.from(pressText).length;
    const id = setInterval(() => {
      n += 2;
      setTyped({ key: pressText, n });
      if (n >= total) clearInterval(id);
    }, 24);
    return () => clearInterval(id);
  }, [pressText, reduced]);
  const typedText = reduced
    ? pressText
    : Array.from(pressText)
        .slice(0, typed.key === pressText ? typed.n : 0)
        .join('');

  // 3D handbills, loaded after first paint so the headline is never blocked.
  useEffect(() => {
    let scene: HandbillScene | null = null;
    let trigger: ScrollTrigger | null = null;
    let cancelled = false;
    const still = prefersReduced();
    // Five handbills printed from the demo shop's real triage.
    const c = demo.clearance;
    const bills: Bill[] = [
      {
        paper: '#B3CFEA',
        label: 'Send back',
        item: 'Near-expiry medicine',
        figure: 'Return',
        note: 'Never advertised, back to the supplier',
      },
      {
        paper: '#A7DDBF',
        label: 'Reorder',
        item: demo.reorder?.item.name ?? 'Maggi Noodles',
        figure: `${demo.reorder?.reorderQty ?? 0} ${demo.reorder?.item.unit ?? ''}`.trim(),
        note: 'Runs out before the next delivery',
      },
      {
        paper: '#F4AFC0',
        label: 'Bundle offer',
        item:
          demo.bundle?.kind === 'bundle'
            ? `${demo.bundle.slowName} + ${demo.bundle.partnerName}`
            : (demo.dead?.item.name ?? 'Slow seller'),
        figure: demo.bundle?.kind === 'bundle' ? rupees(demo.bundle.bundlePrice) : '₹0',
        note: 'Not selling? Pair it with a fast seller',
      },
      {
        paper: '#F4F5F1',
        label: 'Money at risk',
        item: demo.shop.name,
        figure: rupees(Math.round(demo.summary.moneyAtRisk)),
        note: 'This week, before it is lost',
      },
      {
        paper: '#F6D44B',
        label: 'Clear now',
        item: c?.itemName ?? 'Brown Bread',
        figure: c ? rupees(c.offerPrice) : '₹0',
        note: c ? `was ${rupees(c.mrp)} · ${c.unitsLeft} left` : '',
      },
    ];
    const start = () =>
      import('./handbills').then(async ({ mountHandbills }) => {
        if (cancelled || !stage.current) return;
        const mounted = await mountHandbills(stage.current, still, bills);
        if (cancelled) {
          mounted?.dispose();
          return;
        }
        scene = mounted;
        if (scene && stage.current) stage.current.dataset.live = 'true';
        trigger = ScrollTrigger.create({
          trigger: '.s-hero',
          start: 'top top',
          end: 'bottom top',
          scrub: true,
          onUpdate: (st) => scene?.setProgress(st.progress),
        });
      });
    const idle =
      'requestIdleCallback' in window ? requestIdleCallback(start) : setTimeout(start, 200);
    return () => {
      cancelled = true;
      if ('cancelIdleCallback' in window && typeof idle === 'number') cancelIdleCallback(idle);
      trigger?.kill();
      scene?.dispose();
    };
  }, [demo]);

  // Scroll story: Lenis smooth scroll driving GSAP ScrollTrigger timelines.
  useEffect(() => {
    if (prefersReduced()) return;
    const lenis = new Lenis({ lerp: 0.1 });
    lenis.on('scroll', ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const ctx = gsap.context(() => {
      // Hero: each word is stamped in with a slight press squash.
      gsap.from('.s-hero .w', {
        yPercent: -60,
        scaleY: 1.25,
        opacity: 0,
        duration: 0.5,
        ease: 'back.out(1.4)',
        stagger: 0.08,
      });

      // The morning count: handwriting -> typed rows -> coloured slips.
      const count = gsap.timeline({
        scrollTrigger: {
          trigger: '.s-count',
          start: 'top top',
          end: '+=220%',
          scrub: 0.6,
          pin: true,
        },
      });
      count
        .to('.s-step-1', { opacity: 0.25, duration: 0.3 })
        .fromTo('.s-step-2', { opacity: 0.25 }, { opacity: 1, duration: 0.3 }, '<')
        .to('.s-hand', { opacity: 0, filter: 'blur(4px)', stagger: 0.05, duration: 0.4 }, '<')
        .fromTo(
          '.s-typed',
          { opacity: 0, x: -12 },
          { opacity: 1, x: 0, stagger: 0.05, duration: 0.4 },
          '<0.1',
        )
        .to('.s-step-2', { opacity: 0.25, duration: 0.3 })
        .fromTo('.s-step-3', { opacity: 0.25 }, { opacity: 1, duration: 0.3 }, '<')
        .to('.s-register', { rotateX: 0, rotateZ: 0, duration: 0.5 }, '<')
        .fromTo(
          '.s-row',
          { backgroundColor: 'rgba(255,255,255,0)' },
          {
            backgroundColor: (_i, el) => (el as HTMLElement).dataset.stock ?? '#fff',
            duration: 0.4,
            stagger: 0.06,
          },
          '<',
        )
        .to(
          '.s-row',
          {
            x: (i) => (i % 2 ? 10 : -10),
            rotateZ: (i) => (i % 2 ? 1.2 : -1.2),
            duration: 0.4,
            stagger: 0.05,
          },
          '<0.1',
        );

      // Five problems: a pinned horizontal run of handbills.
      const track = document.querySelector<HTMLElement>('.s-track');
      if (track) {
        gsap.to(track, {
          x: () => -(track.scrollWidth - innerWidth + 32),
          ease: 'none',
          scrollTrigger: {
            trigger: '.s-problems',
            start: 'top top',
            end: () => `+=${track.scrollWidth - innerWidth}`,
            scrub: 0.5,
            pin: true,
            invalidateOnRefresh: true,
          },
        });
      }

      // Money at risk: odometer roll when it scrolls into view.
      const odo = document.querySelector<HTMLElement>('.s-odo-num');
      if (odo) {
        const target = Number(odo.dataset.value ?? 0);
        const n = { v: 0 };
        gsap.to(n, {
          v: target,
          duration: 1.4,
          ease: 'power3.out',
          scrollTrigger: { trigger: '.s-money', start: 'top 70%' },
          onUpdate: () => {
            odo.textContent = rupees(Math.round(n.v));
          },
        });
      }

      // Stamped rules land one by one.
      gsap.from('.s-stamp', {
        scale: 1.4,
        rotate: -8,
        opacity: 0,
        duration: 0.45,
        ease: 'back.out(1.4)',
        stagger: 0.15,
        scrollTrigger: { trigger: '.s-rules', start: 'top 70%' },
      });

      // Close: the headline widens like wood type as it arrives.
      gsap.fromTo(
        '.s-close h2',
        { fontStretch: '75%' },
        {
          fontStretch: '125%',
          ease: 'none',
          scrollTrigger: {
            trigger: '.s-close',
            start: 'top bottom',
            end: 'center center',
            scrub: true,
          },
        },
      );
    }, root);

    // Pins are measured before the handwriting font arrives; measure again after.
    let live = true;
    void document.fonts?.ready.then(() => live && ScrollTrigger.refresh());

    return () => {
      live = false;
      ctx.revert();
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, []);

  const c = demo.clearance;
  return (
    <div className="story" ref={root}>
      <a className="skip" href="#story-main">
        Skip to content
      </a>
      <header className="s-nav">
        <a className="brand" href="/" aria-label="CounterMate home">
          <BrandMark />
          <span className="brand-name">CounterMate</span>
        </a>
        <a
          className="btn s-btn-ghost"
          href="/app"
          onClick={(e) => {
            e.preventDefault();
            navigate('/app');
          }}
        >
          Open the app
        </a>
      </header>

      <main id="story-main" tabIndex={-1}>
        <section className="s-hero" aria-labelledby="hero-h">
          <div className="s-stage" ref={stage} aria-hidden="true">
            <div className="s-static">
              <span />
              <span />
              <span />
            </div>
          </div>
          <div className="s-hero-copy">
            <h1 id="hero-h" className="s-display">
              <span className="w">Your</span> <span className="w">shelf,</span>{' '}
              <span className="w">sorted.</span> <span className="w">Your</span>{' '}
              <span className="w">offers,</span> <span className="w s-red">printed.</span>
            </h1>
            <p className="s-lead">
              CounterMate reads the stock list you already keep and tells you what to clear, what to
              reorder and who to tell. Then it prints the WhatsApp offer and the shelf poster.
            </p>
            <div className="s-cta">
              <OpenDemo />
              <DropSheet />
            </div>
          </div>
        </section>

        <section className="s-count" aria-labelledby="count-h">
          <h2 id="count-h" className="sr-only">
            How a register becomes a sorted shelf
          </h2>
          <div className="s-count-in">
            <div className="s-register-wrap">
              <ol className="s-register">
                {REGISTER.map((r) => (
                  <li
                    key={r.hand}
                    className="s-row"
                    data-stock={STOCK[r.lane]}
                    style={reduced ? { backgroundColor: STOCK[r.lane] } : undefined}
                  >
                    <span className="s-hand">{r.hand}</span>
                    <span className="s-typed" aria-hidden="true">
                      {r.hand.replace(/—/g, '·')}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
            <ol className="s-steps">
              <li className="s-step-1">You write it down.</li>
              <li className="s-step-2">We read it.</li>
              <li className="s-step-3">We sort it.</li>
            </ol>
          </div>
        </section>

        <section className="s-problems" aria-labelledby="problems-h">
          <h2 id="problems-h" className="s-h2 s-problems-h">
            Five problems a corner shop knows. Five fixes.
          </h2>
          <div className="s-track">
            <article className="s-bill" style={{ background: '#F6D44B' }}>
              <h3>Stock expires on the shelf</h3>
              <p>
                {demo.clear?.item.name}: <span className="s-mark">{demo.clear?.reason}</span>
              </p>
              {c && (
                <p className="s-bill-fig">
                  {rupees(c.offerPrice)} <s>{rupees(c.mrp)}</s>
                </p>
              )}
              <p className="s-bill-note">
                Discounted only on the units that won’t sell in time, never below cost.
              </p>
            </article>
            <article className="s-bill" style={{ background: '#F4AFC0' }}>
              <h3>Money stuck in dead stock</h3>
              <p>
                {demo.dead?.item.name}: <span className="s-mark">{demo.dead?.reason}</span>
              </p>
              {demo.bundle?.kind === 'bundle' && (
                <p className="s-bill-fig">
                  + {demo.bundle.partnerName}: {rupees(demo.bundle.bundlePrice)}
                </p>
              )}
              <p className="s-bill-note">Paired with something that sells, as a bundle.</p>
            </article>
            <article className="s-bill" style={{ background: '#A7DDBF' }}>
              <h3>Fast sellers run out</h3>
              <p>
                {demo.reorder?.item.name}: <span className="s-mark">{demo.reorder?.reason}</span>
              </p>
              <p className="s-bill-fig">
                {demo.reorder?.reorderQty} {demo.reorder?.item.unit}
              </p>
              <p className="s-bill-note">One tap sends the list to the supplier on WhatsApp.</p>
            </article>
            <article className="s-bill" style={{ background: '#B3CFEA' }}>
              <h3>No time to market</h3>
              <p>
                <span className="s-mark">The offer message is written for you</span>, in English,
                Hindi, Hinglish or five more Indian languages.
              </p>
              <p className="s-bill-note">
                Send it to your customers’ group, or print the poster with a QR code.
              </p>
            </article>
            <article className="s-bill" style={{ background: '#E2D3AE' }}>
              <h3>Records on paper</h3>
              <p>
                <span className="s-mark">Upload, paste or download our template.</span> Day-first
                dates, rupee signs and 60 ways of naming a column all just work.
              </p>
              <p className="s-bill-note">
                Rows with problems are listed by row number, never silently dropped.
              </p>
            </article>
          </div>
        </section>

        <section className="s-press" aria-labelledby="press-h">
          <div className="s-press-in">
            <div>
              <h2 id="press-h" className="s-h2">
                The message and the poster, printed together.
              </h2>
              <div className="chips s-langs" role="group" aria-label="Message language">
                {PRESS_LANGS.map((l) => (
                  <button
                    key={l.lang}
                    type="button"
                    className="chip"
                    aria-pressed={l.lang === pressLang}
                    onClick={() => setPressLang(l.lang)}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
              <p className="s-bubble">
                <span aria-hidden="true">{typedText}</span>
                <span className="sr-only">{pressText}</span>
              </p>
            </div>
            {c && (
              <div className="poster s-poster" aria-label="Example shelf poster">
                <p className="poster-shop">
                  {demo.shop.name}, {demo.shop.locality}
                </p>
                <p className="poster-item">{c.itemName}</p>
                <p className="poster-price">{rupees(c.offerPrice)}</p>
                <p className="poster-was">
                  was <s>{rupees(c.mrp)}</s>
                </p>
                <p className="poster-scan">Scan to keep one aside on WhatsApp</p>
              </div>
            )}
          </div>
        </section>

        <section className="s-money" aria-labelledby="money-h">
          <h2 id="money-h" className="s-money-h">
            <span className="s-odo-num" data-value={Math.round(demo.summary.moneyAtRisk)}>
              {rupees(Math.round(demo.summary.moneyAtRisk))}
            </span>{' '}
            at risk at {demo.shop.name} this week.
          </h2>
          <p className="s-lead">
            Clear {demo.summary.counts.clear} items before they expire, move{' '}
            {demo.summary.counts.dead} that aren’t selling, and reorder{' '}
            {demo.summary.counts.reorder} before they run out.
          </p>
        </section>

        <section className="s-rules" aria-labelledby="rules-h">
          <h2 id="rules-h" className="s-h2">
            How the numbers are decided
          </h2>
          <ul className="s-stamps">
            <li className="s-stamp">Discounts only what won’t sell in time</li>
            <li className="s-stamp">Never below cost</li>
            <li className="s-stamp">Medicines are never advertised</li>
          </ul>
          <p className="s-lead">
            The rules set the prices. AI only writes the words, and every message is checked against
            the price before you see it.
          </p>
        </section>

        <section className="s-close" aria-labelledby="close-h">
          <h2 id="close-h">Start with today’s stock.</h2>
          <div className="s-cta">
            <OpenDemo light />
            <DropSheet />
          </div>
        </section>
      </main>

      <footer className="s-foot">
        <span>CounterMate</span>
        <a href={`${REPO}/blob/main/SECURITY.md`}>Security</a>
        <a href={`${REPO}/blob/main/docs/ARCHITECTURE.md`}>Architecture</a>
        <a href="/privacy.html">Privacy</a>
        <a href={REPO}>Source code</a>
      </footer>
    </div>
  );
}
