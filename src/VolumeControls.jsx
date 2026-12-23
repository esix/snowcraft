import { memo, useState } from "react";

const storageKey = "snowcraft.audio";

export function restoreVolume(sound) {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved) {
      sound.volume = saved.volume;
      sound.muted = saved.muted === true;
    }
  } catch {
    // Storage may be disabled or contain an unreadable preference.
  }
}

export const VolumeControls = memo(function VolumeControls({ sound }) {
  const [volume, setVolume] = useState(sound.volume);
  const action = volume ? "Mute sound" : "Unmute sound";

  function changeVolume(percent) {
    if (percent === undefined) sound.muted = !sound.muted;
    else sound.volume = percent;
    setVolume(sound.volume);
    sound.unlock();
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        volume: sound.volume || volume, muted: sound.muted
      }));
    } catch {
      // The controls still work for this session.
    }
  }

  return (
    <div className="volume" role="group" aria-label="Game sound">
      <button type="button" aria-label={action} title={action} onClick={() => changeVolume()}>
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none"
             stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 9h4l5-4v14l-5-4H3z" />
          {volume === 0 ? <path d="m16 9 6 6m0-6-6 6" /> : (
            <>
              <path d="M16 8.5a5 5 0 0 1 0 7" />
              {volume > 50 && <path d="M19 5a10 10 0 0 1 0 14" />}
            </>
          )}
        </svg>
      </button>
      <input type="range" min="0" max="100" value={volume}
             aria-label="Volume" aria-valuetext={`${volume}%`}
             style={{ "--volume": `${volume}%` }}
             onChange={event => changeVolume(event.target.valueAsNumber)}
             onPointerUp={() => sound.unlock()} />
      <span aria-hidden="true">{volume}%</span>
    </div>
  );
});
