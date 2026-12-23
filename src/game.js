import { maxPower, sounds, stageSize } from "./data.js";
import { SoundMixer } from "./audio.js";
import { Player } from "./players.js";
import { dragBounds } from "./playerSprites.js";
import { BALL_RADIUS, BALL_STEP, DIRECT_HEIGHT, Snowball } from "./snowballs.js";
import { snowdriftImpact } from "./snowdrifts.js";
import { hasFootstep, levels } from "./scenes.js";

// Durations in player updates, independent of animation frame counts.
const HIT_DELAY = 2;
const DIZZY_DURATION = 75;
const DRIFT_HITS_BEFORE_MOVING = 2;
const BALL_INTERVAL = 3;
const IMPACT_TICKS = 15;
const REPLAY_FADE_TICKS = 5;

const pick = items => items[Math.floor(Math.random() * items.length)];
const boundaryX = y => (stageSize.height - y) * 2;
const { left, top, right, bottom } = dragBounds;
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));

export function dragPosition(x, y) {
  const cx = clamp(x, left, right);
  const cy = clamp(y, top, bottom);
  if (cx >= boundaryX(cy)) return { x: cx, y: cy };

  // Project the original target along (1, 2), then limit it to the visible diagonal.
  const shift = (boundaryX(y) - x) / 5;
  const px = clamp(x + shift, Math.max(left, boundaryX(bottom)), Math.min(right, boundaryX(top)));
  return { x: px, y: stageSize.height - px / 2 };
}

export class SnowCraftGame {
  constructor(sound = new SoundMixer()) {
    this.sound = sound;
    this.timer = 0;
    this.mode = "loading";
    this.currentLevel = 1;
    this.nextBallId = 1;
    this.clearField();
  }

  clearField() {
    this.players = [];
    this.snowballs = [];
    this.effects = [];
    this.transition = null;
    this.hover = null;
    this.drag = null;
  }

  get level() {
    return levels[this.currentLevel - 1];
  }

  start() {
    this.startIntro(1);
  }

  startIntro(levelNumber) {
    this.clearField();
    this.mode = "intro";
    this.currentLevel = levelNumber;
    this.introTicks = 0;
    this.waitingForVictory = levelNumber > 1 && this.sound.isPlaying(sounds.roundWin);
    if (!this.waitingForVictory && hasFootstep(this.level, 0)) this.sound.play(sounds.step);
  }

  tickIntro() {
    if (this.waitingForVictory) {
      if (this.sound.isPlaying(sounds.roundWin)) return;
      this.waitingForVictory = false;
      if (hasFootstep(this.level, 0)) this.sound.play(sounds.step);
    }
    this.introTicks++;
    if (this.introTicks >= this.level.durationTicks) this.startBattle();
    else if (hasFootstep(this.level, this.introTicks)) this.sound.play(sounds.step);
  }

  startGameOver() {
    this.clearField();
    this.mode = "gameOver";
    this.ticksLeft = REPLAY_FADE_TICKS;
  }

  get replayOpacity() {
    return (REPLAY_FADE_TICKS - this.ticksLeft) / REPLAY_FADE_TICKS;
  }

  get waitingForReplay() {
    return this.mode === "gameOver" && this.ticksLeft === 0;
  }

  startBattle() {
    this.clearField();
    this.mode = "battle";
    this.players = this.level.lineup.map(start => new Player(start));
    this.nextBallTick = this.timer + 1;
  }

  tick() {
    if (this.waitingForReplay) return;
    this.timer++;
    if (this.mode === "intro") this.tickIntro();
    else if (this.mode === "battle") this.tickBattle();
    else if (this.mode === "transition") this.tickTransition();
    else if (this.mode === "gameOver") this.ticksLeft--;
  }

  tickBattle() {
    for (const player of this.players) {
      if (!player.advance(this.timer)) continue;
      if (player.team === "green") this.updateGreen(player);
      else this.updateRed(player);
    }
    if (this.timer >= this.nextBallTick) {
      this.nextBallTick = this.timer + BALL_INTERVAL;
      this.updateSnowballs();
    }
    this.checkEnd();
  }

