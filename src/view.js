import { impactFrames, titles } from "./data.js";
import { poseFor } from "./playerSprites.js";
import { introPlayers } from "./scenes.js";

export function impactPose({ age, duration }) {
  return impactFrames[Math.floor(age / duration * impactFrames.length)];
}

// Only copy the values React needs. A later simulation tick can't mutate a frame.
export function gameFrame(game) {
  const { mode, transition, drag, hover } = game;
  const intro = mode === "intro" ? game.level : null;
  const elapsed = transition?.startedAt == null ? 0 : game.timer - transition.startedAt;
  const greetingOpacity = mode === "gameOver" ? 1 : Math.min(1, elapsed / 400);
  const players = intro ? introPlayers(intro, game.introTicks) : game.players.map(player => ({
    team: player.team, number: player.number, pose: poseFor(player),
    x: player.x, y: player.y, fallen: player.state === "defeated",
    hideShadow: player.state === "knockedDown",
    playable: mode === "battle" && player.draggable,
    active: player === hover,
    power: player === drag?.player ? game.power : 0
  }));
  // DOM order breaks ties within each layer. Keep the lineup order at equal depth.
  players.sort((a, b) => a.y - b.y);

  return {
    mode, players, dragging: Boolean(drag),
    title: intro ? intro.title : titles.greeting,
    titleOpacity: intro ? (intro.titleOpacity?.(game.introTicks) ?? 0) : greetingOpacity,
    shadowOpacity: Math.max(0, 1 - elapsed / 160),
    replayOpacity: mode === "gameOver" ? game.replayOpacity : 0,
    snowballs: game.snowballs.filter(ball => ball.phase !== "queued")
      .map(({ id, x, y, height }) => ({ id, x, y, altitude: height })),
    effects: game.effects.map(effect => ({
      id: effect.id, x: effect.x, y: effect.y, pose: impactPose(effect)
    }))
  };
}
