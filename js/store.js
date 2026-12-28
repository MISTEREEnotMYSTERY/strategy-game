import { supabase } from './supabase.js';

const MESSAGES = {
  KV_FULL: 'Your spell inventory is full.',
  KV_EMPTY: 'You have none of that spell left.',
  KV_ANSWER: 'Answer the mission question first.',
  KV_EARLY: 'The battle is still going.',
  KV_BUSY: 'That creature is busy.',
  KV_TEAM: 'This team does not meet the mission needs.',
  KV_COOLDOWN: 'Your army is still resting.',
  KV_CLOSED: 'This question is already finished.',
  KV_HALL: 'Upgrade your Town Hall first.',
  KV_LIMIT: 'Limit reached. Upgrade your Town Hall for more.',
  KV_POOR: 'Not enough resources.',
  KV_MAX: 'This building is at its top level.',
  KV_OVERLAP: 'Another building is already there.',
  KV_OUTSIDE: 'That is outside your building land.',
  KV_AUTH: 'Your session ended. Please log in again.'
};
export async function call(name, args) {
  const { data, error } = await supabase.rpc(name, args).abortSignal(AbortSignal.timeout(12000));
  if (error) {
    console.error(name, error);
    throw new Error(MESSAGES[error.message] || 'The database could not be reached or refused the request.');
  }
  return data;
}
export const toBuilding = r => ({
  id: r.id, type: r.building_type, cx: r.grid_x, cz: r.grid_y, rot: r.rotation,
  level: r.level, status: r.construction_status, createdAt: r.created_at, stored: r.stored, from: r.produced_from, upgradeEnds: r.upgrade_ends
});
export async function loadGame() {
  const game = await call('load_game');
  return { ...game, buildings: game.buildings.map(toBuilding) };
}
export const saveBuilding = async b =>
  toBuilding(await call('save_building', { p_id: b.id, p_type: b.type, p_x: b.cx, p_y: b.cz, p_rotation: b.rot }));
export const removeBuilding = id => call('remove_building', { p_id: id });

// Works on plain http too (for testing from a tablet), unlike crypto.randomUUID.
export function newId() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  return [...b].map((v, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + v.toString(16).padStart(2, '0')).join('');
}
