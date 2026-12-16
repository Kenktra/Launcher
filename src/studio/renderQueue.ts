import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { StudioAppId } from './store';

/**
 * File de rendus du Studio.
 *
 * Les outils ajoutent un travail avec `enqueueRender`, puis signalent son
 * avancement. Rien n'est simulé ici : un travail n'apparaît que si un outil
 * l'a réellement créé.
 */

export type RenderStatus = 'queued' | 'running' | 'done' | 'error';

export interface RenderJob {
  id: string;
  tool: StudioAppId;
  label: string;
  status: RenderStatus;
  progress: number;
  createdAt: string;
  finishedAt?: string;
  error?: string;
}

export interface RenderQueueStats {
  total: number;
  queued: number;
  running: number;
  done: number;
  error: number;
  percent: number;
}

interface RenderQueueState {
  jobs: RenderJob[];
  enqueue: (input: { tool: StudioAppId; label: string }) => string;
  start: (id: string) => void;
  progress: (id: string, percent: number) => void;
  finish: (id: string, status: 'done' | 'error', error?: string) => void;
  remove: (id: string) => void;
  clearDone: () => void;
  queueStats: () => RenderQueueStats;
}

export function computeQueueStats(jobs: RenderJob[]): RenderQueueStats {
  const queued = jobs.filter((job) => job.status === 'queued').length;
  const running = jobs.filter((job) => job.status === 'running').length;
  const done = jobs.filter((job) => job.status === 'done').length;
  const error = jobs.filter((job) => job.status === 'error').length;
  const active = jobs.filter((job) => job.status === 'queued' || job.status === 'running');
  const percent = active.length
    ? Math.round(active.reduce((sum, job) => sum + job.progress, 0) / active.length)
    : 0;
  return { total: jobs.length, queued, running, done, error, percent };
}

function isRenderJob(value: unknown): value is RenderJob {
  if (!value || typeof value !== 'object') return false;
  const job = value as Partial<RenderJob>;
  return (
    typeof job.id === 'string' &&
    (job.tool === 'model' || job.tool === 'photo' || job.tool === 'video' || job.tool === 'code') &&
    typeof job.label === 'string' &&
    (job.status === 'queued' ||
      job.status === 'running' ||
      job.status === 'done' ||
      job.status === 'error') &&
    typeof job.progress === 'number' &&
    Number.isFinite(job.progress) &&
    typeof job.createdAt === 'string'
  );
}

export const useRenderQueueStore = create<RenderQueueState>()(
  persist(
    (set, get) => ({
      jobs: [],

      enqueue: ({ tool, label }) => {
        const id = `job-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        const job: RenderJob = {
          id,
          tool,
          label,
          status: 'queued',
          progress: 0,
          createdAt: new Date().toISOString(),
        };
        set((state) => ({ jobs: [job, ...state.jobs].slice(0, 40) }));
        return id;
      },

      start: (id) =>
        set((state) => ({
          jobs: state.jobs.map((job) =>
            job.id === id ? { ...job, status: 'running', progress: 0 } : job,
          ),
        })),

      progress: (id, percent) =>
        set((state) => ({
          jobs: state.jobs.map((job) =>
            job.id === id
              ? {
                  ...job,
                  status: job.status === 'queued' ? 'running' : job.status,
                  progress: Math.max(0, Math.min(100, Math.round(percent))),
                }
              : job,
          ),
        })),

      finish: (id, status, error) =>
        set((state) => ({
          jobs: state.jobs.map((job) =>
            job.id === id
              ? {
                  ...job,
                  status,
                  progress: status === 'done' ? 100 : job.progress,
                  finishedAt: new Date().toISOString(),
                  error,
                }
              : job,
          ),
        })),

      remove: (id) => set((state) => ({ jobs: state.jobs.filter((job) => job.id !== id) })),

      clearDone: () =>
        set((state) => ({
          jobs: state.jobs.filter((job) => job.status !== 'done' && job.status !== 'error'),
        })),

      queueStats: () => computeQueueStats(get().jobs),
    }),
    {
      name: 'gl.studio.render-queue.v1',
      version: 1,
      migrate: (persisted) => persisted as RenderQueueState,
      partialize: (state) => ({ jobs: state.jobs }),
      merge: (persisted, current) => {
        const raw = persisted as { jobs?: unknown } | undefined;
        if (!raw || typeof raw !== 'object') return current;
        const jobs = Array.isArray(raw.jobs) ? raw.jobs.filter(isRenderJob) : current.jobs;
        return { ...current, jobs };
      },
    },
  ),
);

/** Raccourci pour les outils : crée un travail et renvoie son identifiant. */
export function enqueueRender(tool: StudioAppId, label: string): string {
  return useRenderQueueStore.getState().enqueue({ tool, label });
}
