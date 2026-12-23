// Apsis 3D Orbital & Prometheus-Class Quad-Nacelle Spacecraft Simulator (WebGL2 + Zero-LLVM Wasm32)
// Zero external dependencies. Renders:
//  1) Per-pixel raymarched 3D exoplanet (tectonic continents, specular oceans, dual cloud layers + shadows,
//     night-side bioluminescent fissures, Rayleigh/Mie atmosphere, shadowed silicate-ice rings, starfield & sun)
//     writing exact hardware gl_FragDepth for true 3D occlusion.
//  2) Procedural PBR 3D Prometheus-inspired deep-space exploratory vessel (elongated ribbed biomechanical-titanium
//     spine, armored faceted glass observation visor, twin forward sensor mandibles, glowing Engineer-cyan conduits,
//     and 4 independently gimballing outrigger VTOL/ion-plasma engine nacelles — zero flying discs).
//  3) Depth-tested 3D Keplerian elliptical orbit ribbon, safe orbital corridor, volumetric Mach-diamond ion plumes,
//     epistemic hexagonal intercept shield, and a vessel locator in the orbital overview.

const R_PLANET_KM = 6000;

// --- Minimal column-major 4x4 & 3D vector math ---
function mat4Identity() {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

function mat4Mul(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

function mat4Perspective(fovRad, aspect, near, far) {
  const f = 1.0 / Math.tan(fovRad * 0.5);
  const nf = 1.0 / (near - far);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) * nf;
  m[11] = -1;
  m[14] = 2 * far * near * nf;
  return m;
}

function vec3Sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function vec3Add(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
function vec3Scale(a, s) {
  return [a[0] * s, a[1] * s, a[2] * s];
}
function vec3Dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function vec3Cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
function vec3Norm(a) {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

function mat4LookAt(eye, target, upHint) {
  const z = vec3Norm(vec3Sub(eye, target));
  let x = vec3Cross(upHint, z);
  if (Math.hypot(x[0], x[1], x[2]) < 1e-4) {
    x = vec3Cross([0, 0, 1], z);
  }
  x = vec3Norm(x);
  const y = vec3Cross(z, x);
  const m = new Float32Array(16);
  m[0] = x[0];
  m[1] = y[0];
  m[2] = z[0];
  m[4] = x[1];
  m[5] = y[1];
  m[6] = z[1];
  m[8] = x[2];
  m[9] = y[2];
  m[10] = z[2];
  m[12] = -vec3Dot(x, eye);
  m[13] = -vec3Dot(y, eye);
  m[14] = -vec3Dot(z, eye);
  m[15] = 1;
  return m;
}

function mat4FromBasisPos(right, up, fwd, pos, scale = 1) {
  // Local +Z = forward, +Y = dorsal up, +X = starboard right
  const m = new Float32Array(16);
  m[0] = right[0] * scale;
  m[1] = right[1] * scale;
  m[2] = right[2] * scale;
  m[4] = up[0] * scale;
  m[5] = up[1] * scale;
  m[6] = up[2] * scale;
  m[8] = fwd[0] * scale;
  m[9] = fwd[1] * scale;
  m[10] = fwd[2] * scale;
  m[12] = pos[0];
  m[13] = pos[1];
  m[14] = pos[2];
  m[15] = 1;
  return m;
}

function mat4Translate(x, y, z) {
  const m = mat4Identity();
  m[12] = x;
  m[13] = y;
  m[14] = z;
  return m;
}

function mat4RotateX(rad) {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const m = mat4Identity();
  m[5] = c;
  m[6] = s;
  m[9] = -s;
  m[10] = c;
  return m;
}

function mat4RotateZ(rad) {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const m = mat4Identity();
  m[0] = c;
  m[1] = s;
  m[4] = -s;
  m[5] = c;
  return m;
}

function projectToScreen(vp, p, width, height) {
  const x = vp[0] * p[0] + vp[4] * p[1] + vp[8] * p[2] + vp[12];
  const y = vp[1] * p[0] + vp[5] * p[1] + vp[9] * p[2] + vp[13];
  const z = vp[2] * p[0] + vp[6] * p[1] + vp[10] * p[2] + vp[14];
  const w = vp[3] * p[0] + vp[7] * p[1] + vp[11] * p[2] + vp[15];
  if (w <= 0.05) return null;
  const ndcX = x / w;
  const ndcY = y / w;
  const ndcZ = z / w;
  return {
    x: (ndcX * 0.5 + 0.5) * width,
    y: (0.5 - ndcY * 0.5) * height,
    ndcZ,
    visible: ndcX >= -1.05 && ndcX <= 1.05 && ndcY >= -1.05 && ndcY <= 1.05,
  };
}

// --- Procedural 3D Mesh Builder for Prometheus-Class Exploratory Spacecraft ---
// Material IDs:
// 0 = dark obsidian-titanium primary hull
// 1 = lighter brushed alloy hull armor plates & ribs
// 2 = armored holographic visor canopy glass
// 3 = Engineer bioluminescent cyan conduit trim
// 4 = ion-plasma thruster core emitter
// 5 = warm gold/copper actuator & sensor foil
class MeshBuilder {
  constructor() {
    this.verts = []; // x, y, z, nx, ny, nz, matId
  }

  pushTri(a, b, c, matId, smoothNormals = null) {
    let na, nb, nc;
    if (smoothNormals) {
      [na, nb, nc] = smoothNormals;
    } else {
      const e1 = vec3Sub(b, a);
      const e2 = vec3Sub(c, a);
      const n = vec3Norm(vec3Cross(e1, e2));
      na = nb = nc = n;
    }
    this.verts.push(
      a[0], a[1], a[2], na[0], na[1], na[2], matId,
      b[0], b[1], b[2], nb[0], nb[1], nb[2], matId,
      c[0], c[1], c[2], nc[0], nc[1], nc[2], matId
    );
  }

  pushQuad(a, b, c, d, matId) {
    this.pushTri(a, b, c, matId);
    this.pushTri(a, c, d, matId);
  }

  // Loft polygonal cross-sections along Z (or arbitrary axis) with faceted armor normals
  addLoftedSections(sections, matId, capEnds = true) {
    // Each section: { z, rx, ryTop, ryBot, cx = 0, cy = 0, sides = 8 }
    const rings = sections.map((s) => {
      const n = s.sides || 10;
      const pts = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        // Chamfered octagonal/biomechanical profile
        const shapeX = Math.sign(ca) * Math.pow(Math.abs(ca), 0.82);
        const ry = sa >= 0 ? s.ryTop : s.ryBot;
        const shapeY = Math.sign(sa) * Math.pow(Math.abs(sa), 0.85);
        pts.push([(s.cx || 0) + shapeX * s.rx, (s.cy || 0) + shapeY * ry, s.z]);
      }
      return pts;
    });

    for (let s = 0; s < rings.length - 1; s++) {
      const r0 = rings[s];
      const r1 = rings[s + 1];
      const n = r0.length;
      for (let i = 0; i < n; i++) {
        const ni = (i + 1) % n;
        this.pushQuad(r0[i], r0[ni], r1[ni], r1[i], matId);
      }
    }

    if (capEnds && rings.length >= 2) {
      const first = rings[0];
      const c0 = [sections[0].cx || 0, sections[0].cy || 0, sections[0].z];
      for (let i = 0; i < first.length; i++) {
        const ni = (i + 1) % first.length;
        this.pushTri(c0, first[ni], first[i], matId);
      }
      const last = rings[rings.length - 1];
      const sl = sections[sections.length - 1];
      const c1 = [sl.cx || 0, sl.cy || 0, sl.z];
      for (let i = 0; i < last.length; i++) {
        const ni = (i + 1) % last.length;
        this.pushTri(c1, last[i], last[ni], matId);
      }
    }
  }

  addBox(cx, cy, cz, hx, hy, hz, matId, tiltZ = 0, tiltY = 0) {
    const corners = [
      [-hx, -hy, -hz],
      [hx, -hy, -hz],
      [hx, hy, -hz],
      [-hx, hy, -hz],
      [-hx, -hy, hz],
      [hx, -hy, hz],
      [hx, hy, hz],
      [-hx, hy, hz],
    ].map(([x, y, z]) => {
      let rx = x;
      let ry = y;
      let rz = z;
      if (tiltZ !== 0) {
        const cz0 = Math.cos(tiltZ);
        const sz0 = Math.sin(tiltZ);
        const nx = rx * cz0 - ry * sz0;
        ry = rx * sz0 + ry * cz0;
        rx = nx;
      }
      if (tiltY !== 0) {
        const cy0 = Math.cos(tiltY);
        const sy0 = Math.sin(tiltY);
        const nx = rx * cy0 + rz * sy0;
        rz = -rx * sy0 + rz * cy0;
        rx = nx;
      }
      return [cx + rx, cy + ry, cz + rz];
    });
    this.pushQuad(corners[4], corners[5], corners[6], corners[7], matId); // +Z
    this.pushQuad(corners[1], corners[0], corners[3], corners[2], matId); // -Z
    this.pushQuad(corners[5], corners[1], corners[2], corners[6], matId); // +X
    this.pushQuad(corners[0], corners[4], corners[7], corners[3], matId); // -X
    this.pushQuad(corners[7], corners[6], corners[2], corners[3], matId); // +Y
    this.pushQuad(corners[0], corners[1], corners[5], corners[4], matId); // -Y
  }

  // Cylinder/frustum along arbitrary axis (start -> end)
  addCylinder(p0, p1, r0, r1, sides, matId, capStart = true, capEnd = true) {
    const axis = vec3Sub(p1, p0);
    const dir = vec3Norm(axis);
    const ref = Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = vec3Norm(vec3Cross(ref, dir));
    const v = vec3Cross(dir, u);

    const ring0 = [];
    const ring1 = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const radial = vec3Add(vec3Scale(u, ca), vec3Scale(v, sa));
      ring0.push(vec3Add(p0, vec3Scale(radial, r0)));
      ring1.push(vec3Add(p1, vec3Scale(radial, r1)));
    }
    for (let i = 0; i < sides; i++) {
      const ni = (i + 1) % sides;
      this.pushQuad(ring0[i], ring0[ni], ring1[ni], ring1[i], matId);
      if (capStart && r0 > 1e-4) this.pushTri(p0, ring0[ni], ring0[i], matId);
      if (capEnd && r1 > 1e-4) this.pushTri(p1, ring1[i], ring1[ni], matId);
    }
  }

  toFloat32Array() {
    return new Float32Array(this.verts);
  }
}

function buildPrometheusFuselageMesh() {
  const mb = new MeshBuilder();

  // 1. Primary elongated fuselage spine (aft reactor -> midship hangar -> neck -> bulbous forward bridge)
  mb.addLoftedSections(
    [
      { z: -1.85, rx: 0.14, ryTop: 0.11, ryBot: 0.09, cy: 0.02, sides: 10 },
      { z: -1.45, rx: 0.30, ryTop: 0.20, ryBot: 0.16, cy: 0.01, sides: 10 },
      { z: -0.85, rx: 0.44, ryTop: 0.25, ryBot: 0.21, cy: 0.0, sides: 10 },
      { z: -0.10, rx: 0.46, ryTop: 0.27, ryBot: 0.22, cy: 0.0, sides: 10 },
      { z: 0.42, rx: 0.35, ryTop: 0.21, ryBot: 0.17, cy: 0.0, sides: 10 },
      { z: 0.72, rx: 0.30, ryTop: 0.18, ryBot: 0.14, cy: -0.01, sides: 10 },
      // Bulbous Prometheus forward command & science bridge head
      { z: 1.04, rx: 0.46, ryTop: 0.26, ryBot: 0.20, cy: -0.01, sides: 10 },
      { z: 1.42, rx: 0.42, ryTop: 0.22, ryBot: 0.17, cy: -0.03, sides: 10 },
      { z: 1.74, rx: 0.22, ryTop: 0.11, ryBot: 0.10, cy: -0.05, sides: 10 },
    ],
    0,
    true
  );

  // 2. Faceted forward armored holographic observation visor canopy (Material 2 = glass)
  mb.addLoftedSections(
    [
      { z: 1.10, rx: 0.34, ryTop: 0.17, ryBot: 0.04, cy: 0.09, sides: 8 },
      { z: 1.46, rx: 0.31, ryTop: 0.14, ryBot: 0.04, cy: 0.06, sides: 8 },
      { z: 1.73, rx: 0.16, ryTop: 0.07, ryBot: 0.03, cy: 0.01, sides: 8 },
    ],
    2,
    true
  );

  // 3. Dorsal biomechanical-industrial cathedral spine ribs (8 armored arches along midship)
  for (let i = 0; i < 8; i++) {
    const z = -1.22 + i * 0.25;
    const archW = 0.28 - Math.abs(i - 3.2) * 0.022;
    mb.addBox(0, 0.26, z, archW, 0.045, 0.055, 1);
    // Flanking dorsal armor plates
    mb.addBox(-archW * 1.05, 0.16, z, 0.07, 0.05, 0.07, 1, 0.38);
    mb.addBox(archW * 1.05, 0.16, z, 0.07, 0.05, 0.07, 1, -0.38);
  }

  // 4. Ventral cargo/lander keel + golden sensor foil bay (Material 5)
  mb.addBox(0, -0.22, -0.25, 0.22, 0.05, 0.68, 1);
  mb.addBox(0, -0.265, -0.20, 0.13, 0.018, 0.44, 5);

  // 5. Twin forward deep-space sensor mandibles / magnetometer booms (no saucer — sharp sci-fi prow!)
  for (const s of [-1, 1]) {
    mb.addCylinder(
      [s * 0.20, -0.06, 1.62],
      [s * 0.15, -0.05, 2.26],
      0.034,
      0.010,
      8,
      1
    );
    // Glowing cyan sensor tip
    mb.addCylinder(
      [s * 0.15, -0.05, 2.24],
      [s * 0.146, -0.05, 2.34],
      0.016,
      0.006,
      8,
      3
    );
  }

  // 6. Bioluminescent Engineer-cyan telemetry conduits along port & starboard hull chines
  for (const s of [-1, 1]) {
    mb.addBox(s * 0.455, 0.02, -0.38, 0.018, 0.018, 0.72, 3);
    mb.addBox(s * 0.425, 0.0, 1.22, 0.016, 0.016, 0.24, 3);
  }

  // 7. Four heavy outrigger wing-pylons supporting the 4 rotating VTOL/ion nacelles
  const mounts = [
    { x: -0.98, y: 0.04, z: 0.56, r0x: -0.34 },
    { x: 0.98, y: 0.04, z: 0.56, r0x: 0.34 },
    { x: -0.88, y: 0.06, z: -0.88, r0x: -0.38 },
    { x: 0.88, y: 0.06, z: -0.88, r0x: 0.38 },
  ];
  for (const m of mounts) {
    mb.addCylinder([m.r0x, 0.03, m.z + 0.08], [m.x * 0.92, m.y, m.z], 0.085, 0.06, 8, 1);
    mb.addCylinder([m.r0x, -0.04, m.z - 0.10], [m.x * 0.92, m.y - 0.02, m.z], 0.055, 0.045, 8, 0);
    // Golden rotary gimbal collar housing
    mb.addCylinder([m.x * 0.88, m.y, m.z], [m.x * 1.01, m.y, m.z], 0.095, 0.095, 12, 5);
  }

  // 8. Aft communications tower & angled thermal radiator fins
  mb.addBox(0, 0.36, -1.25, 0.025, 0.17, 0.12, 1);
  mb.addCylinder([0, 0.50, -1.20], [0, 0.50, -1.06], 0.02, 0.13, 12, 1);
  for (const s of [-1, 1]) {
    mb.addBox(s * 0.38, 0.24, -1.56, 0.24, 0.016, 0.22, 0, s * 0.48);
    // Aft auxiliary impulse vent glow
    mb.addCylinder([s * 0.11, 0.02, -1.82], [s * 0.11, 0.02, -1.89], 0.055, 0.045, 10, 4);
  }

  return mb.toFloat32Array();
}

function buildNacellePodMesh() {
  // Centered at gimbal pivot (0, 0, 0); +Z = forward intake, -Z = aft ion-plasma exhaust nozzle
  const mb = new MeshBuilder();

  // Main armored cylindrical/octagonal magnetic containment pod
  mb.addLoftedSections(
    [
      { z: -0.52, rx: 0.15, ryTop: 0.15, ryBot: 0.15, sides: 12 },
      { z: -0.34, rx: 0.20, ryTop: 0.21, ryBot: 0.19, sides: 12 },
      { z: 0.16, rx: 0.21, ryTop: 0.22, ryBot: 0.20, sides: 12 },
      { z: 0.44, rx: 0.16, ryTop: 0.16, ryBot: 0.14, sides: 12 },
      { z: 0.56, rx: 0.10, ryTop: 0.09, ryBot: 0.09, sides: 12 },
    ],
    0,
    true
  );

  // Brushed titanium upper/lower armor cowlings + cooling vanes
  mb.addBox(0, 0.205, -0.06, 0.13, 0.032, 0.34, 1);
  mb.addBox(0, -0.195, -0.06, 0.12, 0.028, 0.30, 1);
  for (const s of [-1, 1]) {
    mb.addBox(s * 0.205, 0.0, -0.05, 0.022, 0.06, 0.32, 3); // Cyan plasma strip on each nacelle!
  }

  // Forward field-collector spike
  mb.addCylinder([0, 0, 0.54], [0, 0, 0.68], 0.045, 0.012, 10, 5);

  // Aft armored thrust-vectoring nozzle shroud & glowing ion-plasma core (Material 4)
  mb.addCylinder([0, 0, -0.48], [0, 0, -0.62], 0.155, 0.125, 12, 1, false, false);
  mb.addCylinder([0, 0, -0.50], [0, 0, -0.58], 0.115, 0.105, 12, 4, true, true);

  return mb.toFloat32Array();
}

function buildPlumeConeMesh() {
  // Crossed quad fins + tapered plasma cone extending along -Z from z = -0.56 to z = -2.35
  const verts = []; // x, y, z, u, v (u = radial -1..1, v = axial 0..1)
  const pushQ = (a, b, c, d) => {
    verts.push(
      ...a, ...b, ...c,
      ...a, ...c, ...d
    );
  };
  const planes = 4;
  for (let p = 0; p < planes; p++) {
    const ang = (p / planes) * Math.PI;
    const dx = Math.cos(ang) * 0.22;
    const dy = Math.sin(ang) * 0.22;
    pushQ(
      [-dx, -dy, -0.55, -1, 0],
      [dx, dy, -0.55, 1, 0],
      [dx * 1.45, dy * 1.45, -2.45, 1, 1],
      [-dx * 1.45, -dy * 1.45, -2.45, -1, 1]
    );
  }
  return new Float32Array(verts);
}

function buildShieldSphereMesh(latSteps = 16, lonSteps = 28) {
  const verts = [];
  const rx = 1.55;
  const ry = 0.85;
  const rz = 2.35;
  const pt = (i, j) => {
    const th = (i / latSteps) * Math.PI;
    const ph = (j / lonSteps) * Math.PI * 2;
    const nx = Math.sin(th) * Math.cos(ph);
    const ny = Math.cos(th);
    const nz = Math.sin(th) * Math.sin(ph);
    return [nx * rx, ny * ry, nz * rz, nx, ny, nz];
  };
  for (let i = 0; i < latSteps; i++) {
    for (let j = 0; j < lonSteps; j++) {
      const a = pt(i, j);
      const b = pt(i + 1, j);
      const c = pt(i + 1, j + 1);
      const d = pt(i, j + 1);
      verts.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  return new Float32Array(verts);
}

// --- GLSL Shaders (WebGL2 `#version 300 es`) ---

const BG_VERT = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 v_ndc;
void main() {
  v_ndc = POS[gl_VertexID];
  gl_Position = vec4(v_ndc, 0.9999, 1.0);
}
`;

const BG_FRAG = `#version 300 es
precision highp float;
in vec2 v_ndc;
out vec4 fragColor;

uniform vec3 u_camPos;
uniform vec3 u_camFwd;
uniform vec3 u_camRight;
uniform vec3 u_camUp;
uniform float u_tanHalfFov;
uniform float u_aspect;
uniform mat4 u_viewProj;
uniform float u_time;
uniform vec3 u_sunDir;

float hash31(vec3 p) {
  p = fract(p * vec3(443.897, 441.423, 437.195));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(i);
  float n100 = hash31(i + vec3(1,0,0));
  float n010 = hash31(i + vec3(0,1,0));
  float n110 = hash31(i + vec3(1,1,0));
  float n001 = hash31(i + vec3(0,0,1));
  float n101 = hash31(i + vec3(1,0,1));
  float n011 = hash31(i + vec3(0,1,1));
  float n111 = hash31(i + vec3(1,1,1));
  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);
  float nxy0 = mix(nx00, nx10, f.y);
  float nxy1 = mix(nx01, nx11, f.y);
  return mix(nxy0, nxy1, f.z);
}

float fbm(vec3 p) {
  float v = 0.0;
  float a = 0.52;
  for (int i = 0; i < 5; i++) {
    v += a * noise3(p);
    p = p * 2.07 + vec3(13.1, 7.7, 5.3);
    a *= 0.49;
  }
  return v;
}

vec2 raySphere(vec3 ro, vec3 rd, float rad) {
  float b = dot(ro, rd);
  float c = dot(ro, ro) - rad * rad;
  float h = b * b - c;
  if (h < 0.0) return vec2(-1.0);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}

vec3 rotY(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
}

vec3 starfield(vec3 rd) {
  // Deep nebula + Milky Way dust band
  float galPlane = exp(-abs(rd.y * 0.85 + rd.x * 0.35 - 0.1) * 4.5);
  float neb = fbm(rd * 3.4 + vec3(2.1, -1.3, 0.8));
  vec3 col = vec3(0.008, 0.014, 0.028);
  col += galPlane * neb * vec3(0.03, 0.075, 0.13);
  col += pow(max(0.0, fbm(rd * 6.0) - 0.52), 2.0) * galPlane * vec3(0.10, 0.05, 0.16);

  // Sharp multi-tier stars
  vec3 cell1 = floor(rd * 210.0);
  float s1 = hash31(cell1);
  if (s1 > 0.992) {
    vec3 center = normalize(cell1 + 0.5);
    float d = length(rd - center) * 210.0;
    float br = smoothstep(0.45, 0.0, d) * ((s1 - 0.992) / 0.008);
    vec3 tint = mix(vec3(0.72, 0.86, 1.0), vec3(1.0, 0.88, 0.72), hash31(cell1 + 7.3));
    col += tint * br * 1.35;
  }
  vec3 cell2 = floor(rd * 95.0);
  float s2 = hash31(cell2 + 31.7);
  if (s2 > 0.9965) {
    vec3 center = normalize(cell2 + 0.5);
    float d = length(rd - center) * 95.0;
    float br = smoothstep(0.38, 0.0, d);
    col += vec3(0.85, 0.94, 1.0) * br * 1.8;
  }

  // Distant star / sun corona
  float sunCos = max(0.0, dot(rd, u_sunDir));
  col += pow(sunCos, 1400.0) * vec3(3.2, 3.0, 2.7);
  col += pow(sunCos, 90.0) * vec3(0.55, 0.44, 0.30);
  col += pow(sunCos, 12.0) * vec3(0.08, 0.11, 0.16);
  return col;
}

float terrainHeight(vec3 sp) {
  float warp = fbm(sp * 2.4 + vec3(4.2));
  float cont = fbm(sp * 2.15 + warp * 0.75);
  float ridges = 1.0 - abs(noise3(sp * 9.5 + warp * 1.4) * 2.0 - 1.0);
  return cont + ridges * 0.14;
}

void main() {
  vec3 rd = normalize(
    u_camFwd +
    u_camRight * (v_ndc.x * u_aspect * u_tanHalfFov) +
    u_camUp * (v_ndc.y * u_tanHalfFov)
  );
  vec3 ro = u_camPos;

  vec3 col = starfield(rd);
  float nearestT = 1e9;

  // Ray-planet intersection (R = 1.0) & atmosphere shell (R = 1.095)
  vec2 hitPlanet = raySphere(ro, rd, 1.0);
  vec2 hitAtmo = raySphere(ro, rd, 1.095);

  if (hitPlanet.x > 0.0) {
    nearestT = hitPlanet.x;
    vec3 pos = ro + rd * nearestT;
    vec3 nrm = normalize(pos);
    vec3 sp = rotY(nrm, -u_time * 0.042);

    float h = terrainHeight(sp);
    // Finite-difference bump normal for crisp sunlit mountain/crater relief
    float eps = 0.006;
    float hx = terrainHeight(sp + vec3(eps, 0.0, 0.0)) - h;
    float hy = terrainHeight(sp + vec3(0.0, eps, 0.0)) - h;
    float hz = terrainHeight(sp + vec3(0.0, 0.0, eps)) - h;
    vec3 grad = rotY(vec3(hx, hy, hz), u_time * 0.042);
    float isLand = smoothstep(0.505, 0.535, h);
    vec3 surfN = normalize(nrm - grad * (isLand * 2.8));

    float ndl = dot(surfN, u_sunDir);
    float sunWrap = smoothstep(-0.14, 0.95, dot(nrm, u_sunDir));
    float dayMask = smoothstep(-0.04, 0.18, ndl);

    // Ocean vs Alien Basalt/Verdant/Highland Cratons + Polar Ice
    vec3 deepOcean = vec3(0.015, 0.065, 0.135);
    vec3 shelfOcean = vec3(0.035, 0.19, 0.27);
    float shelf = smoothstep(0.42, 0.51, h);
    vec3 oceanCol = mix(deepOcean, shelfOcean, shelf);

    vec3 lowland = vec3(0.09, 0.13, 0.11);
    vec3 basalt = vec3(0.19, 0.18, 0.17);
    vec3 rustPeak = vec3(0.34, 0.28, 0.23);
    vec3 landCol = mix(lowland, basalt, smoothstep(0.53, 0.64, h));
    landCol = mix(landCol, rustPeak, smoothstep(0.65, 0.78, h));

    float lat = abs(nrm.y);
    float ice = smoothstep(0.76, 0.88, lat + (h - 0.5) * 0.32);
    vec3 albedo = mix(oceanCol, landCol, isLand);
    albedo = mix(albedo, vec3(0.76, 0.84, 0.91), ice);

    // Swirling dual-band clouds + cloud shadow on surface
    vec3 cp = rotY(nrm, -u_time * 0.062);
    float swirl = fbm(cp * 3.8 + vec3(0.0, u_time * 0.01, 0.0));
    float clouds = smoothstep(0.49, 0.74, fbm(cp * 5.2 + swirl * 1.35));
    vec3 shadowSample = rotY(normalize(nrm + u_sunDir * 0.018), -u_time * 0.062);
    float cloudShadow = smoothstep(0.50, 0.74, fbm(shadowSample * 5.2 + swirl * 1.35));

    float diff = max(0.0, ndl) * (1.0 - cloudShadow * 0.55);

    // Specular sun glint on oceans & ice
    vec3 halfV = normalize(u_sunDir - rd);
    float specPow = mix(96.0, 14.0, isLand);
    float specStr = mix(0.62, 0.06, isLand) * (1.0 - clouds * 0.88);
    float spec = pow(max(0.0, dot(surfN, halfV)), specPow) * specStr * dayMask;

    vec3 surfLit = albedo * (diff * 1.32 + vec3(0.012, 0.024, 0.045) * sunWrap) + vec3(1.0, 0.93, 0.82) * spec;

    // Cloud lighting (bright white-cyan tops, warm sunset tint at terminator)
    float cNdl = max(0.0, dot(nrm, u_sunDir));
    vec3 twilightTint = mix(vec3(0.88, 0.42, 0.18), vec3(0.95, 0.98, 1.0), smoothstep(0.0, 0.32, dot(nrm, u_sunDir)));
    vec3 cloudLit = twilightTint * (cNdl * 1.18 + 0.025 * sunWrap);
    surfLit = mix(surfLit, cloudLit, clouds * 0.86);

    // Night-side glowing alien geothermal / bioluminescent tectonic fissures (LV-223 / Engineer vibe)
    float nightMask = smoothstep(0.08, -0.22, dot(nrm, u_sunDir));
    float fissure = 1.0 - abs(noise3(sp * 18.0 + warpVec(sp)) * 2.0 - 1.0);
     float dummy = 0.0;
    fissure = pow(max(0.0, fissure), 9.0) * isLand * (1.0 - ice) * (1.0 - clouds * 0.75);
    surfLit += nightMask * fissure * vec3(0.18, 0.72, 0.88) * 1.15;
    float caldera = pow(max(0.0, noise3(sp * 28.0) - 0.76) * 4.0, 2.0) * isLand;
    surfLit += nightMask * caldera * vec3(0.95, 0.48, 0.14) * 0.85;

    // Fresnel Rayleigh + terminator copper atmospheric scatter across the globe
    float fres = pow(1.0 - max(0.0, dot(nrm, -rd)), 3.4);
    float termBand = exp(-pow(dot(nrm, u_sunDir) * 4.2, 2.0));
    vec3 atmoRim = mix(vec3(0.14, 0.56, 0.98), vec3(0.96, 0.46, 0.16), termBand * 0.72);
    surfLit += atmoRim * fres * smoothstep(-0.28, 0.55, dot(nrm, u_sunDir)) * 0.95;

    col = surfLit;
  }

  // Outer atmospheric limb halo (in air around planet edge)
  if (hitAtmo.y > 0.0) {
    float t0 = max(0.0, hitAtmo.x);
    float t1 = hitPlanet.x > 0.0 ? hitPlanet.x : hitAtmo.y;
    if (t1 > t0) {
      float midT = 0.5 * (t0 + t1);
      vec3 midP = ro + rd * midT;
      float rMid = length(midP);
      float dens = exp(-max(0.0, rMid - 1.0) * 28.0) * (t1 - t0) * 2.4;
      float sunFacing = smoothstep(-0.32, 0.65, dot(normalize(midP), u_sunDir));
      float forwardMie = pow(max(0.0, dot(rd, u_sunDir)), 6.0) * 0.55 + 0.45;
      vec3 haloCol = mix(vec3(0.85, 0.38, 0.14), vec3(0.18, 0.62, 1.0), smoothstep(-0.08, 0.35, dot(normalize(midP), u_sunDir)));
      col += haloCol * dens * sunFacing * forwardMie * (hitPlanet.x > 0.0 ? 0.32 : 1.15);
    }
  }

  // Tilted Silicate-Ice Planetary Ring System (r in [2.12 .. 2.86], tilted 16 deg)
  vec3 ringN = normalize(vec3(0.18, 0.965, -0.19));
  float denom = dot(rd, ringN);
  if (abs(denom) > 1e-4) {
    float tRing = -dot(ro, ringN) / denom;
    if (tRing > 0.0 && tRing < nearestT) {
      vec3 rp = ro + rd * tRing;
      float rr = length(rp);
      if (rr > 2.08 && rr < 2.88) {
        float u = (rr - 2.08) / 0.80;
        float bands = sin(rr * 95.0) * 0.5 + 0.5;
        float fine = noise3(vec3(rr * 42.0, atan(rp.z, rp.x) * 3.0, 1.0));
        float cassini = smoothstep(0.02, 0.06, abs(u - 0.56));
        float edgeFade = smoothstep(0.0, 0.12, u) * smoothstep(1.0, 0.84, u);
        float alpha = (0.16 + 0.26 * bands * fine) * cassini * edgeFade;

        // Cylindrical planet shadow cast across rings!
        float projSun = dot(rp, u_sunDir);
        float perpDist2 = dot(rp, rp) - projSun * projSun;
        float inShadow = projSun < 0.0 ? (1.0 - smoothstep(0.95, 1.05, sqrt(max(0.0, perpDist2)))) : 0.0;
        vec3 ringTint = mix(vec3(0.36, 0.46, 0.58), vec3(0.74, 0.78, 0.84), bands);
        vec3 ringLit = ringTint * mix(1.05, 0.07, inShadow);
        col = mix(col, ringLit, alpha);
        if (alpha > 0.18) {
          nearestT = min(nearestT, tRing);
        }
      }
    }
  }

  // Tone-map subtle HDR highlights & write exact hardware depth for 3D ship/orbit occlusion
  col = col / (1.0 + col * 0.16);
  col = pow(max(col, vec3(0.0)), vec3(0.92));
  fragColor = vec4(col, 1.0);

  if (nearestT < 1e8) {
    vec4 clip = u_viewProj * vec4(ro + rd * nearestT, 1.0);
    float ndcZ = clip.z / clip.w;
    gl_FragDepth = clamp(ndcZ * 0.5 + 0.5, 0.0001, 0.9998);
  } else {
    gl_FragDepth = 0.99995;
  }
}
`
  // Helper snippet injected before terrainHeight
  .replace(
    'float terrainHeight(vec3 sp) {',
    `vec3 warpVec(vec3 p) { return vec3(noise3(p * 4.0), noise3(p * 4.0 + 5.2), noise3(p * 4.0 + 9.7)) * 0.35; }
float terrainHeight(vec3 sp) {`
  )
  .replace(' float dummy = 0.0;\n', '');

const SHIP_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_pos;
layout(location = 1) in vec3 a_normal;
layout(location = 2) in float a_mat;

uniform mat4 u_model;
uniform mat4 u_viewProj;

out vec3 v_worldPos;
out vec3 v_worldNrm;
out vec3 v_localPos;
flat out int v_mat;

void main() {
  vec4 wp = u_model * vec4(a_pos, 1.0);
  v_worldPos = wp.xyz;
  v_worldNrm = normalize(mat3(u_model) * a_normal);
  v_localPos = a_pos;
  v_mat = int(a_mat + 0.5);
  gl_Position = u_viewProj * wp;
}
`;

const SHIP_FRAG = `#version 300 es
precision highp float;
in vec3 v_worldPos;
in vec3 v_worldNrm;
in vec3 v_localPos;
flat in int v_mat;
out vec4 fragColor;

uniform vec3 u_camPos;
uniform vec3 u_sunDir;
uniform float u_thrustPower;
uniform float u_rogueMode;
uniform float u_time;

void main() {
  vec3 N = normalize(v_worldNrm);
  vec3 V = normalize(u_camPos - v_worldPos);
  vec3 L = normalize(u_sunDir);
  vec3 H = normalize(L + V);

  // Planet-shine bounce direction (from planet center -> ship)
  vec3 Pdir = normalize(v_worldPos);
  float planetDay = smoothstep(-0.2, 0.7, dot(Pdir, L));
  float planetBounce = max(0.0, dot(N, -Pdir)) * (0.28 + 0.55 * planetDay);

  // Planet shadow check on the ship!
  float projSun = dot(v_worldPos, L);
  float perp2 = dot(v_worldPos, v_worldPos) - projSun * projSun;
  float sunVis = projSun < 0.0 ? smoothstep(0.97, 1.06, sqrt(max(0.0, perp2))) : 1.0;

  // Base material PBR palette
  vec3 baseCol = vec3(0.11, 0.14, 0.18);
  float rough = 0.36;
  float metal = 0.85;
  vec3 emissive = vec3(0.0);

  // Subtle hull panel micro-grooves
  float groove = smoothstep(0.03, 0.07, abs(fract(v_localPos.z * 7.5) - 0.5));

  if (v_mat == 0) {
    // Dark obsidian-gunmetal Prometheus hull
    baseCol = vec3(0.12, 0.15, 0.20) * (0.86 + 0.14 * groove);
    rough = 0.34;
  } else if (v_mat == 1) {
    // Brushed titanium-steel armor ribs & pylons
    baseCol = vec3(0.30, 0.35, 0.42) * (0.90 + 0.10 * groove);
    rough = 0.26;
  } else if (v_mat == 2) {
    // Armored holographic bridge canopy glass
    baseCol = vec3(0.04, 0.16, 0.22);
    rough = 0.08;
    metal = 0.25;
    float holoScan = 0.55 + 0.45 * sin(v_localPos.x * 24.0 + u_time * 3.2);
    emissive = vec3(0.06, 0.38, 0.48) * holoScan;
  } else if (v_mat == 3) {
    // Bioluminescent Engineer-cyan conduits (turn warning amber-crimson on rogue override)
    vec3 nomGlow = vec3(0.18, 0.85, 1.0);
    vec3 rogGlow = vec3(1.0, 0.24, 0.18);
    emissive = mix(nomGlow, rogGlow, u_rogueMode) * (1.15 + 0.25 * sin(u_time * 5.0 + v_localPos.z * 6.0));
    baseCol = emissive * 0.3;
  } else if (v_mat == 4) {
    // Ion-plasma thruster accelerator core
    vec3 nomCore = vec3(0.42, 0.92, 1.0);
    vec3 rogCore = vec3(1.0, 0.30, 0.15);
    emissive = mix(nomCore, rogCore, u_rogueMode) * (1.0 + u_thrustPower * 2.4);
    baseCol = emissive;
  } else if (v_mat == 5) {
    // Gold/copper thermal & rotary gimbal collars
    baseCol = vec3(0.72, 0.50, 0.22);
    rough = 0.22;
    metal = 0.95;
  }

  float ndl = max(0.0, dot(N, L)) * sunVis;
  float ndv = max(0.001, dot(N, V));
  float ndh = max(0.0, dot(N, H));

  float specExp = mix(180.0, 14.0, rough);
  float spec = pow(ndh, specExp) * mix(0.25, 1.35, metal) * sunVis;
  float fresnel = pow(1.0 - ndv, 4.0);

  vec3 sunLight = vec3(1.08, 1.02, 0.95) * ndl;
  vec3 skyAmbient = vec3(0.05, 0.08, 0.13);
  vec3 bounceLight = vec3(0.12, 0.44, 0.68) * planetBounce;

  // Dynamic ion-plume glow spilling onto hull flanks
  vec3 plumeTint = mix(vec3(0.16, 0.72, 1.0), vec3(1.0, 0.26, 0.16), u_rogueMode);
  vec3 thrusterSpill = plumeTint * u_thrustPower * 0.28 * max(0.0, -N.z * 0.4 + 0.6);

  vec3 lit = baseCol * (sunLight + skyAmbient + bounceLight + thrusterSpill)
           + mix(vec3(1.0), baseCol, metal * 0.55) * spec
           + vec3(0.24, 0.62, 0.95) * fresnel * (0.22 + 0.35 * planetDay)
           + emissive;

  lit = lit / (1.0 + lit * 0.18);
  fragColor = vec4(pow(max(lit, vec3(0.0)), vec3(0.92)), 1.0);
}
`;

const LINE_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_pos;
layout(location = 1) in vec4 a_color;
uniform mat4 u_viewProj;
out vec4 v_color;
void main() {
  v_color = a_color;
  gl_Position = u_viewProj * vec4(a_pos, 1.0);
}
`;

const LINE_FRAG = `#version 300 es
precision highp float;
in vec4 v_color;
out vec4 fragColor;
void main() {
  fragColor = v_color;
}
`;

const PLUME_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_pos;
layout(location = 1) in vec2 a_uv;
uniform mat4 u_model;
uniform mat4 u_viewProj;
uniform float u_plumeScale;
out vec2 v_uv;
void main() {
  vec3 p = a_pos;
  p.z = -0.55 + (p.z + 0.55) * u_plumeScale;
  p.xy *= (0.85 + 0.35 * u_plumeScale);
  v_uv = a_uv;
  gl_Position = u_viewProj * (u_model * vec4(p, 1.0));
}
`;

const PLUME_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
uniform float u_time;
uniform float u_intensity;
uniform float u_rogueMode;
void main() {
  float r = abs(v_uv.x);
  float z = v_uv.y;
  float core = exp(-r * r * 6.5) * (1.0 - z);
  // Supersonic Mach shock diamonds inside ion-plasma beam
  float diamonds = 0.65 + 0.35 * sin(z * 26.0 - u_time * 34.0);
  float alpha = core * diamonds * (1.0 - smoothstep(0.55, 1.0, z)) * u_intensity;
  vec3 cNom = mix(vec3(0.15, 0.72, 1.0), vec3(0.92, 0.98, 1.0), exp(-r * r * 14.0));
  vec3 cRog = mix(vec3(1.0, 0.18, 0.24), vec3(1.0, 0.85, 0.45), exp(-r * r * 14.0));
  vec3 col = mix(cNom, cRog, u_rogueMode) * (1.6 * alpha);
  fragColor = vec4(col, alpha);
}
`;

const SHIELD_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_pos;
layout(location = 1) in vec3 a_nrm;
uniform mat4 u_model;
uniform mat4 u_viewProj;
out vec3 v_local;
out vec3 v_worldNrm;
out vec3 v_worldPos;
void main() {
  v_local = a_pos;
  vec4 wp = u_model * vec4(a_pos, 1.0);
  v_worldPos = wp.xyz;
  v_worldNrm = normalize(mat3(u_model) * a_nrm);
  gl_Position = u_viewProj * wp;
}
`;

const SHIELD_FRAG = `#version 300 es
precision highp float;
in vec3 v_local;
in vec3 v_worldNrm;
in vec3 v_worldPos;
out vec4 fragColor;
uniform vec3 u_camPos;
uniform float u_shieldAlpha;
uniform float u_time;
void main() {
  vec3 V = normalize(u_camPos - v_worldPos);
  float rim = pow(1.0 - abs(dot(normalize(v_worldNrm), V)), 2.1);
  // Engineer holographic hexagonal lattice interference
  float g1 = abs(sin((v_local.x * 8.0 + v_local.z * 6.0) + u_time * 4.0));
  float g2 = abs(sin((v_local.y * 9.0 - v_local.z * 6.0) - u_time * 3.0));
  float lattice = smoothstep(0.88, 0.99, max(g1, g2));
  float a = (rim * 0.65 + lattice * 0.55) * u_shieldAlpha;
  vec3 col = mix(vec3(0.22, 0.88, 1.0), vec3(1.0, 0.82, 0.28), lattice) * a * 1.4;
  fragColor = vec4(col, a);
}
`;

function compileProgram(gl, vsSrc, fsSrc) {
  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error(`GLSL compile error: ${info}`);
    }
    return sh;
  };
  const vs = compile(gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(`GLSL link error: ${gl.getProgramInfoLog(prog)}`);
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return prog;
}

// Compute exact 2-body Keplerian orbital elements & 3D ellipse points from polar state (r, vr, vt, theta)
function computeKeplerOrbit(r, vr, vt, theta, incRad) {
  // Planar basis inside inclined orbital plane:
  // e_x = [cos(theta), 0, sin(theta)] rotated by inclination around X axis
  const ci = Math.cos(incRad);
  const si = Math.sin(incRad);
  const planeToWorld = (px, pz) => [px, -pz * si, pz * ci];

  const h = r * vt; // specific angular momentum (mu = 1)
  const energy = 0.5 * (vr * vr + vt * vt) - 1.0 / r;

  // Position & velocity in 2D orbital plane
  const cth = Math.cos(theta);
  const sth = Math.sin(theta);
  const rx = r * cth;
  const rz = r * sth;
  const vx = vr * cth - vt * sth;
  const vz = vr * sth + vt * cth;

  // Eccentricity vector e = (v x h)/mu - r_hat = [vz * h - cth, -vx * h - sth]
  // Wait: in 2D (x, z) with angular momentum h = x*vz - z*vx = r*vt:
  // (v x h)_x = vz * h, (v x h)_z = -vx * h
  const ex = vz * h - cth;
  const ez = -vx * h - sth;
  const ecc = Math.hypot(ex, ez);
  const argPeri = ecc > 1e-4 ? Math.atan2(ez, ex) : theta;

  const p = h * h; // semi-latus rectum
  const periR = p / (1.0 + ecc);
  const apoR = ecc < 0.96 ? p / Math.max(0.04, 1.0 - ecc) : 4.2;

  const shipPos = planeToWorld(rx, rz);
  const shipVelDir = vec3Norm(planeToWorld(vx, vz));
  const planeNormal = vec3Norm([0, ci, si]);

  return {
    ecc,
    energy,
    p,
    argPeri,
    periR,
    apoR,
    shipPos,
    shipVelDir,
    planeNormal,
    planeToWorld,
  };
}

export async function initOrbitalSim3D() {
  const canvas = document.getElementById('lander-canvas');
  if (!canvas) return;

  // Fallback JS flight kernel matching examples/66_orbital_safety_sim.apsis
  let kernel = {
    orbital_pd_radial(r, targetR, vr) {
      const u = 0.62 * (targetR - r) - 1.45 * vr;
      return Math.max(-0.45, Math.min(0.45, u));
    },
    gated_orbital_radial(r, targetR, vr, vt, aiUr) {
      const fb = this.orbital_pd_radial(r, targetR, vr, vt);
      const ok =
        aiUr >= -0.45 &&
        aiUr <= 0.45 &&
        Math.abs(aiUr - fb) <= 0.22 &&
        r + vr * 0.35 + aiUr * 0.12 >= 1.2;
      return ok ? aiUr : fb;
    },
    gated_orbital_prograde(_r, vt, aiUt) {
      const ok = aiUt >= -0.35 && aiUt <= 0.35 && vt + aiUt * 0.25 >= 0.56 && vt + aiUt * 0.25 <= 1.08;
      return ok ? aiUt : 0.0;
    },
    step_orb_vr(r, vr, vt, ur, distR, dt) {
      const sr = Math.max(1.05, Math.min(4.0, r));
      const acc = (vt * vt) / sr - 1.0 / (sr * sr) + ur + distR;
      return Math.max(-1.35, Math.min(1.35, vr + acc * dt));
    },
    step_orb_vt(r, vr, vt, ut, dt) {
      const sr = Math.max(1.05, Math.min(4.0, r));
      const acc = -(vr * vt) / sr + ut;
      return Math.max(0.22, Math.min(1.55, vt + acc * dt));
    },
    step_orb_r(r, nextVr, dt) {
      return Math.max(1.06, Math.min(3.45, r + nextVr * dt));
    },
    is_orbit_safe(r, periR, apoR) {
      return r >= 1.18 && r <= 2.55 && periR >= 1.16 && apoR <= 2.85 ? 1n : 0n;
    },
  };

  try {
    const resp = await fetch('/assets/drone_sim.wasm?v=20261219e');
    if (resp.ok) {
      const bytes = await resp.arrayBuffer();
      const { instance } = await WebAssembly.instantiate(bytes, {});
      if (instance.exports && instance.exports.gated_orbital_radial) {
        kernel = instance.exports;
      }
    }
  } catch (_) {}

  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: true });
  if (!gl) return;

  gl.getExtension('EXT_color_buffer_float');
  const bgProg = compileProgram(gl, BG_VERT, BG_FRAG);
  const shipProg = compileProgram(gl, SHIP_VERT, SHIP_FRAG);
  const lineProg = compileProgram(gl, LINE_VERT, LINE_FRAG);
  const plumeProg = compileProgram(gl, PLUME_VERT, PLUME_FRAG);
  const shieldProg = compileProgram(gl, SHIELD_VERT, SHIELD_FRAG);

  const emptyVao = gl.createVertexArray();

  // Build 3D Prometheus spacecraft & articulated nacelle VAOs
  const makeMeshVao = (data) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const stride = 7 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 24);
    gl.bindVertexArray(null);
    return { vao, count: data.length / 7 };
  };

  const fuselageMesh = makeMeshVao(buildPrometheusFuselageMesh());
  const nacelleMesh = makeMeshVao(buildNacellePodMesh());

  const plumeData = buildPlumeConeMesh();
  const plumeVao = gl.createVertexArray();
  gl.bindVertexArray(plumeVao);
  const plumeVbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, plumeVbo);
  gl.bufferData(gl.ARRAY_BUFFER, plumeData, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);

  const shieldData = buildShieldSphereMesh();
  const shieldVao = gl.createVertexArray();
  gl.bindVertexArray(shieldVao);
  const shieldVbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, shieldVbo);
  gl.bufferData(gl.ARRAY_BUFFER, shieldData, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);

  const lineVao = gl.createVertexArray();
  gl.bindVertexArray(lineVao);
  const lineVbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, lineVbo);
  gl.bufferData(gl.ARRAY_BUFFER, 4096 * 28, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
  gl.bindVertexArray(null);

  // --- Orbital & Spacecraft Simulation State ---
  // Slightly elliptical initial orbit so Periapsis (Pe) & Apoapsis (Ap) are immediately distinct!
  let r = 1.56;
  let targetR = 1.56;
  let vr = 0.0;
  let vt = Math.sqrt(1.0 / 1.56) * 1.045;
  let theta = 0.42;
  let incDeg = 21;
  let warp = 1.0;

  // Camera state: modes = 'chase' | 'orrery' | 'bridge'
  let camMode = 'chase';
  let camYaw = -0.72;
  let camPitch = 0.48;
  let camZoom = 1.16; // multiplier on mode's base distance

  // Controls & Epistemic AI state
  let gateOn = true;
  let manualProgradeFrames = 0;
  let manualProgradeVal = 0.0;
  let manualRadialFrames = 0;
  let manualRadialVal = 0.0;
  let spikeFrames = 0;
  let spikeUr = 0.0;
  let spikeUt = 0.0;
  let anomalyFrames = 0;
  let intercepts = 0;
  let shieldFlash = 0.0;
  let gimbalPitchSmooth = 0.0;
  let gimbalSplaySmooth = 0.0;
  let bankRollSmooth = 0.0;

  const wakeTrail = [];

  // --- Bind DOM Elements ---
  const hudBadge = document.getElementById('sim-hud-badge');
  const altEl = document.getElementById('sim-alt');
  const velEl = document.getElementById('sim-vel');
  const apsisEl = document.getElementById('sim-apsis-pair');
  const thrustEl = document.getElementById('sim-thrust');
  const interceptsEl = document.getElementById('sim-intercepts');

  const markerShip = document.getElementById('sim-marker-ship');

  const camBtns = Array.from(document.querySelectorAll('[data-cam-mode]'));
  const zoomSlider = document.getElementById('sim-zoom-slider');
  const zoomInBtn = document.getElementById('sim-zoom-in');
  const zoomOutBtn = document.getElementById('sim-zoom-out');
  const camResetBtn = document.getElementById('sim-cam-reset');

  const targetSlider = document.getElementById('sim-target-slider');
  const targetValLabel = document.getElementById('sim-target-val');
  const incSlider = document.getElementById('sim-inc-slider');
  const incValLabel = document.getElementById('sim-inc-val');
  const warpBtns = Array.from(document.querySelectorAll('[data-sim-warp]'));

  const btnPrograde = document.getElementById('sim-burn-pro');
  const btnRetro = document.getElementById('sim-burn-retro');
  const btnRadOut = document.getElementById('sim-burn-out');
  const btnRadIn = document.getElementById('sim-burn-in');

  const gateBtn = document.getElementById('sim-toggle-gate');
  const spikeDiveBtn = document.getElementById('sim-spike-lo');
  const spikeEscBtn = document.getElementById('sim-spike-hi');
  const gustBtn = document.getElementById('sim-gust');
  const resetBtn = document.getElementById('sim-reset');

  function syncZoomUI() {
    if (zoomSlider) {
      zoomSlider.value = String(camZoom.toFixed(2));
      const pct = ((camZoom - 0.5) / (2.6 - 0.5)) * 100;
      zoomSlider.style.setProperty('--progress', `${pct.toFixed(1)}%`);
    }
  }

  function setCamMode(mode) {
    camMode = mode;
    if (mode === 'chase') {
      camYaw = -0.72;
      camPitch = 0.48;
      camZoom = 1.16;
    } else if (mode === 'orrery') {
      camYaw = 0.62;
      camPitch = 0.44;
      camZoom = 1.24;
    } else {
      camYaw = 0.08;
      camPitch = 0.14;
      camZoom = 0.78;
    }
    for (const b of camBtns) {
      const active = b.dataset.camMode === mode;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    }
    syncZoomUI();
  }

  for (const b of camBtns) {
    b.addEventListener('click', () => setCamMode(b.dataset.camMode));
  }

  zoomSlider?.addEventListener('input', () => {
    camZoom = Math.max(0.5, Math.min(2.6, Number(zoomSlider.value)));
    syncZoomUI();
  });
  zoomInBtn?.addEventListener('click', () => {
    camZoom = Math.max(0.5, camZoom - 0.18);
    syncZoomUI();
  });
  zoomOutBtn?.addEventListener('click', () => {
    camZoom = Math.min(2.6, camZoom + 0.18);
    syncZoomUI();
  });
  camResetBtn?.addEventListener('click', () => setCamMode(camMode));

  targetSlider?.addEventListener('input', () => {
    const altKm = Number(targetSlider.value);
    targetR = 1.0 + altKm / R_PLANET_KM;
    if (targetValLabel) targetValLabel.textContent = `${altKm.toLocaleString()} km`;
    const pct = ((altKm - 1500) / (8400 - 1500)) * 100;
    targetSlider.style.setProperty('--progress', `${pct.toFixed(1)}%`);
  });

  incSlider?.addEventListener('input', () => {
    incDeg = Number(incSlider.value);
    if (incValLabel) incValLabel.textContent = `${incDeg >= 0 ? '+' : ''}${incDeg}°`;
    const pct = ((incDeg + 45) / 90) * 100;
    incSlider.style.setProperty('--progress', `${pct.toFixed(1)}%`);
  });

  for (const wb of warpBtns) {
    wb.addEventListener('click', () => {
      warp = Number(wb.dataset.simWarp || 1);
      for (const b of warpBtns) {
        const on = b === wb;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      }
    });
  }

  btnPrograde?.addEventListener('click', () => {
    manualProgradeVal = 0.24;
    manualProgradeFrames = 28;
  });
  btnRetro?.addEventListener('click', () => {
    manualProgradeVal = -0.22;
    manualProgradeFrames = 28;
  });
  btnRadOut?.addEventListener('click', () => {
    manualRadialVal = 0.28;
    manualRadialFrames = 26;
    targetR = Math.min(2.4, r + 0.14);
    if (targetSlider) {
      const km = Math.round((targetR - 1.0) * R_PLANET_KM);
      targetSlider.value = String(km);
      if (targetValLabel) targetValLabel.textContent = `${km.toLocaleString()} km`;
    }
  });
  btnRadIn?.addEventListener('click', () => {
    manualRadialVal = -0.26;
    manualRadialFrames = 26;
    targetR = Math.max(1.25, r - 0.14);
    if (targetSlider) {
      const km = Math.round((targetR - 1.0) * R_PLANET_KM);
      targetSlider.value = String(km);
      if (targetValLabel) targetValLabel.textContent = `${km.toLocaleString()} km`;
    }
  });

  gateBtn?.addEventListener('click', () => {
    gateOn = !gateOn;
    gateBtn.classList.toggle('is-off', !gateOn);
    gateBtn.setAttribute('aria-pressed', String(gateOn));
    const statusSpan = gateBtn.querySelector('.gate-state-text');
    if (statusSpan) {
      statusSpan.textContent = gateOn ? 'ARMED (Verified)' : 'BYPASSED (Raw Alien AI!)';
    }
  });

  spikeDiveBtn?.addEventListener('click', () => {
    spikeUr = -2.65;
    spikeUt = -0.95;
    spikeFrames = 42;
  });
  spikeEscBtn?.addEventListener('click', () => {
    spikeUr = 2.75;
    spikeUt = 1.15;
    spikeFrames = 42;
  });
  gustBtn?.addEventListener('click', () => {
    anomalyFrames = 44;
  });

  resetBtn?.addEventListener('click', () => {
    r = 1.56;
    targetR = 1.56;
    vr = 0.0;
    vt = Math.sqrt(1.0 / 1.56) * 1.045;
    spikeFrames = 0;
    anomalyFrames = 0;
    manualProgradeFrames = 0;
    manualRadialFrames = 0;
    wakeTrail.length = 0;
    if (targetSlider) {
      targetSlider.value = '3360';
      if (targetValLabel) targetValLabel.textContent = '3,360 km';
    }
  });

  // --- 3D Orbit Drag & Pinch Zoom on Viewport ---
  const activePointers = new Map();
  let lastPinchDist = 0;

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const prev = activePointers.get(e.pointerId);
    if (!prev) return;
    scheduleFrame();
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    prev.x = e.clientX;
    prev.y = e.clientY;

    if (activePointers.size === 1) {
      camYaw -= dx * 0.0065;
      camPitch = Math.max(-1.28, Math.min(1.32, camPitch + dy * 0.0065));
    } else if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lastPinchDist > 8) {
        camZoom = Math.max(0.5, Math.min(2.6, camZoom * (lastPinchDist / Math.max(8, dist))));
        syncZoomUI();
      }
      lastPinchDist = dist;
    }
  });

  const endPointer = (e) => {
    activePointers.delete(e.pointerId);
    lastPinchDist = 0;
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('dblclick', () => setCamMode(camMode));

  // Leave ordinary scrolling and browser zoom to the page.
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (e.shiftKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        camZoom = Math.max(0.5, Math.min(2.6, camZoom + (e.deltaY || e.deltaX) * 0.0016));
        syncZoomUI();
      }
    },
    { passive: false }
  );

  // Uniform location cache helper
  const uLoc = (prog, name) => gl.getUniformLocation(prog, name);

  syncZoomUI();
  let simTime = 0;
  const sunDir = vec3Norm([0.82, 0.34, 0.46]);

  const nacelleMounts = [
    { x: -0.98, y: 0.04, z: 0.56, side: -1, fore: 1 },
    { x: 0.98, y: 0.04, z: 0.56, side: 1, fore: 1 },
    { x: -0.88, y: 0.06, z: -0.88, side: -1, fore: -1 },
    { x: 0.88, y: 0.06, z: -0.88, side: 1, fore: -1 },
  ];

  // Redraw paused scenes on demand so the camera still works.
  const pauseButton = document.getElementById('sim-pause');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let paused = motion.matches;
  let visible = !('IntersectionObserver' in window);
  let scheduled = false;

  function scheduleFrame() {
    if (!visible || scheduled) return;
    scheduled = true;
    requestAnimationFrame(frame);
  }

  function setPaused(value) {
    paused = value;
    pauseButton.textContent = paused ? 'Resume simulation' : 'Pause simulation';
    scheduleFrame();
  }
  pauseButton.hidden = false;
  pauseButton.addEventListener('click', () => setPaused(!paused));
  motion.addEventListener('change', (event) => setPaused(event.matches));
  const shell = canvas.closest('.sim-shell');
  shell.addEventListener('click', scheduleFrame);
  shell.addEventListener('input', scheduleFrame);
  canvas.addEventListener('wheel', scheduleFrame, { passive: true });
  window.addEventListener('resize', scheduleFrame);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      scheduleFrame();
    }).observe(shell);
  }

  function frame() {
    scheduled = false;
    if (!visible) return;
    const dt = paused ? 0 : 1 / 60;
    const dtPhys = dt * 0.38 * warp;
    simTime += dt;

    // 1. Synthesize nominal + manual + alien-override flight proposals
    const pdUr = Number(kernel.orbital_pd_radial(r, targetR, vr, vt));
    let propUr = pdUr + Math.sin(simTime * 1.9) * 0.015;
    let propUt = 0.0;

    if (manualRadialFrames > 0) {
      propUr += manualRadialVal;
      if (!paused) manualRadialFrames -= 1;
    }
    if (manualProgradeFrames > 0) {
      propUt += manualProgradeVal;
      if (!paused) manualProgradeFrames -= 1;
    }

    let rogueActive = false;
    if (spikeFrames > 0) {
      propUr = spikeUr;
      propUt = spikeUt;
      if (!paused) spikeFrames -= 1;
      rogueActive = true;
    }

    // 2. Execute Zero-LLVM Wasm32 Epistemic Gate `Claim[f64].verify_or(...)`
    let actUr;
    let actUt;
    if (gateOn) {
      actUr = Number(kernel.gated_orbital_radial(r, targetR, vr, vt, propUr));
      actUt = Number(kernel.gated_orbital_prograde(r, vt, propUt));
      if (Math.abs(actUr - propUr) > 0.12 || Math.abs(actUt - propUt) > 0.12) {
        if (!paused && shieldFlash < 0.25) intercepts += 1;
        shieldFlash = 1.0;
      }
    } else {
      actUr = Math.max(-2.8, Math.min(2.8, propUr));
      actUt = Math.max(-1.3, Math.min(1.3, propUt));
    }
    if (!paused) shieldFlash = Math.max(0.0, shieldFlash - 0.026);

    const distR = anomalyFrames > 0 ? -0.42 * Math.cos(anomalyFrames * 0.25) : 0.0;
    if (!paused && anomalyFrames > 0) anomalyFrames -= 1;

    // 3. Step 2-body Keplerian physics inside Wasm32
    vr = Number(kernel.step_orb_vr(r, vr, vt, actUr, distR, dtPhys));
    vt = Number(kernel.step_orb_vt(r, vr, vt, actUt, dtPhys));
    r = Number(kernel.step_orb_r(r, vr, dtPhys));
    theta += (vt / Math.max(1.05, r)) * dtPhys;

    const incRad = (incDeg * Math.PI) / 180;
    const orb = computeKeplerOrbit(r, vr, vt, theta, incRad);
    const safe = Number(kernel.is_orbit_safe(r, orb.periR, orb.apoR)) === 1;

    // Record 3D wake trail
    if (!paused) wakeTrail.push(orb.shipPos);
    if (wakeTrail.length > 110) wakeTrail.shift();

    // 4. Update Telemetry Readouts
    const altKm = Math.round((r - 1.0) * R_PLANET_KM);
    const velKms = (Math.hypot(vr, vt) * 7.9).toFixed(2);
    const peKm = Math.max(0, Math.round((orb.periR - 1.0) * R_PLANET_KM));
    const apKm = Math.min(29000, Math.round((orb.apoR - 1.0) * R_PLANET_KM));

    if (altEl) altEl.textContent = `${altKm.toLocaleString()} km`;
    if (velEl) velEl.textContent = `${velKms} km/s (e=${orb.ecc.toFixed(2)})`;
    if (apsisEl) apsisEl.textContent = `${peKm.toLocaleString()} / ${apKm.toLocaleString()} km`;
    if (thrustEl) {
      const claimMag = (Math.hypot(propUr, propUt) * 10).toFixed(1);
      const actMag = (Math.hypot(actUr, actUt) * 10).toFixed(1);
      thrustEl.textContent = `${claimMag} -> ${actMag} m/s²`;
    }
    if (interceptsEl) interceptsEl.textContent = `${intercepts} blocked`;

    if (hudBadge) {
      if (!safe) {
        hudBadge.textContent = '✗ CORRIDOR BREACH — UNVERIFIED ALIEN BURN';
        hudBadge.style.color = '#f87171';
      } else if (shieldFlash > 0.25) {
        hudBadge.textContent = '⟁ SHIELD INTERCEPT — Claim[f64].verify_or(...) Clamped';
        hudBadge.style.color = '#fbbf24';
      } else if (gateOn) {
        hudBadge.textContent = '◈ Wasm32 Epistemic Gate ARMED · 0 B Heap';
        hudBadge.style.color = '#34d399';
      } else {
        hudBadge.textContent = '⚠ GATE BYPASSED — Raw AI Driving Quad Nacelles';
        hudBadge.style.color = '#fb923c';
      }
    }

    // 5. Spacecraft 3D Basis & Articulated Quad-Nacelle Gimbal Angles
    const shipUpNominal = vec3Norm(orb.shipPos);
    const shipFwd = orb.shipVelDir;
    const shipRightNominal = vec3Norm(vec3Cross(shipUpNominal, shipFwd));
    const targetBank = -actUr * 0.45 + (manualProgradeFrames > 0 ? 0.12 : 0.0);
    bankRollSmooth += (targetBank - bankRollSmooth) * 0.1;

    const cb = Math.cos(bankRollSmooth);
    const sb = Math.sin(bankRollSmooth);
    const shipRight = vec3Add(vec3Scale(shipRightNominal, cb), vec3Scale(shipUpNominal, sb));
    const shipUp = vec3Add(vec3Scale(shipUpNominal, cb), vec3Scale(shipRightNominal, -sb));

    // Scale spacecraft carefully by camera mode so hull details are cinematic in Chase/Bridge
    // and visible as a crisp 3D tactical miniature in Planetary Orrery view!
    const shipScale = camMode === 'orrery' ? 0.115 : 0.088;
    const shipModel = mat4FromBasisPos(shipRight, shipUp, shipFwd, orb.shipPos, shipScale);

    // Nacelle gimbal: pitch tilts nozzles down/up for radial burns, or flips 180 deg for retrograde!
    const targetGimbalPitch =
      actUt < -0.06
        ? Math.PI * 0.82
        : Math.max(-0.95, Math.min(0.95, -actUr * 1.45));
    const targetSplay = 0.08 + Math.min(0.28, Math.abs(actUr) * 0.35);
    gimbalPitchSmooth += (targetGimbalPitch - gimbalPitchSmooth) * 0.14;
    gimbalSplaySmooth += (targetSplay - gimbalSplaySmooth) * 0.14;

    // 6. Compute 3D Camera Position & Matrices
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || 720;
    const h = canvas.clientHeight || 420;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    gl.viewport(0, 0, canvas.width, canvas.height);

    let camTarget;
    let camEye;
    let camUpVec = [0, 1, 0];

    if (camMode === 'orrery') {
      camTarget = [0, 0, 0];
      const dist = 3.85 * camZoom;
      camEye = [
        dist * Math.cos(camPitch) * Math.sin(camYaw),
        dist * Math.sin(camPitch),
        dist * Math.cos(camPitch) * Math.cos(camYaw),
      ];
    } else if (camMode === 'bridge') {
      // Close hull-side nose cam looking forward across the visor & planet horizon!
      const bridgeOffset = vec3Add(
        vec3Add(vec3Scale(shipRight, 0.085 * camZoom), vec3Scale(shipUp, 0.065 * camZoom)),
        vec3Scale(shipFwd, -0.08 * camZoom)
      );
      camEye = vec3Add(orb.shipPos, bridgeOffset);
      const lookDir = vec3Norm(
        vec3Add(
          vec3Add(vec3Scale(shipFwd, 1.0), vec3Scale(shipUp, -0.24 + (camPitch - 0.14) * 0.6)),
          vec3Scale(shipRight, (camYaw - 0.08) * 0.6)
        )
      );
      camTarget = vec3Add(camEye, lookDir);
      camUpVec = shipUp;
    } else {
      // Tactical Chase 3D: high-quarter orbit framing both the Prometheus ship & sunlit 3D exoplanet!
      camTarget = vec3Add(orb.shipPos, vec3Scale(shipUp, -0.09));
      const dist = 0.48 * camZoom;
      const localX = dist * Math.cos(camPitch) * Math.sin(camYaw);
      const localY = dist * Math.sin(camPitch);
      const localZ = -dist * Math.cos(camPitch) * Math.cos(camYaw);
      camEye = vec3Add(
        camTarget,
        vec3Add(
          vec3Add(vec3Scale(shipRight, localX), vec3Scale(shipUp, localY)),
          vec3Scale(shipFwd, localZ)
        )
      );
      // Keep horizon natural relative to ship & planet
      camUpVec = vec3Norm(vec3Add(vec3Scale(shipUp, 0.72), [0, 0.38, 0]));
    }

    const fovRad = (44 * Math.PI) / 180;
    const aspect = w / Math.max(1, h);
    const proj = mat4Perspective(fovRad, aspect, 0.03, 30.0);
    const view = mat4LookAt(camEye, camTarget, camUpVec);
    const viewProj = mat4Mul(proj, view);

    const camFwd = vec3Norm(vec3Sub(camTarget, camEye));
    const camRight = vec3Norm(vec3Cross(camFwd, camUpVec));
    const camUpOrtho = vec3Cross(camRight, camFwd);

    // --- PASS 1: Raymarched 3D Exoplanet, Clouds, Atmosphere, Rings & Deep Space ---
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.ALWAYS);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    gl.useProgram(bgProg);
    gl.uniform3fv(uLoc(bgProg, 'u_camPos'), camEye);
    gl.uniform3fv(uLoc(bgProg, 'u_camFwd'), camFwd);
    gl.uniform3fv(uLoc(bgProg, 'u_camRight'), camRight);
    gl.uniform3fv(uLoc(bgProg, 'u_camUp'), camUpOrtho);
    gl.uniform1f(uLoc(bgProg, 'u_tanHalfFov'), Math.tan(fovRad * 0.5));
    gl.uniform1f(uLoc(bgProg, 'u_aspect'), aspect);
    gl.uniformMatrix4fv(uLoc(bgProg, 'u_viewProj'), false, viewProj);
    gl.uniform1f(uLoc(bgProg, 'u_time'), simTime);
    gl.uniform3fv(uLoc(bgProg, 'u_sunDir'), sunDir);

    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // --- PASS 2: 3D Prometheus-Class Vessel + 4 Articulated Gimballing Nacelles ---
    gl.depthFunc(gl.LEQUAL);
    const thrustVisual = Math.min(
      1.0,
      0.24 + Math.hypot(actUr, actUt) * 2.1 + (manualProgradeFrames > 0 || manualRadialFrames > 0 ? 0.35 : 0.0)
    );
    const rogueFloat = !gateOn && rogueActive ? 1.0 : 0.0;

    gl.useProgram(shipProg);
    gl.uniformMatrix4fv(uLoc(shipProg, 'u_viewProj'), false, viewProj);
    gl.uniform3fv(uLoc(shipProg, 'u_camPos'), camEye);
    gl.uniform3fv(uLoc(shipProg, 'u_sunDir'), sunDir);
    gl.uniform1f(uLoc(shipProg, 'u_thrustPower'), thrustVisual);
    gl.uniform1f(uLoc(shipProg, 'u_rogueMode'), rogueFloat);
    gl.uniform1f(uLoc(shipProg, 'u_time'), simTime);

    gl.uniformMatrix4fv(uLoc(shipProg, 'u_model'), false, shipModel);
    gl.bindVertexArray(fuselageMesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, fuselageMesh.count);

    const nacelleModels = [];
    gl.bindVertexArray(nacelleMesh.vao);
    for (const nm of nacelleMounts) {
      const localMat = mat4Mul(
        mat4Translate(nm.x, nm.y, nm.z),
        mat4Mul(mat4RotateZ(nm.side * gimbalSplaySmooth), mat4RotateX(gimbalPitchSmooth))
      );
      const worldMat = mat4Mul(shipModel, localMat);
      nacelleModels.push(worldMat);
      gl.uniformMatrix4fv(uLoc(shipProg, 'u_model'), false, worldMat);
      gl.drawArrays(gl.TRIANGLES, 0, nacelleMesh.count);
    }

    // --- PASS 3: Depth-Tested 3D Keplerian Elliptical Orbit, Safe Corridor & Wake ---
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);

    const lineFloats = [];
    const pushSeg = (p0, p1, col0, col1) => {
      lineFloats.push(
        p0[0], p0[1], p0[2], col0[0], col0[1], col0[2], col0[3],
        p1[0], p1[1], p1[2], col1[0], col1[1], col1[2], col1[3]
      );
    };

    // Predicted Keplerian orbital ellipse (160 segments)
    const segs = 160;
    const orbCol = safe ? [0.22, 0.74, 0.98, 0.55] : [0.98, 0.32, 0.32, 0.72];
    let prevOrbPt = null;
    for (let i = 0; i <= segs; i++) {
      const nu = (i / segs) * Math.PI * 2;
      const denom = 1.0 + orb.ecc * Math.cos(nu);
      if (denom <= 0.08) {
        prevOrbPt = null;
        continue;
      }
      const rad = Math.min(4.5, orb.p / denom);
      const ang = orb.argPeri + nu;
      const pt = orb.planeToWorld(rad * Math.cos(ang), rad * Math.sin(ang));
      if (prevOrbPt) pushSeg(prevOrbPt, pt, orbCol, orbCol);
      prevOrbPt = pt;
    }

    // Inner (1.18 R) & Target (targetR) orbital reference rings
    const ringSegs = 96;
    for (const [refR, col] of [
      [1.18, [0.96, 0.36, 0.36, 0.20]],
      [targetR, [0.20, 0.88, 0.62, 0.24]],
    ]) {
      for (let i = 0; i < ringSegs; i++) {
        if (i % 2 === 1 && refR === 1.18) continue; // dashed inner danger boundary!
        const a0 = (i / ringSegs) * Math.PI * 2;
        const a1 = ((i + 1) / ringSegs) * Math.PI * 2;
        pushSeg(
          orb.planeToWorld(refR * Math.cos(a0), refR * Math.sin(a0)),
          orb.planeToWorld(refR * Math.cos(a1), refR * Math.sin(a1)),
          col,
          col
        );
      }
    }

    // Glowing ion wake ribbon behind ship
    for (let i = 1; i < wakeTrail.length; i++) {
      const a0 = ((i - 1) / wakeTrail.length) * 0.85;
      const a1 = (i / wakeTrail.length) * 0.85;
      const cBase = rogueFloat > 0.5 ? [1.0, 0.28, 0.22] : [0.32, 0.88, 1.0];
      pushSeg(wakeTrail[i - 1], wakeTrail[i], [...cBase, a0], [...cBase, a1]);
    }

    gl.useProgram(lineProg);
    gl.uniformMatrix4fv(uLoc(lineProg, 'u_viewProj'), false, viewProj);
    gl.bindVertexArray(lineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, lineVbo);
    const lineArr = new Float32Array(lineFloats);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, lineArr);
    gl.drawArrays(gl.LINES, 0, lineFloats.length / 7);

    // --- PASS 4: Volumetric Quad-Nacelle Ion-Plasma Shock-Diamond Plumes ---
    gl.useProgram(plumeProg);
    gl.uniformMatrix4fv(uLoc(plumeProg, 'u_viewProj'), false, viewProj);
    gl.uniform1f(uLoc(plumeProg, 'u_time'), simTime);
    gl.uniform1f(uLoc(plumeProg, 'u_intensity'), Math.min(1.15, thrustVisual * 1.15));
    gl.uniform1f(uLoc(plumeProg, 'u_rogueMode'), rogueFloat);
    gl.uniform1f(uLoc(plumeProg, 'u_plumeScale'), 0.45 + thrustVisual * 0.95);
    gl.bindVertexArray(plumeVao);
    for (const wm of nacelleModels) {
      gl.uniformMatrix4fv(uLoc(plumeProg, 'u_model'), false, wm);
      gl.drawArrays(gl.TRIANGLES, 0, plumeData.length / 5);
    }

    // --- PASS 5: Engineer Hexagonal Epistemic Shield Envelope on Spike Intercept ---
    if (shieldFlash > 0.01) {
      gl.useProgram(shieldProg);
      gl.uniformMatrix4fv(uLoc(shieldProg, 'u_viewProj'), false, viewProj);
      gl.uniformMatrix4fv(uLoc(shieldProg, 'u_model'), false, shipModel);
      gl.uniform3fv(uLoc(shieldProg, 'u_camPos'), camEye);
      gl.uniform1f(uLoc(shieldProg, 'u_shieldAlpha'), shieldFlash);
      gl.uniform1f(uLoc(shieldProg, 'u_time'), simTime);
      gl.bindVertexArray(shieldVao);
      gl.drawArrays(gl.TRIANGLES, 0, shieldData.length / 6);
    }

    gl.depthMask(true);
    gl.disable(gl.BLEND);

    // Only the wide orbital overview needs a locator for the distant ship.
    if (camMode === 'orrery') {
      const worldPt = orb.shipPos;
      const toPt = vec3Sub(worldPt, camEye);
      const distToPt = Math.hypot(toPt[0], toPt[1], toPt[2]);
      const dirToPt = vec3Scale(toPt, 1 / Math.max(1e-4, distToPt));
      const b = vec3Dot(camEye, dirToPt);
      const c = vec3Dot(camEye, camEye) - 0.99;
      const disc = b * b - c;
      const occluded = disc > 0 && -b - Math.sqrt(disc) > 0 && -b - Math.sqrt(disc) < distToPt;

      const scr = projectToScreen(viewProj, worldPt, w, h);
      markerShip.hidden = !scr?.visible || occluded;
      if (!markerShip.hidden) {
        const x = Math.max(6, Math.min(w - markerShip.offsetWidth - 14, scr.x));
        const y = Math.max(56, Math.min(h - 28, scr.y));
        markerShip.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      }
    } else {
      markerShip.hidden = true;
    }

    if (!paused) scheduleFrame();
  }

  setPaused(paused);
}
