export interface JobError {
  code: string;
  message: string;
  hint: string;
  page: number | null;
}

export interface JobResult {
  title: string;
  bpm: number;
  time_signature: string;
  measures: number;
  notes: number;
  first_bar_beats: number;
  pages: number;
  warnings: string[];
}

export interface Job {
  id: string;
  status: 'queued' | 'running' | 'done' | 'failed' | 'cancelled';
  step: 'queued' | 'preprocess' | 'omr' | 'midi';
  progress: number;
  queue_position: number;
  error: JobError | null;
  result: JobResult | null;
}

export interface ConversionOptions {
  title: string;
  timeSignature: string;
  blackAndWhitePages: number[];
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request(path: string, init?: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new ApiError('Le serveur ne répond pas. Vérifiez qu’il est démarré.', 0);
  }
  if (response.ok) return response;
  const body = await response.json().catch(() => null);
  const fallback =
    response.status === 413
      ? 'Les fichiers sont trop volumineux.'
      : `Le serveur a répondu par une erreur (${response.status}).`;
  throw new ApiError(typeof body?.detail === 'string' ? body.detail : fallback, response.status);
}

export async function createConversion(files: File[], options: ConversionOptions): Promise<Job> {
  const form = new FormData();
  files.forEach((file) => form.append('files', file));
  form.append('title', options.title);
  form.append('time_signature', options.timeSignature);
  options.blackAndWhitePages.forEach((page) => form.append('black_and_white', String(page)));
  return (await request('/api/conversions', { method: 'POST', body: form })).json();
}

export async function readConversion(id: string): Promise<Job> {
  return (await request(`/api/conversions/${id}`)).json();
}

export async function cancelConversion(id: string): Promise<void> {
  await request(`/api/conversions/${id}`, { method: 'DELETE' });
}

export async function readMidi(id: string): Promise<ArrayBuffer> {
  return (await request(midiUrl(id))).arrayBuffer();
}

export const midiUrl = (id: string, bpm?: number) =>
  `/api/conversions/${id}/score.mid${bpm ? `?bpm=${bpm}` : ''}`;
export const musicXmlUrl = (id: string) => `/api/conversions/${id}/score.musicxml`;
export const pageUrl = (id: string, page: number) => `/api/conversions/${id}/pages/${page}.png`;
