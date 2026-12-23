import assert from "node:assert/strict";
import test from "node:test";
import { greenPoses, impactFrames, playerShadow, powerBounds, redPoses, stageSize } from "../src/data.js";
import { dragPosition, SnowCraftGame } from "../src/game.js";
import { playerLayout, poseFor, spriteBounds } from "../src/playerSprites.js";
import { ballHitsPlayer, DIRECT_HEIGHT, Snowball } from "../src/snowballs.js";
import { snowSurface } from "../src/snowdrifts.js";
import { gameFrame, impactPose } from "../src/view.js";

function battle() {
  const game = new SnowCraftGame();
  game.sound.muted = true;
  game.startBattle();
  return game;
}

function roster(game) {
  return Object.fromEntries(game.players.map(player => [player.id, player]));
}

function rect({ w, h, ox, oy }, { x, y }) {
  return { left: x - ox, top: y - oy, right: x - ox + w, bottom: y - oy + h };
}

function checkVisible(bounds) {
  assert.ok(bounds.left >= 0 && bounds.right <= stageSize.width);
  assert.ok(bounds.top >= 0 && bounds.bottom <= stageSize.height);
}

test("players overlap by foot position even while dragging, with stable ties", () => {
  const game = battle();
  const { red2, red3, green1 } = roster(game);
  Object.assign(red2, { x: 260, y: 220 });
  Object.assign(red3, { x: 270, y: 211 });
  green1.y = 215;
  game.beginDrag(red3, 1, red3);
  const order = () => gameFrame(game).players.map(p => p.team + p.number)
    .filter(id => ["red2", "red3", "green1"].includes(id));
  assert.deepEqual(order(), ["red3", "green1", "red2"]);
  game.moveDrag(1, { x: 270, y: 220.5 });
  assert.deepEqual(order(), ["green1", "red2", "red3"]);
  game.moveDrag(1, { x: 270, y: 220 });
  assert.deepEqual(order(), ["green1", "red2", "red3"]);
  game.cancelDrag();
  assert.deepEqual(order(), ["green1", "red2", "red3"]);
});

test("both drifts hide the boots at the back and reveal them on the crest", () => {
  for (const [x, y] of [[191, 97], [400, 204]]) {
    const behind = snowSurface(x, y - 10);
    const crest = snowSurface(x, y);
    // The edge is relative to the raised feet, with the head about 28 px above.
    assert.ok(behind.edge.some(([dx, dy]) => Math.abs(dx) < 6 && dy < 0 && dy > -28));
    assert.ok(!crest.edge?.some(([dx, dy]) => Math.abs(dx) < 6 && dy < 6));
    assert.ok(crest.rise > 10);
    assert.equal(snowSurface(x, y + 45), null);
  }
});

test("crossing either drift raises and lowers the player without a sudden step", () => {
  for (const [x, y] of [[191, 97], [400, 204]]) {
    let previous = 0;
    for (let py = y - 30; py <= y + 45; py++) {
      const rise = snowSurface(x, py)?.rise ?? 0;
      assert.ok(Math.abs(rise - previous) < 2);
      previous = rise;
    }
    assert.equal(previous, 0);
  }
});

test("dragging keeps the grab offset and projects onto the nearest point on the diagonal", () => {
  const game = battle();
  const player = roster(game).red1;
  game.beginDrag(player, 1, { x: player.x - 4, y: player.y - 12 });
  game.moveDrag(1, { x: 396, y: 188 });
  assert.deepEqual([player.x, player.y], [400, 200]);
  game.moveDrag(1, { x: 136, y: 88 });
  assert.deepEqual([player.x, player.y], [200, 220]);
  assert.deepEqual(dragPosition(200, 220), { x: 200, y: 220 });
});

test("the diagonal ends where the full player and power meter fit", () => {
  assert.deepEqual(dragPosition(-500, 320), { x: 40, y: 300 });
  assert.deepEqual(dragPosition(1000, -500), { x: 556, y: 42 });
  assert.deepEqual(dragPosition(1000, 1000), { x: 556, y: 300 });
});

