import { type FormEvent, useEffect, useState } from 'react';
import {
  Check,
  FolderOpen,
  KeyRound,
  Laptop,
  Palette,
  RotateCcw,
  Shield,
  Sliders,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { UserSessionDto } from '@shared/contracts';
import { authApi } from '@/api/endpoints';
import { GoogleDriveIaPanel } from '@/components/drive/GoogleDriveIaPanel';
import { ConfirmDialog } from '@/components/ui/ModalDialog';
import { formatBytes, formatDateTime } from '@/config/env';
import { useAuthStore } from '@/stores/authStore';
import { useDesktopStore } from '@/stores/desktopStore';
import {
  LIQUID_GLASS_THEME_LIST,
  type LiquidGlassThemeId,
  useThemeStore,
} from '@/stores/themeStore';
import { useToastStore } from '@/stores/toastStore';
import { DEFAULT_THEME_WAVE_CONFIG } from '@/theme/waveConfig';

export function SettingsPage() {
  const user = useAuthStore((s) => s.user);
  const pushToast = useToastStore((s) => s.pushToast);

  const themeId = useThemeStore((s) => s.themeId);
  const glassMaterial = useThemeStore((s) => s.glassMaterial);
  const installRoot = useThemeStore((s) => s.installRoot);
  const setThemeId = useThemeStore((s) => s.setThemeId);
  const setGlassMaterial = useThemeStore((s) => s.setGlassMaterial);
  const resetGlassMaterial = useThemeStore((s) => s.resetGlassMaterial);
  const setInstallRoot = useThemeStore((s) => s.setInstallRoot);
  const waveConfig = useThemeStore((s) => s.waveConfig) ?? DEFAULT_THEME_WAVE_CONFIG;
  const setWaveConfig = useThemeStore((s) => s.setWaveConfig);
  const resetWaveConfig = useThemeStore((s) => s.resetWaveConfig);

  const isDesktop = useDesktopStore((s) => s.isDesktop);
  const runtimeEnv = useDesktopStore((s) => s.runtimeEnv);

  // Password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [changingPass, setChangingPass] = useState(false);

  // Sessions
  const [sessions, setSessions] = useState<UserSessionDto[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [sessionToRevoke, setSessionToRevoke] = useState<UserSessionDto | null>(null);

  // Desktop install path draft
  const [installDirInput, setInstallDirInput] = useState(installRoot);

  const loadSessions = async () => {
    if (!user) return;
    setLoadingSessions(true);
    try {
      const list = await authApi.getSessions();
      setSessions(Array.isArray(list) ? list : []);
    } catch {
      // Ignore if unauthenticated
    } finally {
      setLoadingSessions(false);
    }
  };

  useEffect(() => {
    void loadSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const handleSelectTheme = (id: LiquidGlassThemeId, name: string) => {
    setThemeId(id);
    pushToast({
      tone: 'success',
      title: `Thème activé : ${name}`,
      description: 'Les surfaces Liquid Glass, reflets spéculaires et vagues ont été mis à jour.',
    });
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      pushToast({
        tone: 'warning',
        title: 'Mot de passe trop court',
        description: 'Utilisez au moins 8 caractères.',
      });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      pushToast({
        tone: 'warning',
        title: 'Confirmation différente',
        description: 'Les deux nouveaux mots de passe ne correspondent pas.',
      });
      return;
    }
    setChangingPass(true);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      pushToast({
        tone: 'success',
        title: 'Mot de passe modifié',
        description: 'Votre nouveau mot de passe est actif immédiatement.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Modification refusée',
        description: err instanceof Error ? err.message : 'Mot de passe actuel incorrect',
      });
    } finally {
      setChangingPass(false);
    }
  };

  const handleRevokeSession = async () => {
    if (!sessionToRevoke) return;
    try {
      await authApi.revokeSession(sessionToRevoke.id);
      setSessions((prev) => prev.filter((s) => s.id !== sessionToRevoke.id));
      pushToast({
        tone: 'info',
        title: 'Session révoquée',
        description: `${sessionToRevoke.deviceName} ne peut plus rafraîchir ses jetons.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Révocation impossible',
        description: err instanceof Error ? err.message : 'Erreur réseau',
      });
    } finally {
      setSessionToRevoke(null);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
          Paramètres &amp; Personnalisation Liquid Glass
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Changez intégralement l’ambiance de l’application parmi les 8 thèmes Liquid Glass, réglez
          les propriétés optiques du verre, synchronisez votre Google Drive IA et gérez vos sessions.
        </p>
      </div>

      {/* Section 1: 8-Theme Premium Liquid Glass Selector */}
      <section className="glass-tier-3 space-y-6 rounded-2xl border border-border-subtle p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Palette className="h-5 w-5 text-accent" strokeWidth={1.75} aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-ink-primary">
                Système de Thèmes Premium Liquid Glass (8 Ambiances)
              </h2>
              <p className="text-xs text-ink-secondary">
                Chaque thème transforme dynamiquement les vagues d’arrière-plan, la réfraction du
                verre, les reflets spéculaires, les ombres teintées et les graphiques.
              </p>
            </div>
          </div>
          <span className="glass-tier-4 inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-ink-primary">
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            Persistance automatique activée
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {LIQUID_GLASS_THEME_LIST.map((theme) => {
            const selected = themeId === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                data-testid={`theme-card-${theme.id}`}
                onClick={() => handleSelectTheme(theme.id, theme.name)}
                className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-4 text-left transition-all ${
                  selected
                    ? 'glass-tier-4 ring-1 ring-accent'
                    : 'glass-tier-2 border-border-subtle hover:border-border-strong'
                }`}
              >
                {/* Theme Mini Preview Banner */}
                <div>
                  <div
                    className="relative mb-3.5 flex h-20 w-full items-end justify-between overflow-hidden rounded-xl border border-white/15 p-2.5"
                    style={{
                      background: `radial-gradient(120% 100% at 15% 0%, ${theme.specularGlow}, transparent 60%), linear-gradient(135deg, ${theme.waveDeepMid} 0%, ${theme.canvas} 100%)`,
                    }}
                  >
                    {/* Mini glass capsule inside preview */}
                    <div
                      className="flex items-center gap-1.5 rounded-lg border border-white/25 px-2.5 py-1 backdrop-blur-md"
                      style={{
                        background: theme.surface,
                        boxShadow: `inset 0 1px 0 ${theme.rimTop}`,
                      }}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: theme.accentPrimary }}
                      />
                      <span
                        className="font-mono text-[10px] font-semibold"
                        style={{ color: theme.textPrimary }}
                      >
                        {theme.badge}
                      </span>
                    </div>

                    {/* 3 Color Swatches */}
                    <div className="flex -space-x-1.5">
                      {theme.previewSwatches.map((hex, idx) => (
                        <span
                          key={idx}
                          className="h-5 w-5 rounded-full border border-white/30 shadow-sm"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-ink-primary">{theme.name}</h3>
                    {selected && (
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-accent text-accent-contrast">
                        <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs font-medium text-accent">{theme.subtitle}</p>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-ink-secondary">
                    {theme.description}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-border-subtle/60 pt-2.5 font-mono text-[10px] text-ink-muted">
                  <span>{theme.accentPrimary}</span>
                  <span>{selected ? 'THÈME ACTIF' : 'Cliquer pour appliquer'}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 2: Physical Liquid Glass Optical Inspector (Inspired by Apple WWDC25 Reference 1) */}
      <section className="glass-tier-3 space-y-5 rounded-2xl border border-border-subtle p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Sliders className="h-5 w-5 text-accent" strokeWidth={1.75} aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-ink-primary">
                Inspecteur Optique Liquid Glass (Matière &amp; Réfraction)
              </h2>
              <p className="text-xs text-ink-secondary">
                Ajustez en temps réel la puissance du flou optique, la translucidité, les reflets
                spéculaires sur les arêtes et le mode d’économie d’énergie.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              resetGlassMaterial();
              pushToast({
                tone: 'info',
                title: 'Paramètres optiques réinitialisés',
                description: 'Calibration Liquid Glass par défaut restaurée.',
              });
            }}
            className="glass-tier-2 inline-flex items-center gap-1.5 rounded-xl border border-border-subtle px-3 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink-primary"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Réinitialiser le verre
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Sliders & Toggles */}
          <div className="space-y-4 lg:col-span-7">
            <div className="rounded-xl border border-border-subtle bg-base/60 p-4">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="blur-slider" className="font-semibold text-ink-primary">
                  Diffusion &amp; Flou Optique (Blur)
                </label>
                <span className="font-mono text-accent">{glassMaterial.blurPercent}%</span>
              </div>
              <input
                id="blur-slider"
                type="range"
                min={10}
                max={100}
                value={glassMaterial.blurPercent}
                onChange={(e) => setGlassMaterial({ blurPercent: Number(e.target.value) })}
                className="mt-2 w-full accent-[var(--accent-primary)]"
              />
            </div>

            <div className="rounded-xl border border-border-subtle bg-base/60 p-4">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="translucency-slider" className="font-semibold text-ink-primary">
                  Translucidité &amp; Profondeur (Translucency)
                </label>
                <span className="font-mono text-accent">{glassMaterial.translucencyPercent}%</span>
              </div>
              <input
                id="translucency-slider"
                type="range"
                min={20}
                max={85}
                value={glassMaterial.translucencyPercent}
                onChange={(e) =>
                  setGlassMaterial({ translucencyPercent: Number(e.target.value) })
                }
                className="mt-2 w-full accent-[var(--accent-primary)]"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-border-subtle bg-base/60 p-3.5 text-xs">
                <span className="font-medium text-ink-primary">Reflets Spéculaires</span>
                <input
                  type="checkbox"
                  checked={glassMaterial.specularEnabled}
                  onChange={(e) => setGlassMaterial({ specularEnabled: e.target.checked })}
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-border-subtle bg-base/60 p-3.5 text-xs">
                <span className="font-medium text-ink-primary">Réfraction Caustique</span>
                <input
                  type="checkbox"
                  checked={glassMaterial.refractionEnabled}
                  onChange={(e) => setGlassMaterial({ refractionEnabled: e.target.checked })}
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-border-subtle bg-base/60 p-3.5 text-xs">
                <span className="font-medium text-ink-primary">Mode Éco (Low-Power)</span>
                <input
                  type="checkbox"
                  checked={glassMaterial.lowPowerMode}
                  onChange={(e) => setGlassMaterial({ lowPowerMode: e.target.checked })}
                />
              </label>
            </div>
          </div>

          {/* 4 Glass Tiers Live Physical Specimen Showcase */}
          <div className="grid grid-cols-2 gap-3 lg:col-span-5">
            <div className="glass-tier-1 flex flex-col justify-between rounded-2xl border border-border-subtle p-3.5">
              <span className="font-mono text-[10px] text-ink-muted uppercase">Niveau 1</span>
              <div>
                <div className="text-xs font-bold text-ink-primary">Verre Léger</div>
                <div className="text-[11px] text-ink-secondary">Badges &amp; barres secondaires</div>
              </div>
            </div>

            <div className="glass-tier-2 flex flex-col justify-between rounded-2xl border border-border-subtle p-3.5">
              <span className="font-mono text-[10px] text-ink-muted uppercase">Niveau 2</span>
              <div>
                <div className="text-xs font-bold text-ink-primary">Verre Standard</div>
                <div className="text-[11px] text-ink-secondary">Boutons, cartes &amp; champs</div>
              </div>
            </div>

            <div className="glass-tier-3 flex flex-col justify-between rounded-2xl border border-border-subtle p-3.5">
              <span className="font-mono text-[10px] text-ink-muted uppercase">Niveau 3</span>
              <div>
                <div className="text-xs font-bold text-ink-primary">Verre Premium</div>
                <div className="text-[11px] text-ink-secondary">Fenêtres &amp; panneaux majeurs</div>
              </div>
            </div>

            <div className="glass-tier-4 flex flex-col justify-between rounded-2xl p-3.5">
              <span className="font-mono text-[10px] text-accent uppercase">Niveau 4</span>
              <div>
                <div className="text-xs font-bold text-ink-primary">Verre Spécial</div>
                <div className="text-[11px] text-ink-secondary">Éléments interactifs &amp; focus</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Hover theme wave (extracted cover palette) */}
      <section className="glass-tier-3 space-y-5 rounded-2xl border border-border-subtle p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-accent" strokeWidth={1.75} aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-ink-primary">
                Onde de thème au survol des jeux
              </h2>
              <p className="text-xs text-ink-secondary">
                Chaque carte propage les trois couleurs dominantes de sa jaquette depuis son centre.
                Le fond animé et les contrôles sont recolorés pixel par pixel derrière le front.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              resetWaveConfig();
              pushToast({
                tone: 'info',
                title: 'Onde réinitialisée',
                description: 'Durée, irrégularité et liseré restaurés.',
              });
            }}
            className="glass-tier-2 inline-flex items-center gap-1.5 rounded-xl border border-border-subtle px-3 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink-primary"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Réinitialiser l’onde
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-border-subtle bg-base/60 p-4">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="wave-duration-slider" className="font-semibold text-ink-primary">
                Durée de propagation
              </label>
              <span className="font-mono text-accent">{waveConfig.durationMs} ms</span>
            </div>
            <input
              id="wave-duration-slider"
              type="range"
              min={500}
              max={2600}
              step={50}
              value={waveConfig.durationMs}
              onChange={(e) => setWaveConfig({ durationMs: Number(e.target.value) })}
              className="mt-2 w-full accent-[var(--accent-primary)]"
            />
          </div>

          <div className="rounded-xl border border-border-subtle bg-base/60 p-4">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="wave-edge-slider" className="font-semibold text-ink-primary">
                Irrégularité du contour
              </label>
              <span className="font-mono text-accent">
                {Math.round(waveConfig.edgeIrregularity * 100)}%
              </span>
            </div>
            <input
              id="wave-edge-slider"
              type="range"
              min={0}
              max={100}
              value={Math.round(waveConfig.edgeIrregularity * 100)}
              onChange={(e) =>
                setWaveConfig({ edgeIrregularity: Number(e.target.value) / 100 })
              }
              className="mt-2 w-full accent-[var(--accent-primary)]"
            />
          </div>

          <div className="rounded-xl border border-border-subtle bg-base/60 p-4">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="wave-rim-slider" className="font-semibold text-ink-primary">
                Liseré du front
              </label>
              <span className="font-mono text-accent">
                {Math.round(waveConfig.rimOpacity * 100)}%
              </span>
            </div>
            <input
              id="wave-rim-slider"
              type="range"
              min={0}
              max={100}
              value={Math.round(waveConfig.rimOpacity * 100)}
              onChange={(e) => setWaveConfig({ rimOpacity: Number(e.target.value) / 100 })}
              className="mt-2 w-full accent-[var(--accent-primary)]"
            />
          </div>
        </div>
      </section>

      {/* Desktop Installation Directory & Diagnostics */}
      <section className="glass-tier-3 space-y-4 rounded-2xl border border-border-subtle p-6">
        <div className="flex items-center gap-2.5">
          <FolderOpen className="h-4 w-4 text-accent" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-base font-semibold text-ink-primary">
            Environnement d’exécution &amp; Dossier d’installation Desktop
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label
              htmlFor="install-root"
              className="mb-1.5 block text-xs font-medium text-ink-secondary"
            >
              Répertoire racine d’installation (client Desktop Tauri 2)
            </label>
            <div className="flex gap-2">
              <input
                id="install-root"
                type="text"
                value={installDirInput}
                onChange={(e) => setInstallDirInput(e.target.value)}
                className="h-9 flex-1 rounded-xl px-3 font-mono text-xs text-ink-primary"
              />
              <button
                type="button"
                onClick={() => {
                  setInstallRoot(installDirInput.trim());
                  pushToast({
                    tone: 'success',
                    title: 'Dossier enregistré',
                    description: installDirInput.trim(),
                  });
                }}
                className="rounded-xl bg-accent px-4 py-1.5 text-xs font-semibold text-accent-contrast"
              >
                Appliquer
              </button>
            </div>
          </div>

          <div className="space-y-1 rounded-xl border border-border-subtle bg-base/70 p-3.5 text-xs">
            <p className="font-medium text-ink-primary">
              Mode actif : {isDesktop ? 'Client natif Tauri 2' : 'Navigateur Web (WebRuntime)'}
            </p>
            {runtimeEnv ? (
              <>
                <p className="font-mono text-ink-secondary">
                  Plateforme : {runtimeEnv.os}/{runtimeEnv.architecture} • Runtimes :{' '}
                  {runtimeEnv.availableRuntimes.join(', ')}
                </p>
                {runtimeEnv.diskFreeBytes ? (
                  <p className="font-mono text-ink-muted">
                    Espace disque libre : {formatBytes(runtimeEnv.diskFreeBytes)}
                  </p>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      </section>

      {/* Google Drive IA Folder & Skills Synchronization */}
      <GoogleDriveIaPanel />

      {/* Authenticated Account Security: Password & Active Sessions */}
      {user ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={(e) => void handleChangePassword(e)}
            className="glass-tier-3 space-y-4 rounded-2xl border border-border-subtle p-6 lg:col-span-5"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-accent" strokeWidth={1.75} aria-hidden="true" />
              <h2 className="text-base font-semibold text-ink-primary">Modifier le mot de passe</h2>
            </div>

            <div>
              <label
                htmlFor="cur-pass"
                className="mb-1 block text-xs font-medium text-ink-secondary"
              >
                Mot de passe actuel
              </label>
              <input
                id="cur-pass"
                type="password"
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="h-9 w-full rounded-xl px-3 text-sm text-ink-primary"
              />
            </div>

            <div>
              <label
                htmlFor="new-pass"
                className="mb-1 block text-xs font-medium text-ink-secondary"
              >
                Nouveau mot de passe
              </label>
              <input
                id="new-pass"
                type="password"
                autoComplete="new-password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="h-9 w-full rounded-xl px-3 text-sm text-ink-primary"
              />
            </div>

            <div>
              <label
                htmlFor="conf-new-pass"
                className="mb-1 block text-xs font-medium text-ink-secondary"
              >
                Confirmer le nouveau mot de passe
              </label>
              <input
                id="conf-new-pass"
                type="password"
                autoComplete="new-password"
                required
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                className="h-9 w-full rounded-xl px-3 text-sm text-ink-primary"
              />
            </div>

            <button
              type="submit"
              disabled={changingPass}
              className="w-full rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-accent-contrast hover:bg-accent-hover disabled:opacity-50"
            >
              {changingPass ? 'Mise à jour...' : 'Mettre à jour le mot de passe'}
            </button>
          </form>

          <section className="glass-tier-3 space-y-4 rounded-2xl border border-border-subtle p-6 lg:col-span-7">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-accent" strokeWidth={1.75} aria-hidden="true" />
                <h2 className="text-base font-semibold text-ink-primary">
                  Sessions actives ({sessions.filter((s) => !s.isRevoked).length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => void loadSessions()}
                className="text-xs font-medium text-accent hover:underline"
              >
                Actualiser
              </button>
            </div>

            {loadingSessions ? (
              <div className="h-32 animate-pulse rounded-xl bg-base" />
            ) : sessions.length === 0 ? (
              <p className="text-xs text-ink-secondary">Aucune session active répertoriée.</p>
            ) : (
              <div className="space-y-2.5">
                {sessions.map((sess) => (
                  <div
                    key={sess.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-base/70 p-3.5 text-xs"
                  >
                    <div className="flex items-start gap-3">
                      <Laptop
                        className="mt-0.5 h-4 w-4 text-ink-muted"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-ink-primary">
                            {sess.deviceName || 'Session GameLauncher'}
                          </span>
                          {sess.isCurrent ? (
                            <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                              Session actuelle
                            </span>
                          ) : null}
                          {sess.isRevoked ? (
                            <span className="rounded bg-red-500/15 px-2 py-0.5 text-[10px] font-medium text-red-300">
                              Révoquée
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
                          {sess.platform} {sess.ipAddress ? `• ${sess.ipAddress}` : ''} • Vue le{' '}
                          {formatDateTime(sess.lastSeenAt)}
                        </p>
                      </div>
                    </div>

                    {!sess.isRevoked ? (
                      <button
                        type="button"
                        onClick={() => setSessionToRevoke(sess)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-xs font-medium text-red-300 hover:bg-red-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>Révoquer</span>
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(sessionToRevoke)}
        onClose={() => setSessionToRevoke(null)}
        onConfirm={handleRevokeSession}
        destructive
        title="Révoquer cette session ?"
        description={
          sessionToRevoke
            ? `L'appareil "${sessionToRevoke.deviceName}" sera immédiatement déconnecté.`
            : ''
        }
        confirmLabel="Révoquer la session"
      />
    </div>
  );
}
