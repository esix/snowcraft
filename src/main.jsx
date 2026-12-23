import { memo, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { ground, impactFrames, playerShadow, powerBounds, selectionBounds, stageSize, titles } from "./data.js";
import { SnowCraftGame } from "./game.js";
import { playerLayout } from "./playerSprites.js";
import { gameFrame } from "./view.js";
import { VolumeControls, restoreVolume } from "./VolumeControls.jsx";
import { snowdrifts, snowHeight } from "./snowdrifts.js";
import red from "./assets/players/red.webp";
import green from "./assets/players/green.webp";
import shadow from "./assets/players/shadow.png?no-inline";
import snowball from "./assets/snowball/ball.png";
import ballShadow from "./assets/snowball/shadow.png";
import background from "./assets/sprites/background.png";
import upperDrift from "./assets/snowdrifts/snowdrift-upper.png?no-inline";
import lowerDrift from "./assets/snowdrifts/snowdrift-lower.png?no-inline";
import "./style.css";

const { width, height } = stageSize;
const teams = { red, green };
const driftImages = { upper: upperDrift, lower: lowerDrift };
const preloadImages = [
  ...impactFrames.map(frame => frame.src),
  background, red, green, shadow, snowball, ballShadow, upperDrift, lowerDrift
];

function layerStyle(layer, bounds) {
  return {
    left: `${(bounds.ox - layer.ox) / bounds.w * 100}%`,
    top: `${(bounds.oy - layer.oy) / bounds.h * 100}%`,
    width: `${layer.w / bounds.w * 100}%`,
    height: `${layer.h / bounds.h * 100}%`
  };
}

function spriteStyle({ w, h, ox, oy }, x, y) {
  return {
    left: `${(x - ox) / width * 100}%`,
    top: `${(y - oy) / height * 100}%`,
    width: `${w / width * 100}%`,
    height: `${h / height * 100}%`
  };
}

function PowerMeter({ power, x, y }) {
  const size = powerBounds(power);
  return (
    <div className="power" style={{ ...spriteStyle(size, x, y), "--unit": `${100 / size.h}%` }}>
      {Array.from({ length: power }, (_, i) => <span key={i} />)}
    </div>
  );
}

const Hero = memo(function Hero(props) {
  const { team, number, pose, playable, active, power, fallen, shadowOpacity } = props;
  const { x, y, bounds, clipPath, shadow: shade } = playerLayout(props);
  const { sheet, w, h } = pose;
  return (
    <>
      {shade && <img className="player-shadow" src={shadow} alt="" draggable={false} style={{
        ...spriteStyle(playerShadow, shade.x, shade.y), clipPath: shade.clipPath, opacity: shadowOpacity
      }} />}
      <div className={`hero hero--${team}${fallen ? " hero--fallen" : ""}`}
           data-player={playable ? team + number : undefined} role="img" aria-label={`${team} player ${number}`}
           style={{ ...spriteStyle(bounds, x, y), clipPath, opacity: fallen ? shadowOpacity : 1 }}>
        {active && (
          <span className="selection" aria-hidden="true" style={layerStyle(selectionBounds, bounds)}>
            <span className="arrow-left" />
            <span className="arrow-right" />
            <span className="arrow-down" />
          </span>
        )}
        <span className="pose" style={{
          ...layerStyle(pose, bounds),
          backgroundImage: `url("${teams[team]}")`,
          backgroundSize: `${sheet.width / w * 100}% ${sheet.height / h * 100}%`,
          backgroundPosition: `${pose.x / (sheet.width - w) * 100}% ${pose.y / (sheet.height - h) * 100}%`
        }} />
      </div>
      {power > 0 && <PowerMeter power={power} x={x} y={y} />}
    </>
  );
});

const Ground = memo(function Ground() {
  const style = {
    left: `${ground.left / width * 100}%`, top: `${ground.top / height * 100}%`,
    width: `${ground.w / width * 100}%`, height: `${ground.h / height * 100}%`
  };
  return (
    <div className="ground" style={{ ...style, backgroundImage: `url("${background}")` }}>
      {snowdrifts.map(({ id, x, y, w, h }) => (
        <img key={id} className="snowdrift" data-snowdrift={id} src={driftImages[id]} alt="" draggable={false} style={{
          left: `${x / ground.w * 100}%`, top: `${y / ground.h * 100}%`,
          width: `${w / ground.w * 100}%`, height: `${h / ground.h * 100}%`
        }} />
      ))}
    </div>
  );
});

// A full throw from a snowdrift peaks about 50 game units above the field.
function heightRatio(elevation) {
  return Math.max(0, Math.min(1, elevation / 50));
}

const Snowball = memo(function Snowball({ x, y, altitude }) {
  const shadowRise = snowHeight(x, y);
  const ballScale = 1 + 0.5 * heightRatio(altitude);
  const clearance = heightRatio(altitude - shadowRise);
  const shadowScale = 1 - 0.45 * clearance;
  const shadowOpacity = 1 - 0.65 * clearance;

  function style(elevation, scale, opacity = 1) {
    return {
      left: `${x / width * 100}%`,
      top: `${(y - elevation) / height * 100}%`,
      opacity, "--stage-unit": `${100 / width}%`, "--scale": scale
    };
  }
  return (
    <>
      <img className="snowball" src={snowball} alt="" draggable={false} style={style(altitude, ballScale)} />
      <img className="ball-shadow" src={ballShadow} alt="" draggable={false}
           style={style(shadowRise, shadowScale, shadowOpacity)} />
    </>
  );
});

function useGameFrame(game) {
  const [frame, setFrame] = useState(() => gameFrame(game));

  useEffect(() => {
    let stopped = false;
    let animation;
    let last;
    let elapsed = 0;
    const step = 1000 / 60;

    function loop(now) {
      elapsed += Math.min(250, now - last);
      last = now;
      if (elapsed >= step) {
        while (elapsed >= step) {
          elapsed -= step;
          game.tick();
        }
        setFrame({ ...gameFrame(game), onReplay: start });
      }
      // The finished replay screen stays still until the button restarts the loop.
      if (!game.waitingForReplay) animation = requestAnimationFrame(loop);
    }

    function start() {
      if (stopped) return;
      cancelAnimationFrame(animation);
      game.start();
      elapsed = 0;
      last = performance.now();
      animation = requestAnimationFrame(loop);
    }

    const preload = preloadImages.map(src => {
      const image = new Image();
      image.src = src;
      return image.decode();
    });
    Promise.allSettled(preload).then(start);

    window.snowcraft = game;
    return () => {
      stopped = true;
      cancelAnimationFrame(animation);
      game.sound.stop();
      delete window.snowcraft;
    };
  }, [game]);

  return frame;
}

function stagePoint(event) {
  const rect = event.currentTarget.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * width / rect.width,
    y: (event.clientY - rect.top) * height / rect.height
  };
}

