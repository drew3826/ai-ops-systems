#!/usr/bin/env python3
"""The jingle: one original 4-bar melody, re-arranged per era from the same note list.

120 bpm, 4/4, C major -> 1 bar = 2.0 s, the full phrase = 8.0 s. Act 1 cuts land on bar lines and the melody runs
continuously across them (each era picks up the phrase where the last one left off), so only the arrangement changes.

usage: jingle.py                 render every era -> audio/jingle/raw/JNG_<era>.wav (dry, full length = 4 loops)
       jingle.py midi            also write melody.mid
Era treatment (EQ, crackle, tape, VHS) is applied afterwards by scripts/jingle_fx.py.
"""
import sys, wave
from pathlib import Path
import numpy as np
import tinysoundfont

P = Path(__file__).resolve().parents[1]
SF = P / "audio/jingle/sf/GeneralUser-GS.sf2"
OUT = P / "audio/jingle/raw"
SR = 44100
BPM = 120
B = 60 / BPM                      # one beat in seconds
LOOPS = 4                         # 4 x 8 s = 32 s per era render; the edit picks the bars it needs

# ---- the tune (beats from bar start, MIDI note, length in beats) ----
C4, D4, E4, F4, G4, A4, B4 = 60, 62, 64, 65, 67, 69, 71
C5, D5, E5, F5, G5 = 72, 74, 76, 77, 79
MELODY = [  # bar 1                      bar 2
    (0, G4, .5), (.5, C5, .5), (1, E5, 1), (2, D5, .5), (2.5, C5, .5), (3, A4, 1),
    (4, G4, .5), (4.5, A4, .5), (5, C5, .5), (5.5, D5, .5), (6, E5, 2),
    # bar 3                                bar 4
    (8, F5, .5), (8.5, E5, .5), (9, D5, 1), (10, E5, .5), (10.5, C5, .5), (11, A4, 1),
    (12, G4, .5), (12.5, A4, .5), (13, D5, 1), (14, C5, 2),
]
# chords: (start beat, length, root, triad)
CHORDS = [(0, 2, 48, [60, 64, 67]), (2, 2, 45, [57, 60, 64]),       # C  Am
          (4, 2, 41, [57, 60, 65]), (6, 2, 48, [55, 60, 64]),       # F  C
          (8, 2, 50, [57, 62, 65]), (10, 2, 45, [57, 60, 64]),      # Dm Am
          (12, 1, 41, [57, 60, 65]), (13, 1, 43, [55, 59, 62]),     # F  G
          (14, 2, 48, [55, 60, 64])]                                # C

def swing(t, amt):              # push off-beat eighths late (amt 0..1/6 of a beat)
    f = t % 1
    return t + amt if abs(f - .5) < 1e-6 else t


class Track:
    def __init__(self):
        self.ev = []            # (time_s, kind, chan, a, b)
    def note(self, ch, t, key, dur, vel):
        self.ev.append((t, 1, ch, key, vel)); self.ev.append((t + dur, 0, ch, key, 0))
    def render(self, synth, length):
        buf = np.zeros((int(length * SR) + SR, 2), np.float32)
        ev = sorted(self.ev, key=lambda e: (e[0], e[1]))
        pos = 0
        for t, kind, ch, a, b in ev + [(length, -1, 0, 0, 0)]:
            n = int(t * SR) - pos
            if n > 0:
                block = np.frombuffer(synth.generate(n), dtype=np.float32).reshape(-1, 2)
                buf[pos:pos + len(block)] = block; pos += len(block)
            if kind == 1: synth.noteon(ch, a, b)
            elif kind == 0: synth.noteoff(ch, a)
        return buf[:int(length * SR)]


