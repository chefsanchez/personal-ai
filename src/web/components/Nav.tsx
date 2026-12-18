import type { ConversationSummary } from '../../shared/api';
import { onLinkClick } from '../lib/router';
import { Icon, type IconName } from './Icon';

export const TABS: { path: string; label: string; icon: IconName }[] = [
  { path: '/heute', label: 'Heute', icon: 'today' },
  { path: '/chats', label: 'Chats', icon: 'chats' },
  { path: '/code', label: 'Code', icon: 'code' },
  { path: '/modell', label: 'Modell', icon: 'model' },
  { path: '/ich', label: 'Ich', icon: 'me' },
];

export function activeTab(path: string): string {
  if (path.startsWith('/chat')) return '/chats';
  return TABS.find((tab) => path.startsWith(tab.path))?.path ?? '/heute';
}

export function TabBar({ path }: { path: string }) {
  const current = activeTab(path);
  return (
    <nav class="tabbar" aria-label="Hauptnavigation">
      {TABS.map((tab) => (
        <a
          key={tab.path}
          class="tab"
          href={tab.path}
          aria-current={current === tab.path ? 'page' : undefined}
          onClick={(event) => onLinkClick(event, tab.path)}
        >
          <Icon name={tab.icon} size={24} />
          {tab.label}
        </a>
      ))}
    </nav>
  );
}

/** Seitenleiste auf Tablet und Desktop: Bereiche und die letzten Chats. */
export function Sidebar({ path, chats }: { path: string; chats: ConversationSummary[] }) {
  const current = activeTab(path);
  return (
    <nav class="sidebar" aria-label="Hauptnavigation">
      <a class="btn btn-primary" href="/chat/neu" onClick={(event) => onLinkClick(event, '/chat/neu')} style={{ marginBottom: '12px' }}>
        <Icon name="compose" size={18} />
        Neuer Chat
      </a>
      {TABS.map((tab) => (
        <a
          key={tab.path}
          class="side-link"
          href={tab.path}
          aria-current={current === tab.path ? 'page' : undefined}
          onClick={(event) => onLinkClick(event, tab.path)}
        >
          <Icon name={tab.icon} size={20} />
          {tab.label}
        </a>
      ))}
      {chats.length > 0 && (
        <div class="side-chats">
          <p class="section-title">Letzte Chats</p>
          {chats.slice(0, 30).map((chat) => (
            <a
              key={chat.id}
              class="side-chat ellipsis"
              href={`/chat/${chat.id}`}
              aria-current={path === `/chat/${chat.id}` ? 'page' : undefined}
              onClick={(event) => onLinkClick(event, `/chat/${chat.id}`)}
            >
              {chat.title}
            </a>
          ))}
        </div>
      )}
    </nav>
  );
}
