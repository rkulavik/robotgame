import * as THREE from 'three';
import { createBlockFaceTexture } from './textures.js';

export const CELL_SIZE = 0.85; // Physical size of each cube unit in meters

/**
 * Polyomino catalog — heavy machined aerospace blocks ("reverse Tetris")
 * Coordinates are integer [x, y, z] offsets in local block space.
 */
export const BLOCK_TYPES = [
  {
    id: 'mono',
    name: 'Core Cube',
    short: '1×1',
    cubes: [[0, 0, 0]],
    mass: 120,
    color: '#3885c4',
    accent: '#7cd1ff',
    difficulty: 'Light (Unanchored OK)',
  },
  {
    id: 'domino',
    name: 'Twin Beam',
    short: '1×2',
    cubes: [
      [0, 0, 0],
      [1, 0, 0],
    ],
    mass: 260,
    color: '#d49a28',
    accent: '#ffd875',
    difficulty: 'Medium (Careful Unanchored)',
  },
  {
    id: 'tristep',
    name: 'Tri-Step Stair',
    short: 'L-3',
    // Exact shape described by the user: two squares on bottom and one on top (stair step!)
    cubes: [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
    ],
    mass: 420,
    color: '#d96328',
    accent: '#ff9d69',
    difficulty: 'Heavy (Anchor Recommended!)',
  },
  {
    id: 'bar3',
    name: 'Triple Girder',
    short: '1×3',
    cubes: [
      [-1, 0, 0],
      [0, 0, 0],
      [1, 0, 0],
    ],
    mass: 410,
    color: '#1f9d95',
    accent: '#63eee5',
    difficulty: 'Heavy (Anchor Recommended!)',
  },
  {
    id: 't4',
    name: 'T-Clamp',
    short: 'T-4',
    cubes: [
      [-1, 0, 0],
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
    ],
    mass: 580,
    color: '#bf3448',
    accent: '#ff7a8f',
    difficulty: 'Very Heavy (Anchor Required!)',
  },
  {
    id: 'z4',
    name: 'Z-Step',
    short: 'Z-4',
    cubes: [
      [-1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
    mass: 560,
    color: '#2d9e64',
    accent: '#78f5b2',
    difficulty: 'Very Heavy (Anchor Required!)',
  },
  {
    id: 'sq4',
    name: 'Quad Core',
    short: '2×2',
    cubes: [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
    mass: 620,
    color: '#6b53c4',
    accent: '#b4a0ff',
    difficulty: 'Massive (Anchor Required!)',
  },
  {
    id: 'l4',
    name: 'L-Bracket',
    short: 'L-4',
    cubes: [
      [-1, 0, 0],
      [0, 0, 0],
      [1, 0, 0],
      [1, 1, 0],
    ],
    mass: 590,
    color: '#798596',
    accent: '#c8d6e8',
    difficulty: 'Very Heavy (Anchor Required!)',
  },
];

export const BLOCK_MAP = Object.fromEntries(BLOCK_TYPES.map((b) => [b.id, b]));

/**
 * Heavy orbital tools attached to the perforated walls & hanging from the ceiling!
 */
export const TOOL_TYPES = [
  {
    id: 'wrench',
    name: 'Torque Wrench',
    mass: 45,
    color: '#38e8ff',
    accent: '#a8f6ff',
    isTool: true,
    cubes: [[0, 0, 0]],
  },
  {
    id: 'welder',
    name: 'Plasma Welder',
    mass: 65,
    color: '#ff9d2e',
    accent: '#ffd999',
    isTool: true,
    cubes: [[0, 0, 0]],
  },
  {
    id: 'drill',
    name: 'Mag-Driver Drill',
    mass: 85,
    color: '#a87dff',
    accent: '#dfccff',
    isTool: true,
    cubes: [[0, 0, 0]],
  },
  {
    id: 'spreader',
    name: 'Hydraulic Spreader',
    mass: 110,
    color: '#2ee58d',
    accent: '#a9ffda',
    isTool: true,
    cubes: [[0, 0, 0]],
  },
];

export function buildToolMesh(tool) {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xb8c7d8, metalness: 0.88, roughness: 0.22 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e2632, metalness: 0.65, roughness: 0.38 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(tool.color),
    emissive: new THREE.Color(tool.color),
    emissiveIntensity: 0.45,
    metalness: 0.45,
    roughness: 0.28,
  });

  if (tool.id === 'wrench') {
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.72, 0.06), metalMat);
    shaft.position.y = 0.36;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.26, 0.085), accentMat);
    grip.position.y = 0.16;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 12), metalMat);
    head.rotation.x = Math.PI / 2;
    head.position.y = 0.74;
    const notch = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.1), darkMat);
    notch.position.y = 0.82;
    g.add(shaft, grip, head, notch);
  } else if (tool.id === 'welder') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.22), accentMat);
    pack.position.y = 0.26;
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 0.24), darkMat);
    band.position.y = 0.26;
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.32, 12), metalMat);
    nozzle.position.set(0.24, 0.42, 0.08);
    nozzle.rotation.z = -0.5;
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), new THREE.MeshBasicMaterial({ color: 0xffe488 }));
    tip.position.set(0.33, 0.56, 0.08);
    g.add(pack, band, nozzle, tip);
  } else if (tool.id === 'drill') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.48, 14), accentMat);
    body.rotation.z = Math.PI / 2;
    body.position.set(0, 0.38, 0);
    const chuck = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 12), metalMat);
    chuck.rotation.z = -Math.PI / 2;
    chuck.position.set(0.36, 0.38, 0);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.32, 0.1), darkMat);
    handle.position.set(-0.08, 0.18, 0);
    const battery = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.16), darkMat);
    battery.position.set(-0.08, 0.06, 0);
    g.add(body, chuck, handle, battery);
  } else {
    // Hydraulic Spreader
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.42, 14), accentMat);
    core.position.y = 0.26;
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.44, 0.08), metalMat);
    armL.position.set(-0.15, 0.58, 0);
    armL.rotation.z = 0.32;
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.44, 0.08), metalMat);
    armR.position.set(0.15, 0.58, 0);
    armR.rotation.z = -0.32;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.028, 8, 18), darkMat);
    handle.position.set(0, 0.16, 0.14);
    g.add(core, armL, armR, handle);
  }

  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

