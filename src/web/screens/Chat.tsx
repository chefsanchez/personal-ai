import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ChatMessage, ChatMode, ConversationDetail, ModelKind, StatusResponse } from '../../shared/api';
import { ErrorNotice, SkeletonLines, toast } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { Markdown } from '../components/Markdown';
import { api, ApiFailure, chatStream } from '../lib/api';
import { navigate, onLinkClick } from '../lib/router';
import { FrameBuffer, streamEnded, streamStarted } from '../lib/stream-buffer';

interface UiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  modelKind: ModelKind | null;
  modelLabel: string | null;
  status: ChatMessage['status'] | 'streaming';
  waking?: boolean;
  error?: string;
}

interface Props {
  /** 'neu' für einen neuen Chat, sonst die Chat-ID. */
  chatId: string;
  status: StatusResponse | null;
  onChanged: () => void;
}

const isTouch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export function Chat({ chatId, status, onChanged }: Props) {
  const initialMode: ChatMode = new URLSearchParams(location.search).get('modus') === 'code' ? 'code' : 'chat';
  const [conversationId, setConversationId] = useState<string | null>(chatId === 'neu' ? null : chatId);
  const [title, setTitle] = useState('Neuer Chat');
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [loading, setLoading] = useState(chatId !== 'neu');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<ChatMode>(initialMode);
  const [teacher, setTeacher] = useState(false);
  const [privateMode, setPrivateMode] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  // Synchron mitgeführt, damit das Umschreiben der Adresse nach dem ersten Senden nicht neu lädt.
  const idRef = useRef<string | null>(chatId === 'neu' ? null : chatId);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Chat laden, wenn sich die ID von außen ändert (nicht nach dem ersten Senden).
  const load = useCallback(async (id: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const detail = await api<ConversationDetail>(`/conversations/${encodeURIComponent(id)}`);
      setTitle(detail.title);
      setMode(detail.mode);
      setMessages(detail.messages.map((m) => ({ ...m })));
      stickRef.current = true;
    } catch (error) {
      setLoadError((error as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (chatId === 'neu') {
      if (idRef.current !== null || messages.length) {
        abortRef.current?.abort();
        idRef.current = null;
        setConversationId(null);
        setMessages([]);
        setTitle('Neuer Chat');
        setPrivateMode(false);
      }
      setLoading(false);
      textareaRef.current?.focus();
      return;
    }
    if (chatId !== idRef.current) {
      abortRef.current?.abort();
      idRef.current = chatId;
      setConversationId(chatId);
      void load(chatId);
    } else if (!messages.length && !streaming) {
      void load(chatId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId]);

  useEffect(() => () => abortRef.current?.abort(), []);

  // Mitscrollen, solange die Person unten ist; Hochscrollen stoppt es.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  function onScroll() {
    const el = scrollRef.current;
    if (!el) return;
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }

  function autosize() {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }

  function update(id: string, change: (m: UiMessage) => UiMessage) {
    setMessages((list) => list.map((m) => (m.id === id ? change(m) : m)));
  }

  async function send(text: string, retryOf?: string) {
    const message = text.trim();
    if (!message || streaming) return;
    const history = privateMode
      ? messages.filter((m) => m.status !== 'error' && m.content).map((m) => ({ role: m.role, content: m.content }))
      : undefined;
    const userId = `local-${crypto.randomUUID()}`;
    const replyId = `local-${crypto.randomUUID()}`;
    setMessages((list) => [
      ...list.filter((m) => m.id !== retryOf),
      ...(retryOf ? [] : [{ id: userId, role: 'user' as const, content: message, modelKind: null, modelLabel: null, status: 'done' as const }]),
      { id: replyId, role: 'assistant', content: '', modelKind: null, modelLabel: null, status: 'streaming' },
    ]);
    if (!retryOf) {
      setInput('');
      requestAnimationFrame(autosize);
    }
    stickRef.current = true;
    setStreaming(true);
    streamStarted();
    const controller = new AbortController();
    abortRef.current = controller;
    const buffer = new FrameBuffer((chunk) => update(replyId, (m) => ({ ...m, content: m.content + chunk, waking: false })));
    let currentId = replyId;
    try {
      for await (const event of chatStream(
        {
          conversationId: privateMode ? undefined : (conversationId ?? undefined),
          message,
          mode,
          teacher,
          private: privateMode,
          history,
        },
        controller.signal,
      )) {
        switch (event.type) {
          case 'meta':
            if (event.conversationId && event.conversationId !== idRef.current) {
              idRef.current = event.conversationId;
              setConversationId(event.conversationId);
              navigate(`/chat/${event.conversationId}`, { replace: true });
              if (!conversationId) setTitle(message.length > 60 ? `${message.slice(0, 57)}…` : message);
            }
            break;
          case 'route':
            buffer.drain();
            update(currentId, (m) => ({ ...m, modelKind: event.target, modelLabel: event.label }));
            break;
          case 'waking':
            update(currentId, (m) => ({ ...m, waking: true }));
            break;
          case 'delta':
            buffer.push(event.text);
            break;
          case 'done':
            buffer.drain();
            update(currentId, (m) => ({ ...m, id: event.messageId, status: 'done', waking: false, modelLabel: event.label }));
            currentId = event.messageId;
            break;
          case 'error':
            buffer.drain();
            update(currentId, (m) => ({ ...m, status: event.partial ? 'partial' : 'error', waking: false, error: event.message }));
            break;
        }
      }
      buffer.drain();
      if (controller.signal.aborted) update(currentId, (m) => ({ ...m, status: m.content ? 'partial' : 'error', waking: false, error: m.content ? undefined : 'Abgebrochen' }));
    } catch (error) {
      buffer.drain();
      const messageText = error instanceof ApiFailure ? error.message : 'Verbindung unterbrochen';
      update(currentId, (m) => ({ ...m, status: m.content ? 'partial' : 'error', waking: false, error: messageText }));
    } finally {
      setStreaming(false);
      streamEnded();
      abortRef.current = null;
      if (!privateMode) onChanged();
    }
  }

  function retry(failed: UiMessage) {
    const index = messages.findIndex((m) => m.id === failed.id);
    const question = [...messages.slice(0, index)].reverse().find((m) => m.role === 'user');
    if (question) void send(question.content, failed.id);
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast('Kopiert');
    } catch {
      toast('Kopieren nicht möglich');
    }
  }

  const subtitle = privateMode
    ? 'Privat · wird nicht gespeichert'
    : teacher
      ? 'Lehrer'
      : status?.student.configured
        ? `Auto · ${status.student.label}`
        : 'Auto · Lehrer';

  // Auf eigenem Server gibt es kein Aufwachen; ein „waking“ kommt dort nur von der Cloud-Reserve.
  const wakingText = 'Unser Modell wacht auf …';

  return (
    <div class="chat">
      <header class="chat-header">
        <a class="icon-btn chat-back" href="/chats" aria-label="Zurück zu den Chats" onClick={(e) => onLinkClick(e, '/chats')} style={{ color: 'var(--accent)' }}>
          <Icon name="back" />
        </a>
        <div class="chat-title">
          <strong class="ellipsis">{privateMode ? 'Privater Chat' : title}</strong>
          <span>{subtitle}</span>
        </div>
        <a class="icon-btn" href="/chat/neu" aria-label="Neuer Chat" onClick={(e) => onLinkClick(e, '/chat/neu')} style={{ color: 'var(--accent)' }}>
          <Icon name="compose" />
        </a>
      </header>

      <div class="messages" ref={scrollRef} onScroll={onScroll}>
        <div class="messages-inner" aria-live="polite">
          {loading && <SkeletonLines lines={4} />}
          {loadError && <ErrorNotice message={loadError} onRetry={() => conversationId && void load(conversationId)} />}
          {!loading && !loadError && messages.length === 0 && (
            <div class="notice" style={{ marginTop: '24vh' }}>
              <Icon name="spark" />
              <div>
                <strong>Womit kann ich helfen?</strong>
                <div class="muted" style={{ fontSize: '14px' }}>
                  {mode === 'code' ? 'Beschreibe dein Coding-Problem oder füge Code ein.' : 'Frag einfach drauflos – Text, Code, Ideen.'}
                </div>
              </div>
            </div>
          )}
          {messages.map((m) =>
            m.role === 'user' ? (
              <div key={m.id} class="msg msg-user">
                {m.content}
              </div>
            ) : (
              <article key={m.id} class="msg msg-ai">
                {m.waking && !m.content && (
                  <span class="waking">
                    <span class="dots" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                    {wakingText}
                  </span>
                )}
                {!m.waking && !m.content && m.status === 'streaming' && (
                  <span class="dots" aria-label="Antwort wird erzeugt">
                    <i />
                    <i />
                    <i />
                  </span>
                )}
                {m.content && <Markdown text={m.content} />}
                {m.error && <ErrorNotice message={m.error} onRetry={!streaming ? () => retry(m) : undefined} />}
                {m.status !== 'streaming' && m.content && (
                  <>
                    <div class="msg-meta">
                      {m.modelLabel && <span class={m.modelKind === 'student' ? 'badge badge-accent' : 'badge'}>{m.modelLabel}</span>}
                      {m.status === 'partial' && <span>unvollständig</span>}
                    </div>
                    <div class="msg-actions" role="group" aria-label="Aktionen zur Antwort">
                      <button class="icon-btn" aria-label="Antwort kopieren" onClick={() => void copy(m.content)}>
                        <Icon name="copy" size={20} />
                      </button>
                    </div>
                  </>
                )}
              </article>
            ),
          )}
        </div>
      </div>

      <form
        class="composer"
        onSubmit={(event) => {
          event.preventDefault();
          void send(input);
        }}
      >
        <div class="composer-inner">
          <div class="modes" role="group" aria-label="Modus">
            <button type="button" class="chip" aria-pressed={mode === 'code'} onClick={() => setMode(mode === 'code' ? 'chat' : 'code')}>
              <Icon name="code" size={16} />
              Code
            </button>
            <button type="button" class="chip" aria-pressed={teacher} onClick={() => setTeacher(!teacher)}>
              <Icon name="teacher" size={16} />
              Lehrer
            </button>
            <button
              type="button"
              class="chip"
              aria-pressed={privateMode}
              disabled={messages.length > 0 && !privateMode}
              title={messages.length > 0 && !privateMode ? 'Privat geht nur in einem neuen Chat' : undefined}
              onClick={() => setPrivateMode(!privateMode)}
            >
              <Icon name="key" size={16} />
              Privat
            </button>
          </div>
          <div class="composer-row">
            <label class="sr-only" for="message">
              Nachricht
            </label>
            <textarea
              id="message"
              ref={textareaRef}
              rows={1}
              placeholder="Nachricht"
              value={input}
              maxLength={12000}
              enterkeyhint={isTouch ? 'enter' : 'send'}
              onInput={(event) => {
                setInput(event.currentTarget.value);
                autosize();
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !isTouch && !event.isComposing) {
                  event.preventDefault();
                  void send(input);
                }
              }}
            />
            {streaming ? (
              <button type="button" class="send" aria-label="Antwort stoppen" onClick={() => abortRef.current?.abort()}>
                <Icon name="stop" size={18} stroke={2.4} />
              </button>
            ) : (
              <button type="submit" class="send" aria-label="Senden" disabled={!input.trim()}>
                <Icon name="send" size={20} stroke={2.2} />
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
