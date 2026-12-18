import type { StatusResponse } from '../../shared/api';
import { Icon } from '../components/Icon';

/** Kurzer Zustand des Schülers: verbunden, schläft, nicht eingerichtet, Guthaben erreicht. */
export function StudentState({ status }: { status: StatusResponse }) {
  const { student, reserve } = status;
  const reserveReady = Boolean(reserve && !reserve.blocked);
  const stillAnswers = reserveReady ? 'die Reserve antwortet' : 'der Lehrer antwortet';
  let dot = 'dot';
  let text: string;
  if (!student.configured) {
    text = student.hosting === 'self' ? `Eigener Server nicht verbunden – ${stillAnswers}` : `Noch nicht eingerichtet – ${stillAnswers}`;
  } else if (student.blocked) {
    dot = 'dot dot-warn';
    text = reserveReady ? 'Monatsguthaben fast erreicht – die Reserve springt ein' : 'Monatsguthaben fast erreicht – der Lehrer übernimmt';
  } else if (student.state === 'awake') {
    dot = 'dot dot-ok';
    text = student.hosting === 'self' ? `${student.label} · eigener Server verbunden` : `${student.label} · wach`;
  } else {
    text = `${student.label} · schläft, wacht bei der ersten Frage auf`;
  }
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
      <span class={dot} aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}

function Meter({ value, label }: { value: number; label: string }) {
  const ratio = Math.max(0, Math.min(1, value));
  return (
    <div class="meter" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}>
      <i style={{ transform: `scaleX(${ratio})` }} />
    </div>
  );
}

export function Model({ status }: { status: StatusResponse | null }) {
  return (
    <main class="screen">
      <div class="screen-inner">
        <h1 class="title-xl">Unser Modell</h1>
        {!status ? (
          <div class="skeleton" style={{ height: '160px' }} />
        ) : (
          <>
            <section class="card" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span class="icon-wrap" style={{ color: 'var(--accent)' }}>
                  <Icon name={status.student.hosting === 'self' ? 'server' : 'model'} />
                </span>
                <strong>{status.student.hosting === 'self' ? 'Läuft auf eurem eigenen Server' : 'Läuft auf Modal (Gratis-Guthaben)'}</strong>
              </div>
              <StudentState status={status} />
            </section>

            {status.budget.applies && (
              <section class="card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <h2 class="section-title" style={{ margin: 0 }}>
                  Modal diesen Monat
                </h2>
                <Meter value={status.budget.ratio} label="Verbrauchtes Guthaben" />
                <span class="muted" style={{ fontSize: '14px' }}>
                  {status.budget.usedUsd.toFixed(2)} $ von {status.budget.limitUsd} $ ({status.budget.freeUsd} $ geschenkt
                  {status.budget.extraUsd > 0 ? ` + ${status.budget.extraUsd} $ von dir` : ''}) · ab {status.budget.stopUsd.toFixed(0)} $ übernimmt{' '}
                  {status.reserve && !status.reserve.blocked ? 'die Reserve' : 'der Lehrer'}
                </span>
              </section>
            )}

            {status.reserve && (
              <section class="card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <h2 class="section-title" style={{ margin: 0 }}>
                  Reserve auf RunPod
                </h2>
                <Meter value={status.reserve.ratio} label="Verbrauchtes Reserve-Guthaben" />
                <span class="muted" style={{ fontSize: '14px' }}>
                  {status.reserve.usedUsd.toFixed(2)} $ von {status.reserve.limitUsd} $ (einmalig) ·{' '}
                  {status.reserve.blocked ? 'aufgebraucht – der Lehrer übernimmt' : `springt ein, wenn das Monatsguthaben fehlt · ab ${status.reserve.stopUsd.toFixed(0)} $ Schluss`}
                </span>
              </section>
            )}

            <section class="card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <h2 class="section-title" style={{ margin: 0 }}>
                Lehrer heute (Workers AI)
              </h2>
              <Meter value={status.teacher.neuronLimit ? status.teacher.neuronsToday / status.teacher.neuronLimit : 0} label="Lehrer-Kontingent heute" />
              <span class="muted" style={{ fontSize: '14px' }}>
                {status.teacher.label} · {status.teacher.neuronsToday} von {status.teacher.neuronLimit} Neurons · deine Fragen: {status.teacher.callsToday}/
                {status.teacher.callLimit}
              </span>
            </section>

            <section class="notice">
              <Icon name="spark" />
              <div>
                <strong>Lernen kommt als Nächstes</strong>
                <div class="muted" style={{ fontSize: '14px' }}>
                  Bald kannst du Antworten bewerten, verbessern und vergleichen. Daraus lernt euer Modell – sofort über Beispiele und regelmäßig durch Training.
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
