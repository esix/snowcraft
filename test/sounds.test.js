import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import test from "node:test";
import { SoundMixer } from "../src/audio.js";
import { sounds } from "../src/data.js";
import { SnowCraftGame } from "../src/game.js";

test("the FLAC files match the game's sound list", () => {
  const clips = Object.values(sounds).flat().map(src => new URL(src).pathname.split("/").pop());
  const files = readdirSync(new URL("../src/assets/sounds/", import.meta.url)).filter(f => !f.startsWith("."));
  assert.deepEqual(files.sort(), clips.sort());
});

function setupAudio(t) {
  const sources = [];
  const request = t.mock.method(globalThis, "fetch", async src => ({
    ok: true, arrayBuffer: async () => src
  }));
  const original = globalThis.AudioContext;
  t.after(() => {
    if (original === undefined) delete globalThis.AudioContext;
    else globalThis.AudioContext = original;
  });
  globalThis.AudioContext = class {
    state = "running";
    createDynamicsCompressor() { return { threshold: {}, knee: {}, connect: node => node }; }
    createGain() { return { gain: {}, connect() {} }; }
    async decodeAudioData(src) { return { src }; }
    createBufferSource() {
      return {
        connect() {},
        start() { sources.push(this); },
        stop() { this.stopped = true; }
      };
    }
    async resume() { this.state = "running"; }
    async close() { this.state = "closed"; }
  };
  return { mixer: new SoundMixer(), sources, request };
}

test("overlapping effects share decoded clips but finish independently", async t => {
  const { mixer, sources, request } = setupAudio(t);
  const firstHit = mixer.play(sounds.hit);
  assert.ok(mixer.isPlaying(sounds.hit), "the cue is tracked during loading");
  await Promise.all([firstHit, mixer.play(sounds.throw), mixer.play(sounds.hit)]);
  assert.equal(request.mock.callCount(), 2);
  assert.equal(sources.length, 3);
  const [first, second] = sources.filter(s => s.buffer.src === sounds.hit);
  assert.notEqual(first, second);
  assert.equal(first.buffer, second.buffer);
  assert.ok(sources.every(s => !s.stopped));

  first.onended();
  assert.ok(mixer.isPlaying(sounds.hit));
  second.onended();
  assert.equal(mixer.isPlaying(sounds.hit), false);
  assert.ok(mixer.isPlaying(sounds.throw));
  await mixer.play(sounds.hit);
  assert.equal(request.mock.callCount(), 2);
});

test("a failed clip can retry without interrupting another sound", async t => {
  const { mixer, sources, request } = setupAudio(t);
  await mixer.play(sounds.fullThrow);
  request.mock.mockImplementationOnce(async () => ({ ok: false, status: 503 }));
  await mixer.play(sounds.roundWin);
  assert.equal(mixer.isPlaying(sounds.roundWin), false);
  assert.ok(mixer.isPlaying(sounds.fullThrow));
  await mixer.play(sounds.roundWin);
  assert.ok(mixer.isPlaying(sounds.roundWin));
  assert.equal(sources.length, 2);
});

test("stopping cancels all playback including pending loads", async t => {
  const { mixer, sources } = setupAudio(t);
  await Promise.all([mixer.play(sounds.hit), mixer.play(sounds.throw)]);
  const pending = mixer.play(sounds.laugh);
  mixer.stop();
  await pending;
  assert.equal(sources.length, 2);
  assert.ok(sources.every(s => s.stopped));
  assert.equal(mixer.isPlaying(sounds.laugh), false);
  await mixer.play(sounds.hit);
  sources[0].onended();
  assert.ok(mixer.isPlaying(sounds.hit));
});

test("autoplay restrictions never stall a round or queue missed sounds", async t => {
  const { mixer, sources } = setupAudio(t);
  mixer.init();
  mixer.context.state = "suspended";
  await mixer.play(sounds.roundWin);
  assert.equal(mixer.isPlaying(sounds.roundWin), false);
  mixer.unlock();
  await mixer.play(sounds.throw);
  assert.deepEqual(sources.map(s => s.buffer.src), [sounds.throw]);
});

test("footsteps and multiple splashes play through a throw in the same tick", async t => {
  const { mixer, sources } = setupAudio(t);
  const game = new SnowCraftGame(mixer);
  game.startBattle();
  for (const player of game.players.filter(p => p.team === "green")) player.setState("walking");
  game.effects.push({ id: 1, age: 0, duration: 15 }, { id: 2, age: 0, duration: 15 });
  await mixer.play(sounds.fullThrow);
  game.tick();
  await new Promise(resolve => setImmediate(resolve));
  const played = sources.map(s => s.buffer.src);
  assert.deepEqual(played.sort(), [sounds.fullThrow, sounds.step, sounds.splat, sounds.splat].sort());
  assert.ok(sources.every(s => !s.stopped));
});