// Shared texture/material cache per block type
const materialCache = new Map();
const cubeGeo = new THREE.BoxGeometry(CELL_SIZE * 0.965, CELL_SIZE * 0.965, CELL_SIZE * 0.965);
const edgeGeo = new THREE.EdgesGeometry(cubeGeo);

function getBlockMaterial(type) {
  if (!materialCache.has(type.id)) {
    const tex = createBlockFaceTexture(type.color, `${type.mass}KG`);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      metalness: 0.55,
      roughness: 0.36,
    });
    materialCache.set(type.id, mat);
  }
  return materialCache.get(type.id);
}

/**
 * Normalize integer cube offsets so minY === 0 and center is near (0, *, 0).
 */
export function normalizeCells(cells) {
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (const [x, y, z] of cells) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  const cx = Math.round((minX + maxX) / 2);
  const cz = Math.round((minZ + maxZ) / 2);
  return cells.map(([x, y, z]) => [x - cx, y - minY, z - cz]);
}

/**
 * Rotate integer cell array 90° around Y axis (yaw).
 */
export function rotateCellsY(cells) {
  return normalizeCells(cells.map(([x, y, z]) => [-z, y, x]));
}

/**
 * Tilt/flip integer cell array 90° around X axis (stand up / lay flat / invert).
 */
export function rotateCellsX(cells) {
  return normalizeCells(cells.map(([x, y, z]) => [x, -z, y]));
}

