import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  FolderKanban,
  MessageSquare,
  Plus,
  Users,
} from 'lucide-react';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { useStudiosStore } from '@/launcher/studios/store';
import { can } from '@/launcher/studios/permissions';
import {
  formatDate,
  TASK_COLUMNS,
  TASK_PRIORITIES,
} from '@/launcher/studios/model';
import type {
  Studio,
  StudioProject,
  StudioTask,
  TaskPriority,
  TaskStatus,
} from '@/launcher/studios/types';
import {
  Field,
  GhostButton,
  Panel,
  Pill,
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

const PROJECT_COLORS = ['#60A5FA', '#A78BFA', '#F472B6', '#34D399', '#FBBF24', '#FB7185'];

function CreateProjectDialog({ studio, actorPseudo, onClose }: Props & { onClose: () => void }) {
  const createProject = useStudiosStore((state) => state.createProject);
  const run = useRunStudioAction();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(PROJECT_COLORS[0]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    run(() => {
      createProject(actorPseudo, studio.id, { name, description, color });
      onClose();
    }, 'Projet créé');
  };

  return (
    <ModalDialog open onClose={onClose} title="Nouveau projet" maxWidthClass="max-w-lg">
      <form onSubmit={submit} className="space-y-3">
        <Field label="Nom du projet">
          <input value={name} onChange={(event) => setName(event.target.value)} className={inputClass} required maxLength={100} />
        </Field>
        <Field label="Objectif">
          <textarea value={description} onChange={(event) => setDescription(event.target.value)} className={`${inputClass} min-h-20`} />
        </Field>
        <Field label="Couleur">
          <div className="flex flex-wrap gap-1.5">
            {PROJECT_COLORS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setColor(item)}
                aria-label={`Couleur ${item}`}
                aria-pressed={color === item}
                className={`h-7 w-7 rounded-full border-2 ${color === item ? 'border-white' : 'border-transparent'}`}
                style={{ backgroundColor: item }}
              />
            ))}
          </div>
        </Field>
        <div className="flex justify-end gap-2">
          <GhostButton onClick={onClose}>Annuler</GhostButton>
          <PrimaryButton type="submit">Créer le projet</PrimaryButton>
        </div>
      </form>
    </ModalDialog>
  );
}

