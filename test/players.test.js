import assert from "node:assert/strict";
import test from "node:test";
import { greenPoses, redPoses } from "../src/data.js";
import { SnowCraftGame } from "../src/game.js";
import { poseFor } from "../src/playerSprites.js";
import { ballHitsPlayer } from "../src/snowballs.js";
import { gameFrame } from "../src/view.js";

function battle() {
  const game = new SnowCraftGame();
  game.sound.muted = true;
  game.startBattle();
  return game;
}

function update(game, player) {
  game.timer += 6;
  assert.ok(player.advance(game.timer));
  if (player.team === "red") game.updateRed(player);
  else game.updateGreen(player);
}

test("dragging, hit detection and recovery ignore a substituted red pose", () => {
  const game = battle();
  const player = game.players.find(p => p.team === "red");
  const view = gameFrame(game).players.find(p => p.team === player.team && p.number === player.number);
  view.pose = redPoses.fallenA;
  assert.equal(player.draggable, true);
  assert.ok(game.beginDrag(player, 1, player));
  assert.equal(player.state, "aiming");

  view.pose = null;
  assert.ok(ballHitsPlayer({ x: player.x, y: player.y, height: 16 }, player));
  const opponent = game.players.find(p => p.team === "green");
  Object.assign(opponent, { x: player.x - 20, y: player.y - 10 });
  game.launch(opponent, 4);
  game.updateSnowballs();
  game.updateSnowballs();
  assert.equal(game.drag, null);
  assert.equal(player.state, "hit");

  view.pose = redPoses.ready;
  assert.equal(player.draggable, false);
  update(game, player);
  assert.equal(poseFor(player), redPoses.recoil);
  update(game, player);
  assert.equal(player.state, "dizzy");
  assert.equal(player.hits, 1);
  for (let i = 0; i < 74; i++) update(game, player);
  assert.equal(player.state, "dizzy");
  update(game, player);
  assert.equal(player.state, "ready");
  assert.ok(player.draggable);
});

test("a green player walks, winds up and throws independently of the rendered frame", () => {
  const game = battle();
  const player = game.players.find(p => p.team === "green");
  const { x, y } = player;
  player.setState("walking");
  player.dir = { x: 2, y: 1 };
  player.stepsLeft = 3;
  const view = gameFrame(game).players.find(p => p.team === player.team && p.number === player.number);
  view.pose = greenPoses.down;

  update(game, player);
  assert.equal(poseFor(player), greenPoses.walkB);
  update(game, player);
  assert.equal(poseFor(player), greenPoses.walkA);
  update(game, player);
  assert.deepEqual([player.x, player.y], [x + 6, y + 3]);
  assert.deepEqual([view.x, view.y], [x, y]);
  assert.equal(player.state, "windingUp");
  update(game, player);
  assert.equal(player.state, "aiming");
  const wait = player.stepsLeft;
  for (let i = 0; i < wait; i++) update(game, player);
  assert.equal(player.state, "throwing");
  const [ball] = game.snowballs;
  assert.equal(ball.thrower, player);
  assert.deepEqual([ball.x, ball.y], [player.x, player.y]);
});

test("a green player's state determines when it can be hit again", () => {
  const game = battle();
  const player = game.players.find(p => p.team === "green");
  const ball = { x: player.x, y: player.y, height: 12 };
  player.hits = 1;
  assert.equal(ballHitsPlayer(ball, player), true);
  player.setState("hit");
  update(game, player);
  update(game, player);
  assert.equal(player.state, "knockedDown");
  assert.equal(player.hits, 2);
  assert.equal(ballHitsPlayer(ball, player), false);
  for (let i = 0; i < 25; i++) update(game, player);
  assert.equal(player.state, "hurt");
  assert.equal(ballHitsPlayer(ball, player), true);
});
