import * as THREE from 'three';

/**
 * Generates high-resolution perforated metal floor textures (grid of 1-inch circular holes
 * with chamfered metallic rims, dark recessed cavities, and subtle brushed steel grain).
 * Each tile covers 1x1 world unit (~1 meter) with 12x12 crisp 1-inch-style grid holes.
 */
export function createPerforatedFloorTextures() {
  const size = 512;
  const cells = 8; // 8 holes per tile visually reads crisply even from camera distance
  const step = size / cells;
  const holeR = step * 0.255;

  // Color (albedo) canvas
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const c = colorCanvas.getContext('2d');

  // Base brushed dark gunmetal steel
  const grad = c.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#3e4754');
  grad.addColorStop(0.5, '#495363');
  grad.addColorStop(1, '#39414d');
  c.fillStyle = grad;
  c.fillRect(0, 0, size, size);

  // Fine brushed steel streaks
  for (let i = 0; i < 650; i++) {
    const y = Math.random() * size;
    const alpha = 0.02 + Math.random() * 0.04;
    c.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
    c.fillRect(0, y, size, 1 + Math.random() * 1.5);
  }

  // Subtle plate seam border
  c.strokeStyle = 'rgba(18, 22, 28, 0.72)';
  c.lineWidth = 4;
  c.strokeRect(2, 2, size - 4, size - 4);
  c.strokeStyle = 'rgba(200, 220, 245, 0.14)';
  c.lineWidth = 2;
  c.strokeRect(6, 6, size - 12, size - 12);

  // Bump canvas
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const b = bumpCanvas.getContext('2d');
  b.fillStyle = '#cfcfcf';
  b.fillRect(0, 0, size, size);
  b.strokeStyle = '#707070';
  b.lineWidth = 5;
  b.strokeRect(2, 2, size - 4, size - 4);

  // Roughness canvas (holes are dark/matte, steel rims are shiny)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const r = roughCanvas.getContext('2d');
  r.fillStyle = '#7a7a7a';
  r.fillRect(0, 0, size, size);

  // Draw uniform grid of machined 1-inch holes
  for (let gx = 0; gx < cells; gx++) {
    for (let gy = 0; gy < cells; gy++) {
      const cx = (gx + 0.5) * step;
      const cy = (gy + 0.5) * step;

      // Machined chamfer ring highlight
      const rim = c.createRadialGradient(cx, cy, holeR * 0.9, cx, cy, holeR * 1.38);
      rim.addColorStop(0, '#96a9c0');
      rim.addColorStop(0.45, '#59677a');
      rim.addColorStop(1, 'rgba(70,80,94,0)');
      c.fillStyle = rim;
      c.beginPath();
      c.arc(cx, cy, holeR * 1.38, 0, Math.PI * 2);
      c.fill();

      // Deep dark hole interior with faint blue/amber sub-floor glimpse
      const well = c.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, holeR);
      well.addColorStop(0, '#090e16');
      well.addColorStop(0.7, '#04060a');
      well.addColorStop(1, '#1a2330');
      c.fillStyle = well;
      c.beginPath();
      c.arc(cx, cy, holeR, 0, Math.PI * 2);
      c.fill();

      // Subtle inner crescent light on hole lip (reads as real thickness!)
      c.strokeStyle = 'rgba(170, 205, 240, 0.35)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.arc(cx, cy, holeR - 1, Math.PI * 0.15, Math.PI * 0.95);
      c.stroke();

      // Bump map: recessed dark circle + raised chamfer ring
      b.strokeStyle = '#ffffff';
      b.lineWidth = 3;
      b.beginPath();
      b.arc(cx, cy, holeR + 1.8, 0, Math.PI * 2);
      b.stroke();

      b.fillStyle = '#080808';
      b.beginPath();
      b.arc(cx, cy, holeR, 0, Math.PI * 2);
      b.fill();

      // Roughness: shiny rim, dark interior
      r.strokeStyle = '#383838';
      r.lineWidth = 4;
      r.beginPath();
      r.arc(cx, cy, holeR + 1.8, 0, Math.PI * 2);
      r.stroke();

      r.fillStyle = '#f2f2f2';
      r.beginPath();
      r.arc(cx, cy, holeR, 0, Math.PI * 2);
      r.fill();
    }
  }

  // Corner plate bolts
  const boltOff = 15;
  const corners = [
    [boltOff, boltOff],
    [size - boltOff, boltOff],
    [boltOff, size - boltOff],
    [size - boltOff, size - boltOff],
  ];
  for (const [bx, by] of corners) {
    c.fillStyle = '#8b9cb0';
    c.beginPath();
    c.arc(bx, by, 5, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#1b222c';
    c.lineWidth = 1.5;
    c.stroke();
    b.fillStyle = '#f5f5f5';
    b.beginPath();
    b.arc(bx, by, 5, 0, Math.PI * 2);
    b.fill();
  }

  const setup = (canvas, isColor = false) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    map: setup(colorCanvas, true),
    bumpMap: setup(bumpCanvas, false),
    roughnessMap: setup(roughCanvas, false),
  };
}

