import { describe, expect, it } from 'vitest';
import { difficulty, HARD_THRESHOLD, route, type RouteInput } from '../../src/worker/ai/router';
import { parseChunk } from '../../src/worker/ai/stream';
import { fitHistory, titleFrom } from '../../src/worker/ai/prompt';

const base: RouteInput = {
  text: 'Wie spät ist es in Tokio?',
  mode: 'chat',
  wantsTeacher: false,
  studentFailures: 0,
  studentConfigured: true,
  studentBlocked: false,
  teacherAvailable: true,
};

describe('Router', () => {
  it('nimmt standardmäßig den Schüler, mit Lehrer als Rückfall', () => {
    expect(route(base)).toEqual({ target: 'student', reason: 'default', fallback: 'teacher' });
  });

  it('respektiert den Wunsch nach dem Lehrer', () => {
    expect(route({ ...base, wantsTeacher: true })).toMatchObject({ target: 'teacher', reason: 'user_choice' });
  });

  it('nimmt den Schüler, wenn der Lehrer gewünscht, aber sein Kontingent leer ist', () => {
    expect(route({ ...base, wantsTeacher: true, teacherAvailable: false })).toMatchObject({ target: 'student', reason: 'teacher_quota' });
  });

  it('schickt schwere Aufgaben und zweimal gescheiterte Versuche zum Lehrer', () => {
    const hard = 'Bitte refaktoriere die Architektur, optimiere die Performance und behebe die Race Condition. '.repeat(30);
    expect(difficulty(hard, 'code')).toBeGreaterThanOrEqual(HARD_THRESHOLD);
    expect(route({ ...base, text: hard, mode: 'code' })).toMatchObject({ target: 'teacher', reason: 'hard_task', fallback: 'student' });
    expect(route({ ...base, studentFailures: 2 })).toMatchObject({ target: 'teacher', reason: 'student_failed' });
  });

  it('nimmt die Reserve, wenn der Hauptweg gesperrt oder nicht eingerichtet ist', () => {
    expect(route({ ...base, studentBlocked: true, reserveUsable: true })).toEqual({ target: 'student', reason: 'reserve', fallback: 'teacher' });
    expect(route({ ...base, studentConfigured: false, reserveUsable: true })).toMatchObject({ target: 'student', reason: 'reserve' });
    // Ist auch die Reserve leer, bleibt der Lehrer.
    expect(route({ ...base, studentBlocked: true, reserveUsable: false })).toMatchObject({ target: 'teacher', reason: 'budget' });
    // Wunsch nach dem Lehrer: Reserve als Rückfall.
    expect(route({ ...base, studentBlocked: true, reserveUsable: true, wantsTeacher: true })).toMatchObject({ target: 'teacher', fallback: 'student' });
  });

  it('weicht bei Guthaben-Grenze oder fehlender Einrichtung auf den Lehrer aus', () => {
    expect(route({ ...base, studentBlocked: true })).toMatchObject({ target: 'teacher', reason: 'budget', fallback: null });
    expect(route({ ...base, studentConfigured: false })).toMatchObject({ target: 'teacher', reason: 'student_unconfigured' });
  });

  it('stuft kurze Fragen als leicht ein', () => {
    expect(difficulty('Was ist 2+2?', 'chat')).toBeLessThan(HARD_THRESHOLD);
  });
});

describe('Stream-Formate', () => {
  it('versteht OpenAI- und Workers-AI-Blöcke', () => {
    expect([...parseChunk('{"choices":[{"delta":{"content":"Hi"}}]}')]).toEqual([{ type: 'delta', text: 'Hi' }]);
    expect([...parseChunk('{"response":"Hallo"}')]).toEqual([{ type: 'delta', text: 'Hallo' }]);
    expect([...parseChunk('{"choices":[],"usage":{"prompt_tokens":3,"completion_tokens":4}}')]).toEqual([{ type: 'usage', tokensIn: 3, tokensOut: 4 }]);
    expect([...parseChunk('[DONE]')]).toEqual([]);
    expect([...parseChunk('kein json')]).toEqual([]);
    // Denk-Inhalte werden nicht angezeigt.
    expect([...parseChunk('{"choices":[{"delta":{"reasoning_content":"hmm"}}]}')]).toEqual([]);
  });
});

describe('Kontext', () => {
  it('kürzt den Verlauf von vorne und beginnt mit einer Nutzer-Nachricht', () => {
    const history = Array.from({ length: 40 }, (_, i) => ({ role: (i % 2 ? 'assistant' : 'user') as 'user' | 'assistant', content: `n${i}` }));
    const fitted = fitHistory(history);
    expect(fitted.length).toBeLessThanOrEqual(30);
    expect(fitted[0]?.role).toBe('user');
    expect(fitted.at(-1)?.content).toBe('n39');
  });

  it('bildet kurze Titel', () => {
    expect(titleFrom('  Hallo   Welt ')).toBe('Hallo Welt');
    expect(titleFrom('x'.repeat(100))).toHaveLength(58);
  });
});
