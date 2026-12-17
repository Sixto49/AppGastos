import React, { useCallback, useMemo } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  Eraser,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import type {
  AppConfig,
  CalculatorDraft,
  ExpenseItem,
  IncomeItem,
} from '../types/models';
import { generateId } from '../utils/crypto';
import {
  formatCurrency,
  getDefaultPeriodName,
  roundCurrency,
} from '../utils/formatters';
import { BufferedAmountInput, BufferedTextInput } from './BufferedInputs';

type DraftUpdater =
  | CalculatorDraft
  | ((prev: CalculatorDraft) => CalculatorDraft);

interface CalculatorViewProps {
  config: AppConfig;
  draft: CalculatorDraft;
  onChangeDraft: (updater: DraftUpdater) => void;
  onSaveRecord: (mode: 'new' | 'update') => Promise<void>;
  saving: boolean;
  lastSavedMessage: string | null;
}

interface IncomeRowProps {
  item: IncomeItem;
  index: number;
  symbol: string;
  isOnlyRow: boolean;
  onUpdate: (id: string, patch: Partial<IncomeItem>) => void;
  onRemove: (id: string) => void;
}

const IncomeRow = React.memo(function IncomeRow({
  item,
  index,
  symbol,
  isOnlyRow,
  onUpdate,
  onRemove,
}: IncomeRowProps) {
  const handleCommitName = useCallback(
    (name: string) => onUpdate(item.id, { name }),
    [item.id, onUpdate],
  );

  const handleCommitAmount = useCallback(
    (amount: number) => onUpdate(item.id, { amount }),
    [item.id, onUpdate],
  );

  return (
    <div className="px-5 py-3 flex items-center gap-3 theme-row-hover transition-colors">
      <span className="w-6 text-xs numeric-tabular theme-text-secondary shrink-0 select-none">
        {String(index + 1).padStart(2, '0')}
      </span>

      <BufferedTextInput
        value={item.name}
        maxLength={80}
        onCommit={handleCommitName}
        placeholder={`Ingreso ${index + 1}`}
        ariaLabel={`Nombre de ingreso ${index + 1}`}
        containerClassName="flex-1"
        className="px-3 py-2 text-sm font-medium theme-text-primary bg-transparent hover:bg-[var(--surface-subtle)] focus:bg-[var(--input-bg)] rounded-lg border border-transparent focus:border-[var(--accent-color)] focus:outline-none transition-colors"
      />

      <BufferedAmountInput
        value={item.amount}
        symbol={symbol}
        ariaLabel={`Monto de ${item.name || `ingreso ${index + 1}`}`}
        onCommit={handleCommitAmount}
      />

      <button
        type="button"
        onClick={() => onRemove(item.id)}
        title={isOnlyRow ? 'Reiniciar monto a cero' : 'Eliminar ingreso'}
        aria-label={`Eliminar ${item.name || 'ingreso'}`}
        className="p-2 theme-text-secondary hover:text-[var(--negative-color)] rounded-lg hover:bg-[var(--negative-soft)] transition-colors shrink-0"
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  );
});

interface ExpenseRowProps {
  item: ExpenseItem;
  index: number;
  symbol: string;
  sharePercent: number;
  showShare: boolean;
  isOnlyRow: boolean;
  onUpdate: (id: string, patch: Partial<ExpenseItem>) => void;
  onRemove: (id: string) => void;
}

const ExpenseRow = React.memo(function ExpenseRow({
  item,
  index,
  symbol,
  sharePercent,
  showShare,
  isOnlyRow,
  onUpdate,
  onRemove,
}: ExpenseRowProps) {
  const handleCommitName = useCallback(
    (name: string) => onUpdate(item.id, { name }),
    [item.id, onUpdate],
  );

  const handleCommitAmount = useCallback(
    (amount: number) => onUpdate(item.id, { amount }),
    [item.id, onUpdate],
  );

  return (
    <div
      className={`px-5 py-3 flex items-center gap-3 transition-colors ${
        item.paid ? 'theme-surface-subtle' : 'theme-row-hover'
      }`}
    >
      <label
        className="flex items-center justify-center cursor-pointer shrink-0"
        title={item.paid ? 'Marcar como pendiente' : 'Marcar como pagado'}
      >
        <input
          type="checkbox"
          checked={item.paid}
          onChange={(e) => onUpdate(item.id, { paid: e.target.checked })}
          aria-label={`Marcar ${item.name || `gasto ${index + 1}`} como pagado`}
          style={{ accentColor: 'var(--accent-color)' }}
          className="w-4 h-4 rounded cursor-pointer"
        />
      </label>

      <div className="flex-1 min-w-0 flex items-center gap-2">
        <BufferedTextInput
          value={item.name}
          maxLength={80}
          onCommit={handleCommitName}
          placeholder="Nombre del gasto (ej. Renta, Luz...)"
          ariaLabel={`Nombre de gasto ${index + 1}`}
          containerClassName="flex-1"
          className={`px-3 py-2 text-sm font-medium bg-transparent hover:bg-[var(--surface-subtle)] focus:bg-[var(--input-bg)] rounded-lg border border-transparent focus:border-[var(--accent-color)] focus:outline-none transition-colors ${
            item.paid ? 'line-through theme-text-secondary' : 'theme-text-primary'
          }`}
        />
        {showShare && (
          <span className="hidden sm:inline text-xs numeric-tabular theme-text-secondary shrink-0 w-10 text-right">
            {sharePercent}%
          </span>
        )}
      </div>

      <BufferedAmountInput
        value={item.amount}
        symbol={symbol}
        ariaLabel={`Monto de ${item.name || `gasto ${index + 1}`}`}
        onCommit={handleCommitAmount}
      />

      <button
        type="button"
        onClick={() => onRemove(item.id)}
        title={isOnlyRow ? 'Reiniciar monto a cero' : 'Eliminar gasto'}
        aria-label={`Eliminar ${item.name || 'gasto'}`}
        className="p-2 theme-text-secondary hover:text-[var(--negative-color)] rounded-lg hover:bg-[var(--negative-soft)] transition-colors shrink-0"
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  );
});

