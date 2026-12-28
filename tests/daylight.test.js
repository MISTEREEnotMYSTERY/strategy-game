import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

// Browsers get "three" from the page's import map; Node needs a small stand-in.
const stub = `export class Color{constructor(h){this.h=h}lerp(){return this}}
export const MathUtils={smoothstep:(x,a,b)=>{const k=Math.min(1,Math.max(0,(x-a)/(b-a)));return k*k*(3-2*k)}};`;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s,c,next){
  return s==='three'?{url:'data:text/javascript,${encodeURIComponent(stub)}',shortCircuit:true}:next(s,c)}`));
const { lightAt } = await import('../js/daylight.js');

test('noon is brighter than midnight', () => {
  assert.ok(lightAt(720).sun > lightAt(0).sun);
  assert.ok(lightAt(720).fill > lightAt(0).fill);
  assert.ok(lightAt(0).fill >= 1);
});
test('the sun crosses the sky, so shadows change direction', () => {
  assert.ok(lightAt(480).position[0] > 0);
  assert.ok(lightAt(960).position[0] < 0);
  assert.deepEqual(lightAt(720).position, lightAt(720 + 1440).position);
});
const { glowAt } = await import('../js/daylight.js');
test('buildings glow only between 6 pm and 6 am', () => {
  for (const t of [360, 720, 1080]) assert.equal(glowAt(t), 0);
  assert.ok(glowAt(1140) > 0 && glowAt(300) > 0);
  assert.equal(glowAt(0), 1);
});
