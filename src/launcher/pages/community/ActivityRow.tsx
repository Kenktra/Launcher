import { Link } from 'react-router-dom';
import { Award, Gamepad2, Sparkles, UserPlus } from 'lucide-react';
import { formatRelativeDate } from '@/launcher/components';
import { BADGE_BY_ID } from '@/launcher/community/badges';
import type { ActivityEvent } from '@/launcher/community/types';
import { BadgeChip, ProfileAvatar } from '@/launcher/community/ui';

const KIND_ICONS = {
  profile_created: Sparkles,
  badge_earned: Award,
  friend_added: UserPlus,
  game_added: Gamepad2,
} as const;

function lowerFirst(value: string): string {
  if (!value) return value;
  return value.slice(0, 1).toLowerCase() + value.slice(1);
}

export function ActivityRow({
  event,
  showActor = true,
  gameTitle,
}: {
  event: ActivityEvent;
  showActor?: boolean;
  gameTitle?: string | null;
}) {
  const Icon = KIND_ICONS[event.kind] ?? Sparkles;
  const badge = event.kind === 'badge_earned' && event.targetId ? BADGE_BY_ID[event.targetId] : undefined;
  return (
    <li className="flex items-start gap-3 py-2.5">
      <div className="relative shrink-0">
        {showActor ? (
          <ProfileAvatar
            profile={{
              displayName: event.displayName || event.username,
              avatarUrl: event.avatarUrl,
              accent: '#6ea8ff',
            }}
            size="sm"
          />
        ) : (
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-white/[0.05] text-ink-secondary">
            <Icon className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          </span>
        )}
        {showActor ? (
          <span className="absolute -bottom-0.5 -right-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full border border-base bg-elevated text-ink-secondary">
            <Icon className="h-2.5 w-2.5" strokeWidth={2} aria-hidden="true" />
          </span>
        ) : null}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs leading-relaxed text-ink-secondary">
          {showActor ? (
            <Link
              to={`/profile/${encodeURIComponent(event.username)}`}
              className="font-semibold text-ink-primary hover:underline"
            >
              {event.displayName || `@${event.username}`}
            </Link>
          ) : null}
          {showActor ? ' ' : ''}
          {event.detail}
          {event.kind === 'game_added' && gameTitle ? (
            <>
              {' '}
              <span className="font-medium text-ink-primary">· {gameTitle}</span>
            </>
          ) : null}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[0.625rem] text-ink-muted">
          <span>{lowerFirst(formatRelativeDate(event.createdAt))}</span>
          {badge ? <BadgeChip badgeId={badge.id} /> : null}
        </div>
      </div>
    </li>
  );
}

export function ActivityList({
  events,
  emptyLabel = 'Aucune activité à afficher pour le moment.',
  gameTitleFor,
}: {
  events: ActivityEvent[];
  emptyLabel?: string;
  gameTitleFor?: (gameId: string) => string | undefined;
}) {
  if (events.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] px-3 py-6 text-center text-xs text-ink-muted">
        {emptyLabel}
      </p>
    );
  }
  return (
    <ul className="divide-y divide-white/[0.06]">
      {events.map((event) => (
        <ActivityRow
          key={event.id}
          event={event}
          gameTitle={
            event.kind === 'game_added' && event.targetId
              ? gameTitleFor?.(event.targetId)
              : undefined
          }
        />
      ))}
    </ul>
  );
}
