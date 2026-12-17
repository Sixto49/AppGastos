import React, { useEffect, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { roundCurrency } from '../utils/formatters';

interface BufferedTextInputProps {
  id?: string;
  value: string;
  onCommit: (nextValue: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  maxLength?: number;
  className?: string;
  containerClassName?: string;
  confirmLabel?: string;
  showTextLabel?: boolean;
}

export const BufferedTextInput = React.memo(function BufferedTextInput({
  id,
  value,
  onCommit,
  placeholder,
  ariaLabel,
  maxLength = 120,
  className = '',
  containerClassName = '',
  confirmLabel = 'Listo',
  showTextLabel = false,
}: BufferedTextInputProps) {
  const [localValue, setLocalValue] = useState(value);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const skipNextBlurRef = useRef(false);

  useEffect(() => {
    setLocalValue(value);
  }, [value]);

  const isDirty = localValue !== value;

  const commitChange = () => {
    if (!isDirty) return;
    onCommit(localValue);
  };

  const revertChange = (keepFocus: boolean) => {
    setLocalValue(value);
    if (!keepFocus) {
      skipNextBlurRef.current = true;
      inputRef.current?.blur();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      skipNextBlurRef.current = true;
      commitChange();
      inputRef.current?.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      // Revert smoothly to last committed value while preserving focus
      revertChange(true);
    }
  };

  const handleBlur = () => {
    if (skipNextBlurRef.current) {
      skipNextBlurRef.current = false;
      return;
    }
    commitChange();
  };

  return (
    <div className={`flex items-center gap-1.5 min-w-0 ${containerClassName}`}>
      <input
        ref={inputRef}
        id={id}
        type="text"
        maxLength={maxLength}
        value={localValue}
        onChange={(e) => setLocalValue(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={`min-w-0 flex-1 ${className}`}
      />

      {isDirty && (
        <div className="inline-flex items-center gap-1 shrink-0">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              skipNextBlurRef.current = true;
              commitChange();
              inputRef.current?.blur();
            }}
            title="Confirmar cambio (Enter)"
            aria-label="Confirmar cambio"
            className={`inline-flex items-center justify-center gap-1 rounded-md theme-btn-primary transition-opacity ${
              showTextLabel ? 'px-2.5 py-1.5 text-xs font-semibold' : 'w-7 h-7'
            }`}
          >
            <Check className="w-3.5 h-3.5 shrink-0" />
            {showTextLabel && <span>{confirmLabel}</span>}
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => revertChange(false)}
            title="Cancelar edición (Esc)"
            aria-label="Cancelar edición"
            className="inline-flex items-center justify-center w-7 h-7 rounded-md theme-btn-outline theme-text-secondary hover:text-[var(--negative-color)] transition-colors"
          >
            <X className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      )}
    </div>
  );
});

interface BufferedAmountInputProps {
  value: number;
  symbol: string;
  ariaLabel: string;
  onCommit: (nextValue: number) => void;
}

function parseRawAmount(raw: string): number {
  const cleaned = raw.replace(/,/g, '.').replace(/[^0-9.]/g, '');
  if (!cleaned) return 0;
  const parsed = parseFloat(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return roundCurrency(parsed);
}

function formatAmountForEdit(val: number): string {
  return val === 0 ? '' : String(val);
}

function formatAmountForDisplay(val: number): string {
  if (val === 0) return '0.00';
  return val.toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export const BufferedAmountInput = React.memo(function BufferedAmountInput({
  value,
  symbol,
  ariaLabel,
  onCommit,
}: BufferedAmountInputProps) {
  const [focused, setFocused] = useState(false);
  const [rawText, setRawText] = useState(() => formatAmountForEdit(value));
  const inputRef = useRef<HTMLInputElement | null>(null);
  const skipNextBlurRef = useRef(false);

  useEffect(() => {
    if (!focused) {
      setRawText(formatAmountForEdit(value));
    }
  }, [value, focused]);

  const parsedCandidate = parseRawAmount(rawText);
  const isDirty = focused && parsedCandidate !== roundCurrency(value);

  const commitChange = () => {
    const next = parseRawAmount(rawText);
    if (next !== roundCurrency(value)) {
      onCommit(next);
    }
    setRawText(formatAmountForEdit(next));
  };

  const revertChange = (keepFocus: boolean) => {
    setRawText(formatAmountForEdit(value));
    if (!keepFocus) {
      skipNextBlurRef.current = true;
      setFocused(false);
      inputRef.current?.blur();
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setFocused(true);
    setRawText(formatAmountForEdit(value));
    requestAnimationFrame(() => e.target.select());
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      skipNextBlurRef.current = true;
      commitChange();
      setFocused(false);
      inputRef.current?.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      // Revert smoothly to last committed amount without losing focus
      revertChange(true);
    }
  };

  const handleBlur = () => {
    setFocused(false);
    if (skipNextBlurRef.current) {
      skipNextBlurRef.current = false;
      return;
    }
    commitChange();
  };

  const displayValue = focused ? rawText : formatAmountForDisplay(value);

  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <div className="relative flex items-center w-32 sm:w-40 shrink-0">
        <span className="absolute left-3 text-xs font-medium theme-text-secondary pointer-events-none select-none">
          {symbol}
        </span>
        <input
          ref={inputRef}
          type="text"
          inputMode="decimal"
          aria-label={ariaLabel}
          value={displayValue}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          onChange={(e) => setRawText(e.target.value)}
          placeholder="0.00"
          className="w-full pl-7 pr-3 py-2 text-right text-sm numeric-tabular rounded-lg theme-input"
        />
      </div>

      {isDirty && (
        <div className="inline-flex items-center gap-1 shrink-0">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              skipNextBlurRef.current = true;
              commitChange();
              setFocused(false);
              inputRef.current?.blur();
            }}
            title="Confirmar monto (Enter)"
            aria-label="Confirmar monto"
            className="inline-flex items-center justify-center w-7 h-7 rounded-md theme-btn-primary"
          >
            <Check className="w-3.5 h-3.5 shrink-0" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => revertChange(false)}
            title="Cancelar cambio (Esc)"
            aria-label="Cancelar cambio"
            className="inline-flex items-center justify-center w-7 h-7 rounded-md theme-btn-outline theme-text-secondary hover:text-[var(--negative-color)] transition-colors"
          >
            <X className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      )}
    </div>
  );
});