  updateGreen(player) {
    // A long throw can reach cover after the next windup has already started.
    if (player.driftHits >= DRIFT_HITS_BEFORE_MOVING &&
        ["ready", "windingUp", "aiming"].includes(player.state)) {
      player.driftHits = 0;
      this.changeThrowingLane(player);
      return;
    }

    switch (player.state) {
      case "ready": {
        const roll = Math.random();
        if (roll < 0.1) {
          player.stepsLeft = 1 + Math.floor(Math.random() * 99);
          player.setState("walking");
          player.dir = pick([{ x: -2, y: -1 }, { x: 2, y: 1 }]);
        } else if (roll < 0.2) {
          player.stepsLeft = 5;
          player.setState("sidestepping");
          player.dir = pick([{ x: -1, y: -2 }, { x: 1, y: 2 }]);
        } else if (roll < 0.4) {
          player.stepsLeft = 5;
          player.setState("windingUp");
        }
        break;
      }
      case "windingUp":
        if (player.stepsLeft === 0) {
          player.setState("aiming");
          player.stepsLeft = 6 + Math.floor(Math.random() * 10);
        }
        break;
      case "aiming":
        if (player.stepsLeft === 0) {
          player.stepsLeft = 5;
          this.launch(player, pick([5, 6, 7, maxPower]));
        }
        break;
      case "throwing":
        if (player.stepsLeft === 0) player.setState("ready");
        break;
      case "sidestepping":
      case "walking":
        if (player.x < 40) player.dir = { x: 4, y: 1 };
        if (player.y < 40) player.dir = { x: 1, y: 4 };
        player.x += player.dir.x;
        player.y += player.dir.y;
        if (player.x > boundaryX(player.y)) player.setState("windingUp");
        else if (player.stepsLeft === 0) player.setState(player.state === "sidestepping" ? "ready" : "windingUp");
        // The whole team walks in sync. Keep a single footstep rhythm.
        if (!this.sound.isPlaying(sounds.step)) this.sound.play(sounds.step);
        break;
      case "hit":
        if (player.stateTicks < HIT_DELAY) break;
        player.hits++;
        if (player.hits === 1) {
          player.stepsLeft = 10;
          player.setState("hurt");
        } else if (player.hits === 2) {
          this.sound.play(sounds.knockdown);
          player.stepsLeft = 25;
          player.setState("knockedDown");
        } else {
          this.sound.play(pick(sounds.kids));
          player.setState("defeated");
        }
        break;
      case "knockedDown":
        if (player.stepsLeft === 0) {
          player.setState("hurt");
          player.stepsLeft = 5;
        }
        break;
      case "hurt":
        if (player.stepsLeft === 0) {
          player.setState("recovering");
          player.stepsLeft = 5;
        }
        break;
      case "recovering":
        if (player.stepsLeft === 0) player.setState("ready");
        break;
    }
  }

  changeThrowingLane(player) {
    // A regular walking step can stop just beyond the line and end a sidestep early.
    player.x = Math.min(player.x, boundaryX(player.y));
    // Walk parallel to the dividing line so the distance to it stays constant.
    const steps = 22;
    const range = (maxPower - 1) * 2 * BALL_STEP;
    const directions = [{ x: 2, y: -1 }, { x: -2, y: 1 }].filter(dir =>
      player.x + dir.x * steps >= 40 && player.y + dir.y * steps >= 40
    );
    const clear = directions.find(dir => {
      const x = player.x + dir.x * steps;
      const y = player.y + dir.y * steps;
      return !snowdriftImpact(x, y - DIRECT_HEIGHT, range, range / 2, BALL_RADIUS, "green");
    });
    player.dir = clear ?? directions[0] ?? { x: 1, y: 2 };
    player.stepsLeft = steps;
    player.setState("sidestepping");
  }

  updateRed(player) {
    switch (player.state) {
      case "hit":
        if (player.stateTicks < HIT_DELAY || player.stepsLeft > 0) break;
        player.hits++;
        if (player.hits === 2) {
          player.setState("defeated");
          this.sound.play(sounds.scream);
        } else {
          this.sound.play(sounds.birds);
          player.setState("dizzy");
          player.stepsLeft = 3;
        }
        break;
      case "dizzy":
        if (player.stateTicks >= DIZZY_DURATION) player.setState("ready");
        break;
    }
  }

