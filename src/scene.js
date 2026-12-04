import * as THREE from 'three';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { gsap } from 'gsap';

const RED = 0xcb0011;
const MODES = new Set(['cover', 'desert', 'board', 'relief', 'content', 'finish']);
const TAU = Math.PI * 2;
const clamp = THREE.MathUtils.clamp;

// Broad asymmetric dunes: the narrow lee face makes an actual shaded ridge.
// The fine ripple is deliberately much smaller than the dune's silhouette.
function duneHeight(x, z) {
  const ridge = (center, height, wind, lee) => {
    const distance = z - center;
    const width = distance > 0 ? lee : wind;
    const roundedDistance = Math.sqrt(distance * distance + 0.32 * 0.32) - 0.32;
    return height * Math.exp(-Math.pow(roundedDistance / width, 1.35));
  };
  const a = -14 + Math.sin(x * 0.095) * 4.2 + x * 0.20;
  const b = -36 + Math.sin(x * 0.06 + 0.9) * 8 - x * 0.28;
  const c = 29 + Math.sin(x * 0.074 - 1) * 7 - x * 0.24;
  return -0.48 + ridge(a, 10.2, 15, 3.0) + ridge(b, 13.5, 19, 3.8)
    + ridge(c, 4.6, 11, 2.4);
}

function mapHeight(x, z) {
  const peak = (cx, cz, sx, sz, height) => height * Math.exp(-((x - cx) ** 2 / sx + (z - cz) ** 2 / sz));
  return 0.52 + peak(-9, -2, 100, 50, 3.8) + peak(5, -7, 63, 45, 3.3)
    + peak(12, 7, 55, 34, 2) + 0.13 * Math.sin(x * 0.55 + z * 0.33);
}

function heightGeometry(width, depth, columns, rows, sample, colorize) {
  const geometry = new THREE.PlaneGeometry(width, depth, columns, rows);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const color = new THREE.Color();
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const height = sample(x, z);
    position.setY(i, height);
    colorize(color, x, z, height);
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function sandTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const pixels = context.createImageData(256, 256);
  let seed = 312749;
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const pixel = i / 4;
    const x = pixel % 256;
    const y = Math.floor(pixel / 256);
    const wind = Math.sin(y / 256 * TAU * 8 + Math.sin(x / 256 * TAU) * 2.4);
    const grain = 107 + ((seed >>> 24) / 255) * 60 + wind * 12;
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = grain;
    pixels.data[i + 3] = 255;
  }
  context.putImageData(pixels, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(48, 42);
  return texture;
}

