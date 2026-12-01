// Tiny synthesised sounds: no audio files, just an oscillator and a gain
// envelope, started on the first user gesture. Silent when audio is off.
export function createAudio() {
  let context = null;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      return null;
    }
    return context;
  }

  /** A short blip: frequency slides from `from` to `to` over `seconds`. */
  function blip(from, to, seconds, volume, type) {
    const audio = ensure();
    if (!audio) return;
    try {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = type ?? 'sine';
      oscillator.frequency.setValueAtTime(from, audio.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(to, 1), audio.currentTime + seconds);
      gain.gain.setValueAtTime(volume, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + seconds);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start();
      oscillator.stop(audio.currentTime + seconds);
    } catch {
      // Audio is decoration: never let it break the game.
    }
  }

  return {
    unlock() {
      ensure();
    },
    chop() { blip(190, 90, 0.09, 0.16, 'triangle'); },
    pickup() { blip(520, 880, 0.12, 0.14, 'sine'); },
    eat() { blip(300, 520, 0.14, 0.14, 'sine'); },
    craft() { blip(240, 620, 0.22, 0.16, 'triangle'); },
    hurt() { blip(220, 60, 0.25, 0.22, 'sawtooth'); },
    dusk() { blip(160, 70, 0.7, 0.14, 'sine'); },
    dawn() { blip(330, 660, 0.5, 0.14, 'sine'); },
    win() {
      blip(392, 392, 0.16, 0.16, 'sine');
      setTimeout(() => blip(523, 523, 0.16, 0.16, 'sine'), 160);
      setTimeout(() => blip(659, 659, 0.3, 0.16, 'sine'), 320);
    },
    over() { blip(180, 40, 0.9, 0.18, 'sawtooth'); },
  };
}
