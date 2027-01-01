import * as THREE from 'three';
import { createBlockFaceTexture } from './textures.js';
import {
  CELL_SIZE,
  BLOCK_TYPES,
  BLOCK_MAP,
  TOOL_TYPES,
  BLUEPRINTS,
  normalizeCells,
  rotateCellsY,
  rotateCellsX,
  computeCellsCOMCoords,
} from './catalog.js';

export {
  CELL_SIZE,
  BLOCK_TYPES,
  BLOCK_MAP,
  TOOL_TYPES,
  BLUEPRINTS,
  normalizeCells,
  rotateCellsY,
  rotateCellsX,
};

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

export function computeCellsCOM(cells) {
  const c = computeCellsCOMCoords(cells);
  return new THREE.Vector3(c.x, c.y, c.z);
}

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
