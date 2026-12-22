import { useEffect, useState } from 'react';
import { Midi } from '@tonejs/midi';
import { midiUrl, musicXmlUrl, pageUrl, readMidi, type Job } from '../lib/api';
import { readSong, usePlayer, type Song } from '../lib/usePlayer';
import PianoRoll, { STAFF_COLORS } from './PianoRoll';

const MIN_BPM = 30;
const MAX_BPM = 240;

/** Position affichée, rafraîchie sans redessiner le reste de la page. */
function Timeline(props: {
  song: Song;
  bpm: number;
  position: () => number;
  onSeek: (beats: number) => void;
}) {
  const { song, bpm, position, onSeek } = props;
  const [beats, setBeats] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setBeats(Math.min(position(), song.duration)), 100);
    return () => clearInterval(timer);
  }, [position, song]);
  const clock = (value: number) => {
    const seconds = Math.floor((value * 60) / bpm);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  };
  return (
    <div className="flex min-w-0 flex-1 basis-60 items-center gap-3 text-sm tabular-nums">
      <span>{clock(beats)}</span>
      <input
        type="range"
        aria-label="Position"
        aria-valuetext={`${clock(beats)} sur ${clock(song.duration)}`}
        min={0}
        max={song.duration}
        step={0.25}
        value={beats}
        onChange={(event) => {
          onSeek(event.target.valueAsNumber);
          setBeats(event.target.valueAsNumber);
        }}
      />
      <span>{clock(song.duration)}</span>
    </div>
  );
}

export default function Result({ job, onRestart }: { job: Job; onRestart: () => void }) {
  const result = job.result!;
  const [song, setSong] = useState<Song | null>(null);
  const [error, setError] = useState('');
  const [bpm, setBpm] = useState(result.bpm);
  const [bpmText, setBpmText] = useState(String(result.bpm));
  const { playing, toggle, seek, position } = usePlayer(song, bpm);

  useEffect(() => {
    let active = true;
    readMidi(job.id)
      .then((data) => active && setSong(readSong(new Midi(data))))
      .catch((reason: Error) => active && setError(reason.message));
    return () => {
      active = false;
    };
  }, [job.id]);

  const changeBpm = (value: number) => {
    setBpmText(String(value));
    if (value >= MIN_BPM && value <= MAX_BPM) setBpm(value);
  };
  const [count, unit] = result.time_signature.split('/').map(Number);
  const beatsPerBar = (count * 4) / unit;
  const staves = song ? new Set(song.notes.map((n) => n.staff)).size : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold">{result.title}</h2>
          <p className="mt-1 text-slate-600">
            {result.notes} notes, {result.measures} mesures à {result.time_signature}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a className="btn-primary" href={midiUrl(job.id, bpm)} download>
            Télécharger le MIDI
          </a>
          <a className="btn-secondary" href={musicXmlUrl(job.id)} download>
            MusicXML
          </a>
        </div>
      </div>

      {result.warnings.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
          <p className="font-medium">À vérifier à l’écoute</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {result.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      )}
      {error && <p role="alert">{error}</p>}

      {song && (
        <section className="panel overflow-hidden" aria-label="Lecteur">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-slate-200 p-4">
            <div className="flex gap-2">
              <button className="btn-primary min-w-28" onClick={toggle}>
                {playing ? 'Pause' : 'Écouter'}
              </button>
              <button className="btn-secondary" onClick={() => seek(0)}>
                Début
              </button>
            </div>
            <Timeline song={song} bpm={bpm} position={position} onSeek={seek} />
            <div className="flex basis-64 items-center gap-3 text-sm">
              <label htmlFor="bpm" className="font-medium">
                Tempo
              </label>
              <input
                type="range"
                aria-label="Tempo (curseur)"
                min={MIN_BPM}
                max={MAX_BPM}
                value={bpm}
                onChange={(event) => changeBpm(event.target.valueAsNumber)}
              />
              <input
                id="bpm"
                type="number"
                inputMode="numeric"
                min={MIN_BPM}
                max={MAX_BPM}
                value={bpmText}
                onChange={(event) => {
                  setBpmText(event.target.value);
                  const value = Math.round(event.target.valueAsNumber);
                  if (value >= MIN_BPM && value <= MAX_BPM) setBpm(value);
                }}
                onBlur={() => setBpmText(String(bpm))}
                className="min-h-9 w-16 rounded-md border border-slate-300 px-2 tabular-nums"
              />
              BPM
            </div>
          </div>
          <PianoRoll
            song={song}
            beatsPerBar={beatsPerBar}
            firstBar={result.first_bar_beats}
            playing={playing}
            position={position}
            onSeek={seek}
          />
          {staves > 1 && (
            <p className="flex gap-5 border-t border-slate-200 px-4 py-2 text-sm">
              {['Portée du haut', 'Portée du bas'].map((label, index) => (
                <span key={label} className="flex items-center gap-2">
                  <span
                    aria-hidden
                    className="h-2 w-4 rounded-sm"
                    style={{ background: STAFF_COLORS[index] }}
                  />
                  {label}
                </span>
              ))}
            </p>
          )}
        </section>
      )}

      <p className="text-slate-600">
        Le fichier MIDI est enregistré au tempo choisi ci-dessus. Pour corriger une note ou un
        rythme, ouvrez le MusicXML dans MuseScore.
      </p>

      <details className="panel p-4">
        <summary className="cursor-pointer font-medium">Comparer avec la partition nettoyée</summary>
        <div className="mt-4 space-y-4">
          {Array.from({ length: result.pages }, (_, index) => (
            <img
              key={index}
              src={pageUrl(job.id, index + 1)}
              alt={`Page ${index + 1} après nettoyage`}
              loading="lazy"
              className="w-full border border-slate-200"
            />
          ))}
        </div>
      </details>

      <button className="btn-secondary" onClick={onRestart}>
        Convertir une autre partition
      </button>
    </div>
  );
}
