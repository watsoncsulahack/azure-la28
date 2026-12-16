import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from '../dist/vendor/three.module.js';
import {OrbitControls} from '../dist/vendor/OrbitControls.js';
import {buildDemoPath, createRouteDemo} from '../dist/route-demo.js';

const readData = async name => JSON.parse(await readFile(new URL('../dist/data/' + name, import.meta.url)));
const [data, spec] = await Promise.all([readData('exposition-park-route.json'), readData('venue.json')]);
const {seat, landmarks, curve} = buildDemoPath(data, spec);
assert(landmarks.some(({label}) => label.startsWith('Gate 29')));
assert(curve.getPoints(1000).every(({y}) => Math.abs(y - seat.y) < 1e-8), 'Demo uses one level');
assert(curve.getPointAt(1).distanceTo(new THREE.Vector3(seat.x, seat.y, seat.z)) < 1e-8);
assert(seat.x > spec.parameters.peristyleX - spec.parameters.peristyleDepth / 2 - 2, 'Stop before the stairs');

class Canvas extends EventTarget {
  clientWidth = 450;
  clientHeight = 800;
  style = {};
  getRootNode() { return this; }
  setPointerCapture() {}
  releasePointerCapture() {}
  drag(type, x, y) {
    const event = new Event(type, {cancelable: true});
    Object.assign(event, {pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y});
    this.dispatchEvent(event);
  }
}
const media = globalThis.matchMedia, realFetch = globalThis.fetch;
const loadAsync = THREE.TextureLoader.prototype.loadAsync;
try {
  globalThis.matchMedia = () => ({matches: false});
  globalThis.fetch = async () => ({ok: true, json: async () => data});
  THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
  const scene = new THREE.Scene();
  const demo = await createRouteDemo({scene, spec, renderer: {capabilities: {getMaxAnisotropy: () => 1}}});
  const camera = new THREE.PerspectiveCamera(46, 450 / 800, .1, 2000);
  const input = new Canvas();
  const orbit = new OrbitControls(camera, input);
  demo.play(camera, orbit);
  assert(orbit.enabled);
  const initialTarget = orbit.target.clone();
  const initialOffset = camera.position.clone().sub(orbit.target);
  input.drag('pointerdown', 120, 120);
  input.drag('pointermove', 220, 160);
  input.drag('pointerup', 220, 160);
  const chosenOffset = camera.position.clone().sub(orbit.target);
  assert(chosenOffset.distanceTo(initialOffset) > 1, 'Drag rotates during playback');
  assert(!demo.update(5, camera, orbit).arrived);
  assert(orbit.target.distanceTo(initialTarget) > 40, 'Camera tracks the chair');
  assert(camera.position.clone().sub(orbit.target).distanceTo(chosenOffset) < 1e-8, 'Tracking preserves user rotation');
  assert(demo.update(30, camera, orbit).arrived);
  assert(!demo.playing && orbit.enablePan);
  orbit.dispose();
} finally {
  globalThis.matchMedia = media;
  globalThis.fetch = realFetch;
  THREE.TextureLoader.prototype.loadAsync = loadAsync;
}
console.log('Checked Gate 29, level approach, arrival, follow camera and orbit during playback.');
