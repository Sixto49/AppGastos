import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, BarChart3 } from 'lucide-react';
import type {
  AppConfig,
  BudgetRecord,
  UserThemePreferences,
} from '../types/models';
import {
  formatCompactCurrency,
  formatCurrency,
  roundCurrency,
} from '../utils/formatters';

interface DashboardViewProps {
  config: AppConfig;
  userTheme: UserThemePreferences;
  records: BudgetRecord[];
  onGoToCalculator: () => void;
}

const FALLBACK_SLICE_COLORS = [
  '#2563EB',
  '#D97706',
  '#7C3AED',
  '#0284C7',
  '#059669',
  '#475569',
];

export function DashboardView({
  config,
  userTheme,
  records,
  onGoToCalculator,
}: DashboardViewProps) {
  const symbol = config.currencySymbol || '$';
  const [selectedPiePeriodId, setSelectedPiePeriodId] = useState<string>('all');

  const dynamicPalette = useMemo(() => {
    const base = [
      userTheme.accentColor,
      userTheme.positiveColor,
      userTheme.negativeColor,
      userTheme.buttonBg,
      ...FALLBACK_SLICE_COLORS,
    ];
    return Array.from(new Set(base.map((c) => c.toUpperCase())));
  }, [userTheme]);

  const chronological = useMemo(() => {
    return [...records].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
    );
  }, [records]);

  const kpis = useMemo(() => {
    const count = records.length;
    if (count === 0) {
      return {
        avgIncome: 0,
        avgExpense: 0,
        totalRemaining: 0,
        avgSavingsRate: 0,
      };
    }
    const totalIncome = records.reduce((s, r) => s + r.totalIncome, 0);
    const totalExpense = records.reduce((s, r) => s + r.totalExpense, 0);
    const totalRemaining = roundCurrency(
      records.reduce((s, r) => s + r.remaining, 0),
    );
    const avgIncome = roundCurrency(totalIncome / count);
    const avgExpense = roundCurrency(totalExpense / count);
    const avgSavingsRate =
      totalIncome > 0 ? Math.round((totalRemaining / totalIncome) * 100) : 0;

    return {
      avgIncome,
      avgExpense,
      totalRemaining,
      avgSavingsRate,
    };
  }, [records]);

  const comparisonData = useMemo(() => {
    return chronological.map((r) => ({
      name:
        r.periodName.length > 18
          ? `${r.periodName.slice(0, 17)}…`
          : r.periodName,
      fullName: r.periodName,
      Ingresos: r.totalIncome,
      Gastos: r.totalExpense,
      Restante: r.remaining,
      Mitad: r.halfRemaining,
    }));
  }, [chronological]);

  const expenseDistribution = useMemo(() => {
    const targetRecords =
      selectedPiePeriodId === 'all'
        ? records
        : records.filter((r) => r.id === selectedPiePeriodId);

    const map = new Map<string, number>();
    for (const rec of targetRecords) {
      for (const exp of rec.expenses) {
        if (exp.amount <= 0) continue;
        const label = (exp.name || 'Sin nombre').trim();
        map.set(label, roundCurrency((map.get(label) || 0) + exp.amount));
      }
    }

    const sorted = Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);

    const total = sorted.reduce((acc, item) => acc + item.value, 0);

    const slices =
      sorted.length > 7
        ? [
            ...sorted.slice(0, 7),
            {
              name: 'Otros',
              value: roundCurrency(
                sorted.slice(7).reduce((acc, item) => acc + item.value, 0),
              ),
            },
          ]
        : sorted;

    return {
      total,
      items: slices.map((s) => ({
        ...s,
        percent: total > 0 ? Math.round((s.value / total) * 1000) / 10 : 0,
      })),
    };
  }, [records, selectedPiePeriodId]);

  const tooltipStyle = {
    backgroundColor: userTheme.surfaceBg,
    borderColor: userTheme.borderColor,
    borderRadius: '10px',
    fontSize: '12px',
    color: userTheme.textPrimary,
    fontFamily: 'var(--font-app)',
  };

  if (records.length === 0) {
    return (
      <section className="theme-surface rounded-xl px-6 py-16 text-center">
        <div className="w-12 h-12 mx-auto rounded-xl theme-surface-subtle theme-text-secondary flex items-center justify-center mb-4">
          <BarChart3 className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-semibold theme-text-primary">
          Dashboard listo para tus primeros datos
        </h2>
        <p className="text-sm theme-text-secondary max-w-md mx-auto mt-2 leading-relaxed">
          Guarda al menos un corte desde la calculadora para visualizar la comparativa
          de ingresos vs. gastos, distribución por rubro y evolución de tu restante.
        </p>
        <button
          type="button"
          onClick={onGoToCalculator}
          className="mt-6 inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold theme-btn-primary rounded-lg"
        >
          Crear primer cálculo
          <ArrowUpRight className="w-4 h-4" />
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight theme-text-primary">
          Dashboard analítico
        </h1>
        <p className="text-sm theme-text-secondary mt-0.5">
          Resumen basado en {records.length}{' '}
          {records.length === 1 ? 'corte guardado' : 'cortes guardados'}
        </p>
      </div>

      {/* 4-Column KPI Strip */}
      <section className="theme-surface rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-color)]">
        <div className="p-5">
          <p className="text-xs font-medium theme-text-secondary">
            Ingreso promedio por corte
          </p>
          <p className="text-2xl font-bold numeric-tabular theme-text-positive mt-1.5">
            {formatCurrency(kpis.avgIncome, symbol)}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium theme-text-secondary">
            Gasto promedio por corte
          </p>
          <p className="text-2xl font-bold numeric-tabular theme-text-primary mt-1.5">
            {formatCurrency(kpis.avgExpense, symbol)}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium theme-text-secondary">
            Restante acumulado
          </p>
          <p
            className={`text-2xl font-bold numeric-tabular mt-1.5 ${
              kpis.totalRemaining < 0 ? 'theme-text-negative' : 'theme-text-accent'
            }`}
          >
            {formatCurrency(kpis.totalRemaining, symbol)}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium theme-text-secondary">
            Margen disponible promedio
          </p>
          <p
            className={`text-2xl font-bold numeric-tabular mt-1.5 ${
              kpis.avgSavingsRate < 0 ? 'theme-text-negative' : 'theme-text-primary'
            }`}
          >
            {kpis.avgSavingsRate}%
          </p>
        </div>
      </section>

      {/* Primary Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Bar Chart: Ingresos vs Gastos */}
        <section className="lg:col-span-7 theme-surface rounded-xl p-6">
          <div className="mb-5">
            <h2 className="text-base font-semibold theme-text-primary">
              Ingresos vs. Gastos por período
            </h2>
            <p className="text-xs theme-text-secondary mt-0.5">
              Comparativa directa de saldo total frente al gasto ejercido
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={comparisonData}
                margin={{ top: 8, right: 12, left: 4, bottom: 8 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={userTheme.borderColor}
                  vertical={false}
                />
                <XAxis
                  dataKey="name"
                  tick={{ fill: userTheme.textSecondary, fontSize: 12 }}
                  axisLine={{ stroke: userTheme.borderColor }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: userTheme.textSecondary, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => formatCompactCurrency(Number(v), symbol)}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  itemStyle={{ color: userTheme.textPrimary }}
                  labelStyle={{ color: userTheme.textSecondary, marginBottom: '4px' }}
                  formatter={(value) => formatCurrency(Number(value), symbol)}
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.fullName || ''
                  }
                />
                <Legend
                  wrapperStyle={{ fontSize: '12px', color: userTheme.textSecondary }}
                />
                <Bar
                  dataKey="Ingresos"
                  fill={userTheme.positiveColor}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={40}
                />
                <Bar
                  dataKey="Gastos"
                  fill={userTheme.negativeColor}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={40}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Donut Chart: Distribución por rubro */}
        <section className="lg:col-span-5 theme-surface rounded-xl p-6 flex flex-col">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold theme-text-primary">
                Distribución de gastos
              </h2>
              <p className="text-xs theme-text-secondary mt-0.5">
                Participación porcentual por rubro
              </p>
            </div>
            <select
              aria-label="Filtrar distribución por período"
              value={selectedPiePeriodId}
              onChange={(e) => setSelectedPiePeriodId(e.target.value)}
              className="text-xs font-medium px-2.5 py-1.5 rounded-lg theme-input max-w-[160px]"
            >
              <option value="all">Todos los cortes</option>
              {records.map((rec) => (
                <option key={rec.id} value={rec.id}>
                  {rec.periodName}
                </option>
              ))}
            </select>
          </div>

          {expenseDistribution.items.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm theme-text-secondary py-12">
              Sin gastos registrados con monto mayor a cero.
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-between gap-4">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={expenseDistribution.items}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={84}
                      paddingAngle={2}
                      stroke={userTheme.surfaceBg}
                      strokeWidth={2}
                    >
                      {expenseDistribution.items.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={dynamicPalette[idx % dynamicPalette.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={tooltipStyle}
                      itemStyle={{ color: userTheme.textPrimary }}
                      formatter={(value) => formatCurrency(Number(value), symbol)}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <ul className="space-y-2 border-t theme-border-subtle pt-3">
                {expenseDistribution.items.map((item, idx) => (
                  <li
                    key={item.name}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{
                          backgroundColor:
                            dynamicPalette[idx % dynamicPalette.length],
                        }}
                        aria-hidden="true"
                      />
                      <span className="theme-text-primary truncate">
                        {item.name}
                      </span>
                    </span>
                    <span className="numeric-tabular theme-text-secondary shrink-0">
                      {formatCurrency(item.value, symbol)} ({item.percent}%)
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      {/* Area Chart: Evolución del Restante */}
      <section className="theme-surface rounded-xl p-6">
        <div className="mb-5">
          <h2 className="text-base font-semibold theme-text-primary">
            Evolución del restante en el tiempo
          </h2>
          <p className="text-xs theme-text-secondary mt-0.5">
            Tendencia del saldo libre (y su mitad) a lo largo de los cortes guardados
          </p>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={comparisonData}
              margin={{ top: 8, right: 16, left: 4, bottom: 8 }}
            >
              <defs>
                <linearGradient id="restanteFillDynamic" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={userTheme.accentColor} stopOpacity={0.3} />
                  <stop offset="95%" stopColor={userTheme.accentColor} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={userTheme.borderColor}
                vertical={false}
              />
              <XAxis
                dataKey="name"
                tick={{ fill: userTheme.textSecondary, fontSize: 12 }}
                axisLine={{ stroke: userTheme.borderColor }}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: userTheme.textSecondary, fontSize: 12 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => formatCompactCurrency(Number(v), symbol)}
              />
              <ReferenceLine
                y={0}
                stroke={userTheme.textSecondary}
                strokeDasharray="4 4"
              />
              <Tooltip
                contentStyle={tooltipStyle}
                itemStyle={{ color: userTheme.textPrimary }}
                labelStyle={{ color: userTheme.textSecondary, marginBottom: '4px' }}
                formatter={(value) => formatCurrency(Number(value), symbol)}
                labelFormatter={(_, payload) =>
                  payload?.[0]?.payload?.fullName || ''
                }
              />
              <Legend
                wrapperStyle={{ fontSize: '12px', color: userTheme.textSecondary }}
              />
              <Area
                type="monotone"
                dataKey="Restante"
                stroke={userTheme.accentColor}
                strokeWidth={2.2}
                fill="url(#restanteFillDynamic)"
              />
              <Area
                type="monotone"
                dataKey="Mitad"
                name="Restante ÷ 2"
                stroke={userTheme.positiveColor}
                strokeWidth={1.8}
                fill="none"
                strokeDasharray="4 4"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