test("dragging beyond the screen never crops the player, shadow or power meter", () => {
  const game = battle();
  const { red1 } = roster(game);
  game.beginDrag(red1, 1, red1);
  for (let tick = 0; tick <= 40; tick++) {
    for (const x of [-100, 0, 120, 520, 592, 900]) {
      for (const y of [-100, 0, 130, 320, 500]) {
        game.moveDrag(1, { x, y });
        assert.ok(red1.x + 2 * red1.y >= 640);
        const hero = playerLayout({ ...red1, pose: poseFor(red1) });
        checkVisible(rect(hero.bounds, hero));
        checkVisible(rect(playerShadow, hero.shadow));
        if (game.power) checkVisible(rect(powerBounds(game.power), hero));
        assert.deepEqual([hero.shadow.x, hero.shadow.y], [hero.x, hero.y]);
      }
    }
    game.tick();
  }
  assert.equal(game.power, 8);
});

test("only the captured pointer can move or release the player, including a fast final move", () => {
  const game = battle();
  const { red1, red2 } = roster(game);
  const start = { ...red1 };
  assert.ok(game.beginDrag(red1, 7, start));
  assert.equal(game.beginDrag(red2, 8, red2), false);
  game.moveDrag(8, { x: 100, y: 100 });
  game.throwBall(8, { x: 200, y: 100 });
  game.cancelDrag(8);
  assert.equal(game.drag.pointerId, 7);
  assert.deepEqual([red1.x, red1.y], [start.x, start.y]);
  for (let i = 0; i < 40; i++) game.tick();
  game.throwBall(7, { x: 900, y: 900 });
  assert.equal(game.drag, null);
  const [ball] = game.snowballs;
  assert.equal(ball.power, 8);
  assert.equal(ball.phase, "queued");
  assert.deepEqual([ball.x, ball.y], [556, 300]);
  assert.equal(poseFor(red1), redPoses.throw);
  assert.equal(game.power, 0);
});

test("a cancelled drag leaves no shot and allows a new grab", () => {
  const game = battle();
  const { red1, red2 } = roster(game);
  game.beginDrag(red1, 1, red1);
  game.cancelDrag(1);
  game.throwBall(1, { x: 200, y: 200 });
  assert.equal(game.drag, null);
  assert.equal(game.hover, null);
  assert.equal(poseFor(red1), redPoses.ready);
  assert.equal(game.power, 0);
  assert.equal(game.snowballs.length, 0);
  assert.ok(game.beginDrag(red2, 2, red2));
});

test("two uncharged throws before the next tick create separate snowballs", () => {
  const game = battle();
  const { red1, red2 } = roster(game);
  for (const player of [red1, red2]) {
    game.beginDrag(player, 1, player);
    game.throwBall(1, player);
  }
  assert.deepEqual(game.snowballs.map(ball => ball.power), [0, 0]);
  game.tick();
  assert.deepEqual(game.snowballs.map(ball => ball.phase), ["flying", "flying"]);
  assert.deepEqual(game.snowballs.map(ball => ball.x), [red1.x, red2.x]);
});

test("more than ten throws per team can overlap and all effects expire", () => {
  const game = battle();
  const { red1, green1 } = roster(game);
  for (let i = 0; i < 12; i++) {
    game.launch(red1, 0);
    game.launch(green1, 0);
  }
  game.updateSnowballs();
  assert.equal(new Set(game.snowballs.map(b => b.id)).size, 24);
  for (let i = 0; i < 5; i++) game.updateSnowballs();
  assert.equal(game.snowballs.length, 0);
  assert.equal(game.effects.length, 24);
  for (let i = 0; i < 5; i++) game.updateSnowballs();
  assert.equal(game.effects.length, 0);
});

function incomingShot(game, target) {
  const ball = new Snowball(1, { team: "green", x: target.x - 20, y: target.y - 10 }, 3);
  ball.phase = "flying";
  game.snowballs.push(ball);
}

