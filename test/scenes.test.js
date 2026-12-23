import assert from "node:assert/strict";
import test from "node:test";
import { greenPoses, playerShadow, redPoses, sounds, stageSize } from "../src/data.js";
import { introPlayers, levels } from "../src/scenes.js";
import { playerLayout } from "../src/playerSprites.js";
import { SnowCraftGame } from "../src/game.js";
import { gameFrame } from "../src/view.js";

function defeat(game, team) {
  for (const player of game.players) {
    if (player.team === team) player.setState("defeated");
  }
}

function advance(game, ticks) {
  for (let i = 0; i < ticks; i++) game.tick();
}

function gameWithSound() {
  const active = new Set();
  const played = [];
  const game = new SnowCraftGame({
    play(src) { active.add(src); played.push(src); },
    isPlaying(src) { return active.has(src); }
  });
  return { game, active, played };
}

test("each intro reaches battle on time with the right number of players", () => {
  const game = new SnowCraftGame();
  game.sound.muted = true;
  const ticks = [253, 85, 85, 85, 85, 181];
  const opponents = [3, 5, 7, 9, 12, 12];
  assert.equal(levels.length, ticks.length);
  for (const [i, level] of levels.entries()) {
    game.startIntro(i + 1);
    advance(game, ticks[i] - 1);
    assert.equal(game.mode, "intro");
    game.tick();
    assert.equal(game.mode, "battle");
    assert.equal(game.level, level);
    assert.equal(game.players.filter(p => p.team === "green").length, opponents[i]);
    assert.equal(game.players.filter(p => p.team === "red").length, 3);
    assert.equal(new Set(game.players.map(p => p.id)).size, game.players.length);
  }
});

test("players move every tick in either direction while poses change every six ticks", () => {
  const game = new SnowCraftGame();
  game.sound.muted = true;
  game.startIntro(2);
  for (let tick = 0; tick < 60; tick++) {
    const frame = gameFrame(game);
    const green = frame.players.find(p => p.team === "green" && p.number === 3);
    const red = frame.players.find(p => p.team === "red" && p.number === 1);
    assert.equal(green.x, 56 + 2 * tick);
    assert.equal(red.x, 628 - 2 * tick);
    assert.ok(Math.abs(green.y - (-21 + 70 * tick / 60)) < 1e-9);
    const alternate = Math.floor(tick / 6) % 2;
    assert.equal(green.pose, alternate ? greenPoses.walkB : greenPoses.walkA);
    assert.equal(red.pose, alternate ? redPoses.walkB : redPoses.walkA);
    assert.ok(Math.abs(frame.titleOpacity - (1 - tick / 60)) < 1e-9);
    game.tick();
  }
});

test("everyone enters with an attached shadow and reaches their battle position", () => {
  const game = new SnowCraftGame();
  game.sound.muted = true;
  for (const [index, level] of levels.entries()) {
    game.startIntro(index + 1);
    let last;
    while (game.mode === "intro") {
      last = gameFrame(game).players;
      for (const player of last) {
        const { shadow, x, y } = playerLayout(player);
        assert.equal(shadow.x, x);
        assert.equal(shadow.y, y);
      }
      game.tick();
    }
    assert.equal(last.length, level.lineup.length);
    const positions = frame => frame.map(({ team, number, x, y }) => [team, number, x, y]);
    assert.deepEqual(positions(last), positions(gameFrame(game).players));
  }
});

test("all entrances start with both the player and shadow outside the field", () => {
  for (const level of levels) {
    for (const path of level.lineup) {
      const player = introPlayers(level, path.start).find(p => p.team === path.team && p.number === path.number);
      const { x, y, shadow } = playerLayout(player);
      for (const [point, bounds] of [[{ x, y }, player.pose], [shadow, playerShadow]]) {
        const left = point.x - bounds.ox;
        const top = point.y - bounds.oy;
        assert.ok(left + bounds.w <= 0 || left >= stageSize.width || top + bounds.h <= 0 || top >= stageSize.height);
      }
    }
  }
});

test("reserves enter from the field edges and the final wave stays staggered", () => {
  for (const level of levels.slice(1, 5)) {
    assert.equal(introPlayers(level, 65).length, 6);
    const arrival = introPlayers(level, 66);
    const halfway = introPlayers(level, 75);
    assert.equal(arrival.length, level.lineup.length);
    for (const [i, player] of level.lineup.entries()) {
      if (player.start !== 66) continue;
      const { x, y } = arrival[i];
      assert.ok(x < 0 || y < 0);
      assert.equal(halfway[i].x, (x + player.x) / 2);
      assert.equal(halfway[i].y, (y + player.y) / 2);
    }
  }
  const leader = tick => introPlayers(levels.at(-1), tick).find(p => p.team === "green" && p.number === 1);
  assert.equal(leader(59), undefined);
  assert.deepEqual([leader(60).x, leader(60).y], [380, -38]);
  assert.deepEqual([leader(105).x, leader(105).y], [425, 12]);
  assert.deepEqual([leader(150).x, leader(150).y], [470, 62]);
});

