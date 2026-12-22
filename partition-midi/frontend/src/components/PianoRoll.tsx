import { useEffect, useRef } from 'react';
import type { Song } from '../lib/usePlayer';

export const STAFF_COLORS = ['#0f766e', '#b45309', '#6d28d9'];
const BEAT = 36; // largeur d'une noire
const ROW = 9; // hauteur d'un demi-ton
const KEYS = 44; // largeur du clavier
const RULER = 20;
const BLACK_KEYS = new Set([1, 3, 6, 8, 10]);

interface Props {
  song: Song;
  beatsPerBar: number;
  firstBar: number; // longueur de la première mesure, plus courte s'il y a une levée
  playing: boolean;
  position: () => number;
  onSeek: (beats: number) => void;
}

export default function PianoRoll(props: Props) {
  const { song, beatsPerBar, firstBar, playing, position, onSeek } = props;
  const scroller = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  const pitches = song.notes.map((n) => n.pitch);
  const low = Math.min(...pitches) - 2;
  const high = Math.max(...pitches) + 2;
  const height = RULER + (high - low + 1) * ROW;
  const width = KEYS + (song.duration + 1) * BEAT;

  // Seule la partie visible est dessinée : une longue partition dépasserait la taille maximale
  // d'un canvas.
  useEffect(() => {
    const box = scroller.current!;
    const target = canvas.current!;
    const context = target.getContext('2d')!;
    let frame = 0;
    let drawn = '';

    const draw = () => {
      frame = requestAnimationFrame(draw);
      const now = position();
      if (playing) {
        const x = KEYS + now * BEAT - box.scrollLeft;
        if (x > box.clientWidth * 0.8 || x < KEYS) box.scrollLeft = now * BEAT - 40;
      }
      const view = box.clientWidth;
      const scroll = box.scrollLeft;
      const ratio = window.devicePixelRatio || 1;
      const state = `${now}|${scroll}|${view}|${ratio}`;
      if (state === drawn) return;
      drawn = state;

      if (target.width !== Math.round(view * ratio)) {
        target.width = Math.round(view * ratio);
        target.height = Math.round(height * ratio);
        target.style.width = `${view}px`;
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.fillStyle = '#fff';
      context.fillRect(0, 0, view, height);
      const xOf = (beats: number) => KEYS + beats * BEAT - scroll;
      const yOf = (pitch: number) => RULER + (high - pitch) * ROW;

      for (let pitch = low; pitch <= high; pitch++) {
        if (BLACK_KEYS.has(pitch % 12)) {
          context.fillStyle = '#f1f5f9';
          context.fillRect(KEYS, yOf(pitch), view, ROW);
        }
      }
      context.font = '11px system-ui, sans-serif';
      context.textBaseline = 'middle';
      for (let bar = 0; ; bar++) {
        const start = bar === 0 ? 0 : firstBar + (bar - 1) * beatsPerBar;
        if (start > song.duration + 1) break;
        const x = xOf(start);
        const number = firstBar < beatsPerBar ? bar : bar + 1;
        if (x < KEYS - 40 || x > view) continue;
        context.fillStyle = '#cbd5e1';
        context.fillRect(x, 0, 1, height);
        context.fillStyle = '#475569';
        if (number > 0) context.fillText(String(number), x + 4, RULER / 2);
      }

      for (const n of song.notes) {
        const x = xOf(n.start);
        const w = Math.max(3, n.length * BEAT - 2);
        if (x + w < KEYS || x > view) continue;
        const active = now > 0 && now >= n.start && now < n.start + n.length;
        context.fillStyle = active ? '#0f172a' : STAFF_COLORS[n.staff % STAFF_COLORS.length];
        context.beginPath();
        context.roundRect(x + 1, yOf(n.pitch) + 1, w, ROW - 2, 2);
        context.fill();
      }

      context.fillStyle = '#0f172a';
      context.fillRect(xOf(now), 0, 2, height);

      context.fillStyle = '#fff';
      context.fillRect(0, 0, KEYS, height);
      for (let pitch = low; pitch <= high; pitch++) {
        const y = yOf(pitch);
        if (BLACK_KEYS.has(pitch % 12)) {
          context.fillStyle = '#334155';
          context.fillRect(KEYS - 18, y, 17, ROW);
        } else if (pitch % 12 === 0) {
          context.fillStyle = '#475569';
          context.fillText(`Do${pitch / 12 - 1}`, 2, y + ROW / 2);
        }
      }
      context.fillStyle = '#94a3b8';
      context.fillRect(KEYS - 1, 0, 1, height);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [song, beatsPerBar, firstBar, playing, position, low, high, height]);

  return (
    <div
      ref={scroller}
      className="overflow-x-auto overflow-y-hidden"
      onClick={(event) => {
        const box = scroller.current!;
        const x = event.clientX - box.getBoundingClientRect().left;
        if (x >= KEYS) onSeek(Math.min(song.duration, (x - KEYS + box.scrollLeft) / BEAT));
      }}
    >
      <div style={{ width, minWidth: '100%', height }}>
        <canvas
          ref={canvas}
          role="img"
          aria-label={`Piano roll : ${song.notes.length} notes`}
          className="sticky left-0 block cursor-pointer"
          style={{ height }}
        />
      </div>
    </div>
  );
}
