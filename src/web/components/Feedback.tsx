import { Component, type ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { reportError } from '../lib/api';
import { Icon } from './Icon';

// Toast -------------------------------------------------------------------

let showToastImpl: (text: string) => void = () => undefined;

export function toast(text: string): void {
  showToastImpl(text);
}

export function ToastHost() {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    showToastImpl = (value) => {
      setText(value);
      clearTimeout(timer);
      timer = setTimeout(() => setText(null), 2400);
    };
    return () => clearTimeout(timer);
  }, []);
  if (!text) return null;
  return (
    <div class="toast" role="status" aria-live="polite">
      <Icon name="check" size={16} stroke={2.2} />
      {text}
    </div>
  );
}

// Fehlergrenze pro Bildschirm -----------------------------------------------

interface BoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<{ children: ComponentChildren }, BoundaryState> {
  override state: BoundaryState = { error: null };

  override componentDidCatch(error: Error) {
    this.setState({ error });
    reportError(error.message, error.stack);
  }

  override render() {
    if (this.state.error) {
      return (
        <div class="screen">
          <div class="screen-inner">
            <div class="notice notice-error" role="alert">
              <Icon name="alert" />
              <div>
                <strong>Hier ist etwas schiefgelaufen.</strong>
                <p class="muted" style={{ margin: '4px 0 12px' }}>
                  Der Fehler wurde gemeldet. Du kannst es einfach noch einmal versuchen.
                </p>
                <button class="btn btn-quiet" onClick={() => this.setState({ error: null })}>
                  <Icon name="refresh" size={18} />
                  Erneut versuchen
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function ErrorNotice({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div class="notice notice-error" role="alert">
      <Icon name="alert" />
      <div style={{ flex: 1 }}>
        <div>{message}</div>
        {onRetry && (
          <button class="btn btn-quiet" style={{ marginTop: '10px' }} onClick={onRetry}>
            <Icon name="refresh" size={18} />
            Erneut versuchen
          </button>
        )}
      </div>
    </div>
  );
}

export function SkeletonLines({ lines = 3 }: { lines?: number }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }} aria-busy="true" aria-label="Lädt">
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} class="skeleton" style={{ height: '16px', width: `${90 - i * 15}%` }} />
      ))}
    </div>
  );
}
