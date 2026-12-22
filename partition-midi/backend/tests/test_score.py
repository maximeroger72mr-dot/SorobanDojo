from fractions import Fraction

import mido
import pytest
from music21 import converter, note

from app.errors import ConversionError
from app.services import score


def write_raw(path, *staves):
    """Écrit un MusicXML comme oemer : sans chiffrage. Une mesure = [(hauteur | None, durée)]."""
    # Écrit à la main : music21 corrigerait lui-même les mesures fausses qu'on veut tester.
    ids = range(1, len(staves) + 1)
    names = "".join(f'<score-part id="P{i}"><part-name/></score-part>' for i in ids)
    parts = ""
    for i, measures in zip(ids, staves):
        parts += f'<part id="P{i}">'
        for number, content in enumerate(measures, 1):
            parts += f'<measure number="{number}">'
            if number == 1:
                parts += "<attributes><divisions>16</divisions></attributes>"
            for pitch, length in content:
                what = (
                    f"<pitch><step>{pitch[0]}</step><octave>{pitch[1]}</octave></pitch>"
                    if pitch
                    else "<rest/>"
                )
                parts += f"<note>{what}<duration>{int(length * 16)}</duration></note>"
            parts += "</measure>"
        parts += "</part>"
    path.write_text(f"<score-partwise><part-list>{names}</part-list>{parts}</score-partwise>")
    return path


def played(path):
    """Notes du MIDI : (début en noires, hauteur, durée en noires)."""
    midi, result = mido.MidiFile(path), []
    for track in midi.tracks:
        now, open_notes = 0, {}
        for message in track:
            now += message.time
            if message.type == "note_on" and message.velocity:
                open_notes[message.note] = now
            elif message.type in ("note_on", "note_off") and message.note in open_notes:
                start = open_notes.pop(message.note)
                beat = midi.ticks_per_beat
                result.append((start / beat, message.note, (now - start) / beat))
    return sorted(result)


@pytest.fixture
def build(tmp_path):
    def run(*staves, **options):
        raw = write_raw(tmp_path / "raw.musicxml", *staves)
        paths = tmp_path / "score.mid", tmp_path / "score.musicxml"
        return score.build_score([raw], *paths, "Essai", 100, **options), played(paths[0])

    return run


FULL = [("C4", 1), ("D4", 1), ("E4", 1), ("F4", 1)]


def test_extra_rest_does_not_shift_the_next_measures(build):
    # Cas réel : un soupir lu comme une pause.
    result, notes = build([FULL, [("G4", 3), (None, 4)], FULL])
    assert result.time_signature == "4/4"
    assert [n[0] for n in notes] == [0, 1, 2, 3, 4, 8, 9, 10, 11]
    assert result.warnings == []


def test_missed_barline_is_restored(build):
    result, notes = build([FULL, FULL + FULL, FULL])
    assert result.measures == 4
    assert [n[0] for n in notes] == list(range(16))


def test_short_measure_is_padded_and_reported(build):
    result, notes = build([FULL, FULL[:3], FULL])
    assert notes[7][0] == 8
    assert "mesures : 2." in result.warnings[0]


def test_last_note_too_long_is_shortened(build):
    result, notes = build([FULL, [*FULL[:3], ("F4", 2)], FULL])
    assert notes[7] == (7, 65, 1)
    assert notes[8][0] == 8
    assert "mesures : 2." in result.warnings[0]


def test_pickup_is_not_padded(build):
    result, notes = build([[("G4", 1)], FULL, FULL, FULL])
    assert notes[1][0] == 1
    assert result.first_bar_beats == 1
    assert result.warnings == []


def test_time_signature_read_as_a_note_is_removed(build):
    # Cas réel : le « 4/4 » imprimé lu comme un silence en haut et une croche en bas.
    result, notes = build(
        [[(None, 0.5), *FULL], FULL, FULL],
        [[("D3", 0.5), ("G2", 2), ("D3", 2)], [("G2", 4)], [("G2", 4)]],
    )
    assert [n for n in notes if n[1] < 55] == [(0, 43, 2), (2, 50, 2), (4, 43, 4), (8, 43, 4)]
    assert [n[0] for n in notes if n[1] >= 55] == list(range(12))
    assert result.notes == 16
    assert "mesures : 1." in result.warnings[0]


def test_staves_stay_aligned(build):
    _, notes = build([FULL, FULL, FULL], [[("C3", 4)], [("C3", 2)], [("C3", 4)]])
    assert [n[0] for n in notes if n[1] == 48] == [0, 4, 8]


def test_no_note_is_lost_when_rhythm_is_hopeless(build, tmp_path):
    result, notes = build([FULL, FULL + [("G4", 1), ("A4", 0.5)], FULL])
    assert len(notes) == 14
    assert "mesures : 2." in result.warnings[0]
    # Le MusicXML raconte la même chose que le MIDI.
    flat = converter.parse(tmp_path / "score.musicxml").flatten()
    assert [(n.offset, n.pitch.midi) for n in flat.notes] == [n[:2] for n in notes]
    signs = [t.ratioString for t in flat.getElementsByClass("TimeSignature")]
    assert signs == ["4/4", "11/8", "4/4"]


def test_time_signature_can_be_imposed(build, tmp_path):
    waltz = [("C4", 1.5), ("D4", 1.5)]
    assert build([waltz, waltz])[0].time_signature == "3/4"
    assert build([waltz, waltz], time_signature="6/8")[0].time_signature == "6/8"
    parsed = converter.parse(tmp_path / "score.musicxml")
    assert parsed.recurse().getElementsByClass("TimeSignature").first().ratioString == "6/8"


def test_simultaneous_voices_are_kept(tmp_path):
    measure = score.Measure(
        [
            [
                score.Event(Fraction(0), Fraction(4), (60,), note.Note("C4")),
                score.Event(Fraction(1), Fraction(1), (67,), note.Note("G4")),
            ]
        ],
        [[]],
        [Fraction(4)],
        Fraction(4),
    )
    score._assemble([measure], Fraction(4), "4/4", "t", 100).write("midi", fp=tmp_path / "v.mid")
    assert played(tmp_path / "v.mid") == [(0, 60, 4), (1, 67, 1)]


def test_empty_score_is_an_error(build):
    with pytest.raises(ConversionError) as caught:
        build([[(None, 4)]])
    assert caught.value.code == "no_notes_found"


def test_tempo_change_keeps_notes(build, tmp_path):
    build([FULL])
    path = tmp_path / "fast.mid"
    path.write_bytes(score.midi_with_tempo(tmp_path / "score.mid", 150))
    tempos = [m.tempo for t in mido.MidiFile(path).tracks for m in t if m.type == "set_tempo"]
    assert tempos == [400_000]
    assert mido.MidiFile(path).ticks_per_beat == 480
    assert played(path) == played(tmp_path / "score.mid")
