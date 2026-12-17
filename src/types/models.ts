export type UserRole = 'admin' | 'user';

export type LogoType = 'default' | 'url' | 'svg' | 'upload';

export type BuiltInFontOption =
  | 'Plus Jakarta Sans'
  | 'Inter'
  | 'Roboto'
  | 'Poppins'
  | 'Montserrat'
  | 'Playfair Display'
  | 'JetBrains Mono';

export type FontFamilyOption = BuiltInFontOption | (string & {});

export interface CustomFontDefinition {
  id: string;
  name: string;
  sourceType: 'file' | 'url';
  /** Base64 data URI for uploaded .ttf/.otf/.woff/.woff2 OR HTTPS stylesheet URL */
  sourceValue: string;
  fileName?: string;
}

export type BackgroundFitMode = 'cover' | 'contain' | 'stretch' | 'repeat';

export type BackgroundPositionMode = 'center' | 'top' | 'bottom';

export interface BackgroundImageConfig {
  enabled: boolean;
  sourceType: 'none' | 'upload' | 'url';
  value: string;
  fit: BackgroundFitMode;
  position: BackgroundPositionMode;
  /** Color veil opacity over the image (0 - 95 %) */
  overlayOpacity: number;
  /** Backdrop blur in pixels (0 - 20 px) */
  blurPx: number;
}

export type BackgroundDecorationType =
  | 'none'
  | 'grid'
  | 'dots'
  | 'diagonals'
  | 'aurora'
  | 'waves';

export interface UserThemePreferences {
  appBg: string;
  surfaceBg: string;
  textPrimary: string;
  textSecondary: string;
  buttonBg: string;
  buttonText: string;
  accentColor: string;
  borderColor: string;
  positiveColor: string;
  negativeColor: string;
  fontFamily: FontFamilyOption;
  customFonts: CustomFontDefinition[];
  appBackground: BackgroundImageConfig;
  surfaceBackground: BackgroundImageConfig;
  decorationType: BackgroundDecorationType;
  /** Decoration opacity (5 - 40 %) */
  decorationOpacity: number;
}

export interface AppConfig {
  id: string;
  appName: string;
  logoType: LogoType;
  logoValue: string;
  currencySymbol: string;
  currencyCode: string;
  createdAt: string;
  updatedAt: string;
}

export interface User {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  passwordHash: string;
  passwordSalt: string;
  themePreferences: UserThemePreferences;
  createdAt: string;
  updatedAt: string;
}

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  themePreferences: UserThemePreferences;
  createdAt: string;
  updatedAt: string;
}

export interface IncomeItem {
  id: string;
  name: string;
  amount: number;
}

export interface ExpenseItem {
  id: string;
  name: string;
  amount: number;
  paid: boolean;
}

export interface BudgetRecord {
  id: string;
  periodName: string;
  date: string;
  incomes: IncomeItem[];
  expenses: ExpenseItem[];
  totalIncome: number;
  totalExpense: number;
  remaining: number;
  halfRemaining: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CalculatorDraft {
  periodName: string;
  incomes: IncomeItem[];
  expenses: ExpenseItem[];
  editingRecordId?: string | null;
}

export interface CreateUserInput {
  username: string;
  displayName: string;
  password: string;
  role: UserRole;
  themePreferences?: Partial<UserThemePreferences>;
}

export interface UpdateUserInput {
  id: string;
  username?: string;
  displayName?: string;
  role?: UserRole;
  newPassword?: string;
  themePreferences?: Partial<UserThemePreferences>;
}

export interface SaveBudgetInput {
  id?: string;
  periodName: string;
  date?: string;
  incomes: IncomeItem[];
  expenses: ExpenseItem[];
  createdBy: string;
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  config: AppConfig;
  users: User[];
  budgets: BudgetRecord[];
  calculatorDraft?: CalculatorDraft;
}

export interface IDataRepository {
  getAppConfig(): Promise<AppConfig>;
  saveAppConfig(
    partial: Partial<Omit<AppConfig, 'id' | 'createdAt' | 'updatedAt'>>,
  ): Promise<AppConfig>;

  hasAnyUser(): Promise<boolean>;
  getUsers(): Promise<PublicUser[]>;
  getUserById(userId: string): Promise<PublicUser | null>;
  createUser(input: CreateUserInput): Promise<PublicUser>;
  updateUser(input: UpdateUserInput): Promise<PublicUser>;
  updateUserTheme(
    userId: string,
    themePreferences: Partial<UserThemePreferences>,
  ): Promise<PublicUser>;
  resetUserTheme(userId: string): Promise<PublicUser>;
  deleteUser(userId: string): Promise<void>;
  authenticate(username: string, password: string): Promise<PublicUser | null>;

  getBudgetRecords(): Promise<BudgetRecord[]>;
  saveBudgetRecord(input: SaveBudgetInput): Promise<BudgetRecord>;
  deleteBudgetRecord(budgetId: string): Promise<void>;

  exportBackup(): Promise<BackupPayload>;
  importBackup(payload: BackupPayload): Promise<void>;
}