function SnowCraft() {
  const [game] = useState(() => {
    const game = new SnowCraftGame();
    restoreVolume(game.sound);
    return game;
  });
  const frame = useGameFrame(game);

  // Switching windows can interrupt a drag without a final pointer event.
  useEffect(() => {
    const onBlur = () => game.cancelDrag();
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, [game]);

  function playerAt(event) {
    const id = event.target.dataset.player;
    return game.players.find(player => player.id === id) ?? null;
  }

  function onPointerDown(event) {
    if (!event.isPrimary || event.button !== 0 || game.drag) return;
    // A mouse press activates audio immediately. Touch and pen activate on release.
    if (event.pointerType === "mouse") game.sound.unlock();
    if (game.mode !== "battle") return;
    const point = stagePoint(event);
    event.preventDefault();
    const { currentTarget: stage, pointerId } = event;
    // A hit or the end of a round can interrupt the drag before pointerup.
    const release = () => {
      if (stage.hasPointerCapture(pointerId)) stage.releasePointerCapture(pointerId);
    };
    if (game.beginDrag(playerAt(event), pointerId, point, release)) stage.setPointerCapture(pointerId);
  }

  function onPointerUp(event) {
    if (event.pointerType !== "mouse") game.sound.unlock();
    game.throwBall(event.pointerId, stagePoint(event));
  }

  function onPointerMove(event) {
    if (!event.isPrimary) return;
    if (!game.drag) {
      game.setHover(playerAt(event));
    } else if (event.buttons === 0) {
      game.cancelDrag(event.pointerId);
    } else {
      game.moveDrag(event.pointerId, stagePoint(event));
    }
  }

  return (
    <>
      <div id="frame">
        <div id="stage" data-mode={frame.mode} data-dragging={frame.dragging || undefined}
             onPointerDown={onPointerDown} onPointerMove={onPointerMove}
             onPointerUp={onPointerUp}
             onPointerCancel={e => game.cancelDrag(e.pointerId)}
             onLostPointerCapture={e => game.cancelDrag(e.pointerId)}
             onPointerLeave={() => game.setHover(null)}>
          <Ground />
          {frame.titleOpacity > 0 && (
            <div className="greeting" style={{
              opacity: frame.titleOpacity,
              fontSize: frame.title === titles.greeting ? undefined : `${28.5 / width * 100}cqw`
            }}>{frame.title}</div>
          )}
          {frame.players.map(player => (
            <Hero key={player.team + player.number} {...player} shadowOpacity={frame.shadowOpacity} />
          ))}
          {frame.snowballs.map(ball => <Snowball key={ball.id} {...ball} />)}
          {frame.effects.map(({ id, pose, x, y }) => (
            <img key={id} className="impact" src={pose.src} alt="" draggable={false} style={spriteStyle(pose, x, y)} />
          ))}
          {frame.replayOpacity > 0 && (
            <button type="button" className="play-again" onClick={frame.onReplay} style={{ opacity: frame.replayOpacity }}>
              Play Again
            </button>
          )}
        </div>
      </div>
      <footer>
        <span id="note">Hold a red player to drag and charge. Release to throw. Full power clears snowdrifts.</span>
        <VolumeControls sound={game.sound} />
      </footer>
    </>
  );
}

createRoot(document.getElementById("root")).render(<SnowCraft />);
