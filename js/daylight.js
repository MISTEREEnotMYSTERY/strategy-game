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

// Glow strength: comes on after 6 pm and fades out before 6 am.
export function glowAt(minutes) {
  const t = ((minutes % 1440) + 1440) % 1440;
  const dark = t >= 1080 ? t - 1080 : t < 360 ? 360 - t : 0;
  return Math.min(1, dark / 90);
}
let glow;
function glowParts() {
  return glow ||= (() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
    const c = canvas.getContext('2d'), fade = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    fade.addColorStop(0, 'rgba(255,214,120,1)');
    fade.addColorStop(0.6, 'rgba(255,190,90,.45)');
    fade.addColorStop(1, 'rgba(255,170,60,0)');
    c.fillStyle = fade;
    c.fillRect(0, 0, 128, 128);
    const material = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending });
    return { material, geometry: new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2) };
  })();
}
function shine() {
  if (!glow) return;
  glow.material.opacity = 0.5 * glowAt(now);
  glow.material.visible = glow.material.opacity > 0;
}
// A circle of light on the ground. It ignores taps.
export function makeGlow(radius) {
  const { material, geometry } = glowParts(), light = new THREE.Mesh(geometry, material);
  light.scale.set(radius, 1, radius);
  light.position.y = 0.36;
  light.raycast = () => {};
  light.userData.glow = true;
  shine();
  return light;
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
  shine();
}
