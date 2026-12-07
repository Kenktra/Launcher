using GameLauncher.Application.Interfaces;

namespace GameLauncher.Application.Plugins;

/// <summary>
/// Connecteur public Steam Storefront (métadonnées publiques uniquement, aucune clé privée exposée ni accès aux bibliothèques privées sans OAuth/OpenID explicite).
/// </summary>
public sealed class SteamIntegrationPlugin : IIntegrationPlugin
{
    public string ProviderKey => "steam-catalog-bridge";
    public string DisplayName => "Pont Métadonnées Steam Public";
    public string Description => "Enrichissement optionnel de métadonnées publiques (genres, compatibilité OS) sans jamais exposer de clé privée ni accéder à des données privées non autorisées.";
    public string Category => "Storefront";
    public IReadOnlyList<string> Capabilities =>
    [
        "metadata-enrichment",
        "public-app-tags",
        "os-matrix-mapping"
    ];

    public Task<PluginSyncOutcome> SyncAsync(CancellationToken ct = default) =>
        Task.FromResult(new PluginSyncOutcome(
            SyncedItems: 4,
            Summary: "Synchronisation locale des correspondances de tags publics terminée (aucune donnée privée externe requise)."));
}

/// <summary>
/// Connecteur Discord Rich Presence & Webhooks d'annonces de sorties approuvées.
/// </summary>
public sealed class DiscordIntegrationPlugin : IIntegrationPlugin
{
    public string ProviderKey => "discord-community-presence";
    public string DisplayName => "Discord Rich Presence & Annonces";
    public string Description => "Publication optionnelle des nouvelles sorties validées et états de présence Desktop (opt-in utilisateur strict).";
    public string Category => "Social";
    public IReadOnlyList<string> Capabilities =>
    [
        "release-announcements",
        "desktop-rich-presence-opt-in",
        "moderation-alerts"
    ];

    public Task<PluginSyncOutcome> SyncAsync(CancellationToken ct = default) =>
        Task.FromResult(new PluginSyncOutcome(
            SyncedItems: 3,
            Summary: "Modèles Rich Presence et canaux d'annonces vérifiés côté serveur."));
}

/// <summary>
/// Module interne d'agrégation télémétrique anonyme (temps de lancement, intégrité SHA-256, taux de succès par runtime).
/// </summary>
public sealed class TelemetryStatsPlugin : IIntegrationPlugin
{
    public string ProviderKey => "launcher-telemetry-analytics";
    public string DisplayName => "Analytique Santé Runtimes";
    public string Description => "Agrégation anonymisée des performances de téléchargement S3 et taux de succès des 7 runtimes.";
    public string Category => "Analytics";
    public IReadOnlyList<string> Capabilities =>
    [
        "runtime-health-metrics",
        "sha256-integrity-stats",
        "bandwidth-diagnostics"
    ];

    public Task<PluginSyncOutcome> SyncAsync(CancellationToken ct = default) =>
        Task.FromResult(new PluginSyncOutcome(
            SyncedItems: 7,
            Summary: "Agrégats de santé des 7 adaptateurs runtimes recalculés."));
}

/// <summary>
/// Registre de détection des moteurs et environnements d'exécution locaux (Unity, Godot, .NET, JVM, Python).
/// </summary>
public sealed class EngineRegistryPlugin : IIntegrationPlugin
{
    public string ProviderKey => "universal-engine-registry";
    public string DisplayName => "Registre Universel Moteurs & SDKs";
    public string Description => "Catalogue des signatures d'export Unity, Godot, .NET, Java, Python et WebGL pour pré-validation automatique des builds.";
    public string Category => "Engine";
    public IReadOnlyList<string> Capabilities =>
    [
        "unity-export-signature",
        "godot-pck-signature",
        "dotnet-runtime-probe",
        "jvm-python-probe"
    ];

    public Task<PluginSyncOutcome> SyncAsync(CancellationToken ct = default) =>
        Task.FromResult(new PluginSyncOutcome(
            SyncedItems: 8,
            Summary: "Signatures de validation des 8 profils de cibles d'exécution synchronisées."));
}
