import { useCallback, useEffect, useState } from 'react';
import PageEditor from './components/PageEditor';
import Progress from './components/Progress';
import Result from './components/Result';
import UploadZone from './components/UploadZone';
import {
  ApiError,
  cancelConversion,
  createConversion,
  readConversion,
  type Job,
  type JobError,
} from './lib/api';
import { exportPage, MAX_PAGES, readFile, type Edits, type Page } from './lib/pages';

const TIME_SIGNATURES = ['2/4', '3/4', '4/4', '5/4', '2/2', '3/8', '6/8', '9/8', '12/8'];
type Problem = Pick<JobError, 'message' | 'hint' | 'page'>;

const problem = (message: string, hint = ''): Problem => ({ message, hint, page: null });
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
// L'identifiant est gardé dans l'adresse : recharger la page retrouve la conversion.
const idFromUrl = () => location.hash.match(/^#c=([0-9a-f]+)$/)?.[1] ?? null;

export default function App() {
  const [pages, setPages] = useState<Page[]>([]);
  const [selected, setSelected] = useState(0);
  const [title, setTitle] = useState('');
  const [timeSignature, setTimeSignature] = useState('');
  const [opening, setOpening] = useState(false);
  const [sending, setSending] = useState(false);
  const [jobId, setJobId] = useState<string | null>(idFromUrl);
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState<Problem | null>(null);

  const leaveJob = useCallback(() => {
    history.replaceState(null, '', location.pathname);
    setJobId(null);
    setJob(null);
  }, []);

  // Suivi de la conversion.
  useEffect(() => {
    if (!jobId) return;
    let active = true;
    (async () => {
      let failures = 0;
      while (active) {
        try {
          const next = await readConversion(jobId);
          failures = 0;
          if (!active) return;
          if (next.status === 'failed' || next.status === 'cancelled') {
            setError(next.error);
            if (next.error?.page) setSelected(next.error.page - 1);
            leaveJob();
            return;
          }
          setJob(next);
          if (next.status === 'done') return;
        } catch (reason) {
          if (!active) return;
          const missing = reason instanceof ApiError && reason.status === 404;
          // Une coupure de réseau passagère ne doit pas faire perdre une conversion en cours.
          if (missing || ++failures > 10) {
            setError(problem((reason as Error).message));
            leaveJob();
            return;
          }
        }
        await wait(1000);
      }
    })();
    return () => {
      active = false;
    };
  }, [jobId, leaveJob]);

  const addFiles = async (files: File[]) => {
    if (!files.length) return;
    setOpening(true);
    setError(null);
    const added: Page[] = [];
    let trouble: Problem | null = null;
    for (const file of files) {
      const room = MAX_PAGES - pages.length - added.length;
      if (room <= 0) {
        trouble = problem(`La limite est de ${MAX_PAGES} pages : les suivantes sont ignorées.`);
        break;
      }
      try {
        added.push(...(await readFile(file, room)));
      } catch {
        trouble = problem(
          `« ${file.name} » n’a pas pu être ouvert.`,
          'Utilisez une image JPG ou PNG, ou un PDF sans mot de passe.',
        );
      }
    }
    if (!pages.length && added.length) {
      setTitle(added[0].name.replace(/, page \d+$/, ''));
      setSelected(0);
    }
    setPages((current) => [...current, ...added]);
    setError(trouble);
    setOpening(false);
  };

  const editPage = (edits: Edits) =>
    setPages((current) => current.map((p, i) => (i === selected ? { ...p, edits } : p)));

  const removePage = () => {
    setPages((current) => current.filter((_, i) => i !== selected));
    setSelected((index) => Math.max(0, index - 1));
  };

  const convert = async () => {
    setError(null);
    setSending(true);
    try {
      const files: File[] = [];
      for (const page of pages) files.push(await exportPage(page));
      const created = await createConversion(files, {
        title,
        timeSignature,
        blackAndWhitePages: pages.flatMap((p, i) => (p.edits.blackAndWhite ? [i + 1] : [])),
      });
      setJob(created);
      setJobId(created.id);
      history.replaceState(null, '', `#c=${created.id}`);
    } catch (reason) {
      setError(problem((reason as Error).message));
    } finally {
      setSending(false);
    }
  };

  const cancel = () => {
    if (jobId) cancelConversion(jobId).catch(() => {});
    leaveJob();
  };

  const restart = () => {
    leaveJob();
    setPages([]);
    setTitle('');
    setTimeSignature('');
    setError(null);
  };

  const page = pages[selected];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <header className="mb-8">
        <h1 className="text-3xl font-semibold tracking-tight">Partition vers MIDI</h1>
        <p className="mt-2 max-w-prose text-slate-600">
          Photographiez une partition imprimée, écoutez-la, puis récupérez le fichier MIDI. Une ou
          deux portées par système (mélodie ou piano) ; l’écriture manuscrite n’est pas reconnue.
        </p>
      </header>

      <main>
        {error && (
          <div role="alert" className="mb-6 rounded-xl border border-red-300 bg-red-50 p-4">
            <p className="font-medium text-red-900">
              {error.page && pages.length > 1 ? `Page ${error.page} : ` : ''}
              {error.message}
            </p>
            {error.hint && <p className="mt-1 text-red-900">{error.hint}</p>}
          </div>
        )}

        {job?.status === 'done' ? (
          <Result key={job.id} job={job} onRestart={restart} />
        ) : jobId ? (
          <Progress job={job} onCancel={cancel} />
        ) : !page ? (
          <UploadZone onFiles={addFiles} busy={opening} />
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              {pages.length > 1 &&
                pages.map((p, index) => (
                  <button
                    key={p.id}
                    title={p.name}
                    aria-current={index === selected ? 'page' : undefined}
                    onClick={() => setSelected(index)}
                    className={index === selected ? 'btn-primary' : 'btn-secondary'}
                  >
                    Page {index + 1}
                  </button>
                ))}
              <label className="btn-secondary has-focus-visible:outline-2">
                {opening ? 'Ouverture…' : 'Ajouter une page'}
                <input
                  type="file"
                  className="sr-only"
                  accept="image/jpeg,image/png,application/pdf"
                  multiple
                  disabled={opening}
                  onChange={(event) => {
                    addFiles([...(event.target.files ?? [])]);
                    event.target.value = '';
                  }}
                />
              </label>
              <button className="btn-secondary" onClick={removePage}>
                Retirer {pages.length > 1 ? 'cette page' : 'l’image'}
              </button>
            </div>

            <PageEditor key={page.id} page={page} onChange={editPage} />

            <div className="panel flex flex-wrap items-end gap-4 p-4">
              <label className="min-w-48 flex-1">
                <span className="text-sm font-medium">Titre</span>
                <input
                  className="field"
                  value={title}
                  maxLength={120}
                  onChange={(event) => setTitle(event.target.value)}
                />
              </label>
              <label className="w-44">
                <span className="text-sm font-medium">Chiffrage</span>
                <select
                  className="field"
                  value={timeSignature}
                  onChange={(event) => setTimeSignature(event.target.value)}
                >
                  <option value="">Automatique</option>
                  {TIME_SIGNATURES.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
              <button className="btn-primary px-8" disabled={sending || opening} onClick={convert}>
                {sending ? 'Envoi…' : 'Convertir en MIDI'}
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
