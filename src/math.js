// Vectors, rotations and matrices: the few operations this game needs. The arithmetic order is fixed on purpose:
// the physics must give the same ride, digit for digit, as it did when it was tuned.
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => (1 - t) * a + t * b;
export const smoothstep = (x, lo, hi) => { if (x <= lo) return 0; if (x >= hi) return 1; x = (x - lo) / (hi - lo); return x * x * (3 - 2 * x); };
/** Math.hypot of two numbers, to the last bit, at a fraction of its cost. */
export const hypot = (a, b) => { a = Math.abs(a); b = Math.abs(b); const long = Math.max(a, b), k = Math.min(a, b) / long; return long ? Math.sqrt(1 + k * k) * long : long; };

export class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  clone() { return new Vector3(this.x, this.y, this.z); }
  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  subVectors(a, b) { this.x = a.x - b.x; this.y = a.y - b.y; this.z = a.z - b.z; return this; }
  addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
  multiply(v) { this.x *= v.x; this.y *= v.y; this.z *= v.z; return this; }
  multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  divideScalar(s) { return this.multiplyScalar(1 / s); }
  dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
  cross(v) { return this.crossVectors(this, v); }
  crossVectors(a, b) {
    const ax = a.x, ay = a.y, az = a.z, bx = b.x, by = b.y, bz = b.z;
    this.x = ay * bz - az * by; this.y = az * bx - ax * bz; this.z = ax * by - ay * bx;
    return this;
  }
  lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
  length() { return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z); }
  normalize() { return this.divideScalar(this.length() || 1); }
  setLength(l) { return this.normalize().multiplyScalar(l); }
  toArray() { return [this.x, this.y, this.z]; }
  distanceTo(v) { const dx = this.x - v.x, dy = this.y - v.y, dz = this.z - v.z; return Math.sqrt(dx * dx + dy * dy + dz * dz); }
  lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; this.z += (v.z - this.z) * t; return this; }
  applyQuaternion(q) {
    const vx = this.x, vy = this.y, vz = this.z, qx = q.x, qy = q.y, qz = q.z, qw = q.w;
    const tx = 2 * (qy * vz - qz * vy), ty = 2 * (qz * vx - qx * vz), tz = 2 * (qx * vy - qy * vx);
    this.x = vx + qw * tx + qy * tz - qz * ty; this.y = vy + qw * ty + qz * tx - qx * tz; this.z = vz + qw * tz + qx * ty - qy * tx;
    return this;
  }
  applyAxisAngle(axis, angle) { return this.applyQuaternion(turn.setFromAxisAngle(axis, angle)); }
  /** Affine matrices only. */
  applyMatrix4({ elements: e }) {
    const x = this.x, y = this.y, z = this.z;
    this.x = e[0] * x + e[4] * y + e[8] * z + e[12]; this.y = e[1] * x + e[5] * y + e[9] * z + e[13]; this.z = e[2] * x + e[6] * y + e[10] * z + e[14];
    return this;
  }
}

export class Quaternion {
  constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
  set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
  copy(q) { this.x = q.x; this.y = q.y; this.z = q.z; this.w = q.w; return this; }
  clone() { return new Quaternion(this.x, this.y, this.z, this.w); }
  setFromAxisAngle(axis, angle) {
    const half = angle / 2, s = Math.sin(half);
    this.x = axis.x * s; this.y = axis.y * s; this.z = axis.z * s; this.w = Math.cos(half);
    return this;
  }
  /** From one unit vector to another. */
  setFromUnitVectors(a, b) {
    const r = a.dot(b) + 1;
    if (r < 1e-8) { if (Math.abs(a.x) > Math.abs(a.z)) this.set(-a.y, a.x, 0, 0); else this.set(0, -a.z, a.y, 0); }
    else this.set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x, r);
    return this.normalize();
  }
  /** The upper 3x3 must be a pure rotation. */
  setFromRotationMatrix({ elements: e }) {
    const a = e[0], b = e[4], c = e[8], d = e[1], f = e[5], g = e[9], h = e[2], i = e[6], j = e[10], trace = a + f + j;
    if (trace > 0) { const s = 0.5 / Math.sqrt(trace + 1); return this.set((i - g) * s, (c - h) * s, (d - b) * s, 0.25 / s); }
    if (a > f && a > j) { const s = 2 * Math.sqrt(1 + a - f - j); return this.set(0.25 * s, (b + d) / s, (c + h) / s, (i - g) / s); }
    if (f > j) { const s = 2 * Math.sqrt(1 + f - a - j); return this.set((b + d) / s, 0.25 * s, (g + i) / s, (c - h) / s); }
    const s = 2 * Math.sqrt(1 + j - a - f);
    return this.set((c + h) / s, (g + i) / s, 0.25 * s, (d - b) / s);
  }
  invert() { this.x *= -1; this.y *= -1; this.z *= -1; return this; }
  toArray() { return [this.x, this.y, this.z, this.w]; }
  dot(q) { return this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w; }
  length() { return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w); }
  normalize() {
    let l = this.length();
    if (l === 0) return this.set(0, 0, 0, 1);
    l = 1 / l;
    this.x *= l; this.y *= l; this.z *= l; this.w *= l;
    return this;
  }
  multiply(q) { return this.multiplyQuaternions(this, q); }
  premultiply(q) { return this.multiplyQuaternions(q, this); }
  multiplyQuaternions(a, b) {
    const ax = a.x, ay = a.y, az = a.z, aw = a.w, bx = b.x, by = b.y, bz = b.z, bw = b.w;
    this.x = ax * bw + aw * bx + ay * bz - az * by; this.y = ay * bw + aw * by + az * bx - ax * bz;
    this.z = az * bw + aw * bz + ax * by - ay * bx; this.w = aw * bw - ax * bx - ay * by - az * bz;
    return this;
  }
  slerp(q, t) {
    let { x, y, z, w } = q, dot = this.dot(q), s = 1 - t;
    if (dot < 0) { x = -x; y = -y; z = -z; w = -w; dot = -dot; }
    const close = dot >= 0.9995;
    if (!close) { const a = Math.acos(dot), sin = Math.sin(a); s = Math.sin(s * a) / sin; t = Math.sin(t * a) / sin; }
    this.x = this.x * s + x * t; this.y = this.y * s + y * t; this.z = this.z * s + z * t; this.w = this.w * s + w * t;
    return close ? this.normalize() : this;
  }
}
const turn = new Quaternion();

