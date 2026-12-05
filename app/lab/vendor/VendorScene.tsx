"use client";
// app/lab/vendor/VendorScene.tsx — 🧪 the Labyrinth's vending machine (components/WalkView3D.tsx VendingMachine,
// lib/dungeon/vend.ts) on its own, on a patch of floor, under a camera you turn freely (three's
// TrackballControls), in each of its three states. "Dark room": the colours as the dungeon's torchlight
// would shade them a few tiles off, so the lights can be judged against the dark.

import { useEffect, useMemo } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { TrackballControls } from "three/examples/jsm/controls/TrackballControls.js";
import { VendingMachine } from "@/components/WalkView3D";
import { uprightStretch } from "@/lib/render3d/dungeon3d";

const STRETCH = uprightStretch(Math.PI / 3); // (the game's: flat pictures stand as tall as at its 60°)

export type VendorState = "off" | "on" | "sold";
const DARK = new THREE.Color(0.08, 0.07, 0.1);    // (pitch black, as a room beyond your torch: the user, 2026-12-06)
const EVEN = new THREE.Color(1, 1, 1);             // (even: as it stands right under your torch)
const TALL = 2;

export default function VendorScene({ state, dark, spin, reset }: { state: VendorState; dark: boolean; spin: boolean; reset: number }) {
  return (
    <Canvas camera={{ position: [0, 2.5, 6], fov: 40, near: 0.05, far: 200 }} style={{ position: "absolute", inset: 0, background: dark ? "#030305" : "#2a2a30", touchAction: "none" }}>
      <Turn state={state} dark={dark} spin={spin} reset={reset} />
    </Canvas>
  );
}

function Turn({ state, dark, spin, reset }: { state: VendorState; dark: boolean; spin: boolean; reset: number }) {
  const { camera, gl } = useThree();
  const controls = useMemo(() => {
    const c = new TrackballControls(camera, gl.domElement);
    c.rotateSpeed = 3; c.zoomSpeed = 1.2; c.panSpeed = 0.6;
    return c;
  }, [camera, gl]);
  useEffect(() => () => controls.dispose(), [controls]);
  useEffect(() => {
    controls.reset();
    controls.target.set(0, TALL / 2, 0);
    // From the south, 60° down, as the game sees it (a little off to one side so its depth shows).
    camera.position.set(0.6, TALL / 2 + 4.5 * Math.sin(Math.PI / 3), 4.5 * Math.cos(Math.PI / 3));
    camera.up.set(0, 1, 0);
    camera.lookAt(controls.target);
  }, [reset, camera, controls]);
  useFrame((_, dt) => {
    if (spin) { const p = camera.position.clone().sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), dt * 0.6); camera.position.copy(controls.target).add(p); camera.lookAt(controls.target); }
    controls.update();
  });
  return (
    <>
      {/* Drawn flat and tinted, as the game draws its props (no scene lights): even, or as the dark a few tiles off. */}
      {/* A patch of floor and the wall it stands against, so its size reads. */}
      <mesh position={[0, -0.01, 0.5]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[4, 3]} /><meshBasicMaterial color={dark ? "#09080c" : "#4a4650"} /></mesh>
      <mesh position={[0, 1.25, -0.3]}><boxGeometry args={[4, 2.5, 0.1]} /><meshBasicMaterial color={dark ? "#0b0a0e" : "#3a3540"} /></mesh>
      <VendingMachine on={state === "on"} sold={state === "sold"} stretch={STRETCH} colour={() => (dark ? DARK : EVEN)} />
      <axesHelper args={[0.5]} />
    </>
  );
}
