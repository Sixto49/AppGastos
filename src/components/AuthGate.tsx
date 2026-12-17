import React, { useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck, User as UserIcon } from 'lucide-react';
import type { AppConfig, PublicUser } from '../types/models';
import { dataService } from '../services/dataService';
import { BrandLogo } from './BrandLogo';

interface AuthGateProps {
  mode: 'setup' | 'login';
  config: AppConfig;
  onAuthenticated: (user: PublicUser) => void;
}

export function AuthGate({
  mode,
  config,
  onAuthenticated,
}: AuthGateProps) {
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isSetup = mode === 'setup';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!username.trim() || !password) {
      setError('Ingresa tu usuario y contraseña para continuar.');
      return;
    }

    if (isSetup) {
      if (password.length < 4) {
        setError('La contraseña debe tener al menos 4 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Las contraseñas no coinciden.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (isSetup) {
        const createdAdmin = await dataService.createUser({
          username: username.trim(),
          displayName: displayName.trim() || username.trim(),
          password,
          role: 'admin',
        });
        onAuthenticated(createdAdmin);
      } else {
        const user = await dataService.authenticate(username.trim(), password);
        if (!user) {
          setError('Usuario o contraseña incorrectos.');
          return;
        }
        onAuthenticated(user);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo completar la operación.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen theme-app flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BrandLogo config={config} size="md" />
          <span className="text-lg font-semibold tracking-tight whitespace-nowrap theme-text-primary">
            {config.appName}
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <section className="lg:col-span-6 space-y-6">
            <p className="text-sm font-medium theme-text-accent">
              {isSetup ? 'Configuración inicial privada' : 'Acceso privado del hogar'}
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight theme-text-primary leading-tight [text-wrap:balance]">
              {isSetup
                ? 'Crea la cuenta del Administrador para comenzar'
                : 'Control claro de tus ingresos y gastos quincenales'}
            </h1>
            <p className="text-base theme-text-secondary leading-relaxed max-w-xl">
              {isSetup
                ? 'No se encontró ningún usuario registrado. Configura las credenciales principales para administrar presupuestos, historial de cortes y cuentas con apariencia independiente.'
                : 'Calcula tu saldo total, controla cada rubro de gasto, divide el restante al instante y personaliza tus propios colores y tipografía al iniciar sesión.'}
            </p>

            <div className="pt-4 border-t theme-border grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div>
                <p className="text-sm font-semibold theme-text-primary">
                  Cálculo inmediato
                </p>
                <p className="text-xs theme-text-secondary mt-1 leading-relaxed">
                  Totales de ingresos, gastos, restante y mitad exacta en vivo.
                </p>
              </div>
              <div>
                <p className="text-sm font-semibold theme-text-primary">
                  Apariencia por usuario
                </p>
                <p className="text-xs theme-text-secondary mt-1 leading-relaxed">
                  Cada cuenta guarda sus propios colores y tipografía de forma independiente.
                </p>
              </div>
              <div>
                <p className="text-sm font-semibold theme-text-primary">
                  Almacenamiento local
                </p>
                <p className="text-xs theme-text-secondary mt-1 leading-relaxed">
                  Datos privados en tu navegador con respaldo y restauración completa en JSON.
                </p>
              </div>
            </div>
          </section>

          <section className="lg:col-span-6">
            <div className="theme-surface rounded-2xl p-6 sm:p-8">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-xl theme-highlight-accent theme-text-accent flex items-center justify-center shrink-0">
                  {isSetup ? (
                    <ShieldCheck className="w-5 h-5" />
                  ) : (
                    <Lock className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h2 className="text-lg font-semibold theme-text-primary">
                    {isSetup ? 'Primer uso: Cuenta Administrador' : 'Iniciar sesión'}
                  </h2>
                  <p className="text-xs theme-text-secondary">
                    {isSetup
                      ? 'Esta cuenta tendrá permisos completos de administración'
                      : 'Ingresa tus credenciales locales para cargar tu espacio y tu tema'}
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {isSetup && (
                  <div>
                    <label
                      htmlFor="setup-display-name"
                      className="block text-sm font-medium theme-text-primary mb-1.5"
                    >
                      Nombre visible
                    </label>
                    <input
                      id="setup-display-name"
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Ej. Laura Méndez"
                      maxLength={80}
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg theme-input"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-username"
                    className="block text-sm font-medium theme-text-primary mb-1.5"
                  >
                    Usuario
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 theme-text-secondary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-username"
                      type="text"
                      autoComplete="username"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={isSetup ? 'Ej. admin' : 'Tu nombre de usuario'}
                      maxLength={40}
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-lg theme-input"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-sm font-medium theme-text-primary mb-1.5"
                  >
                    Contraseña
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 theme-text-secondary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={isSetup ? 'new-password' : 'current-password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={isSetup ? 'Mínimo 4 caracteres' : 'Tu contraseña'}
                      className="w-full pl-10 pr-10 py-2.5 text-sm rounded-lg theme-input"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 theme-text-secondary hover:opacity-80 transition-opacity"
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {isSetup && (
                  <div>
                    <label
                      htmlFor="setup-confirm-password"
                      className="block text-sm font-medium theme-text-primary mb-1.5"
                    >
                      Confirmar contraseña
                    </label>
                    <input
                      id="setup-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repite la contraseña"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg theme-input"
                    />
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="px-3.5 py-2.5 text-sm theme-alert-negative rounded-lg"
                  >
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg theme-btn-primary disabled:opacity-60 mt-2"
                >
                  {submitting
                    ? 'Procesando...'
                    : isSetup
                      ? 'Crear cuenta de Administrador'
                      : 'Entrar a la aplicación'}
                </button>
              </form>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
