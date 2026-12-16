import * as THREE from './vendor/three.module.js';

// Replace the stock context ground instead of drawing a second surface over it.
const HIDDEN_WHEN_MAP = new Set([
  'park-ground', 'hybrid-observed-ground',
  'north-context-drive', 'south-context-drive', 'east-context-drive', 'west-context-drive',
  'outer-grounds-loop', 'outer-promenade', 'east-approach-plaza',
  'north-approach-path', 'south-approach-path', 'west-approach-path'
]);
const up = new THREE.Vector3(0, 1, 0);
const yellow = '#ffce37';
const width = 4.4;
const scale = new THREE.Vector3(1, 1, 1);

export function buildDemoPath(route, spec, marker) {
  const y = spec.parameters.streetHeight + .06;
  const {stadiumCenterPx: [sx, sy], metersPerPixelX, metersPerPixelZ} = route.alignment;
  const landmarks = route.approach.map(({pixel: [x, z], label}) => ({
    label, point: new THREE.Vector3((x - sx) * metersPerPixelX, y, (z - sy) * metersPerPixelZ)
  }));
  const [x, height, z] = marker?.position ?? route.destination.chartMarker;
  const seat = new THREE.Vector3(x, height - 1.8 + .06, z);
  const rampStart = new THREE.Vector3(125, y, -114);
  const heading = seat.clone().sub(rampStart).setY(0).normalize();
  const landing = seat.clone().addScaledVector(heading, -2.5);
  const outside = [...landmarks.map(({point}) => point),
    new THREE.Vector3(192, y, -73), new THREE.Vector3(171, y, -86),
    new THREE.Vector3(147, y, -102), rampStart];
  const curve = new THREE.CurvePath();
  let cursor = outside[0];
  for (let i = 1; i < outside.length - 1; i++) {
    // Round turns locally, without cutting widely across lots or other buildings.
    const corner = outside[i];
    const inPoint = corner.clone().lerp(cursor, Math.min(.15, 1.6 / corner.distanceTo(cursor)));
    const outPoint = corner.clone().lerp(outside[i + 1], Math.min(.15, 1.6 / corner.distanceTo(outside[i + 1])));
    curve.add(new THREE.LineCurve3(cursor, inPoint));
    curve.add(new THREE.QuadraticBezierCurve3(inPoint, corner, outPoint));
    cursor = outPoint;
  }
  curve.add(new THREE.LineCurve3(cursor, rampStart));
  const rampProgress = curve.getLength();
  curve.add(new THREE.LineCurve3(rampStart, landing));
  curve.add(new THREE.LineCurve3(landing, seat));
  return {seat, landmarks, curve, rampStart, landing, heading, rampProgress: rampProgress / curve.getLength()};
}

function ribbonGeometry(points, span, raise = 0) {
  const side = new THREE.Vector3();
  const verts = [];
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)], next = points[Math.min(points.length - 1, i + 1)];
    side.set(next.x - prev.x, 0, next.z - prev.z).normalize().multiplyScalar(span / 2);
    const p = points[i];
    verts.push([p.x + side.z, p.y + raise, p.z - side.x], [p.x - side.z, p.y + raise, p.z + side.x]);
  }
  const positions = [];
  for (let i = 0; i < verts.length - 2; i += 2) {
    const [a, b, c, d] = verts.slice(i, i + 4);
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

function pin(color, height, size) {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({color, toneMapped: false});
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, height, 8), mat);
  pole.position.y = height / 2;
  const head = new THREE.Mesh(new THREE.SphereGeometry(size, 12, 10), mat);
  head.position.y = height;
  group.add(pole, head);
  return group;
}

