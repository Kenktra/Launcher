import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  BarChart3,
  Compass,
  Globe,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { UniverseStructureNodeDto } from '@shared/contracts';
import { MyUniverseViewport } from '@/components/universe/MyUniverseCanvas3D';
import { useEcosystemStore } from '@/stores/ecosystemStore';

const CATEGORY_LABELS: Record<UniverseStructureNodeDto['category'], string> = {
  geometric_monolith: 'Monolithe & Prisme Fondamental',
  floating_island: 'Île Flottante de Jeu',
  crystal_spire: 'Cristal de Succès',
  stargate_portal: 'Portail Stellaire (Jeu Terminé)',
  fluid_wave_ridge: 'Strate de Vague (Temps de Jeu)',
  particle_constellation: 'Constellation de Sessions',
  secret_artifact: 'Artéfact Astral (Easter Egg)',
};

export function MyUniversePage() {
  const bundle = useEcosystemStore((s) => s.bundle);
  const isLoading = useEcosystemStore((s) => s.isLoading);
  const loadEcosystem = useEcosystemStore((s) => s.loadEcosystem);
  const updateUniversePreferences = useEcosystemStore((s) => s.updateUniversePreferences);

  const [selectedStructure, setSelectedStructure] = useState<UniverseStructureNodeDto | null>(null);

  useEffect(() => {
    if (!bundle) {
      void loadEcosystem();
    }
  }, [bundle, loadEcosystem]);

  useEffect(() => {
    if (bundle?.universe.structures.length && !selectedStructure) {
      setSelectedStructure(bundle.universe.structures[0]);
    }
  }, [bundle, selectedStructure]);

  if (isLoading && !bundle) {
    return (
      <div className="space-y-6">
        <div className="h-24 animate-pulse rounded-2xl border border-white/10 bg-surface" />
        <div className="h-[580px] animate-pulse rounded-2xl border border-white/10 bg-surface" />
      </div>
    );
  }

  if (!bundle) return null;

  const { universe, statistics, easterEggs, badges } = bundle;
  const activeNode = selectedStructure || universe.structures[0] || null;

  const handleSelectStructure = (structure: UniverseStructureNodeDto) => {
    setSelectedStructure(structure);
    void updateUniversePreferences({ exploreZoneKey: structure.id });
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <header className="liquid-glass-card flex flex-col justify-between gap-4 rounded-2xl border border-white/16 p-6 lg:flex-row lg:items-center">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/[0.08] px-2.5 py-0.5 font-mono text-xs font-semibold text-ink-primary">
              <Globe className="h-3.5 w-3.5" />
              MY UNIVERSE — MONDE PERSONNEL ÉVOLUTIF
            </span>
            <span className="font-mono text-xs text-ink-muted">
              Génération déterministe #{universe.seedHash}
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            Univers Liquid Glass de {statistics.displayName}
          </h1>
          <p className="max-w-3xl text-sm text-ink-secondary">
            Chaque île flottante, cristal, portail stellaire, strate de vague et artéfact secret est généré
            mathématiquement à partir de votre activité réelle dans le launcher. Cliquez sur n’importe
            quelle structure pour inspecter la statistique qui lui a donné naissance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/statistics"
            className="liquid-glass-button inline-flex items-center gap-2 rounded-xl border border-white/14 bg-elevated px-3.5 py-2 text-xs font-semibold text-ink-primary transition-colors hover:border-white/28"
          >
            <BarChart3 className="h-4 w-4 text-ink-secondary" />
            <span>MY STATISTICS</span>
          </Link>
          <Link
            to="/discoveries"
            className="liquid-glass-button inline-flex items-center gap-2 rounded-xl border border-white/14 bg-elevated px-3.5 py-2 text-xs font-semibold text-ink-primary transition-colors hover:border-white/28"
          >
            <Sparkles className="h-4 w-4 text-ink-secondary" />
            <span>
              DISCOVERIES ({easterEggs.filter((e) => e.isDiscovered).length}/{easterEggs.length})
            </span>
          </Link>
          <Link
            to="/collection"
            className="liquid-glass-button inline-flex items-center gap-2 rounded-xl border border-white/14 bg-elevated px-3.5 py-2 text-xs font-semibold text-ink-primary transition-colors hover:border-white/28"
          >
            <Award className="h-4 w-4 text-ink-secondary" />
            <span>
              MY COLLECTION (Niv. {statistics.level})
            </span>
          </Link>
        </div>
      </header>

      {/* Main 3D / 2D Interactive Viewport + Right Structure Inspector */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <MyUniverseViewport
            universe={universe}
            selectedStructureId={activeNode?.id ?? null}
            onSelectStructure={handleSelectStructure}
            onChangeMode={(preferredRenderMode) =>
              void updateUniversePreferences({ preferredRenderMode })
            }
            onToggleAutoRotate={(cameraAutoRotate) =>
              void updateUniversePreferences({ cameraAutoRotate })
            }
            onChangeAmbientPreset={(ambientPreset) =>
              void updateUniversePreferences({ ambientPreset })
            }
          />
        </div>

        {/* Right Inspector Panel */}
        <aside className="flex flex-col justify-between gap-4 xl:col-span-4">
          {activeNode && (
            <div className="liquid-glass-card space-y-4 rounded-2xl border border-white/16 p-5">
              <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3.5">
                <div>
                  <span className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                    {CATEGORY_LABELS[activeNode.category]}
                  </span>
                  <h2 className="mt-1 text-lg font-bold text-ink-primary">{activeNode.title}</h2>
                  <p className="text-xs text-ink-secondary">{activeNode.subtitle}</p>
                </div>
                <span className="rounded-lg border border-white/18 bg-white/[0.07] px-2.5 py-1 font-mono text-xs font-semibold text-ink-primary">
                  {activeNode.statValueFormatted}
                </span>
              </div>

              <p className="text-sm leading-relaxed text-ink-secondary">
                {activeNode.description}
              </p>

              <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-white/10 bg-black/25 p-3 font-mono text-xs">
                <div>
                  <span className="block text-[10px] uppercase text-ink-muted">
                    Métrique associée
                  </span>
                  <span className="font-semibold text-ink-primary">{activeNode.statLabel}</span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase text-ink-muted">
                    Coordonnées orbitales
                  </span>
                  <span className="text-ink-secondary">
                    [{activeNode.position.map((n) => n.toFixed(1)).join(', ')}]
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase text-ink-muted">
                    Échelle physique
                  </span>
                  <span className="text-ink-secondary">{activeNode.scale.toFixed(2)}x</span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase text-ink-muted">
                    Débloqué le
                  </span>
                  <span className="text-ink-secondary">
                    {new Date(activeNode.unlockedAt).toLocaleDateString('fr-FR')}
                  </span>
                </div>
              </div>

              {activeNode.linkedGameId && (
                <Link
                  to={`/games/${activeNode.linkedGameId.replace(/^game-/, '')}`}
                  className="liquid-glass-button flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/[0.1] px-4 py-2.5 text-xs font-semibold text-ink-primary transition-colors hover:bg-white/[0.18]"
                >
                  <Compass className="h-4 w-4" />
                  <span>Ouvrir la fiche et les statistiques de ce jeu</span>
                </Link>
              )}
            </div>
          )}

          {/* Deterministic Mapping Legend & Clickable Catalog of All Structures */}
          <div className="liquid-glass-card flex-1 space-y-3 rounded-2xl border border-white/14 p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink-primary">
                Structures de votre univers ({universe.structures.length})
              </h3>
              <span className="font-mono text-[11px] text-ink-muted">
                Cliquez pour inspecter
              </span>
            </div>

            <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {universe.structures.map((node) => {
                const isSelected = activeNode?.id === node.id;
                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => handleSelectStructure(node)}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? 'border-white/30 bg-white/[0.13] text-ink-primary'
                        : 'border-white/10 bg-white/[0.03] text-ink-secondary hover:border-white/20 hover:text-ink-primary'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold">{node.title}</div>
                      <div className="truncate text-[11px] text-ink-muted">
                        {CATEGORY_LABELS[node.category]}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] font-medium text-ink-primary">
                      {node.statValueFormatted}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>

      {/* Physical Correspondence Matrix: How Real Stats Shape MY UNIVERSE */}
      <section className="liquid-glass-card rounded-2xl border border-white/14 p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-ink-primary">
              Architecture Déterministe : Correspondance Statistiques ↔ Structures
            </h2>
            <p className="text-xs text-ink-secondary">
              Aucune structure n’est générée aléatoirement : deux joueurs ayant exactement les mêmes statistiques obtiennent la même géométrie.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.05] px-3 py-1 font-mono text-xs text-ink-secondary">
            <Trophy className="h-3.5 w-3.5 text-ink-primary" />
            <span>
              {badges.filter((b) => b.isUnlocked).length} badges &{' '}
              {easterEggs.filter((e) => e.isDiscovered).length} secrets intégrés
            </span>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
            <div className="flex items-center justify-between text-xs font-semibold text-ink-primary">
              <span>Jeux différents joués</span>
              <span className="font-mono">{statistics.reallyPlayedGamesCount} îles</span>
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              Chaque jeu réellement joué (&ge; 60s) matérialise une Île Flottante dédiée dont l’échelle dépend de votre temps actif.
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
            <div className="flex items-center justify-between text-xs font-semibold text-ink-primary">
              <span>Temps total de jeu</span>
              <span className="font-mono">{universe.waveComplexityLayers} strates</span>
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              Vos heures cumulées élargissent le rayon du monde ({universe.worldRadius} u.) et sculptent les crêtes de vagues fluides.
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
            <div className="flex items-center justify-between text-xs font-semibold text-ink-primary">
              <span>Jeux terminés & Succès</span>
              <span className="font-mono">
                {
                  universe.structures.filter(
                    (s) => s.category === 'stargate_portal' || s.category === 'crystal_spire',
                  ).length
                }{' '}
                monuments
              </span>
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              Les jeux complétés ouvrent des Portails Stellaires lumineux, et les succès télémétriques érigent des Cristaux de Verre.
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
            <div className="flex items-center justify-between text-xs font-semibold text-ink-primary">
              <span>Sessions & Easter Eggs</span>
              <span className="font-mono">{universe.orbitalParticleCount} particules</span>
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              Chaque session ajoute des particules en orbite, tandis que vos secrets DISCOVERIES font léviter des Artéfacts Astraux.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
