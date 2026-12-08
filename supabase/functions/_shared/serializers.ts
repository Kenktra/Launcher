export function publicProfile(row: Record<string, unknown>) {
  return {
    id: row.id,
    pseudo: row.pseudo,
    displayName: row.display_name,
    bio: row.bio,
    avatarUrl: row.avatar_url,
    libraryVisibility: row.library_visibility,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function publicSettings(row: Record<string, unknown> | null) {
  if (!row) return null;
  return {
    themeId: row.theme_id,
    reducedMotion: row.reduced_motion,
    performanceMode: row.performance_mode,
    syncEnabled: row.sync_enabled,
    updatedAt: row.updated_at,
  };
}

export function publicDevice(row: Record<string, unknown>) {
  return {
    id: row.id,
    name: row.name,
    platform: row.platform,
    appVersion: row.app_version,
    lastSeenAt: row.last_seen_at,
    revokedAt: row.revoked_at,
    createdAt: row.created_at,
  };
}

export function publicGame(row: Record<string, unknown>) {
  return {
    id: row.id,
    deviceId: row.device_id,
    title: row.title,
    platform: row.platform,
    favorite: row.favorite,
    playtimeSeconds: row.playtime_seconds,
    externalId: row.external_id,
    metadata: row.metadata ?? {},
    coverPath: row.cover_path,
    addedAt: row.added_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
    revision: row.revision,
  };
}

export function publicCuration(row: Record<string, unknown>) {
  return {
    deviceId: row.device_id,
    bans: row.bans ?? [],
    ignored: row.ignored ?? [],
    updatedAt: row.updated_at,
  };
}

export function sessionPayload(
  session: {
    access_token: string;
    refresh_token: string;
    expires_at?: number;
  } | null,
) {
  if (!session) return null;
  return {
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    expiresAt: session.expires_at ?? null,
  };
}
