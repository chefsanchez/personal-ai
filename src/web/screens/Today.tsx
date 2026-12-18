import type { ConversationSummary, Me, StatusResponse } from '../../shared/api';
import { Icon, type IconName } from '../components/Icon';
import { onLinkClick } from '../lib/router';
import { StudentState } from './Model';

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 11) return 'Guten Morgen';
  if (hour < 18) return 'Hallo';
  return 'Guten Abend';
}

const QUICK: { path: string; label: string; icon: IconName }[] = [
  { path: '/chat/neu', label: 'Neuer Chat', icon: 'compose' },
  { path: '/chat/neu?modus=code', label: 'Code-Frage', icon: 'code' },
];

export function Today({ me, status, chats }: { me: Me; status: StatusResponse | null; chats: ConversationSummary[] }) {
  return (
    <main class="screen">
      <div class="screen-inner">
        <h1 class="title-xl">
          {greeting()}, {me.name}
        </h1>

        <div class="grid-2">
          {QUICK.map((item) => (
            <a key={item.path} class="quick" href={item.path} onClick={(e) => onLinkClick(e, item.path)}>
              <span class="icon-wrap">
                <Icon name={item.icon} size={20} />
              </span>
              {item.label}
            </a>
          ))}
        </div>

        {chats.length > 0 && (
          <section>
            <h2 class="section-title">Weiter, wo du warst</h2>
            <div class="list">
              {chats.slice(0, 3).map((chat) => (
                <a key={chat.id} class="list-row" href={`/chat/${chat.id}`} onClick={(e) => onLinkClick(e, `/chat/${chat.id}`)}>
                  <Icon name={chat.mode === 'code' ? 'code' : 'chats'} size={20} class="muted" />
                  <span class="grow ellipsis">{chat.title}</span>
                </a>
              ))}
            </div>
          </section>
        )}

        <section>
          <h2 class="section-title">Unser Modell</h2>
          <div class="card" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {status ? (
              <>
                <StudentState status={status} />
                <div class="grid-2">
                  <div class="stat">
                    <strong>
                      {status.quota.messagesToday}/{status.quota.messageLimit}
                    </strong>
                    <span>Nachrichten heute</span>
                  </div>
                  <div class="stat">
                    <strong>
                      {status.teacher.callsToday}/{status.teacher.callLimit}
                    </strong>
                    <span>Lehrer-Fragen heute</span>
                  </div>
                </div>
              </>
            ) : (
              <div class="skeleton" style={{ height: '64px' }} />
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
