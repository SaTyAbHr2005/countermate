import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ClipboardPaste, Download, FileSpreadsheet, ListPlus, Store } from 'lucide-react';
import {
  itemsToCsv,
  MAX_BYTES,
  parseInventoryCsv,
  type IngestResult,
} from '../../../../shared/core/ingest';
import type { Item } from '../../../../shared/core/schema';
import { loadSampleShop, type SampleShopId } from '../../../../shared/data/sampleShops';
import { useT } from '../i18n';
import { MakeList } from './MakeList';

type Step = 'choose' | 'make' | 'upload' | 'paste' | 'demo' | 'check';

interface AddStockProps {
  onItems: (items: Item[]) => void;
  onDemo: (id: SampleShopId) => void;
}

const DEMOS: { id: SampleShopId; name: string; sub: string }[] = [
  { id: 'kirana', name: 'Laxmi General Store', sub: 'Kirana, Sector 14 market' },
  { id: 'bakery', name: 'Sweet Crumb Bakery', sub: 'Bakery, Station Road' },
  { id: 'chemist', name: 'CarePlus Chemist', sub: 'Medical store, Gandhi Chowk' },
];

/** A template built from the demo kirana, so the headings always match the parser. */
function downloadTemplate() {
  const rows = loadSampleShop('kirana').items.slice(0, 5);
  const blob = new Blob([itemsToCsv(rows)], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'countermate-stock-template.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function Way({
  icon,
  title,
  sub,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  sub: string;
  onClick: () => void;
}) {
  return (
    <li>
      <button type="button" className="way" onClick={onClick}>
        {icon}
        <span>
          <strong>{title}</strong>
          <span>{sub}</span>
        </span>
      </button>
    </li>
  );
}

export function AddStock({ onItems, onDemo }: AddStockProps) {
  const t = useT();
  const fileId = useId();
  const pasteId = useId();
  const [step, setStep] = useState<Step>('choose');
  const [pasted, setPasted] = useState('');
  const [result, setResult] = useState<IngestResult | null>(null);
  const [over, setOver] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const firstStep = useRef(true);

  // Each step replaces the controls, so move focus into the new step.
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false;
      return;
    }
    const el = box.current;
    const target =
      el?.querySelector<HTMLElement>('[data-focus]') ??
      el?.querySelectorAll<HTMLElement>('button, input, textarea')[step === 'choose' ? 0 : 1];
    target?.focus();
  }, [step]);

  const check = (text: string) => {
    setResult(parseInventoryCsv(text));
    setStep('check');
  };

  const readFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setResult({
        items: [],
        errors: [],
        warnings: [],
        fatal: 'The file is larger than 1 MB. Split it into smaller sheets.',
      });
      setStep('check');
      return;
    }
    file
      .text()
      .then(check)
      .catch(() => {
        setResult({ items: [], errors: [], warnings: [], fatal: t.readError });
        setStep('check');
      });
  };

  const icon = { size: 28, strokeWidth: 1.75, 'aria-hidden': true } as const;
  const back = (
    <button
      type="button"
      className="btn btn-ghost"
      style={{ justifySelf: 'start' }}
      onClick={() => setStep('choose')}
    >
      {t.back}
    </button>
  );

  if (step === 'make') {
    return (
      <div ref={box} className="step">
        {back}
        <MakeList onItems={(items) => onItems(items)} />
      </div>
    );
  }

  if (step === 'upload') {
    return (
      <div ref={box} className="step">
        {back}
        {/* The label opens the file picker for keyboard and touch; dragging a file onto it is an extra. */}
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
        <label
          htmlFor={fileId}
          className="drop"
          data-over={over}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            readFile(e.dataTransfer.files[0]);
          }}
        >
          <FileSpreadsheet {...icon} />
          <span>{t.dropHere}</span>
          <input
            id={fileId}
            className="sr-only"
            type="file"
            accept=".csv,.tsv,.txt,text/csv,text/plain"
            onChange={(e) => readFile(e.target.files?.[0])}
          />
        </label>
        <button
          type="button"
          className="btn btn-ghost"
          style={{ justifySelf: 'start' }}
          onClick={downloadTemplate}
        >
          <Download size={20} strokeWidth={1.75} aria-hidden="true" />
          {t.wayTemplate}
        </button>
      </div>
    );
  }

  if (step === 'paste') {
    return (
      <div ref={box} className="step">
        {back}
        <div className="field">
          <label htmlFor={pasteId}>{t.pasteLabel}</label>
          <textarea
            id={pasteId}
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            placeholder={'Item\tQty\tUnit\tPrice\tExpiry\nParle-G 100g\t40\tpkt\t10\t12/03/2027'}
          />
        </div>
        <button
          type="button"
          className="btn btn-primary"
          disabled={!pasted.trim()}
          onClick={() => check(pasted)}
        >
          {t.check}
        </button>
      </div>
    );
  }

  if (step === 'demo') {
    return (
      <div ref={box} className="step">
        {back}
        <ul className="ways">
          {DEMOS.map((d) => (
            <Way
              key={d.id}
              icon={<Store {...icon} />}
              title={d.name}
              sub={d.sub}
              onClick={() => onDemo(d.id)}
            />
          ))}
        </ul>
      </div>
    );
  }

  if (step === 'check' && result) {
    const bad = result.errors.length;
    return (
      <div ref={box} className="step">
        {back}
        <div role="status" data-focus tabIndex={-1}>
          {result.fatal ? (
            <p className="notice" data-tone="error">
              {result.fatal}
            </p>
          ) : (
            <p className="notice" data-tone="ok">
              {result.items.length} {t.itemsFound}
              {bad > 0 && `. ${bad} ${t.rowsSkipped}.`}
            </p>
          )}
        </div>
        {(bad > 0 || result.warnings.length > 0) && (
          <ul className="issues">
            {[...result.errors, ...result.warnings].slice(0, 20).map((e) => (
              <li key={`${e.row}-${e.message}`}>
                Row {e.row}: {e.message}
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          className="btn btn-primary"
          disabled={result.items.length === 0}
          onClick={() => onItems(result.items)}
        >
          {t.useItems}
        </button>
      </div>
    );
  }

  return (
    <div ref={box} className="step">
      <p>{t.ways}</p>
      <ul className="ways">
        <Way
          icon={<ListPlus {...icon} />}
          title={t.wayMake}
          sub={t.wayMakeSub}
          onClick={() => setStep('make')}
        />
        <Way
          icon={<FileSpreadsheet {...icon} />}
          title={t.wayUpload}
          sub={t.wayUploadSub}
          onClick={() => setStep('upload')}
        />
        <Way
          icon={<ClipboardPaste {...icon} />}
          title={t.wayPaste}
          sub={t.wayPasteSub}
          onClick={() => setStep('paste')}
        />
        <Way
          icon={<Download {...icon} />}
          title={t.wayTemplate}
          sub={t.wayTemplateSub}
          onClick={downloadTemplate}
        />
        <Way
          icon={<Store {...icon} />}
          title={t.wayDemo}
          sub={t.wayDemoSub}
          onClick={() => setStep('demo')}
        />
      </ul>
    </div>
  );
}