function arrows(curve, tangent, {spacing, size, raise, overview}) {
  const shape = new THREE.Shape();
  shape.moveTo(-.23, -.69); shape.lineTo(.23, -.69); shape.lineTo(.23, -.08);
  shape.lineTo(.55, -.08); shape.lineTo(0, .68); shape.lineTo(-.55, -.08);
  shape.lineTo(-.23, -.08); shape.closePath();
  const geo = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({color: yellow, side: THREE.DoubleSide, toneMapped: false,
    depthTest: !overview, depthWrite: !overview, ...(overview ? {transparent: true} : {})});
  const count = Math.floor((curve.getLength() - 3) / spacing);
  const result = new THREE.InstancedMesh(geo, mat, count);
  const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion();
  for (let i = 0; i < count; i++) {
    const t = (i + 1) * spacing / curve.getLength(), pos = curve.getPoint(t);
    const d = tangent(t);
    scale.setScalar(size);
    rotation.setFromAxisAngle(up, Math.atan2(-d.x, -d.z));
    pos.y += raise;
    result.setMatrixAt(i, matrix.compose(pos, rotation, scale));
  }
  result.name = overview ? 'yellow-overview-arrows' : 'yellow-first-person-arrows';
  if (overview) result.renderOrder = 4;
  return result;
}

function createConnection(path) {
  const {rampStart, landing, heading, seat} = path;
  const side = new THREE.Vector3(-heading.z, 0, heading.x);
  const end = seat.clone().addScaledVector(heading, 2);
  const group = new THREE.Group();
  group.name = 'schematic-section-126-access-connection';
  // Draw a single solid surface for the ramp and the landing. The level
  // approach is the diagram itself, not another coplanar pavement overlay.
  const floor = new THREE.Mesh(ribbonGeometry([rampStart, landing, end], width),
    new THREE.MeshBasicMaterial({color: '#aaada7', side: THREE.DoubleSide}));
  group.add(floor);
  const bay = new THREE.Mesh(ribbonGeometry([landing, end], 2.8, .018),
    new THREE.MeshBasicMaterial({color: '#245f99', side: THREE.DoubleSide}));
  group.add(bay);
  const railMat = new THREE.MeshBasicMaterial({color: '#33566d'});
  for (const sign of [-1, 1]) {
    const edge = p => p.clone().addScaledVector(side, sign * width * .47).addScaledVector(up, .8);
    const points = [rampStart, landing, end].map(edge);
    const post = new THREE.CylinderGeometry(.045, .045, .79, 6);
    for (let t = 0; t <= 1.001; t += 1 / 16) {
      const column = new THREE.Mesh(post, railMat);
      column.position.copy(points[0]).lerp(points[1], t).addScaledVector(up, -.4);
      group.add(column);
    }
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, a.distanceTo(b), 6), railMat);
      rail.position.copy(a).lerp(b, .5);
      rail.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
      group.add(rail);
    }
  }
  // The model has no surveyed tunnel geometry. Cut a demo-only rectangular
  // opening; never modify the venue's exported geometry or ticket graph.
  const plane = (normal, p) => new THREE.Plane().setFromNormalAndCoplanarPoint(normal, p);
  const planes = [
    plane(heading.clone().negate(), rampStart), plane(heading, end),
    plane(side, rampStart.clone().addScaledVector(side, width / 2)),
    plane(side.clone().negate(), rampStart.clone().addScaledVector(side, -width / 2)),
    plane(up.clone().negate(), rampStart.clone().addScaledVector(up, -.3)),
    plane(up, end.clone().addScaledVector(up, 3.6))
  ];
  const bounds = new THREE.Box3().setFromPoints([rampStart, end]).expandByVector(new THREE.Vector3(3, 4, 3));
  const clipped = new Map(), originals = new Map();
  const clone = mat => {
    if (!clipped.has(mat)) {
      const copy = mat.clone();
      copy.clippingPlanes = planes;
      copy.clipIntersection = true;
      clipped.set(mat, copy);
    }
    return clipped.get(mat);
  };
  const bbox = new THREE.Box3();
  function sync(model, on) {
    for (const [mesh, material] of originals) mesh.material = material;
    originals.clear();
    group.visible = on;
    if (!on || !model) return;
    model.root.updateMatrixWorld(true);
    for (const component of ['context', 'bowl', 'circulation', 'peristyle', 'seats']) {
      model.components[component]?.traverse(mesh => {
        if (!mesh.isMesh || HIDDEN_WHEN_MAP.has(mesh.name)) return;
        if (mesh.isInstancedMesh && mesh.boundingBox === null) mesh.computeBoundingBox();
        if (mesh.geometry.boundingBox === null) mesh.geometry.computeBoundingBox();
        bbox.copy(mesh.isInstancedMesh ? mesh.boundingBox : mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
        if (!bounds.intersectsBox(bbox)) return;
        originals.set(mesh, mesh.material);
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map(clone) : clone(mesh.material);
      });
    }
  }
  return {group, sync};
}

