import { useCallback, useEffect, useRef, useState } from 'react';
import { LogOut, Settings } from 'lucide-react';
import type {
  AppConfig,
  BudgetRecord,
  CalculatorDraft,
  PublicUser,
  UserThemePreferences,
} from './types/models';
import {
  createInitialCalculatorDraft,
  dataService,
  DEFAULT_APP_CONFIG,
} from './services/dataService';
import { generateId } from './utils/crypto';
import { getDefaultPeriodName } from './utils/formatters';
import { applyThemePreferences, DEFAULT_USER_THEME } from './utils/theme';
import { AppBackgroundLayer } from './components/AppBackgroundLayer';
import { AuthGate } from './components/AuthGate';
import { BrandLogo } from './components/BrandLogo';
import { CalculatorView } from './components/CalculatorView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';

type ActiveTab = 'calculator' | 'history' | 'dashboard' | 'settings';

function AppShell() {
  const [booting, setBooting] = useState(true);
  const [hasUsers, setHasUsers] = useState(false);
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('calculator');

  const [config, setConfig] = useState<AppConfig>({
    ...DEFAULT_APP_CONFIG,
    createdAt: '',
    updatedAt: '',
  });
  const [records, setRecords] = useState<BudgetRecord[]>([]);
  const [draft, setDraft] = useState<CalculatorDraft>(() =>
    dataService.getCalculatorDraft(),
  );
  const draftRef = useRef<CalculatorDraft>(draft);

  const [savingRecord, setSavingRecord] = useState(false);
  const [lastSavedMessage, setLastSavedMessage] = useState<string | null>(null);

  const loadWorkspaceData = useCallback(async (activeUserId?: string) => {
    const [cfg, usersExist, savedBudgets] = await Promise.all([
      dataService.getAppConfig(),
      dataService.hasAnyUser(),
      dataService.getBudgetRecords(),
    ]);
    setConfig(cfg);
    setHasUsers(usersExist);
    setRecords(savedBudgets);
    const loadedDraft = dataService.getCalculatorDraft();
    draftRef.current = loadedDraft;
    setDraft(loadedDraft);

    if (activeUserId) {
      const refreshedUser = await dataService.getUserById(activeUserId);
      if (refreshedUser) {
        setCurrentUser(refreshedUser);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await loadWorkspaceData();
      } finally {
        if (active) setBooting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadWorkspaceData]);

  // Apply per-user CSS custom properties automatically on login, logout, or preference change
  useEffect(() => {
    applyThemePreferences(
      currentUser ? currentUser.themePreferences : DEFAULT_USER_THEME,
    );
  }, [currentUser]);

  // Keep document title synchronized with customizable appName
  useEffect(() => {
    document.title = `${config.appName} — Gestión de Gastos del Hogar`;
  }, [config.appName]);

  const handleDraftChange = useCallback(
    (updater: CalculatorDraft | ((prev: CalculatorDraft) => CalculatorDraft)) => {
      setDraft((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        draftRef.current = next;
        dataService.saveCalculatorDraft(next);
        return next;
      });
      setLastSavedMessage(null);
    },
    [],
  );

  const handleUpdateConfig = async (
    patch: Partial<Omit<AppConfig, 'id' | 'createdAt' | 'updatedAt'>>,
  ) => {
    const updated = await dataService.saveAppConfig(patch);
    setConfig(updated);
  };

  const handleUpdateUserTheme = async (
    patch: Partial<UserThemePreferences>,
  ) => {
    if (!currentUser) return;
    const updatedUser = await dataService.updateUserTheme(currentUser.id, patch);
    setCurrentUser(updatedUser);
  };

  const handleResetUserTheme = async () => {
    if (!currentUser) return;
    const updatedUser = await dataService.resetUserTheme(currentUser.id);
    setCurrentUser(updatedUser);
  };

  const handleSaveRecord = async (mode: 'new' | 'update') => {
    if (!currentUser) return;
    const latestDraft = draftRef.current;
    setSavingRecord(true);
    setLastSavedMessage(null);
    try {
      const saved = await dataService.saveBudgetRecord({
        id: mode === 'update' ? (latestDraft.editingRecordId ?? undefined) : undefined,
        periodName: latestDraft.periodName.trim() || getDefaultPeriodName(),
        incomes: latestDraft.incomes,
        expenses: latestDraft.expenses,
        createdBy: currentUser.displayName || currentUser.username,
      });
      const updatedRecords = await dataService.getBudgetRecords();
      setRecords(updatedRecords);
      setDraft((prev) => {
        const next: CalculatorDraft = {
          ...prev,
          periodName: saved.periodName,
          editingRecordId: saved.id,
        };
        draftRef.current = next;
        dataService.saveCalculatorDraft(next);
        return next;
      });
      setLastSavedMessage(
        mode === 'update'
          ? `Corte "${saved.periodName}" actualizado en el historial.`
          : `Corte "${saved.periodName}" guardado en el historial.`,
      );
    } finally {
      setSavingRecord(false);
    }
  };

  const handleLoadTemplate = (record: BudgetRecord, keepAmounts: boolean) => {
    const nextDraft: CalculatorDraft = {
      periodName: getDefaultPeriodName(),
      incomes: record.incomes.map((i) => ({
        id: generateId('inc'),
        name: i.name,
        amount: keepAmounts ? i.amount : 0,
      })),
      expenses: record.expenses.map((e) => ({
        id: generateId('exp'),
        name: e.name,
        amount: keepAmounts ? e.amount : 0,
        paid: false,
      })),
      editingRecordId: null,
    };
    draftRef.current = nextDraft;
    setDraft(nextDraft);
    dataService.saveCalculatorDraft(nextDraft);
    setLastSavedMessage(
      keepAmounts
        ? `Estructura y montos cargados desde "${record.periodName}" como nuevo corte.`
        : `Plantilla cargada desde "${record.periodName}" con montos en cero.`,
    );
    setActiveTab('calculator');
  };

  const handleEditRecord = (record: BudgetRecord) => {
    const nextDraft: CalculatorDraft = {
      periodName: record.periodName,
      incomes: record.incomes.map((i) => ({ ...i })),
      expenses: record.expenses.map((e) => ({ ...e })),
      editingRecordId: record.id,
    };
    draftRef.current = nextDraft;
    setDraft(nextDraft);
    dataService.saveCalculatorDraft(nextDraft);
    setLastSavedMessage(null);
    setActiveTab('calculator');
  };

  const handleDeleteRecord = async (recordId: string) => {
    await dataService.deleteBudgetRecord(recordId);
    const updated = await dataService.getBudgetRecords();
    setRecords(updated);
    if (draftRef.current.editingRecordId === recordId) {
      const reset = { ...draftRef.current, editingRecordId: null };
      draftRef.current = reset;
      setDraft(reset);
      dataService.saveCalculatorDraft(reset);
    }
  };

  const handleSignOut = () => {
    setCurrentUser(null);
    setActiveTab('calculator');
  };

  const activeTheme = currentUser ? currentUser.themePreferences : DEFAULT_USER_THEME;

  if (booting) {
    return (
      <>
        <AppBackgroundLayer theme={activeTheme} />
        <div className="relative z-10 min-h-screen theme-app flex items-center justify-center">
          <div className="text-sm theme-text-secondary">
            Cargando espacio financiero...
          </div>
        </div>
      </>
    );
  }

  if (!currentUser) {
    return (
      <>
        <AppBackgroundLayer theme={activeTheme} />
        <div className="relative z-10">
          <AuthGate
            mode={hasUsers ? 'login' : 'setup'}
            config={config}
            onAuthenticated={async (user) => {
              setCurrentUser(user);
              setHasUsers(true);
              const refreshed = await dataService.getBudgetRecords();
              setRecords(refreshed);
            }}
          />
        </div>
      </>
    );
  }

  const navItems: { id: Exclude<ActiveTab, 'settings'>; label: string }[] = [
    { id: 'calculator', label: 'Calculadora' },
    { id: 'history', label: 'Historial' },
    { id: 'dashboard', label: 'Dashboard' },
  ];

  return (
    <>
      <AppBackgroundLayer theme={activeTheme} />
      <div className="relative z-10 min-h-screen theme-app flex flex-col">
        {/* Strict 3-Zone Top Bar Contract */}
        <header className="sticky top-0 z-30 theme-surface-header backdrop-blur-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6 lg:gap-8">
          {/* Zone 1: Brand Wordmark & Customizable Logo */}
          <button
            type="button"
            onClick={() => setActiveTab('calculator')}
            className="flex items-center gap-2.5 text-left shrink-0 focus:outline-none"
          >
            <BrandLogo config={config} size="sm" />
            <span className="text-base sm:text-lg font-bold tracking-tight theme-text-primary whitespace-nowrap truncate max-w-[170px] sm:max-w-[240px]">
              {config.appName}
            </span>
          </button>

          {/* Zone 2: Clean Single-Line Navigation Links */}
          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-7"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'theme-text-accent'
                      : 'theme-text-secondary hover:text-[var(--text-primary)]'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      className="absolute inset-x-0 bottom-0 h-0.5 rounded-full"
                      style={{ backgroundColor: 'var(--accent-color)' }}
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Visible Settings Button & Sign Out */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'settings'
                  ? 'theme-btn-primary'
                  : 'theme-btn-secondary'
              }`}
            >
              <Settings className="w-4 h-4" />
              <span>Configuración</span>
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              title={`Cerrar sesión (${currentUser.displayName})`}
              aria-label="Cerrar sesión"
              className="p-2 theme-text-secondary hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] rounded-lg transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile single-row navigation */}
        <nav
          aria-label="Navegación móvil"
          className="md:hidden border-t theme-border px-4 flex items-center justify-around"
          style={{ backgroundColor: 'var(--surface-bg)' }}
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative py-2.5 px-3 text-xs font-medium whitespace-nowrap ${
                  isActive ? 'theme-text-accent' : 'theme-text-secondary'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    className="absolute inset-x-2 bottom-0 h-0.5 rounded-full"
                    style={{ backgroundColor: 'var(--accent-color)' }}
                  />
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {activeTab === 'calculator' && (
          <CalculatorView
            config={config}
            draft={draft}
            onChangeDraft={handleDraftChange}
            onSaveRecord={handleSaveRecord}
            saving={savingRecord}
            lastSavedMessage={lastSavedMessage}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            config={config}
            records={records}
            onLoadTemplate={handleLoadTemplate}
            onEditRecord={handleEditRecord}
            onDeleteRecord={handleDeleteRecord}
            onGoToCalculator={() => {
              if (!draft.incomes.length) {
                setDraft(createInitialCalculatorDraft());
              }
              setActiveTab('calculator');
            }}
          />
        )}

        {activeTab === 'dashboard' && (
          <DashboardView
            config={config}
            userTheme={currentUser.themePreferences}
            records={records}
            onGoToCalculator={() => setActiveTab('calculator')}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            config={config}
            currentUser={currentUser}
            onUpdateConfig={handleUpdateConfig}
            onUpdateUserTheme={handleUpdateUserTheme}
            onResetUserTheme={handleResetUserTheme}
            onDataRestored={() => loadWorkspaceData(currentUser.id)}
          />
        )}
      </main>
      </div>
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
