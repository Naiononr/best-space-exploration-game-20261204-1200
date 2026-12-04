// All sound is synthesised with WebAudio: no audio files, no network. A quiet ambient
// pad loops under play; thrust, scans, discoveries, docks and alarms are short synths.
export function createAudio() {
  let ctx = null;
  let master = null;
  let thrustNodes = null;
  let musicNodes = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function startMusic() {
    if (!ctx || musicNodes) return;
    const padGain = ctx.createGain();
    padGain.gain.value = 0.05;
    padGain.connect(master);
    const freqs = [110, 164.81, 220, 277.18];
    const oscs = freqs.map((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07 + i * 0.03;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.02;
      lfo.connect(lfoGain);
      lfoGain.connect(padGain);
      osc.connect(padGain);
      osc.start();
      lfo.start();
      return { osc, lfo };
    });
    musicNodes = { padGain, oscs };
  }

  function setThrust(on) {
    if (!ctx) return;
    if (on && !thrustNodes) {
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      const gain = ctx.createGain();
      gain.gain.value = muted ? 0 : 0.12;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.start();
      thrustNodes = { source, gain };
    } else if (!on && thrustNodes) {
      const nodes = thrustNodes;
      thrustNodes = null;
      nodes.gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.15);
      nodes.source.stop(ctx.currentTime + 0.2);
    }
  }

  return {
    unlock() {
      if (ensure()) {
        if (ctx.state === 'suspended') void ctx.resume();
        startMusic();
      }
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    setThrust,
    scanPing() {
      tone(880, 0.35, 'sine', 0.16, 0, 1320);
      tone(1320, 0.3, 'sine', 0.1, 0.12, 1760);
    },
    scanDone() {
      tone(660, 0.18, 'triangle', 0.16);
      tone(990, 0.28, 'triangle', 0.16, 0.12);
    },
    discovery() {
      // A small rising arpeggio: the discovery landing.
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.32, 'triangle', 0.17, i * 0.09));
    },
    dock() {
      tone(392, 0.2, 'sine', 0.14);
      tone(523.25, 0.3, 'sine', 0.14, 0.14);
    },
    hit() {
      tone(140, 0.25, 'sawtooth', 0.18, 0, 60);
    },
    alarm() {
      tone(740, 0.22, 'square', 0.09);
      tone(740, 0.22, 'square', 0.09, 0.28);
    },
    flare() {
      tone(220, 0.6, 'sawtooth', 0.1, 0, 110);
    },
    end(win) {
      if (win) [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, 0.4, 'triangle', 0.15, i * 0.11));
      else [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'triangle', 0.14, i * 0.14));
    },
  };
}