/** 4x4, column-major, as WebGL reads it. */
export class Matrix4 {
  constructor() { this.elements = new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); }
  copy(m) { this.elements.set(m.elements); return this; }
  /** Position, rotation and scale (a number, or a vector for a stretch along the local axes). */
  compose(p, q, scale = 1) {
    const e = this.elements, { x, y, z, w } = q, sx = scale.x ?? scale, sy = scale.y ?? scale, sz = scale.z ?? scale;
    const x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
    e[0] = (1 - (yy + zz)) * sx; e[1] = (xy + wz) * sx; e[2] = (xz - wy) * sx; e[3] = 0;
    e[4] = (xy - wz) * sy; e[5] = (1 - (xx + zz)) * sy; e[6] = (yz + wx) * sy; e[7] = 0;
    e[8] = (xz + wy) * sz; e[9] = (yz - wx) * sz; e[10] = (1 - (xx + yy)) * sz; e[11] = 0;
    e[12] = p.x; e[13] = p.y; e[14] = p.z; e[15] = 1;
    return this;
  }
  /** Columns: the three axes, then an optional position. */
  makeBasis(x, y, z, p) {
    const e = this.elements;
    e[0] = x.x; e[1] = x.y; e[2] = x.z; e[3] = 0; e[4] = y.x; e[5] = y.y; e[6] = y.z; e[7] = 0;
    e[8] = z.x; e[9] = z.y; e[10] = z.z; e[11] = 0; e[15] = 1;
    if (p) { e[12] = p.x; e[13] = p.y; e[14] = p.z; } else { e[12] = 0; e[13] = 0; e[14] = 0; }
    return this;
  }
  multiply(m) { return this.multiplyMatrices(this, m); }
  premultiply(m) { return this.multiplyMatrices(m, this); }
  multiplyMatrices({ elements: a }, { elements: b }) {
    const o = this.elements, a0 = a[0], a1 = a[1], a2 = a[2], a3 = a[3], a4 = a[4], a5 = a[5], a6 = a[6], a7 = a[7], a8 = a[8], a9 = a[9], a10 = a[10], a11 = a[11], a12 = a[12], a13 = a[13], a14 = a[14], a15 = a[15];
    for (let c = 0; c < 16; c += 4) {
      const x = b[c], y = b[c + 1], z = b[c + 2], w = b[c + 3];
      o[c] = a0 * x + a4 * y + a8 * z + a12 * w; o[c + 1] = a1 * x + a5 * y + a9 * z + a13 * w;
      o[c + 2] = a2 * x + a6 * y + a10 * z + a14 * w; o[c + 3] = a3 * x + a7 * y + a11 * z + a15 * w;
    }
    return this;
  }
  /** Inverse of an affine matrix. */
  invert() {
    const e = this.elements, a = e[0], b = e[4], c = e[8], d = e[1], f = e[5], g = e[9], h = e[2], i = e[6], j = e[10], x = e[12], y = e[13], z = e[14];
    const A = f * j - g * i, B = g * h - d * j, C = d * i - f * h, k = 1 / (a * A + b * B + c * C);
    e[0] = A * k; e[4] = (c * i - b * j) * k; e[8] = (b * g - c * f) * k; e[1] = B * k; e[5] = (a * j - c * h) * k; e[9] = (c * d - a * g) * k;
    e[2] = C * k; e[6] = (b * h - a * i) * k; e[10] = (a * f - b * d) * k;
    e[12] = -(e[0] * x + e[4] * y + e[8] * z); e[13] = -(e[1] * x + e[5] * y + e[9] * z); e[14] = -(e[2] * x + e[6] * y + e[10] * z);
    return this;
  }
  /** WebGL clip space; fov is the full vertical angle in degrees. */
  makePerspective(fov, aspect, near, far) {
    const e = this.elements.fill(0), f = 1 / Math.tan(fov * Math.PI / 360);
    e[0] = f / aspect; e[5] = f; e[10] = (far + near) / (near - far); e[11] = -1; e[14] = 2 * far * near / (near - far);
    return this;
  }
}
