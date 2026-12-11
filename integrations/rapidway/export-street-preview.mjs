import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';

const [source, output] = process.argv.slice(2);
assert(source && output, 'Usage: node export-street-preview.mjs ROUTE_DATA OUTPUT');
const routeData = JSON.parse(await readFile(source, 'utf8'));
assert.equal(routeData.modelVersion, '0.4.7');
assert.equal(routeData.frame, 'coliseum-floor-datum-xyz-m');
assert.equal(routeData.routePolicy, 'circulation-only-v1');

// Only export the curated, same-floor East Plaza → Peristyle segment.
// The generic preview intentionally does not adopt the seating inventory or
// infer connections, grades or accessibility from the architectural model.
const venueId = 'coliseum-east-approach-preview';
const floorId = 'street';
const entrance = 'east-plaza';
const terrace = 'east-terrace';
const waypoints = [entrance, terrace].map(id => {
  const node = routeData.nodes.find(item => item.id === id);
  assert(node && node.floor === floorId, `Expected ${id} on ${floorId}`);
  assert(node.position.length === 3 && node.position.every(Number.isFinite));
  const [x, y, z] = node.position;
  return {
    id, venueId, floorId, name: node.name,
    type: id === entrance ? 'entrance' : 'landmark',
    position: {x, y, z},
  };
});
const edge = routeData.edges.find(item => item.id === 'east-terrace--east-plaza');
assert(edge && edge.from === terrace && edge.to === entrance && edge.stairs === false);
assert(Number.isFinite(edge.length) && edge.length > 0);
const createdAt = '2026-12-10T00:00:00Z';
const venuePackage = {
  schemaVersion: 1,
  venueVerified: false,
  venue: {
    id: venueId,
    name: 'Coliseum East Approach (preview)',
    description: 'Coliseum Explorer 0.4.7 model-based segment, not surveyed or field-verified.',
    isGeoreferenced: false,
    revision: 1,
  },
  floorId,
  coordinateReference: 'Coliseum 0.4.7 floor datum: schematic east, schematic north, up, in metres. Street plane Z=0. No surveyed global alignment.',
  spatialPreviewFrame: 'local-enu-metres-v1',
  createdAt,
  updatedAt: createdAt,
  firstRouteAt: null,
  waypoints,
  edges: [{
    id: edge.id, venueId, fromWaypointId: edge.from, toWaypointId: edge.to,
    distanceMeters: edge.length, gradePercent: null, type: 'walkway',
    isBidirectional: true, isOpen: true, isVerified: false,
  }],
  destinations: [{
    id: 'peristyle-terrace', venueId, waypointId: terrace,
    name: 'Peristyle terrace', isTemporary: false, isActive: true,
  }],
  waypointMetadata: {},
};
await writeFile(output, `${JSON.stringify(venuePackage, null, 2)}\n`);
console.log('Exported Coliseum East Approach as an unverified single-floor package.');
