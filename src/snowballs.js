import { maxPower } from "./data.js";
import { snowHeight, touchesSnowdrift } from "./snowdrifts.js";

export const BALL_STEP = 20;
export const BALL_RADIUS = 5;
export const DIRECT_HEIGHT = 33;
const RELEASE_HEIGHT = 13;
const MAX_LIFT = 36;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function ballHitsPlayer({ x, y, height }, player) {
  const rect = player.hitRect();
  if (!rect) return false;
  const dx = x - clamp(x, rect.left, rect.right);
  if (Math.abs(dx) > BALL_RADIUS) return false;

  // A projected overlap can still be below the boots or over the player's head.
  const aboveFeet = height - snowHeight(player.x, player.y);
  if (aboveFeet < -BALL_RADIUS || aboveFeet > player.y - rect.top + BALL_RADIUS) return false;
  const localY = y - aboveFeet;
  const dy = localY - clamp(localY, rect.top, rect.bottom);
  return dx * dx + dy * dy <= BALL_RADIUS * BALL_RADIUS;
}

export class Snowball {
  constructor(id, thrower, power) {
    this.id = id;
    this.thrower = thrower;
    this.team = thrower.team;
    this.x = thrower.x;
    this.y = thrower.y;
    this.launchRise = snowHeight(this.x, this.y);
    this.power = power;
    this.high = power === maxPower;
    this.range = Math.max(1, power * 2);
    this.remaining = this.range;
    this.phase = "queued";
    this.drop = 0;
    this.height = this.flightHeight(this.range);
  }

  flightHeight(remaining) {
    const t = remaining / this.range;
    if (this.high) return (RELEASE_HEIGHT + this.launchRise) * t + 4 * MAX_LIFT * t * (1 - t);
    // A direct throw from a drift levels out halfway to its usual range.
    return DIRECT_HEIGHT + this.launchRise * Math.max(0, 2 * t - 1);
  }

  fallHeight(step) {
    // The drop accelerates by two units per update.
    return Math.max(0, DIRECT_HEIGHT - step * (step + 2));
  }

  advance(players) {
    const falling = this.phase === "falling";
    const { x, y, height } = this;
    const dx = (this.team === "red" ? -1 : 1) * (falling ? BALL_STEP / 2 : BALL_STEP);
    const end = falling ? this.fallHeight(this.drop + 1) : this.flightHeight(this.remaining - 1);

    // Check collisions in travel order, at most one radius apart.
    const steps = Math.ceil(Math.hypot(dx, dx / 2 + height - end) / BALL_RADIUS);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.x = x + dx * t;
      this.y = y + dx / 2 * t;
      this.height = this.high ? this.flightHeight(this.remaining - t) : height + (end - height) * t;
      const surface = snowHeight(this.x, this.y, this.team);
      const landsOnSnow = surface > 0 && this.height - BALL_RADIUS <= surface;
      const hitsCover = !this.high && this.height - BALL_RADIUS <= DIRECT_HEIGHT &&
        touchesSnowdrift(this.x, this.y - this.height, BALL_RADIUS, this.team);
      if (landsOnSnow || hitsCover) {
        return { blocked: true, elevation: landsOnSnow ? surface : this.height };
      }
      if (i === 0) continue;
      for (const player of players) {
        if (player.team !== this.team && ballHitsPlayer(this, player)) return { target: player };
      }
    }

    if (falling) {
      this.drop++;
      if (this.height === 0) return { elevation: 0 };
    } else if (--this.remaining === 0) {
      if (this.high) return { elevation: 0 };
      this.phase = "falling";
      this.drop++;
      this.height = this.fallHeight(this.drop);
    }
  }
}
