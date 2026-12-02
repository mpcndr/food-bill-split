import { useEffect, useState, type ReactNode } from 'react';
import { formatMoney, parseNumber } from '@bill/shared';

interface NumFieldProps {
  value: number | null;
  onChange: (v: number | null) => void;
  placeholder?: string;
  className?: string;
  /** Show as money (2 decimals) when not focused. */
  money?: boolean;
  min?: number;
  ariaLabel?: string;
  uncertain?: boolean;
}

/** Text input for numbers: accepts "1,576.00", keeps empty as null (never turns blank into 0). */
export function NumField({ value, onChange, placeholder, className, money, min, ariaLabel, uncertain }: NumFieldProps) {
  const show = (v: number | null) => (v === null ? '' : money ? formatMoney(v) : String(v));
  const [text, setText] = useState(show(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(show(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, focused]);
  const parsed = text.trim() === '' ? null : parseNumber(text);
  const invalid = text.trim() !== '' && (parsed === null || (min !== undefined && parsed < min));
  return (
    <input
      className={['num', className, invalid ? 'invalid' : '', uncertain ? 'uncertain' : ''].filter(Boolean).join(' ')}
      inputMode="decimal"
      value={text}
      placeholder={placeholder}
      aria-label={ariaLabel}
      aria-invalid={invalid || undefined}
      onFocus={(e) => {
        setFocused(true);
        setText(value === null ? '' : String(value));
        requestAnimationFrame(() => e.target.select());
      }}
      onChange={(e) => {
        setText(e.target.value);
        const v = e.target.value.trim() === '' ? null : parseNumber(e.target.value);
        if (e.target.value.trim() === '' || (v !== null && (min === undefined || v >= min))) onChange(v);
      }}
      onBlur={() => setFocused(false)}
    />
  );
}

interface TextFieldProps {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
  uncertain?: boolean;
}

export function TextField({ value, onChange, placeholder, className, ariaLabel, uncertain }: TextFieldProps) {
  return (
    <input
      className={[className, uncertain ? 'uncertain' : ''].filter(Boolean).join(' ')}
      value={value}
      placeholder={placeholder}
      aria-label={ariaLabel ?? placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function Card({ title, actions, children, className }: { title: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className ?? ''}`}>
      <header className="card-head">
        <h2>{title}</h2>
        {actions && <div className="card-actions">{actions}</div>}
      </header>
      {children}
    </section>
  );
}

export function Dialog({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`dialog ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="dialog-head">
          <h2>{title}</h2>
          <button className="icon" onClick={onClose} aria-label="ปิด">✕</button>
        </header>
        <div className="dialog-body">{children}</div>
        {footer && <footer className="dialog-foot">{footer}</footer>}
      </div>
    </div>
  );
}

export function IssueList({ issues }: { issues: { level: string; message: string }[] }) {
  if (!issues.length) return null;
  return (
    <ul className="issues">
      {issues.map((i, idx) => (
        <li key={idx} className={`issue ${i.level}`}>
          {i.level === 'error' ? '⛔' : i.level === 'warning' ? '⚠️' : 'ℹ️'} {i.message}
        </li>
      ))}
    </ul>
  );
}
