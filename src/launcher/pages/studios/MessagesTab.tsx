import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Hash, Megaphone, MessageSquare, Plus, Send, UserRound } from 'lucide-react';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { can } from '@/launcher/studios/permissions';
import { relativeTime } from '@/launcher/studios/model';
import type { Studio, StudioChannel } from '@/launcher/studios/types';
import { useStudiosStore } from '@/launcher/studios/store';
import {
  Field,
  GhostButton,
  Panel,
  PrimaryButton,
  SectionHeading,
  inputClass,
  selectClass,
  useRunStudioAction,
} from './components';

interface Props {
  studio: Studio;
  actorPseudo: string;
}

function channelIcon(channel: StudioChannel) {
  if (channel.kind === 'announcement') return Megaphone;
  if (channel.kind === 'direct') return UserRound;
  if (channel.kind === 'project') return MessageSquare;
  return Hash;
}

export function MessagesTab({ studio, actorPseudo }: Props) {
  const channels = useStudiosStore((state) => state.channels);
  const messages = useStudiosStore((state) => state.messages);
  const projects = useStudiosStore((state) => state.projects);
  const createChannel = useStudiosStore((state) => state.createChannel);
  const sendMessage = useStudiosStore((state) => state.sendMessage);
  const run = useRunStudioAction();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [body, setBody] = useState('');
  const [channelName, setChannelName] = useState('');
  const [channelKind, setChannelKind] = useState<'general' | 'announcement' | 'direct'>('general');
  const [channelMembers, setChannelMembers] = useState<string[]>([actorPseudo]);
  const endRef = useRef<HTMLDivElement>(null);

  const visibleChannels = useMemo(
    () =>
      channels.filter(
        (channel) =>
          channel.studioId === studio.id &&
          channel.memberPseudos.some((pseudo) => pseudo.toLowerCase() === actorPseudo.toLowerCase()),
      ),
    [actorPseudo, channels, studio.id],
  );
  const selected = visibleChannels.find((channel) => channel.id === selectedId) ?? visibleChannels[0] ?? null;
  const channelMessages = useMemo(
    () =>
      selected
        ? messages
            .filter((message) => message.channelId === selected.id)
            .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())
        : [],
    [messages, selected],
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [channelMessages.length, selected?.id]);

  const canManage = can(studio, actorPseudo, 'messages.manage');
  const canPost = can(studio, actorPseudo, 'messages.post');
  const canPostHere = selected?.kind === 'announcement' ? canManage : canPost;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!selected || !body.trim()) return;
    run(() => {
      sendMessage(actorPseudo, selected.id, body);
      setBody('');
    });
  };

  const submitChannel = (event: FormEvent) => {
    event.preventDefault();
    run(() => {
      createChannel(actorPseudo, studio.id, {
        name:
          channelKind === 'direct'
            ? channelMembers
                .filter((pseudo) => pseudo.toLowerCase() !== actorPseudo.toLowerCase())
                .map((pseudo) => studio.members.find((member) => member.pseudo === pseudo)?.displayName ?? pseudo)
                .join(', ') || 'Message privé'
            : channelName,
        kind: channelKind,
        memberPseudos:
          channelKind === 'direct' ? [actorPseudo, ...channelMembers.filter((p) => p !== actorPseudo)] : channelMembers,
      });
      setCreating(false);
      setChannelName('');
      setChannelKind('general');
      setChannelMembers([actorPseudo]);
    }, 'Salon créé');
  };

  return (
    <Panel className="overflow-hidden">
      <div className="grid min-h-[520px] lg:grid-cols-[220px_1fr]">
        <aside className="border-b border-white/10 bg-black/20 p-3 lg:border-b-0 lg:border-r">
          <SectionHeading
            title="Salons"
            description="Général, projets, annonces et messages privés."
            icon={<MessageSquare className="h-4 w-4" strokeWidth={1.8} />}
          />
          {canManage ? (
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="mb-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-white/18 px-2 py-1.5 text-[10px] font-medium text-ink-secondary hover:border-white/30 hover:text-ink-primary"
            >
              <Plus className="h-3 w-3" strokeWidth={2} aria-hidden="true" /> Nouveau salon
            </button>
          ) : null}
          <div className="space-y-0.5">
            {visibleChannels.map((channel) => {
              const Icon = channelIcon(channel);
              const project = projects.find((item) => item.id === channel.projectId);
              return (
                <button
                  key={channel.id}
                  type="button"
                  onClick={() => setSelectedId(channel.id)}
                  className={`flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-[11px] transition-colors ${
                    selected?.id === channel.id
                      ? 'bg-white/[0.1] font-medium text-ink-primary'
                      : 'text-ink-secondary hover:bg-white/[0.05] hover:text-ink-primary'
                  }`}
                >
                  <Icon className="h-3 w-3 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{channel.name}</span>
                  {channel.kind === 'project' ? (
                    <span className="max-w-16 truncate text-[8px] text-ink-muted">{project?.name}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
          {visibleChannels.length === 0 ? (
            <p className="text-[10px] text-ink-muted">Aucun salon accessible.</p>
          ) : null}
        </aside>

        <section className="flex min-h-[420px] flex-col">
          {selected ? (
            <>
              <header className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                    {selected.kind === 'direct' ? 'Message privé' : `# ${selected.name}`}
                    {selected.kind === 'announcement' ? <Megaphone className="h-3 w-3 text-amber-200" aria-hidden="true" /> : null}
                  </p>
                  <p className="text-[9px] text-ink-muted">
                    {selected.memberPseudos.length} participant(s) · historique local
                  </p>
                </div>
                {selected.kind === 'announcement' ? (
                  <span className="text-[9px] text-amber-100/80">Seuls les responsables publient</span>
                ) : null}
              </header>
              <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
                {channelMessages.length === 0 ? (
                  <p className="text-[11px] text-ink-muted">Aucun message. Ouvre la conversation.</p>
                ) : (
                  channelMessages.map((message) => {
                    const member = studio.members.find((item) => item.pseudo === message.author);
                    const self = message.author.toLowerCase() === actorPseudo.toLowerCase();
                    return (
                      <div key={message.id} className={`flex gap-2 ${self ? 'justify-end' : ''}`}>
                        {!self ? (
                          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-[9px] font-semibold text-ink-primary">
                            {(member?.displayName ?? message.author).slice(0, 1).toUpperCase()}
                          </span>
                        ) : null}
                        <div className={`max-w-[80%] rounded-xl border px-2.5 py-2 ${
                          message.pinned
                            ? 'border-amber-300/25 bg-amber-300/[0.07]'
                            : self
                              ? 'border-accent/25 bg-accent/[0.09]'
                              : 'border-white/10 bg-white/[0.035]'
                        }`}>
                          <p className="text-[9px] text-ink-muted">
                            {member?.displayName ?? message.author} · {relativeTime(message.at)}
                            {message.pinned ? ' · épinglé' : ''}
                          </p>
                          <p className="mt-0.5 whitespace-pre-line text-[11px] leading-relaxed text-ink-secondary">
                            {message.body}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={endRef} />
              </div>
              {canPostHere ? (
                <form onSubmit={submit} className="flex items-end gap-2 border-t border-white/10 p-3">
                  <textarea
                    value={body}
                    onChange={(event) => setBody(event.target.value)}
                    placeholder={`Écrire dans ${selected.name}…`}
                    rows={1}
                    className={`${inputClass} max-h-24 flex-1 resize-y`}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && !event.shiftKey) {
                        event.preventDefault();
                        if (!body.trim()) return;
                        run(() => {
                          sendMessage(actorPseudo, selected.id, body);
                          setBody('');
                        });
                      }
                    }}
                  />
                  <PrimaryButton type="submit" disabled={!body.trim()} className="h-9 px-3">
                    <Send className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                    Envoyer
                  </PrimaryButton>
                </form>
              ) : (
                <p className="border-t border-white/10 p-3 text-[10px] text-ink-muted">
                  Ton rôle ne permet pas d’écrire dans ce salon.
                </p>
              )}
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-6 text-xs text-ink-muted">
              Aucun salon accessible pour ton compte.
            </div>
          )}
        </section>
      </div>

      {creating ? (
        <ModalDialog open onClose={() => setCreating(false)} title="Créer un salon" maxWidthClass="max-w-lg">
          <form onSubmit={submitChannel} className="space-y-3">
            <Field label="Type de salon">
              <select
                value={channelKind}
                onChange={(event) => setChannelKind(event.target.value as typeof channelKind)}
                className={`${selectClass} w-full`}
              >
                <option value="general">Salon général</option>
                <option value="announcement">Annonces officielles</option>
                <option value="direct">Message privé</option>
              </select>
            </Field>
            {channelKind !== 'direct' ? (
              <Field label="Nom du salon">
                <input
                  value={channelName}
                  onChange={(event) => setChannelName(event.target.value)}
                  className={inputClass}
                  placeholder="art, builds, tests…"
                  required
                />
              </Field>
            ) : null}
            <div>
              <p className="mb-1 text-[11px] font-medium text-ink-secondary">Participants</p>
              <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-white/10 bg-black/15 p-2">
                {studio.members.map((member) => (
                  <label key={member.pseudo} className="flex items-center gap-2 text-[11px] text-ink-secondary">
                    <input
                      type="checkbox"
                      checked={channelMembers.includes(member.pseudo) || member.pseudo === actorPseudo}
                      disabled={member.pseudo === actorPseudo}
                      onChange={(event) =>
                        setChannelMembers((current) =>
                          event.target.checked
                            ? [...current, member.pseudo]
                            : current.filter((pseudo) => pseudo !== member.pseudo),
                        )
                      }
                    />
                    {member.displayName} <span className="text-ink-muted">@{member.pseudo}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <GhostButton onClick={() => setCreating(false)}>Annuler</GhostButton>
              <PrimaryButton type="submit">Créer le salon</PrimaryButton>
            </div>
          </form>
        </ModalDialog>
      ) : null}
    </Panel>
  );
}