function CreateTaskDialog({
  studio,
  actorPseudo,
  project,
  onClose,
}: Props & { project: StudioProject; onClose: () => void }) {
  const createTask = useStudiosStore((state) => state.createTask);
  const run = useRunStudioAction();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [assignees, setAssignees] = useState<string[]>([]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    run(() => {
      createTask(actorPseudo, studio.id, {
        projectId: project.id,
        title,
        description,
        priority,
        dueDate: dueDate ? new Date(`${dueDate}T12:00:00`).toISOString() : '',
        assignees,
      });
      onClose();
    }, 'Tâche créée');
  };

  return (
    <ModalDialog open onClose={onClose} title={`Nouvelle tâche · ${project.name}`} maxWidthClass="max-w-lg">
      <form onSubmit={submit} className="space-y-3">
        <Field label="Titre">
          <input value={title} onChange={(event) => setTitle(event.target.value)} className={inputClass} required maxLength={120} />
        </Field>
        <Field label="Description">
          <textarea value={description} onChange={(event) => setDescription(event.target.value)} className={`${inputClass} min-h-20`} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Priorité">
            <select value={priority} onChange={(event) => setPriority(event.target.value as TaskPriority)} className={`${selectClass} w-full`}>
              {(Object.entries(TASK_PRIORITIES) as [TaskPriority, string][]).map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
          </Field>
          <Field label="Date limite">
            <input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} className={inputClass} />
          </Field>
        </div>
        <div>
          <p className="mb-1 text-[11px] font-medium text-ink-secondary">Assigner à</p>
          <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-white/10 bg-black/15 p-2">
            {studio.members.map((member) => (
              <label key={member.pseudo} className="flex items-center gap-2 text-[11px] text-ink-secondary">
                <input
                  type="checkbox"
                  checked={assignees.includes(member.pseudo)}
                  onChange={(event) =>
                    setAssignees((current) =>
                      event.target.checked
                        ? [...current, member.pseudo]
                        : current.filter((pseudo) => pseudo !== member.pseudo),
                    )
                  }
                />
                {member.displayName} <span className="text-ink-muted">· {member.title}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <GhostButton onClick={onClose}>Annuler</GhostButton>
          <PrimaryButton type="submit">Créer la tâche</PrimaryButton>
        </div>
      </form>
    </ModalDialog>
  );
}

function TaskDialog({
  studio,
  actorPseudo,
  task,
  onClose,
}: Props & { task: StudioTask; onClose: () => void }) {
  const updateTask = useStudiosStore((state) => state.updateTask);
  const addTaskComment = useStudiosStore((state) => state.addTaskComment);
  const run = useRunStudioAction();
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description);
  const [priority, setPriority] = useState<TaskPriority>(task.priority);
  const [status, setStatus] = useState<TaskStatus>(task.status);
  const [dueDate, setDueDate] = useState(task.dueDate ? task.dueDate.slice(0, 10) : '');
  const [assignees, setAssignees] = useState<string[]>(task.assignees);
  const [comment, setComment] = useState('');
  const canEdit = can(studio, actorPseudo, 'tasks.manage');

  const save = () => {
    run(() => {
      updateTask(actorPseudo, task.id, {
        title,
        description,
        priority,
        status,
        dueDate: dueDate ? new Date(`${dueDate}T12:00:00`).toISOString() : '',
        assignees,
      });
      onClose();
    }, 'Tâche mise à jour');
  };

  const submitComment = (event: FormEvent) => {
    event.preventDefault();
    run(() => {
      addTaskComment(actorPseudo, task.id, comment);
      setComment('');
    });
  };

  return (
    <ModalDialog
      open
      onClose={onClose}
      title={canEdit ? 'Modifier la tâche' : task.title}
      description={`Créée ${formatDate(task.createdAt)} · ${task.comments.length} commentaire(s)`}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        {canEdit ? (
          <div className="grid gap-3">
            <Field label="Titre">
              <input value={title} onChange={(event) => setTitle(event.target.value)} className={inputClass} />
            </Field>
            <Field label="Description">
              <textarea value={description} onChange={(event) => setDescription(event.target.value)} className={`${inputClass} min-h-20`} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Statut">
                <select value={status} onChange={(event) => setStatus(event.target.value as TaskStatus)} className={`${selectClass} w-full`}>
                  {TASK_COLUMNS.map((column) => (
                    <option key={column.id} value={column.id}>{column.label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Priorité">
                <select value={priority} onChange={(event) => setPriority(event.target.value as TaskPriority)} className={`${selectClass} w-full`}>
                  {(Object.entries(TASK_PRIORITIES) as [TaskPriority, string][]).map(([id, label]) => (
                    <option key={id} value={id}>{label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Date limite">
                <input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} className={inputClass} />
              </Field>
            </div>
            <div>
              <p className="mb-1 text-[11px] font-medium text-ink-secondary">Assignée à</p>
              <div className="flex flex-wrap gap-1.5">
                {studio.members.map((member) => {
                  const active = assignees.includes(member.pseudo);
                  return (
                    <button
                      key={member.pseudo}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setAssignees((current) =>
                          active ? current.filter((pseudo) => pseudo !== member.pseudo) : [...current, member.pseudo],
                        )
                      }
                      className={`rounded-full border px-2 py-0.5 text-[10px] ${
                        active
                          ? 'border-accent/40 bg-accent/15 text-accent'
                          : 'border-white/12 text-ink-secondary hover:bg-white/[0.06]'
                      }`}
                    >
                      {member.displayName}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <p className="whitespace-pre-line text-xs leading-relaxed text-ink-secondary">
            {task.description || 'Aucune description.'}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-black/15 p-3">
            <p className="text-[9px] font-semibold uppercase tracking-wider text-ink-muted">Commentaires</p>
            <div className="mt-1.5 space-y-1.5">
              {task.comments.length === 0 ? <p className="text-[10px] text-ink-muted">Aucun commentaire.</p> : null}
              {task.comments.map((item) => (
                <div key={item.id} className="rounded-lg bg-white/[0.035] px-2 py-1.5">
                  <p className="text-[9px] text-ink-muted">{item.author} · {formatDate(item.at, true)}</p>
                  <p className="text-[10px] text-ink-secondary">{item.body}</p>
                </div>
              ))}
            </div>
            {canEdit ? (
              <form onSubmit={submitComment} className="mt-2 flex gap-1.5">
                <input
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  placeholder="Commenter…"
                  className={`${inputClass} flex-1`}
                />
                <GhostButton type="submit" disabled={!comment.trim()} className="px-2">
                  <MessageSquare className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                </GhostButton>
              </form>
            ) : null}
          </div>
          <div className="rounded-xl border border-white/10 bg-black/15 p-3">
            <p className="text-[9px] font-semibold uppercase tracking-wider text-ink-muted">Historique</p>
            <ul className="mt-1.5 space-y-1">
              {task.history.length === 0 ? <li className="text-[10px] text-ink-muted">Aucune modification.</li> : null}
              {task.history.slice(0, 8).map((item) => (
                <li key={item.id} className="text-[10px] text-ink-secondary">
                  <span className="text-ink-muted">{formatDate(item.at, true)}</span> · {item.author} · {item.label}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <GhostButton onClick={onClose}>Fermer</GhostButton>
          {canEdit ? <PrimaryButton onClick={save}>Enregistrer</PrimaryButton> : null}
        </div>
      </div>
    </ModalDialog>
  );
}

function ProjectDialog({
  studio,
  actorPseudo,
  project,
  onClose,
}: Props & { project: StudioProject; onClose: () => void }) {
  const tasks = useStudiosStore((state) => state.tasks);
  const updateTask = useStudiosStore((state) => state.updateTask);
  const run = useRunStudioAction();
  const [creatingTask, setCreatingTask] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const projectTasks = useMemo(
    () => tasks.filter((task) => task.projectId === project.id),
    [project.id, tasks],
  );
  const selectedTask = projectTasks.find((task) => task.id === selectedTaskId) ?? null;
  const canManage = can(studio, actorPseudo, 'tasks.manage');

  const move = (task: StudioTask, direction: -1 | 1) => {
    const index = TASK_COLUMNS.findIndex((column) => column.id === task.status);
    const next = TASK_COLUMNS[index + direction];
    if (!next || !canManage) return;
    run(() => updateTask(actorPseudo, task.id, { status: next.id }));
  };

  return (
    <ModalDialog
      open
      onClose={onClose}
      title={project.name}
      description={project.description || 'Tableau de tâches du projet.'}
      maxWidthClass="max-w-6xl"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10px] text-ink-muted">
            <CalendarDays className="h-3 w-3" aria-hidden="true" /> Créé le {formatDate(project.createdAt)}
          </span>
          {canManage ? (
            <PrimaryButton onClick={() => setCreatingTask(true)}>
              <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" /> Nouvelle tâche
            </PrimaryButton>
          ) : null}
        </div>
        <div className="grid gap-2 md:grid-cols-5">
          {TASK_COLUMNS.map((column) => {
            const columnTasks = projectTasks.filter((task) => task.status === column.id);
            return (
              <div key={column.id} className="rounded-xl border border-white/10 bg-black/20 p-2">
                <div className="mb-2 flex items-center justify-between gap-1">
                  <p className="text-[10px] font-semibold text-ink-primary">{column.label}</p>
                  <span className="rounded-full bg-white/10 px-1.5 text-[9px] text-ink-muted">{columnTasks.length}</span>
                </div>
                <div className="space-y-1.5">
                  {columnTasks.map((task) => (
                    <div key={task.id} className="rounded-lg border border-white/10 bg-white/[0.04] p-2">
                      <button type="button" onClick={() => setSelectedTaskId(task.id)} className="block w-full text-left">
                        <p className="text-[10px] font-medium leading-snug text-ink-primary">{task.title}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          <Pill
                            tone={
                              task.priority === 'urgent'
                                ? 'danger'
                                : task.priority === 'high'
                                  ? 'warning'
                                  : 'neutral'
                            }
                          >
                            {TASK_PRIORITIES[task.priority]}
                          </Pill>
                          {task.assignees.length > 0 ? (
                            <span className="inline-flex items-center gap-0.5 text-[8px] text-ink-muted">
                              <Users className="h-2.5 w-2.5" aria-hidden="true" />
                              {task.assignees.length}
                            </span>
                          ) : null}
                          {task.comments.length > 0 ? (
                            <span className="inline-flex items-center gap-0.5 text-[8px] text-ink-muted">
                              <MessageSquare className="h-2.5 w-2.5" aria-hidden="true" />
                              {task.comments.length}
                            </span>
                          ) : null}
                        </div>
                      </button>
                      {canManage ? (
                        <div className="mt-1 flex items-center justify-between gap-1 border-t border-white/8 pt-1">
                          <button
                            type="button"
                            disabled={column.id === 'todo'}
                            onClick={() => move(task, -1)}
                            className="rounded p-0.5 text-ink-muted hover:bg-white/10 hover:text-ink-primary disabled:opacity-25"
                            aria-label={`Reculer ${task.title}`}
                          >
                            <ArrowLeft className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                          </button>
                          <span className="text-[8px] text-ink-muted">{column.hint}</span>
                          <button
                            type="button"
                            disabled={column.id === 'done'}
                            onClick={() => move(task, 1)}
                            className="rounded p-0.5 text-ink-muted hover:bg-white/10 hover:text-ink-primary disabled:opacity-25"
                            aria-label={`Avancer ${task.title}`}
                          >
                            <ArrowRight className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ))}
                  {columnTasks.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-white/10 px-1.5 py-2 text-[9px] text-ink-muted">
                      Aucune tâche
                    </p>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {creatingTask ? (
        <CreateTaskDialog
          studio={studio}
          actorPseudo={actorPseudo}
          project={project}
          onClose={() => setCreatingTask(false)}
        />
      ) : null}

      {selectedTask ? (
        <TaskDialog
          key={selectedTask.id}
          studio={studio}
          actorPseudo={actorPseudo}
          task={selectedTask}
          onClose={() => setSelectedTaskId(null)}
        />
      ) : null}
    </ModalDialog>
  );
}

export function ProjectsTab({ studio, actorPseudo }: Props) {
  const projects = useStudiosStore((state) => state.projects);
  const tasks = useStudiosStore((state) => state.tasks);
  const [creating, setCreating] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const studioProjects = useMemo(
    () => projects.filter((project) => project.studioId === studio.id),
    [projects, studio.id],
  );
  const selectedProject = studioProjects.find((project) => project.id === selectedProjectId) ?? null;
  const canManageProjects = can(studio, actorPseudo, 'projects.manage');

  return (
    <div className="space-y-4">
      <Panel className="p-4">
        <SectionHeading
          title="Projets"
          description="Plusieurs projets en parallèle, chacun avec son tableau de tâches et son salon."
          icon={<FolderKanban className="h-4 w-4" strokeWidth={1.8} />}
          actions={
            canManageProjects ? (
              <PrimaryButton onClick={() => setCreating(true)}>
                <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" /> Nouveau projet
              </PrimaryButton>
            ) : null
          }
        />
        {studioProjects.length === 0 ? (
          <p className="rounded-xl border border-white/10 bg-black/15 p-4 text-xs text-ink-muted">
            Aucun projet. Crée un projet pour organiser les tâches de l’équipe.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {studioProjects.map((project) => {
              const projectTasks = tasks.filter((task) => task.projectId === project.id);
              const done = projectTasks.filter((task) => task.status === 'done').length;
              const progress = projectTasks.length > 0 ? Math.round((done / projectTasks.length) * 100) : 0;
              return (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => setSelectedProjectId(project.id)}
                  className="rounded-xl border border-white/10 bg-black/15 p-3 text-left transition-colors hover:border-white/25 hover:bg-white/[0.04]"
                >
                  <div className="flex items-start gap-2">
                    <span className="mt-0.5 h-8 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: project.color }} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-ink-primary">{project.name}</p>
                      <p className="mt-0.5 line-clamp-2 text-[10px] text-ink-muted">{project.description || 'Sans description'}</p>
                    </div>
                    <span className="text-[9px] text-ink-muted">{done}/{projectTasks.length}</span>
                  </div>
                  <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={`Progression ${project.name}`}>
                    <div className="h-full rounded-full" style={{ width: `${progress}%`, backgroundColor: project.color }} />
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {TASK_COLUMNS.map((column) => {
                      const count = projectTasks.filter((task) => task.status === column.id).length;
                      if (count === 0) return null;
                      return (
                        <span key={column.id} className="rounded bg-white/[0.05] px-1.5 py-0.5 text-[8px] text-ink-muted">
                          {column.label} {count}
                        </span>
                      );
                    })}
                  </div>
                </button>
              );
            })}
          </div>
        )}
        <p className="mt-3 flex items-center gap-1.5 text-[10px] text-ink-muted">
          <CheckCircle2 className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
          Les colonnes suivent le flux : à faire, en cours, en attente, en test, terminé.
        </p>
      </Panel>

      {creating ? <CreateProjectDialog studio={studio} actorPseudo={actorPseudo} onClose={() => setCreating(false)} /> : null}
      {selectedProject ? (
        <ProjectDialog
          studio={studio}
          actorPseudo={actorPseudo}
          project={selectedProject}
          onClose={() => setSelectedProjectId(null)}
        />
      ) : null}
    </div>
  );
}
