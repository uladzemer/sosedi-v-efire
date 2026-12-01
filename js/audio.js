(function (root) {
  'use strict';

  var ctx = null;
  var masterGain = null;
  var noiseBuffer = null;
  var muted = false;
  var unlocked = false;
  var audioUnavailable = false;
  var laughVariantIdx = 0;
  var activeAlarm = null;

  function ensureContext() {
    if (!unlocked || audioUnavailable) return null;
    if (!ctx) {
      var AudioCtx = root.AudioContext || root.webkitAudioContext;
      if (!AudioCtx) {
        audioUnavailable = true;
        return null;
      }
      try {
        ctx = new AudioCtx();
        var comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.005;
        comp.release.value = 0.15;

        masterGain = ctx.createGain();
        masterGain.gain.value = muted ? 0 : 0.72;
        masterGain.connect(comp);
        comp.connect(ctx.destination);

        // Shared 2-second white noise buffer
        var length = ctx.sampleRate * 2;
        noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
        var data = noiseBuffer.getChannelData(0);
        for (var i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      } catch (err) {
        ctx = null;
        masterGain = null;
        noiseBuffer = null;
        audioUnavailable = true;
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      try {
        var resumePromise = ctx.resume();
        if (resumePromise && typeof resumePromise.catch === 'function') {
          resumePromise.catch(function () {});
        }
      } catch (err2) {
        // Ignore resume failure
      }
    }
    return ctx;
  }

  function unlock() {
    unlocked = true;
    ensureContext();
  }

  function setMuted(val) {
    muted = !!val;
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, ctx.currentTime, 0.02);
    }
  }

  function isMuted() {
    return muted;
  }

  function toggleMute() {
    setMuted(!muted);
    return muted;
  }

  function connectWithPan(node, panVal) {
    if (ctx.createStereoPanner) {
      var p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.85, Math.min(0.85, panVal || 0));
      node.connect(p);
      p.connect(masterGain);
    } else {
      node.connect(masterGain);
    }
  }

  function playLaugh(big) {
    var c = ensureContext();
    if (!c || muted) return;

    var variant = laughVariantIdx % 3;
    laughVariantIdx++;
    var now = c.currentTime + 0.02;
    var voices = big ? 12 : 7;
    var duration = big ? 2.2 : 1.35;

    for (var v = 0; v < voices; v++) {
      var start = now + Math.random() * (big ? 0.35 : 0.22);
      var syllables = (big ? 5 : 3) + Math.floor(Math.random() * 3);
      var pitchBase = (v % 2 === 0 ? 180 : 270) + variant * 25 + Math.random() * 85;
      var rate = 0.13 + Math.random() * 0.06;
      var pan = (v / (voices - 1) - 0.5) * 1.3;

      for (var s = 0; s < syllables; s++) {
        var t0 = start + s * rate;
        if (t0 > now + duration) break;

        // Glottal laugh pulse ("ha")
        var osc = c.createOscillator();
        osc.type = 'sawtooth';
        var freq = pitchBase * (1 - s * 0.045) * (0.94 + Math.random() * 0.12);
        osc.frequency.setValueAtTime(freq * 1.12, t0);
        osc.frequency.exponentialRampToValueAtTime(Math.max(80, freq * 0.85), t0 + rate * 0.75);

        var bpf = c.createBiquadFilter();
        bpf.type = 'bandpass';
        bpf.frequency.value = 650 + (v % 3) * 240 + variant * 80;
        bpf.Q.value = 3.2;

        var g = c.createGain();
        var peak = (big ? 0.065 : 0.05) * (1 - s / (syllables + 2));
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(peak, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + rate * 0.82);

        osc.connect(bpf);
        bpf.connect(g);
        connectWithPan(g, pan);

        osc.start(t0);
        osc.stop(t0 + rate * 0.85);

        // Breathy laugh air burst
        var nSrc = c.createBufferSource();
        nSrc.buffer = noiseBuffer;
        var nBpf = c.createBiquadFilter();
        nBpf.type = 'bandpass';
        nBpf.frequency.value = 1100 + Math.random() * 600;
        nBpf.Q.value = 2.0;

        var ng = c.createGain();
        ng.gain.setValueAtTime(0.0001, t0);
        ng.gain.linearRampToValueAtTime(peak * 0.55, t0 + 0.015);
        ng.gain.exponentialRampToValueAtTime(0.0001, t0 + rate * 0.7);

        nSrc.connect(nBpf);
        nBpf.connect(ng);
        connectWithPan(ng, pan);

        nSrc.start(t0, Math.random() * 1.0, rate * 0.75);
      }
    }
  }

  function playBoo() {
    var c = ensureContext();
    if (!c || muted) return;

    var now = c.currentTime + 0.02;
    var voices = 7;
    var dur = 1.45;

    for (var i = 0; i < voices; i++) {
      var t0 = now + Math.random() * 0.14;
      var base = 240 + (i % 3) * 45 + (Math.random() - 0.5) * 20;
      var osc = c.createOscillator();
      osc.type = i % 2 === 0 ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(base * 1.18, t0);
      osc.frequency.exponentialRampToValueAtTime(base * 0.72, t0 + dur * 0.9);

      // Formant filter for "ooooh" vowel (~400Hz)
      var f1 = c.createBiquadFilter();
      f1.type = 'bandpass';
      f1.frequency.setValueAtTime(460, t0);
      f1.frequency.linearRampToValueAtTime(310, t0 + dur);
      f1.Q.value = 4.0;

      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.09, t0 + 0.18);
      g.gain.setValueAtTime(0.08, t0 + dur * 0.65);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      osc.connect(f1);
      f1.connect(g);
      connectWithPan(g, (i / (voices - 1) - 0.5) * 1.2);

      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    }
  }

  function playApplause(long) {
    var c = ensureContext();
    if (!c || muted) return;

    var now = c.currentTime + 0.02;
    var dur = long ? 3.2 : 1.7;
    var claps = long ? 90 : 45;

    for (var i = 0; i < claps; i++) {
      var progress = i / claps;
      var t = now + progress * dur * 0.92 + Math.random() * 0.12;
      var env = Math.sin(Math.min(1, progress) * Math.PI);
      var amp = (0.045 + Math.random() * 0.055) * (0.35 + env * 0.75);

      var src = c.createBufferSource();
      src.buffer = noiseBuffer;

      var bpf = c.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.frequency.value = 950 + Math.random() * 1450;
      bpf.Q.value = 1.6 + Math.random() * 1.4;

      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055 + Math.random() * 0.03);

      src.connect(bpf);
      bpf.connect(g);
      connectWithPan(g, (Math.random() - 0.5) * 1.5);

      src.start(t, Math.random() * 1.5, 0.1);
    }
  }

  function playNeighbourGrumble(angerLevel) {
    var c = ensureContext();
    if (!c || muted) return;

    var level = Math.max(0, Math.min(3, angerLevel || 0));
    var now = c.currentTime + 0.01;
    var syllables = 3 + level * 2;
    var basePitch = 105 + level * 42;
    var vowels = [
      [420, 950],
      [620, 1220],
      [340, 820],
      [730, 1480],
      [500, 1100]
    ];

    var cursor = now;
    for (var i = 0; i < syllables; i++) {
      var sylDur = (level >= 2 ? 0.11 : 0.16) + Math.random() * 0.08;
      var gap = 0.025 + Math.random() * 0.035;
      var pitch = basePitch * (0.88 + Math.random() * 0.34);
      var vPair = vowels[Math.floor(Math.random() * vowels.length)];

      var osc = c.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(pitch, cursor);
      osc.frequency.linearRampToValueAtTime(
        pitch * (i === syllables - 1 && level >= 2 ? 1.35 : 0.82 + Math.random() * 0.35),
        cursor + sylDur
      );

      // Vibrato/roughness for gruff voice
      var lfo = c.createOscillator();
      var lfoGain = c.createGain();
      lfo.frequency.value = 18 + level * 8;
      lfoGain.gain.value = 8 + level * 6;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      var f1 = c.createBiquadFilter();
      f1.type = 'bandpass';
      f1.frequency.value = vPair[0] * (1 + level * 0.1);
      f1.Q.value = 4.2;

      var f2 = c.createBiquadFilter();
      f2.type = 'bandpass';
      f2.frequency.value = vPair[1] * (1 + level * 0.08);
      f2.Q.value = 5.0;

      var g = c.createGain();
      var vol = 0.14 + level * 0.035;
      g.gain.setValueAtTime(0.0001, cursor);
      g.gain.linearRampToValueAtTime(vol, cursor + 0.018);
      g.gain.setValueAtTime(vol * 0.85, cursor + sylDur * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, cursor + sylDur);

      osc.connect(f1);
      osc.connect(f2);
      f1.connect(g);
      f2.connect(g);
      g.connect(masterGain);

      osc.start(cursor);
      lfo.start(cursor);
      osc.stop(cursor + sylDur + 0.02);
      lfo.stop(cursor + sylDur + 0.02);

      cursor += sylDur + gap;
    }
  }

  function playFootstep(heavy) {
    var c = ensureContext();
    if (!c || muted) return;

    var now = c.currentTime;
    var osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavy ? 115 : 175, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 42 : 68, now + 0.075);

    var g = c.createGain();
    g.gain.setValueAtTime(heavy ? 0.12 : 0.055, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);

    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.09);

    // Subtle shoe scuff
    var nSrc = c.createBufferSource();
    nSrc.buffer = noiseBuffer;
    var lpf = c.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = heavy ? 550 : 900;
    var ng = c.createGain();
    ng.gain.setValueAtTime(heavy ? 0.035 : 0.018, now);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

    nSrc.connect(lpf);
    lpf.connect(ng);
    ng.connect(masterGain);
    nSrc.start(now, Math.random(), 0.05);
  }

  function playPickup() {
    var c = ensureContext();
    if (!c || muted) return;

    var now = c.currentTime;
    var notes = [523.25, 783.99]; // C5 -> G5
    for (var i = 0; i < notes.length; i++) {
      var t = now + i * 0.075;
      var osc = c.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(notes[i], t);

      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);

      osc.connect(g);
      g.connect(masterGain);
      osc.start(t);
      osc.stop(t + 0.2);
    }
  }

  function playArm() {
    var c = ensureContext();
    if (!c || muted) return;

    var now = c.currentTime;
    var notes = [392.0, 493.88, 659.25]; // G4 -> B4 -> E5 sneaky triad
    for (var i = 0; i < notes.length; i++) {
      var t = now + i * 0.07;
      var osc = c.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(notes[i], t);

      var lpf = c.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 1600;

      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);

      osc.connect(lpf);
      lpf.connect(g);
      g.connect(masterGain);
      osc.start(t);
      osc.stop(t + 0.16);
    }
  }

  function playHide(entering) {
    var c = ensureContext();
    if (!c || muted) return;

    var now = c.currentTime;
    var src = c.createBufferSource();
    src.buffer = noiseBuffer;
    var bpf = c.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(entering ? 800 : 400, now);
    bpf.frequency.exponentialRampToValueAtTime(entering ? 350 : 900, now + 0.16);
    bpf.Q.value = 2.0;

    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.1, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    src.connect(bpf);
    bpf.connect(g);
    g.connect(masterGain);
    src.start(now, Math.random(), 0.2);
  }

  function playSlip() {
    var c = ensureContext();
    if (!c || muted) return;

    var now = c.currentTime;
    // Slide whistle up
    var osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(380, now);
    osc.frequency.exponentialRampToValueAtTime(1480, now + 0.26);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.42);

    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);

    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.46);

    // Comic thud landing
    var tThud = now + 0.4;
    var thud = c.createOscillator();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(150, tThud);
    thud.frequency.exponentialRampToValueAtTime(42, tThud + 0.18);
    var tg = c.createGain();
    tg.gain.setValueAtTime(0.24, tThud);
    tg.gain.exponentialRampToValueAtTime(0.0001, tThud + 0.2);

    thud.connect(tg);
    tg.connect(masterGain);
    thud.start(tThud);
    thud.stop(tThud + 0.22);
  }

  function playBlocked() {
    var c = ensureContext();
    if (!c || muted) return;

    var now = c.currentTime;
    var freqs = [220, 175];
    for (var i = 0; i < freqs.length; i++) {
      var t = now + i * 0.1;
      var osc = c.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freqs[i], t);
      var g = c.createGain();
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(t);
      osc.stop(t + 0.12);
    }
  }

  function playJingle(mode) {
    var c = ensureContext();
    if (!c || muted) return;

    var now = c.currentTime + 0.03;
    var tempo = 0.155; // jaunty swing-like eighth note

    // Original sitcom melodies
    var lead;
    var bass;
    if (mode === 'lose') {
      // Comical descending trombone-ish sad sitcom sting
      lead = [
        { f: 349.23, d: 2 }, { f: 329.63, d: 2 }, { f: 311.13, d: 2 },
        { f: 293.66, d: 4 }, { f: 220.0, d: 3 }
      ];
      bass = [
        { f: 146.83, d: 4 }, { f: 130.81, d: 4 }, { f: 110.0, d: 5 }
      ];
    } else if (mode === 'win') {
      // Celebratory TV fanfare in G major
      lead = [
        { f: 392.0, d: 1 }, { f: 493.88, d: 1 }, { f: 587.33, d: 1.5 }, { f: 659.25, d: 0.5 },
        { f: 587.33, d: 1 }, { f: 659.25, d: 1 }, { f: 783.99, d: 3 },
        { f: 659.25, d: 1 }, { f: 783.99, d: 1 }, { f: 987.77, d: 3.5 }
      ];
      bass = [
        { f: 196.0, d: 2 }, { f: 146.83, d: 2 }, { f: 164.81, d: 2 },
        { f: 196.0, d: 3 }, { f: 146.83, d: 2 }, { f: 196.0, d: 3.5 }
      ];
    } else {
      // Jaunty original title theme in F major (cheeky apartment sitcom vibe)
      lead = [
        { f: 349.23, d: 1 }, { f: 440.0, d: 1 }, { f: 523.25, d: 1.5 }, { f: 587.33, d: 0.5 },
        { f: 523.25, d: 1 }, { f: 440.0, d: 1 }, { f: 392.0, d: 1.5 }, { f: 0, d: 0.5 },
        { f: 440.0, d: 1 }, { f: 466.16, d: 1 }, { f: 523.25, d: 1 }, { f: 659.25, d: 1 },
        { f: 698.46, d: 2.5 }
      ];
      bass = [
        { f: 174.61, d: 2 }, { f: 130.81, d: 2 }, { f: 146.83, d: 2 }, { f: 130.81, d: 2 },
        { f: 116.54, d: 2 }, { f: 130.81, d: 2 }, { f: 174.61, d: 2.5 }
      ];
    }

    var t = now;
    for (var i = 0; i < lead.length; i++) {
      var n = lead[i];
      var dur = n.d * tempo;
      if (n.f > 0) {
        var osc = c.createOscillator();
        osc.type = mode === 'lose' ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(n.f, t);
        if (mode === 'lose' && i === lead.length - 1) {
          osc.frequency.exponentialRampToValueAtTime(n.f * 0.88, t + dur);
        }

        var lpf = c.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.value = mode === 'lose' ? 950 : 2400;

        var g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.14, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.92);

        osc.connect(lpf);
        lpf.connect(g);
        g.connect(masterGain);
        osc.start(t);
        osc.stop(t + dur);
      }
      t += dur;
    }

    var tb = now;
    for (var j = 0; j < bass.length; j++) {
      var bn = bass[j];
      var bdur = bn.d * tempo;
      var bosc = c.createOscillator();
      bosc.type = 'sine';
      bosc.frequency.setValueAtTime(bn.f, tb);

      var bg = c.createGain();
      bg.gain.setValueAtTime(0.0001, tb);
      bg.gain.linearRampToValueAtTime(0.16, tb + 0.015);
      bg.gain.exponentialRampToValueAtTime(0.0001, tb + bdur * 0.88);

      bosc.connect(bg);
      bg.connect(masterGain);
      bosc.start(tb);
      bosc.stop(tb + bdur);
      tb += bdur;
    }

    // Light brushed snare clicks on title/win
    if (mode !== 'lose') {
      for (var k = 0; k < 12; k++) {
        var tk = now + k * tempo * 1.0;
        var ns = c.createBufferSource();
        ns.buffer = noiseBuffer;
        var hpf = c.createBiquadFilter();
        hpf.type = 'highpass';
        hpf.frequency.value = 3200;
        var ng = c.createGain();
        ng.gain.setValueAtTime(k % 2 === 1 ? 0.032 : 0.014, tk);
        ng.gain.exponentialRampToValueAtTime(0.0001, tk + 0.04);
        ns.connect(hpf);
        hpf.connect(ng);
        ng.connect(masterGain);
        ns.start(tk, Math.random(), 0.045);
      }
    }
  }

  function stopNoticeAlarm() {
    if (!activeAlarm) return;
    var alarm = activeAlarm;
    activeAlarm = null;
    try {
      if (ctx) {
        var now = ctx.currentTime;
        alarm.gain.gain.cancelScheduledValues(now);
        alarm.gain.gain.setTargetAtTime(0.0001, now, 0.02);
        alarm.osc.stop(now + 0.08);
        alarm.lfo.stop(now + 0.08);
      } else {
        alarm.osc.stop();
        alarm.lfo.stop();
      }
    } catch (err) {
      // Ignore already-stopped nodes
    }
  }

  function playNoticeAlarm(duration) {
    stopNoticeAlarm();
    var c = ensureContext();
    if (!c || muted) return;

    var dur = (typeof duration === 'number' && duration > 0) ? duration : 1.5;
    var now = c.currentTime + 0.01;

    var osc = c.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + dur);

    var lpf = c.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(1100, now);
    lpf.frequency.exponentialRampToValueAtTime(2600, now + dur);

    var envGain = c.createGain();
    envGain.gain.setValueAtTime(0.0001, now);
    envGain.gain.linearRampToValueAtTime(0.11, now + 0.05);
    envGain.gain.linearRampToValueAtTime(0.17, now + dur * 0.92);
    envGain.gain.exponentialRampToValueAtTime(0.0001, now + dur + 0.05);

    // Urgent pulsing tremolo that speeds up over the grace period
    var pulseGain = c.createGain();
    pulseGain.gain.value = 0.72;
    var lfo = c.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(6.5, now);
    lfo.frequency.linearRampToValueAtTime(14, now + dur);
    var lfoDepth = c.createGain();
    lfoDepth.gain.value = 0.28;
    lfo.connect(lfoDepth);
    lfoDepth.connect(pulseGain.gain);

    osc.connect(lpf);
    lpf.connect(pulseGain);
    pulseGain.connect(envGain);
    envGain.connect(masterGain);

    osc.start(now);
    lfo.start(now);
    osc.stop(now + dur + 0.06);
    lfo.stop(now + dur + 0.06);

    var handle = { osc: osc, lfo: lfo, gain: envGain };
    activeAlarm = handle;
    osc.onended = function () {
      if (activeAlarm === handle) activeAlarm = null;
    };
  }

  function playGasp() {
    var c = ensureContext();
    if (!c || muted) return;

    var now = c.currentTime + 0.01;
    var voices = 7;
    for (var i = 0; i < voices; i++) {
      var t0 = now + Math.random() * 0.07;
      var dur = 0.22 + Math.random() * 0.1;
      var pan = (i / (voices - 1) - 0.5) * 1.4;

      // Sharp crowd breath intake
      var nSrc = c.createBufferSource();
      nSrc.buffer = noiseBuffer;
      var bpf = c.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.frequency.setValueAtTime(950 + Math.random() * 300, t0);
      bpf.frequency.exponentialRampToValueAtTime(2200 + Math.random() * 500, t0 + dur);
      bpf.Q.value = 2.4;

      var ng = c.createGain();
      ng.gain.setValueAtTime(0.0001, t0);
      ng.gain.linearRampToValueAtTime(0.085, t0 + dur * 0.45);
      ng.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      nSrc.connect(bpf);
      bpf.connect(ng);
      connectWithPan(ng, pan);
      nSrc.start(t0, Math.random() * 1.2, dur + 0.02);

      // Brief startled vocal "oh!" undertone
      var osc = c.createOscillator();
      osc.type = 'triangle';
      var base = 300 + (i % 3) * 85 + Math.random() * 35;
      osc.frequency.setValueAtTime(base * 0.88, t0);
      osc.frequency.exponentialRampToValueAtTime(base * 1.24, t0 + dur * 0.7);
      var vg = c.createGain();
      vg.gain.setValueAtTime(0.0001, t0);
      vg.gain.linearRampToValueAtTime(0.032, t0 + 0.035);
      vg.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 0.85);
      osc.connect(vg);
      connectWithPan(vg, pan);
      osc.start(t0);
      osc.stop(t0 + dur);
    }
  }

  function playDoor(kind, type, pan) {
    if (muted) return;
    var c = ensureContext();
    if (!c) return;
    var padded = type === 'zhora_front';
    var creak = kind === 'open';
    var slam = kind === 'slam';
    var now = c.currentTime;
    var length = creak ? .24 : padded || slam ? .17 : .11;
    var osc = c.createOscillator();
    osc.type = creak ? 'triangle' : 'sine';
    var pitch = creak ? 240 : padded ? 82 : 125;
    osc.frequency.setValueAtTime(pitch, now);
    if (creak) osc.frequency.linearRampToValueAtTime(325, now + .07);
    osc.frequency.exponentialRampToValueAtTime(creak ? 157 : 44, now + length);
    var grain = c.createBufferSource();
    grain.buffer = noiseBuffer;
    var filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = creak ? 780 : padded ? 520 : 1640;
    filter.Q.value = creak ? 5 : 1.15;
    var texture = c.createGain();
    texture.gain.value = creak ? .37 : .7;
    var envelope = c.createGain();
    envelope.gain.setValueAtTime(.0001, now);
    envelope.gain.linearRampToValueAtTime(slam ? .28 : padded && !creak ? .17 : .095, now + (creak ? .043 : .009));
    envelope.gain.exponentialRampToValueAtTime(.0001, now + length);
    grain.connect(filter);
    filter.connect(texture);
    texture.connect(envelope);
    osc.connect(envelope);
    connectWithPan(envelope, pan);
    grain.start(now, Math.random(), length);
    osc.start(now);
    osc.stop(now + length);
  }

  root.GameAudio = {
    unlock: unlock,
    setMuted: setMuted,
    isMuted: isMuted,
    toggleMute: toggleMute,
    playLaugh: playLaugh,
    playBoo: playBoo,
    playGasp: playGasp,
    playNoticeAlarm: playNoticeAlarm,
    stopNoticeAlarm: stopNoticeAlarm,
    playApplause: playApplause,
    playNeighbourGrumble: playNeighbourGrumble,
    playFootstep: playFootstep,
    playDoor: playDoor,
    playPickup: playPickup,
    playArm: playArm,
    playHide: playHide,
    playSlip: playSlip,
    playBlocked: playBlocked,
    playJingle: playJingle
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
