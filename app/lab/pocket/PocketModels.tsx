"use client";
// app/lab/pocket/PocketModels.tsx — 🧪 the lever and a pocket's bars and gate on their own (app/lab/pocket/page.dev.tsx),
// drawn by the game's own code (components/WalkView3D.tsx BigLever and PocketBars, built from lib/props/recipes), against
// a strip of wall and floor, under a camera you turn freely (TrackballControls, as /lab/models), plainly lit or
// torch-warm. The lever on the left; a fence of bars with the gate in its middle on the right.

import { useEffect, useMemo } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { TrackballControls } from "three/examples/jsm/controls/TrackballControls.js";
import { BigLever, PocketBars } from "@/components/WalkView3D";
import { PROP_LEAN } from "@/components/Props3D";
import { uprightStretch, DEFAULT_PITCH, WALL_HEIGHT } from "@/lib/render3d/dungeon3d";

const STRETCH = uprightStretch(DEFAULT_PITCH); // (as the game stands things, at its pitch)
export const LIGHTS = { white: new THREE.Color(1, 1, 1), torch: new THREE.Color(1, 0.78, 0.55), dim: new THREE.Color(0.45, 0.4, 0.36) } as const;
export type Light = keyof typeof LIGHTS;
// The fence: bars, gate, bars, east of the lever (x in u; the wall's face at z = 0).
const FENCE = [2, 3, 4];

export default function PocketModels({ pulled, light, bg, wire, reset, game }: { pulled: boolean; light: Light; bg: string; wire: boolean; reset: number; game: boolean }) {
  return (
    <Canvas camera={{ position: [2.5, 4, 7], fov: 40, near: 0.05, far: 200 }} style={{ position: "absolute", inset: 0, background: bg, touchAction: "none" }}>
      <Turn pulled={pulled} light={light} wire={wire} reset={reset} game={game} />
    </Canvas>
  );
}

function Turn({ pulled, light, wire, reset, game }: { pulled: boolean; light: Light; wire: boolean; reset: number; game: boolean }) {
  const { camera, gl, scene } = useThree();
  const controls = useMemo(() => {
    const c = new TrackballControls(camera, gl.domElement);
    c.rotateSpeed = 3; c.zoomSpeed = 1.2; c.panSpeed = 0.6;
    return c;
  }, [camera, gl]);
  useEffect(() => () => controls.dispose(), [controls]);
  // Back to the view: "game" looks down at the game's pitch, straight on; otherwise a three-quarter view.
  useEffect(() => {
    controls.reset();
    controls.target.set(1.6, 1, 0.4);
    if (game) camera.position.set(1.6, 1 + 9 * Math.sin(DEFAULT_PITCH), 0.4 + 9 * Math.cos(DEFAULT_PITCH));
    else camera.position.set(-2.6, 3, 6.5);
    camera.up.set(0, 1, 0);
    camera.lookAt(controls.target);
  }, [reset, game, camera, controls]);
  useEffect(() => {
    scene.traverse((o) => { const m = (o as THREE.Mesh).material; for (const x of Array.isArray(m) ? m : m ? [m] : []) if ("wireframe" in x) (x as THREE.MeshBasicMaterial).wireframe = wire; });
  });
  useFrame(() => { PROP_LEAN.uLean.value = 0; controls.update(); });
  const tint = () => LIGHTS[light];
  return (
    <>
      <ambientLight intensity={2} />
      {/* A strip of wall behind (its face at z 0) and floor in front, plain stone, for scale. */}
      <mesh position={[2, WALL_HEIGHT / 2, -0.25]}><boxGeometry args={[6, WALL_HEIGHT, 0.5]} /><meshBasicMaterial color={new THREE.Color("#3a362e").multiply(LIGHTS[light])} /></mesh>
      <mesh position={[2, -0.01, 1.5]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[6, 3]} /><meshBasicMaterial color={new THREE.Color("#22221e").multiply(LIGHTS[light])} /></mesh>
      <BigLever x={0} y={0} down={pulled} stretch={STRETCH} colour={tint} />
      {/* (The bars stand a little out from the wall here, so you can walk the camera round them.) */}
      {FENCE.map((x, i) => <PocketBars key={x} x={x} y={1} gate={i === 1} open={pulled} stretch={STRETCH} colour={tint} />)}
    </>
  );
}
