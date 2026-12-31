// Every sound and the music, made with Web Audio (no sound files). The fight
// calls play(event) for each thing that happened, and menus call ui sounds.
let ac = null, master = null, sfxGain = null, musicGain = null;
let noiseBuf = null;
let musicOn = false, musicTimer = null, musicStep = 0, musicTheme = 0;
const vol = { sfx: 0.7, music: 0.4 };

// Starts the sound system (browsers only allow it after a tap or key press).
export function unlock() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  master = ac.createGain(); master.connect(ac.destination);
  sfxGain = ac.createGain(); sfxGain.connect(master);
  musicGain = ac.createGain(); musicGain.connect(master);
  setVolume(vol.sfx, vol.music);
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

// Sets the loudness of sounds and music (0 to 1).
export function setVolume(sfx, music) {
  vol.sfx = sfx; vol.music = music;
  if (sfxGain) sfxGain.gain.value = sfx;
  if (musicGain) musicGain.gain.value = music * 0.5;
}

// One tone that slides from f0 to f1.
function tone(f0, f1, dur, type = 'square', gain = 0.2, delay = 0) {
  if (!ac) return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(sfxGain); o.start(t); o.stop(t + dur + 0.02);
}

// A burst of noise through a filter (hits, booms, whooshes, splashes).
function noise(dur, freq, gain = 0.3, type = 'lowpass', delay = 0, sweep = 0) {
  if (!ac) return;
  const t = ac.currentTime + delay;
  const s = ac.createBufferSource(); s.buffer = noiseBuf;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t);
  if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * sweep), t + dur);
  const g = ac.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(sfxGain); s.start(t); s.stop(t + dur + 0.02);
}

// The sound each kind of effect makes when it lands.
const FX_SOUND = {
  fire: () => { noise(0.35, 1200, 0.3, 'lowpass', 0, 0.3); tone(180, 60, 0.3, 'sawtooth', 0.08); },
  ice: () => { tone(1800, 900, 0.18, 'triangle', 0.12); noise(0.15, 4000, 0.12, 'highpass'); },
  bolt: () => { noise(0.25, 3000, 0.3, 'bandpass', 0, 0.2); tone(900, 120, 0.2, 'sawtooth', 0.1); },
  water: () => { noise(0.35, 800, 0.25, 'lowpass', 0, 0.4); },
  slash: () => { noise(0.12, 5000, 0.22, 'highpass'); tone(1400, 500, 0.1, 'triangle', 0.07); },
  dark: () => { tone(120, 40, 0.4, 'sawtooth', 0.15); noise(0.3, 300, 0.2); },
  light: () => { tone(1200, 2400, 0.25, 'sine', 0.12); },
  rock: () => { noise(0.3, 400, 0.4, 'lowpass', 0, 0.5); tone(90, 40, 0.25, 'square', 0.12); },
};

// Plays the sound for one thing that happened in the fight.
export function play(e) {
  if (!ac) return;
  const fx = e.fx || '';
  const fam = /fire|ember|lava|magma|heat|sun/.test(fx) ? 'fire' : /ice|frost|snow|glass/.test(fx) ? 'ice' : /bolt|spark|storm|thunder/.test(fx) ? 'bolt'
    : /water|tide|bubble|ink|wave|sea/.test(fx) ? 'water' : /slash|blade|wind|cut/.test(fx) ? 'slash' : /dark|void|shadow|poison|gloom/.test(fx) ? 'dark'
    : /light|star|holy|gold|keen/.test(fx) ? 'light' : /rock|earth|sand|clay|metal|chain/.test(fx) ? 'rock' : null;
  switch (e.t) {
    case 'hit':
      noise(e.big ? 0.22 : 0.1, e.big ? 900 : 1600, e.big ? 0.5 : 0.32);
      tone(e.big ? 160 : 240, 60, e.big ? 0.2 : 0.08, 'square', e.big ? 0.18 : 0.1);
      if (fam && e.big) FX_SOUND[fam]();
      break;
    case 'swing': if (!e.soft) noise(0.08, 3000, 0.08, 'highpass'); break;
    case 'gun': tone(400, 80, 0.1, 'square', 0.15); noise(0.1, 2500, 0.25, 'bandpass'); break;
    case 'cast': if (fam) FX_SOUND[fam](); else tone(300, 600, 0.15, 'triangle', 0.1); if (e.s === 4) { tone(220, 880, 0.5, 'sawtooth', 0.12); tone(330, 1320, 0.5, 'square', 0.06, 0.05); } break;
    case 'boom': noise(e.big ? 0.8 : 0.45, e.big ? 500 : 800, e.big ? 0.6 : 0.4, 'lowpass', 0, 0.3); tone(110, 30, e.big ? 0.6 : 0.3, 'sine', 0.35); break;
    case 'strike': if (fam === 'bolt') FX_SOUND.bolt(); else noise(0.25, 1000, 0.3); break;
    case 'ko': tone(600, 100, 0.6, 'sawtooth', 0.15); noise(0.5, 600, 0.4, 'lowpass', 0, 0.3); break;
    case 'awaken': for (let i = 0; i < 4; i++) tone(220 * (1 + i * 0.5), 880 * (1 + i * 0.25), 0.6, 'sawtooth', 0.07, i * 0.07); noise(0.8, 2000, 0.2, 'bandpass', 0, 0.2); break;
    case 'crown': tone(80, 40, 0.9, 'sawtooth', 0.3); noise(0.9, 400, 0.5, 'lowpass', 0, 0.2); FX_SOUND.bolt(); break;
    case 'nerveOn': tone(300, 600, 0.12, 'triangle', 0.1); break;
    case 'nerveOff': tone(500, 250, 0.1, 'triangle', 0.06); break;
    case 'dodge': tone(1500, 2600, 0.1, 'sine', 0.1); noise(0.12, 5000, 0.1, 'highpass'); break;
    case 'block': tone(800, 700, 0.1, 'square', 0.1); break;
    case 'counter': tone(900, 1800, 0.15, 'triangle', 0.15); break;
    case 'jump': tone(300, 520, 0.08, 'square', 0.05); break;
    case 'land': noise(0.06, 500, 0.08); break;
    case 'splash': noise(0.5, 1200, 0.35, 'lowpass', 0, 0.3); break;
    case 'break': noise(0.25, 900, 0.35, 'bandpass'); break;
    case 'launch': noise(0.3, 2000, 0.2, 'bandpass', 0, 0.3); break;
    case 'blink': tone(2000, 600, 0.12, 'sine', 0.12); break;
    case 'buff': tone(e.heal ? 600 : 400, e.heal ? 1200 : 800, 0.25, 'sine', 0.1); break;
    case 'form': tone(150, 60, 0.4, 'sawtooth', 0.18); noise(0.4, 600, 0.2); break;
    case 'nope': tone(200, 150, 0.08, 'square', 0.06); break;
    case 'boing': tone(200, 700, 0.15, 'sine', 0.15); break;
    case 'gust': noise(0.8, 700, 0.15, 'bandpass'); break;
    case 'geyserWarn': noise(0.4, 300, 0.12); break;
    case 'end': tone(523, 523, 0.15, 'square', 0.1); tone(659, 659, 0.15, 'square', 0.1, 0.15); tone(784, 784, 0.3, 'square', 0.1, 0.3); break;
    default: break;
  }
}

