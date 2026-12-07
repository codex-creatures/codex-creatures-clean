"use client";
// app/lab/chairs/ChairScene.tsx — 🧪 a chair, or a table with four chairs facing it (app/lab/chairs/page.tsx), drawn by
// the game's own code (components/Props3D.tsx), plainly lit, under a camera you turn freely.

import { useEffect, useMemo } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { TrackballControls } from "three/examples/jsm/controls/TrackballControls.js";
import { Prop3D, ChairAs, PROP_LEAN, type ChairFall } from "@/components/Props3D";
import { CHAIR } from "@/lib/render3d/props3d";

// Round a table as the game seats them: each a panel (1 u) from its middle, turned to face it and tucked CHAIR.tuck in.
const SEATS: { x: number; z: number; yaw: number }[] = [
  { x: 0, z: 1, yaw: Math.PI }, { x: 0, z: -1, yaw: 0 }, { x: -1, z: 0, yaw: Math.PI / 2 }, { x: 1, z: 0, yaw: -Math.PI / 2 },
];

export default function ChairScene({ fall, table, yaw, bg, reset }: { fall: ChairFall; table: boolean; yaw: number; bg: string; reset: number }) {
  return (
    <Canvas camera={{ position: [0, 2.5, 4], fov: 40, near: 0.05, far: 100 }} style={{ position: "absolute", inset: 0, background: bg, touchAction: "none" }}>
      <Turn reset={reset} wide={table} />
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
              <ChairAs fall={i === 0 ? fall : "up"} />
            </group>
          ))}
        </>
      ) : <group rotation={[0, yaw, 0]}><ChairAs fall={fall} /></group>}
    </Canvas>
  );
}

function Turn({ reset, wide }: { reset: number; wide: boolean }) {
  const { camera, gl } = useThree();
  const controls = useMemo(() => {
    const c = new TrackballControls(camera, gl.domElement);
    c.rotateSpeed = 3; c.zoomSpeed = 1.2; c.panSpeed = 0.6;
    return c;
  }, [camera, gl]);
  useEffect(() => () => controls.dispose(), [controls]);
  // A three-quarter view from the front, as the Labyrinth's camera looks down (on Reset, or with the table on or off).
  useEffect(() => {
    controls.reset();
    controls.target.set(0, 0.4, 0);
    const d = wide ? 3.6 : 2.2;
    camera.position.set(d * 0.35, d * 0.9, d);
    camera.up.set(0, 1, 0);
    camera.lookAt(controls.target);
  }, [reset, wide, camera, controls]);
  useFrame(() => { PROP_LEAN.uLean.value = 0; controls.update(); });
  return null;
}
