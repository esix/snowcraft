import atlas from "./assets/players/atlas.json" with { type: "json" };

export const stageSize = { width: 592, height: 320 };
export const ground = { w: 600, h: 320, left: (stageSize.width - 600) / 2, top: 0 };
export const playerShadow = { w: 36, h: 21, ox: 6, oy: 17 };
export const selectionBounds = { w: 63, h: 28, ox: 33, oy: 8 };

// Intro scenes and player animations use poses from the same atlas.
function playerPoses(team) {
  const { width, height, poses } = atlas[team];
  const sheet = { width, height };
  return Object.fromEntries(Object.entries(poses).map(([name, pose]) => [
    name, { team, sheet, ...pose }
  ]));
}

export const redPoses = playerPoses("red");
export const greenPoses = playerPoses("green");

export const maxPower = 8;
export function powerBounds(power) {
  return { w: 9, h: 6 + power * 3, ox: -27, oy: 2 + power * 3 };
}

function impact(name, w, h, ox, oy) {
  const src = new URL(`./assets/sprites/${name}.png`, import.meta.url).href;
  return { src, w, h, ox, oy };
}

export const impactFrames = [
  impact("splat", 16, 7, 8, 3),
  impact("spray", 17, 13, 8, 6),
  impact("melt", 22, 16, 11, 8),
  impact("fade", 22, 16, 11, 8),
  impact("dissolve", 22, 16, 11, 8)
];

export const titles = {
  greeting: "Happy Holidays from Nicholson NY",
  intro: "Season’s Greetings",
  bonus: "Bonus Round"
};

function sound(name) {
  return new URL(`./assets/sounds/${name}.flac`, import.meta.url).href;
}

export const sounds = {
  birds: sound("birds"),
  laugh: sound("laugh"),
  scream: sound("scream"),
  roundWin: sound("round-win"),
  fullThrow: sound("throw-full"),
  throw: sound("throw"),
  kids: [sound("kids-a"), sound("kids-b"), sound("kids-c")],
  step: sound("step"),
  hit: sound("hit"),
  splat: sound("splat"),
  knockdown: sound("knockdown")
};
