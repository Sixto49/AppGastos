import type {
  AppConfig,
  BackupPayload,
  BudgetRecord,
  CalculatorDraft,
  CreateUserInput,
  ExpenseItem,
  IDataRepository,
  IncomeItem,
  PublicUser,
  SaveBudgetInput,
  UpdateUserInput,
  User,
  UserThemePreferences,
} from '../types/models';
import { generateId, hashPassword, verifyPassword } from '../utils/crypto';
import { getDefaultPeriodName, roundCurrency } from '../utils/formatters';
import {
  DEFAULT_USER_THEME,
  sanitizeThemePreferences,
} from '../utils/theme';

/**
 * ============================================================================
 * CAPA DE DATOS DESACOPLADA — PATRÓN REPOSITORY (src/services/dataService.ts)
 * ============================================================================
 *
 * Toda la interfaz de usuario interactúa EXCLUSIVAMENTE con `IDataRepository`
 * a través del singleton `dataService`.
 *
 * Motor activo: `LocalStorageDataRepository` (100% almacenamiento local +
 * exportación/importación completa en JSON). Todos los métodos retornan
 * `Promise` para permitir reemplazar únicamente este archivo por llamadas
 * REST API hacia un servidor propio con MariaDB sin modificar la UI.
 * ============================================================================
 */

const STORAGE_KEYS = {
  CONFIG: 'hogarclaro_config_v1',
  USERS: 'hogarclaro_users_v1',
  BUDGETS: 'hogarclaro_budgets_v1',
  DRAFT: 'hogarclaro_draft_v1',
} as const;

export const DEFAULT_APP_CONFIG: Omit<AppConfig, 'createdAt' | 'updatedAt'> = {
  id: 'main',
  appName: 'HogarClaro',
  logoType: 'default',
  logoValue: '',
  currencySymbol: '$',
  currencyCode: 'MXN',
};

export function createInitialCalculatorDraft(): CalculatorDraft {
  return {
    periodName: getDefaultPeriodName(),
    incomes: [
      { id: generateId('inc'), name: 'Sueldo 1', amount: 0 },
      { id: generateId('inc'), name: 'Sueldo 2', amount: 0 },
    ],
    expenses: [
      { id: generateId('exp'), name: 'Despensa', amount: 0, paid: false },
      { id: generateId('exp'), name: 'Tarjeta', amount: 0, paid: false },
      { id: generateId('exp'), name: 'Servicios', amount: 0, paid: false },
      { id: generateId('exp'), name: 'Streaming', amount: 0, paid: false },
    ],
    editingRecordId: null,
  };
}

function normalizeUserRecord(raw: User): User {
  return {
    ...raw,
    role: raw.role === 'admin' ? 'admin' : 'user',
    themePreferences: sanitizeThemePreferences(raw.themePreferences),
  };
}

function toPublicUser(user: User): PublicUser {
  const normalized = normalizeUserRecord(user);
  return {
    id: normalized.id,
    username: normalized.username,
    displayName: normalized.displayName,
    role: normalized.role,
    themePreferences: normalized.themePreferences,
    createdAt: normalized.createdAt,
    updatedAt: normalized.updatedAt,
  };
}

function sanitizeIncomes(incomes: IncomeItem[]): IncomeItem[] {
  return incomes.slice(0, 50).map((item) => ({
    id: (item.id || generateId('inc')).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64),
    name: (item.name || 'Ingreso').trim().slice(0, 80) || 'Ingreso',
    amount: roundCurrency(Math.max(0, Number(item.amount) || 0)),
  }));
}

function sanitizeExpenses(expenses: ExpenseItem[]): ExpenseItem[] {
  return expenses.slice(0, 100).map((item) => ({
    id: (item.id || generateId('exp')).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64),
    name: (item.name || 'Gasto').trim().slice(0, 80) || 'Gasto',
    amount: roundCurrency(Math.max(0, Number(item.amount) || 0)),
    paid: Boolean(item.paid),
  }));
}

function validateUsername(username: string): string {
  const clean = username.trim().toLowerCase();
  if (clean.length < 2 || clean.length > 40) {
    throw new Error('El usuario debe tener entre 2 y 40 caracteres.');
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(clean)) {
    throw new Error(
      'El usuario solo puede contener letras, números, puntos, guiones y guión bajo.',
    );
  }
  return clean;
}

