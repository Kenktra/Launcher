# Compte super administrateur local

Le launcher n'a pas encore de serveur central. Un compte d'administration est
créé automatiquement sur chaque appareil, dans le stockage local.

## Identifiants

- Pseudo : `superadmin`
- Mot de passe : `superadmin`
- Nom affiché : Super administrateur

## Utilisation

1. Ouvre le launcher.
2. Sur l'écran de bienvenue, clique sur **Se connecter**.
3. Choisis **Super administrateur** et entre le mot de passe.

Le compte apparaît aussi dans **Réglages → Comptes locaux** et dans
**Centre de contrôle → Comptes**.

## Portée réelle

- Le compte et le rôle sont stockés uniquement sur cet appareil : SQLite dans
  l'application native, `localStorage` dans l'aperçu navigateur.
- Le rôle « super administrateur » est une étiquette locale. Il ne donne aucune
  permission serveur, aucune session distante et aucune capacité d'action sur
  une plateforme.
- Le centre de contrôle reste un aperçu local. Les actions qui dépendent du
  serveur central restent désactivées.
- Le mot de passe est provisoire. Ne le réutilise pas sur un autre service.

Quand le serveur central arrivera, les rôles et les permissions seront vérifiés
côté serveur, et ce compte local sera remplacé ou migré.
