"""MusicXML brut d'oemer -> partition propre -> MIDI.

oemer lit bien les hauteurs, mais il ne donne pas le chiffrage de mesure, et il suffit d'un silence
mal lu pour qu'une mesure soit trop longue et décale toute la suite. On reconstruit donc chaque
mesure : silences recalculés d'après les trous, longueur ramenée à celle du chiffrage.
"""

from __future__ import annotations

import io
from collections import Counter
from dataclasses import dataclass, field
from fractions import Fraction
from pathlib import Path

import mido
from music21 import chord, clef, converter, instrument, key, layout, metadata, meter, note, stream
from music21 import tempo as m21tempo

from .. import errors

TIME_SIGNATURES = ("2/4", "3/4", "4/4", "5/4", "2/2", "3/8", "6/8", "9/8", "12/8")
# Ticks par noire : valeur courante des logiciels de musique (music21 écrit 10080).
MIDI_TICKS = 480
# Longueur de mesure (en noires) -> chiffrage supposé, du plus courant au moins courant.
# 6/8 et 2/2 durent autant que 3/4 et 4/4 : le MIDI est le même, mais l'utilisateur peut imposer le
# bon chiffrage pour le MusicXML.
_BY_LENGTH = {
    Fraction(4): "4/4",
    Fraction(3): "3/4",
    Fraction(2): "2/4",
    Fraction(5): "5/4",
    Fraction(3, 2): "3/8",
    Fraction(9, 2): "9/8",
    Fraction(6): "12/8",
}


@dataclass
class Event:
    offset: Fraction
    length: Fraction
    pitches: tuple[int, ...]
    source: note.NotRest

    @property
    def end(self) -> Fraction:
        return self.offset + self.length


@dataclass
class Measure:
    """Une mesure : une liste d'évènements et de signes (clés, armures) par portée."""

    events: list[list[Event]]
    signs: list[list[tuple[Fraction, clef.Clef | key.KeySignature]]]
    read_lengths: list[Fraction]  # longueur lue de chaque portée, silences compris
    length: Fraction = Fraction(0)

    @property
    def notes_end(self) -> Fraction:
        return max((e.end for staff in self.events for e in staff), default=Fraction(0))


@dataclass
class ScoreResult:
    time_signature: str
    measures: int
    notes: int
    first_bar_beats: float  # en noires ; plus court que le chiffrage s'il y a une levée
    warnings: list[str] = field(default_factory=list)


def build_score(
    pages: list[Path],
    midi_path: Path,
    xml_path: Path,
    title: str,
    bpm: int,
    time_signature: str | None = None,
) -> ScoreResult:
    """Assemble les pages et écrit les deux fichiers. Sans `time_signature`, il est déduit."""
    raw = [measure for page in pages for measure in _read_page(page)]
    if not any(staff for m in raw for staff in m.events):
        raise errors.no_notes()

    warnings: list[str] = []
    if time_signature is None:
        time_signature, share = _guess_time_signature(raw)
        if share < 0.6:
            warnings.append(
                f"Chiffrage incertain : {time_signature} a été supposé. Si le rythme semble faux, "
                "indiquez le bon chiffrage et relancez la conversion."
            )
    bar_length = Fraction(meter.TimeSignature(time_signature).barDuration.quarterLength)
    measures, irregular = _fit_measures(raw, bar_length)
    note_count = sum(len(e.pitches) for m in measures for staff in m.events for e in staff)
    if irregular:
        shown = ", ".join(map(str, irregular[:12])) + ("…" if len(irregular) > 12 else "")
        warnings.append(f"Rythme à vérifier, mesures : {shown}.")

    score = _assemble(measures, bar_length, time_signature, title, bpm)
    score.write("musicxml", fp=xml_path)
    score.write("midi", fp=midi_path)
    _set_resolution(midi_path, MIDI_TICKS)
    return ScoreResult(
        time_signature, len(measures), note_count, float(measures[0].length), warnings
    )


# --------------------------------------------------------------------------- lecture


def _read_page(path: Path) -> list[Measure]:
    parts = converter.parse(path, format="musicxml", forceSource=True).parts
    columns = [list(part.getElementsByClass(stream.Measure)) for part in parts]
    return [
        _merge_staves([_read_staff(c[i]) if i < len(c) else ([], [], Fraction(0)) for c in columns])
        for i in range(max(map(len, columns), default=0))
    ]


def _merge_staves(staves: list[tuple]) -> Measure:
    events, signs, lengths = zip(*staves)
    return Measure(list(events), list(signs), list(lengths))