def arrange(era):
    """returns (programs {chan: (bank, preset, drums)}, Track)"""
    tr = Track(); L = 16 * B   # one phrase
    progs = {}
    for k in range(LOOPS):
        o = k * L
        def mel(ch, vel=100, octave=0, sw=0, legato=.92, accent=None):
            for b0, key, d in MELODY:
                v = vel + (accent(b0) if accent else 0)
                tr.note(ch, o + swing(b0, sw) * B, key + 12 * octave, d * B * legato, max(1, min(127, v)))
        def pad(ch, vel=60, octave=0, legato=1.0):
            for b0, d, root, tri in CHORDS:
                for key in tri: tr.note(ch, o + b0 * B, key + 12 * octave, d * B * legato, vel)
        def bass(ch, vel=90, walk=False, octave=0):
            for b0, d, root, tri in CHORDS:
                if walk:   # quarter-note walk: root, third, fifth, approach
                    seq = [root, tri[1] - 12, tri[2] - 12, root + (2 if d > 1 else 0)]
                    for i in range(int(d)): tr.note(ch, o + (b0 + i) * B, seq[i % 4] + 12 * octave, B * .85, vel)
                else:
                    tr.note(ch, o + b0 * B, root + 12 * octave, d * B * .9, vel)
        def drums(pattern, vel=95):
            # pattern: list of (beat_in_bar, key, vel_scale), repeated for 4 bars
            for bar in range(4):
                for bb, key, vs in pattern:
                    tr.note(9, o + (bar * 4 + bb) * B, key, .1, int(vel * vs))
        def arp(ch, vel=70, rate=.5):
            for b0, d, root, tri in CHORDS:
                seq = [root + 12, tri[0], tri[1], tri[2], tri[1], tri[0]]
                n = int(d / rate)
                for i in range(n): tr.note(ch, o + (b0 + i * rate) * B, seq[i % len(seq)], rate * B * 1.6, vel - (8 if i % 2 else 0))

        if era == "1898":      # barrel organ / calliope: thin, wheezy, slightly sloppy timing
            progs = {0: (0, 82, False), 1: (0, 20, False), 2: (0, 20, False)}
            mel(0, 100, sw=.06, legato=.8)
            pad(1, 55, legato=.5); bass(2, 70, octave=1)
        elif era == "1932":    # big band: trumpet lead, clarinet a sixth under, trombone chords, walking bass, brushes
            progs = {0: (0, 56, False), 1: (0, 71, False), 2: (0, 57, False), 3: (0, 32, False), 9: (0, 40, True)}
            mel(0, 105, sw=.17)
            for b0, key, d in MELODY: tr.note(1, o + swing(b0, .17) * B, key - 9 if key - 9 > 55 else key - 8, d * B * .9, 80)
            for b0, d, root, tri in CHORDS:       # trombone stabs on 2 and 4
                for i in range(int(d)):
                    if (b0 + i) % 2 == 1:
                        for key in tri: tr.note(2, o + (b0 + i) * B, key - 12, B * .45, 72)
            bass(3, 95, walk=True)
            drums([(0, 51, .6), (1, 51, .7), (1.67, 51, .45), (2, 51, .6), (3, 51, .7), (3.67, 51, .45), (1, 42, .5), (3, 42, .5)], 80)
        elif era == "1955":    # TV jingle: organ lead, "ooh" choir pad, vibes, light bass
            progs = {0: (0, 16, False), 1: (0, 53, False), 2: (0, 11, False), 3: (0, 32, False)}
            mel(0, 96, sw=.08); mel(2, 70, octave=0, legato=.6)
            pad(1, 72); bass(3, 80)
        elif era == "1966":    # Manhattan ad-agency lounge: vibraphone + flute, bossa guitar comp, upright bass, brushes
            progs = {0: (0, 11, False), 1: (0, 73, False), 2: (0, 24, False), 3: (0, 32, False), 9: (0, 40, True)}
            mel(0, 95); mel(1, 70, octave=0, legato=.85)
            for b0, d, root, tri in CHORDS:
                for hit in (0, 1.5) if d >= 2 else (0,):
                    for key in tri: tr.note(2, o + (b0 + hit) * B, key, .45 * B, 62)
            bass(3, 88, walk=True)
            drums([(0, 37, .5), (1.5, 37, .4), (2.5, 37, .5), (0, 42, .4), (1, 42, .35), (2, 42, .4), (3, 42, .35)], 70)
        elif era == "1978":    # soft-focus: lush strings + Rhodes lead, round bass
            progs = {0: (0, 4, False), 1: (0, 48, False), 2: (0, 49, False), 3: (0, 33, False)}
            mel(0, 92, legato=1.0); pad(1, 70); pad(2, 50, octave=1); bass(3, 85)
        elif era == "1994":    # infomercial: synth brass, drum machine, slap synth bass
            progs = {0: (0, 62, False), 1: (0, 63, False), 2: (0, 38, False), 9: (0, 24, True)}
            mel(0, 112, legato=.8); mel(1, 80, octave=-1, legato=.8)
            for b0, d, root, tri in CHORDS:
                for i in range(int(d * 2)): tr.note(2, o + (b0 + i * .5) * B, root + (12 if i % 2 else 0), .4 * B, 100)
            drums([(0, 36, 1), (1, 38, .9), (2, 36, 1), (2.5, 36, .7), (3, 38, .95)] + [(x * .5, 42, .55) for x in range(8)], 110)
        elif era == "2003":    # desktop MIDI: square lead + music box, no bass to speak of
            progs = {0: (0, 80, False), 1: (0, 10, False)}
            mel(0, 90, legato=.7); mel(1, 70, octave=1, legato=.5)
        elif era == "2007":    # one acoustic guitar: fingerpicked arpeggio + melody on top
            progs = {0: (0, 25, False), 1: (0, 25, False)}
            mel(0, 92, legato=.95); arp(1, 66)
        elif era == "2012":    # indie-folk: glockenspiel + ukulele strum + claps
            progs = {0: (0, 9, False), 1: (0, 24, False), 9: (0, 0, True)}
            mel(0, 95, octave=1, legato=.6)
            for b0, d, root, tri in CHORDS:
                for i in range(int(d * 2)):
                    for key in tri: tr.note(1, o + (b0 + i * .5) * B + .008 * tri.index(key), key, .3 * B, 70 if i % 2 else 84)
            drums([(1, 39, .8), (3, 39, .85)], 90)
        elif era == "2016":    # over-produced pop: saw lead doubled, wide pad, sub, 4-on-the-floor + claps + hats
            progs = {0: (0, 81, False), 1: (0, 80, False), 2: (0, 89, False), 3: (0, 38, False), 9: (0, 25, True)}
            mel(0, 108, legato=.85); mel(1, 80, octave=1, legato=.85)
            pad(2, 78); bass(3, 110, octave=-1)
            drums([(0, 36, 1), (1, 36, 1), (2, 36, 1), (3, 36, 1), (1, 39, .9), (3, 39, .9)] +
                  [(x * .5 + .5, 42, .6) for x in range(0, 8, 2)] + [(x * .25, 42, .35) for x in range(16)], 115)
        elif era == "hum":     # guide for the human hum: a soft solo sine-ish voice line (fed to speech-to-speech)
            progs = {0: (0, 53, False)}
            mel(0, 96, legato=.98)
        else:
            raise SystemExit("unknown era " + era)
    return progs, tr


