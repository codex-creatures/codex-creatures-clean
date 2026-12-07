"use client";
// app/lab/chairs/ChairScene.tsx — 🧪 a chair, or a table with four chairs facing it (app/lab/chairs/page.tsx), drawn by
// the game's own code (components/Props3D.tsx), plainly lit, under a camera you turn freely.

import { useEffect, useMemo } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { TrackballControls } from "three/examples/jsm/controls/TrackballControls.js";
import { Prop3D, ChairAs, PROP_LEAN, type ChairFall } from "@/components/Props3D";
import * as THREE from "three";
import { CHAIR, CHAIR_SAMPLES, type ChairSample } from "@/lib/render3d/props3d";
import { ART_PITCH } from "@/lib/render3d/chest3d";

// Round a table as the game seats them: each a panel (1 u) from its middle, turned to face it and tucked CHAIR.tuck in.
const GAME_FOV = 3; // °: the game camera's narrow lens (all but orthographic)
const SEATS: { x: number; z: number; yaw: number }[] = [
  { x: 0, z: 1, yaw: Math.PI }, { x: 0, z: -1, yaw: 0 }, { x: -1, z: 0, yaw: Math.PI / 2 }, { x: 1, z: 0, yaw: -Math.PI / 2 },
];

export default function ChairScene({ fall, table, yaw, bg, reset, game, art }: { fall: ChairFall; table: boolean; yaw: number; bg: string; reset: number; game: boolean; art: ChairSample }) {
  const faces = CHAIR_SAMPLES[art];
  return (
    <Canvas camera={{ position: [0, 2.5, 4], fov: 40, near: 0.05, far: 1000 }} style={{ position: "absolute", inset: 0, background: bg, touchAction: "none" }}>
      <Turn reset={reset} wide={table} game={game} />
      <ambientLight intensity={1.4} />
      <directionalLight position={[2, 4, 3]} intensity={1.6} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]}>
        <planeGeometry args={[4, 4]} />
        <meshLambertMaterial color="#3a332c" />
      </mesh>
      {table ? (
        <>
          <Prop3D kind="table" />
          {SEATS.map((s, i) => (
            <group key={i} position={[s.x * (1 - CHAIR.tuck), 0, s.z * (1 - CHAIR.tuck)]} rotation={[0, s.yaw, 0]}>
              {/* (The one at the front, nearest you, shows the fall; the rest stand.) */}
              <ChairAs fall={i === 0 ? fall : "up"} faces={faces} />
            </group>
          ))}
        </>
      ) : <group rotation={[0, yaw, 0]}><ChairAs fall={fall} faces={faces} /></group>}
    </Canvas>
  );
}

function Turn({ reset, wide, game }: { reset: number; wide: boolean; game: boolean }) {
  const { camera, gl } = useThree();
  const controls = useMemo(() => {
    const c = new TrackballControls(camera, gl.domElement);
    c.rotateSpeed = 3; c.zoomSpeed = 1.2; c.panSpeed = 0.6;
    return c;
  }, [camera, gl]);
  useEffect(() => () => controls.dispose(), [controls]);
  // A three-quarter view from the front (on Reset, or with the table on or off). The game camera: straight on from the
  // south, looking down at ART_PITCH (60°), from far off through a narrow lens, so it's all but orthographic as the
  // Labyrinth's is: there the props' texels show square, 48 a unit (art-pipeline.md "Density").
  useEffect(() => {
    controls.reset();
    controls.target.set(0, 0.4, 0);
    const cam = camera as THREE.PerspectiveCamera, d = wide ? 3.6 : 2.2;
    if (game) {
      cam.setFocalLength(cam.getFilmHeight() / 2 / Math.tan((GAME_FOV * Math.PI) / 360));
      const far = (wide ? 2.6 : 1.4) / Math.tan((GAME_FOV * Math.PI) / 360);
      camera.position.set(0, 0.4 + far * Math.sin(ART_PITCH), far * Math.cos(ART_PITCH));
    } else { cam.setFocalLength(cam.getFilmHeight() / 2 / Math.tan((40 * Math.PI) / 360)); camera.position.set(d * 0.35, d * 0.9, d); }
    camera.up.set(0, 1, 0);
    camera.lookAt(controls.target);
  }, [reset, wide, game, camera, controls]);
  useFrame(() => { PROP_LEAN.uLean.value = 0; controls.update(); });
  return null;
}
