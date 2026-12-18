import { useCallback, useEffect, useState } from 'preact/hooks';
import type { ConversationSummary, Me, SessionInfo, StatusResponse } from '../shared/api';
import { ErrorBoundary, ErrorNotice, ToastHost } from './components/Feedback';
import { Sidebar, TabBar } from './components/Nav';
import { api } from './lib/api';
import { navigate, usePath } from './lib/router';
import { Chat } from './screens/Chat';
import { Chats } from './screens/Chats';
import { Code } from './screens/Code';
import { Gallery } from './screens/Gallery';
import { Login } from './screens/Login';
import { MeScreen } from './screens/Me';
import { Model } from './screens/Model';
import { Today } from './screens/Today';

type Auth = { state: 'loading' } | { state: 'out' } | { state: 'offline' } | { state: 'in'; me: Me };

export function App() {
  const path = usePath();
  const [auth, setAuth] = useState<Auth>({ state: 'loading' });
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [chats, setChats] = useState<ConversationSummary[]>([]);
  const [chatsLoading, setChatsLoading] = useState(true);
  const [chatsError, setChatsError] = useState<string | null>(null);

  const checkAuth = useCallback(async () => {
    try {
      const session = await api<SessionInfo>('/auth/session');
      setAuth(session.user ? { state: 'in', me: session.user } : { state: 'out' });
    } catch {
      setAuth({ state: 'offline' });
    }
  }, []);

  const refresh = useCallback(async () => {
    setChatsLoading(true);
    const [statusResult, chatsResult] = await Promise.allSettled([
      api<StatusResponse>('/status'),
      api<{ conversations: ConversationSummary[] }>('/conversations'),
    ]);
    if (statusResult.status === 'fulfilled') setStatus(statusResult.value);
    if (chatsResult.status === 'fulfilled') {
      setChats(chatsResult.value.conversations);
      setChatsError(null);
    } else {
      setChatsError((chatsResult.reason as Error).message);
    }
    setChatsLoading(false);
  }, []);

  useEffect(() => {
    void checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    if (auth.state !== 'in') return;
    void refresh();
    // Unser Modell vorwärmen, damit die erste Antwort schneller kommt.
    void api('/student/warm', { body: {} }).catch(() => undefined);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [auth.state, refresh]);

  useEffect(() => {
    if (auth.state === 'in' && (path === '/' || path === '/einladung')) navigate('/heute', { replace: true });
  }, [auth.state, path]);

  if (path === '/dev/galerie') return <Gallery />;
  if (auth.state === 'loading') return <div class="login" aria-busy="true" />;
  if (auth.state === 'out') return <Login onDone={() => void checkAuth()} />;
  if (auth.state === 'offline') {
    return (
      <main class="login">
        <div class="login-box">
          <ErrorNotice message={navigator.onLine ? 'Der Server ist gerade nicht erreichbar.' : 'Du bist offline.'} onRetry={() => void checkAuth()} />
        </div>
      </main>
    );
  }

  const me = auth.me;
  const inChat = path.startsWith('/chat/');
  let screen;
  if (inChat) screen = <Chat chatId={decodeURIComponent(path.slice('/chat/'.length)) || 'neu'} status={status} onChanged={() => void refresh()} />;
  else if (path.startsWith('/chats')) screen = <Chats chats={chats} loading={chatsLoading} error={chatsError} onChanged={() => void refresh()} />;
  else if (path.startsWith('/code')) screen = <Code />;
  else if (path.startsWith('/modell')) screen = <Model status={status} />;
  else if (path.startsWith('/ich')) screen = <MeScreen status={status} onLogout={() => setAuth({ state: 'out' })} />;
  else screen = <Today me={me} status={status} chats={chats} />;

  return (
    <div class="shell">
      <Sidebar path={path} chats={chats} />
      <div class="shell-main">
        <ErrorBoundary key={inChat ? 'chat' : path}>{screen}</ErrorBoundary>
        {!inChat && <TabBar path={path} />}
      </div>
      <ToastHost />
    </div>
  );
}
