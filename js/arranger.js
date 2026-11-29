// Arreglista: toca batería + bajo + acompañamiento + melodía sobre una secuencia de compases según un estilo.
import { Transport, drum, playNote, playChord, click, unlock, engine, warm } from './audio.js';
import { GROOVES } from './content/styles.js';
import { CHORD_BY_ID, voiceLead } from './theory.js';
import { guitarVoicings, voicingMidis } from './instruments.js';

const GUITARS = new Set(['guitar', 'nylon', 'electric']);

function bassMidi(pc) { return 28 + ((pc - 4 + 12) % 12); } // Mi1..Re#2
function chordTone(ch, token, next) {
  const iv = CHORD_BY_ID[ch.type].iv;
  const root = bassMidi(ch.bass != null ? ch.bass : ch.root);
  const r0 = bassMidi(ch.root);
  switch (token) {
    case 'R': return root;
    case '3': { const t = iv.find(i => i === 3 || i === 4) ?? iv.find(i => i === 2 || i === 5) ?? 4; return r0 + t; }
    case '5': { const f = iv.find(i => i === 7 || i === 6 || i === 8) ?? 7; return r0 + f; }
    case '6': return r0 + 9;
    case '7': { const s = iv.find(i => i === 10 || i === 11 || i === 9) ?? 10; return r0 + s; }
    case '8': return r0 + 12;
    case 'N': return next ? bassMidi(next.bass != null ? next.bass : next.root) : root;
    case 'A': { const nr = next ? bassMidi(next.root) : root; return nr - 1 === root ? nr + 1 : nr - 1; }
    default: return null;
  }
}
function holdLen(pat, i) { let n = 1; while (pat[(i + n) % pat.length] === '-' && n < pat.length) n++; return n; }
function nextEventDist(pat, i) { for (let n = 1; n < pat.length; n++) if (pat[(i + n) % pat.length] !== '.' && pat[(i + n) % pat.length] !== '-') return n; return pat.length; }

