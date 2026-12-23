import {
  greenPoses, maxPower, playerShadow, powerBounds, redPoses, selectionBounds, stageSize
} from "./data.js";
import { snowSurface } from "./snowdrifts.js";

// Reserve the same space throughout a throw so charging never nudges a player.
const dragFrames = [redPoses.hover, redPoses.aim, redPoses.throw, selectionBounds, powerBounds(maxPower), playerShadow];
export const dragBounds = {
  left: Math.max(...dragFrames.map(m => m.ox)),
  top: Math.max(...dragFrames.map(m => m.oy)),
  right: stageSize.width - Math.max(...dragFrames.map(m => m.w - m.ox)),
  bottom: stageSize.height - Math.max(...dragFrames.map(m => m.h - m.oy))
};

const red = {
  resting: redPoses.rest,
  ready: redPoses.ready,
  selected: redPoses.hover,
  aiming: redPoses.aim,
  throwing: redPoses.throw,
  hit: [redPoses.hit, redPoses.recoil],
  dizzy: [redPoses.dizzyA, redPoses.dizzyB, redPoses.dizzyC],
  defeated: [redPoses.fallenA, redPoses.fallenB, redPoses.fallenC]
};
const green = {
  ready: greenPoses.ready,
  walking: [greenPoses.walkA, greenPoses.walkB],
  sidestepping: [greenPoses.sidestepA, greenPoses.sidestepB],
  windingUp: greenPoses.windup,
  aiming: greenPoses.aim,
  throwing: greenPoses.throw,
  hit: [greenPoses.hit, greenPoses.recoil],
  knockedDown: greenPoses.down,
  hurt: greenPoses.hurt,
  recovering: greenPoses.recover,
  celebrating: [greenPoses.cheerBoth, greenPoses.cheerLeft, greenPoses.cheerRight],
  defeated: [greenPoses.fallenA, greenPoses.fallenB, greenPoses.fallenC, greenPoses.fallenD]
};

export function poseFor({ team, state, stateTicks, variation }) {
  const poses = team === "red" ? red : green;
  const animation = poses[state];
  if (!Array.isArray(animation)) return animation;
  if (state === "defeated" || state === "celebrating") {
    return animation[Math.floor(variation * animation.length)];
  }
  if (state === "hit") return animation[Math.min(stateTicks, animation.length - 1)];
  return animation[stateTicks % animation.length];
}

// The ring and the raised throwing arm shouldn't enlarge the target.
const standing = new Set([redPoses.rest, redPoses.ready, redPoses.hover, redPoses.aim, redPoses.throw]);

export function spriteBounds(asset) {
  return standing.has(asset) ? redPoses.ready : asset;
}

// Clip each actor independently so two players can be on opposite sides of
// the same curved drift.
function snowClip(edge, bounds) {
  if (!edge) return undefined;
  const xPercent = x => (x + bounds.ox) / bounds.w * 100;
  const start = xPercent(edge[0][0]);
  const end = xPercent(edge.at(-1)[0]);
  // The selection ring extends outside the hero's hitbox.
  const left = Math.min(-100, start);
  const right = Math.max(200, end);
  const rim = edge.map(([x, y]) => `${xPercent(x)}% ${(y + bounds.oy) / bounds.h * 100}%`);
  return `polygon(${left}% -100%, ${left}% 200%, ${start}% 200%,
    ${rim.join(", ")}, ${end}% 200%, ${right}% 200%, ${right}% -100%)`;
}

export function playerLayout({ pose, x, y, fallen, hideShadow }) {
  const bounds = spriteBounds(pose);
  if (fallen) {
    // Fallen poses can extend farther sideways than standing poses.
    x = Math.max(pose.ox, Math.min(x, stageSize.width - pose.w + pose.ox));
    y = Math.max(pose.oy, Math.min(y, stageSize.height - pose.h + pose.oy));
  }
  const surface = snowSurface(x, y);
  const rise = surface?.rise ?? 0;
  return {
    x, y: y - rise, bounds, clipPath: snowClip(surface?.edge, bounds),
    shadow: fallen || hideShadow ? null : {
      x, y: y - rise,
      clipPath: snowClip(surface?.edge, playerShadow)
    }
  };
}