function computeBudgetTotals(
  incomes: IncomeItem[],
  expenses: ExpenseItem[],
): {
  totalIncome: number;
  totalExpense: number;
  remaining: number;
  halfRemaining: number;
} {
  const totalIncome = roundCurrency(
    incomes.reduce((acc, item) => acc + (Number(item.amount) || 0), 0),
  );
  const totalExpense = roundCurrency(
    expenses.reduce((acc, item) => acc + (Number(item.amount) || 0), 0),
  );
  const remaining = roundCurrency(totalIncome - totalExpense);
  const halfRemaining = roundCurrency(remaining / 2);
  return { totalIncome, totalExpense, remaining, halfRemaining };
}

/* ============================================================================
 * ADAPTADOR ÚNICO LOCALSTORAGE (Asíncrono con Promises + Respaldo JSON total)
 * ============================================================================ */

class LocalStorageDataRepository implements IDataRepository {
  private readJson<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  private writeJson<T>(key: string, value: T): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      if (
        error instanceof DOMException &&
        (error.name === 'QuotaExceededError' || error.code === 22)
      ) {
        throw new Error(
          'El almacenamiento local del navegador está lleno. Reduce el tamaño o elimina alguna imagen/fuente personalizada e intenta de nuevo.',
        );
      }
      throw error;
    }
  }

  async getAppConfig(): Promise<AppConfig> {
    const now = new Date().toISOString();
    const stored = this.readJson<Partial<AppConfig> | null>(STORAGE_KEYS.CONFIG, null);
    if (!stored) {
      const initial: AppConfig = {
        ...DEFAULT_APP_CONFIG,
        createdAt: now,
        updatedAt: now,
      };
      this.writeJson(STORAGE_KEYS.CONFIG, initial);
      return initial;
    }
    return {
      id: 'main',
      appName: stored.appName || DEFAULT_APP_CONFIG.appName,
      logoType: stored.logoType || DEFAULT_APP_CONFIG.logoType,
      logoValue: stored.logoValue || '',
      currencySymbol: stored.currencySymbol || DEFAULT_APP_CONFIG.currencySymbol,
      currencyCode: stored.currencyCode || DEFAULT_APP_CONFIG.currencyCode,
      createdAt: stored.createdAt || now,
      updatedAt: stored.updatedAt || now,
    };
  }

  async saveAppConfig(
    partial: Partial<Omit<AppConfig, 'id' | 'createdAt' | 'updatedAt'>>,
  ): Promise<AppConfig> {
    const current = await this.getAppConfig();
    const updated: AppConfig = {
      ...current,
      ...partial,
      appName: (partial.appName ?? current.appName).trim().slice(0, 80) || 'HogarClaro',
      logoValue: (partial.logoValue ?? current.logoValue).slice(0, 150000),
      currencySymbol: (partial.currencySymbol ?? current.currencySymbol).trim().slice(0, 8) || '$',
      currencyCode: (partial.currencyCode ?? current.currencyCode).trim().slice(0, 6) || 'MXN',
      id: 'main',
      updatedAt: new Date().toISOString(),
    };
    this.writeJson(STORAGE_KEYS.CONFIG, updated);
    return updated;
  }

  private async getRawUsers(): Promise<User[]> {
    const raw = this.readJson<User[]>(STORAGE_KEYS.USERS, []);
    return raw.map(normalizeUserRecord);
  }

  async hasAnyUser(): Promise<boolean> {
    const users = await this.getRawUsers();
    return users.length > 0;
  }

  async getUsers(): Promise<PublicUser[]> {
    const users = await this.getRawUsers();
    return users.map(toPublicUser);
  }

  async getUserById(userId: string): Promise<PublicUser | null> {
    const users = await this.getRawUsers();
    const found = users.find((u) => u.id === userId);
    return found ? toPublicUser(found) : null;
  }

  async createUser(input: CreateUserInput): Promise<PublicUser> {
    const users = await this.getRawUsers();
    const cleanUsername = validateUsername(input.username);
    if (users.some((u) => u.username.toLowerCase() === cleanUsername)) {
      throw new Error('Ese nombre de usuario ya está registrado.');
    }
    if (input.password.length < 4) {
      throw new Error('La contraseña debe tener al menos 4 caracteres.');
    }
    const { hash, salt } = await hashPassword(input.password);
    const now = new Date().toISOString();
    const newUser: User = {
      id: generateId('usr'),
      username: cleanUsername,
      displayName: input.displayName.trim().slice(0, 80) || cleanUsername,
      role: input.role,
      passwordHash: hash,
      passwordSalt: salt,
      themePreferences: sanitizeThemePreferences(input.themePreferences),
      createdAt: now,
      updatedAt: now,
    };
    this.writeJson(STORAGE_KEYS.USERS, [...users, newUser]);
    return toPublicUser(newUser);
  }

  async updateUser(input: UpdateUserInput): Promise<PublicUser> {
    const users = await this.getRawUsers();
    const idx = users.findIndex((u) => u.id === input.id);
    if (idx === -1) {
      throw new Error('Usuario no encontrado.');
    }
    const existing = users[idx];
    const nextUsername = input.username
      ? validateUsername(input.username)
      : existing.username;

    if (
      nextUsername !== existing.username &&
      users.some((u) => u.id !== input.id && u.username.toLowerCase() === nextUsername)
    ) {
      throw new Error('Ese nombre de usuario ya está en uso.');
    }

    if (existing.role === 'admin' && input.role === 'user') {
      const adminCount = users.filter((u) => u.role === 'admin').length;
      if (adminCount <= 1) {
        throw new Error('Debe existir al menos un usuario Administrador.');
      }
    }

    let passwordHash = existing.passwordHash;
    let passwordSalt = existing.passwordSalt;
    if (input.newPassword && input.newPassword.length > 0) {
      if (input.newPassword.length < 4) {
        throw new Error('La nueva contraseña debe tener al menos 4 caracteres.');
      }
      const hashed = await hashPassword(input.newPassword);
      passwordHash = hashed.hash;
      passwordSalt = hashed.salt;
    }

    const themePreferences = input.themePreferences
      ? sanitizeThemePreferences({
          ...existing.themePreferences,
          ...input.themePreferences,
        })
      : existing.themePreferences;

    const updated: User = {
      ...existing,
      username: nextUsername,
      displayName:
        (input.displayName ?? existing.displayName).trim().slice(0, 80) || nextUsername,
      role: input.role ?? existing.role,
      passwordHash,
      passwordSalt,
      themePreferences,
      updatedAt: new Date().toISOString(),
    };

    const nextUsers = [...users];
    nextUsers[idx] = updated;
    this.writeJson(STORAGE_KEYS.USERS, nextUsers);
    return toPublicUser(updated);
  }

  async updateUserTheme(
    userId: string,
    themePreferences: Partial<UserThemePreferences>,
  ): Promise<PublicUser> {
    return this.updateUser({
      id: userId,
      themePreferences,
    });
  }

  async resetUserTheme(userId: string): Promise<PublicUser> {
    return this.updateUser({
      id: userId,
      themePreferences: { ...DEFAULT_USER_THEME },
    });
  }

  async deleteUser(userId: string): Promise<void> {
    const users = await this.getRawUsers();
    const target = users.find((u) => u.id === userId);
    if (!target) return;
    if (target.role === 'admin') {
      const adminCount = users.filter((u) => u.role === 'admin').length;
      if (adminCount <= 1) {
        throw new Error('No se puede eliminar al único Administrador del sistema.');
      }
    }
    this.writeJson(
      STORAGE_KEYS.USERS,
      users.filter((u) => u.id !== userId),
    );
  }

  async authenticate(username: string, password: string): Promise<PublicUser | null> {
    const clean = username.trim().toLowerCase();
    const users = await this.getRawUsers();
    const matched = users.find((u) => u.username.toLowerCase() === clean);
    if (!matched) return null;
    const ok = await verifyPassword(password, matched.passwordSalt, matched.passwordHash);
    return ok ? toPublicUser(matched) : null;
  }

  async getBudgetRecords(): Promise<BudgetRecord[]> {
    const list = this.readJson<BudgetRecord[]>(STORAGE_KEYS.BUDGETS, []);
    return [...list].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
  }

  async saveBudgetRecord(input: SaveBudgetInput): Promise<BudgetRecord> {
    const list = this.readJson<BudgetRecord[]>(STORAGE_KEYS.BUDGETS, []);
    const incomes = sanitizeIncomes(input.incomes);
    const expenses = sanitizeExpenses(input.expenses);
    const totals = computeBudgetTotals(incomes, expenses);
    const now = new Date().toISOString();
    const periodName = input.periodName.trim().slice(0, 120) || getDefaultPeriodName();

    if (input.id) {
      const idx = list.findIndex((item) => item.id === input.id);
      if (idx !== -1) {
        const updated: BudgetRecord = {
          ...list[idx],
          periodName,
          date: input.date || list[idx].date,
          incomes,
          expenses,
          ...totals,
          updatedAt: now,
        };
        const next = [...list];
        next[idx] = updated;
        this.writeJson(STORAGE_KEYS.BUDGETS, next);
        return updated;
      }
    }

    const record: BudgetRecord = {
      id: input.id || generateId('bdg'),
      periodName,
      date: input.date || now,
      incomes,
      expenses,
      ...totals,
      createdBy: input.createdBy.trim().slice(0, 80) || 'admin',
      createdAt: now,
      updatedAt: now,
    };
    this.writeJson(STORAGE_KEYS.BUDGETS, [record, ...list]);
    return record;
  }

  async deleteBudgetRecord(budgetId: string): Promise<void> {
    const list = this.readJson<BudgetRecord[]>(STORAGE_KEYS.BUDGETS, []);
    this.writeJson(
      STORAGE_KEYS.BUDGETS,
      list.filter((item) => item.id !== budgetId),
    );
  }

  getCalculatorDraft(): CalculatorDraft {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.DRAFT);
      if (!raw) return createInitialCalculatorDraft();
      const parsed = JSON.parse(raw) as CalculatorDraft;
      if (!Array.isArray(parsed.incomes) || !Array.isArray(parsed.expenses)) {
        return createInitialCalculatorDraft();
      }
      return parsed;
    } catch {
      return createInitialCalculatorDraft();
    }
  }

  saveCalculatorDraft(draft: CalculatorDraft): void {
    try {
      localStorage.setItem(STORAGE_KEYS.DRAFT, JSON.stringify(draft));
    } catch {
      // Ignore quota errors on transient draft updates
    }
  }

  async exportBackup(): Promise<BackupPayload> {
    const [config, users, budgets] = await Promise.all([
      this.getAppConfig(),
      this.getRawUsers(),
      this.getBudgetRecords(),
    ]);
    return {
      version: 2,
      exportedAt: new Date().toISOString(),
      config,
      users,
      budgets,
      calculatorDraft: this.getCalculatorDraft(),
    };
  }

  async importBackup(payload: BackupPayload): Promise<void> {
    if (!payload || typeof payload !== 'object') {
      throw new Error('Archivo de respaldo inválido.');
    }

    const hasRecognizedSection =
      Boolean(payload.config) ||
      Array.isArray(payload.users) ||
      Array.isArray(payload.budgets);

    if (!hasRecognizedSection) {
      throw new Error(
        'El archivo JSON no contiene datos válidos de configuración, usuarios o historial.',
      );
    }

    if (payload.config && typeof payload.config.appName === 'string') {
      await this.saveAppConfig({
        appName: payload.config.appName,
        logoType: payload.config.logoType || 'default',
        logoValue: payload.config.logoValue || '',
        currencySymbol: payload.config.currencySymbol || '$',
        currencyCode: payload.config.currencyCode || 'MXN',
      });
    }

    if (Array.isArray(payload.users) && payload.users.length > 0) {
      const now = new Date().toISOString();
      const validUsers: User[] = payload.users
        .filter(
          (u) =>
            u &&
            typeof u.id === 'string' &&
            typeof u.username === 'string' &&
            typeof u.passwordHash === 'string' &&
            typeof u.passwordSalt === 'string',
        )
        .map((u) => ({
          id: u.id,
          username: u.username.trim().toLowerCase().slice(0, 40),
          displayName: (u.displayName || u.username).trim().slice(0, 80),
          role: u.role === 'admin' ? 'admin' : 'user',
          passwordHash: u.passwordHash,
          passwordSalt: u.passwordSalt,
          themePreferences: sanitizeThemePreferences(u.themePreferences),
          createdAt: u.createdAt || now,
          updatedAt: u.updatedAt || now,
        }));

      if (validUsers.length > 0) {
        this.writeJson(STORAGE_KEYS.USERS, validUsers);
      }
    }

    if (Array.isArray(payload.budgets)) {
      const now = new Date().toISOString();
      const sanitized: BudgetRecord[] = payload.budgets
        .filter((b) => b && typeof b.periodName === 'string')
        .map((b) => {
          const incomes = sanitizeIncomes(Array.isArray(b.incomes) ? b.incomes : []);
          const expenses = sanitizeExpenses(Array.isArray(b.expenses) ? b.expenses : []);
          const totals = computeBudgetTotals(incomes, expenses);
          return {
            id: b.id || generateId('bdg'),
            periodName: b.periodName.slice(0, 120),
            date: b.date || now,
            incomes,
            expenses,
            ...totals,
            createdBy: b.createdBy || 'admin',
            createdAt: b.createdAt || now,
            updatedAt: b.updatedAt || now,
          };
        });
      this.writeJson(STORAGE_KEYS.BUDGETS, sanitized);
    }

    if (
      payload.calculatorDraft &&
      Array.isArray(payload.calculatorDraft.incomes) &&
      Array.isArray(payload.calculatorDraft.expenses)
    ) {
      this.saveCalculatorDraft({
        periodName:
          payload.calculatorDraft.periodName?.slice(0, 120) || getDefaultPeriodName(),
        incomes: sanitizeIncomes(payload.calculatorDraft.incomes),
        expenses: sanitizeExpenses(payload.calculatorDraft.expenses),
        editingRecordId: payload.calculatorDraft.editingRecordId ?? null,
      });
    }
  }
}

