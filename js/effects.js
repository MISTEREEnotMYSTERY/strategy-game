// Battle effects: arrows, twigs and floating damage numbers.
import * as THREE from 'three';

const textures = {};
function label(text, color) {
  return textures[text + color] ||= (() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 64 });
    const c = canvas.getContext('2d');
    c.font = 'bold 46px sans-serif';
    c.textAlign = 'center';
    c.lineWidth = 8;
    c.strokeStyle = '#fff';
    c.strokeText(text, 64, 48);
    c.fillStyle = color;
    c.fillText(text, 64, 48);
    return new THREE.CanvasTexture(canvas);
  })();
}
const wood = new THREE.MeshBasicMaterial({ color: 0x6b4220 });
const tip = new THREE.MeshBasicMaterial({ color: 0xdfe6ee });
const leaf = new THREE.MeshBasicMaterial({ color: 0x3f9138 });
const piece = (parent, geo, mat, x, y, z) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
};
// Both point along +z so lookAt aims them.
function arrow() {
  const g = new THREE.Group();
  piece(g, new THREE.BoxGeometry(0.12, 0.12, 1.4), wood, 0, 0, 0);
  piece(g, new THREE.ConeGeometry(0.22, 0.45, 6), tip, 0, 0, 0.85).rotation.x = Math.PI / 2;
  piece(g, new THREE.BoxGeometry(0.45, 0.06, 0.3), leaf, 0, 0, -0.65);
  return g;
}
function twig() {
  const g = new THREE.Group();
  piece(g, new THREE.BoxGeometry(0.16, 0.16, 1.1), wood, 0, 0, 0);
  piece(g, new THREE.BoxGeometry(0.1, 0.1, 0.5), wood, 0.18, 0, 0.15).rotation.y = 0.9;
  piece(g, new THREE.BoxGeometry(0.22, 0.05, 0.3), leaf, 0.36, 0, 0.3);
  return g;
}

export function createEffects(group) {
  let flying = [], numbers = [];
  let magic = [];
  const see = color => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false });
  return {
    // A glowing area that grows in, pulses and fades. Lightning also strikes each target.
    spell(type, at, radius, targets = []) {
      const color = { frost: 0x9fe8ff, chain: 0xfff36b, poison: 0x7dd63a, fireball: 0xff6a00, heal: 0x3dff7a, warp: 0x9a6bff }[type];
      const life = { frost: 10, poison: 6, warp: 10 }[type] || 0.9;
      const mesh = new THREE.Mesh(type === 'fireball' ? new THREE.SphereGeometry(1, 16, 12) : new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), see(color));
      mesh.position.set(at.x, 0.6, at.z);
      group.add(mesh);
      magic.push({ mesh, radius: radius || 40, life, age: 0 });
      // Thick forked lightning from the sky, with a flash where it hits.
      if (type === 'chain') for (const t of targets) {
        const strike = new THREE.Group(), jitter = () => Math.random() * 3 - 1.5;
        const beam = (from, to, width, shade) => {
          const part = new THREE.Mesh(new THREE.CylinderGeometry(width, width, from.distanceTo(to), 5), see(shade));
          part.position.copy(from).add(to).multiplyScalar(0.5);
          part.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
          strike.add(part);
        };
        let last = new THREE.Vector3(t.x + jitter(), 30, t.z + jitter());
        for (let i = 1; i <= 8; i++) {
          const next = new THREE.Vector3(t.x + (i < 8 ? jitter() : 0), 30 - i * 3.6, t.z + (i < 8 ? jitter() : 0));
          beam(last, next, 0.55, 0xffd21f);
          beam(last, next, 0.2, 0xffffff);
          if (i % 3 === 0) beam(next, next.clone().add(new THREE.Vector3(jitter() * 2, -3, jitter() * 2)), 0.2, 0xfff36b); // fork
          last = next;
        }
        const flash = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 8), see(0xfff9c4));
        flash.position.set(t.x, 1, t.z);
        strike.add(flash);
        group.add(strike);
        magic.push({ mesh: strike, life: 0.9, age: 0 });
      }
    },
    // from is a fixed point; to() is re-read so arrows follow a walking creature.
    shoot(kind, from, to, onHit) {
      const mesh = kind === 'arrow' ? arrow() : twig();
      mesh.position.copy(from);
      group.add(mesh);
      flying.push({ mesh, from: from.clone(), to, onHit, age: 0 });
    },
    damage(at, amount, color) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: label(`-${amount}`, color), depthTest: false }));
      sprite.position.set(at.x + Math.random() - 0.5, at.y, at.z);
      sprite.scale.set(3.4, 1.7, 1);
      sprite.renderOrder = 10; // above the health bars
      group.add(sprite);
      numbers.push({ sprite, age: 0 });
    },
    update(dt) {
      magic = magic.filter(m => {
        m.age += dt;
        if (m.mesh.isGroup) { // lightning flickers, then fades
          m.mesh.visible = m.age > 0.5 || Math.floor(m.age * 16) % 2 === 0;
          m.mesh.children.forEach(c => c.material.opacity = Math.min(1, (m.life - m.age) * 2.5));
          if (m.age < m.life) return true;
          group.remove(m.mesh);
          m.mesh.children.forEach(c => { c.geometry.dispose(); c.material.dispose(); });
          return false;
        }
        if (m.radius) { const s = m.radius * Math.min(1, m.age * 4) * (1 + Math.sin(m.age * 8) * 0.04); m.mesh.scale.set(s, m.mesh.geometry.type === 'SphereGeometry' ? s * 0.5 : 1, s); }
        m.mesh.material.opacity = 0.45 * Math.min(1, (m.life - m.age) * 2);
        if (m.age < m.life) return true;
        group.remove(m.mesh);
        m.mesh.geometry.dispose();
        m.mesh.material.dispose();
        return false;
      });
      flying = flying.filter(p => {
        p.age += dt;
        const goal = p.to(), k = Math.min(1, p.age / 0.35);
        p.mesh.position.lerpVectors(p.from, goal, k);
        p.mesh.lookAt(goal);
        if (k < 1) return true;
        group.remove(p.mesh);
        p.onHit();
        return false;
      });
      numbers = numbers.filter(n => {
        n.age += dt;
        n.sprite.position.y += dt * 2;
        n.sprite.material.opacity = Math.min(1, (0.9 - n.age) * 3);
        if (n.age < 0.9) return true;
        group.remove(n.sprite);
        n.sprite.material.dispose();
        return false;
      });
    }
  };
}