function contourGeometry(sample, width, depth) {
  const points = [];
  const nx = 96;
  const nz = 68;
  const dx = width / nx;
  const dz = depth / nz;
  // A small marching-squares contour set, draped on the real relief surface.
  for (let level = 0.8; level < 5.4; level += 0.32) {
    for (let iz = 0; iz < nz; iz += 1) {
      for (let ix = 0; ix < nx; ix += 1) {
        const x = ix * dx - width / 2;
        const z = iz * dz - depth / 2;
        const corners = [[x, z], [x + dx, z], [x + dx, z + dz], [x, z + dz]];
        const hits = [];
        for (let edge = 0; edge < 4; edge += 1) {
          const a = corners[edge];
          const b = corners[(edge + 1) % 4];
          const va = sample(a[0], a[1]);
          const vb = sample(b[0], b[1]);
          if ((va < level) === (vb < level)) continue;
          const t = (level - va) / (vb - va);
          hits.push([a[0] + (b[0] - a[0]) * t, level + 0.055, a[1] + (b[1] - a[1]) * t]);
        }
        for (let i = 0; i + 1 < hits.length; i += 2) points.push(...hits[i], ...hits[i + 1]);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  return geometry;
}

/** Static geometry, six-second camera approach, then a restrained camera arc. */
export class CinematicScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.available = false;
    this.titleReady = false;
    this.mode = 'content';
    this.chapterIndex = 0;
    this.disposed = false;
    this._frame = 0;
    this._timeline = null;
    this._contextLost = false;
    this._motionRequested = true;
    this._reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.motionEnabled = !this._reducedMotion.matches;
    this._progress = { travel: 1, arc: 0 };
    this._textures = new Set();
    this._lookAt = new THREE.Vector3();
    this._from = new THREE.Vector3();
    this._to = new THREE.Vector3();
    this._orbit = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);

    if (!canvas) return;
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.shadowMap.autoUpdate = false;
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x050403);
      this.scene.fog = new THREE.Fog(0x080503, 50, 135);
      this.camera = new THREE.PerspectiveCamera(42, 1, 0.2, 220);
      this._buildLights();
      this._buildDesert();
      this._buildBoard();
      this._buildRelief();
      this.available = true;
      canvas.dataset.sceneStatus = 'ready';
    } catch {
      this.renderer?.dispose();
      canvas.dataset.sceneStatus = 'unavailable';
      return;
    }

    this._onResize = () => this.resize();
    this._onMotionPreference = () => this.setMotion(this._motionRequested);
    this._onVisibility = () => {
      if (document.hidden) {
        this._timeline?.pause();
        this._stopFrame();
      } else {
        if (this.motionEnabled) this._timeline?.resume();
        this._render();
        this._requestFrame();
      }
    };
    this._onContextLost = event => {
      event.preventDefault();
      this._contextLost = true;
      this._timeline?.pause();
      this._stopFrame();
      document.documentElement.classList.remove('scene-type-ready');
      canvas.dataset.sceneStatus = 'unavailable';
    };
    this._onContextRestored = () => {
      this._contextLost = false;
      this.renderer.resetState();
      this.renderer.shadowMap.needsUpdate = true;
      canvas.dataset.sceneStatus = 'ready';
      if (this.motionEnabled && !document.hidden) this._timeline?.resume();
      this._render();
      if (this.titleReady) document.documentElement.classList.add('scene-type-ready');
      this._requestFrame();
    };
    this._tick = () => {
      this._frame = 0;
      this._render();
      this._requestFrame();
    };
    window.addEventListener('resize', this._onResize, { passive: true });
    document.addEventListener('visibilitychange', this._onVisibility);
    this._reducedMotion.addEventListener('change', this._onMotionPreference);
    canvas.addEventListener('webglcontextlost', this._onContextLost);
    canvas.addEventListener('webglcontextrestored', this._onContextRestored);
    this.resize();
    this.setMode('cover');
    this._loadTitle();
  }

  _buildLights() {
    this.ambient = new THREE.HemisphereLight(0xe4c89d, 0x180904, 0.82);
    this.sun = new THREE.DirectionalLight(0xffd5a0, 3.1);
    this.sun.position.set(-35, 23, -25);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -47, right: 47, top: 44, bottom: -44, near: 1, far: 120 });
    this.sun.shadow.normalBias = 0.16;
    this.sun.shadow.bias = -0.0002;
    this.sun.shadow.radius = 3;
    this.rim = new THREE.DirectionalLight(0xd73422, 1.25);
    this.rim.position.set(25, 13, -28);
    this.fill = new THREE.DirectionalLight(0xfff1da, 0.72);
    this.fill.position.set(3, 8, 35);
    this.scene.add(this.ambient, this.sun, this.sun.target, this.rim, this.fill);
  }

  _buildDesert() {
    this.desert = new THREE.Group();
    this.desert.name = 'sculpted-sand-dunes';
    const grain = sandTexture();
    if (grain) this._textures.add(grain);
    const geometry = heightGeometry(140, 112, 320, 256, duneHeight, (color, x, z, h) => {
      const variation = 0.5 + 0.5 * Math.sin(x * 0.11 + z * 0.07);
      color.setHSL(0.087 + variation * 0.012, 0.45, 0.28 + h * 0.010 + variation * 0.026);
    });
    this.sandMaterial = new THREE.MeshStandardMaterial({
      color: 0xd3aa72, vertexColors: true, roughness: 0.94, metalness: 0.025,
      bumpMap: grain, bumpScale: 0.105,
    });
    const terrain = new THREE.Mesh(geometry, this.sandMaterial);
    // Low-angle self-shadowing aliases along the dune crest on mobile GPUs.
    // The sun still shades the real lee slope; the terrain receives the title's shadow.
    terrain.receiveShadow = true;
    terrain.castShadow = false;
    this.desert.add(terrain);
    this.title = new THREE.Group();
    this.title.name = 'marketing-extruded-title';
    this.title.position.set(0, 2.15, 7.4);
    this.desert.add(this.title);
    this.scene.add(this.desert);
  }

  _buildBoard() {
    this.board = new THREE.Group();
    this.board.name = 'topographic-route-board';
    const slab = new THREE.Mesh(new THREE.BoxGeometry(45, 1, 31), new THREE.MeshStandardMaterial({ color: 0x181716, roughness: 0.74, metalness: 0.2 }));
    slab.position.y = -0.15;
    slab.castShadow = slab.receiveShadow = true;
    this.board.add(slab);
    const terrain = new THREE.Mesh(
      heightGeometry(42, 28, 100, 76, mapHeight, (color, x, z, h) => color.setHSL(0.09, 0.16, 0.12 + h * 0.024)),
      new THREE.MeshStandardMaterial({ color: 0xbbb19b, vertexColors: true, roughness: 0.93, metalness: 0.04 }),
    );
    terrain.castShadow = terrain.receiveShadow = true;
    this.board.add(terrain);
    this.board.add(new THREE.LineSegments(contourGeometry(mapHeight, 42, 28), new THREE.LineBasicMaterial({ color: 0xc5b99a, transparent: true, opacity: 0.36 })));
    const grid = [];
    for (let axis = 0; axis < 2; axis += 1) {
      const span = axis ? 28 : 42;
      const cross = axis ? 42 : 28;
      for (let line = -span / 2; line <= span / 2; line += 3.5) {
        for (let n = 0; n < 60; n += 1) {
          for (const t of [n, n + 1]) {
            const along = t / 60 * cross - cross / 2;
            const x = axis ? along : line;
            const z = axis ? line : along;
            grid.push(x, mapHeight(x, z) + 0.035, z);
          }
        }
      }
    }
    const gridGeometry = new THREE.BufferGeometry();
    gridGeometry.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3));
    this.board.add(new THREE.LineSegments(gridGeometry, new THREE.LineBasicMaterial({ color: 0xe2d7ba, transparent: true, opacity: 0.085 })));
    const waypoints = [[-17, 9], [-11, 3], [-4, 4], [3, -1], [10, -7], [17, -9]];
    const flatCurve = new THREE.CatmullRomCurve3(waypoints.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    const routeCurve = new THREE.Curve();
    routeCurve.getPoint = (t, target = new THREE.Vector3()) => {
      flatCurve.getPoint(t, target);
      target.y = mapHeight(target.x, target.z) + 0.17;
      return target;
    };
    const routeMaterial = new THREE.MeshStandardMaterial({ color: RED, emissive: RED, emissiveIntensity: 0.55, roughness: 0.45, metalness: 0.18 });
    this.board.add(new THREE.Mesh(new THREE.TubeGeometry(routeCurve, 180, 0.085, 7, false), routeMaterial));
    const pinGeometry = new THREE.CylinderGeometry(0.23, 0.23, 0.7, 16);
    const ringGeometry = new THREE.TorusGeometry(0.52, 0.055, 5, 36);
    for (const index of [0, 2, 4, 5]) {
      const [x, z] = waypoints[index];
      const y = mapHeight(x, z);
      const pin = new THREE.Mesh(pinGeometry, routeMaterial);
      pin.position.set(x, y + 0.4, z);
      pin.castShadow = true;
      const ring = new THREE.Mesh(ringGeometry, routeMaterial);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, y + 0.10, z);
      this.board.add(pin, ring);
    }
    const edgeGeometry = new THREE.EdgesGeometry(slab.geometry);
    const edge = new THREE.LineSegments(edgeGeometry, new THREE.LineBasicMaterial({ color: 0x8c7252, transparent: true, opacity: 0.42 }));
    edge.position.copy(slab.position);
    this.board.add(edge);
    this.board.position.set(1.5, -2, -4);
    this.scene.add(this.board);
  }

  _buildRelief() {
    this.relief = new THREE.Group();
    this.relief.name = 'red-black-architectural-relief';
    const red = new THREE.MeshStandardMaterial({ color: RED, emissive: 0x360002, emissiveIntensity: 0.26, roughness: 0.82, metalness: 0.06 });
    const deepRed = new THREE.MeshStandardMaterial({ color: 0x440006, roughness: 0.9, metalness: 0.04 });
    const black = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.92, metalness: 0.04 });
    const blackSide = new THREE.MeshStandardMaterial({ color: 0x480006, roughness: 0.88, metalness: 0.05 });
    const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
    const bars = [];
    const darkBars = [];
    const cuts = [];
    const matrix = new THREE.Object3D();
    // One continuous wall; its edges extend beyond the camera instead of framing tiles.
    const backing = new THREE.Mesh(new THREE.BoxGeometry(46, 43, 0.35), black);
    backing.position.set(8, 0, -0.24);
    backing.castShadow = backing.receiveShadow = true;
    this.relief.add(backing);
    const addShape = (shape, x, y, z = 0.1, depth = 0.18, material = red) => {
      const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 36 });
      const mesh = new THREE.Mesh(geometry, [material, blackSide]);
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      this.relief.add(mesh);
      return mesh;
    };

    // Unequal stripe fields continue past the frame and change direction mid-wall.
    for (let stripe = 0; stripe < 24; stripe += 1) {
      bars.push({ x: 10.5, y: 5.3 + stripe * 0.62, z: 0.03, w: 35, h: 0.25, d: 0.13 });
    }
    for (let stripe = 0; stripe < 25; stripe += 1) {
      bars.push({ x: 13.7 + stripe * 0.6, y: -5.1, z: 0.025, w: 0.24, h: 20.2, d: 0.12 });
    }
    for (let stripe = 0; stripe < 12; stripe += 1) {
      bars.push({ x: 4.1, y: -16.3 + stripe * 0.57, z: 0.035, w: 15.5, h: 0.21, d: 0.14 });
    }

    // The large V is intentionally cropped above and on the right. A black
    // silhouette separates it from the striped field without adding a tile frame.
    const v = new THREE.Shape();
    v.moveTo(-1, 20);
    v.lineTo(4.5, 20); v.lineTo(9.3, 3.6); v.lineTo(14.0, 20);
    v.lineTo(19.5, 20); v.lineTo(11.7, -7.6); v.lineTo(7.0, -7.6); v.closePath();
    const vBacking = addShape(v, -0.55, -0.12, 0.13, 0.12, black);
    vBacking.scale.set(1.065, 1.035, 1);
    addShape(v, 0, 0, 0.28, 0.20);

    // Thin inlaid cuts interrupt the large form rather than outlining each object.
    cuts.push({ x: 12.1, y: 8.8, z: 0.51, w: 31.8, h: 0.43, d: 0.035 });
    cuts.push({ x: 18.3, y: -1.9, z: 0.51, w: 20.4, h: 0.18, d: 0.035 });
    cuts.push({ x: 12.6, y: -12.9, z: 0.18, w: 0.7, h: 12.9, d: 0.045 });

    // A reverse (black-on-red) wedge joins the lower field to the vertical stripes.
    const wedge = new THREE.Shape();
    wedge.moveTo(10.9, -20); wedge.lineTo(30, -20); wedge.lineTo(30, -8.5);
    wedge.lineTo(23.1, -5.0); wedge.lineTo(16.4, -10.1); wedge.lineTo(10.9, -8.4); wedge.closePath();
    addShape(wedge, 0, 0, 0.08, 0.13);
    const negative = new THREE.Shape();
    negative.moveTo(17.3, -12.1); negative.lineTo(25.7, -8.1); negative.lineTo(28.8, -10.8);
    negative.lineTo(21, -15.2); negative.closePath();
    addShape(negative, 0, 0, 0.23, 0.08, black);

    const circle = new THREE.Shape();
    circle.absarc(0, 0, 0.72, 0, TAU, false);
    addShape(circle, -3.7, 7.4, 0.12, 0.16);
    const ring = new THREE.Shape();
    ring.absarc(0, 0, 1.1, 0, TAU, false);
    const ringHole = new THREE.Path();
    ringHole.absarc(0, 0, 0.98, 0, TAU, true);
    ring.holes.push(ringHole);
    addShape(ring, -0.5, -4.8, 0.08, 0.10);
    bars.push({ x: -0.5, y: -4.8, z: 0.18, w: 0.08, h: 4.6, d: 0.06 });
    bars.push({ x: -0.5, y: -4.8, z: 0.18, w: 4.6, h: 0.08, d: 0.06 });

    // Only a few low-contrast lines enter the left-hand text area.
    darkBars.push({ x: -6.7, y: 2.8, z: 0.02, w: 0.065, h: 14.6, d: 0.06 });
    darkBars.push({ x: -3.7, y: -2.7, z: 0.02, w: 10.8, h: 0.06, d: 0.06 });
    darkBars.push({ x: -6.1, y: -9.2, z: 0.02, w: 7.4, h: 0.06, d: 0.06 });
    const addBars = (instances, material) => {
      const mesh = new THREE.InstancedMesh(boxGeometry, material, instances.length);
      instances.forEach((bar, index) => {
        matrix.position.set(bar.x, bar.y, bar.z);
        matrix.scale.set(bar.w, bar.h, bar.d);
        matrix.updateMatrix();
        mesh.setMatrixAt(index, matrix.matrix);
      });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.instanceMatrix.needsUpdate = true;
      this.relief.add(mesh);
    };
    addBars(bars, red);
    addBars(darkBars, deepRed);
    addBars(cuts, black);
    this.relief.position.set(10.5, 5.5, -5);
    this.relief.rotation.y = -0.12;
    this.scene.add(this.relief);
  }

  async _loadTitle() {
    try {
      const base = import.meta.env?.BASE_URL || './';
      const font = await new FontLoader().loadAsync(`${base}fonts/anton-typeface.json`);
      if (this.disposed || !this.available) return;
      const geometry = new TextGeometry('MARKETING', {
        font, size: 5.8, depth: 0.8, curveSegments: 5,
        bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.035, bevelSegments: 2,
      });
      geometry.computeBoundingBox();
      const box = geometry.boundingBox;
      const width = box.max.x - box.min.x;
      geometry.translate(-(box.min.x + width / 2), -box.min.y, -0.4);
      const front = new THREE.MeshBasicMaterial({ color: 0xe00010, toneMapped: false });
      const side = new THREE.MeshStandardMaterial({ color: 0x85000a, emissive: 0x2c0003, emissiveIntensity: 0.4, roughness: 0.5, metalness: 0.18 });
      this.titleMesh = new THREE.Mesh(geometry, [front, side]);
      this.titleMesh.castShadow = this.titleMesh.receiveShadow = true;
      this._titleWidth = width;
      this.title.add(this.titleMesh);
      this._fitTitle();
      this.renderer.shadowMap.needsUpdate = true;
      this._render();
      this.titleReady = true;
      this.canvas.dataset.titleReady = 'true';
      if (!this._contextLost) document.documentElement.classList.add('scene-type-ready');
    } catch {
      // The HTML title stays visible when the local font is missing or invalid.
      this.titleReady = false;
      if (this.canvas) this.canvas.dataset.titleReady = 'false';
    }
  }

  _fitTitle() {
    if (!this.titleMesh) return;
    const aspectScale = Math.min(1, this.camera.aspect / 1.68);
    const scale = (34.2 / this._titleWidth) * aspectScale;
    this.titleMesh.scale.setScalar(scale);
    // Keep the baseline low enough to leave the upper Japanese heading clear.
    this.title.position.y = this.camera.aspect < 0.8 ? 3.9 : 2.15;
  }

  _cameraPreset() {
    const chapter = this.chapterIndex;
    const variation = ((chapter % 5) - 2) * 1.35;
    const portrait = this.camera.aspect < 0.8;
    switch (this.mode) {
      case 'cover':
        return { from: [1.5, 11.7, 43], to: [-0.8, 9.2, 36], target: [0, portrait ? 6.6 : 6.0, -6], arc: 0.06 };
      case 'desert':
        return { from: [18 + variation, 31, 30], to: [11 + variation, 24, 21], target: [-3, 1.8, -18], arc: -0.12 };
      case 'board':
        return { from: [15, 33, 35], to: [10, 27, 29], target: [1.5, 0, -3], arc: 0.085 };
      case 'relief':
        return { from: [15, 11, 42], to: [11, 9.5, 35], target: [4.5, 5.7, -4], arc: -0.07 };
      case 'finish':
        return { from: [-21, 32, 31], to: [-13, 25, 22], target: [1, 1.8, -19], arc: 0.1 };
      default:
        return { from: [0, 10, 36], to: [0, 10, 36], target: [0, 0, 0], arc: 0 };
    }
  }

  _updateCamera() {
    const preset = this._cameraPreset();
    this._from.fromArray(preset.from);
    this._to.fromArray(preset.to);
    this._lookAt.fromArray(preset.target);
    this.camera.position.lerpVectors(this._from, this._to, this._progress.travel);
    this._orbit.copy(this.camera.position).sub(this._lookAt);
    this._orbit.applyAxisAngle(this._up, this._progress.arc * preset.arc);
    this.camera.position.copy(this._lookAt).add(this._orbit);
    this.camera.lookAt(this._lookAt);
  }

  _animate(restart = true) {
    this._timeline?.kill();
    this._timeline = null;
    this._progress.travel = restart && this.motionEnabled ? 0 : 1;
    this._progress.arc = 0;
    if (!this.motionEnabled || this.mode === 'content') {
      this._stopFrame();
      this._render();
      return;
    }
    this._timeline = gsap.timeline();
    if (restart) this._timeline.to(this._progress, { travel: 1, duration: 6, ease: 'power3.out' });
    this._timeline.to(this._progress, { arc: 1, duration: 38, ease: 'sine.inOut', repeat: -1, yoyo: true });
    if (document.hidden) this._timeline.pause();
    this._render();
    this._requestFrame();
  }

  setMode(mode, chapterIndex = 0) {
    if (this.disposed || !this.available) return;
    const nextMode = MODES.has(mode) ? mode : 'content';
    const nextChapter = Number.isFinite(chapterIndex) ? chapterIndex : 0;
    if (nextMode === this.mode && nextChapter === this.chapterIndex && this._hasMode) return;
    this._hasMode = true;
    this.mode = nextMode;
    this.chapterIndex = nextChapter;
    this.canvas.dataset.sceneMode = nextMode;
    const desert = ['cover', 'desert', 'finish'].includes(nextMode);
    this.desert.visible = desert;
    this.title.visible = nextMode === 'cover';
    this.board.visible = nextMode === 'board';
    this.relief.visible = nextMode === 'relief';
    this.scene.background.set(desert ? 0x050403 : 0x030303);
    this.scene.fog.color.set(desert ? 0x080503 : 0x030303);
    this.scene.fog.near = desert ? 50 : 85;
    this.scene.fog.far = desert ? 135 : 180;
    this.sun.color.set(desert ? 0xffd5a0 : 0xffe2ce);
    this.sun.position.set(desert ? -35 : -25, desert ? 23 : 30, desert ? -25 : 24);
    this.sun.intensity = desert ? 3.1 : 3.6;
    this.ambient.intensity = desert ? 0.64 : 1.15;
    this.fill.intensity = desert ? 0.44 : 0.72;
    this.rim.intensity = nextMode === 'relief' ? 2.0 : 1.25;
    this.board.rotation.y = ((nextChapter % 3) - 1) * 0.045;
    this.renderer.shadowMap.needsUpdate = true;
    this._animate();
  }

  setMotion(enabled) {
    this._motionRequested = Boolean(enabled);
    const next = this._motionRequested && !this._reducedMotion.matches;
    if (next === this.motionEnabled) return;
    this.motionEnabled = next;
    if (!this.available || this.disposed) return;
    this._animate(false);
  }

  resize() {
    if (!this.available || this.disposed) return;
    const bounds = this.canvas.getBoundingClientRect();
    const width = Math.max(1, bounds.width || window.innerWidth);
    const height = Math.max(1, bounds.height || window.innerHeight);
    const pixelRatio = Math.min(window.devicePixelRatio || 1, width < 768 ? 1.5 : 1.75);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.fov = this.camera.aspect < 0.8 ? 46 : 42;
    this.camera.updateProjectionMatrix();
    const shadowSize = width < 768 ? 1024 : 2048;
    if (this.sun.shadow.mapSize.x !== shadowSize) {
      this.sun.shadow.mapSize.set(shadowSize, shadowSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this._fitTitle();
    this.renderer.shadowMap.needsUpdate = true;
    this._render();
  }

  _render() {
    if (!this.available || this.disposed || this._contextLost || document.hidden) return;
    this._updateCamera();
    this.renderer.render(this.scene, this.camera);
  }

  _requestFrame() {
    if (this._frame || this.disposed || !this.available || this._contextLost || document.hidden || !this.motionEnabled || this.mode === 'content') return;
    this._frame = requestAnimationFrame(this._tick);
  }

  _stopFrame() {
    if (this._frame) cancelAnimationFrame(this._frame);
    this._frame = 0;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this._timeline?.kill();
    this._stopFrame();
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisibility);
    this._reducedMotion.removeEventListener('change', this._onMotionPreference);
    this.canvas?.removeEventListener('webglcontextlost', this._onContextLost);
    this.canvas?.removeEventListener('webglcontextrestored', this._onContextRestored);
    const geometries = new Set();
    const materials = new Set();
    this.scene?.traverse(object => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) (Array.isArray(object.material) ? object.material : [object.material]).forEach(material => materials.add(material));
    });
    geometries.forEach(geometry => geometry.dispose());
    materials.forEach(material => material.dispose());
    this._textures.forEach(texture => texture.dispose());
    this.sun?.shadow.dispose();
    this.renderer?.dispose();
    document.documentElement.classList.remove('scene-type-ready');
    if (this.canvas) this.canvas.dataset.sceneStatus = 'disposed';
    this.available = false;
  }
}
