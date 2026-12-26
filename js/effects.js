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
  return {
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
