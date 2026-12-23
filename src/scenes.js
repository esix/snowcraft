import { greenPoses, redPoses, titles } from "./data.js";

// All times are simulation ticks (60 per second). Only the walk cycle is discrete.
const STRIDE_TICKS = 6;
const walkPoses = {
  green: [greenPoses.walkA, greenPoses.walkB],
  red: [redPoses.walkA, redPoses.walkB]
};

const greenPaths = [
  { from: [56, -21], to: [176, 49] },
  { from: [-41, -21], to: [73, 46], early: true },
  { from: [-49, 38], to: [71, 108] }
];
const redPaths = [
  { from: [628, 272], to: [508, 192] },
  { from: [492, 355], to: [377, 268], early: true },
  { from: [604, 362], to: [484, 282] }
];

function starters(paths, start, finish, rest) {
  return paths.map(({ from, to, early }, i) => ({
    from, to, start, end: early ? finish - STRIDE_TICKS : finish, rest, foot: i % 2
  }));
}

// Two staggered rows enter from the top and left, then face the red team.
const finalWave = [
  { start: 60, end: 150, from: [380, -38], to: [470, 62], rest: greenPoses.walkA },
  { start: 54, end: 144, from: [320, -20], to: [410, 107], rest: greenPoses.cheerRight },
  { start: 48, end: 138, from: [260, -18], to: [350, 147], rest: greenPoses.cheerRight },
  { start: 42, end: 132, from: [200, -18], to: [290, 187], rest: greenPoses.cheerRight },
  { start: 36, end: 126, from: [140, -18], to: [230, 227], rest: greenPoses.cheerRight },
  { start: 30, end: 120, from: [80, -18], to: [170, 267], rest: greenPoses.cheerRight },
  { start: 0, end: 114, from: [-32, 67], to: [520, 67], rest: greenPoses.cheerLeft },
  { start: 6, end: 120, from: [-32, 107], to: [460, 107], rest: greenPoses.cheerLeft },
  { start: 12, end: 126, from: [-32, 147], to: [400, 147], rest: greenPoses.cheerLeft },
  { start: 18, end: 132, from: [-32, 187], to: [340, 187], rest: greenPoses.cheerLeft },
  { start: 24, end: 138, from: [-32, 227], to: [280, 227], rest: greenPoses.cheerLeft },
  { start: 30, end: 150, from: [-32, 267], to: [220, 267], rest: greenPoses.walkA }
];

// A path ends exactly where the same player starts the battle.
function lineup(greens, reds) {
  function teamPaths(team, paths) {
    return paths.map(({ to: [x, y], ...path }, i) => ({
      team, number: i + 1, x, y, ...path
    }));
  }
  return [...teamPaths("green", greens), ...teamPaths("red", reds)];
}

function round(title, reserves) {
  const reinforcements = reserves.map(([x, y]) => ({
    from: x < y ? [x - 36, y] : [x, y - 20], to: [x, y],
    start: 66, end: 84, rest: greenPoses.ready
  }));
  return {
    durationTicks: 85, title,
    titleOpacity: tick => Math.max(0, 1 - tick / 60),
    lineup: lineup(
      [...reinforcements, ...starters(greenPaths, 0, 60, greenPoses.windup)],
      starters(redPaths, 0, 60, redPoses.rest)
    )
  };
}

export const levels = [
  {
    durationTicks: 253, title: titles.intro,
    titleOpacity: tick => Math.max(0, Math.min(1, (tick - 54) / 84, (252 - tick) / 24)),
    footsteps: { first: 6, last: 126 },
    lineup: lineup(
      starters(greenPaths, 12, 138, greenPoses.windup),
      starters(redPaths, 12, 138, redPoses.rest)
    )
  },
  round("Level 2", [[-7, -34], [-9, 28]]),
  round("Level 3", [[53, -14], [-39, 48], [153, -14], [-49, 108]]),
  round("Level 4", [[68, -21], [-7, 33], [109, -21], [-8, 96], [36, -18], [-3, 172]]),
  round(titles.bonus, [
    [0, 106], [138, -21], [0, 53], [234, -6], [3, 183], [307, -11], [0, 240], [391, -6], [-2, 152]
  ]),
  {
    durationTicks: 181,
    footsteps: { first: 0, last: 144 },
    lineup: lineup(finalWave, starters(redPaths, 0, 60, redPoses.ready)),
    settleAt: { red: 96, green: 162 }
  }
];

export function hasFootstep({ footsteps }, tick) {
  if (!footsteps) return false;
  return tick >= footsteps.first && tick <= footsteps.last &&
    (tick - footsteps.first) % (2 * STRIDE_TICKS) === 0;
}

export function introPlayers(level, tick) {
  const players = [];
  for (const { team, number, x, y, from, start, end, rest, foot = 0 } of level.lineup) {
    if (tick < start) continue;
    const progress = Math.min(1, (tick - start) / (end - start));
    let pose = rest;
    if (tick < end) {
      const stride = Math.floor((tick - start) / STRIDE_TICKS);
      pose = walkPoses[team][(stride + foot) % 2];
    } else if (level.settleAt && tick >= level.settleAt[team]) {
      pose = team === "red" ? redPoses.rest : greenPoses.windup;
    }
    players.push({
      team, number, pose,
      x: from[0] + (x - from[0]) * progress,
      y: from[1] + (y - from[1]) * progress
    });
  }
  return players;
}
