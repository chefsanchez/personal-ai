import type { ChatMode, ModelKind, RouteReason } from '../../shared/api';

export interface RouteInput {
  text: string;
  mode: ChatMode;
  /** Person hat „Lehrer fragen“ gewählt. */
  wantsTeacher: boolean;
  /** Wie oft der Schüler bei dieser Aufgabe schon an Tests gescheitert ist (Coding-Agent). */
  studentFailures: number;
  /** Hauptweg (Modal oder eigener Server) ist eingerichtet bzw. verbunden. */
  studentConfigured: boolean;
  /** Monatsguthaben des Hauptwegs ist fast aufgebraucht. */
  studentBlocked: boolean;
  /** RunPod-Reserve ist eingerichtet und hat noch Guthaben. */
  reserveUsable?: boolean;
  teacherAvailable: boolean;
}

export interface RouteDecision {
  target: ModelKind;
  reason: RouteReason;
  /** Wohin bei einem Fehler vor dem ersten Token gewechselt werden darf. */
  fallback: ModelKind | null;
}

const HARD_WORDS =
  /\b(architektur|architecture|refactor\w*|refaktor\w*|migrier\w*|nebenläufig\w*|concurren\w*|race condition|deadlock|sicherheitslücke|vulnerab\w*|beweis\w*|proof|komplexität|complexity|optimier\w*|performance|verteilt\w*|distributed|compiler|parser)\b/giu;

/**
 * Schätzt, ob eine Aufgabe schwer ist. Bewusst einfach und nachvollziehbar;
 * später ersetzt durch eine gelernte Einschätzung aus den Ergebnissen.
 */
export function difficulty(text: string, mode: ChatMode): number {
  let score = 0;
  if (text.length > 2000) score += 2;
  if (text.length > 6000) score += 2;
  const fences = text.match(/```/g)?.length ?? 0;
  if (fences >= 4) score += 1;
  const words = new Set((text.match(HARD_WORDS) ?? []).map((w) => w.toLowerCase()));
  score += Math.min(3, words.size);
  if (mode === 'code') score += 1;
  return score;
}

export const HARD_THRESHOLD = 4;

/**
 * Entscheidet zwischen Schüler (Standard) und Lehrer.
 * Reihenfolge: Wunsch der Person, Verfügbarkeit, Guthaben, gescheiterte Versuche, Schwierigkeit.
 * Der Schüler hat zwei Wege: den Hauptweg und die Reserve. Welcher genutzt wird, entscheidet
 * der Chat (erst Hauptweg, dann Reserve); hier zählt nur, ob überhaupt einer frei ist.
 */
export function route(input: RouteInput): RouteDecision {
  const primaryUsable = input.studentConfigured && !input.studentBlocked;
  const studentUsable = primaryUsable || Boolean(input.reserveUsable);
  const studentFallback = studentUsable ? 'student' : null;
  const teacherFallback = input.teacherAvailable ? 'teacher' : null;

  if (input.wantsTeacher) {
    if (input.teacherAvailable) return { target: 'teacher', reason: 'user_choice', fallback: studentFallback };
    if (studentUsable) return { target: 'student', reason: 'teacher_quota', fallback: null };
  }
  if (!studentUsable) {
    return { target: 'teacher', reason: input.studentConfigured ? 'budget' : 'student_unconfigured', fallback: null };
  }
  if (input.teacherAvailable && input.studentFailures >= 2) {
    return { target: 'teacher', reason: 'student_failed', fallback: 'student' };
  }
  if (input.teacherAvailable && difficulty(input.text, input.mode) >= HARD_THRESHOLD) {
    return { target: 'teacher', reason: 'hard_task', fallback: 'student' };
  }
  return { target: 'student', reason: primaryUsable ? 'default' : 'reserve', fallback: teacherFallback };
}
