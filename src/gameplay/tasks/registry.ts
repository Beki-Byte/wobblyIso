import { CHALLENGES } from './challenges';
import { JOB_TASKS } from './jobs';
import { LEGACY_TASKS } from './legacy';
import { MAIN_MISSIONS, SIDE_MISSIONS } from './missions';
import type { TaskDef } from './types';

/** Alle Aufgaben des Spiels (Missionen, Jobs, Herausforderungen). */
export const ALL_TASKS: TaskDef[] = [...MAIN_MISSIONS, ...SIDE_MISSIONS, ...LEGACY_TASKS, ...JOB_TASKS, ...CHALLENGES];
