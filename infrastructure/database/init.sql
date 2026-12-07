-- ==============================================================================
-- GameLauncher — Initialisation PostgreSQL 17 (`infrastructure/database/init.sql`)
-- ==============================================================================
-- Exécuté automatiquement lors du premier démarrage du conteneur PostgreSQL
-- (`/docker-entrypoint-initdb.d/01-init.sql`) ou manuellement sur l'instance
-- locale `.local-services/pgsql` :
--   psql -h 127.0.0.1 -p 5432 -U gamelauncher -d gamelauncher_db -f infrastructure/database/init.sql
--
-- Les tables métiers (ASP.NET Core Identity, Jeux, Versions, Builds, Rôles,
-- Permissions, Avis, Sessions, Notifications) sont gérées par les migrations
-- Entity Framework Core (`dotnet ef database update`).
-- ==============================================================================

SET client_encoding = 'UTF8';
SET timezone = 'UTC';

-- Extensions PostgreSQL 17 utiles pour les identifiants UUID, la cryptographie
-- et la recherche textuelle performante par trigrammes dans le catalogue de jeux
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- Paramètres par défaut sûrs appliqués dynamiquement à la base courante
DO $$
BEGIN
    EXECUTE format('ALTER DATABASE %I SET timezone TO %L', current_database(), 'UTC');
    EXECUTE format('ALTER DATABASE %I SET client_encoding TO %L', current_database(), 'UTF8');
    EXECUTE format('ALTER DATABASE %I SET lock_timeout TO %L', current_database(), '10s');
    EXECUTE format('ALTER DATABASE %I SET idle_in_transaction_session_timeout TO %L', current_database(), '60s');
END
$$;
