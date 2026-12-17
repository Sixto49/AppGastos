import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Copy,
  Eye,
  FileSpreadsheet,
  Pencil,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { AppConfig, BudgetRecord } from '../types/models';
import { formatCurrency, formatDateShort } from '../utils/formatters';

interface HistoryViewProps {
  config: AppConfig;
  records: BudgetRecord[];
  onLoadTemplate: (record: BudgetRecord, keepAmounts: boolean) => void;
  onEditRecord: (record: BudgetRecord) => void;
  onDeleteRecord: (recordId: string) => Promise<void>;
  onGoToCalculator: () => void;
}

export function HistoryView({
  config,
  records,
  onLoadTemplate,
  onEditRecord,
  onDeleteRecord,
  onGoToCalculator,
}: HistoryViewProps) {
  const symbol = config.currencySymbol || '$';
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'surplus' | 'deficit'>('all');
  const [selectedRecord, setSelectedRecord] = useState<BudgetRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      const matchesText =
        !q ||
        rec.periodName.toLowerCase().includes(q) ||
        rec.createdBy.toLowerCase().includes(q) ||
        rec.expenses.some((e) => e.name.toLowerCase().includes(q));
      if (!matchesText) return false;
      if (filterMode === 'surplus') return rec.remaining >= 0;
      if (filterMode === 'deficit') return rec.remaining < 0;
      return true;
    });
  }, [records, searchQuery, filterMode]);

  const handleConfirmDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteRecord(id);
      if (selectedRecord?.id === id) {
        setSelectedRecord(null);
      }
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  if (records.length === 0) {
    return (
      <section className="theme-surface rounded-xl px-6 py-16 text-center">
        <div className="w-12 h-12 mx-auto rounded-xl theme-surface-subtle theme-text-secondary flex items-center justify-center mb-4">
          <FileSpreadsheet className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-semibold theme-text-primary">
          Aún no hay cortes guardados
        </h2>
        <p className="text-sm theme-text-secondary max-w-md mx-auto mt-2 leading-relaxed">
          Cuando guardes un cálculo desde la calculadora, aparecerá aquí para que
          puedas consultarlo, reutilizar su estructura como plantilla o analizarlo en el
          dashboard.
        </p>
        <button
          type="button"
          onClick={onGoToCalculator}
          className="mt-6 inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold theme-btn-primary rounded-lg"
        >
          Ir a la Calculadora
          <ArrowUpRight className="w-4 h-4" />
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight theme-text-primary">
            Historial de cálculos
          </h1>
          <p className="text-sm theme-text-secondary mt-0.5">
            {records.length}{' '}
            {records.length === 1 ? 'período guardado' : 'períodos guardados'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 theme-text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar período o rubro..."
              aria-label="Buscar en historial"
              className="pl-9 pr-3 py-2 text-sm rounded-lg theme-input w-56"
            />
          </div>

          <div className="flex items-center gap-1 p-1 theme-surface-subtle border theme-border rounded-lg">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'surplus', label: 'Positivos' },
                { id: 'deficit', label: 'Déficit' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  filterMode === tab.id
                    ? 'theme-btn-primary'
                    : 'theme-text-secondary hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Records Table */}
      <section className="theme-surface rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b theme-border text-xs font-medium theme-text-secondary theme-surface-subtle">
                <th className="py-3 px-5">Período</th>
                <th className="py-3 px-4">Fecha</th>
                <th className="py-3 px-4 text-right">Ingresos</th>
                <th className="py-3 px-4 text-right">Gastos</th>
                <th className="py-3 px-4 text-right">Restante</th>
                <th className="py-3 px-4 text-right">Restante ÷ 2</th>
                <th className="py-3 px-5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="text-sm">
              {filtered.map((rec) => {
                const isDeficit = rec.remaining < 0;
                const isSelected = selectedRecord?.id === rec.id;
                const isConfirming = confirmDeleteId === rec.id;

                return (
                  <tr
                    key={rec.id}
                    className={`border-b theme-border-subtle last:border-b-0 transition-colors ${
                      isSelected ? 'bg-[var(--accent-soft)]' : 'theme-row-hover'
                    }`}
                  >
                    <td className="py-3.5 px-5">
                      <button
                        type="button"
                        onClick={() => setSelectedRecord(rec)}
                        className="text-left group"
                      >
                        <p className="font-semibold theme-text-primary group-hover:text-[var(--accent-color)] transition-colors">
                          {rec.periodName}
                        </p>
                        <p className="text-xs theme-text-secondary mt-0.5">
                          {rec.incomes.length} ingresos · {rec.expenses.length} gastos ·{' '}
                          {rec.createdBy}
                        </p>
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-xs theme-text-secondary whitespace-nowrap">
                      {formatDateShort(rec.date)}
                    </td>
                    <td className="py-3.5 px-4 text-right numeric-tabular font-medium theme-text-positive whitespace-nowrap">
                      {formatCurrency(rec.totalIncome, symbol)}
                    </td>
                    <td className="py-3.5 px-4 text-right numeric-tabular font-medium theme-text-primary whitespace-nowrap">
                      {formatCurrency(rec.totalExpense, symbol)}
                    </td>
                    <td className="py-3.5 px-4 text-right numeric-tabular font-semibold whitespace-nowrap">
                      <span
                        className={
                          isDeficit
                            ? 'inline-flex items-center gap-1 theme-text-negative'
                            : 'theme-text-positive'
                        }
                      >
                        {isDeficit && <AlertTriangle className="w-3.5 h-3.5" />}
                        {formatCurrency(rec.remaining, symbol)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right numeric-tabular font-medium theme-text-accent whitespace-nowrap">
                      {formatCurrency(rec.halfRemaining, symbol)}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      {isConfirming ? (
                        <div className="inline-flex items-center gap-2">
                          <span className="text-xs theme-text-negative font-medium">
                            ¿Eliminar?
                          </span>
                          <button
                            type="button"
                            disabled={deletingId === rec.id}
                            onClick={() => handleConfirmDelete(rec.id)}
                            className="px-2.5 py-1 text-xs font-semibold text-white rounded-md transition-opacity hover:opacity-90"
                            style={{ backgroundColor: 'var(--negative-color)' }}
                          >
                            Sí
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1 text-xs font-medium theme-btn-secondary rounded-md"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedRecord(rec)}
                            title="Ver detalle del corte"
                            aria-label={`Ver detalle de ${rec.periodName}`}
                            className="p-2 theme-text-secondary hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] rounded-lg transition-colors"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onLoadTemplate(rec, false)}
                            title="Usar estructura como plantilla (montos en cero)"
                            aria-label={`Usar ${rec.periodName} como plantilla`}
                            className="p-2 theme-text-secondary hover:text-[var(--accent-color)] hover:bg-[var(--accent-soft)] rounded-lg transition-colors"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditRecord(rec)}
                            title="Abrir en calculadora para editar"
                            aria-label={`Editar ${rec.periodName}`}
                            className="p-2 theme-text-secondary hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] rounded-lg transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(rec.id)}
                            title="Eliminar corte"
                            aria-label={`Eliminar ${rec.periodName}`}
                            className="p-2 theme-text-secondary hover:text-[var(--negative-color)] hover:bg-[var(--negative-soft)] rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}

              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 px-5 text-center text-sm theme-text-secondary"
                  >
                    No se encontraron registros que coincidan con tu búsqueda.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Selected Record Inspector Panel */}
      {selectedRecord && (
        <section className="theme-surface rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b theme-border">
            <div>
              <p className="text-xs theme-text-secondary">
                Detalle del corte · {formatDateShort(selectedRecord.date)} · Registrado por{' '}
                {selectedRecord.createdBy}
              </p>
              <h2 className="text-xl font-bold theme-text-primary mt-1">
                {selectedRecord.periodName}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onLoadTemplate(selectedRecord, false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold theme-btn-primary rounded-lg whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" />
                Usar como plantilla (en cero)
              </button>
              <button
                type="button"
                onClick={() => onLoadTemplate(selectedRecord, true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium theme-btn-secondary rounded-lg whitespace-nowrap"
              >
                Duplicar con montos
              </button>
              <button
                type="button"
                onClick={() => onEditRecord(selectedRecord)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium theme-btn-outline rounded-lg whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" />
                Editar
              </button>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                aria-label="Cerrar detalle"
                className="p-2 theme-text-secondary hover:text-[var(--text-primary)] rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-5">
            <div>
              <h3 className="text-sm font-semibold theme-text-primary mb-3">
                Ingresos ({selectedRecord.incomes.length})
              </h3>
              <ul className="theme-divider">
                {selectedRecord.incomes.map((inc) => (
                  <li
                    key={inc.id}
                    className="py-2.5 flex items-center justify-between gap-4 text-sm"
                  >
                    <span className="theme-text-primary truncate">{inc.name}</span>
                    <span className="numeric-tabular font-medium theme-text-positive shrink-0">
                      {formatCurrency(inc.amount, symbol)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold theme-text-primary mb-3">
                Gastos ({selectedRecord.expenses.length})
              </h3>
              <ul className="theme-divider">
                {selectedRecord.expenses.map((exp) => (
                  <li
                    key={exp.id}
                    className="py-2.5 flex items-center justify-between gap-4 text-sm"
                  >
                    <span className="flex items-center gap-2 truncate">
                      {exp.paid && (
                        <Check
                          className="w-3.5 h-3.5 theme-text-accent shrink-0"
                          aria-label="Pagado"
                        />
                      )}
                      <span
                        className={
                          exp.paid
                            ? 'line-through theme-text-secondary'
                            : 'theme-text-primary'
                        }
                      >
                        {exp.name}
                      </span>
                    </span>
                    <span className="numeric-tabular font-medium theme-text-primary shrink-0">
                      {formatCurrency(exp.amount, symbol)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t theme-border grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <p className="text-xs theme-text-secondary">Saldo total</p>
              <p className="text-base font-semibold numeric-tabular theme-text-positive mt-0.5">
                {formatCurrency(selectedRecord.totalIncome, symbol)}
              </p>
            </div>
            <div>
              <p className="text-xs theme-text-secondary">Total gastos</p>
              <p className="text-base font-semibold numeric-tabular theme-text-primary mt-0.5">
                {formatCurrency(selectedRecord.totalExpense, symbol)}
              </p>
            </div>
            <div>
              <p className="text-xs theme-text-secondary">Restante</p>
              <p
                className={`text-base font-bold numeric-tabular mt-0.5 ${
                  selectedRecord.remaining < 0
                    ? 'theme-text-negative'
                    : 'theme-text-positive'
                }`}
              >
                {formatCurrency(selectedRecord.remaining, symbol)}
              </p>
            </div>
            <div>
              <p className="text-xs theme-text-secondary">
                Restante dividido en dos
              </p>
              <p className="text-base font-bold numeric-tabular theme-text-accent mt-0.5">
                {formatCurrency(selectedRecord.halfRemaining, symbol)}
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
