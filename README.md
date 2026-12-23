# SnowCraft

A browser remake of the 1998 Macromedia Director game, built with React and Vite.
Lead three red players through six rounds of snowball fights against the green team.

![A red player charges a throw as snowballs fly between the two snowdrifts](docs/gameplay.png)

## Run

Use Node.js 20.19 or later in the 20.x series, or Node.js 22.12 or newer.
From the project directory, install the locked dependencies and start Vite.

```bash
npm ci
npm start
```

Open <http://localhost:8766/> or the URL printed in the terminal if the port is busy.
For subsequent runs, use `npm start`.

Run `npm test` to check the game logic and `npm run build` to create a production
build in `dist/`.

## How to play

Press and hold a red player with a mouse, pen or finger. Drag to line up a throw
diagonally toward the upper left, then release. The power meter fills all eight
bars in about two-thirds of a second. Opponents keep playing while you aim, and
a hit cancels your throw.

- **Choose your range.** A full-power throw can hit a nearby opponent on the way
  up or a distant one on the way down. Release earlier for targets in the middle.
- **Use cover.** Your snowdrift blocks low incoming shots and lets your throws
  pass through. A full charge can clear the other team's cover.
- **Watch your height.** Climbing a snowdrift raises your throw, but it also puts
  you in reach of shots that would pass overhead on flat ground.

Each green player takes three hits to knock out. Each red player takes two.
Knock out the green team to advance. Winning the sixth round repeats it.
If you lose, select **Play Again** to restart from round one.

## Structure

React renders the field in `src/main.jsx`. The simulation in `src/game.js`
runs at 60 ticks per second on a 592 × 320 field. During a battle, the game
tracks players, snowballs and impact effects in separate arrays. Each release
creates a snowball. A hit removes it, and a landing leaves a short splash.

- `src/players.js` owns each player's position, state, timing and hitboxes.
  Players update every six ticks. A round ends when a team has no survivors.
- `src/snowballs.js` tracks flight, height, descent and collisions. Snowballs
  update every three ticks. Changing the artwork leaves trajectories unchanged.
- `src/scenes.js` defines each entrance path and its timing. Positions and title
  opacity update every tick. Walking poses change every six ticks, and each
  player's destination doubles as their starting position in battle.
- `src/view.js` prepares the frame for React and sorts players by foot position.
  `src/playerSprites.js` selects poses and places players and shadows on the
  terrain, including fallen poses on snowdrifts.

The animation loop pauses after **Play Again** fades in and resumes on replay.

## Artwork

Each team has a WebP atlas in `src/assets/players/`. In `atlas.json`, poses
are grouped by team and named by action. Coordinates use game units.
Player poses and snowballs are stored at 4× resolution and snowdrifts at 2×.
Each flying snowball uses the same two PNGs in `src/assets/snowball/` for the
ball and its shadow. Adjust `--snowball-size` and
`--snowball-shadow-size` on `#stage` in `src/style.css` to change their base
widths in game units. Snowballs grow as they rise. Shadows shrink and fade
with distance from the snow below. These effects leave trajectories and
collisions unchanged. The selection ring, arrows and power meter use CSS.

The intro and round titles are HTML text. Vite bundles artwork and sounds from `src/assets/`.
In `src/assets/sprites/`, `background.png` is the field background. The
`impactFrames` sequence in `src/data.js` plays `splat.png`, `spray.png`,
`melt.png`, `fade.png` and `dissolve.png` over a quarter of a second.

## Sound

Use the slider beside the instructions to adjust the game volume. Click the
speaker to mute or restore the previous volume. The browser remembers both
settings between visits when local storage is available.

Sound effects are stored as FLAC files in `src/assets/sounds/`. The Web Audio
mixer in `src/audio.js` decodes each clip on first use. Each play uses its own
source, so even two throws of the same strength can overlap. The team shares
one footstep rhythm, and the next level's walk starts after the victory sound.
