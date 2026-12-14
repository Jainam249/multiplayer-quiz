// Synthetic Web Audio API generator for retro game sounds

const playTone = (frequency, type, duration, vol = 0.1) => {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    
    const context = new AudioContext();
    const oscillator = context.createOscillator();
    const gainNode = context.createGain();

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, context.currentTime);

    gainNode.gain.setValueAtTime(vol, context.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, context.currentTime + duration);

    oscillator.connect(gainNode);
    gainNode.connect(context.destination);

    oscillator.start();
    oscillator.stop(context.currentTime + duration);
  } catch (e) {
    console.warn('Audio play failed', e);
  }
};

export const playTick = () => {
  playTone(800, 'square', 0.05, 0.05);
};

export const playCorrect = () => {
  // Arpeggio up
  playTone(440, 'sine', 0.1, 0.1); // A4
  setTimeout(() => playTone(554.37, 'sine', 0.1, 0.1), 100); // C#5
  setTimeout(() => playTone(659.25, 'sine', 0.3, 0.15), 200); // E5
};

export const playWrong = () => {
  // Low buzz
  playTone(150, 'sawtooth', 0.4, 0.2);
  setTimeout(() => playTone(140, 'sawtooth', 0.4, 0.2), 150);
};

export const playScoreUp = () => {
  // Happy upward chirp
  playTone(600, 'triangle', 0.1, 0.1);
  setTimeout(() => playTone(800, 'triangle', 0.2, 0.1), 50);
};

export const playLevelUp = () => {
  playTone(440, 'square', 0.1, 0.1);
  setTimeout(() => playTone(554.37, 'square', 0.1, 0.1), 100);
  setTimeout(() => playTone(659.25, 'square', 0.1, 0.1), 200);
  setTimeout(() => playTone(880, 'square', 0.4, 0.15), 300);
};