test("hover, windup and release keep the same player bounds", () => {
  const game = battle();
  const player = roster(game).red1;
  const measure = () => rect(spriteBounds(poseFor(player)), player);
  const bounds = measure();
  assert.equal(bounds.right - bounds.left, 26);
  assert.equal(bounds.bottom - bounds.top, 34);
  game.setHover(player);
  assert.deepEqual(measure(), bounds);
  game.beginDrag(player, 1, player);
  assert.deepEqual(measure(), bounds);
  game.throwBall(1, player);
  assert.deepEqual(measure(), bounds);
  game.setHover(null);
  assert.deepEqual(measure(), bounds);
});

test("a snowball crossing only the selection ring leaves the drag intact", () => {
  for (const height of [DIRECT_HEIGHT, 13]) {
    const game = battle();
    const player = roster(game).red1;
    game.beginDrag(player, 1, player);
    const ball = { x: player.x + 23, y: player.y + 2, height };
    assert.equal(ballHitsPlayer(ball, player), false);
    assert.equal(game.drag.player, player);
    ball.x = player.x;
    assert.equal(ballHitsPlayer(ball, player), true);
  }
});

test("opponents can throw and both teams' snowballs keep moving while charging", () => {
  const game = battle();
  const { green1, red1 } = roster(game);
  green1.setState("aiming");
  const ball = new Snowball(0, { team: "red", x: 500, y: 280 }, 5);
  ball.phase = "flying";
  game.snowballs.push(ball);
  game.beginDrag(red1, 1, red1);
  for (let i = 0; i < 5; i++) game.tick();
  assert.equal(poseFor(green1), greenPoses.throw);
  assert.equal(game.snowballs.find(b => b.thrower === green1).x, green1.x + 20);
  assert.equal(ball.x, 460);
  assert.equal(game.power, 1);
});

test("getting hit cancels the charge and releasing the pointer cannot undo the hit", () => {
  const game = battle();
  const { red1 } = roster(game);
  let releases = 0;
  game.beginDrag(red1, 1, red1, () => releases++);
  game.moveDrag(1, { x: 300, y: 210 });
  incomingShot(game, red1);
  game.tick();
  game.throwBall(1, { x: 560, y: 300 });
  assert.equal(releases, 1);
  assert.equal(game.drag, null);
  assert.equal(game.hover, null);
  assert.equal(poseFor(red1), redPoses.hit);
  assert.equal(game.power, 0);
  assert.equal(game.snowballs.length, 0);
  assert.equal(game.beginDrag(red1, 1, red1), false);
});

test("another player's hit and defeat leave the current charge intact", () => {
  const game = battle();
  const { red1, red2 } = roster(game);
  Object.assign(red2, { x: 340, y: 280, hits: 1 });
  game.beginDrag(red1, 1, red1);
  incomingShot(game, red2);
  game.tick();
  assert.equal(game.power, 0);
  for (let i = 0; i < 12; i++) game.tick();
  assert.equal(red2.state, "defeated");
  assert.equal(game.drag.player, red1);
  assert.equal(game.power, 2);
});

function rendered(game, player) {
  return gameFrame(game).players.find(p => p.team === player.team && p.number === player.number);
}

test("defeat picks one of the team's poses and keeps it on the field", t => {
  let roll;
  t.mock.method(Math, "random", () => roll);
  for (const [value, redPose, greenPose] of [
    [0, redPoses.fallenA, greenPoses.fallenA],
    [0.4, redPoses.fallenB, greenPoses.fallenB],
    [0.6, redPoses.fallenB, greenPoses.fallenC],
    [0.99, redPoses.fallenC, greenPoses.fallenD]
  ]) {
    roll = value;
    const game = battle();
    const { red3, green3 } = roster(game);
    Object.assign(red3, { x: 556, y: 300, hits: 1 });
    Object.assign(green3, { x: 40, y: 40, hits: 2 });
    red3.setState("hit");
    green3.setState("hit");
    for (let i = 0; i < 8; i++) game.tick();
    for (const [player, pose] of [[red3, redPose], [green3, greenPose]]) {
      const hero = rendered(game, player);
      assert.equal(hero.pose, pose);
      const layout = playerLayout(hero);
      assert.equal(layout.shadow, null);
      checkVisible(rect(layout.bounds, layout));
    }
    roll = value < 0.5 ? 0.99 : 0;
    for (let i = 0; i < 12; i++) game.tick();
    assert.equal(poseFor(red3), redPose);
    assert.equal(poseFor(green3), greenPose);
  }
});