export class Arranger {
  constructor({ bpm = 90, groove = 'pop', inst = 'piano', parts, vol, onPos, onStop, loop = true, countIn = 0 } = {}) {
    this.bpm = bpm; this.inst = inst; this.loop = loop; this.onPos = onPos; this.onStop = onStop; this.countIn = countIn;
    this.parts = Object.assign({ drums: true, bass: true, comp: true, melody: true, click: false }, parts || {});
    this.vol = Object.assign({ drums: .8, bass: .85, comp: .7, melody: .8, click: .7 }, vol || {});
    this.setGroove(groove);
    this.bars = [];
    this.playing = false;
    this.buses = null;
    this.prevVoicing = null;
  }
  setGroove(g) {
    this.groove = typeof g === 'string' ? (GROOVES[g] || GROOVES.pop) : g;
    this.grooveId = typeof g === 'string' ? g : null;
    this.stepsPerBar = this.groove.steps / (this.groove.bars || 1);
    if (this.tr) { this.tr.spb = this.groove.spb; }
  }
  /** bars: [{ chords: [chord, chord?], melody: [{step, midi, len}] }] */
  setSequence(bars) { this.bars = bars || []; }
  setBpm(b) { this.bpm = b; if (this.tr) this.tr.setBpm(b); }
  setVolume(part, v) { this.vol[part] = v; if (this.buses && this.buses[part]) this.buses[part].gain.value = v; }
  ensureBuses() {
    if (this.buses) return;
    const c = engine.ctx;
    this.buses = {};
    for (const k of ['drums', 'bass', 'comp', 'melody', 'click']) { const g = c.createGain(); g.gain.value = this.vol[k]; g.connect(engine.out); this.buses[k] = g; }
  }
  chordAt(bar, stepInBar) {
    const b = this.bars[bar]; if (!b || !b.chords || !b.chords.length) return null;
    if (b.chords.length > 1 && stepInBar >= this.stepsPerBar / 2) return b.chords[1] || b.chords[0];
    return b.chords[0];
  }
  nextChord(bar, stepInBar) {
    const b = this.bars[bar];
    if (b && b.chords && b.chords.length > 1 && stepInBar < this.stepsPerBar / 2) return b.chords[1];
    for (let k = 1; k <= this.bars.length; k++) {
      let nb = bar + k; if (nb >= this.bars.length) { if (!this.loop) return null; nb = nb % this.bars.length; }
      const c = this.bars[nb] && this.bars[nb].chords && this.bars[nb].chords[0]; if (c) return c;
    }
    return null;
  }
  play(fromBar = 0, { range } = {}) {
    unlock(); this.ensureBuses();
    if (this.playing) this.stop(true);
    this.playing = true; this.range = range || null; this.prevVoicing = null;
    const startBar = range ? range[0] : fromBar;
    const g = this.groove;
    warm(this.inst, Array.from({ length: 30 }, (_, i) => 45 + i));
    const ciSteps = this.countIn ? this.stepsPerBar * this.countIn : 0;
    this.tr = new Transport({
      bpm: this.bpm, spb: g.spb, onStep: (step, time, sd) => {
        if (step < ciSteps) {
          if (step % g.spb === 0) click({ when: time, accent: step % this.stepsPerBar === 0, vol: .9, dest: this.buses.click });
          if (step % this.stepsPerBar === 0) this.emitPos(time, { countIn: true, beat: step / g.spb });
          return;
        }
        const s = step - ciSteps;
        let bar = startBar + Math.floor(s / this.stepsPerBar);
        const sib = s % this.stepsPerBar;
        const endBar = range ? range[1] : this.bars.length - 1;
        const span = endBar - startBar + 1;
        if (bar > endBar) {
          if (!this.loop || span <= 0) { if (sib === 0) setTimeout(() => this.stop(), Math.max(0, (time - engine.time) * 1000)); return; }
          bar = startBar + ((bar - startBar) % span);
        }
        this.tick(bar, sib, time, sd);
      },
    });
    this.tr.start();
  }
  emitPos(time, data) {
    const delay = Math.max(0, (time - engine.time) * 1000);
    setTimeout(() => { if (this.playing && this.onPos) this.onPos(data); }, delay);
  }
  tick(bar, sib, time, sd) {
    const g = this.groove;
    const gi = ((bar % (g.bars || 1)) * this.stepsPerBar + sib) % g.steps; // índice dentro del patrón del ritmo
    if (sib === 0 || sib === this.stepsPerBar / 2) this.emitPos(time, { bar, step: sib, chord: this.chordAt(bar, sib) });
    // Batería
    if (this.parts.drums) for (const lane in g.lanes) {
      const ch = g.lanes[lane][gi];
      if (ch && ch !== '.') drum(lane, { when: time, vel: ch === 'X' ? 1 : ch === 'o' ? .3 : .78, dest: this.buses.drums });
    }
    // Clic
    if (this.parts.click && gi % g.spb === 0) click({ when: time, accent: sib === 0, vol: .8, dest: this.buses.click });
    const chord = this.chordAt(bar, sib);
    if (!chord) return;
    const next = this.nextChord(bar, sib);
    // Bajo
    if (this.parts.bass && g.bass) {
      const tk = g.bass[gi];
      if (tk && tk !== '.' && tk !== '-') {
        const m = chordTone(chord, tk, next);
        if (m != null) playNote('bass', m, { when: time, dur: holdLen(g.bass, gi) * sd * .92, vel: .9, dest: this.buses.bass });
      }
    }
    // Acompañamiento
    if (this.parts.comp) {
      const guitar = GUITARS.has(this.inst);
      const pat = guitar ? (g.gtr || g.keys) : g.keys;
      const tk = pat && pat[gi];
      if (tk && tk !== '.' && tk !== '-') {
        let notes;
        if (guitar) { const v = guitarVoicings(chord)[0]; notes = v ? voicingMidis(v.frets) : voiceLead(chord, null, 55); }
        else { notes = voiceLead(chord, this.prevVoicing, this.inst === 'pad' ? 60 : 62); this.prevVoicing = notes; }
        const hold = holdLen(pat, gi), ring = nextEventDist(pat, gi);
        const dur = (tk === 'x' && !guitar ? Math.min(ring, 2) : Math.max(hold, guitar ? ring : hold)) * sd * (this.inst === 'pad' ? 1.05 : .95);
        if (tk === 'D' || tk === 'X' || (tk === 'x' && guitar)) playChord(this.inst, notes, { when: time, dur: Math.max(dur, sd), vel: tk === 'X' ? .85 : .7, dir: guitar ? 'down' : 'block', dest: this.buses.comp });
        else if (tk === 'x') playChord(this.inst, notes, { when: time, dur: Math.max(dur, sd * 1.4), vel: .6, dir: 'block', dest: this.buses.comp });
        else if (tk === 'U') playChord(this.inst, notes.slice(-4), { when: time, dur: Math.max(dur, sd), vel: .55, dir: 'up', dest: this.buses.comp });
        else if (tk === 'm') playChord(this.inst, notes.slice(0, 3), { when: time, dur: sd * .5, vel: .5, dir: 'down', dest: this.buses.comp });
        else if (/[1-4]/.test(tk)) {
          const sorted = notes.slice().sort((a, b) => a - b);
          const idx = +tk - 1;
          const m = idx === 0 ? sorted[0] : sorted[Math.max(1, sorted.length - 4 + idx)] ?? sorted[sorted.length - 1];
          playNote(this.inst, m, { when: time, dur: Math.max(sd * 2.5, ring * sd), vel: .55, dest: this.buses.comp });
        } else if (tk === 'b') {
          const root = (chord.bass != null ? chord.bass : chord.root);
          playNote(this.inst, 40 + ((root - 4 + 12) % 12), { when: time, dur: Math.max(sd * 3, ring * sd), vel: .65, dest: this.buses.comp });
        }
      }
    }
    // Melodía
    const b = this.bars[bar];
    if (this.parts.melody && b && b.melody) for (const n of b.melody) if (n.step === sib) playNote(b.melodyInst || 'synth', n.midi, { when: time, dur: (n.len || 1) * sd * .95, vel: .7, dest: this.buses.melody });
  }
  stop(silent) {
    if (this.tr) this.tr.stop(); this.tr = null;
    const was = this.playing; this.playing = false;
    if (was && !silent && this.onStop) this.onStop();
  }
}
