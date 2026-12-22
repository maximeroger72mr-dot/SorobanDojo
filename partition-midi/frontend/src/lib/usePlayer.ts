import { useCallback, useEffect, useRef, useState } from 'react';
import * as Tone from 'tone';
import type { Midi } from '@tonejs/midi';

export interface PlayerNote {
  start: number; // en noires
  length: number;
  pitch: number;
  staff: number;
}

export interface Song {
  notes: PlayerNote[];
  duration: number; // en noires
}

export function readSong(midi: Midi): Song {
  const ppq = midi.header.ppq;
  const notes = midi.tracks
    .filter((track) => track.notes.length)
    .flatMap((track, staff) =>
      track.notes.map((n) => ({
        start: n.ticks / ppq,
        length: n.durationTicks / ppq,
        pitch: n.midi,
        staff,
      })),
    )
    .sort((a, b) => a.start - b.start);
  return { notes, duration: notes.reduce((end, n) => Math.max(end, n.start + n.length), 0) };
}

/**
 * Lecture avec Tone.js. Tout est programmé en temps musicaux (« ticks ») et non en secondes :
 * changer le tempo pendant la lecture suffit donc à l'accélérer, sans rien reprogrammer.
 */
export function usePlayer(song: Song | null, bpm: number) {
  const [playing, setPlaying] = useState(false);
  const synth = useRef<Tone.PolySynth | null>(null);

  useEffect(() => {
    if (!song) return;
    const transport = Tone.getTransport();
    const ticks = (beats: number) => `${Math.round(beats * transport.PPQ)}i`;
    const limiter = new Tone.Limiter(-2).toDestination();
    // Timbre proche d'un piano électrique, sans échantillons à télécharger.
    const instrument = new Tone.PolySynth({
      maxPolyphony: 64,
      voice: Tone.Synth,
      options: {
        oscillator: { type: 'fmtriangle', harmonicity: 1, modulationIndex: 1.2 },
        envelope: { attack: 0.005, decay: 1.2, sustain: 0.12, release: 0.5 },
        volume: -10,
      },
    }).connect(limiter);
    synth.current = instrument;

    const ids = song.notes.map((n) =>
      transport.schedule((time) => {
        const seconds = (n.length * 60) / transport.bpm.value;
        const name = Tone.Frequency(n.pitch, 'midi').toFrequency();
        instrument.triggerAttackRelease(name, seconds * 0.95, time, 0.75);
      }, ticks(n.start)),
    );
    ids.push(
      transport.schedule((time) => {
        // Hors du rappel audio : on ne modifie pas le transport pendant qu'il avance.
        Tone.getDraw().schedule(() => {
          transport.stop();
          setPlaying(false);
        }, time);
      }, ticks(song.duration + 0.5)),
    );
    return () => {
      transport.stop();
      ids.forEach((id) => transport.clear(id));
      instrument.dispose();
      limiter.dispose();
      synth.current = null;
      setPlaying(false);
    };
  }, [song]);

  useEffect(() => {
    Tone.getTransport().bpm.value = bpm;
  }, [bpm]);

  const toggle = useCallback(async () => {
    await Tone.start(); // les navigateurs exigent un geste de l'utilisateur
    const transport = Tone.getTransport();
    if (transport.state === 'started') {
      transport.pause();
      synth.current?.releaseAll();
      setPlaying(false);
    } else {
      transport.start();
      setPlaying(true);
    }
  }, []);

  const seek = useCallback((beats: number) => {
    const transport = Tone.getTransport();
    synth.current?.releaseAll();
    transport.ticks = Math.round(Math.max(0, beats) * transport.PPQ);
  }, []);

  const position = useCallback(() => {
    const transport = Tone.getTransport();
    return transport.ticks / transport.PPQ;
  }, []);

  return { playing, toggle, seek, position };
}
