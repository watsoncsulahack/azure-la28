import * as THREE from './vendor/three.module.js';

// Flat reference only. Other Exposition Park buildings are not reconstructed.
const HIDDEN_WHEN_MAP = new Set([
  'park-ground', 'hybrid-observed-ground',
  'north-context-drive', 'south-context-drive', 'east-context-drive', 'west-context-drive',
  'outer-grounds-loop', 'outer-promenade', 'east-approach-plaza',
  'north-approach-path', 'south-approach-path', 'west-approach-path'
]);

export function buildDemoPath(route, spec) {
  const {streetHeight, peristyleX, peristyleDepth} = spec.parameters;
  const y = streetHeight + .32;
  const {stadiumCenterPx: [sx, sy], metersPerPixelX, metersPerPixelZ} = route.alignment;
  const landmarks = route.approach.map(({pixel: [x, z], label}) => ({
    label, point: new THREE.Vector3((x - sx) * metersPerPixelX, y, (z - sy) * metersPerPixelZ)
  }));
  const seat = {x: peristyleX - peristyleDepth / 2 - .9, y, z: 0};
  const approach = [...landmarks.map(({point}) => point),
    new THREE.Vector3(197, y, -44), new THREE.Vector3(202, y, -12),
    new THREE.Vector3(194, y, 0), new THREE.Vector3(seat.x, y, seat.z)];
  return {seat, landmarks, curve: new THREE.CatmullRomCurve3(approach, false, 'catmullrom', .05)};
}

function ribbonGeometry(points, width) {
  const side = new THREE.Vector3();
  const verts = [];
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)], next = points[Math.min(points.length - 1, i + 1)];
    side.set(next.x - prev.x, 0, next.z - prev.z);
    if (side.lengthSq() < 1e-8) side.set(1, 0, 0);
    side.normalize().multiplyScalar(width / 2);
    const p = points[i];
    verts.push(p.x + side.z, p.y, p.z - side.x, p.x - side.z, p.y, p.z + side.x);
  }
  const positions = [];
  for (let i = 0; i < points.length - 1; i++) {
    const o = i * 6;
    const a = verts.slice(o, o + 3), b = verts.slice(o + 3, o + 6), c = verts.slice(o + 6, o + 9), d = verts.slice(o + 9, o + 12);
    positions.push(...a, ...c, ...b, ...b, ...c, ...d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function wheelchairMarker() {
  const group = new THREE.Group();
  const body = new THREE.MeshBasicMaterial({color: '#9f3037', toneMapped: false});
  const metal = new THREE.MeshBasicMaterial({color: '#d7dde2', toneMapped: false});
  const seat = new THREE.Mesh(new THREE.BoxGeometry(.46, .06, .42), body);
  seat.position.set(0, .52, 0);
  const back = new THREE.Mesh(new THREE.BoxGeometry(.46, .42, .05), body);
  back.position.set(0, .74, .2);
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(.28, .28, .06, 16), metal);
  wheel.rotation.z = Math.PI / 2;
  const left = wheel.clone(); left.position.set(-.28, .28, 0);
  const right = wheel.clone(); right.position.set(.28, .28, 0);
  const caster = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, .05, 10), metal);
  caster.rotation.z = Math.PI / 2; caster.position.set(0, .08, -.28);
  group.add(seat, back, left, right, caster);
  return group;
}

function pin(color, height) {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({color, toneMapped: false, depthTest: true});
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.35, .35, height, 8), mat);
  pole.position.y = height / 2;
  const head = new THREE.Mesh(new THREE.SphereGeometry(2.4, 16, 12), mat);
  head.position.y = height;
  group.add(pole, head);
  return group;
}