/**
 * Generates hazard stripe texture (yellow/black industrial safety borders)
 */
export function createHazardTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#e5a31a';
  ctx.fillRect(0, 0, 256, 64);

  ctx.fillStyle = '#181c22';
  for (let x = -64; x < 320; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 24, 64);
    ctx.lineTo(x + 56, 0);
    ctx.lineTo(x + 32, 0);
    ctx.closePath();
    ctx.fill();
  }

  // Slight wear
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fillRect(0, 0, 256, 6);
  ctx.fillRect(0, 58, 256, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates industrial steel catwalk grate texture (with transparent gaps)
 */
export function createGrateTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#5c6978';

  const bars = 8;
  const step = size / bars;
  for (let i = 0; i < bars; i++) {
    ctx.fillRect(i * step, 0, 6, size);
    ctx.fillRect(0, i * step, size, 6);
  }
  // Cross highlight
  ctx.fillStyle = 'rgba(200, 220, 240, 0.25)';
  for (let i = 0; i < bars; i++) {
    ctx.fillRect(i * step + 1, 0, 2, size);
    ctx.fillRect(0, i * step + 1, size, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates beveled metallic industrial cube texture with rivets and optional weight stencil.
 */
export function createBlockFaceTexture(hexColor, weightLabel = '') {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Main painted metal plate
  ctx.fillStyle = hexColor;
  ctx.fillRect(0, 0, size, size);

  // Subtle vertical brushed grain
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * size;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
    ctx.fillRect(x, 0, 1 + Math.random() * 2, size);
  }

  // Heavy chamfer frame
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, size - 10, size - 10);

  ctx.strokeStyle = 'rgba(0,0,0,0.42)';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, size - 40, size - 40);

  // Inner recessed panel
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(28, 28, size - 56, size - 56);

  // Diagonal structural cross ribs
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(32, 32);
  ctx.lineTo(size - 32, size - 32);
  ctx.moveTo(size - 32, 32);
  ctx.lineTo(32, size - 32);
  ctx.stroke();

  // Corner bolts
  const bolts = [
    [36, 36],
    [size - 36, 36],
    [36, size - 36],
    [size - 36, size - 36],
  ];
  for (const [bx, by] of bolts) {
    ctx.fillStyle = 'rgba(20,24,30,0.65)';
    ctx.beginPath();
    ctx.arc(bx, by, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(220,235,250,0.55)';
    ctx.beginPath();
    ctx.arc(bx - 1.5, by - 1.5, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Industrial corner stripe
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(28, size - 58, size - 56, 30);

  if (weightLabel) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(weightLabel, size / 2, size - 43);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates deep-space skybox backdrop with crisp stars and subtle orbital nebula glow
 */
export function createSpaceBackdropTexture() {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Deep cosmic gradient
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#02050d');
  grad.addColorStop(0.45, '#071124');
  grad.addColorStop(0.72, '#0d223c');
  grad.addColorStop(1, '#040914');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle teal / violet nebula bands
  const drawGlow = (x, y, rad, color) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  };
  drawGlow(260, 180, 260, 'rgba(34, 150, 220, 0.13)');
  drawGlow(740, 150, 280, 'rgba(110, 75, 195, 0.11)');
  drawGlow(520, 260, 220, 'rgba(20, 200, 190, 0.08)');

  // Stars
  for (let i = 0; i < 1100; i++) {
    const sx = Math.random() * width;
    const sy = Math.random() * height;
    const r = Math.random() < 0.08 ? 1.8 : 0.7 + Math.random() * 0.9;
    const a = 0.4 + Math.random() * 0.6;
    const tint = Math.random() < 0.18 ? '#a8e0ff' : Math.random() < 0.1 ? '#ffd8b0' : '#ffffff';
    ctx.globalAlpha = a;
    ctx.fillStyle = tint;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
