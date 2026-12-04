import * as THREE from 'three';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { gsap } from 'gsap';

const RED = 0xcb0011;
const MODES = new Set(['cover', 'desert', 'board', 'relief', 'assembly', 'v-finale', 'cyber', 'cyber-content', 'content', 'finish']);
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
  texture.repeat.set(18, 16);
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

/** Kinetic typography and terrain; animation clocks stop outside the active stage. */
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
    this._suspended = false;
    this._cyberTransition = 0;
    this._elapsed = 0;
    this._lastTick = 0;
    this._lastDraw = 0;
    this._lastShadow = -1;
    this._pointer = new THREE.Vector2();
    this._pointerTarget = new THREE.Vector2();
    this._motionRequested = true;
    this._reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.motionEnabled = !this._reducedMotion.matches;
    this._progress = { travel: 1, reveal: 1 };
    this._textures = new Set();
    this._lookAt = new THREE.Vector3();
    this._from = new THREE.Vector3();
    this._to = new THREE.Vector3();
    this._orbit = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    this._pivot = new THREE.Vector3();
    this._letterMeshes = [];
    this._reliefPieces = [];
    this._reliefFields = [];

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
      this._buildAtmosphere();
      this._buildBoard();
      this._buildRelief();
      this._buildAssembly();
      this._buildVFinale();
      this._buildCyber();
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
        if (this.motionEnabled && !this._suspended) this._timeline?.resume();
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
      if (this.motionEnabled && !document.hidden && !this._suspended) this._timeline?.resume();
      this._render();
      if (this.titleReady) document.documentElement.classList.add('scene-type-ready');
      this._requestFrame();
    };
    this._tick = time => {
      this._frame = 0;
      const delta = this._lastTick ? Math.min((time - this._lastTick) / 1000, 0.05) : 0;
      this._lastTick = time;
      this._elapsed += delta;
      this._pointer.lerp(this._pointerTarget, 1 - Math.exp(-delta * 5));
      if (this.mode !== 'cyber-content' || time - this._lastDraw >= 66) {
        this._lastDraw = time;
        this._render();
      }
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
    if (grain) {
      grain.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      this._textures.add(grain);
    }
    const geometry = heightGeometry(140, 112, 320, 256, duneHeight, (color, x, z, h) => {
      const variation = 0.5 + 0.23 * Math.sin(x * 0.09 + z * 0.13)
        + 0.17 * Math.sin(x * 0.21 - z * 0.07) + 0.10 * Math.sin(x * 0.031 - z * 0.036);
      color.setHSL(0.087 + variation * 0.009, 0.42 + variation * 0.08, 0.24 + h * 0.009 + variation * 0.06);
    });
    this.sandMaterial = new THREE.MeshStandardMaterial({
      color: 0xd3aa72, vertexColors: true, roughness: 0.94, metalness: 0,
      bumpMap: grain, bumpScale: 0.24,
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

  _buildAtmosphere() {
    const count = 1200;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    let seed = 821341;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let index = 0; index < count; index += 1) {
      positions[index * 3] = random() * 140 - 70;
      positions[index * 3 + 1] = 0.12 + random() ** 2 * 3.3;
      positions[index * 3 + 2] = random() * 83 - 51;
      seeds[index] = random();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: true,
      uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 }, uColor: { value: new THREE.Color(0xc4a06b) } },
      vertexShader: `
        uniform float uTime;
        uniform float uPixelRatio;
        attribute float aSeed;
        varying float vAlpha;
        float ridge(float distance, float height, float wind, float lee) {
          float width = distance > 0.0 ? lee : wind;
          float rounded = max(0.0, sqrt(distance * distance + 0.1024) - 0.32);
          return height * exp(-pow(rounded / width, 1.35));
        }
        float dune(vec2 p) {
          float a = -14.0 + sin(p.x * 0.095) * 4.2 + p.x * 0.20;
          float b = -36.0 + sin(p.x * 0.06 + 0.9) * 8.0 - p.x * 0.28;
          float c = 29.0 + sin(p.x * 0.074 - 1.0) * 7.0 - p.x * 0.24;
          return -0.48 + ridge(p.y - a, 10.2, 15.0, 3.0)
            + ridge(p.y - b, 13.5, 19.0, 3.8) + ridge(p.y - c, 4.6, 11.0, 2.4);
        }
        void main() {
          vec3 p = position;
          p.x = mod(p.x + 70.0 + uTime * (5.2 + aSeed * 4.8), 140.0) - 70.0;
          p.z += sin(uTime * 0.24 + aSeed * 6.283) * 1.1;
          p.y = dune(p.xz) + position.y + sin(uTime * 1.3 + aSeed * 13.0) * 0.10;
          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = clamp((1.8 + aSeed * 2.5) * (65.0 / max(5.0, -mvPosition.z)), 1.4, 11.0) * uPixelRatio;
          vAlpha = (0.2 + aSeed * 0.6) * smoothstep(-108.0, -18.0, mvPosition.z)
            * (1.0 - smoothstep(49.0, 69.0, abs(p.x)));
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float shape = 1.0 - smoothstep(0.12, 0.5, length(vec2(p.x, p.y * 5.0)));
          float alpha = shape * vAlpha * 0.40;
          if (alpha < 0.008) discard;
          gl_FragColor = vec4(uColor, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.dust = new THREE.Points(geometry, material);
    this.dust.name = 'horizontal-windblown-sand';
    this.dust.frustumCulled = false;
    this.dust.renderOrder = 3;
    this.desert.add(this.dust);

    this._hazeLayers = [];
    const layerGeometry = new THREE.PlaneGeometry(124, 9);
    const layers = [[-4, 6.2, -6, 0.095], [7, 11.8, -28, 0.14], [-9, 2.4, 16, 0.075]];
    for (const [index, [x, y, z, opacity]] of layers.entries()) {
      const haze = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 }, uPhase: { value: index * 2.1 }, uOpacity: { value: opacity }, uColor: { value: new THREE.Color(0xa58256) } },
        vertexShader: `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uPhase;
          uniform float uOpacity;
          uniform vec3 uColor;
          varying vec2 vUv;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float noise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
              mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
          }
          void main() {
            vec2 drift = vec2(vUv.x * 8.0 - uTime * 0.16 + uPhase, vUv.y * 4.0);
            float n = noise(drift) * 0.68 + noise(drift * 2.3 + 6.7) * 0.32;
            float edge = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
            edge *= pow(sin(vUv.y * 3.14159), 2.0);
            float alpha = edge * smoothstep(0.14, 0.90, n) * uOpacity;
            gl_FragColor = vec4(uColor, alpha);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      });
      const layer = new THREE.Mesh(layerGeometry, haze);
      layer.position.set(x, y, z);
      layer.rotation.x = -0.13;
      layer.userData.homeX = x;
      layer.userData.phase = index * 2.1;
      layer.renderOrder = index === 2 ? 4 : 2;
      layer.frustumCulled = false;
      this.desert.add(layer);
      this._hazeLayers.push(layer);
    }
  }

  _buildBoard() {
    this.board = new THREE.Group();
    this.board.name = 'topographic-route-board';
    const slab = new THREE.Mesh(new THREE.BoxGeometry(45, 1, 31), new THREE.MeshStandardMaterial({ color: 0x080a0c, roughness: 0.67, metalness: 0.34 }));
    slab.position.y = -0.15;
    slab.castShadow = slab.receiveShadow = true;
    this.board.add(slab);
    const terrain = new THREE.Mesh(
      heightGeometry(42, 28, 100, 76, mapHeight, (color, x, z, h) => color.setHSL(0.58, 0.025, 0.065 + h * 0.014)),
      new THREE.MeshStandardMaterial({ color: 0xc6c9c7, vertexColors: true, roughness: 0.76, metalness: 0.15, bumpMap: this.sandMaterial.bumpMap, bumpScale: 0.035 }),
    );
    terrain.castShadow = terrain.receiveShadow = true;
    this.board.add(terrain);
    this.board.add(new THREE.LineSegments(contourGeometry(mapHeight, 42, 28), new THREE.LineBasicMaterial({ color: 0xe9ece8, transparent: true, opacity: 0.56 })));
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
    this.board.add(new THREE.LineSegments(gridGeometry, new THREE.LineBasicMaterial({ color: 0xd2dae0, transparent: true, opacity: 0.10 })));
    const waypoints = [[-17, 9], [-11, 3], [-4, 4], [3, -1], [10, -7], [17, -9]];
    const flatCurve = new THREE.CatmullRomCurve3(waypoints.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    const routeCurve = new THREE.Curve();
    routeCurve.getPoint = (t, target = new THREE.Vector3()) => {
      flatCurve.getPoint(t, target);
      target.y = mapHeight(target.x, target.z) + 0.17;
      return target;
    };
    const routeMaterial = new THREE.MeshStandardMaterial({ color: RED, emissive: RED, emissiveIntensity: 0.55, roughness: 0.45, metalness: 0.18 });
    this.routeCurve = routeCurve;
    this.routeMesh = new THREE.Mesh(new THREE.TubeGeometry(routeCurve, 180, 0.10, 7, false), routeMaterial);
    this.board.add(new THREE.Mesh(new THREE.TubeGeometry(routeCurve, 180, 0.055, 6, false), new THREE.MeshBasicMaterial({ color: 0x500008 })));
    this.board.add(this.routeMesh);
    this.routePoint = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff5d3c, toneMapped: false }));
    this.routeHalo = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.55, 40), new THREE.MeshBasicMaterial({ color: 0xff3927, side: THREE.DoubleSide, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }));
    this.routeHalo.rotation.x = -Math.PI / 2;
    this.board.add(this.routePoint, this.routeHalo);
    this._routeMarkers = [];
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
      this._routeMarkers.push(ring);
      this.board.add(pin, ring);
    }
    const edgeGeometry = new THREE.EdgesGeometry(slab.geometry);
    const edge = new THREE.LineSegments(edgeGeometry, new THREE.LineBasicMaterial({ color: 0x929b9e, transparent: true, opacity: 0.33 }));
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
    const vFront = addShape(v, 0, 0, 0.28, 0.20);
    const vAssembly = new THREE.Group();
    vAssembly.add(vBacking, vFront);
    this.relief.add(vAssembly);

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
      this._reliefFields.push({ mesh, instances, phase: this._reliefFields.length * 1.3 });
    };
    addBars(bars, red);
    addBars(darkBars, deepRed);
    addBars(cuts, black);
    this.relief.position.set(10.5, 5.5, -5);
    this.relief.rotation.y = -0.12;
    this._reliefPieces = this.relief.children.filter(object => object !== backing && !object.isInstancedMesh)
      .map(object => ({ object, home: object.position.clone(), rotation: object.rotation.clone() }));
    this._reliefMatrix = new THREE.Object3D();
    this.scene.add(this.relief);
  }

  _buildAssembly() {
    this.assembly = new THREE.Group();
    this.assembly.name = 'precision-service-module';
    this._assemblyLayers = [];
    const brushCanvas = document.createElement('canvas');
    brushCanvas.width = 512;
    brushCanvas.height = 128;
    const context = brushCanvas.getContext('2d');
    let brush = null;
    if (context) {
      const pixels = context.createImageData(512, 128);
      let seed = 712091;
      for (let y = 0; y < 128; y += 1) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const row = 115 + (seed >>> 25);
        for (let x = 0; x < 512; x += 1) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          const value = row + (seed >>> 28) - 7;
          const offset = (y * 512 + x) * 4;
          pixels.data[offset] = pixels.data[offset + 1] = pixels.data[offset + 2] = value;
          pixels.data[offset + 3] = 255;
        }
      }
      context.putImageData(pixels, 0, 0);
      brush = new THREE.CanvasTexture(brushCanvas);
      brush.wrapS = brush.wrapT = THREE.RepeatWrapping;
      brush.repeat.set(2.2, 2);
      brush.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      this._textures.add(brush);
    }
    this._metalBrush = brush;
    const graphite = new THREE.MeshStandardMaterial({ color: 0x343a40, metalness: 0.44, roughness: 0.67, bumpMap: brush, bumpScale: 0.025 });
    const silver = new THREE.MeshStandardMaterial({ color: 0x8b9298, metalness: 0.55, roughness: 0.59, bumpMap: brush, bumpScale: 0.022 });
    const edge = new THREE.MeshStandardMaterial({ color: 0x565e66, metalness: 0.5, roughness: 0.62, bumpMap: brush, bumpScale: 0.025 });
    const pinMaterial = new THREE.MeshStandardMaterial({ color: 0xa1aab2, metalness: 0.68, roughness: 0.4 });
    const insetMaterial = new THREE.MeshStandardMaterial({ color: 0x181e24, metalness: 0.35, roughness: 0.76 });
    this._assemblyRed = new THREE.MeshStandardMaterial({ color: RED, emissive: 0x6a0007, emissiveIntensity: 0.28, metalness: 0.08, roughness: 0.68 });
    const rounded = (width, depth, radius) => {
      const shape = new THREE.Shape();
      const x = width / 2;
      const z = depth / 2;
      shape.moveTo(-x + radius, -z);
      shape.lineTo(x - radius, -z); shape.quadraticCurveTo(x, -z, x, -z + radius);
      shape.lineTo(x, z - radius); shape.quadraticCurveTo(x, z, x - radius, z);
      shape.lineTo(-x + radius, z); shape.quadraticCurveTo(-x, z, -x, z - radius);
      shape.lineTo(-x, -z + radius); shape.quadraticCurveTo(-x, -z, -x + radius, -z);
      return shape;
    };
    const hole = (shape, width, depth, radius) => {
      const path = new THREE.Path();
      path.setFromPoints(rounded(width, depth, radius).getPoints(12).reverse());
      shape.holes.push(path);
    };
    const plate = (open = false) => {
      const shape = rounded(15, 9, 0.55);
      if (open) hole(shape, 11.6, 5.6, 0.35);
      for (const x of [-6.4, 6.4]) for (const z of [-3.4, 3.4]) {
        const bore = new THREE.Path();
        bore.absarc(x, z, 0.245, 0, TAU, true);
        shape.holes.push(bore);
      }
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: 1.55, bevelEnabled: true, bevelSize: 0.10, bevelThickness: 0.10, bevelSegments: 2, curveSegments: 10 });
      geometry.translate(0, 0, -0.775);
      geometry.rotateX(-Math.PI / 2);
      return geometry;
    };
    const gasketShape = rounded(15.05, 9.05, 0.57);
    hole(gasketShape, 14.55, 8.55, 0.42);
    const gasketGeometry = new THREE.ExtrudeGeometry(gasketShape, { depth: 0.065, bevelEnabled: false, curveSegments: 10 });
    gasketGeometry.rotateX(-Math.PI / 2);
    const pinGeometry = new THREE.CylinderGeometry(0.17, 0.21, 1.05, 20);
    const collarGeometry = new THREE.CylinderGeometry(0.27, 0.27, 0.13, 24);
    const screwGeometry = new THREE.CylinderGeometry(0.31, 0.31, 0.10, 24);
    const slotGeometry = new THREE.BoxGeometry(0.31, 0.014, 0.065);
    for (let index = 0; index < 3; index += 1) {
      const layer = new THREE.Group();
      layer.name = ['base-tray', 'connection-core', 'machined-cap'][index];
      const body = new THREE.Mesh(plate(index === 0), [index === 1 ? graphite : silver, edge]);
      body.castShadow = body.receiveShadow = true;
      layer.add(body);
      const gasket = new THREE.Mesh(gasketGeometry, this._assemblyRed);
      gasket.position.y = -0.85;
      layer.add(gasket);
      if (index === 0) {
        const tray = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.2, 5.6), graphite);
        tray.position.y = -0.65;
        tray.receiveShadow = true;
        layer.add(tray);
      } else {
        const inset = new THREE.Mesh(new THREE.BoxGeometry(index === 1 ? 9.2 : 8.4, 0.045, index === 1 ? 4.4 : 4.8), index === 1 ? insetMaterial : graphite);
        inset.position.y = 0.89;
        inset.receiveShadow = true;
        layer.add(inset);
      }
      for (const x of [-6.4, 6.4]) for (const z of [-3.4, 3.4]) {
        if (index < 2) {
          const pin = new THREE.Mesh(pinGeometry, pinMaterial);
          pin.position.set(x, 1.32, z);
          pin.castShadow = true;
          const collar = new THREE.Mesh(collarGeometry, edge);
          collar.position.set(x, 0.94, z);
          layer.add(pin, collar);
        } else {
          const screw = new THREE.Mesh(screwGeometry, pinMaterial);
          screw.position.set(x, 0.91, z);
          const slot = new THREE.Mesh(slotGeometry, insetMaterial);
          slot.position.set(x, 0.968, z);
          layer.add(screw, slot);
        }
      }
      if (index === 1) {
        const finGeometry = new THREE.BoxGeometry(0.16, 1.37, 0.24);
        for (let fin = 0; fin < 13; fin += 1) {
          const rib = new THREE.Mesh(finGeometry, edge);
          rib.position.set(-2.52 + fin * 0.42, 0, 4.51);
          rib.castShadow = true;
          layer.add(rib);
        }
        for (const z of [-3.9, 3.9]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(12.7, 0.10, 0.13), silver);
          rail.position.set(0, 0.9, z);
          layer.add(rail);
        }
      }
      layer.position.y = index * 2;
      this._assemblyLayers.push(layer);
      this.assembly.add(layer);
    }
    const guideGeometry = new THREE.BufferGeometry();
    guideGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(8 * 2 * 3), 3));
    this._assemblyGuides = new THREE.LineSegments(guideGeometry, new THREE.LineBasicMaterial({ color: 0xdf1827, transparent: true, opacity: 0.45, depthWrite: false }));
    this._assemblyGuides.frustumCulled = false;
    this._assemblyGuideFrom = new THREE.Vector3();
    this._assemblyGuideTo = new THREE.Vector3();
    this.assembly.add(this._assemblyGuides);
    for (const x of [-5.8, 5.8]) for (const z of [-2.8, 2.8]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.58, 16), graphite);
      foot.position.set(x, -1.16, z);
      foot.castShadow = true;
      this.assembly.add(foot);
    }
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(66, 50), new THREE.MeshStandardMaterial({ color: 0x0b0e11, roughness: 0.82, metalness: 0.06 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -1.46;
    ground.receiveShadow = true;
    this.assembly.add(ground);
    this.assembly.position.set(12, -0.1, -7);
    this.assembly.rotation.y = -0.28;
    this.scene.add(this.assembly);
  }

  _buildVFinale() {
    this.vFinale = new THREE.Group();
    this.vFinale.name = 'laminated-v-finale';
    this._vFinalePieces = [];
    const silver = new THREE.MeshStandardMaterial({ color: 0xa0a5aa, roughness: 0.60, metalness: 0.48, bumpMap: this._metalBrush, bumpScale: 0.018 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x626b74, roughness: 0.66, metalness: 0.42, bumpMap: this._metalBrush, bumpScale: 0.025 });
    const graphite = new THREE.MeshStandardMaterial({ color: 0x14191f, roughness: 0.76, metalness: 0.3 });
    const sides = new THREE.MeshStandardMaterial({ color: 0x343a42, roughness: 0.66, metalness: 0.46 });
    this._vFinaleRed = new THREE.MeshStandardMaterial({ color: RED, emissive: 0x590004, emissiveIntensity: 0.32, roughness: 0.62, metalness: 0.14 });
    const outline = [[-11, 13], [-5, 13], [0, -4.5], [5, 13], [11, 13], [3.2, -13], [-3.2, -13]];
    const shapeFrom = polygon => {
      const shape = new THREE.Shape();
      polygon.forEach(([x, y], index) => index ? shape.lineTo(x, y) : shape.moveTo(x, y));
      shape.closePath();
      return shape;
    };
    const geometryFrom = (polygon, depth) => new THREE.ExtrudeGeometry(shapeFrom(polygon), {
      depth, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.035, bevelSegments: 1,
    });
    this._vFinaleBack = new THREE.Mesh(geometryFrom(outline, 0.58), [graphite, sides]);
    this._vFinaleBack.position.z = -1.15;
    this._vFinaleBack.castShadow = this._vFinaleBack.receiveShadow = true;
    this._vFinaleLaminate = new THREE.Mesh(geometryFrom(outline, 0.22), this._vFinaleRed);
    this._vFinaleLaminate.scale.set(1.015, 1.009, 1);
    this._vFinaleLaminate.position.z = -0.35;
    this.vFinale.add(this._vFinaleBack, this._vFinaleLaminate);
    const clipY = (polygon, bound, above) => {
      const output = [];
      for (let i = 0; i < polygon.length; i += 1) {
        const a = polygon[(i + polygon.length - 1) % polygon.length];
        const b = polygon[i];
        const inA = above ? a[1] >= bound : a[1] <= bound;
        const inB = above ? b[1] >= bound : b[1] <= bound;
        if (inA !== inB) {
          const t = (bound - a[1]) / (b[1] - a[1]);
          output.push([a[0] + (b[0] - a[0]) * t, bound]);
        }
        if (inB) output.push(b);
      }
      return output;
    };
    for (const side of [-1, 1]) {
      const leg = side === -1
        ? [[-11, 13], [-5, 13], [0, -4.5], [0, -13], [-3.2, -13]]
        : [[5, 13], [11, 13], [3.2, -13], [0, -13], [0, -4.5]];
      for (let band = 0; band < 6; band += 1) {
        const low = -13 + band * 26 / 6 + 0.055;
        const high = -13 + (band + 1) * 26 / 6 - 0.055;
        const polygon = clipY(clipY(leg, low, true), high, false);
        const centerX = (Math.min(...polygon.map(p => p[0])) + Math.max(...polygon.map(p => p[0]))) / 2;
        const centerY = (low + high) / 2;
        const geometry = geometryFrom(polygon, 0.48);
        geometry.translate(-centerX, -centerY, 0);
        const face = side === 1 && band === 4 ? this._vFinaleRed : side === -1 && band === 2 ? graphite : band % 3 === 0 ? steel : silver;
        const mesh = new THREE.Mesh(geometry, [face, sides]);
        mesh.position.set(centerX, centerY, 0);
        mesh.castShadow = mesh.receiveShadow = true;
        this._vFinalePieces.push({ mesh, home: mesh.position.clone(), side, band });
        this.vFinale.add(mesh);
      }
    }
    this._vFinaleFan = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, metalness: 0.48 }), 28);
    this._vFinaleFan.frustumCulled = false;
    this._vFinaleFan.castShadow = true;
    this._vFinaleFanData = [];
    const color = new THREE.Color();
    for (const side of [-1, 1]) for (let index = 0; index < 14; index += 1) {
      const slot = this._vFinaleFanData.length;
      this._vFinaleFanData.push({ side, index, length: 26 + index * 0.1 });
      color.set(index === 13 ? RED : index % 3 === 0 ? 0x777e86 : 0x424a53);
      this._vFinaleFan.setColorAt(slot, color);
    }
    this._vFinaleMatrix = new THREE.Object3D();
    this.vFinale.add(this._vFinaleFan);
    this.vFinale.position.set(17.5, 2, -5);
    this.vFinale.rotation.y = -0.13;
    this.scene.add(this.vFinale);
  }

  _buildCyber() {
    this.cyber = new THREE.Group();
    this.cyber.name = 'layered-cold-network';
    const nodes = [];
    const edges = [];
    const hubs = [];
    this._cyberPanels = [];
    let seed = 631109;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const addNode = (x, y, z, kind) => {
      nodes.push({ position: new THREE.Vector3(x, y, z), kind });
      return nodes.length - 1;
    };
    for (let layer = 0; layer < 7; layer += 1) {
      const x = 12 + Math.sin(layer * 0.8) * 4;
      const y = Math.sin(layer * 0.9) * 3.3;
      const z = 6 - layer * 13;
      const hub = addNode(x, y, z, 2);
      hubs.push(hub);
      if (layer) edges.push([hubs[layer - 1], hub, 1]);
      for (let branch = 0; branch < 5; branch += 1) {
        const bx = x + (branch - 2) * 4.0 + (random() - 0.5);
        const by = y + (branch % 2 ? 1 : -1) * (3.1 + random() * 1.6);
        const bz = z + (random() - 0.5) * 3.4;
        const branchNode = addNode(bx, by, bz, 1);
        edges.push([hub, branchNode, 0]);
        for (let leaf = 0; leaf < 3; leaf += 1) {
          const leafNode = addNode(bx + (leaf - 1) * 1.9 + (random() - 0.5), by + (random() - 0.5) * 3.0, bz - 2 - random() * 3, 0);
          edges.push([branchNode, leafNode, 0]);
        }
      }
      const panelGeometry = new THREE.PlaneGeometry(4.6 + layer % 2, 2.4);
      const panel = new THREE.Mesh(panelGeometry, new THREE.MeshBasicMaterial({ color: 0x344653, transparent: true, opacity: 0.15, depthWrite: false, side: THREE.DoubleSide }));
      panel.position.set(x + 1.8, y + 1.1, z - 0.4);
      panel.rotation.y = -0.22 + layer * 0.045;
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(panelGeometry), new THREE.LineBasicMaterial({ color: 0x8a9ca9, transparent: true, opacity: 0.32, depthWrite: false }));
      panel.add(edge);
      this.cyber.add(panel);
      this._cyberPanels.push({ mesh: panel, home: panel.position.clone(), angle: panel.rotation.y, phase: layer * 0.7 });
    }
    const nodeMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), nodes.length);
    const matrix = new THREE.Object3D();
    const color = new THREE.Color();
    nodes.forEach((node, index) => {
      matrix.position.copy(node.position);
      const size = node.kind === 2 ? 0.50 : node.kind === 1 ? 0.27 : 0.14;
      matrix.scale.set(size * (node.kind ? 1.55 : 1), size * 0.62, size * 0.42);
      matrix.updateMatrix();
      nodeMesh.setMatrixAt(index, matrix.matrix);
      color.set(node.kind === 2 ? 0x8fb7c8 : node.kind === 1 ? 0x55778e : 0x344f67);
      nodeMesh.setColorAt(index, color);
    });
    nodeMesh.material.transparent = true;
    nodeMesh.material.opacity = 0.25;
    nodeMesh.material.depthWrite = false;
    this.networkNodes = nodeMesh;
    this.cyber.add(nodeMesh);
    const linePositions = [];
    const lineColors = [];
    for (const [a, b, trunk] of edges) {
      linePositions.push(...nodes[a].position.toArray(), ...nodes[b].position.toArray());
      color.set(trunk ? 0x3f8ca5 : 0x526b7e);
      lineColors.push(...color.toArray(), ...color.toArray());
    }
    const lineGeometry = new THREE.BufferGeometry();
    lineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
    lineGeometry.setAttribute('color', new THREE.Float32BufferAttribute(lineColors, 3));
    this.networkLines = new THREE.LineSegments(lineGeometry, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.48, depthWrite: false }));
    this.cyber.add(this.networkLines);

    const packetStarts = [];
    const packetEnds = [];
    const packetPhases = [];
    for (const [a, b, trunk] of edges) {
      const phase = random();
      for (let trail = 0; trail < (trunk ? 5 : 3); trail += 1) {
        packetStarts.push(...nodes[a].position.toArray());
        packetEnds.push(...nodes[b].position.toArray());
        packetPhases.push(phase - trail * 0.035, trunk ? 0.25 : 0.36 + random() * 0.22, 1 - trail * 0.16);
      }
    }
    const packetGeometry = new THREE.BufferGeometry();
    packetGeometry.setAttribute('position', new THREE.Float32BufferAttribute(packetStarts, 3));
    packetGeometry.setAttribute('aEnd', new THREE.Float32BufferAttribute(packetEnds, 3));
    packetGeometry.setAttribute('aPacket', new THREE.Float32BufferAttribute(packetPhases, 3));
    const packetMaterial = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 }, uOpacity: { value: 1 } },
      vertexShader: `
        uniform float uTime;
        uniform float uPixelRatio;
        attribute vec3 aEnd;
        attribute vec3 aPacket;
        varying float vAlpha;
        void main() {
          float t = fract(aPacket.x + uTime * aPacket.y);
          vec3 p = mix(position, aEnd, t);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(100.0 / max(10.0, -mv.z), 1.1, 4.0) * uPixelRatio;
          vAlpha = sin(t * 3.14159) * aPacket.z * smoothstep(-150.0, -12.0, mv.z);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying float vAlpha;
        void main() {
          float shape = 1.0 - smoothstep(0.18, 0.5, length(gl_PointCoord - 0.5));
          gl_FragColor = vec4(0.23, 0.69, 0.86, shape * vAlpha * uOpacity);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.networkPackets = new THREE.Points(packetGeometry, packetMaterial);
    this.networkPackets.frustumCulled = false;
    this.cyber.add(this.networkPackets);
    this._buildCyberFilaments();
    this.cyber.position.set(1.3, 4.7, -4);
    this.scene.add(this.cyber);
  }

  _buildCyberFilaments() {
    this.filamentCloud = new THREE.Group();
    this.filamentCloud.name = 'living-blue-filament-cloud';
    this.filamentCloud.position.set(11, 1.5, -12);
    this.cyber.add(this.filamentCloud);
    let seed = 418993;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const pointPositions = [];
    const pointDensity = [];
    const linePositions = [];
    const lineDensity = [];
    const strands = [];
    const connect = (a, b, density) => {
      linePositions.push(...a, ...b);
      lineDensity.push(density, density);
    };
    for (let strand = 0; strand < 192; strand += 1) {
      const phase = random() * TAU;
      const phase2 = random() * TAU;
      const offsetY = (random() - 0.5) * 10.5;
      const offsetZ = (random() - 0.5) * 13;
      const density = 0.32 + random() * 0.68;
      const points = [];
      for (let step = 0; step < 128; step += 1) {
        const u = step / 127 * 2 - 1;
        const taper = 0.36 + 0.64 * Math.sqrt(Math.max(0, 1 - u * u));
        const point = [
          u * 20 + Math.sin(u * 5.1 + phase) * 2.1,
          (Math.sin(u * 2.8 + phase) * 3.4 + Math.sin(u * 9.2 + phase2) * 1.2 + offsetY) * taper,
          (Math.cos(u * 3.1 + phase) * 4.5 + Math.sin(u * 8.3 + phase2) * 1.7 + offsetZ) * taper,
        ];
        pointPositions.push(...point);
        pointDensity.push(density);
        if (step) connect(points[step - 1], point, density);
        points.push(point);
      }
      if (strand) {
        for (let step = 4; step < 124; step += 4) {
          const a = points[step];
          const b = strands[strand - 1][step];
          if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 3.0) connect(a, b, density * 0.55);
        }
      }
      strands.push(points);
    }
    const vertexShader = `
      uniform float uTime;
      uniform float uConverge;
      uniform float uPixelRatio;
      attribute float aDensity;
      varying float vAlpha;
      varying float vTint;
      void main() {
        vec3 p = position;
        p.x += sin(p.y * 0.33 + uTime * 0.22) * 0.55;
        p.y += sin(p.x * 0.16 + uTime * 0.24) * 0.70 + cos(p.z * 0.31 - uTime * 0.18) * 0.45;
        p.z += sin(p.x * 0.20 + p.y * 0.28 + uTime * 0.19) * 0.70;
        float c = smoothstep(0.0, 1.0, uConverge);
        float angle = c * (1.05 + sin(p.y * 0.17) * 0.28);
        p.xz = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * p.xz;
        p *= mix(vec3(1.0), vec3(0.25, 0.34, 0.35), c);
        p += vec3(-5.0, 0.1, 4.0) * c;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(220.0 / max(8.0, -mv.z), 1.6, 5.6) * uPixelRatio * (1.0 + c * 0.18);
        vAlpha = aDensity * smoothstep(-135.0, -13.0, mv.z) * (1.0 + c * 0.38);
        vTint = 0.5 + sin(position.x * 0.12 + position.z * 0.18 + aDensity * 3.0) * 0.5;
      }
    `;
    const geometry = (positions, density) => {
      const result = new THREE.BufferGeometry();
      result.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      result.setAttribute('aDensity', new THREE.Float32BufferAttribute(density, 1));
      return result;
    };
    const uniforms = () => ({ uTime: { value: 0 }, uConverge: { value: 0 }, uPixelRatio: { value: 1 }, uOpacity: { value: 0.13 } });
    const lineMaterial = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: uniforms(), vertexShader,
      fragmentShader: `
        uniform float uOpacity;
        varying float vAlpha;
        varying float vTint;
        void main() {
          vec3 blue = mix(vec3(0.04, 0.14, 0.31), vec3(0.12, 0.34, 0.60), vTint);
          gl_FragColor = vec4(blue, vAlpha * uOpacity);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    const pointMaterial = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: uniforms(), vertexShader,
      fragmentShader: `
        uniform float uOpacity;
        varying float vAlpha;
        varying float vTint;
        void main() {
          float radius = length(gl_PointCoord - 0.5);
          float alpha = exp(-radius * radius * 10.0) * vAlpha * uOpacity;
          vec3 blue = mix(vec3(0.035, 0.11, 0.29), vec3(0.08, 0.23, 0.55), vTint);
          gl_FragColor = vec4(blue, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.filamentLines = new THREE.LineSegments(geometry(linePositions, lineDensity), lineMaterial);
    this.filamentPoints = new THREE.Points(geometry(pointPositions, pointDensity), pointMaterial);
    this.filamentLines.frustumCulled = this.filamentPoints.frustumCulled = false;
    this.filamentCloud.add(this.filamentLines, this.filamentPoints);
    const flakeGeometry = new THREE.PlaneGeometry(1, 1);
    const flakeMaterial = new THREE.MeshStandardMaterial({ color: 0x8197a9, metalness: 0.35, roughness: 0.64, transparent: true, opacity: 0.31, depthWrite: false, side: THREE.DoubleSide });
    this.cyberFlakes = new THREE.InstancedMesh(flakeGeometry, flakeMaterial, 36);
    this.cyberFlakes.frustumCulled = false;
    this._cyberFlakeData = Array.from({ length: 36 }, () => ({
      position: new THREE.Vector3((random() - 0.5) * 49, (random() - 0.5) * 26, (random() - 0.5) * 36),
      rotation: new THREE.Euler(random() * 2.4, random() * 2.4, random() * TAU),
      size: 0.12 + random() * 0.48,
      phase: random() * TAU,
    }));
    this._cyberFlakeMatrix = new THREE.Object3D();
    this.filamentCloud.add(this.cyberFlakes);
  }

  async _loadTitle() {
    try {
      const base = import.meta.env?.BASE_URL || './';
      const font = await new FontLoader().loadAsync(`${base}fonts/anton-typeface.json`);
      if (this.disposed || !this.available) return;
      const front = new THREE.MeshBasicMaterial({ color: 0xe00010, toneMapped: false });
      const side = new THREE.MeshStandardMaterial({ color: 0x85000a, emissive: 0x2c0003, emissiveIntensity: 0.4, roughness: 0.4, metalness: 0.25 });
      this.titleMesh = new THREE.Group();
      const letters = [];
      let cursor = 0;
      let minX = Infinity;
      let maxX = -Infinity;
      let baseline = Infinity;
      for (const character of 'MARKETING') {
        const geometry = new TextGeometry(character, {
          font, size: 5.8, depth: 1.15, curveSegments: 5,
          bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.035, bevelSegments: 2,
        });
        geometry.computeBoundingBox();
        const box = geometry.boundingBox;
        const centerX = (box.min.x + box.max.x) / 2;
        const centerY = (box.min.y + box.max.y) / 2;
        minX = Math.min(minX, cursor + box.min.x);
        maxX = Math.max(maxX, cursor + box.max.x);
        baseline = Math.min(baseline, box.min.y);
        geometry.translate(-centerX, -centerY, -0.575);
        const mesh = new THREE.Mesh(geometry, [front, side]);
        mesh.name = `title-letter-${character}-${letters.length}`;
        mesh.castShadow = mesh.receiveShadow = true;
        letters.push({ mesh, x: cursor + centerX, y: centerY });
        cursor += (font.data.glyphs[character]?.ha || 600) * 5.8 / font.data.resolution;
      }
      this._titleWidth = maxX - minX;
      this._letterMeshes = letters.map(({ mesh, x, y }, index) => {
        const home = new THREE.Vector3(x - (minX + maxX) / 2, y - baseline, 0);
        mesh.position.copy(home);
        this.titleMesh.add(mesh);
        return { mesh, home, index };
      });
      this.title.add(this.titleMesh);
      this._fitTitle();
      this.renderer.shadowMap.needsUpdate = true;
      this.titleReady = true;
      this.canvas.dataset.titleReady = 'true';
      if (!this._contextLost) document.documentElement.classList.add('scene-type-ready');
      if (this.mode === 'cover') this._animate(this.motionEnabled);
      else this._render();
    } catch {
      // The HTML title stays visible when the local font is missing or invalid.
      this.titleReady = false;
      if (this.canvas) this.canvas.dataset.titleReady = 'false';
    }
  }

  _fitTitle() {
    if (!this.titleMesh) return;
    const aspectScale = Math.min(1, this.camera.aspect / 1.68);
    const readableWidth = this.camera.aspect < 0.8 ? 34.2 : 32.0;
    const scale = (readableWidth / this._titleWidth) * aspectScale;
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
        return { from: [portrait ? 9 : 18, 17.5, 59], to: [-0.8, 9.2, 38], target: [0, portrait ? 6.6 : 6.0, -6], arc: portrait ? 0.105 : 0.20, period: 10.5 };
      case 'desert':
        return { from: [29 + variation, 38, 43], to: [11 + variation, 24, 21], target: [-3, 1.8, -18], arc: -0.24, period: 11.5 };
      case 'board':
        return { from: [28, 41, 39], to: [10, 27, 29], target: [1.5, 0, -3], arc: 0.23, period: 10 };
      case 'relief':
        return { from: [24, 15, 51], to: [11, 9.5, 35], target: [4.5, 5.7, -4], arc: -0.15, period: 9.5 };
      case 'assembly':
        return portrait
          ? { from: [27, 28, 66], to: [22, 22, 54], target: [11.7, 3, -6], arc: 0.09, period: 9 }
          : { from: [29, 25, 49], to: [15.5, 16, 35], target: [-0.4, 4.7, -6], arc: 0.13, period: 9 };
      case 'v-finale':
        return { from: [31, 21, 67], to: [18, 13, 52], target: [-2.5, 3.1, -7], arc: 0.10, period: 10.5 };
      case 'cyber':
        return { from: [20, 14, 48], to: [7, 7.5, 22], target: [6, 4, -36], arc: 0.13, period: 10.8 };
      case 'cyber-content':
        return { from: [7, 10, 45], to: [7, 10, 45], target: [7, 4, -36], arc: 0.024, period: 34 };
      case 'finish':
        return { from: [-32, 39, 44], to: [-13, 25, 22], target: [1, 1.8, -19], arc: 0.23, period: 12 };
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
    const active = this.motionEnabled && this.mode !== 'content';
    const settled = Math.max(0, this._elapsed - 2.3);
    const ramp = active ? Math.min(settled / 1.4, 1) : 0;
    const phase = settled * TAU / (preset.period || 10);
    const angle = Math.sin(phase) * preset.arc * ramp;
    // Orbit the typography itself so a narrow viewport retains the complete word.
    this._pivot.copy(this._lookAt);
    if (this.mode === 'cover') this._pivot.set(0, this.camera.aspect < 0.8 ? 4.9 : 5.8, 7.4);
    this._orbit.copy(this.camera.position).sub(this._pivot).applyAxisAngle(this._up, angle);
    this.camera.position.copy(this._pivot).add(this._orbit);
    this._lookAt.sub(this._pivot).applyAxisAngle(this._up, angle).add(this._pivot);
    if (active) {
      const scale = this.mode === 'cover' ? 0.5 : this.mode === 'cyber-content' ? 0.15 : 1;
      this.camera.position.y += Math.sin(phase * 1.25) * 1.35 * ramp * scale;
      this.camera.position.z += Math.sin(phase * 0.75) * 1.05 * ramp * scale;
      const pointerScale = this.mode === 'cyber-content' ? 0.22 : this.mode === 'assembly' || this.mode === 'v-finale' ? 0.4 : 1;
      this.camera.position.x += this._pointer.x * (this.camera.aspect < 0.8 ? 0.4 : 1.25) * pointerScale;
      this.camera.position.y += this._pointer.y * 0.65 * pointerScale;
      this._lookAt.x += this._pointer.x * 0.18 * pointerScale;
      if (this.mode === 'cyber') this.camera.position.z += Math.sin(phase * 0.6) * 5.5 * ramp;
    }
    this.camera.lookAt(this._lookAt);
  }

  _updateObjects() {
    const moving = this.motionEnabled && this.mode !== 'content';
    const time = moving ? this._elapsed : 0;
    const reveal = moving ? this._progress.reveal : 1;
    const waveRamp = moving ? clamp((time - 2.0) / 1.8, 0, 1) : 0;
    if (this.mode === 'cover') {
      for (const { mesh, home, index } of this._letterMeshes) {
        const local = clamp((reveal * 12 - index) / 3, 0, 1);
        const settle = 1 - (1 - local) ** 3;
        const arrival = 1 - settle;
        const phase = time * TAU / 3.7 - index * 0.58;
        mesh.visible = local > 0.005;
        mesh.position.set(
          home.x + (index - 4) * 1.05 * arrival,
          home.y + (index % 2 ? -8 : 11) * arrival + Math.sin(phase) * 0.56 * waveRamp,
          (index % 2 ? 10 : -7) * arrival + Math.sin(phase * 0.81 + 0.8) * 0.78 * waveRamp,
        );
        mesh.rotation.set(
          (index % 2 ? -0.55 : 0.45) * arrival + Math.sin(phase * 0.72) * 0.065 * waveRamp,
          (index % 2 ? 1.15 : -1.05) * arrival + Math.sin(time * TAU / 5.8 - index * 0.39) * 0.15 * waveRamp,
          (index - 4) * 0.075 * arrival + Math.sin(phase) * 0.025 * waveRamp,
        );
        const scale = 0.16 + 0.84 * settle + Math.sin(local * Math.PI) * 0.12;
        mesh.scale.set(scale, scale * (1 + Math.sin(phase) * 0.027 * waveRamp), scale * (1 + Math.sin(phase * 0.67) * 0.24 * waveRamp));
      }
    }
    if (this.dust) {
      this.dust.material.uniforms.uTime.value = time;
      this.dust.material.uniforms.uPixelRatio.value = this.renderer.getPixelRatio();
    }
    for (const layer of this._hazeLayers || []) {
      layer.material.uniforms.uTime.value = time;
      layer.position.x = layer.userData.homeX + (moving ? Math.sin(time * 0.18 + layer.userData.phase) * 3 : 0);
    }
    if (this.mode === 'board' && this.routeMesh) {
      const duration = 7.8;
      const routeTime = moving ? (time % duration) / duration : 0.64;
      const pathProgress = moving ? clamp(routeTime * 1.18, 0.015, 1) : 1;
      const indexCount = this.routeMesh.geometry.index.count;
      this.routeMesh.geometry.setDrawRange(0, Math.max(42, Math.floor(indexCount * pathProgress / 42) * 42));
      this.routeCurve.getPoint(moving ? pathProgress : 0.64, this.routePoint.position);
      this.routePoint.position.y += 0.18;
      this.routeHalo.position.copy(this.routePoint.position);
      this.routeHalo.position.y -= 0.11;
      const pulse = moving ? (Math.sin(time * 4) + 1) / 2 : 0.4;
      this.routeHalo.scale.setScalar(1 + pulse * 0.85);
      this.routeHalo.material.opacity = 0.65 - pulse * 0.32;
      for (const [index, marker] of this._routeMarkers.entries()) {
        const beat = moving ? Math.max(0, Math.sin(time * 2.6 - index * 0.9)) : 0;
        marker.scale.setScalar(1 + beat * 0.4);
      }
    }
    if (this.mode === 'relief') {
      for (const [index, piece] of this._reliefPieces.entries()) {
        const local = clamp(reveal * 1.8 - index * 0.08, 0, 1);
        const arrival = moving ? (1 - local) ** 3 : 0;
        const phase = time * TAU / 7.5 + index * 0.83;
        piece.object.position.copy(piece.home);
        piece.object.position.z += moving ? arrival * -8 + Math.sin(phase) * 1.2 * waveRamp : 0;
        piece.object.position.y += moving ? arrival * (index % 2 ? 5 : -4) + Math.sin(phase * 0.7) * 0.4 * waveRamp : 0;
        piece.object.rotation.copy(piece.rotation);
        piece.object.rotation.y += moving ? arrival * 0.4 + Math.sin(phase) * 0.105 * waveRamp : 0;
      }
      for (const field of this._reliefFields) {
        field.instances.forEach((bar, index) => {
          const phase = time * TAU / 6.5 + index * 0.18 + field.phase;
          const depth = moving ? Math.sin(phase) * 0.65 * waveRamp - (1 - reveal) * 5 : 0;
          this._reliefMatrix.position.set(bar.x, bar.y + (moving ? Math.sin(phase * 0.7) * 0.18 * waveRamp : 0), bar.z + depth);
          this._reliefMatrix.rotation.set(0, moving ? Math.sin(phase) * 0.045 * waveRamp : 0, 0);
          this._reliefMatrix.scale.set(bar.w, bar.h, bar.d);
          this._reliefMatrix.updateMatrix();
          field.mesh.setMatrixAt(index, this._reliefMatrix.matrix);
        });
        field.mesh.instanceMatrix.needsUpdate = true;
      }
    }
    if ((this.mode === 'cyber' || this.mode === 'cyber-content') && this.networkPackets) {
      const background = this.mode === 'cyber-content';
      const convergence = moving ? (this._cyberTransition || 0) : 0;
      this.networkPackets.material.uniforms.uTime.value = time * (background ? 0.35 : 1);
      this.networkPackets.material.uniforms.uPixelRatio.value = this.renderer.getPixelRatio();
      this.networkPackets.material.uniforms.uOpacity.value = (background ? 0.22 : 0.35) * (1 - convergence * 0.7);
      this.networkLines.material.opacity = (background ? 0.06 : 0.10) * (0.3 + reveal * 0.7) * (1 - convergence * 0.75);
      this.networkNodes.material.opacity = (background ? 0.08 : 0.12) * (1 - convergence * 0.75);
      for (const { mesh, home, angle, phase } of this._cyberPanels) {
        mesh.position.copy(home);
        mesh.position.y += moving ? Math.sin(time * 0.55 + phase) * (background ? 0.10 : 0.28) : 0;
        mesh.rotation.y = angle + (moving ? Math.sin(time * 0.4 + phase) * 0.035 : 0);
        mesh.material.opacity = 0.035 * (1 - convergence * 0.8);
        mesh.children[0].material.opacity = 0.09 * (1 - convergence * 0.8);
      }
      if (this.filamentLines) {
        for (const [index, object] of [this.filamentLines, this.filamentPoints].entries()) {
          object.material.uniforms.uTime.value = time * (background ? 0.55 : 1);
          object.material.uniforms.uConverge.value = convergence;
          object.material.uniforms.uPixelRatio.value = this.renderer.getPixelRatio();
          object.material.uniforms.uOpacity.value = index ? (background ? 0.46 : 0.62) : (background ? 0.18 : 0.25);
        }
        this._cyberFlakeData.forEach((flake, index) => {
          const p = this._cyberFlakeMatrix.position;
          p.copy(flake.position).multiplyScalar(1 - convergence * 0.66);
          p.x += -5 * convergence + (moving ? Math.sin(time * 0.17 + flake.phase) * 0.6 : 0);
          p.y += moving ? Math.sin(time * 0.22 + flake.phase) * 0.45 : 0;
          p.z += 4 * convergence;
          this._cyberFlakeMatrix.rotation.copy(flake.rotation);
          this._cyberFlakeMatrix.rotation.y += moving ? Math.sin(time * 0.18 + flake.phase) * 0.3 : 0;
          this._cyberFlakeMatrix.scale.set(flake.size, flake.size * 0.56, 1);
          this._cyberFlakeMatrix.updateMatrix();
          this.cyberFlakes.setMatrixAt(index, this._cyberFlakeMatrix.matrix);
        });
        this.cyberFlakes.instanceMatrix.needsUpdate = true;
      }
    }
    if (this.mode === 'assembly') {
      const expansion = moving ? 0.5 + Math.cos(time * TAU / 7) * 0.5 : 0.18;
      for (const [index, layer] of this._assemblyLayers.entries()) {
        layer.position.set(index * 0.48 * expansion, index * 2 + index * 3.05 * expansion, -index * 0.21 * expansion);
        layer.rotation.y = index * 0.018 * expansion;
      }
      this._assemblyRed.emissiveIntensity = 0.22 + (1 - expansion) * 0.48;
      const position = this._assemblyGuides.geometry.attributes.position;
      let point = 0;
      for (let level = 0; level < 2; level += 1) {
        const lower = this._assemblyLayers[level];
        const upper = this._assemblyLayers[level + 1];
        for (const x of [-6.4, 6.4]) for (const z of [-3.4, 3.4]) {
          this._assemblyGuideFrom.set(x, 1.85, z).applyEuler(lower.rotation).add(lower.position);
          this._assemblyGuideTo.set(x, -0.85, z).applyEuler(upper.rotation).add(upper.position);
          if (this._assemblyGuideTo.y < this._assemblyGuideFrom.y) this._assemblyGuideTo.copy(this._assemblyGuideFrom);
          position.setXYZ(point++, this._assemblyGuideFrom.x, this._assemblyGuideFrom.y, this._assemblyGuideFrom.z);
          position.setXYZ(point++, this._assemblyGuideTo.x, this._assemblyGuideTo.y, this._assemblyGuideTo.z);
        }
      }
      position.needsUpdate = true;
      this._assemblyGuides.material.opacity = expansion * 0.48;
    }
    if (this.mode === 'v-finale') {
      const expansion = moving ? (0.5 + Math.cos(time * TAU / 9) * 0.5) ** 2.2 : 0;
      for (const { mesh, home, side, band } of this._vFinalePieces) {
        mesh.position.copy(home);
        mesh.position.x += side * (1.5 + band * 0.26) * expansion;
        mesh.position.y += (band - 2.5) * 0.85 * expansion;
        mesh.position.z += (1.5 + band * 0.24) * expansion;
        mesh.rotation.set(0, side * 0.16 * expansion, side * 0.035 * expansion);
      }
      this._vFinaleBack.position.z = -1.15 - expansion * 1.1;
      this._vFinaleLaminate.position.z = -0.35 - expansion * 0.35;
      this._vFinaleRed.emissiveIntensity = 0.24 + (1 - expansion) * 0.4;
      this._vFinaleFanData.forEach(({ side, index, length }, slot) => {
        const angle = side * (0.37 + (0.02 + index * 0.012) * expansion);
        const matrix = this._vFinaleMatrix;
        matrix.position.set(Math.sin(angle) * length / 2, -13 + Math.cos(angle) * length / 2, -1.6 - index * 0.045);
        matrix.rotation.set(0, 0, -angle);
        matrix.scale.set(0.065, length, 0.11);
        matrix.updateMatrix();
        this._vFinaleFan.setMatrixAt(slot, matrix.matrix);
      });
      this._vFinaleFan.instanceMatrix.needsUpdate = true;
    }
  }

  _animate(restart = true) {
    this._timeline?.kill();
    this._timeline = null;
    const background = this.mode === 'cyber-content';
    this._progress.travel = restart && this.motionEnabled && !background ? 0 : 1;
    this._progress.reveal = restart && this.motionEnabled && !background ? 0 : 1;
    this._elapsed = 0;
    this._lastTick = 0;
    this._lastShadow = -1;
    this.renderer.shadowMap.needsUpdate = true;
    if (!this.motionEnabled || this.mode === 'content') {
      this._stopFrame();
      this._render();
      return;
    }
    this._timeline = gsap.timeline();
    if (restart && !background) {
      this._timeline.to(this._progress, { travel: 1, duration: 3.2, ease: 'power3.out' }, 0);
      this._timeline.to(this._progress, { reveal: 1, duration: 2.4, ease: 'none' }, 0.15);
    }
    if (document.hidden || this._suspended) this._timeline.pause();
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
    this.assembly.visible = nextMode === 'assembly';
    this.vFinale.visible = nextMode === 'v-finale';
    const cyber = nextMode === 'cyber' || nextMode === 'cyber-content';
    this.cyber.visible = cyber;
    this.scene.background.set(desert ? 0x050403 : cyber ? 0x030810 : 0x030303);
    this.scene.fog.color.set(desert ? 0x080503 : cyber ? 0x030810 : 0x030303);
    this.scene.fog.near = desert ? 50 : 85;
    this.scene.fog.far = desert ? 135 : 180;
    const industrial = nextMode === 'board' || nextMode === 'assembly' || nextMode === 'v-finale' || cyber;
    this.sun.color.set(desert ? 0xffd5a0 : industrial ? 0xe4e8ef : 0xffe2ce);
    this.ambient.color.set(industrial ? 0xbac9d4 : 0xe4c89d);
    this.fill.color.set(industrial ? 0xe0e7ef : 0xfff1da);
    this.rim.color.set(cyber ? 0x86b4d2 : nextMode === 'assembly' || nextMode === 'v-finale' ? 0xe5ecf2 : 0xd73422);
    this.sun.position.set(desert ? -35 : -25, desert ? 23 : 30, desert ? -25 : 24);
    this.sun.intensity = desert ? 3.1 : 3.6;
    this.sun.shadow.normalBias = nextMode === 'assembly' || nextMode === 'v-finale' ? 0.035 : 0.16;
    this.ambient.intensity = desert ? 0.64 : 1.15;
    this.fill.intensity = desert ? 0.44 : 0.72;
    this.rim.intensity = nextMode === 'relief' || nextMode === 'assembly' || nextMode === 'v-finale' ? 2.0 : 1.25;
    this.renderer.shadowMap.enabled = !cyber;
    this.board.rotation.y = ((nextChapter % 3) - 1) * 0.045;
    this.renderer.shadowMap.needsUpdate = true;
    this._animate();
  }

  setMotion(enabled) {
    this._motionRequested = Boolean(enabled);
    // The UI owns the initial OS preference and explicit ON / OFF overrides.
    const next = this._motionRequested;
    if (next === this.motionEnabled) return;
    this.motionEnabled = next;
    if (!this.available || this.disposed) return;
    this._animate(false);
  }

  replay() {
    if (this.disposed || !this.available || this.mode === 'content') return;
    this._animate(true);
  }

  setSuspended(suspended) {
    this._suspended = Boolean(suspended);
    if (this._suspended) {
      this._timeline?.pause();
      this._stopFrame();
    } else if (!document.hidden && this.available && !this.disposed) {
      if (this.motionEnabled) this._timeline?.resume();
      this._render();
      this._requestFrame();
    }
  }

  nudge(x = 0, y = 0) {
    this._pointerTarget.set(clamp(Number(x) || 0, -1, 1), clamp(Number(y) || 0, -1, 1));
  }

  setCyberTransition(progress = 0) {
    this._cyberTransition = clamp(Number(progress) || 0, 0, 1);
    if (!this.motionEnabled || this.disposed || !this.available || this._suspended || document.hidden) return;
    if (this.mode === 'cyber' || this.mode === 'cyber-content') this._render();
  }

  resize() {
    if (!this.available || this.disposed) return;
    const bounds = this.canvas.getBoundingClientRect();
    const width = Math.max(1, bounds.width || window.innerWidth);
    const height = Math.max(1, bounds.height || window.innerHeight);
    const pixelRatio = Math.min(window.devicePixelRatio || 1, width < 768 ? 1.5 : 1.75);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.dust?.geometry.setDrawRange(0, width < 768 ? 650 : 1200);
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
    if (!this.available || this.disposed || this._contextLost || this._suspended || document.hidden) return;
    this._updateObjects();
    this._updateCamera();
    const shadowInterval = this.mode === 'assembly' || this.mode === 'v-finale' ? 0.033 : 0.066;
    if (this.motionEnabled && ['cover', 'board', 'relief', 'assembly', 'v-finale'].includes(this.mode) && this._elapsed - this._lastShadow > shadowInterval) {
      this.renderer.shadowMap.needsUpdate = true;
      this._lastShadow = this._elapsed;
    }
    this.renderer.render(this.scene, this.camera);
  }

  _requestFrame() {
    if (this._frame || this.disposed || !this.available || this._contextLost || this._suspended || document.hidden || !this.motionEnabled || this.mode === 'content') return;
    this._frame = requestAnimationFrame(this._tick);
  }

  _stopFrame() {
    if (this._frame) cancelAnimationFrame(this._frame);
    this._frame = 0;
    this._lastTick = 0;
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
      if (object.isInstancedMesh) object.dispose();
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