test("fallen players keep their own identity, elevation and clipping on both drifts", () => {
  const game = battle();
  const { red1, green1 } = roster(game);
  for (const [player, x, y] of [[red1, 400, 204], [green1, 191, 97]]) {
    Object.assign(player, { x, y });
    const before = playerLayout(rendered(game, player));
    player.setState("defeated");
    const after = playerLayout(rendered(game, player));
    assert.ok(before.y < y);
    assert.equal(after.y, before.y);
    assert.equal(after.shadow, null);
    player.y -= 10;
    assert.match(playerLayout(rendered(game, player)).clipPath, /^polygon/);
  }
});

test("the lower drift protects the red player's starting position from a low shot", () => {
  const game = battle();
  const { red2 } = roster(game);
  incomingShot(game, red2);
  game.tick();
  assert.equal(impactPose(game.effects[0]), impactFrames[0]);
  assert.equal(poseFor(red2), redPoses.rest);
});

test("winning a round releases the player even with the pointer held", () => {
  const game = battle();
  const { red1 } = roster(game);
  game.beginDrag(red1, 1, red1);
  for (const player of game.players) if (player.team === "green") player.setState("defeated");
  game.tick();
  assert.equal(game.mode, "transition");
  assert.equal(game.drag, null);
  assert.equal(game.power, 0);
});

function traceShot(game, ball) {
  const frames = [];
  for (let i = 0; i < 30; i++) {
    game.timer += 3;
    game.updateSnowballs();
    const effect = game.effects.find(e => e.id === ball.id);
    const flying = game.snowballs.includes(ball);
    const { x, y } = effect ?? ball;
    frames.push({ x, y, height: ball.height, phase: flying ? ball.phase : null,
      impact: effect ? impactPose(effect) : null });
    if (!flying && !effect) break;
  }
  return frames;
}

function playShot(game, red, power, x, y) {
  const ball = new Snowball(game.nextBallId++, { team: red ? "red" : "green", x, y }, power);
  game.snowballs.push(ball);
  return traceShot(game, ball);
}

test("a short throw descends independently of the splash animation", () => {
  const frames = playShot(battle(), false, 1, 80, 44);
  assert.deepEqual(frames.filter(f => f.phase).map(f => f.height), [33, 33, 30, 25, 18, 9]);
  assert.deepEqual(frames.slice(6).map(f => f.impact), [...impactFrames, null]);
});

function greenThrow(game, player, power) {
  game.launch(player, power);
  assert.equal(poseFor(player), greenPoses.throw);
  return traceShot(game, game.snowballs.at(-1));
}

for (const { team, red, x, y, target, hit } of [
  { team: "red", red: true, x: 400, y: 204, target: "red1", hit: redPoses.hit },
  { team: "green", red: false, x: 191, y: 97, target: "green1", hit: greenPoses.hit }
]) {
  test(`${team} shots start at the rendered elevation and lose the extra height in flight`, () => {
    const game = battle();
    for (const power of [7, 8]) {
      for (const offset of [0, 4]) {
        const rise = snowSurface(x, y + offset).rise;
        const raised = playShot(game, red, power, x, y + offset);
        const flat = playShot(game, red, power, x, y - 32);
        const difference = i => raised[i].height - flat[i].height;
        assert.ok(Math.abs(difference(0) - rise) < 1e-8);
        assert.ok(difference(1) > 0 && difference(1) < rise);
        assert.ok(Math.abs(difference(8) - (power === 8 ? rise / 2 : 0)) < 1e-8);
        assert.equal(raised.at(-1).phase, null);
      }
    }
  });

  test(`a mid-flight lob can hit a raised ${team} player it would otherwise clear`, () => {
    const game = battle();
    const player = roster(game)[target];
    const ready = poseFor(player);
    const dx = red ? -160 : 160;
    for (const offset of [32, 4]) {
      Object.assign(player, { x, y: y + offset });
      playShot(game, !red, 8, x + dx, player.y + dx / 2);
      assert.equal(poseFor(player), offset === 32 ? ready : hit);
    }
  });
}

