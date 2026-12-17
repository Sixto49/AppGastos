import type {
  AppConfig,
  BackupPayload,
  BudgetRecord,
  CalculatorDraft,
  CreateUserInput,
  IDataRepository,
  PublicUser,
  SaveBudgetInput,
  UpdateUserInput,
  UserThemePreferences,
} from '../types/models';
import { generateId } from '../utils/crypto';
import { getDefaultPeriodName } from '../utils/formatters';
import {
  DEFAULT_USER_THEME,
  sanitizeThemePreferences,
} from '../utils/theme';

const DRAFT_KEY = 'hogarclaro_draft_v1';
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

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

function normalizePublicUser(user: PublicUser): PublicUser {
  return {
    ...user,
    role: user.role === 'admin' ? 'admin' : 'user',
    themePreferences: sanitizeThemePreferences(user.themePreferences),
  };
}

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error((data && data.error) || `Error en la petición (${res.status})`);
  }
  return data as T;
}

class MariaDBRestRepository implements IDataRepository {
  async getAppConfig(): Promise<AppConfig> {
    return apiFetch<AppConfig>('/config');
  }

  async saveAppConfig(
    partial: Partial<Omit<AppConfig, 'id' | 'createdAt' | 'updatedAt'>>,
  ): Promise<AppConfig> {
    return apiFetch<AppConfig>('/config', {
      method: 'PUT',
      body: JSON.stringify(partial),
    });
  }

  async hasAnyUser(): Promise<boolean> {
    const res = await apiFetch<{ exists: boolean }>('/users/exists');
    return Boolean(res.exists);
  }

  async getUsers(): Promise<PublicUser[]> {
    const users = await apiFetch<PublicUser[]>('/users');
    return users.map(normalizePublicUser);
  }

  async getUserById(userId: string): Promise<PublicUser | null> {
    try {
      const user = await apiFetch<PublicUser | null>(`/users/${encodeURIComponent(userId)}`);
      return user ? normalizePublicUser(user) : null;
    } catch {
      return null;
    }
  }

  async createUser(input: CreateUserInput): Promise<PublicUser> {
    const user = await apiFetch<PublicUser>('/users', {
      method: 'POST',
      body: JSON.stringify({
        ...input,
        themePreferences: sanitizeThemePreferences(input.themePreferences),
      }),
    });
    return normalizePublicUser(user);
  }

  async updateUser(input: UpdateUserInput): Promise<PublicUser> {
    const user = await apiFetch<PublicUser>(`/users/${encodeURIComponent(input.id)}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
    return normalizePublicUser(user);
  }

  async updateUserTheme(
    userId: string,
    themePreferences: Partial<UserThemePreferences>,
  ): Promise<PublicUser> {
    const user = await apiFetch<PublicUser>(`/users/${encodeURIComponent(userId)}/theme`, {
      method: 'PATCH',
      body: JSON.stringify(themePreferences),
    });
    return normalizePublicUser(user);
  }

  async resetUserTheme(userId: string): Promise<PublicUser> {
    const user = await apiFetch<PublicUser>(`/users/${encodeURIComponent(userId)}/theme`, {
      method: 'DELETE',
    });
    return normalizePublicUser(
      await this.updateUser({ id: userId, themePreferences: { ...DEFAULT_USER_THEME } }),
    );
  }

  async deleteUser(userId: string): Promise<void> {
    await apiFetch<void>(`/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    });
  }

  async authenticate(username: string, password: string): Promise<PublicUser | null> {
    const user = await apiFetch<PublicUser | null>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    return user ? normalizePublicUser(user) : null;
  }

  async getBudgetRecords(): Promise<BudgetRecord[]> {
    return apiFetch<BudgetRecord[]>('/budgets');
  }

  async saveBudgetRecord(input: SaveBudgetInput): Promise<BudgetRecord> {
    return apiFetch<BudgetRecord>('/budgets', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async deleteBudgetRecord(budgetId: string): Promise<void> {
    await apiFetch<void>(`/budgets/${encodeURIComponent(budgetId)}`, {
      method: 'DELETE',
    });
  }

  getCalculatorDraft(): CalculatorDraft {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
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
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // Ignorar errores de cuota en el borrador temporal
    }
  }

  async exportBackup(): Promise<BackupPayload> {
    const payload = await apiFetch<BackupPayload>('/backup');
    return {
      ...payload,
      calculatorDraft: this.getCalculatorDraft(),
    };
  }

  async importBackup(_payload: BackupPayload): Promise<void> {
    throw new Error(
      'La restauración desde JSON está deshabilitada en modo MariaDB. Usa respaldos SQL de la base de datos.',
    );
  }
}

export const dataService = new MariaDBRestRepository();
