import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { sound } from '../src/audio.js';

function createFakeAudioContext() {
  let now = 0;
  const created = { oscillators: 0, buffers: 0, resumed: false };
  const makeNode = () => ({
    connect() {
      return this;
    },
    start() {},
    stop() {},
    frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, value: 0 },
    gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, value: 0 },
    Q: { value: 1 },
    type: '',
    buffer: null,
  });

  return {
    created,
    sampleRate: 44100,
    state: 'suspended',
    get currentTime() {
      return now;
    },
    advance(sec) {
      now += sec;
    },
    resume() {
      this.state = 'running';
      created.resumed = true;
      return Promise.resolve();
    },
    createBuffer(_ch, len) {
      created.buffers++;
      return { getChannelData: () => new Float32Array(len) };
    },
    createBufferSource() {
      return makeNode();
    },
    createOscillator() {
      created.oscillators++;
      return makeNode();
    },
    createGain() {
      return makeNode();
    },
    createBiquadFilter() {
      return makeNode();
    },
  };
}

describe('audio: SoundEngine', () => {
  it('handles unlock, mute toggle, and all synthesized SFX cleanly', () => {
    const fakeCtx = createFakeAudioContext();
    globalThis.window = { AudioContext: function () { return fakeCtx; } };

    // Safe no-op before context exists
    sound.ctx = null;
    sound.muted = false;
    sound.playStep();
    sound.playAnchorLock();

    sound.unlock();
    assert.equal(fakeCtx.created.resumed, true);

    sound.playStep(false);
    sound.playStep(true); // debounced
    fakeCtx.advance(0.5);
    sound.playStep(true);

    sound.playAnchorLock();
    sound.playAnchorUnlock();
    sound.playPickup();
    sound.playPlace(420);
    sound.playRotate();
    sound.playError();
    sound.playWarning(0.8);
    sound.playWarning(0.95); // debounced
    fakeCtx.advance(0.7);
    sound.playWarning(0.95);
    sound.playTopple();
    sound.playVictory();
    sound.playSlipScreech();
    sound.playPinPopOut();

    assert.ok(fakeCtx.created.oscillators > 10);
    assert.ok(fakeCtx.created.buffers >= 4);

    // Mute suppresses synthesis
    const before = fakeCtx.created.oscillators;
    assert.equal(sound.toggleMute(), true);
    sound.playPickup();
    sound.playTopple();
    assert.equal(fakeCtx.created.oscillators, before);
    assert.equal(sound.toggleMute(), false);
  });
});