// Menu sounds: a tap, a confirm, a buy and an error.
export function ui(kind) {
  if (!ac) return;
  if (kind === 'tap') tone(700, 900, 0.05, 'square', 0.05);
  else if (kind === 'ok') { tone(600, 600, 0.06, 'square', 0.06); tone(900, 900, 0.08, 'square', 0.06, 0.06); }
  else if (kind === 'coin') { tone(988, 988, 0.07, 'square', 0.07); tone(1319, 1319, 0.2, 'square', 0.07, 0.07); }
  else if (kind === 'bad') tone(220, 150, 0.15, 'square', 0.08);
  else if (kind === 'level') for (let i = 0; i < 5; i++) tone(440 * Math.pow(1.26, i), 440 * Math.pow(1.26, i), 0.12, 'square', 0.06, i * 0.08);
}

// A little sea-shanty loop: a bass line, chords and a tune (two themes).
const THEMES = [
  { bpm: 132, bass: [45, 45, 52, 52, 43, 43, 50, 50], lead: [69, 0, 72, 74, 76, 0, 74, 72, 71, 0, 67, 69, 71, 72, 71, 0] },
  { bpm: 150, bass: [40, 40, 47, 40, 38, 38, 45, 43], lead: [64, 67, 69, 0, 71, 69, 67, 64, 62, 0, 64, 67, 64, 0, 62, 59] },
];

// Turns a note number into a frequency.
function hz(n) { return 440 * Math.pow(2, (n - 69) / 12); }

// Plays one note of the music.
function mnote(n, dur, type, g, t) {
  const o = ac.createOscillator(), gg = ac.createGain();
  o.type = type; o.frequency.value = hz(n);
  gg.gain.setValueAtTime(g, t); gg.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(gg); gg.connect(musicGain); o.start(t); o.stop(t + dur + 0.02);
}

// Starts or stops the music. theme 0 is the menus, 1 is fights.
export function music(on, theme = 0) {
  if (on === musicOn && theme === musicTheme) return;
  musicTheme = theme;
  musicOn = on;
  clearInterval(musicTimer);
  if (!on) return;
  musicStep = 0;
  const tick = () => {
    if (!ac || !musicOn || vol.music <= 0) return;
    const th = THEMES[musicTheme] || THEMES[0];
    const t = ac.currentTime + 0.05;
    const beat = 60 / th.bpm / 2;
    const b = th.bass[Math.floor(musicStep / 4) % th.bass.length];
    if (musicStep % 2 === 0) mnote(b, beat * 1.6, 'triangle', 0.25, t);
    const l = th.lead[musicStep % th.lead.length];
    if (l && musicStep % 32 < 24) mnote(l, beat * 0.9, 'square', 0.05, t);
    if (musicStep % 4 === 2) { const s = ac.createBufferSource(); s.buffer = noiseBuf; const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 6000; const g = ac.createGain(); g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05); s.connect(f); f.connect(g); g.connect(musicGain); s.start(t); s.stop(t + 0.06); }
    musicStep++;
  };
  musicTimer = setInterval(tick, 1000 * 60 / (THEMES[theme] || THEMES[0]).bpm / 2);
}
