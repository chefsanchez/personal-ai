import type { ConversationSummary } from '../../shared/api';
import { ErrorNotice, SkeletonLines, toast } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { api } from '../lib/api';
import { onLinkClick } from '../lib/router';

function when(ms: number): string {
  const date = new Date(ms);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return date.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  return date.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
}

export function Chats({
  chats,
  loading,
  error,
  onChanged,
}: {
  chats: ConversationSummary[];
  loading: boolean;
  error: string | null;
  onChanged: () => void;
}) {
  async function remove(chat: ConversationSummary) {
    if (!confirm(`„${chat.title}“ löschen?`)) return;
    try {
      await api(`/conversations/${encodeURIComponent(chat.id)}`, { method: 'DELETE' });
      toast('Chat gelöscht');
      onChanged();
    } catch (err) {
      toast((err as Error).message);
    }
  }

  return (
    <main class="screen">
      <div class="screen-inner">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h1 class="title-xl">Chats</h1>
          <a class="icon-btn" href="/chat/neu" aria-label="Neuer Chat" onClick={(e) => onLinkClick(e, '/chat/neu')} style={{ color: 'var(--accent)' }}>
            <Icon name="compose" />
          </a>
        </div>
        {error && <ErrorNotice message={error} onRetry={onChanged} />}
        {loading && !chats.length && <SkeletonLines lines={5} />}
        {!loading && !error && chats.length === 0 && (
          <div class="notice">
            <Icon name="chats" />
            <div>
              <strong>Noch keine Chats</strong>
              <div class="muted" style={{ fontSize: '14px' }}>
                Starte deinen ersten Chat – er erscheint dann hier.
              </div>
            </div>
          </div>
        )}
        {chats.length > 0 && (
          <div class="list">
            {chats.map((chat) => (
              <div key={chat.id} class="list-row" style={{ paddingRight: '4px' }}>
                <a class="grow" href={`/chat/${chat.id}`} onClick={(e) => onLinkClick(e, `/chat/${chat.id}`)} style={{ display: 'flex', gap: '12px', alignItems: 'center', minHeight: '32px' }}>
                  <Icon name={chat.mode === 'code' ? 'code' : 'chats'} size={20} class="muted" />
                  <span class="grow ellipsis">{chat.title}</span>
                  <span class="muted" style={{ fontSize: '13px' }}>
                    {when(chat.updatedAt)}
                  </span>
                </a>
                <button class="icon-btn" aria-label={`„${chat.title}“ löschen`} onClick={() => void remove(chat)}>
                  <Icon name="trash" size={18} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
