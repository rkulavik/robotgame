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
