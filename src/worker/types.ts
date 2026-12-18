import type { Role } from '../shared/api';

/** Austauschbare Abhängigkeiten, damit Tests Schüler und Lehrer ersetzen können. */
export interface Deps {
  fetch: typeof fetch;
  now: () => number;
  /** Ersetzt in Tests das Workers-AI-Binding. */
  ai?: AiRunner;
}

/** Der Teil von Workers AI, den die App braucht. */
export interface AiRunner {
  run(model: string, input: Record<string, unknown>, options?: Record<string, unknown>): Promise<unknown>;
}

export interface SessionUser {
  id: string;
  name: string;
  role: Role;
  learningOptIn: boolean;
  dailyMessageLimit: number | null;
}

export interface AppEnv {
  Bindings: Env & {
    SETUP_TOKEN?: string;
    STUDENT_URL?: string;
    STUDENT_KEY?: string;
    /** RunPod-Serverless-Adresse der Reserve, z. B. https://api.runpod.ai/v2/<id>/openai */
    RESERVE_URL?: string;
    /** RunPod-API-Schlüssel für die Reserve. */
    RESERVE_KEY?: string;
  };
  Variables: {
    deps: Deps;
    user: SessionUser;
    sessionHash: string;
  };
}

export type Bindings = AppEnv['Bindings'];
