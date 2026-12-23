// One player update is six simulation ticks. Animation speed never sets the
// duration of an action.
const PLAYER_INTERVAL = 6;
const draggableStates = new Set(["resting", "ready", "selected", "aiming", "throwing"]);

// Distances from the player's feet to each edge of the target in game units.
// The throwing arm and selection ring stay outside the red player's target.
function body(left, top, right, bottom) {
  return { left, top, right, bottom };
}

const standing = body(15, 28, 11, 6);
const redTargets = {
  resting: standing,
  ready: standing,
  selected: standing,
  aiming: standing,
  throwing: standing,
  hit: body(15, 26, 31, 7),
  dizzy: [body(21, 37, 14, 6), body(22, 38, 14, 6), body(21, 34, 14, 6)]
};
const greenTargets = {
  ready: body(11, 29, 14, 7),
  walking: [body(13, 29, 17, 7), body(11, 28, 16, 6)],
  sidestepping: [body(13, 29, 19, 7), body(12, 29, 18, 7)],
  windingUp: body(7, 23, 17, 8),
  aiming: body(22, 26, 12, 9),
  throwing: body(8, 26, 16, 8),
  hit: body(13, 28, 12, 7),
  hurt: body(12, 28, 17, 7),
  recovering: body(12, 28, 17, 7)
};

export class Player {
  constructor({ team, number, x, y }) {
    this.team = team;
    this.number = number;
    this.x = x;
    this.y = y;
    this.nextTick = 0;
    this.hits = 0;
    this.stepsLeft = 0;
    this.driftHits = 0;
    this.dir = { x: 0, y: 0 };
    this.setState(team === "red" ? "resting" : "ready");
  }

  setState(state) {
    this.state = state;
    this.stateTicks = 0;
    this.variation = state === "defeated" ? Math.random() : 0;
  }

  advance(timer) {
    if (this.state === "defeated" || timer < this.nextTick) return false;
    this.nextTick = timer + PLAYER_INTERVAL;
    this.stateTicks++;
    if (this.stepsLeft > 0) this.stepsLeft--;
    return true;
  }

  get id() {
    return this.team + this.number;
  }

  get draggable() {
    return this.team === "red" && draggableStates.has(this.state);
  }

  hitRect() {
    const { x, y } = this;
    // Fallen, knocked-down and celebrating players have no target.
    const targets = this.team === "red" ? redTargets : greenTargets;
    const shape = targets[this.state];
    if (!shape) return null;
    const box = Array.isArray(shape) ? shape[this.stateTicks % shape.length] : shape;
    return {
      left: x - box.left, top: y - box.top,
      right: x + box.right, bottom: y + box.bottom
    };
  }
}
