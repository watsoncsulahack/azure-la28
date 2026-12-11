import * as THREE from './vendor/three.module.js';

// Flat reference only. Other Exposition Park buildings are not reconstructed.
const HIDDEN_WHEN_MAP = new Set([
  'park-ground', 'hybrid-observed-ground',
  'north-context-drive', 'south-context-drive', 'east-context-drive', 'west-context-drive',
  'outer-grounds-loop', 'outer-promenade', 'east-approach-plaza',
  'north-approach-path', 'south-approach-path', 'west-approach-path'
]);

function demoSeat(spec) {
  const p = spec.parameters;
  const outer = [p.bowlLength / 2, p.bowlWidth / 2];
  const inner = [p.innerBowlLength / 2, p.innerBowlWidth / 2];
  const row = 23;
  const step = p.rimHeight / p.visualRows;
  const lerp = (a, b, t) => a + (b - a) * t;
  const t0 = row / p.visualRows, t1 = (row + 1) / p.visualRows;
  const r0 = [lerp(inner[0], outer[0] - 3.8, t0), lerp(inner[1], outer[1] - 3.8, t0)];
  const r1 = [lerp(inner[0], outer[0] - 3.8, t1), lerp(inner[1], outer[1] - 3.8, t1)];
  const rx = lerp(r0[0], r1[0], .62), rz = lerp(r0[1], r1[1], .62);
  const a = -0.61;
  return {
    x: rx * Math.cos(a), y: (row + 1) * step + .67, z: rz * Math.sin(a), a, rx, rz,
    row: 24, seat: 12, section: 'Lower east bowl'
  };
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
  const response = await fetch('./data/exposition-park-route.json?v=demo1');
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

  const seat = demoSeat(spec);
  const stop = route.stops['expo-park-usc'];
  const y = street + .72;
  const points = [
    new THREE.Vector3(stop.model.x, y, stop.model.z),
    new THREE.Vector3(stop.model.x, y, -360),
    new THREE.Vector3(stop.model.x - 8, y, -210),
    new THREE.Vector3(168, y, -96),
    new THREE.Vector3(188, y, -8),
    new THREE.Vector3(150, y, 2),
    new THREE.Vector3(124, street + 2.4, -10),
    new THREE.Vector3(104, seat.y - 1.1, -24),
    new THREE.Vector3(seat.x, seat.y + .2, seat.z)
  ];
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal', .35);
  const samples = curve.getPoints(180);
  const routeMesh = new THREE.Mesh(ribbonGeometry(samples, 7.5), new THREE.MeshBasicMaterial({
    color: '#e7bd75', toneMapped: false, side: THREE.DoubleSide, transparent: true, opacity: .92, depthWrite: false
  }));
  routeMesh.renderOrder = 3;
  routeMesh.name = 'bus-to-seat-route';
  const stopMark = pin('#15232c', 16);
  stopMark.position.set(stop.model.x, y, stop.model.z);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(9, 28), new THREE.MeshBasicMaterial({color: '#15232c', toneMapped: false}));
  disc.rotation.x = -Math.PI / 2; disc.position.set(stop.model.x, y + .05, stop.model.z);
  const seatMark = pin('#e7bd75', 14);
  seatMark.position.set(seat.x, seat.y, seat.z);
  const seatBox = new THREE.Mesh(new THREE.BoxGeometry(.55, .55, .5), new THREE.MeshBasicMaterial({color: '#fff4d2', toneMapped: false}));
  seatBox.position.set(seat.x, seat.y, seat.z);
  const traveler = pin('#9f3037', 8);
  traveler.position.copy(points[0]);
  const group = new THREE.Group();
  group.name = 'bus-to-seat-demo';
  group.add(routeMesh, stopMark, disc, seatMark, seatBox, traveler);
  scene.add(group);

  const reduceMotion = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const duration = reduceMotion ? 0.01 : 20;
  let playing = false, elapsed = 0, mapVisible = true;
  const look = new THREE.Vector3();
  const cam = new THREE.Vector3();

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
  function frameAt(u, camera) {
    const travel = curve.getPointAt(u);
    traveler.position.copy(travel);
    traveler.scale.setScalar(u > .84 ? 1 : 1.8);
    const ahead = curve.getPointAt(Math.min(1, u + .045));
    if (u < .14) {
      const k = u / .14;
      cam.set(stop.model.x - 40, street + 260 - k * 80, stop.model.z + 70);
      look.copy(travel).lerp(new THREE.Vector3(40, street, -180), k);
    } else if (u < .86) {
      const back = curve.getPointAt(Math.max(0, u - .035));
      cam.set(back.x - 22, back.y + 26, back.z + 30);
      look.copy(ahead);
    } else {
      const k = (u - .86) / .14;
      const follow = curve.getPointAt(.86);
      cam.set(follow.x - 22, follow.y + 26, follow.z + 30).lerp(new THREE.Vector3(seat.x - 11, seat.y + 4.2, seat.z + 9), k);
      look.copy(ahead).lerp(new THREE.Vector3(seat.x, seat.y + .3, seat.z), k);
    }
    camera.position.copy(cam);
    camera.lookAt(look);
    camera.updateMatrixWorld();
  }
  function caption(u) {
    if (u < .16) return ['Expo Park/USC stop', 'Schematic demo on the Coliseum parking diagram. Other buildings are not modeled.'];
    if (u < .55) return ['Crossing Exposition Park', 'Flat diagram only — museums and lots are not 3D buildings.'];
    if (u < .78) return ['Peristyle entrance', 'Into the Coliseum. This is not a verified pedestrian route.'];
    if (u < .98) return ['Lower east bowl', 'Row 24 · seat 12 in the reconstructed bowl.'];
    return ['Arrived at the seat', 'Lower east bowl · row 24 · seat 12. Diagram route, not an official ticket map.'];
  }
  function arrivalPlayer() {
    const aisle = Math.round(seat.a / (Math.PI * 2 / 36)) * (Math.PI * 2 / 36);
    const radius = .9;
    return {
      position: [seat.rx * radius * Math.cos(aisle), seat.y - .67, seat.rz * radius * Math.sin(aisle)],
      yaw: aisle + Math.PI, pitch: -.12
    };
  }

  return {
    route, seat, stop,
    get playing() { return playing; },
    get mapVisible() { return mapVisible; },
    syncGround, setMapVisible,
    play() { playing = true; elapsed = 0; setMapVisible(true); },
    stopPlayback() { playing = false; },
    update(dt, camera, controls) {
      if (!playing) return null;
      elapsed += dt;
      const t = duration <= .02 ? 1 : Math.min(1, elapsed / duration);
      frameAt(t, camera);
      controls.target.copy(look);
      const [title, detail] = caption(t);
      const arrived = elapsed >= duration;
      if (arrived) {
        playing = false;
        const damping = controls.enableDamping;
        controls.enableDamping = false;
        controls.enabled = true;
        controls.update();
        controls.enableDamping = damping;
      }
      return {title, detail, arrived, player: arrivalPlayer()};
    }
  };
}
