import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Gamepad2, Lock } from 'lucide-react';
import type { OwnProfile, PublicProfile } from '@/launcher/community/types';
import { OnlineLabel, ProfileAvatar, RoleChip } from '@/launcher/community/ui';

/** Nombre de jeux en commun, ou null si la bibliothèque du profil est masquée. */
export function commonGamesCount(me: OwnProfile, profile: PublicProfile): number | null {
  if (profile.libraryGameIds === null) return null;
  const otherSet = new Set(profile.libraryGameIds);
  return me.libraryGameIds.filter((id) => otherSet.has(id)).length;
}

export function PlayerRow({
  profile,
  me,
  children,
}: {
  profile: PublicProfile;
  me: OwnProfile;
  children?: ReactNode;
}) {
  const common = commonGamesCount(me, profile);
  const profilePath = `/profile/${encodeURIComponent(profile.username)}`;
  return (
    <li className="flex flex-col gap-2.5 rounded-xl border border-white/10 bg-white/[0.025] p-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Link to={profilePath} aria-label={`Profil de ${profile.displayName}`} className="shrink-0">
          <ProfileAvatar
            profile={profile}
            size="md"
            online={profile.online}
            showStatus={profile.online !== null}
          />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              to={profilePath}
              className="truncate text-xs font-semibold text-ink-primary hover:underline"
            >
              {profile.displayName}
            </Link>
            <RoleChip role={profile.role} />
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
            <span className="truncate text-[0.6875rem] text-ink-muted">@{profile.username}</span>
            <OnlineLabel online={profile.online} />
          </div>
          <div className="mt-1">
            {common === null ? (
              profile.privacy.library === 'private' ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-0.5 text-[0.625rem] text-ink-muted">
                  <Lock className="h-2.5 w-2.5" strokeWidth={1.9} aria-hidden="true" />
                  Bibliothèque privée
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-0.5 text-[0.625rem] text-ink-muted">
                  <Lock className="h-2.5 w-2.5" strokeWidth={1.9} aria-hidden="true" />
                  Bibliothèque réservée aux amis
                </span>
              )
            ) : (
              <Link
                to={`${profilePath}?tab=common`}
                className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[0.625rem] font-medium text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
              >
                <Gamepad2 className="h-2.5 w-2.5" strokeWidth={1.9} aria-hidden="true" />
                {common} jeu{common > 1 ? 'x' : ''} en commun
              </Link>
            )}
          </div>
        </div>
      </div>
      {children ? (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:justify-end">{children}</div>
      ) : null}
    </li>
  );
}
