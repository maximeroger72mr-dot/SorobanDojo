import type { Job } from '../lib/api';

const STEPS = [
  { id: 'preprocess', label: 'Nettoyage de l’image' },
  { id: 'omr', label: 'Lecture des notes' },
  { id: 'midi', label: 'Création du MIDI' },
] as const;

export default function Progress({ job, onCancel }: { job: Job | null; onCancel: () => void }) {
  const percent = Math.round((job?.progress ?? 0) * 100);
  const current = STEPS.findIndex((step) => step.id === job?.step);
  let headline = 'Envoi des images…';
  if (job?.status === 'queued') {
    headline = job.queue_position
      ? `En attente : ${job.queue_position} conversion${job.queue_position > 1 ? 's' : ''} avant la vôtre`
      : 'Démarrage…';
  } else if (job) headline = 'Conversion en cours';

  return (
    <section className="panel mx-auto max-w-xl p-6" aria-live="polite">
      <h2 className="text-xl font-semibold">{headline}</h2>
      <div
        role="progressbar"
        aria-label="Avancement"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-5 h-2 overflow-hidden rounded-full bg-slate-200"
      >
        <div
          className="h-full rounded-full bg-teal-800 transition-[width] duration-700"
          style={{ width: `${percent}%` }}
        />
      </div>
      <ol className="mt-5 space-y-2">
        {STEPS.map((step, index) => (
          <li
            key={step.id}
            className={index === current ? 'font-medium' : 'text-slate-600'}
            aria-current={index === current ? 'step' : undefined}
          >
            <span aria-hidden className="mr-2 inline-block w-4">
              {index < current ? '✓' : index === current ? '›' : ''}
            </span>
            {step.label}
            {step.id === 'omr' && index === current && ` : ${percent} %`}
          </li>
        ))}
      </ol>
      <p className="mt-5 text-sm text-slate-600">
        Comptez environ une minute par page, davantage sur un ordinateur modeste. Vous pouvez
        recharger cette page sans perdre la conversion.
      </p>
      <button className="btn-secondary mt-5" onClick={onCancel}>
        Annuler
      </button>
    </section>
  );
}
