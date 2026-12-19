import { useEffect, useRef, useState } from "react";
import {
  createGame,
  DEEDS,
  BUILDING_COUNTS,
  PLAYER_COLORS,
} from "@hotel-tycoon/engine";
import type { HotelId } from "@hotel-tycoon/game-data";
import type { GameSceneHandle } from "../three/boardScene";

export function BoardTour({ inspect }: { inspect: (id: HotelId) => void }) {
  const mount = useRef<HTMLDivElement>(null);
  const scene = useRef<GameSceneHandle | null>(null);
  const [stage, change] = useState(6);
  const [error, fail] = useState(false);
  const [ready, loaded] = useState(false);
  useEffect(() => {
    let active = true;
    void import("../three/boardScene")
      .then(({ createGameScene }) => {
        if (!active || !mount.current) return;
        scene.current = createGameScene(mount.current, {
          onDeedClick: inspect,
        });
        loaded(true);
      })
      .catch(() => fail(true));
    return () => {
      active = false;
      scene.current?.dispose();
      scene.current = null;
    };
  }, [inspect]);
  useEffect(() => {
    if (!ready || !scene.current) return;
    const state = createGame(
      PLAYER_COLORS.slice(0, 4).map((color, i) => ({
        id: String(i),
        name: "Player " + (i + 1),
        kind: "human",
        color,
      })),
    );
    state.players.forEach((p, i) => {
      p.position = [6, 15, 21, 29][i];
    });
    Object.values(state.plots).forEach((plot, i) => {
      const total = BUILDING_COUNTS[plot.hotelId];
      plot.ownerSeatId = stage ? String(i % 4) : null;
      plot.buildings = Math.min(stage, total);
      plot.facility = stage > total;
    });
    scene.current.applyState(state);
  }, [ready, stage]);
  return (
    <div className="tourContent">
      <div className="viewport" ref={mount}>
        {!ready && (
          <p className="pad">
            {error
              ? "Enable WebGL to view the 3D board."
              : "Setting up the board…"}
          </p>
        )}
      </div>
      <div className="tourTools">
        <button onClick={() => scene.current?.resetView()}>Reset view</button>
        <button onClick={() => scene.current?.focus("road")}>
          {DEEDS.harbour_heights.label.split(" ")[0]} trucks
        </button>
        <button onClick={() => scene.current?.focus("river")}>
          River fish
        </button>
        <button onClick={() => scene.current?.setTray("deeds")}>Deeds</button>
        <button onClick={() => scene.current?.setTray("money")}>Cash</button>
        <button onClick={() => scene.current?.setTray(null)}>Tuck away</button>
      </div>
      <label>
        Empty
        <input
          type="range"
          aria-label="Development stage"
          min={0}
          max={6}
          value={stage}
          onChange={(e) => change(Number(e.target.value))}
        />
        Fully built
      </label>
      <small>
        Drag to rotate, pinch or scroll to zoom, and select a hotel to see its
        deed.
      </small>
    </div>
  );
}
