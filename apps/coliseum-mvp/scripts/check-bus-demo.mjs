import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from '../dist/vendor/three.module.js';
import {OrbitControls} from '../dist/vendor/OrbitControls.js';
import {buildDemoPath, createRouteDemo} from '../dist/route-demo.js';

const readData = async name => JSON.parse(await readFile(new URL('../dist/data/' + name, import.meta.url)));
const [data, spec] = await Promise.all([readData('exposition-park-route.json'), readData('venue.json')]);
const {seat, landmarks, curve, rampProgress} = buildDemoPath(data, spec);
const gate = landmarks.find(({label}) => label.startsWith('Gate 29')).point;
assert.equal(data.destination.section, '126');
assert(seat.distanceTo(gate) > 80, 'Endpoint is in the bowl, not at Gate 29');
assert(curve.getPoint(1).distanceTo(seat) < 1e-8);
const samples = curve.getPoints(2000);
for (let i = 1; i < samples.length; i++) {
  const d = samples[i].clone().sub(samples[i - 1]);
  assert(Math.abs(d.y) <= .05 * Math.hypot(d.x, d.z) + 1e-8, 'No vertical jumps or steep segments in the schematic route');
}
assert(Math.abs(curve.getPoint(rampProgress / 2).y - spec.parameters.streetHeight - .06) < 1e-8, 'Outdoor approach stays level');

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
  const context = new THREE.Group(), root = new THREE.Group();
  root.add(context);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(100, 100));
  ground.name = 'park-ground';
  const shell = new THREE.Mesh(new THREE.BoxGeometry(1, 10, 1));
  shell.position.copy(curve.getPoint((1 + rampProgress) / 2));
  const originalMaterial = shell.material;
  context.add(ground, shell);
  demo.syncGround({root, components: {context}});
  assert(!ground.visible && shell.material === originalMaterial, 'Overview shows one ground layer without the schematic tunnel');
  const camera = new THREE.PerspectiveCamera(46, 450 / 800, .1, 2000);
  const input = new Canvas();
  const orbit = new OrbitControls(camera, input);
  demo.play(camera, orbit);
  assert(orbit.enabled);
  assert(shell.material.clipIntersection && shell.material.clippingPlanes.length === 6);
  assert(shell.material.clippingPlanes.every(p => p.distanceToPoint(shell.position) < 0), 'Corridor cut clears the path');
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
  const overviewArrows = scene.getObjectByName('yellow-overview-arrows');
  const eyeArrows = scene.getObjectByName('yellow-first-person-arrows');
  assert(overviewArrows.visible && !eyeArrows.visible);
  demo.setPerspective(true);
  assert(eyeArrows.visible && !overviewArrows.visible && eyeArrows.material.depthTest);
  const eye = new THREE.PerspectiveCamera();
  demo.firstPerson(eye);
  assert(Math.abs(eye.position.y - curve.getPoint(demo.progress).y - 1.23) < 1e-8);
  assert(demo.update(34, camera, orbit).arrived);
  assert(!demo.playing && orbit.enablePan);
  demo.setDemoVisible(false);
  assert(scene.getObjectByName('exposition-park-parking-map').visible, 'Overview map is independent of the demo');
  assert(shell.material === originalMaterial && !ground.visible, 'Leaving the tour restores architecture but not the duplicate ground');
  orbit.dispose();
} finally {
  globalThis.matchMedia = media;
  globalThis.fetch = realFetch;
  THREE.TextureLoader.prototype.loadAsync = loadAsync;
}
console.log('Checked Gate 29, Section 126 arrival, schematic grades, both arrow modes, and orbit during follow playback.');