test("a ball underneath a raised player's boots or above their head misses even with screen overlap", () => {
  const game = battle();
  const players = roster(game);
  game.beginDrag(players.red1, 1, players.red1);
  game.moveDrag(1, { x: 400, y: 204 });
  const player = players.red1;
  assert.equal(ballHitsPlayer({ x: 400, y: 188, height: 5 }, player), false);
  assert.equal(ballHitsPlayer({ x: 400, y: 226, height: 50 }, player), false);
  assert.equal(game.drag.player, player);
  assert.equal(ballHitsPlayer({ x: 400, y: 204, height: 42 }, player), true);
});

for (const { team, red, from, target, to, hit, slope, short } of [
  { team: "red", red: true, from: [400, 234], target: "green1", to: [260, 164], hit: greenPoses.hit, slope: [400, 220], short: [480, 244] },
  { team: "green", red: false, from: [108, 108], target: "red1", to: [268, 188], hit: redPoses.hit, slope: [165, 115], short: [111, 57] }
]) {
  test(`a ${team} throw passes through friendly cover and can hit the opponent`, () => {
    const game = battle();
    const player = roster(game)[target];
    [player.x, player.y] = to;
    playShot(game, red, 5, ...from);
    assert.equal(poseFor(player), hit);
  });

  test(`short ${team} throws keep their full range on and across their own drift`, () => {
    const game = battle();
    for (const [power, [x, y]] of [[3, slope], [1, short]]) {
      const frames = playShot(game, red, power, x, y);
      const impact = frames.find(frame => frame.impact === impactFrames[0]);
      const distance = (red ? -1 : 1) * (power * 40 + 40);
      assert.deepEqual([impact.x, impact.y], [x + distance, y + distance / 2]);
    }
  });
}

test("two throws through green cover alone do not trigger a sidestep", () => {
  const game = battle();
  const { green1 } = roster(game);
  Object.assign(green1, { x: 108, y: 108 });
  for (let i = 0; i < 2; i++) {
    greenThrow(game, green1, 5);
    assert.equal(green1.driftHits, 0);
  }
});

test("a direct throw from the upper crest clears its own drift and can hit a distant opponent", () => {
  const game = battle();
  const players = roster(game);
  Object.assign(players.green1, { x: 165, y: 115 });
  Object.assign(players.red1, { x: 325, y: 195 });
  greenThrow(game, players.green1, 7);
  assert.equal(poseFor(players.red1), redPoses.hit);
  assert.equal(players.green1.driftHits, 0);
});

test("moving off the crest after release leaves the first shot high enough to clear the nearer player", () => {
  const game = battle();
  const players = roster(game);
  Object.assign(players.green1, { x: 300, y: 154 });
  Object.assign(players.green2, { x: 240, y: 124 });
  game.beginDrag(players.red1, 1, players.red1);
  game.timer += 35;
  game.throwBall(1, { x: 400, y: 204 });
  assert.ok(game.beginDrag(players.red1, 2, players.red1));
  game.moveDrag(2, { x: 500, y: 260 });
  for (let i = 0; i < 10; i++) {
    game.timer += 3;
    game.updateSnowballs();
  }
  assert.equal(poseFor(players.green1), greenPoses.ready);
  assert.equal(poseFor(players.green2), greenPoses.hit);
});

