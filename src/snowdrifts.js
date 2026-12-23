import { ground } from "./data.js";

// Positions relative to the ground. Collision circles exclude shadows and open corners.
export const snowdrifts = [
  {
    id: "upper", team: "green", x: 136, y: 79, w: 87, h: 45,
    // Upper silhouette in local image coordinates, without the cast shadow.
    rim: [[0, 25], [3, 19], [10, 15], [16, 16], [29, 21], [37, 19],
          [38, 10], [39, 5], [44, 1], [53, 0], [63, 4], [73, 11], [78, 21]],
    circles: [[13, 25, 10], [33, 32, 11], [52, 24, 12], [59, 14, 12]]
  },
  {
    id: "lower", team: "red", x: 359, y: 188, w: 86, h: 48,
    rim: [[0, 28], [4, 18], [10, 12], [22, 8], [33, 2], [42, 0],
          [49, 1], [59, 4], [72, 10], [78, 15], [82, 23]],
    circles: [[18, 29, 13], [29, 19, 12], [45, 12, 11], [65, 16, 10]]
  }
];

// Only flight collisions ignore friendly cover. Feet, launch height and
// shadows always follow the full terrain.
export function snowHeight(x, y, ignoreTeam) {
  let remaining = 1;
  for (const drift of snowdrifts) {
    if (drift.team === ignoreTeam) continue;
    const localX = x - ground.left - drift.x;
    const localY = y - ground.top - drift.y;
    if (localX < -6 || localX > drift.w + 6 || localY < -6 || localY > drift.h + 10) continue;

    // The visible crest is above its footprint. A steeper rear slope lets
    // the player disappear behind the rim before climbing into view.
    for (const [cx, cy, radius] of drift.circles) {
      const dy = localY - (cy + 4);
      const distance = Math.hypot(localX - cx, dy < 0 ? dy * 1.55 : dy);
      const t = Math.max(0, 1 - distance / (radius + 6));
      remaining *= 1 - t * t * (3 - 2 * t);
    }
  }
  return 13 * (1 - remaining);
}

export function snowSurface(x, y) {
  for (const drift of snowdrifts) {
    const localX = x - ground.left - drift.x;
    const localY = y - ground.top - drift.y;
    // Include the selection ring, even when the feet are outside the drift.
    if (localX < -36 || localX > drift.w + 36 || localY < -20 || localY > drift.h + 10) continue;

    const rise = snowHeight(x, y);
    // At the rear the snow hides the player's boots. Let them emerge gradually
    // as they climb over the rim, instead of switching the entire sprite at once.
    const edge = drift.rim.map(([px, py]) => {
      const depth = localY - py;
      return [px - localX, rise - depth + 3 * Math.max(0, depth - 7)];
    });
    if (edge.some(([, dy]) => dy < 20)) return { rise, edge };
    if (rise > 0) return { rise, edge: null };
  }
  return null;
}

export function touchesSnowdrift(x, y, radius, ignoreTeam) {
  for (const drift of snowdrifts) {
    if (drift.team === ignoreTeam) continue;
    const localX = x - ground.left - drift.x;
    const localY = y - ground.top - drift.y;
    for (const [cx, cy, r] of drift.circles) {
      if ((localX - cx) ** 2 + (localY - cy) ** 2 <= (r + radius) ** 2) return true;
    }
  }
  return false;
}

// The ball can travel 20 pixels in one tick. Check the path in travel order,
// keeping the gap between samples smaller than the ball's radius.
export function snowdriftImpact(x, y, dx, dy, radius, ignoreTeam) {
  const steps = Math.ceil(Math.hypot(dx, dy) / radius);
  for (let i = 0; i <= steps; i++) {
    const px = x + dx * i / steps;
    const py = y + dy * i / steps;
    if (touchesSnowdrift(px, py, radius, ignoreTeam)) return { x: px, y: py };
  }
  return null;
}
