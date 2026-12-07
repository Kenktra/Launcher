namespace GameLauncher.Domain.Constants;

public static class RoleNames
{
    public const string Visitor = "Visitor";
    public const string Member = "Member";
    public const string Developer = "Developer";
    public const string Moderator = "Moderator";
    public const string Administrator = "Administrator";
    public const string SuperAdmin = "SuperAdmin";

    public static readonly IReadOnlyList<string> All =
    [
        Visitor, Member, Developer, Moderator, Administrator, SuperAdmin
    ];
}

public static class PermissionKeys
{
    public const string CatalogView = "catalog.view";
    public const string GamesPlay = "games.play";
    public const string GamesFavorite = "games.favorite";
    public const string ReviewsCreate = "reviews.create";
    public const string ReportsCreate = "reports.create";

    public const string DeveloperPortal = "developer.portal";
    public const string GamesCreate = "games.create";
    public const string GamesManageOwn = "games.manage_own";
    public const string BuildsUpload = "builds.upload";

    public const string AdminAccess = "admin.access";
    public const string ModerationView = "moderation.view";
    public const string ModerationReviewPublications = "moderation.review_publications";
    public const string ModerationResolveReports = "moderation.resolve_reports";
    public const string ModerationDeleteReviews = "moderation.delete_reviews";

    public const string CategoriesManage = "categories.manage";
    public const string UsersManage = "users.manage";
    public const string RolesManage = "roles.manage";
    public const string IntegrationsManage = "integrations.manage";
    public const string SettingsManage = "settings.manage";

    public static readonly IReadOnlyList<(string Key, string DisplayName, string Category, string Description)> Definitions =
    [
        (CatalogView, "Consulter le catalogue", "Catalogue", "Accéder aux fiches publiques des jeux publiés."),
        (GamesPlay, "Lancer des jeux", "Catalogue", "Télécharger et lancer les jeux disponibles."),
        (GamesFavorite, "Gérer ses favoris", "Communauté", "Ajouter ou retirer des jeux de sa liste de favoris."),
        (ReviewsCreate, "Publier avis et commentaires", "Communauté", "Noter les jeux et commenter les avis."),
        (ReportsCreate, "Signaler un contenu", "Communauté", "Signaler un abus à l'équipe de modération."),
        (DeveloperPortal, "Accéder au portail Développeur", "Développeur", "Consulter le tableau de bord studio."),
        (GamesCreate, "Créer des fiches de jeux", "Développeur", "Soumettre de nouveaux projets de jeux."),
        (GamesManageOwn, "Gérer ses propres jeux et versions", "Développeur", "Modifier ses fiches et soumettre des versions à la revue."),
        (BuildsUpload, "Téléverser des archives de builds", "Développeur", "Envoyer des builds vérifiés SHA-256 vers le stockage S3."),
        (AdminAccess, "Accéder à la console d'administration", "Administration", "Consulter les indicateurs et journaux d'audit."),
        (ModerationView, "Consulter la file de modération", "Modération", "Lister les soumissions en attente et signalements."),
        (ModerationReviewPublications, "Approuver ou rejeter une publication", "Modération", "Statuer sur les versions soumises par les développeurs."),
        (ModerationResolveReports, "Traiter les signalements", "Modération", "Résoudre ou classer les signalements communautaires."),
        (ModerationDeleteReviews, "Modérer les avis", "Modération", "Supprimer un avis ou commentaire inapproprié."),
        (CategoriesManage, "Gérer les catégories", "Administration", "Créer, modifier ou supprimer des catégories du catalogue."),
        (UsersManage, "Gérer les utilisateurs", "Administration", "Créer, activer, suspendre et réinitialiser les comptes."),
        (RolesManage, "Gérer les rôles et permissions", "Sécurité", "Configurer la matrice RBAC de la plateforme."),
        (IntegrationsManage, "Gérer les plugins d'intégration", "Intégrations", "Activer, désactiver et synchroniser les connecteurs."),
        (SettingsManage, "Modifier les paramètres globaux", "Administration", "Administrer la configuration système de la plateforme.")
    ];

    public static IReadOnlyList<string> GetDefaultForRole(string roleName) => roleName switch
    {
        RoleNames.Visitor => [CatalogView],
        RoleNames.Member => [CatalogView, GamesPlay, GamesFavorite, ReviewsCreate, ReportsCreate],
        RoleNames.Developer =>
        [
            CatalogView, GamesPlay, GamesFavorite, ReviewsCreate, ReportsCreate,
            DeveloperPortal, GamesCreate, GamesManageOwn, BuildsUpload
        ],
        RoleNames.Moderator =>
        [
            CatalogView, GamesPlay, GamesFavorite, ReviewsCreate, ReportsCreate,
            AdminAccess, ModerationView, ModerationReviewPublications, ModerationResolveReports, ModerationDeleteReviews
        ],
        RoleNames.Administrator => Definitions.Where(d => d.Key != RolesManage).Select(d => d.Key).ToList(),
        RoleNames.SuperAdmin => Definitions.Select(d => d.Key).ToList(),
        _ => [CatalogView]
    };
}

public static class PublicationStatuses
{
    public const string Draft = "Draft";
    public const string Validating = "Validating";
    public const string PendingReview = "PendingReview";
    public const string Rejected = "Rejected";
    public const string Approved = "Approved";
    public const string Published = "Published";
    public const string Suspended = "Suspended";
    public const string Archived = "Archived";
}