export const dataService = new LocalStorageDataRepository();

/* ============================================================================
 * GUÍA DE MIGRACIÓN A PRODUCCIÓN: SERVIDOR PROPIO + MARIADB (REST API)
 * ============================================================================
 *
 * Para conectar esta aplicación a un backend REST propio respaldado por MariaDB
 * sin tocar un solo componente de la UI:
 *
 * 1. Tablas sugeridas en MariaDB:
 *    - `app_config` (id, app_name, logo_type, logo_value, currency_symbol, currency_code, updated_at)
 *    - `users` (id, username UNIQUE, display_name, role ENUM('admin','user'), password_hash, theme_preferences JSON, created_at, updated_at)
 *    - `budget_records` (id, period_name, record_date, total_income, total_expense, remaining, half_remaining, created_by, created_at, updated_at)
 *    - `budget_incomes` (id, budget_id FK, name, amount)
 *    - `budget_expenses` (id, budget_id FK, name, amount, paid)
 *
 * 2. Implemente `MariaDBRestRepository implements IDataRepository` con `fetch`:
 *    - `GET  /api/config`            -> getAppConfig()
 *    - `PUT  /api/config`            -> saveAppConfig(partial)
 *    - `GET  /api/users/exists`      -> hasAnyUser()
 *    - `GET  /api/users`             -> getUsers()
 *    - `GET  /api/users/:id`         -> getUserById(userId)
 *    - `POST /api/users`             -> createUser(input)
 *    - `PUT  /api/users/:id`         -> updateUser(input)
 *    - `PATCH /api/users/:id/theme`  -> updateUserTheme(userId, themePreferences)
 *    - `DELETE /api/users/:id/theme` -> resetUserTheme(userId)
 *    - `DELETE /api/users/:id`       -> deleteUser(userId)
 *    - `POST /api/auth/login`        -> authenticate(username, password)
 *    - `GET  /api/budgets`           -> getBudgetRecords()
 *    - `POST /api/budgets`           -> saveBudgetRecord(input)
 *    - `DELETE /api/budgets/:id`     -> deleteBudgetRecord(budgetId)
 *    - `GET  /api/backup`            -> exportBackup()
 *    - `POST /api/backup/restore`    -> importBackup(payload)
 *
 * 3. Reemplace únicamente:
 *      export const dataService = new MariaDBRestRepository(import.meta.env.VITE_API_BASE_URL);
 * ============================================================================ */