test("footsteps follow the original rhythm even when a frame is read repeatedly", () => {
  for (const [i, level] of levels.entries()) {
    const steps = [];
    const game = new SnowCraftGame({
      isPlaying() { return false; },
      play(src) {
        assert.equal(src, sounds.step);
        steps.push(game.timer);
      }
    });
    game.startIntro(i + 1);
    for (let tick = 0; tick < level.durationTicks; tick++) {
      gameFrame(game);
      gameFrame(game);
      game.tick();
    }
    const count = i === 0 ? 11 : i === 5 ? 13 : 0;
    assert.deepEqual(steps, Array.from({ length: count }, (_, n) => (i === 0 ? 6 : 0) + 12 * n));
  }
});

test("a win waits for the last opponent and the victory cue, independently of other effects", () => {
  const { game, active, played } = gameWithSound();
  game.startBattle();
  active.add(sounds.kids[2]);
  active.add(sounds.throw);
  defeat(game, "green");
  advance(game, 2);
  assert.equal(game.mode, "transition");
  assert.deepEqual(played, []);
  active.delete(sounds.kids[2]);
  game.tick();
  assert.deepEqual(played, [sounds.roundWin]);
  assert.equal(game.currentLevel, 2);
  assert.equal(gameFrame(game).title, "Level 2");
  advance(game, 90);
  assert.equal(gameFrame(game).titleOpacity, 1);
  active.delete(sounds.roundWin);
  advance(game, 6);
  assert.ok(gameFrame(game).titleOpacity > 0 && gameFrame(game).titleOpacity < 1);
  advance(game, 79);
  assert.equal(game.mode, "battle");
});

for (const previousLevel of [levels.length - 1, levels.length]) {
  test(`the first step of the final intro waits for the level ${previousLevel} victory sound`, () => {
    const { game, active, played } = gameWithSound();
    game.currentLevel = previousLevel;
    game.startBattle();
    defeat(game, "green");
    advance(game, 2);

    assert.equal(game.currentLevel, levels.length);
    const first = gameFrame(game).players;
    assert.ok(first.some(p => p.team === "red"));
    advance(game, 90);
    assert.equal(game.introTicks, 0);
    assert.deepEqual(gameFrame(game).players, first);
    assert.deepEqual(played, [sounds.roundWin]);

    active.delete(sounds.roundWin);
    advance(game, 6);
    assert.deepEqual(played, [sounds.roundWin, sounds.step]);
    assert.equal(game.introTicks, 6);
    assert.notDeepEqual(gameFrame(game).players, first);
  });
}

test("the two laughs follow the final scream without waiting for unrelated effects", () => {
  const { game, active, played } = gameWithSound();
  game.startBattle();
  active.add(sounds.scream);
  active.add(sounds.step);
  defeat(game, "red");
  advance(game, 3);
  assert.deepEqual(played, []);
  active.delete(sounds.scream);
  advance(game, 5);
  assert.deepEqual(played, [sounds.laugh]);
  active.delete(sounds.laugh);
  advance(game, 5);
  assert.deepEqual(played, [sounds.laugh, sounds.laugh]);
  assert.equal(game.mode, "transition");
  active.delete(sounds.laugh);
  game.tick();
  assert.equal(game.mode, "gameOver");
});

test("winning the last round repeats its intro", () => {
  const game = new SnowCraftGame();
  game.sound.muted = true;
  game.startIntro(levels.length);
  advance(game, 181);
  defeat(game, "green");
  advance(game, 2);
  assert.equal(game.mode, "intro");
  assert.equal(game.currentLevel, levels.length);
  assert.equal(game.players.length, 0);
});

test("after a loss the button fades in once and the stage stays idle until replay", t => {
  const game = new SnowCraftGame();
  game.sound.muted = true;
  game.startBattle();
  defeat(game, "red");
  game.tick();
  assert.equal(game.mode, "transition");
  const show = t.mock.method(game, "startGameOver");
  advance(game, 3);
  assert.equal(game.mode, "gameOver");
  for (const opacity of [0, 0.2, 0.4, 0.6, 0.8]) {
    assert.equal(gameFrame(game).replayOpacity, opacity);
    game.tick();
  }
  assert.equal(gameFrame(game).replayOpacity, 1);
  assert.equal(game.waitingForReplay, true);
  const stoppedAt = game.timer;
  advance(game, 120);
  assert.equal(game.timer, stoppedAt);
  assert.equal(show.mock.callCount(), 1);

  game.start();
  assert.equal(game.mode, "intro");
  assert.equal(game.waitingForReplay, false);
  assert.equal(game.currentLevel, 1);
  assert.equal(gameFrame(game).replayOpacity, 0);
  advance(game, 253);
  assert.equal(game.mode, "battle");
});

for (const level of [5, 6]) {
  test(`all surviving opponents celebrate on level ${level}, regardless of lineup order`, t => {
    const { game } = gameWithSound();
    game.currentLevel = level;
    game.startBattle();
    defeat(game, "red");
    const green = game.players.filter(p => p.team === "green");
    assert.equal(green.length, 12);
    game.players.reverse();
    for (const player of green) player.nextTick = 100;
    let roll = 0.88;
    t.mock.method(Math, "random", () => roll);
    advance(game, 3);
    assert.ok(green.every(p => p.state === "celebrating" && p.variation === 0.88));
    roll = 0.42;
    advance(game, 8);
    assert.ok(green.every(p => p.variation === 0.42));
  });
}