/**
 * Computes Center-of-Mass offset in meters from the block's origin [0,0,0].
 */
export function computeCellsCOM(cells) {
  let sx = 0, sy = 0, sz = 0;
  for (const [x, y, z] of cells) {
    sx += x;
    sy += y;
    sz += z;
  }
  const n = Math.max(1, cells.length);
  return new THREE.Vector3((sx / n) * CELL_SIZE, (sy / n) * CELL_SIZE, (sz / n) * CELL_SIZE);
}

/**
 * Builds a 3D mesh group for a polyomino block given its type and current discrete cells.
 */
export function buildBlockMesh(type, cells = type.cubes, opts = {}) {
  const { ghost = false, ghostColor = 0x2ee58d, opacity = 0.42 } = opts;
  const group = new THREE.Group();
  const mat = ghost
    ? new THREE.MeshStandardMaterial({
        color: ghostColor,
        emissive: ghostColor,
        emissiveIntensity: 0.65,
        transparent: true,
        opacity,
        depthWrite: false,
      })
    : getBlockMaterial(type);

  const lineMat = new THREE.LineBasicMaterial({
    color: ghost ? ghostColor : 0x0e141c,
    transparent: ghost,
    opacity: ghost ? 0.95 : 0.65,
  });

  const norm = normalizeCells(cells);
  for (const [x, y, z] of norm) {
    const mesh = new THREE.Mesh(cubeGeo, mat);
    mesh.position.set(x * CELL_SIZE, (y + 0.5) * CELL_SIZE, z * CELL_SIZE);
    if (!ghost) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
    group.add(mesh);

    const edges = new THREE.LineSegments(edgeGeo, lineMat);
    edges.position.copy(mesh.position);
    group.add(edges);
  }

  group.userData.blockType = type;
  group.userData.cells = norm;
  return group;
}

/**
 * Blueprint Challenges (Reverse-Tetris targets on the 6×6 Build Pad grid).
 * Coordinates [x, y, z] where x,z ∈ [-2..3] (or centered around 0), y ≥ 0.
 * Players can fill these targets using ANY combination of blocks from the racks!
 */
export const BLUEPRINTS = [
  {
    id: 'step',
    name: 'Starter Step',
    desc: 'A 4-cube docked step — try a Tri-Step + Core Cube, or two Twin Beams!',
    cells: [
      [-1, 0, 0],
      [0, 0, 0],
      [1, 0, 0],
      [-1, 1, 0],
    ],
  },
  {
    id: 'arch',
    name: 'Airlock Arch',
    desc: 'Build a sturdy doorway frame using any shapes that interlock cleanly.',
    cells: [
      [-1, 0, 0],
      [-1, 1, 0],
      [-1, 2, 0],
      [0, 2, 0],
      [1, 2, 0],
      [1, 1, 0],
      [1, 0, 0],
    ],
  },
  {
    id: 'pylon',
    name: 'Solar Pylon',
    desc: 'A stepped heavy tower pedestal — definitely anchor your boots for the upper tier!',
    cells: [
      [-1, 0, 0],
      [0, 0, 0],
      [1, 0, 0],
      [0, 0, 1],
      [0, 0, -1],
      [0, 1, 0],
      [-1, 1, 0],
      [1, 1, 0],
      [0, 2, 0],
    ],
  },
  {
    id: 'bastion',
    name: 'Cargo Bastion',
    desc: 'Full 11-cube docking bulkhead. Combine T-Clamps, Tri-Steps, and Quad Cores!',
    cells: [
      [-1, 0, -1],
      [0, 0, -1],
      [1, 0, -1],
      [-1, 0, 0],
      [1, 0, 0],
      [-1, 1, -1],
      [0, 1, -1],
      [1, 1, -1],
      [-1, 1, 0],
      [0, 2, -1],
      [1, 2, -1],
    ],
  },
];
