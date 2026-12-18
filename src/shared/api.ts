// Gemeinsame Typen für Worker und Oberfläche.

export type Role = 'owner' | 'member';
export type ChatMode = 'chat' | 'code';
export type ModelKind = 'student' | 'teacher';

export type RouteReason =
  | 'default'
  | 'user_choice'
  | 'hard_task'
  | 'student_failed'
  | 'budget'
  | 'reserve'
  | 'student_unconfigured'
  | 'student_error'
  | 'teacher_quota'
  | 'teacher_error';

export interface Me {
  id: string;
  name: string;
  role: Role;
  learningOptIn: boolean;
}

export interface PasskeyInfo {
  id: string;
  name: string | null;
  createdAt: number;
  lastUsedAt: number | null;
  backedUp: boolean;
}

export interface MeResponse {
  user: Me;
  passkeys: PasskeyInfo[];
}

export interface SessionInfo {
  user: Me | null;
}

export interface AuthState {
  setupRequired: boolean;
}

export interface ConversationSummary {
  id: string;
  title: string;
  mode: ChatMode;
  updatedAt: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  modelKind: ModelKind | null;
  modelLabel: string | null;
  status: 'done' | 'partial' | 'error';
  createdAt: number;
}

export interface ConversationDetail extends ConversationSummary {
  messages: ChatMessage[];
}

export interface ChatRequest {
  conversationId?: string;
  message: string;
  mode?: ChatMode;
  /** Ausdrücklich den Lehrer fragen. */
  teacher?: boolean;
  /** Privat: nichts wird auf dem Server gespeichert, der Verlauf kommt vom Gerät. */
  private?: boolean;
  history?: { role: 'user' | 'assistant'; content: string }[];
}

/** Ereignisse im SSE-Stream von POST /api/chat. */
export type ChatEvent =
  | { type: 'meta'; conversationId: string | null; userMessageId: string | null; assistantMessageId: string }
  | { type: 'route'; target: ModelKind; label: string; reason: RouteReason }
  | { type: 'waking' }
  | { type: 'delta'; text: string }
  | { type: 'done'; messageId: string; label: string; durationMs: number; tokensIn: number; tokensOut: number }
  | { type: 'error'; code: string; message: string; partial: boolean };

export interface StatusResponse {
  student: {
    configured: boolean;
    /** 'self' = eigener Rechner/Server, 'modal' = Modal mit Gratis-Guthaben. */
    hosting: 'self' | 'modal';
    state: 'awake' | 'asleep';
    label: string;
    blocked: boolean;
  };
  budget: {
    /** Nur bei Modal gibt es ein Guthaben. */
    applies: boolean;
    usedUsd: number;
    /** Gesamt pro Monat = geschenkt + selbst bezahlt. */
    limitUsd: number;
    freeUsd: number;
    extraUsd: number;
    stopUsd: number;
    ratio: number;
  };
  /** RunPod-Reserve: einmaliges Guthaben, null = nicht eingerichtet. */
  reserve: {
    label: string;
    usedUsd: number;
    limitUsd: number;
    stopUsd: number;
    ratio: number;
    blocked: boolean;
    state: 'awake' | 'asleep';
  } | null;
  teacher: {
    label: string;
    neuronsToday: number;
    neuronLimit: number;
    callsToday: number;
    callLimit: number;
  };
  quota: {
    messagesToday: number;
    messageLimit: number;
  };
}

export interface InviteInfo {
  id: string;
  note: string | null;
  role: Role;
  expiresAt: number;
  usedAt: number | null;
  usedBy: string | null;
  createdAt: number;
}

export interface ApiError {
  error: string;
  code: string;
}
