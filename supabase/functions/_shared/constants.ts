export const INTERNAL_EMAIL_DOMAIN = "users.gamelauncher.local";

export const PLATFORMS = [
  "windows",
  "macos",
  "linux",
  "android",
  "ios",
  "unknown",
] as const;
export type Platform = (typeof PLATFORMS)[number];

export const LIBRARY_VISIBILITIES = ["public", "friends", "private"] as const;
export type LibraryVisibility = (typeof LIBRARY_VISIBILITIES)[number];

export const FRIENDSHIP_STATUSES = [
  "pending",
  "accepted",
  "declined",
  "blocked",
] as const;
export type FriendshipStatus = (typeof FRIENDSHIP_STATUSES)[number];

export const MAX_SYNC_GAMES = 200;
export const MAX_CURATION_ITEMS = 5000;
export const MAX_METADATA_BYTES = 8192;
export const MAX_COVER_BYTES = 512 * 1024;
export const COVER_MIME_TYPES = [
  "image/webp",
  "image/jpeg",
  "image/png",
] as const;
export const RECOVERY_ITERATIONS = 210_000;
export const RECOVERY_CODE_LENGTH = 20;

export const APP_NAME = "GameLauncher";