def _read_staff(measure: stream.Measure) -> tuple[list[Event], list, Fraction]:
    flat = measure.flatten()
    signs = [
        (Fraction(s.offset), s) for s in flat.getElementsByClass([clef.Clef, key.KeySignature])
    ]
    events: list[Event] = []
    seen: set = set()
    for element in flat.notes:
        event = Event(
            Fraction(element.offset),
            Fraction(element.quarterLength),
            tuple(sorted(p.midi for p in element.pitches)),
            element,
        )
        # Deux voix à l'unisson : les garder toutes deux ferait un doublon en MIDI.
        if event.length <= 0 or (event.offset, event.pitches) in seen:
            continue
        seen.add((event.offset, event.pitches))
        events.append(event)
    return events, signs, Fraction(measure.duration.quarterLength)


# ------------------------------------------------------------------------- recalage


def _guess_time_signature(measures: list[Measure]) -> tuple[str, float]:
    """Chiffrage correspondant à la longueur la plus fréquente, et part des mesures d'accord."""
    votes = Counter(length for m in measures for length in m.read_lengths if length > 0)
    known = [length for length in _BY_LENGTH if votes[length]]
    if not known:
        return "4/4", 0.0
    length = max(known, key=votes.__getitem__)  # à égalité : le premier, donc le plus courant
    return _BY_LENGTH[length], votes[length] / votes.total()


def _fit_measures(raw: list[Measure], bar_length: Fraction) -> tuple[list[Measure], list[int]]:
    """Ramène chaque mesure à `bar_length`. Renvoie aussi les numéros des mesures douteuses."""
    result: list[Measure] = []
    irregular: list[int] = []
    for index, measure in enumerate(raw):
        ghost = index == 0 and _drop_time_signature_ghost(measure, bar_length)
        end = measure.notes_end
        first_number = len(result) + 1
        if index == 0 and 0 < max(measure.read_lengths) < bar_length:
            measure.length = max(measure.read_lengths)  # levée (anacrouse)
            result.append(measure)
        elif end <= bar_length:
            measure.length = bar_length
            result.append(measure)
            if ghost or (max(measure.read_lengths) < bar_length and index < len(raw) - 1):
                irregular.append(first_number)
        elif (pieces := _split(measure, bar_length)) is not None:
            result.extend(pieces)  # barre de mesure non détectée
        elif all(e.offset < bar_length for staff in measure.events for e in staff):
            # Seule la dernière note dépasse : sa durée a été mal lue.
            for staff in measure.events:
                for event in staff:
                    event.length = min(event.length, bar_length - event.offset)
            measure.length = bar_length
            result.append(measure)
            irregular.append(first_number)
        else:
            measure.length = end  # on garde toutes les notes plutôt que d'en perdre
            result.append(measure)
            irregular.append(first_number)
    return result, irregular


def _drop_time_signature_ghost(measure: Measure, bar_length: Fraction) -> bool:
    """Retire la fausse note qu'oemer lit parfois dans les chiffres du chiffrage.

    Elle est en tête de la première mesure, qui dépasse alors exactement de sa durée.
    """
    excess = measure.notes_end - bar_length
    if not 0 < excess <= 1:
        return False
    for staff in measure.events:
        if sum(e.offset < excess for e in staff) > 1:
            return False
        if any(e.offset < excess < e.end for e in staff):
            return False
    for staff in measure.events:
        staff[:] = [e for e in staff if e.offset >= excess]
        for event in staff:
            event.offset -= excess
    return True