export function CalculatorView({
  config,
  draft,
  onChangeDraft,
  onSaveRecord,
  saving,
  lastSavedMessage,
}: CalculatorViewProps) {
  const symbol = config.currencySymbol || '$';

  const totals = useMemo(() => {
    const totalIncome = roundCurrency(
      draft.incomes.reduce((acc, item) => acc + (Number(item.amount) || 0), 0),
    );
    const totalExpense = roundCurrency(
      draft.expenses.reduce((acc, item) => acc + (Number(item.amount) || 0), 0),
    );
    const remaining = roundCurrency(totalIncome - totalExpense);
    const halfRemaining = roundCurrency(remaining / 2);
    const paidCount = draft.expenses.filter((e) => e.paid).length;
    const paidAmount = roundCurrency(
      draft.expenses
        .filter((e) => e.paid)
        .reduce((acc, item) => acc + (Number(item.amount) || 0), 0),
    );
    const pendingAmount = roundCurrency(totalExpense - paidAmount);
    const spendRatio =
      totalIncome > 0
        ? Math.min(999, Math.round((totalExpense / totalIncome) * 100))
        : 0;

    return {
      totalIncome,
      totalExpense,
      remaining,
      halfRemaining,
      paidCount,
      paidAmount,
      pendingAmount,
      spendRatio,
    };
  }, [draft.incomes, draft.expenses]);

  const isNegative = totals.remaining < 0;

  const updatePeriodName = useCallback(
    (periodName: string) => {
      onChangeDraft((prev) => ({ ...prev, periodName }));
    },
    [onChangeDraft],
  );

  const updateIncome = useCallback(
    (id: string, patch: Partial<IncomeItem>) => {
      onChangeDraft((prev) => ({
        ...prev,
        incomes: prev.incomes.map((item) =>
          item.id === id ? { ...item, ...patch } : item,
        ),
      }));
    },
    [onChangeDraft],
  );

  const addIncome = useCallback(() => {
    onChangeDraft((prev) => ({
      ...prev,
      incomes: [
        ...prev.incomes,
        {
          id: generateId('inc'),
          name: `Ingreso ${prev.incomes.length + 1}`,
          amount: 0,
        },
      ],
    }));
  }, [onChangeDraft]);

  const removeIncome = useCallback(
    (id: string) => {
      onChangeDraft((prev) => {
        if (prev.incomes.length <= 1) {
          return {
            ...prev,
            incomes: prev.incomes.map((item) =>
              item.id === id ? { ...item, amount: 0 } : item,
            ),
          };
        }
        return {
          ...prev,
          incomes: prev.incomes.filter((item) => item.id !== id),
        };
      });
    },
    [onChangeDraft],
  );

  const updateExpense = useCallback(
    (id: string, patch: Partial<ExpenseItem>) => {
      onChangeDraft((prev) => ({
        ...prev,
        expenses: prev.expenses.map((item) =>
          item.id === id ? { ...item, ...patch } : item,
        ),
      }));
    },
    [onChangeDraft],
  );

  const addExpense = useCallback(() => {
    onChangeDraft((prev) => ({
      ...prev,
      expenses: [
        ...prev.expenses,
        { id: generateId('exp'), name: '', amount: 0, paid: false },
      ],
    }));
  }, [onChangeDraft]);

  const removeExpense = useCallback(
    (id: string) => {
      onChangeDraft((prev) => {
        if (prev.expenses.length <= 1) {
          return {
            ...prev,
            expenses: prev.expenses.map((item) =>
              item.id === id ? { ...item, amount: 0, paid: false } : item,
            ),
          };
        }
        return {
          ...prev,
          expenses: prev.expenses.filter((item) => item.id !== id),
        };
      });
    },
    [onChangeDraft],
  );

  const clearAmountsKeepStructure = useCallback(() => {
    onChangeDraft((prev) => ({
      ...prev,
      editingRecordId: null,
      incomes: prev.incomes.map((item) => ({ ...item, amount: 0 })),
      expenses: prev.expenses.map((item) => ({ ...item, amount: 0, paid: false })),
    }));
  }, [onChangeDraft]);

  return (
    <div className="space-y-6">
      {/* Period Header Bar */}
      <section className="theme-surface rounded-xl p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="flex-1 min-w-0">
            <label
              htmlFor="period-name-input"
              className="flex items-center gap-2 text-xs font-medium theme-text-secondary mb-1.5"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Período o corte actual</span>
              {draft.editingRecordId && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="theme-text-accent">
                    Editando registro del historial
                  </span>
                </>
              )}
            </label>
            <BufferedTextInput
              id="period-name-input"
              maxLength={120}
              value={draft.periodName}
              onCommit={updatePeriodName}
              placeholder={getDefaultPeriodName()}
              showTextLabel
              confirmLabel="Listo"
              containerClassName="max-w-xl"
              className="text-xl sm:text-2xl font-bold tracking-tight theme-text-primary bg-transparent border-b border-transparent hover:border-[var(--border-color)] focus:border-[var(--accent-color)] focus:outline-none pb-1 transition-colors"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={clearAmountsKeepStructure}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium theme-btn-secondary rounded-lg whitespace-nowrap shrink-0"
            >
              <Eraser className="w-4 h-4" />
              Limpiar montos
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => onSaveRecord(draft.editingRecordId ? 'update' : 'new')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold theme-btn-primary disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
            >
              <Save className="w-4 h-4" />
              {saving
                ? 'Guardando...'
                : draft.editingRecordId
                  ? 'Actualizar corte'
                  : 'Guardar en Historial'}
            </button>
            {draft.editingRecordId && (
              <button
                type="button"
                disabled={saving}
                onClick={() => onSaveRecord('new')}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium theme-text-accent theme-btn-outline rounded-lg whitespace-nowrap shrink-0"
              >
                Guardar como nuevo
              </button>
            )}
          </div>
        </div>

        {lastSavedMessage && (
          <div className="mt-3 pt-3 border-t theme-border-subtle flex items-center gap-2 text-xs font-medium theme-text-positive">
            <Check className="w-4 h-4 shrink-0" />
            <span>{lastSavedMessage}</span>
          </div>
        )}
      </section>

      {/* Main 2-Column Interactive Ledger + Sticky Results Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          {/* Block 1: Ingresos */}
          <section className="theme-surface rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b theme-border flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold theme-text-primary">
                  Ingresos
                </h2>
                <p className="text-xs theme-text-secondary mt-0.5">
                  Sueldos y entradas disponibles para este período
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-xs theme-text-secondary">Saldo total</p>
                <p className="text-lg font-semibold numeric-tabular theme-text-positive">
                  {formatCurrency(totals.totalIncome, symbol)}
                </p>
              </div>
            </div>

            <div className="theme-divider">
              {draft.incomes.map((item, idx) => (
                <IncomeRow
                  key={item.id}
                  item={item}
                  index={idx}
                  symbol={symbol}
                  isOnlyRow={draft.incomes.length <= 1}
                  onUpdate={updateIncome}
                  onRemove={removeIncome}
                />
              ))}
            </div>

            <div className="px-5 py-3.5 theme-surface-subtle border-t theme-border flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={addIncome}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium theme-text-accent hover:bg-[var(--accent-soft)] rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Agregar ingreso
              </button>
              <span className="text-xs theme-text-secondary">
                {draft.incomes.length}{' '}
                {draft.incomes.length === 1 ? 'concepto' : 'conceptos'} · Enter para
                confirmar · Esc para cancelar
              </span>
            </div>
          </section>

          {/* Block 2: Gastos */}
          <section className="theme-surface rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b theme-border flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold theme-text-primary">
                  Gastos del período
                </h2>
                <p className="text-xs theme-text-secondary mt-0.5">
                  {totals.paidCount} de {draft.expenses.length} pagados
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  Pendiente por pagar:{' '}
                  <span className="numeric-tabular font-medium theme-text-primary">
                    {formatCurrency(totals.pendingAmount, symbol)}
                  </span>
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-xs theme-text-secondary">Total gastos</p>
                <p className="text-lg font-semibold numeric-tabular theme-text-primary">
                  {formatCurrency(totals.totalExpense, symbol)}
                </p>
              </div>
            </div>

            <div className="theme-divider">
              {draft.expenses.map((item, idx) => {
                const sharePercent =
                  totals.totalExpense > 0
                    ? Math.round((item.amount / totals.totalExpense) * 100)
                    : 0;
                return (
                  <ExpenseRow
                    key={item.id}
                    item={item}
                    index={idx}
                    symbol={symbol}
                    sharePercent={sharePercent}
                    showShare={item.amount > 0 && totals.totalExpense > 0}
                    isOnlyRow={draft.expenses.length <= 1}
                    onUpdate={updateExpense}
                    onRemove={removeExpense}
                  />
                );
              })}
            </div>

            <div className="px-5 py-3.5 theme-surface-subtle border-t theme-border flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={addExpense}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium theme-text-accent hover:bg-[var(--accent-soft)] rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Agregar gasto
              </button>
              <span className="text-xs theme-text-secondary">
                Marca la casilla izquierda cuando un rubro esté pagado
              </span>
            </div>
          </section>
        </div>

        {/* Right: Sticky Prominent Results Panel */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20 space-y-4">
          <div className="theme-surface rounded-xl p-6">
            <h2 className="text-sm font-semibold theme-text-primary mb-5">
              Resumen del corte
            </h2>

            <div className="space-y-4">
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-sm theme-text-secondary">Saldo total</span>
                <span className="text-lg font-semibold numeric-tabular theme-text-positive">
                  {formatCurrency(totals.totalIncome, symbol)}
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-4">
                <span className="text-sm theme-text-secondary">Total gastos</span>
                <span className="text-lg font-semibold numeric-tabular theme-text-primary">
                  {formatCurrency(totals.totalExpense, symbol)}
                </span>
              </div>

              {/* Clean progress bar */}
              <div className="pt-1">
                <div className="flex items-center justify-between text-xs theme-text-secondary mb-1.5">
                  <span>Compromiso del ingreso</span>
                  <span className="numeric-tabular font-medium">
                    {totals.totalIncome > 0 ? `${totals.spendRatio}%` : '0%'}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full theme-surface-subtle overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-200"
                    style={{
                      width: `${Math.min(100, Math.max(0, totals.spendRatio))}%`,
                      backgroundColor: isNegative
                        ? 'var(--negative-color)'
                        : 'var(--accent-color)',
                    }}
                  />
                </div>
              </div>

              <div className="pt-4 border-t theme-border">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-sm font-medium theme-text-primary">
                    Restante
                  </span>
                  {isNegative && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold theme-text-negative">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Déficit
                    </span>
                  )}
                </div>
                <p
                  className={`text-3xl font-bold numeric-tabular tracking-tight ${
                    isNegative ? 'theme-text-negative' : 'theme-text-positive'
                  }`}
                >
                  {formatCurrency(totals.remaining, symbol)}
                </p>
                {isNegative && (
                  <p className="mt-2 text-xs theme-text-negative leading-relaxed">
                    Los gastos superan al saldo total por{' '}
                    <span className="numeric-tabular font-semibold">
                      {formatCurrency(Math.abs(totals.remaining), symbol)}
                    </span>
                    . Revisa tus rubros antes de cerrar el corte.
                  </p>
                )}
              </div>

              {/* Prominent Restante / 2 */}
              <div
                className={`p-4 rounded-xl ${
                  isNegative ? 'theme-alert-negative' : 'theme-highlight-accent'
                }`}
              >
                <p
                  className={`text-xs font-semibold ${
                    isNegative ? 'theme-text-negative' : 'theme-text-accent'
                  }`}
                >
                  Restante dividido en dos (÷ 2)
                </p>
                <p
                  className={`text-2xl sm:text-3xl font-bold numeric-tabular tracking-tight mt-1 ${
                    isNegative ? 'theme-text-negative' : 'theme-text-accent'
                  }`}
                >
                  {formatCurrency(totals.halfRemaining, symbol)}
                </p>
                <p className="text-xs theme-text-secondary mt-1">
                  {isNegative
                    ? 'Aporte adicional sugerido por persona para cubrir el saldo'
                    : 'Disponible equitativo por persona o mitad para ahorro'}
                </p>
              </div>
            </div>

            <div className="mt-6 pt-5 border-t theme-border space-y-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => onSaveRecord(draft.editingRecordId ? 'update' : 'new')}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold theme-btn-primary disabled:opacity-60 rounded-lg"
              >
                <Save className="w-4 h-4" />
                {saving
                  ? 'Guardando...'
                  : draft.editingRecordId
                    ? 'Actualizar cálculo guardado'
                    : 'Guardar cálculo en Historial'}
              </button>
              <button
                type="button"
                onClick={clearAmountsKeepStructure}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium theme-btn-outline rounded-lg"
              >
                <Eraser className="w-4 h-4" />
                Limpiar montos (mantener estructura)
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
