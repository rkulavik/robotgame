export const BackSide = 1;
export const DoubleSide = 2;
export const FrontSide = 0;
export const RepeatWrapping = 1000;
export const SRGBColorSpace = 'srgb';

export const MathUtils = {
  clamp: (v, min, max) => Math.max(min, Math.min(max, v)),
};

export class Vector3 {
  constructor(x = 0, y = 0, z = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
  }
  set(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }
  copy(v) {
    this.x = v.x;
    this.y = v.y;
    this.z = v.z;
    return this;
  }
  clone() {
    return new Vector3(this.x, this.y, this.z);
  }
  add(v) {
    this.x += v.x;
    this.y += v.y;
    this.z += v.z;
    return this;
  }
  addScaledVector(v, s) {
    this.x += v.x * s;
    this.y += v.y * s;
    this.z += v.z * s;
    return this;
  }
  crossVectors(a, b) {
    this.x = a.y * b.z - a.z * b.y;
    this.y = a.z * b.x - a.x * b.z;
    this.z = a.x * b.y - a.y * b.x;
    return this;
  }
  normalize() {
    const l = Math.hypot(this.x, this.y, this.z) || 1;
    this.x /= l;
    this.y /= l;
    this.z /= l;
    return this;
  }
  distanceTo(v) {
    return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z);
  }
}

export class Quaternion {
  identity() { return this; }
  setFromRotationMatrix() { return this; }
}

export class Matrix4 {
  makeBasis() { return this; }
}

export class Color {
  constructor(hex = 0xffffff) {
    this.value = hex;
  }
  setHex(hex) {
    this.value = hex;
    return this;
  }
}

class Object3D {
  constructor() {
    this.children = [];
    this.position = new Vector3();
    this.rotation = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
    this.scale = { x: 1, y: 1, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; }, setScalar(s) { this.x = s; this.y = s; this.z = s; } };
    this.quaternion = new Quaternion();
    this.userData = {};
    this.visible = true;
    this.castShadow = false;
    this.receiveShadow = false;
    this.parent = null;
  }
  add(...objs) {
    for (const o of objs) {
      o.parent = this;
      this.children.push(o);
    }
    return this;
  }
  remove(obj) {
    const idx = this.children.indexOf(obj);
    if (idx !== -1) this.children.splice(idx, 1);
    return this;
  }
  clone() {
    const c = new this.constructor();
    c.position.copy(this.position);
    c.rotation.set(this.rotation.x, this.rotation.y, this.rotation.z);
    c.scale.set(this.scale.x, this.scale.y, this.scale.z);
    return c;
  }
  traverse(fn) {
    fn(this);
    for (const child of this.children) {
      if (child.traverse) child.traverse(fn);
    }
  }
  getWorldPosition(target = new Vector3()) {
    let x = this.position.x;
    let y = this.position.y;
    let z = this.position.z;
    let p = this.parent;
    while (p) {
      x += p.position.x;
      y += p.position.y;
      z += p.position.z;
      p = p.parent;
    }
    return target.set(x, y, z);
  }
  updateMatrixWorld() {}
}

export class Group extends Object3D {}

export class Mesh extends Object3D {
  constructor(geo = null, mat = null) {
    super();
    this.geometry = geo;
    this.material = mat;
    this.isMesh = true;
  }
}

export class LineSegments extends Object3D {
  constructor(geo = null, mat = null) {
    super();
    this.geometry = geo;
    this.material = mat;
  }
}

export class Points extends Object3D {
  constructor(geo = null, mat = null) {
    super();
    this.geometry = geo;
    this.material = mat;
  }
}

export class GridHelper extends Object3D {}

class Geometry {}
export class BoxGeometry extends Geometry {}
export class SphereGeometry extends Geometry {}
export class CylinderGeometry extends Geometry {}
export class TorusGeometry extends Geometry {}
export class RingGeometry extends Geometry {}
export class PlaneGeometry extends Geometry {}
export class ConeGeometry extends Geometry {}
export class CircleGeometry extends Geometry {}
export class EdgesGeometry extends Geometry {}
export class BufferGeometry extends Geometry {
  setAttribute() { return this; }
}
export class BufferAttribute {
  constructor(arr, itemSize) {
    this.array = arr;
    this.itemSize = itemSize;
  }
}

class Material {
  constructor(opts = {}) {
    Object.assign(this, opts);
    if (opts.color !== undefined && !(opts.color instanceof Color)) {
      this.color = new Color(opts.color);
    }
    if (opts.emissive !== undefined && !(opts.emissive instanceof Color)) {
      this.emissive = new Color(opts.emissive);
    }
  }
  dispose() {}
}
export class MeshStandardMaterial extends Material {}
export class MeshBasicMaterial extends Material {}
export class LineBasicMaterial extends Material {}
export class PointsMaterial extends Material {}

export class CanvasTexture {
  constructor(canvas) {
    this.image = canvas;
    this.repeat = { x: 1, y: 1, set(x, y) { this.x = x; this.y = y; } };
    this.wrapS = 0;
    this.wrapT = 0;
    this.anisotropy = 1;
    this.colorSpace = '';
  }
}

class Light extends Object3D {
  constructor(color, intensity) {
    super();
    this.color = color;
    this.intensity = intensity;
    this.shadow = {
      mapSize: { width: 0, height: 0 },
      camera: { near: 0, far: 0, left: 0, right: 0, top: 0, bottom: 0 },
      bias: 0,
    };
  }
}
export class HemisphereLight extends Light {}
export class DirectionalLight extends Light {}
export class PointLight extends Light {}
