// Day and night follow the game clock: the light changes colour and the sun moves, so shadows turn.
import * as THREE from 'three';

const mix = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k);
export function lightAt(minutes) {
  const t = ((minutes % 1440) + 1440) % 1440;
  const height = Math.sin((t - 360) / 1440 * Math.PI * 2); // -1 midnight, +1 noon
  const day = THREE.MathUtils.smoothstep(height, -0.2, 0.4);
  const glow = Math.max(0, 1 - Math.abs(height) / 0.35); // sunrise and sunset
  const across = (t >= 360 && t < 1080 ? t - 360 : (t + 360) % 1440) / 720; // sun by day, moon by night
  return {
    position: [Math.cos(across * Math.PI) * 60, 22 + Math.sin(across * Math.PI) * 55, 25], // east to west
    sunColor: mix(mix(0x8fa8ff, 0xfff0d0, day), 0xff9a4d, glow * 0.7),
    sun: 0.8 + 1.4 * day,
    skyColor: mix(0x8095e0, 0xdff3ff, day),
    fill: 1 + 0.8 * day, // never too dark to play
    background: mix(0x2c4a52, 0x79b84a, day)
  };
}

const rigs = [];
let now = 480;
function apply(rig) {
  const light = lightAt(now);
  rig.sun.position.set(...light.position);
  rig.sun.color.copy(light.sunColor);
  rig.sun.intensity = light.sun;
  rig.hemi.color.copy(light.skyColor);
  rig.hemi.intensity = light.fill;
  rig.scene.background.copy(light.background);
  if (rig.renderer) rig.renderer.shadowMap.needsUpdate = true;
}
export function addDaylight(rig) {
  rigs.push(rig);
  apply(rig);
}
// Redrawn every 2 game minutes (2 real seconds), which keeps shadows cheap.
export function setTime(minutes) {
  if (Math.abs(minutes - now) < 2) return;
  now = minutes;
  rigs.forEach(apply);
}
