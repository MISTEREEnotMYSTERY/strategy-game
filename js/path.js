// Finds a walking route for battle creatures. They only break a wall when there is no way round.
const MIN = -45, SIZE = 91, REACH = 1.1;
const WALL = 1000, SOLID = 5000; // extra cost of stepping into these
export const distanceTo = (p, b) => Math.hypot(Math.max(0, Math.abs(p.x - b.x) - b.half), Math.max(0, Math.abs(p.z - b.z) - b.half));

export function findPath(from, target, walls, solids) {
  const blocked = new Array(SIZE * SIZE).fill(null);
  const paint = (b, pad, value) => {
    for (let x = Math.ceil(b.x - pad - MIN); x <= b.x + pad - MIN; x++)
      for (let z = Math.ceil(b.z - pad - MIN); z <= b.z + pad - MIN; z++)
        if (x >= 0 && z >= 0 && x < SIZE && z < SIZE) blocked[x * SIZE + z] = value;
  };
  walls.forEach(w => paint(w, 1.35, w)); // neighbouring walls join up
  solids.forEach(s => paint(s, s.half - 0.5, 'solid'));
  const clamp = v => Math.max(0, Math.min(SIZE - 1, Math.round(v - MIN)));
  const start = clamp(from.x) * SIZE + clamp(from.z);
  const cost = new Array(SIZE * SIZE).fill(Infinity), back = [], heap = [[0, start]];
  cost[start] = 0;
  const push = item => {
    let i = heap.push(item) - 1;
    for (let up; i && heap[up = (i - 1) >> 1][0] > item[0]; i = up) heap[i] = heap[up];
    heap[i] = item;
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      let i = 0;
      for (let c; (c = i * 2 + 1) < heap.length; i = c) {
        if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
        if (heap[c][0] >= last[0]) break;
        heap[i] = heap[c];
      }
      heap[i] = last;
    }
    return top;
  };
  const at = k => ({ x: Math.floor(k / SIZE) + MIN, z: (k % SIZE) + MIN });
  while (heap.length) {
    const [d, k] = pop();
    if (d > cost[k]) continue;
    // A spot in range that lies in a wall counts too: that wall then has to be broken.
    if (blocked[k] !== 'solid' && distanceTo(at(k), target) <= REACH) {
      const cells = [];
      for (let c = k; c !== undefined; c = back[c]) cells.unshift(c);
      // Stop in front of the first wall on the route, if there is one.
      const hit = cells.findIndex((c, i) => i && blocked[c] && blocked[c] !== 'solid');
      return { points: cells.slice(1, hit < 0 ? undefined : hit).map(at), wall: hit < 0 ? null : blocked[cells[hit]] };
    }
    const x = Math.floor(k / SIZE), z = k % SIZE;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const nx = x + dx, nz = z + dz;
      if ((!dx && !dz) || nx < 0 || nz < 0 || nx >= SIZE || nz >= SIZE) continue;
      if (dx && dz && (blocked[nx * SIZE + z] || blocked[x * SIZE + nz])) continue; // no corner cutting
      const n = nx * SIZE + nz, b = blocked[n];
      const next = d + (dx && dz ? 1.414 : 1) + (b === 'solid' ? SOLID : b ? WALL : 0);
      if (next < cost[n]) { cost[n] = next; back[n] = k; push([next, n]); }
    }
  }
  return { points: [], wall: null };
}