def _split(measure: Measure, bar_length: Fraction) -> list[Measure] | None:
    """Coupe une mesure double, triple… si aucune note ne chevauche les coupures."""
    count = measure.notes_end / bar_length
    if count.denominator != 1:
        return None
    pieces = [
        Measure([[] for _ in measure.events], [[] for _ in measure.events], [], bar_length)
        for _ in range(int(count))
    ]
    for s, staff in enumerate(measure.events):
        for event in staff:
            index = int(event.offset // bar_length)
            if event.end > (index + 1) * bar_length:
                return None
            offset = event.offset - index * bar_length
            pieces[index].events[s].append(Event(offset, event.length, event.pitches, event.source))
        for offset, sign in measure.signs[s]:
            index = min(int(offset // bar_length), len(pieces) - 1)
            pieces[index].signs[s].append((offset - index * bar_length, sign))
    return pieces


# ---------------------------------------------------------------------- construction


def _assemble(
    measures: list[Measure], bar_length: Fraction, time_signature: str, title: str, bpm: int
) -> stream.Score:
    staff_count = max(len(m.events) for m in measures)
    pickup = measures[0].length < bar_length
    score = stream.Score()
    score.metadata = metadata.Metadata(title=title, composer="")
    parts = []
    for s in range(staff_count):
        part = stream.PartStaff() if staff_count > 1 else stream.Part()
        part.partName = "Piano"
        part.insert(0, instrument.Piano())
        current = {clef.Clef: None, key.KeySignature: None}
        offset = Fraction(0)
        written = ""
        for index, measure in enumerate(measures):
            out = stream.Measure(number=index if pickup else index + 1)
            # Une mesure trop longue reçoit son propre chiffrage : sans cela, music21 (et MuseScore)
            # reporteraient ses dernières notes sur la mesure suivante.
            wanted = time_signature if measure.length <= bar_length else _exact(measure.length)
            if wanted != written:
                out.timeSignature = meter.TimeSignature(wanted)
                written = wanted
            if index == 0 and s == 0:
                out.insert(0, m21tempo.MetronomeMark(number=bpm))
            if s < len(measure.events):
                _insert_signs(out, measure.signs[s], current)
                _insert_events(out, measure.events[s], measure.length)
            else:
                out.insert(0, note.Rest(quarterLength=measure.length))
            if index == 0 and pickup:
                out.paddingLeft = float(bar_length - measure.length)
            part.insert(offset, out)
            offset += measure.length
        parts.append(part)
        score.insert(0, part)
    if staff_count > 1:
        score.insert(0, layout.StaffGroup(parts, symbol="brace", barTogether=True))
    return score


def _exact(length: Fraction) -> str:
    """Chiffrage couvrant exactement `length` noires."""
    whole = length / 4
    unit = max(4, whole.denominator)
    return f"{whole * unit}/{unit}"


def _insert_signs(out: stream.Measure, signs: list, current: dict) -> None:
    """N'écrit une clé ou une armure que si elle change (oemer les répète à chaque système)."""
    for offset, sign in signs:
        kind = clef.Clef if isinstance(sign, clef.Clef) else key.KeySignature
        value = (sign.sign, sign.line) if kind is clef.Clef else sign.sharps
        if value == current[kind]:
            continue
        current[kind] = value
        new = (
            clef.clefFromString(f"{sign.sign}{sign.line}")
            if kind is clef.Clef
            else (key.KeySignature(sign.sharps))
        )
        out.insert(offset, new)


def _insert_events(out: stream.Measure, events: list[Event], length: Fraction) -> None:
    voices: list[list[Event]] = []
    for event in sorted(events, key=lambda e: (e.offset, -e.length)):
        for voice in voices:
            if voice[-1].end <= event.offset:
                voice.append(event)
                break
        else:
            voices.append([event])

    if len(voices) <= 1:
        _fill(out, voices[0] if voices else [], length)
        return
    for number, voice in enumerate(voices, 1):
        target = stream.Voice(id=str(number))
        _fill(target, voice, length)
        out.insert(0, target)


def _fill(target: stream.Stream, events: list[Event], length: Fraction) -> None:
    """Écrit les notes et comble les trous par des silences."""
    position = Fraction(0)
    for event in events:
        if event.offset > position:
            target.insert(position, note.Rest(quarterLength=event.offset - position))
        pitches = event.source.pitches
        new = (
            note.Note(pitches[0], quarterLength=event.length)
            if len(pitches) == 1
            else chord.Chord(pitches, quarterLength=event.length)
        )
        target.insert(event.offset, new)
        position = event.end
    if position < length:
        target.insert(position, note.Rest(quarterLength=length - position))


# ------------------------------------------------------------------------------ tempo


def _set_resolution(path: Path, ticks: int) -> None:
    midi = mido.MidiFile(path)
    ratio = ticks / midi.ticks_per_beat
    for track in midi.tracks:
        now = written = 0
        for message in track:
            now += message.time
            message.time = round(now * ratio) - written
            written += message.time
    midi.ticks_per_beat = ticks
    midi.save(path)


def midi_with_tempo(path: Path, bpm: float) -> bytes:
    """Copie du fichier MIDI à un autre tempo ; les durées en temps musicaux ne changent pas."""
    midi = mido.MidiFile(path)
    found = False
    for track in midi.tracks:
        for message in track:
            if message.type == "set_tempo":
                message.tempo = mido.bpm2tempo(bpm)
                found = True
    if not found:
        midi.tracks[0].insert(0, mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(bpm)))
    buffer = io.BytesIO()
    midi.save(file=buffer)
    return buffer.getvalue()
