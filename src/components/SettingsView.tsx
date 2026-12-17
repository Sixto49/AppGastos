import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Database,
  Download,
  KeyRound,
  Palette,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import type {
  AppConfig,
  BackupPayload,
  LogoType,
  PublicUser,
  UserRole,
  UserThemePreferences,
} from '../types/models';
import { dataService } from '../services/dataService';
import { sanitizeLogoUrl, svgMarkupToSafeDataUri } from '../utils/crypto';
import { formatDateShort } from '../utils/formatters';
import { AppearanceStudio } from './AppearanceStudio';
import { BrandLogo } from './BrandLogo';

interface SettingsViewProps {
  config: AppConfig;
  currentUser: PublicUser;
  onUpdateConfig: (
    patch: Partial<Omit<AppConfig, 'id' | 'createdAt' | 'updatedAt'>>,
  ) => Promise<void>;
  onUpdateUserTheme: (
    patch: Partial<UserThemePreferences>,
  ) => Promise<void>;
  onResetUserTheme: () => Promise<void>;
  onDataRestored: () => Promise<void>;
}

type SettingsSection = 'appearance' | 'brand' | 'users' | 'backup';

export function SettingsView({
  config,
  currentUser,
  onUpdateConfig,
  onUpdateUserTheme,
  onResetUserTheme,
  onDataRestored,
}: SettingsViewProps) {
  const [section, setSection] = useState<SettingsSection>('appearance');

  // Brand state
  const [appName, setAppName] = useState(config.appName);
  const [currencySymbol, setCurrencySymbol] = useState(config.currencySymbol);
  const [currencyCode, setCurrencyCode] = useState(config.currencyCode);
  const [logoType, setLogoType] = useState<LogoType>(config.logoType);
  const [logoValue, setLogoValue] = useState(config.logoValue);
  const [brandMessage, setBrandMessage] = useState<string | null>(null);
  const [brandError, setBrandError] = useState<string | null>(null);
  const [savingBrand, setSavingBrand] = useState(false);

  // User management state
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [userError, setUserError] = useState<string | null>(null);
  const [userNotice, setUserNotice] = useState<string | null>(null);

  // Create user form
  const [showNewUserForm, setShowNewUserForm] = useState(false);
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('user');

  // Edit user state
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('user');
  const [editPassword, setEditPassword] = useState('');
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  // Self password change (non-admin)
  const [selfPassword, setSelfPassword] = useState('');
  const [selfPasswordConfirm, setSelfPasswordConfirm] = useState('');

  // Backup state
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const logoUploadRef = useRef<HTMLInputElement | null>(null);

  const isAdmin = currentUser.role === 'admin';

  useEffect(() => {
    setAppName(config.appName);
    setCurrencySymbol(config.currencySymbol);
    setCurrencyCode(config.currencyCode);
    setLogoType(config.logoType);
    setLogoValue(config.logoValue);
  }, [config]);

  const loadUsers = async () => {
    setUsersLoading(true);
    try {
      const list = await dataService.getUsers();
      setUsers(list);
    } catch (err) {
      setUserError(
        err instanceof Error ? err.message : 'No se pudieron cargar los usuarios.',
      );
    } finally {
      setUsersLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
  }, []);

  const handleSaveBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    setBrandError(null);
    setBrandMessage(null);

    if (!appName.trim()) {
      setBrandError('El nombre de la aplicación no puede estar vacío.');
      return;
    }

    if (logoType === 'url' && logoValue.trim() && !sanitizeLogoUrl(logoValue)) {
      setBrandError('Ingresa una URL válida que comience con https:// o http://.');
      return;
    }

    if (logoType === 'svg' && logoValue.trim() && !svgMarkupToSafeDataUri(logoValue)) {
      setBrandError(
        'El código SVG no es válido. Asegúrate de pegar una etiqueta <svg>...</svg>.',
      );
      return;
    }

    setSavingBrand(true);
    try {
      await onUpdateConfig({
        appName: appName.trim(),
        logoType,
        logoValue: logoType === 'default' ? '' : logoValue.trim(),
        currencySymbol: currencySymbol.trim() || '$',
        currencyCode: currencyCode.trim().toUpperCase() || 'MXN',
      });
      setBrandMessage('Configuración de marca guardada correctamente.');
    } catch (err) {
      setBrandError(
        err instanceof Error ? err.message : 'Error al guardar la configuración.',
      );
    } finally {
      setSavingBrand(false);
    }
  };

  const handleLogoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBrandError(null);

    if (file.size > 110 * 1024) {
      setBrandError('La imagen debe pesar menos de 110 KB para mantener la app rápida.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (file.type === 'image/svg+xml' && result.startsWith('data:image/svg+xml')) {
        const textReader = new FileReader();
        textReader.onload = () => {
          const rawSvg = typeof textReader.result === 'string' ? textReader.result : '';
          if (svgMarkupToSafeDataUri(rawSvg)) {
            setLogoType('svg');
            setLogoValue(rawSvg);
          } else {
            setBrandError('El archivo SVG no pudo validarse.');
          }
        };
        textReader.readAsText(file);
        return;
      }

      if (sanitizeLogoUrl(result)) {
        setLogoType('upload');
        setLogoValue(result);
      } else {
        setBrandError('Formato de imagen no soportado. Usa PNG, JPG, WebP o SVG.');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserError(null);
    setUserNotice(null);
    try {
      await dataService.createUser({
        displayName: newDisplayName.trim() || newUsername.trim(),
        username: newUsername.trim(),
        password: newPassword,
        role: newRole,
      });
      setNewDisplayName('');
      setNewUsername('');
      setNewPassword('');
      setNewRole('user');
      setShowNewUserForm(false);
      setUserNotice('Usuario creado correctamente con tema independiente por defecto.');
      await loadUsers();
    } catch (err) {
      setUserError(err instanceof Error ? err.message : 'No se pudo crear el usuario.');
    }
  };

  const startEditUser = (u: PublicUser) => {
    setEditingUserId(u.id);
    setEditDisplayName(u.displayName);
    setEditRole(u.role);
    setEditPassword('');
    setUserError(null);
    setUserNotice(null);
  };

  const handleSaveEditUser = async (userId: string) => {
    setUserError(null);
    setUserNotice(null);
    try {
      await dataService.updateUser({
        id: userId,
        displayName: editDisplayName.trim(),
        role: editRole,
        newPassword: editPassword || undefined,
      });
      setEditingUserId(null);
      setEditPassword('');
      setUserNotice('Cambios de usuario guardados.');
      await loadUsers();
    } catch (err) {
      setUserError(
        err instanceof Error ? err.message : 'No se pudo actualizar el usuario.',
      );
    }
  };

  const handleDeleteUser = async (userId: string) => {
    setUserError(null);
    setUserNotice(null);
    try {
      await dataService.deleteUser(userId);
      setConfirmDeleteUserId(null);
      setUserNotice('Usuario eliminado.');
      await loadUsers();
    } catch (err) {
      setUserError(
        err instanceof Error ? err.message : 'No se pudo eliminar el usuario.',
      );
    }
  };

  const handleSelfPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserError(null);
    setUserNotice(null);
    if (selfPassword.length < 4) {
      setUserError('La contraseña debe tener al menos 4 caracteres.');
      return;
    }
    if (selfPassword !== selfPasswordConfirm) {
      setUserError('Las contraseñas no coinciden.');
      return;
    }
    try {
      await dataService.updateUser({
        id: currentUser.id,
        newPassword: selfPassword,
      });
      setSelfPassword('');
      setSelfPasswordConfirm('');
      setUserNotice('Tu contraseña se actualizó correctamente.');
    } catch (err) {
      setUserError(
        err instanceof Error ? err.message : 'Error al actualizar la contraseña.',
      );
    }
  };

  const handleExportJson = async () => {
    setBackupError(null);
    setBackupMessage(null);
    try {
      const payload = await dataService.exportBackup();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `respaldo-${config.appName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')}-${stamp}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setBackupMessage(
        `Respaldo JSON exportado (${payload.users.length} usuarios con preferencias visuales y ${payload.budgets.length} cortes).`,
      );
    } catch (err) {
      setBackupError(
        err instanceof Error ? err.message : 'No se pudo exportar el respaldo.',
      );
    }
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupError(null);
    setBackupMessage(null);

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupPayload;
      await dataService.importBackup(parsed);
      await onDataRestored();
      await loadUsers();
      setBackupMessage(
        'Respaldo JSON restaurado correctamente (usuarios, temas individuales, historial y configuración global).',
      );
    } catch (err) {
      setBackupError(
        err instanceof Error
          ? err.message
          : 'El archivo seleccionado no es un respaldo JSON válido.',
      );
    } finally {
      e.target.value = '';
    }
  };

  const sectionTabs: { id: SettingsSection; label: string; icon: React.ReactNode }[] = [
    { id: 'appearance', label: 'Apariencia', icon: <Palette className="w-4 h-4" /> },
    { id: 'brand', label: 'Marca', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'users', label: 'Usuarios', icon: <Users className="w-4 h-4" /> },
    { id: 'backup', label: 'Respaldo JSON', icon: <Database className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight theme-text-primary">
            Configuración
          </h1>
          <p className="text-sm theme-text-secondary mt-0.5">
            Sesión de {currentUser.displayName} (@{currentUser.username}) ·{' '}
            {isAdmin ? 'Administrador' : 'Usuario estándar'}
          </p>
        </div>

        {/* Clean segmented section navigation */}
        <div
          role="tablist"
          aria-label="Secciones de configuración"
          className="inline-flex flex-wrap items-center gap-1 p-1 theme-surface-subtle border theme-border rounded-lg self-start sm:self-auto"
        >
          {sectionTabs.map((tab) => {
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setSection(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'theme-btn-primary'
                    : 'theme-text-secondary hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SECTION 1: PER-USER APPEARANCE STUDIO */}
      {section === 'appearance' && (
        <AppearanceStudio
          currentUser={currentUser}
          currencySymbol={config.currencySymbol}
          onUpdateUserTheme={onUpdateUserTheme}
          onResetUserTheme={onResetUserTheme}
        />
      )}

      {/* SECTION 2: GLOBAL BRANDING */}
      {section === 'brand' && (
        <section className="theme-surface rounded-xl p-6 space-y-6">
          <form onSubmit={handleSaveBrand} className="space-y-5">
            <div>
              <h2 className="text-base font-semibold theme-text-primary">
                Identidad y marca global
              </h2>
              <p className="text-xs theme-text-secondary mt-0.5">
                El nombre, moneda y logotipo se muestran en la barra superior para todos
                los usuarios
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              <div className="sm:col-span-7">
                <label
                  htmlFor="brand-app-name"
                  className="block text-sm font-medium theme-text-primary mb-1.5"
                >
                  Nombre de la aplicación
                </label>
                <input
                  id="brand-app-name"
                  type="text"
                  maxLength={80}
                  value={appName}
                  onChange={(e) => setAppName(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg theme-input"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="brand-currency-symbol"
                  className="block text-sm font-medium theme-text-primary mb-1.5"
                >
                  Símbolo
                </label>
                <input
                  id="brand-currency-symbol"
                  type="text"
                  maxLength={8}
                  value={currencySymbol}
                  onChange={(e) => setCurrencySymbol(e.target.value)}
                  className="w-full px-3 py-2 text-sm numeric-tabular rounded-lg theme-input"
                />
              </div>

              <div className="sm:col-span-3">
                <label
                  htmlFor="brand-currency-code"
                  className="block text-sm font-medium theme-text-primary mb-1.5"
                >
                  Moneda
                </label>
                <input
                  id="brand-currency-code"
                  type="text"
                  maxLength={6}
                  value={currencyCode}
                  onChange={(e) => setCurrencyCode(e.target.value)}
                  className="w-full px-3 py-2 text-sm numeric-tabular uppercase rounded-lg theme-input"
                />
              </div>
            </div>

            {/* Logo configuration */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-4">
                <label className="text-sm font-medium theme-text-primary">
                  Logotipo
                </label>
                <div className="flex items-center gap-2.5">
                  <span className="text-xs theme-text-secondary">Vista previa:</span>
                  <BrandLogo
                    config={{ appName, logoType, logoValue }}
                    size="md"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'default', label: 'Predeterminado' },
                    { id: 'url', label: 'Pegar URL' },
                    { id: 'svg', label: 'Pegar SVG' },
                    { id: 'upload', label: 'Subir archivo' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setLogoType(opt.id);
                      if (opt.id === 'default') setLogoValue('');
                      if (opt.id === 'upload') logoUploadRef.current?.click();
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      logoType === opt.id
                        ? 'theme-highlight-accent theme-text-accent'
                        : 'theme-border theme-text-secondary hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
                <input
                  ref={logoUploadRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleLogoFileUpload}
                  className="hidden"
                />
              </div>

              {logoType === 'url' && (
                <input
                  type="url"
                  value={logoValue}
                  onChange={(e) => setLogoValue(e.target.value)}
                  placeholder="https://ejemplo.com/mi-logo.png"
                  className="w-full px-3.5 py-2 text-sm rounded-lg theme-input"
                />
              )}

              {logoType === 'svg' && (
                <textarea
                  rows={4}
                  value={logoValue}
                  onChange={(e) => setLogoValue(e.target.value)}
                  placeholder='<svg viewBox="0 0 24 24" ...>...</svg>'
                  className="w-full px-3.5 py-2 text-xs font-mono rounded-lg theme-input"
                />
              )}

              {logoType === 'upload' && (
                <div>
                  <button
                    type="button"
                    onClick={() => logoUploadRef.current?.click()}
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium theme-btn-secondary rounded-lg"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Seleccionar otra imagen (máx. 110 KB)
                  </button>
                </div>
              )}
            </div>

            {brandError && (
              <p className="text-sm theme-text-negative">{brandError}</p>
            )}
            {brandMessage && (
              <p className="inline-flex items-center gap-1.5 text-sm theme-text-positive">
                <Check className="w-4 h-4" />
                {brandMessage}
              </p>
            )}

            <div className="pt-1">
              <button
                type="submit"
                disabled={savingBrand}
                className="px-4 py-2 text-sm font-semibold theme-btn-primary disabled:opacity-60 rounded-lg"
              >
                {savingBrand ? 'Guardando...' : 'Guardar identidad'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* SECTION 3: USER MANAGEMENT */}
      {section === 'users' && (
        <section className="theme-surface rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Users className="w-5 h-5 theme-text-accent shrink-0" />
              <div>
                <h2 className="text-base font-semibold theme-text-primary">
                  Administración de usuarios
                </h2>
                <p className="text-xs theme-text-secondary mt-0.5">
                  {isAdmin
                    ? 'Cada usuario cuenta con sus propias preferencias de colores y tipografía'
                    : 'Sesión activa como Usuario estándar · Puedes actualizar tu contraseña'}
                </p>
              </div>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setShowNewUserForm((prev) => !prev);
                  setUserError(null);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold theme-btn-primary rounded-lg whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                <Plus className="w-4 h-4" />
                Nuevo usuario
              </button>
            )}
          </div>

          {userError && (
            <div className="px-3.5 py-2.5 text-sm theme-alert-negative rounded-lg">
              {userError}
            </div>
          )}
          {userNotice && (
            <div className="px-3.5 py-2.5 text-sm theme-alert-positive rounded-lg flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              {userNotice}
            </div>
          )}

          {isAdmin ? (
            <>
              {showNewUserForm && (
                <form
                  onSubmit={handleCreateUser}
                  className="p-4 rounded-xl theme-surface-subtle border theme-border space-y-4"
                >
                  <p className="text-sm font-semibold theme-text-primary">
                    Registrar nueva cuenta
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={newDisplayName}
                      onChange={(e) => setNewDisplayName(e.target.value)}
                      placeholder="Nombre completo"
                      className="px-3 py-2 text-sm rounded-lg theme-input"
                    />
                    <input
                      type="text"
                      required
                      value={newUsername}
                      onChange={(e) => setNewUsername(e.target.value)}
                      placeholder="Usuario (ej. carlos)"
                      className="px-3 py-2 text-sm rounded-lg theme-input"
                    />
                    <input
                      type="password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Contraseña (mín. 4 caracteres)"
                      className="px-3 py-2 text-sm rounded-lg theme-input"
                    />
                    <select
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value as UserRole)}
                      aria-label="Rol del usuario"
                      className="px-3 py-2 text-sm rounded-lg theme-input"
                    >
                      <option value="user">Usuario estándar</option>
                      <option value="admin">Administrador</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-semibold theme-btn-primary rounded-lg"
                    >
                      Crear usuario
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowNewUserForm(false)}
                      className="px-3.5 py-2 text-xs font-medium theme-btn-outline rounded-lg"
                    >
                      Cancelar
                    </button>
                  </div>
                </form>
              )}

              <div className="theme-divider border-t theme-border">
                {usersLoading ? (
                  <p className="py-6 text-sm theme-text-secondary">
                    Cargando usuarios...
                  </p>
                ) : (
                  users.map((u) => {
                    const isEditing = editingUserId === u.id;
                    const isSelf = u.id === currentUser.id;
                    const isConfirmingDel = confirmDeleteUserId === u.id;

                    return (
                      <div key={u.id} className="py-4">
                        {isEditing ? (
                          <div className="space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                              <input
                                type="text"
                                value={editDisplayName}
                                onChange={(e) => setEditDisplayName(e.target.value)}
                                placeholder="Nombre visible"
                                className="px-3 py-2 text-sm rounded-lg theme-input"
                              />
                              <select
                                value={editRole}
                                onChange={(e) => setEditRole(e.target.value as UserRole)}
                                aria-label="Cambiar rol"
                                className="px-3 py-2 text-sm rounded-lg theme-input"
                              >
                                <option value="admin">Administrador</option>
                                <option value="user">Usuario estándar</option>
                              </select>
                              <input
                                type="password"
                                value={editPassword}
                                onChange={(e) => setEditPassword(e.target.value)}
                                placeholder="Nueva contraseña (opcional)"
                                className="px-3 py-2 text-sm rounded-lg theme-input"
                              />
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleSaveEditUser(u.id)}
                                className="px-3.5 py-1.5 text-xs font-semibold theme-btn-primary rounded-lg"
                              >
                                Guardar cambios
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingUserId(null)}
                                className="px-3 py-1.5 text-xs font-medium theme-btn-outline rounded-lg"
                              >
                                Cancelar
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold theme-text-primary">
                                {u.displayName}
                                {isSelf && (
                                  <span className="ml-2 text-xs font-normal theme-text-accent">
                                    (Sesión actual)
                                  </span>
                                )}
                              </p>
                              <p className="text-xs theme-text-secondary mt-0.5">
                                @{u.username} ·{' '}
                                {u.role === 'admin'
                                  ? 'Administrador'
                                  : 'Usuario estándar'}{' '}
                                · Fuente: {u.themePreferences.fontFamily} · Alta:{' '}
                                {formatDateShort(u.createdAt)}
                              </p>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {isConfirmingDel ? (
                                <>
                                  <span className="text-xs theme-text-negative">
                                    ¿Eliminar?
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteUser(u.id)}
                                    className="px-2.5 py-1 text-xs font-semibold text-white rounded-md"
                                    style={{ backgroundColor: 'var(--negative-color)' }}
                                  >
                                    Sí
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteUserId(null)}
                                    className="px-2.5 py-1 text-xs font-medium theme-btn-secondary rounded-md"
                                  >
                                    No
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => startEditUser(u)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium theme-btn-outline rounded-lg"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                    Editar / Contraseña
                                  </button>
                                  {!isSelf && (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteUserId(u.id)}
                                      aria-label={`Eliminar a ${u.displayName}`}
                                      className="p-2 theme-text-secondary hover:text-[var(--negative-color)] hover:bg-[var(--negative-soft)] rounded-lg transition-colors"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            <form
              onSubmit={handleSelfPasswordChange}
              className="space-y-3 pt-2 border-t theme-border"
            >
              <div className="flex items-center gap-2 text-sm font-medium theme-text-primary">
                <KeyRound className="w-4 h-4 theme-text-accent" />
                Cambiar mi contraseña
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="password"
                  required
                  value={selfPassword}
                  onChange={(e) => setSelfPassword(e.target.value)}
                  placeholder="Nueva contraseña"
                  className="px-3.5 py-2 text-sm rounded-lg theme-input"
                />
                <input
                  type="password"
                  required
                  value={selfPasswordConfirm}
                  onChange={(e) => setSelfPasswordConfirm(e.target.value)}
                  placeholder="Confirmar contraseña"
                  className="px-3.5 py-2 text-sm rounded-lg theme-input"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold theme-btn-primary rounded-lg"
              >
                Actualizar contraseña
              </button>
            </form>
          )}
        </section>
      )}

      {/* SECTION 4: LOCAL STORAGE + COMPLETE JSON BACKUP */}
      {section === 'backup' && (
        <section className="theme-surface rounded-xl p-6 space-y-6">
          <div>
            <h2 className="text-base font-semibold theme-text-primary">
              Respaldo completo en JSON (Almacenamiento local)
            </h2>
            <p className="text-xs theme-text-secondary mt-1 leading-relaxed max-w-2xl">
              Todos tus datos viven localmente en tu navegador mediante la capa
              desacoplada de repositorio. Exporta un archivo .json para respaldar o
              transferir tus usuarios, las preferencias visuales individuales de cada
              cuenta, el historial completo de cálculos, tu borrador actual y la
              configuración global.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold theme-btn-primary rounded-lg whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Exportar respaldo completo (.json)
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium theme-btn-secondary rounded-lg whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              Importar y restaurar (.json)
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportJson}
              className="hidden"
            />
          </div>

          <div className="pt-5 border-t theme-border grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs theme-text-secondary">
            <div>
              <p className="font-semibold theme-text-primary">Usuarios y temas</p>
              <p className="mt-0.5">
                Conserva contraseñas cifradas, roles y los colores/fuentes de cada cuenta.
              </p>
            </div>
            <div>
              <p className="font-semibold theme-text-primary">Historial y borrador</p>
              <p className="mt-0.5">
                Incluye todos los cortes guardados y la estructura activa de tu calculadora.
              </p>
            </div>
            <div>
              <p className="font-semibold theme-text-primary">Configuración global</p>
              <p className="mt-0.5">
                Restaura el nombre de la aplicación, moneda y logotipo personalizado.
              </p>
            </div>
          </div>

          {backupError && (
            <div className="px-3.5 py-2.5 text-sm theme-alert-negative rounded-lg">
              {backupError}
            </div>
          )}
          {backupMessage && (
            <div className="px-3.5 py-2.5 text-sm theme-alert-positive rounded-lg flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{backupMessage}</span>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