  launch(player, power) {
    player.setState("throwing");
    this.snowballs.push(new Snowball(this.nextBallId++, player, power));
  }

  updateSnowballs() {
    this.effects = this.effects.filter(effect => {
      if (effect.age === 0) this.sound.play(sounds.splat);
      effect.age += BALL_INTERVAL;
      return effect.age < effect.duration;
    });

    this.snowballs = this.snowballs.filter(ball => {
      if (ball.phase === "queued") {
        ball.phase = "flying";
        this.sound.play(ball.high ? sounds.fullThrow : sounds.throw);
        return true;
      }

      const impact = ball.advance(this.players);
      if (!impact) return true;
      const { thrower, id, x, y } = ball;
      if (thrower.team === "green") {
        thrower.driftHits = impact.blocked ? thrower.driftHits + 1 : 0;
      }
      if (impact.target) {
        if (this.hover === impact.target) this.cancelDrag();
        impact.target.setState("hit");
        this.sound.play(sounds.hit);
      } else {
        this.effects.push({ id, x, y: y - impact.elevation, age: 0, duration: IMPACT_TICKS });
      }
      return false;
    });
  }

  checkEnd() {
    const hasSurvivors = team => this.players.some(p => p.team === team && p.state !== "defeated");
    const lost = !hasSurvivors("red");
    if (!lost && hasSurvivors("green")) return;
    this.cancelDrag();
    this.mode = "transition";
    for (const player of this.players) {
      if (player.state !== "defeated") player.setState(lost ? "celebrating" : "resting");
    }
    if (lost) {
      this.snowballs = [];
      this.effects = [];
      this.transition = { kind: "lose", laughsPlayed: 0 };
    } else {
      this.transition = { kind: "win" };
    }
  }

  tickTransition() {
    const tr = this.transition;
    if (tr.kind === "win") {
      if (sounds.kids.some(src => this.sound.isPlaying(src))) return;
      this.sound.play(sounds.roundWin);
      this.startIntro(Math.min(this.currentLevel + 1, levels.length));
      return;
    }

    if (tr.laughsPlayed === 0) {
      if (this.sound.isPlaying(sounds.scream)) return;
      tr.startedAt = this.timer;
    } else if ((this.timer - tr.startedAt - 1) % 8 === 0) {
      for (const player of this.players) {
        if (player.state === "celebrating") player.variation = Math.random();
      }
    }
    if (tr.laughsPlayed > 0 && this.sound.isPlaying(sounds.laugh)) return;
    if (tr.laughsPlayed === 2) {
      this.startGameOver();
      return;
    }
    this.sound.play(sounds.laugh);
    tr.laughsPlayed++;
  }

  setHover(player) {
    if (this.mode !== "battle" || this.drag || this.hover === player) return;
    if (this.hover?.draggable) this.hover.setState("ready");
    this.hover = player?.draggable ? player : null;
    this.hover?.setState("selected");
  }

  beginDrag(player, pointerId, { x, y }, onCancel) {
    if (this.mode !== "battle" || this.drag || !player?.draggable || !this.players.includes(player)) return false;
    this.setHover(player);
    this.drag = {
      player, pointerId, onCancel, startedAt: this.timer,
      offsetX: x - player.x, offsetY: y - player.y
    };
    player.setState("aiming");
    this.moveDrag(pointerId, { x, y });
    return true;
  }

  moveDrag(pointerId, { x, y }) {
    const drag = this.drag;
    if (!drag || drag.pointerId !== pointerId) return;
    Object.assign(drag.player, dragPosition(x - drag.offsetX, y - drag.offsetY));
  }

  get power() {
    if (!this.drag) return 0;
    return Math.min(maxPower, Math.floor((this.timer - this.drag.startedAt) / 5));
  }

  throwBall(pointerId, point) {
    if (!this.drag || this.drag.pointerId !== pointerId) return;
    this.moveDrag(pointerId, point);
    this.launch(this.drag.player, this.power);
    this.drag = null;
  }

  cancelDrag(pointerId) {
    if (pointerId !== undefined && this.drag?.pointerId !== pointerId) return;
    const drag = this.drag;
    this.drag = null;
    this.setHover(null);
    drag?.onCancel?.();
  }
}