test("a descending lob lands on the snow before it could pass through the lower crest", () => {
  const game = battle();
  const frames = playShot(game, false, 8, 80, 44);
  const impact = frames.find(frame => frame.impact === impactFrames[0]);
  assert.ok(impact.x > 380 && impact.x < 400);
  const groundY = 44 + (impact.x - 80) / 2;
  const { rise } = snowSurface(impact.x, groundY);
  assert.ok(rise > 0);
  assert.equal(impact.y, groundY - rise);
});

test("two blocked throws only cause the affected thrower to sidestep", () => {
  const game = battle();
  const players = roster(game);
  Object.assign(players.green1, { x: 272, y: 177 });
  Object.assign(players.green2, { x: 95, y: 86 });
  greenThrow(game, players.green1, 6);
  greenThrow(game, players.green2, 7);
  assert.equal(players.green1.driftHits, 1);
  assert.equal(players.green2.driftHits, 1);
  greenThrow(game, players.green1, 7);
  assert.equal(players.green1.driftHits, 2);

  const tickGreen = () => {
    game.timer += 6;
    if (players.green1.advance(game.timer)) game.updateGreen(players.green1);
  };
  for (let i = 0; i < 6; i++) tickGreen();
  assert.equal(poseFor(players.green1), greenPoses.sidestepA);
  assert.equal(players.green1.driftHits, 0);
  const steps = players.green1.stepsLeft;
  for (let i = 0; i < steps; i++) {
    tickGreen();
    assert.ok(players.green1.x + 2 * players.green1.y <= 640);
  }
  assert.notEqual(players.green1.y - players.green1.x / 2, 177 - 272 / 2);
  assert.equal(poseFor(players.green1), greenPoses.ready);
  greenThrow(game, players.green1, 7);
  assert.equal(players.green1.driftHits, 0);
  assert.equal(players.green2.driftHits, 1);
});

test("a previous step just past the dividing line does not cut the sidestep short", () => {
  const game = battle();
  const player = roster(game).green1;
  Object.assign(player, { x: 274, y: 185 });
  player.driftHits = 2;
  if (player.advance(game.timer)) game.updateGreen(player);
  assert.equal(poseFor(player), greenPoses.sidestepA);
  const steps = player.stepsLeft;
  for (let i = 0; i < steps; i++) {
    game.timer += 6;
    if (player.advance(game.timer)) game.updateGreen(player);
    assert.ok(player.x + 2 * player.y <= 640);
    const { shadow } = playerLayout(rendered(game, player));
    assert.deepEqual([shadow.x, shadow.y], [player.x, player.y]);
  }
  assert.equal(poseFor(player), greenPoses.ready);
  assert.ok(Math.abs(player.y - 185) > 10);
});

test("a miss or a player hit breaks the streak of blocked throws", () => {
  const game = battle();
  const players = roster(game);
  Object.assign(players.green1, { x: 272, y: 177 });
  for (const player of game.players.filter(p => p.team === "red")) player.setState("defeated");
  greenThrow(game, players.green1, 6);
  assert.equal(players.green1.driftHits, 1);
  greenThrow(game, players.green1, 8);
  assert.equal(players.green1.driftHits, 0);
  greenThrow(game, players.green1, 6);
  Object.assign(players.red1, { x: 332, y: 207 });
  players.red1.setState("ready");
  greenThrow(game, players.green1, 6);
  assert.equal(poseFor(players.red1), redPoses.hit);
  assert.equal(players.green1.driftHits, 0);
});