export async function createRouteDemo({scene, spec, renderer, marker}) {
  const response = await fetch('./data/exposition-park-route.json?v=demo3');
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
  hole.absellipse(stadiumLocalX, stadiumLocalY, align.bowlLengthM / 2, align.bowlWidthM / 2, 0, Math.PI * 2, true, 0);
  shape.holes.push(hole);
  const geo = new THREE.ShapeGeometry(shape, 64);
  const pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) + hw) / planeW;
    uv[i * 2 + 1] = (pos.getY(i) + hh) / planeH;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const texture = await new THREE.TextureLoader().loadAsync('./data/' + route.image);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const mapMesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({map: texture, toneMapped: false}));
  mapMesh.name = 'exposition-park-parking-map';
  mapMesh.rotation.x = -Math.PI / 2;
  mapMesh.position.set(-stadiumLocalX, spec.parameters.streetHeight - .04, stadiumLocalY);
  scene.add(mapMesh);

  const path = buildDemoPath(route, spec, marker);
  const {curve, seat, landmarks, rampProgress, heading} = path;
  const tangent = t => curve.getPoint(Math.min(1, t + .0005)).sub(curve.getPoint(Math.max(0, t - .0005))).normalize();
  const start = landmarks[0].point;
  const gate = landmarks.at(-1).point;
  let gateProgress = 0, nearest = Infinity;
  for (let i = 0; i <= 1000; i++) {
    const t = i / 1000, distance = curve.getPoint(t).distanceToSquared(gate);
    if (distance < nearest) { nearest = distance; gateProgress = t; }
  }
  const overviewArrows = arrows(curve, tangent, {spacing: 12, size: 4.5, raise: .5, overview: true});
  const eyeArrows = arrows(curve, tangent, {spacing: 4, size: 1.15, raise: .29, overview: false});
  const stopMark = pin('#15232c', 3.5, 1.2);
  stopMark.position.copy(start).add(new THREE.Vector3(2.2, 0, 0));
  const gateMark = pin('#285a8a', 3, 1);
  gateMark.position.copy(gate).add(new THREE.Vector3(1.6, 0, 1.6));
  const traveler = wheelchairMarker();
  const bayMark = pin('#245f99', 1.9, .32);
  bayMark.position.copy(seat).addScaledVector(new THREE.Vector3(-heading.z, 0, heading.x), 1.55);
  const connection = createConnection(path);
  const group = new THREE.Group();
  group.name = 'bus-to-seat-demo';
  group.add(overviewArrows, eyeArrows, stopMark, gateMark, connection.group, bayMark, traveler);
  group.visible = false;
  scene.add(group);
  renderer.localClippingEnabled = true;

  const duration = 38;
  const reduceMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let playing = false, progress = 0, mapVisible = true, demoVisible = false;
  let followReady = false, model, lastModel;
  const groundVisibility = new Map();
  const lastTravel = new THREE.Vector3();
  const target = new THREE.Vector3();
  const foot = new THREE.Vector3();
  eyeArrows.visible = false;

  function syncGround(next = model) {
    if (next !== lastModel || !mapVisible) {
      for (const [mesh, visible] of groundVisibility) mesh.visible = visible;
      groundVisibility.clear();
    }
    lastModel = model = next;
    if (mapVisible) model?.root?.traverse(obj => {
      if (!HIDDEN_WHEN_MAP.has(obj.name) || groundVisibility.has(obj)) return;
      groundVisibility.set(obj, obj.visible);
      obj.visible = false;
    });
    connection.sync(model, demoVisible);
  }
  function setMapVisible(on) {
    mapVisible = on;
    mapMesh.visible = on;
    syncGround();
  }
  function setDemoVisible(on) {
    demoVisible = on;
    group.visible = on;
    connection.sync(model, on);
  }
  function setPerspective(first) {
    overviewArrows.visible = !first;
    eyeArrows.visible = first;
    traveler.visible = !first;
  }
  function positionAt(t) {
    foot.copy(curve.getPoint(t));
    traveler.position.copy(foot);
    const d = tangent(t);
    traveler.rotation.y = Math.atan2(-d.x, -d.z);
    return d;
  }
  function follow(camera, controls) {
    target.set(foot.x, foot.y + 1.1, foot.z);
    controls.enablePan = !playing;
    if (!followReady) {
      controls.target.copy(target);
      camera.position.set(foot.x - 15, foot.y + 10, foot.z + 19);
      camera.lookAt(target);
      const damping = controls.enableDamping;
      controls.enableDamping = false;
      controls.update();
      controls.enableDamping = damping;
      followReady = true;
    } else {
      // Translate the orbit rig without resetting the user's rotation or zoom.
      const delta = foot.clone().sub(lastTravel);
      camera.position.add(delta);
      controls.target.add(delta);
      controls.update();
    }
    lastTravel.copy(foot);
    camera.updateMatrixWorld();
  }
  function firstPerson(camera, yaw = 0, pitch = -.07) {
    const d = tangent(progress);
    const angle = Math.atan2(d.x, d.z) + yaw;
    camera.position.copy(foot).addScaledVector(up, 1.23);
    camera.lookAt(camera.position.x + Math.sin(angle), camera.position.y + Math.tan(pitch), camera.position.z + Math.cos(angle));
    camera.updateMatrixWorld();
  }
  function frame() {
    let title, detail;
    if (progress === 1) [title, detail] = ['Arrived at Section 126', 'Schematic wheelchair bay beside a chart-marked seating area. Not an assigned ticket or verified route.'];
    else if (progress >= rampProgress) [title, detail] = ['Section 126 approach', 'Illustrative ramp and opening. Actual street-level tunnels are not surveyed in this model.'];
    else if (progress >= gateProgress - .04) [title, detail] = ['Gate 29', 'The Coliseum’s designated ADA entrance. The simulated route continues to a Section 126 bay.'];
    else if (progress >= .13) [title, detail] = ['Exposition Park', 'Illustrative approach. Crossings and curb ramps are not verified.'];
    else [title, detail] = ['Expo Park/USC transit stop', 'Tour starts at the Metro E Line station. Yellow arrows show the simulated path.'];
    return {title, detail, progress, arrived: progress === 1, player: {position: foot.toArray(), yaw: Math.atan2(-heading.x, -heading.z), pitch: -.08}};
  }
  return {
    route, seat, landmarks,
    get playing() { return playing; },
    get progress() { return progress; },
    get mapVisible() { return mapVisible; },
    syncGround, setMapVisible, setDemoVisible, setPerspective, firstPerson,
    resetFollow() { followReady = false; },
    seek(value, camera, controls) {
      progress = THREE.MathUtils.clamp(value, 0, 1);
      positionAt(progress);
      if (camera && controls) follow(camera, controls);
      return frame();
    },
    play(camera, controls, restart = true) {
      if (restart || progress === 1) progress = 0;
      playing = true;
      followReady = false;
      if (!mapVisible) setMapVisible(true);
      if (!demoVisible) setDemoVisible(true);
      return this.seek(progress, camera, controls);
    },
    stopPlayback(controls) { playing = false; if (controls) controls.enablePan = true; },
    update(dt, camera, controls) {
      if (!playing) return null;
      const next = reduceMotion ? 1 : Math.min(1, progress + dt / duration);
      if (next === 1) this.stopPlayback(controls);
      return this.seek(next, camera, controls);
    }
  };
}