export async function createRouteDemo({scene, spec, renderer}) {
  const response = await fetch('./data/exposition-park-route.json?v=demo2');
  if (!response.ok) throw Error('Parking diagram could not be loaded.');
  const route = await response.json();
  const align = route.alignment;
  const [imgW, imgH] = route.imageSizePx;
  const [sx, sy] = align.stadiumCenterPx;
  const planeW = imgW * align.metersPerPixelX;
  const planeH = imgH * align.metersPerPixelZ;
  const stadiumLocalX = (sx - imgW / 2) * align.metersPerPixelX;
  const stadiumLocalY = (imgH / 2 - sy) * align.metersPerPixelZ;
  const hw = planeW / 2, hh = planeH / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh); shape.lineTo(hw, -hh); shape.lineTo(hw, hh); shape.lineTo(-hw, hh); shape.closePath();
  const hole = new THREE.Path();
  hole.absellipse(stadiumLocalX, stadiumLocalY, align.bowlLengthM / 2 + 8, align.bowlWidthM / 2 + 8, 0, Math.PI * 2, true, 0);
  shape.holes.push(hole);
  const geo = new THREE.ShapeGeometry(shape, 64);
  const pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) + hw) / planeW;
    uv[i * 2 + 1] = (pos.getY(i) + hh) / planeH;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const texture = await new THREE.TextureLoader().loadAsync('./data/' + route.image + '?v=demo1');
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const mapMesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({map: texture, toneMapped: false, side: THREE.FrontSide}));
  mapMesh.name = 'exposition-park-parking-map';
  mapMesh.rotation.x = -Math.PI / 2;
  const street = spec.parameters.streetHeight;
  mapMesh.position.set(-stadiumLocalX, street + .28, stadiumLocalY);
  mapMesh.renderOrder = 2;
  scene.add(mapMesh);

  const {seat, landmarks, curve} = buildDemoPath(route, spec);
  const start = landmarks[0].point;
  const gate = landmarks.at(-1).point;
  const gateProgress = curve.getLengths(landmarks.length + 3)[landmarks.length - 1] / curve.getLength();
  const samples = curve.getPoints(240);
  const routeMesh = new THREE.Mesh(ribbonGeometry(samples, 2.4), new THREE.MeshBasicMaterial({
    color: '#e7bd75', toneMapped: false, side: THREE.DoubleSide, transparent: true, opacity: .94, depthWrite: false
  }));
  routeMesh.renderOrder = 3;
  routeMesh.name = 'bus-to-seat-route';
  const stopMark = pin('#15232c', 16);
  stopMark.position.copy(start);
  const gateMark = pin('#285a8a', 5);
  gateMark.position.copy(gate);
  const seatMark = pin('#e7bd75', 3);
  seatMark.position.set(seat.x, seat.y, seat.z + 1.1);
  const seatBox = new THREE.Mesh(new THREE.BoxGeometry(2.2, .08, 1.6), new THREE.MeshBasicMaterial({color: '#285a8a', toneMapped: false}));
  seatBox.position.set(seat.x, seat.y - .05, seat.z);
  const traveler = wheelchairMarker();
  traveler.position.copy(start);
  const group = new THREE.Group();
  group.name = 'bus-to-seat-demo';
  group.add(routeMesh, stopMark, gateMark, seatMark, seatBox, traveler);
  scene.add(group);

  const reduceMotion = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const duration = reduceMotion ? 0.01 : 34;
  let playing = false, elapsed = 0, mapVisible = true, followReady = false;
  const lastTravel = new THREE.Vector3();
  const eye = new THREE.Vector3();

  function syncGround(model) {
    model?.root?.traverse(obj => {
      if (HIDDEN_WHEN_MAP.has(obj.name)) obj.visible = !mapVisible;
    });
  }
  function setMapVisible(on) {
    mapVisible = on;
    mapMesh.visible = on;
    group.visible = on;
  }
  function follow(camera, controls, u, reset) {
    const travel = curve.getPointAt(u);
    traveler.position.copy(travel);
    const heading = curve.getTangentAt(u);
    traveler.rotation.y = Math.atan2(-heading.x, -heading.z);
    eye.set(travel.x, travel.y + 1.35, travel.z);
    controls.enabled = true;
    controls.enablePan = !playing;
    if (reset || !followReady) {
      controls.target.copy(eye);
      camera.position.set(travel.x - 16, travel.y + 8, travel.z + 18);
      camera.lookAt(eye);
      const damping = controls.enableDamping;
      controls.enableDamping = false;
      controls.update();
      controls.enableDamping = damping;
      followReady = true;
    } else {
      // Translate both ends of the orbit rig; pointer rotation and pinch zoom survive each frame.
      const delta = travel.clone().sub(lastTravel);
      camera.position.add(delta);
      controls.target.add(delta);
      controls.update();
    }
    lastTravel.copy(travel);
    camera.updateMatrixWorld();
  }
  function caption(u) {
    if (u < .13) return ['Expo Park/USC transit stop', 'Drag to look around while the chair follows the schematic route.'];
    if (u < gateProgress - .055) return ['Exposition Park', 'Illustrative approach on the parking diagram. Curb ramps and crossings are not verified.'];
    if (u < gateProgress + .035) return ['Gate 29', 'The Coliseum’s designated ADA entrance. An Accessible Services kiosk is just inside.'];
    if (u < 1) return ['Street-level concourse', 'No modeled stairs. The demo bay illustrates street-level seating, not a mapped tunnel or ticket.'];
    return ['Arrived at the demo seating bay', 'Illustrative wheelchair space, not an actual ticket location or verified route.'];
  }

  return {
    route, seat,
    get playing() { return playing; },
    get mapVisible() { return mapVisible; },
    syncGround, setMapVisible,
    play(camera, controls) {
      playing = true; elapsed = 0; followReady = false; setMapVisible(true);
      if (camera && controls) follow(camera, controls, 0, true);
    },
    stopPlayback(controls) { playing = false; if (controls) controls.enablePan = true; },
    update(dt, camera, controls) {
      if (!playing) return null;
      elapsed += dt;
      const t = duration <= .02 ? 1 : Math.min(1, elapsed / duration);
      follow(camera, controls, t, false);
      const [title, detail] = caption(t);
      const arrived = elapsed >= duration;
      if (arrived) this.stopPlayback(controls);
      return {title, detail, arrived, player: {position: [seat.x, seat.y, seat.z], yaw: Math.PI / 2, pitch: -.04}};
    }
  };
}