for (const { drift, red, from, farther, target, behind, hit } of [
  { drift: "upper", red: true, from: [290, 183], farther: [350, 213], target: "green1", behind: [110, 93], hit: greenPoses.hit },
  { drift: "lower", red: false, from: [272, 177], farther: [212, 147], target: "red1", behind: [452, 267], hit: redPoses.hit }
]) {
  test(`${drift} drift stops ordinary shots but a fully charged shot clears it`, () => {
    const game = battle();
    const player = roster(game)[target];
    [player.x, player.y] = behind;
    const ready = poseFor(player);
    for (const power of [5, 6, 7]) {
      const frames = playShot(game, red, power, ...from);
      assert.equal(poseFor(player), ready);
      const impact = frames.find(f => f.impact === impactFrames[0]);
      assert.ok(impact);
      assert.ok(frames.some(f => f.impact === impactFrames[1]));
      const last = frames.at(-1);
      assert.equal(last.impact, null);
      assert.equal(last.phase, null);
      assert.deepEqual([frames.at(-2).x, frames.at(-2).y], [impact.x, impact.y]);
    }
    const high = playShot(game, red, 8, ...from);
    assert.ok(high.some(f => f.height > DIRECT_HEIGHT));
    assert.equal(poseFor(player), ready);
    assert.ok(high.some(f => f.phase === "flying" && (red ? f.x < behind[0] : f.x > behind[0])));
    playShot(game, red, 8, ...farther);
    assert.equal(poseFor(player), hit);
  });
}

for (const red of [true, false]) {
  const team = red ? "red" : "green";
  const from = red ? [468, 234] : [124, 62];
  const direction = red ? -1 : 1;
  const [first, second] = red ? ["green1", "green2"] : ["red1", "red2"];
  const hit = red ? greenPoses.hit : redPoses.hit;

  function placeTarget(game, id, distance) {
    const player = roster(game)[id];
    player.x = from[0] + direction * distance;
    player.y = from[1] + direction * distance / 2;
    return player;
  }

  test(`a fully charged ${team} throw hits at close range before rising overhead`, () => {
    const game = battle();
    const close = placeTarget(game, first, 40);
    const far = placeTarget(game, second, 280);
    const ready = poseFor(far);
    playShot(game, red, 8, ...from);
    assert.equal(poseFor(close), hit);
    assert.equal(poseFor(far), ready);
  });

  test(`a ${team} lob clears the middle player and hits the next on descent`, () => {
    const game = battle();
    const middle = placeTarget(game, first, 160);
    const far = placeTarget(game, second, 280);
    const ready = poseFor(middle);
    const frames = playShot(game, red, 8, ...from);
    assert.equal(poseFor(middle), ready);
    assert.equal(poseFor(far), hit);
    assert.ok(frames.some(f => f.x === middle.x && f.height > DIRECT_HEIGHT));
    assert.ok(frames.at(-1).height < DIRECT_HEIGHT);
  });

  test(`a lower-power ${team} throw still hits the middle player`, () => {
    const game = battle();
    const middle = placeTarget(game, first, 160);
    playShot(game, red, 7, ...from);
    assert.equal(poseFor(middle), hit);
  });
}

test("cover shields an active drag, but cannot stop a shot in a clear lane", () => {
  const game = battle();
  const players = roster(game);
  game.beginDrag(players.red1, 1, players.red1);
  game.moveDrag(1, { x: 452, y: 267 });
  playShot(game, false, 6, 272, 177);
  assert.equal(game.drag.player, players.red1);
  assert.equal(poseFor(players.red1), redPoses.aim);
  game.moveDrag(1, { x: 446, y: 205 });
  playShot(game, false, 6, 266, 115);
  assert.equal(game.drag, null);
  assert.equal(poseFor(players.red1), redPoses.hit);
});

test("a snowball hits a player in front of the drift before reaching cover", () => {
  const game = battle();
  const player = roster(game).red1;
  Object.assign(player, { x: 312, y: 197 });
  playShot(game, false, 6, 212, 147);
  assert.equal(poseFor(player), redPoses.hit);
});

test("a fresh snowball can hit cover during its descent after a previous high throw", () => {
  const game = battle();
  playShot(game, false, 8, 272, 177);
  const frames = playShot(game, false, 2, 272, 177);
  const impact = frames.findIndex(f => f.impact === impactFrames[0]);
  assert.ok(impact > 0);
  assert.ok(frames[impact - 1].phase === "falling");
  assert.ok(frames[impact].x < 392); // On open ground the shot would land at x = 392.
  assert.ok(frames.every(f => f.height <= DIRECT_HEIGHT));
});
