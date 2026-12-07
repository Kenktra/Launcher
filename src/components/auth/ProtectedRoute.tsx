import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldOff } from 'lucide-react';
import type { UserRoleName } from '@shared/types';
import { useAuthStore } from '@/stores/authStore';

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: UserRoleName[];
  requiredPermission?: string;
}

export function ProtectedRoute({
  children,
  allowedRoles,
  requiredPermission,
}: ProtectedRouteProps) {
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const hasAnyRole = useAuthStore((s) => s.hasAnyRole);
  const hasPermission = useAuthStore((s) => s.hasPermission);

  if (!user || !accessToken) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  const roleCheckFailed = allowedRoles && allowedRoles.length > 0 && !hasAnyRole(allowedRoles);
  const permissionCheckFailed = requiredPermission && !hasPermission(requiredPermission);

  if (roleCheckFailed || permissionCheckFailed) {
    return (
      <div className="mx-auto my-12 max-w-lg rounded-xl border border-red-500/30 bg-surface p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-red-500/30 bg-red-500/10 text-red-400">
          <ShieldOff className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-lg font-semibold text-ink-primary">Accès non autorisé</h1>
        <p className="mt-2 text-sm text-ink-secondary">
          Votre compte (<span className="font-mono text-ink-primary">{user.userName}</span>) ne
          dispose pas des rôles ou permissions nécessaires pour accéder à cette section.
        </p>
        {allowedRoles ? (
          <p className="mt-2 font-mono text-xs text-ink-muted">
            Rôles requis : {allowedRoles.join(', ')}
          </p>
        ) : null}
        <div className="mt-6 flex justify-center gap-3">
          <Link
            to="/"
            className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-contrast transition-colors hover:bg-accent-hover"
          >
            Retour à l'accueil
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
