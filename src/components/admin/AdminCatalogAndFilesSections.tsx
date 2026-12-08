import { useEffect, useState } from 'react';
import { CheckCircle2, HardDrive, RefreshCw } from 'lucide-react';
import { adminApi, type AdminStorageStatsDto } from '@/api/endpoints';
import { formatBytes } from '@/config/env';

export function AdminStorageSection() {
  const [storage, setStorage] = useState<AdminStorageStatsDto | null>(null);
  const [loading, setLoading] = useState(true);

  const loadStorage = async () => {
    setLoading(true);
    try {
      const res = await adminApi.getStorage();
      setStorage(res);
    } catch {
      setStorage(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStorage();
  }, []);

  const providerLabel = storage?.providerMode || storage?.provider || 'Stockage local';
  const usedBytes = storage?.totalSizeBytes ?? storage?.usedBytes ?? storage?.totalBytes ?? 0;
  const totalObjects = storage?.totalObjects ?? storage?.objectsCount ?? 0;
  const healthy = storage?.isHealthy !== false;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink-primary">
            Supervision du stockage local
          </h2>
          <p className="text-xs text-ink-secondary">
            État du dossier data/uploads distribuant les archives et les illustrations vérifiées.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadStorage()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-base px-3 py-2 text-xs font-medium text-ink-primary hover:bg-elevated"
        >
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>Actualiser</span>
        </button>
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-xl bg-base" />
      ) : !storage ? (
        <div className="rounded-xl border border-border-subtle bg-base p-8 text-center text-xs text-ink-secondary">
          Métriques de stockage indisponibles.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border-subtle bg-base p-4">
              <p className="text-xs text-ink-muted">État du service</p>
              <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-300">
                <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{healthy ? 'Opérationnel' : 'Dégradé'}</span>
              </p>
              <p className="mt-1 font-mono text-[11px] text-ink-muted">{providerLabel}</p>
            </div>

            <div className="rounded-xl border border-border-subtle bg-base p-4">
              <p className="text-xs text-ink-muted">Dossier &amp; origine</p>
              <p className="mt-1 truncate font-mono text-sm font-semibold text-ink-primary">
                {storage.bucketName || 'gamelauncher'}
              </p>
              <p className="mt-1 truncate font-mono text-[11px] text-ink-muted">
                {storage.endpoint || 'Système de fichiers local'}
              </p>
            </div>

            <div className="rounded-xl border border-border-subtle bg-base p-4">
              <p className="text-xs text-ink-muted">Espace occupé</p>
              <p className="mt-1 text-xl font-semibold text-ink-primary tabular-nums">
                {formatBytes(usedBytes)}
              </p>
            </div>

            <div className="rounded-xl border border-border-subtle bg-base p-4">
              <p className="text-xs text-ink-muted">Objets stockés</p>
              <p className="mt-1 text-xl font-semibold text-accent-secondary-hover tabular-nums">
                {totalObjects}
              </p>
            </div>
          </div>

          {storage.recentBuilds?.length ? (
            <div className="rounded-xl border border-border-subtle bg-base p-4 space-y-3">
              <div className="flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-accent-hover" strokeWidth={1.75} aria-hidden="true" />
                <h3 className="text-xs font-semibold text-ink-primary">
                  Derniers builds enregistrés dans le stockage
                </h3>
              </div>
              <div className="space-y-2">
                {storage.recentBuilds.map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface px-3 py-2 text-xs"
                  >
                    <span className="font-mono text-ink-primary">
                      {b.fileName} ({b.platform}/{b.runtime})
                    </span>
                    <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                      {formatBytes(b.sizeBytes)} • SHA-256 {b.sha256.slice(0, 16)}...
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