def render(era):
    s = tinysoundfont.Synth(samplerate=SR, gain=-3)
    sfid = s.sfload(str(SF))
    progs, tr = arrange(era)
    for ch, (bank, preset, drums) in progs.items():
        s.program_select(ch, sfid, 128 if drums else bank, preset, is_drums=drums)
    audio = tr.render(s, 16 * B * LOOPS + 2.0)
    peak = np.abs(audio).max() or 1
    audio = audio / peak * 0.85
    OUT.mkdir(parents=True, exist_ok=True)
    f = OUT / f"JNG_{era}.wav"
    with wave.open(str(f), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((audio * 32767).astype("<i2").tobytes())
    print("wrote", f.relative_to(P))


def write_midi():
    import mido
    mf = mido.MidiFile(ticks_per_beat=480); t = mido.MidiTrack(); mf.tracks.append(t)
    t.append(mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(BPM)))
    ev = []
    for b0, key, d in MELODY: ev += [(b0, "note_on", key), (b0 + d * .95, "note_off", key)]
    now = 0
    for b, kind, key in sorted(ev):
        tick = int(b * 480); t.append(mido.Message(kind, note=key, velocity=96 if kind == "note_on" else 0, time=tick - now)); now = tick
    mf.save(P / "audio/jingle/melody.mid"); print("wrote melody.mid")


if __name__ == "__main__":
    if "midi" in sys.argv: write_midi()
    eras = [a for a in sys.argv[1:] if a != "midi"] or ["1898", "1932", "1955", "1966", "1978", "1994", "2003", "2007", "2012", "2016", "hum"]
    for e in eras: render(e)
