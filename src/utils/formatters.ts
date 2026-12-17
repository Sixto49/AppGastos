const MONTHS_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export function formatCurrency(amount: number, symbol = '$'): string {
  const safeValue = Number.isFinite(amount) ? amount : 0;
  const isNegative = safeValue < 0;
  const absFormatted = Math.abs(safeValue).toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${isNegative ? '-' : ''}${symbol}${absFormatted}`;
}

export function formatCompactCurrency(amount: number, symbol = '$'): string {
  const safeValue = Number.isFinite(amount) ? amount : 0;
  const isNegative = safeValue < 0;
  const abs = Math.abs(safeValue);
  if (abs >= 1_000_000) {
    return `${isNegative ? '-' : ''}${symbol}${(abs / 1_000_000).toFixed(1)}M`;
  }
  if (abs >= 1_000) {
    return `${isNegative ? '-' : ''}${symbol}${(abs / 1_000).toFixed(1)}k`;
  }
  return `${isNegative ? '-' : ''}${symbol}${abs.toFixed(0)}`;
}

export function formatDateShort(dateInput: string): string {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) {
    return dateInput;
  }
  return d.toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getDefaultPeriodName(): string {
  const now = new Date();
  const quincena = now.getDate() <= 15 ? 1 : 2;
  const month = MONTHS_ES[now.getMonth()] || 'Enero';
  return `Quincena ${quincena} - ${month}`;
}

export function parseNumericInput(raw: string): number {
  const normalized = raw.replace(/,/g, '.').replace(/[^0-9.-]/g, '');
  const parsed = parseFloat(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed * 100) / 100;
}

export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}
