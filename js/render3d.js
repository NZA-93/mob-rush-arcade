import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  AmbientLight,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  DynamicDrawUsage,
  EquirectangularReflectionMapping,
  Float32BufferAttribute,
  FogExp2,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  PCFShadowMap,
  PMREMGenerator,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  RepeatWrapping,
  RingGeometry,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from "./vendor/three.slim.min.js";
import { BUFFS } from "./buffs.js";
import { LANE_L, LANE_R, MAX_PARTICLES, MAX_RUNNERS, VIEW_W } from "./constants.js";

const S = 1 / 52;
const MAX_GATES = 16;
const MAX_OBS = 6;
const MAX_CARDS = 6;
const MAX_FLOATS = 16;
const MAX_MECHS = 14;
const MAX_RINGS = 16;

// Team & unit PBR colors
const BLUE = new Color("#1d86ff");
const BLUE_HOT = new Color("#5cd6ff");
const BLUE_VISOR = new Color("#a8f6ff");
const CB_BLUE = new Color("#0077dd");
const CB_BLUE_HOT = new Color("#55d8ff");
const RED = new Color("#e82448");
const RED_DIM = new Color("#a01430");
const RED_VISOR = new Color("#ff9eb0");
const CB_RED = new Color("#e87800");
const CB_RED_DIM = new Color("#b04a00");
const CB_VISOR = new Color("#ffe08a");
const FAST_RED = new Color("#ff5b24");
const CB_FAST_RED = new Color("#ffb824");
const ARMOR_RED = new Color("#8a2a38");
const CB_ARMOR_RED = new Color("#8a4618");
const SPLIT_RED = new Color("#d638ff");
const BOSS_RED = new Color("#d9143c");
const CB_BOSS_RED = new Color("#e85c00");
const GOLD = new Color("#ffc94a");
const GOLD_HOT = new Color("#fff2a6");
const BOMB = new Color("#ff7b1c");
const PIERCE = new Color("#cbeeff");
const BEAM = new Color("#4affd2");
const ICE = new Color("#9cf2ff");
const tmpColor = new Color();

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/** Procedural HDR-like studio + cyber horizon environment map for realistic PBR reflections. */
function makeEnvTexture() {
  const c = makeCanvas(512, 256);
  const g = c.getContext("2d");
  const sky = g.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, "#0b1428");
  sky.addColorStop(0.32, "#1c3664");
  sky.addColorStop(0.49, "#58c4ff");
  sky.addColorStop(0.53, "#ffd2a6");
  sky.addColorStop(0.62, "#1e273d");
  sky.addColorStop(1, "#070a12");
  g.fillStyle = sky;
  g.fillRect(0, 0, 512, 256);

  // Overhead studio softbox reflections for crisp metallic highlights
  g.fillStyle = "rgba(255,255,255,0.92)";
  g.fillRect(90, 22, 140, 24);
  g.fillStyle = "rgba(120,230,255,0.85)";
  g.fillRect(280, 34, 150, 18);
  g.fillStyle = "rgba(255,190,120,0.7)";
  g.fillRect(20, 108, 472, 8);

  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.mapping = EquirectangularReflectionMapping;
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  return tex;
}

/** High-detail brushed sci-fi titanium bridge deck texture + matching roughness/bump. */
function makeTrackTextures() {
  const c = makeCanvas(512, 512);
  const g = c.getContext("2d");
  g.fillStyle = "#182032";
  g.fillRect(0, 0, 512, 512);

  // Subtle brushed metal deck grain
  for (let y = 0; y < 512; y += 4) {
    g.fillStyle = y % 8 === 0 ? "rgba(255,255,255,0.028)" : "rgba(0,0,0,0.05)";
    g.fillRect(0, y, 512, 2);
  }

  // Segmented armored deck plates
  g.strokeStyle = "rgba(6, 10, 20, 0.72)";
  g.lineWidth = 4;
  for (let y = 0; y < 512; y += 128) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(512, y);
    g.stroke();
  }
  g.strokeStyle = "rgba(130, 195, 255, 0.14)";
  g.lineWidth = 2;
  for (let y = 3; y < 512; y += 128) {
    g.beginPath();
    g.moveTo(14, y);
    g.lineTo(498, y);
    g.stroke();
  }

  // Subtle recessed side guide lines & center tactical chevrons
  g.fillStyle = "rgba(56, 224, 255, 0.22)";
  g.fillRect(14, 0, 6, 512);
  g.fillRect(492, 0, 6, 512);

  g.fillStyle = "rgba(96, 190, 255, 0.11)";
  for (let y = 32; y < 512; y += 128) {
    g.beginPath();
    g.moveTo(256, y);
    g.lineTo(318, y + 34);
    g.lineTo(318, y + 48);
    g.lineTo(256, y + 14);
    g.lineTo(194, y + 48);
    g.lineTo(194, y + 34);
    g.closePath();
    g.fill();
  }

  // Center tactical dashes
  g.fillStyle = "rgba(255, 208, 120, 0.22)";
  for (let y = 16; y < 512; y += 64) {
    g.fillRect(253, y, 6, 22);
  }

  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = RepeatWrapping;
  map.wrapT = RepeatWrapping;
  map.repeat.set(1, 5.5);

  // Matching roughness map: matte seams, glossy metallic deck panels
  const rc = makeCanvas(256, 256);
  const rg = rc.getContext("2d");
  rg.fillStyle = "#5a5a5a";
  rg.fillRect(0, 0, 256, 256);
  rg.fillStyle = "#2e2e2e";
  rg.fillRect(10, 6, 236, 114);
  rg.fillRect(10, 134, 236, 114);
  rg.fillStyle = "#c0c0c0";
  rg.fillRect(0, 0, 256, 4);
  rg.fillRect(0, 128, 256, 4);

  const rough = new CanvasTexture(rc);
  rough.wrapS = RepeatWrapping;
  rough.wrapT = RepeatWrapping;
  rough.repeat.set(1, 5.5);

  return { map, rough };
}

function makeHazardTexture() {
  const c = makeCanvas(256, 64);
  const g = c.getContext("2d");
  g.fillStyle = "#191c26";
  g.fillRect(0, 0, 256, 64);
  g.fillStyle = "#ffae24";
  for (let x = -64; x < 320; x += 36) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + 18, 0);
    g.lineTo(x + 42, 64);
    g.lineTo(x + 24, 64);
    g.closePath();
    g.fill();
  }
  // Metallic border trim
  g.fillStyle = "#39445c";
  g.fillRect(0, 0, 256, 6);
  g.fillRect(0, 58, 256, 6);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  return tex;
}

function makeBuildingTexture() {
  const c = makeCanvas(128, 256);
  const g = c.getContext("2d");
  g.fillStyle = "#0b1120";
  g.fillRect(0, 0, 128, 256);
  for (let y = 12; y < 248; y += 16) {
    for (let x = 12; x < 116; x += 20) {
      if ((x * 7 + y * 13) % 5 === 0) continue;
      g.fillStyle = (x + y) % 3 === 0 ? "rgba(90, 210, 255, 0.52)" : "rgba(255, 198, 120, 0.28)";
      g.fillRect(x, y, 10, 6);
    }
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  return tex;
}

function makeSoftDisc() {
  const c = makeCanvas(64, 64);
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, "rgba(255,255,255,0.95)");
  grad.addColorStop(0.5, "rgba(255,255,255,0.45)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function paintGateSign(tex, text, accent, fg) {
  const c = tex.image;
  const g = c.getContext("2d");
  g.clearRect(0, 0, c.width, c.height);
  roundRect(g, 14, 10, c.width - 28, c.height - 20, 18);
  g.fillStyle = "rgba(6, 12, 24, 0.9)";
  g.fill();
  g.lineWidth = 5;
  g.strokeStyle = accent;
  g.stroke();

  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `900 ${Math.round(c.height * 0.56)}px "Trebuchet MS", "Segoe UI", sans-serif`;
  g.lineWidth = 7;
  g.strokeStyle = "rgba(0,0,0,0.9)";
  g.strokeText(text, c.width / 2, c.height / 2 + 2);
  g.fillStyle = fg;
  g.fillText(text, c.width / 2, c.height / 2 + 2);
  tex.needsUpdate = true;
}

function paintLabel(tex, text, color) {
  const c = tex.image;
  const g = c.getContext("2d");
  g.clearRect(0, 0, c.width, c.height);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `900 ${Math.round(c.height * 0.62)}px "Trebuchet MS", "Segoe UI", sans-serif`;
  g.lineWidth = Math.max(6, Math.round(c.height * 0.14));
  g.strokeStyle = "rgba(4, 8, 18, 0.92)";
  const maxW = c.width - 22;
  g.strokeText(text, c.width / 2, c.height / 2 + 2, maxW);
  g.fillStyle = color;
  g.fillText(text, c.width / 2, c.height / 2 + 2, maxW);
  tex.needsUpdate = true;
}

function paintCard(tex, kind, chargeFrac = 0) {
  const info = BUFFS[kind];
  const c = tex.image;
  const g = c.getContext("2d");
  g.clearRect(0, 0, c.width, c.height);

  // Dark holographic glass card backing
  roundRect(g, 8, 8, c.width - 16, c.height - 16, 18);
  const bg = g.createLinearGradient(0, 8, 0, c.height - 8);
  bg.addColorStop(0, "#101b33");
  bg.addColorStop(1, "#080e1c");
  g.fillStyle = bg;
  g.fill();

  // Glowing top accent strip & crisp border
  g.lineWidth = 6;
  g.strokeStyle = info.color;
  g.stroke();

  g.fillStyle = info.color;
  g.fillRect(22, 16, c.width - 44, 6);

  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#ffffff";
  g.font = '900 40px "Trebuchet MS", "Segoe UI", sans-serif';
  g.fillText(info.name, c.width / 2, c.height * 0.43);

  g.fillStyle = info.color;
  g.font = '800 22px "Trebuchet MS", "Segoe UI", sans-serif';
  g.fillText(info.line, c.width / 2, c.height * 0.69);

  // Shot-claim progress bar along bottom edge
  const barW = c.width - 48;
  g.fillStyle = "rgba(255,255,255,0.16)";
  g.fillRect(24, c.height - 28, barW, 8);
  if (chargeFrac > 0) {
    g.fillStyle = info.color;
    g.fillRect(24, c.height - 28, barW * Math.min(1, chargeFrac), 8);
  }
  tex.needsUpdate = true;
}

function makeGateCurtainMaterial(colorHex) {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new Color(colorHex) },
      uFlash: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uFlash;
      varying vec2 vUv;
      void main() {
        float scan = 0.5 + 0.5 * sin(vUv.y * 34.0 - uTime * 7.5);
        float edgeX = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        float rim = 1.0 - edgeX;
        float topGlow = smoothstep(0.5, 1.0, vUv.y) * 0.35;
        float alpha = (0.16 + 0.14 * scan + rim * 0.42 + topGlow + uFlash * 0.45);
        vec3 col = mix(uColor, vec3(1.0), 0.22 * scan + uFlash * 0.55 + rim * 0.25);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.85));
      }
    `,
  });
}

function makeSkyDomeMaterial() {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new Color(0x060b18) },
      uMid: { value: new Color(0x132445) },
      uHorizon: { value: new Color(0x285a8a) },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      varying vec3 vPos;
      void main() {
        float h = clamp(vPos.y * 1.4 + 0.12, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.35, h));
        col = mix(col, uTop, smoothstep(0.35, 0.9, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function world(x, y, layout) {
  return { x: (x - VIEW_W * 0.5) * S, z: (y - layout.cannonY) * S };
}

export function createView(canvas) {
  const mobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.setClearColor(0x0a1224, 1);

  const scene = new Scene();
  scene.background = new Color(0x0a1224);
  scene.fog = new FogExp2(0x0a1224, 0.031);

  // Procedural studio HDR-like reflections (IBL)
  const pmrem = new PMREMGenerator(renderer);
  const envSrc = makeEnvTexture();
  const envRT = pmrem.fromEquirectangular(envSrc);
  scene.environment = envRT.texture;
  envSrc.dispose();
  pmrem.dispose();

  // Atmospheric gradient sky dome
  const skyMat = makeSkyDomeMaterial();
  const skyDome = new Mesh(new SphereGeometry(58, 24, 14), skyMat);
  scene.add(skyDome);

  const camera = new PerspectiveCamera(42, 0.55, 0.2, 120);
  const camBase = { y: 4.5, z: 2.85, lookZ: -6.4 };
  const look = new Vector3(0, 0.25, -6.4);

  // AAA 3-point + dynamic combat lighting rig
  scene.add(new AmbientLight(0x6e88b8, 0.42));
  const hemi = new HemisphereLight(0x9ed6ff, 0x10182b, 0.9);
  scene.add(hemi);

  const sun = new DirectionalLight(0xfff1dc, 2.25);
  sun.position.set(5.5, 13.5, 4.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(mobile ? 512 : 1024, mobile ? 512 : 1024);
  sun.shadow.camera.left = -5.5;
  sun.shadow.camera.right = 5.5;
  sun.shadow.camera.top = 5;
  sun.shadow.camera.bottom = -16.5;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 34;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);

  const rim = new DirectionalLight(0x42c6ff, 1.35);
  rim.position.set(-7, 6.5, -14);
  scene.add(rim);

  const muzzleLight = new PointLight(0x52e5ff, 0, 5.5, 1.8);
  muzzleLight.position.set(0, 0.9, -0.5);
  scene.add(muzzleLight);

  const clashLight = new PointLight(0xffb454, 0, 6.5, 1.8);
  clashLight.position.set(0, 1.1, -6);
  scene.add(clashLight);

  const baseLight = new PointLight(0xff3858, 2.2, 10, 1.6);
  baseLight.position.set(0, 2.1, -11.5);
  scene.add(baseLight);

  const liveTextures = [];
  function dropTexture(tex) {
    if (!tex || !tex.userData.live) return;
    const i = liveTextures.indexOf(tex);
    if (i >= 0) liveTextures.splice(i, 1);
    tex.dispose();
  }
  function liveMap(mat, w, h) {
    if (mat.map && mat.map.userData.live) return mat.map;
    const tex = new CanvasTexture(makeCanvas(w, h));
    tex.colorSpace = SRGBColorSpace;
    tex.userData.live = true;
    liveTextures.push(tex);
    mat.map = tex;
    mat.needsUpdate = true;
    return tex;
  }

  // Sci-fi skybridge & abyss backdrop
  const laneW = (LANE_R - LANE_L) * S;
  const trackLen = 22;

  const groundMat = new MeshStandardMaterial({
    color: 0x090f1d,
    roughness: 0.92,
    metalness: 0.15,
  });
  const ground = new Mesh(new PlaneGeometry(85, 85), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -1.6, -12);
  scene.add(ground);

  const trackTex = makeTrackTextures();
  const trackMat = new MeshStandardMaterial({
    map: trackTex.map,
    roughnessMap: trackTex.rough,
    roughness: 0.38,
    metalness: 0.48,
    envMapIntensity: 1.35,
  });
  const track = new Mesh(new BoxGeometry(laneW + 0.55, 0.28, trackLen), trackMat);
  track.position.set(0, -0.14, -trackLen * 0.5 + 3.1);
  track.receiveShadow = true;
  scene.add(track);

  // Side armored bridge curbs + glowing neon light strips + stanchion lamps
  const railMat = new MeshStandardMaterial({
    color: 0x4b5c78,
    roughness: 0.28,
    metalness: 0.82,
    envMapIntensity: 1.5,
  });
  const stripMat = new MeshStandardMaterial({
    color: 0x38e8ff,
    emissive: 0x26c8ff,
    emissiveIntensity: 1.8,
    roughness: 0.2,
    metalness: 0.1,
  });
  const railGeo = new BoxGeometry(0.22, 0.34, trackLen);
  const stripGeo = new BoxGeometry(0.05, 0.06, trackLen);
  const stanchionGeo = new BoxGeometry(0.18, 0.72, 0.18);
  const lampGeo = new BoxGeometry(0.14, 0.14, 0.14);

  for (const side of [-1, 1]) {
    const rx = side * (laneW * 0.5 + 0.2);
    const rail = new Mesh(railGeo, railMat);
    rail.position.set(rx, 0.16, -trackLen * 0.5 + 3.1);
    rail.castShadow = true;
    rail.receiveShadow = true;
    scene.add(rail);

    const strip = new Mesh(stripGeo, stripMat);
    strip.position.set(side * (laneW * 0.5 + 0.08), 0.28, -trackLen * 0.5 + 3.1);
    scene.add(strip);

    for (let z = 1.6; z >= -16.4; z -= 3.0) {
      const post = new Mesh(stanchionGeo, railMat);
      post.position.set(rx + side * 0.14, 0.26, z);
      scene.add(post);
      const lamp = new Mesh(lampGeo, stripMat);
      lamp.position.set(rx + side * 0.14, 0.66, z);
      scene.add(lamp);
    }
  }

  // Distant sci-fi megacity skyline flanking the skybridge
  const bldgTex = makeBuildingTexture();
  const bldgMat = new MeshStandardMaterial({
    map: bldgTex,
    color: 0x233352,
    emissive: 0x10223a,
    emissiveIntensity: 0.65,
    roughness: 0.5,
    metalness: 0.65,
  });
  const bldgGeo = new BoxGeometry(1, 1, 1);
  const skyline = new InstancedMesh(bldgGeo, bldgMat, 28);
  const dummy = new Object3D();
  for (let i = 0; i < 28; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2);
    const x = side * (laneW * 0.5 + 1.45 + ((i * 19) % 5) * 0.65);
    const z = 2.0 - row * 1.75;
    const w = 1.05 + ((i * 7) % 4) * 0.38;
    const h = 3.6 + ((i * 13) % 7) * 1.25;
    const d = 1.15 + ((i * 5) % 3) * 0.45;
    dummy.position.set(x, -1.6 + h * 0.5, z);
    dummy.scale.set(w, h, d);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    skyline.setMatrixAt(i, dummy.matrix);
  }
  skyline.instanceMatrix.needsUpdate = true;
  scene.add(skyline);

  // Atmospheric floating dust/ember motes
  const MOTE_COUNT = 120;
  const motePos = new Float32Array(MOTE_COUNT * 3);
  for (let i = 0; i < MOTE_COUNT; i++) {
    motePos[i * 3] = (Math.sin(i * 12.9898) * 0.5) * 14;
    motePos[i * 3 + 1] = 0.4 + ((i * 37) % 100) * 0.055;
    motePos[i * 3 + 2] = 2 - ((i * 53) % 100) * 0.22;
  }
  const moteGeo = new BufferGeometry();
  moteGeo.setAttribute("position", new Float32BufferAttribute(motePos, 3));
  const moteMat = new PointsMaterial({
    color: 0x76dcff,
    size: 0.09,
    transparent: true,
    opacity: 0.55,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const motes = new Points(moteGeo, moteMat);
  scene.add(motes);

  // Unreal-style twin-rail sci-fi cannon
  const cannon = new Group();
  const hullMat = new MeshStandardMaterial({
    color: 0x1a2a48,
    metalness: 0.84,
    roughness: 0.18,
    envMapIntensity: 1.85,
  });
  const trimMat = new MeshStandardMaterial({
    color: 0x2a8cff,
    emissive: 0x1464d8,
    emissiveIntensity: 0.9,
    metalness: 0.5,
    roughness: 0.25,
  });
  const chassis = new Mesh(new BoxGeometry(0.96, 0.36, 0.92), hullMat);
  chassis.position.y = 0.24;
  chassis.castShadow = true;

  const coreCollar = new Mesh(new TorusGeometry(0.32, 0.045, 8, 20), trimMat);
  coreCollar.position.set(0, 0.48, -0.18);

  const railGeoBar = new BoxGeometry(0.11, 0.14, 0.98);
  const railL = new Mesh(railGeoBar, hullMat);
  railL.position.set(-0.16, 0.5, -0.46);
  railL.castShadow = true;
  const railR = new Mesh(railGeoBar, hullMat);
  railR.position.set(0.16, 0.5, -0.46);
  railR.castShadow = true;

  const plasmaChannel = new Mesh(
    new BoxGeometry(0.14, 0.08, 0.86),
    new MeshStandardMaterial({
      color: 0x62f2ff,
      emissive: 0x34d8ff,
      emissiveIntensity: 1.6,
      roughness: 0.15,
    })
  );
  plasmaChannel.position.set(0, 0.5, -0.44);

  const hoverPad = new Mesh(
    new RingGeometry(0.46, 0.64, 24),
    new MeshBasicMaterial({
      color: 0x3cf0ff,
      transparent: true,
      opacity: 0.55,
      blending: AdditiveBlending,
      side: DoubleSide,
      depthWrite: false,
    })
  );
  hoverPad.rotation.x = -Math.PI / 2;
  hoverPad.position.y = 0.03;

  const muzzle = new Mesh(
    new SphereGeometry(0.32, 12, 10),
    new MeshBasicMaterial({
      color: 0xb8f8ff,
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
    })
  );
  muzzle.position.set(0, 0.5, -1.04);

  const pips = [];
  const pipGeo = new BoxGeometry(0.11, 0.07, 0.14);
  for (let i = 0; i < 5; i++) {
    const pip = new Mesh(
      pipGeo,
      new MeshStandardMaterial({ color: 0x203048, emissive: 0x000000, roughness: 0.3 })
    );
    pip.position.set(-0.28 + i * 0.14, 0.47, 0.24);
    pips.push(pip);
    cannon.add(pip);
  }
  cannon.add(chassis, coreCollar, railL, railR, plasmaChannel, hoverPad, muzzle);
  scene.add(cannon);

  // Holographic aim sightline beam projecting from cannon along the lane
  const aimBeamMat = new MeshBasicMaterial({
    color: 0x3cf0ff,
    transparent: true,
    opacity: 0.22,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
  });
  const aimBeam = new Mesh(new PlaneGeometry(0.14, 11.5), aimBeamMat);
  aimBeam.rotation.x = -Math.PI / 2;
  aimBeam.position.set(0, 0.06, -6.2);
  scene.add(aimBeam);

  // Epic multi-part Enemy Citadel Base
  const base = new Group();
  const fortMat = new MeshStandardMaterial({
    color: 0x5c1828,
    emissive: 0x2a0812,
    emissiveIntensity: 0.7,
    roughness: 0.26,
    metalness: 0.78,
    envMapIntensity: 1.7,
  });
  const battlementMat = new MeshStandardMaterial({
    color: 0xb82e4a,
    emissive: 0x5c1020,
    emissiveIntensity: 0.9,
    roughness: 0.28,
    metalness: 0.55,
  });
  const reactorMat = new MeshStandardMaterial({
    color: 0xff5a7a,
    emissive: 0xff284e,
    emissiveIntensity: 2.2,
    roughness: 0.1,
  });
  const fort = new Mesh(new BoxGeometry(laneW * 0.96, 1.05, 1.05), fortMat);
  fort.position.y = 0.52;
  fort.castShadow = true;
  fort.receiveShadow = true;

  const battlement = new Mesh(new BoxGeometry(laneW * 1.02, 0.22, 1.18), battlementMat);
  battlement.position.y = 1.14;
  battlement.castShadow = true;

  const reactorCore = new Mesh(new CylinderGeometry(0.42, 0.52, 0.92, 12), reactorMat);
  reactorCore.position.set(0, 0.65, 0.32);

  const pylonGeo = new BoxGeometry(0.46, 1.75, 0.56);
  const crownGeo = new OctahedronGeometry(0.24, 0);
  const pylonL = new Mesh(pylonGeo, fortMat);
  pylonL.position.set(-laneW * 0.44, 0.88, 0.05);
  pylonL.castShadow = true;
  const pylonR = new Mesh(pylonGeo, fortMat);
  pylonR.position.set(laneW * 0.44, 0.88, 0.05);
  pylonR.castShadow = true;
  const crownL = new Mesh(crownGeo, reactorMat);
  crownL.position.set(-laneW * 0.44, 1.98, 0.05);
  const crownR = new Mesh(crownGeo, reactorMat);
  crownR.position.set(laneW * 0.44, 1.98, 0.05);

  const hpBack = new Mesh(
    new BoxGeometry(laneW * 0.78, 0.2, 0.12),
    new MeshStandardMaterial({ color: 0x0b101c, roughness: 0.4, metalness: 0.6 })
  );
  hpBack.position.set(0, 1.54, 0.46);
  const hpFill = new Mesh(
    new BoxGeometry(laneW * 0.74, 0.13, 0.14),
    new MeshBasicMaterial({ color: 0x3dffb0 })
  );
  hpFill.position.set(0, 1.54, 0.48);

  base.add(fort, battlement, reactorCore, pylonL, pylonR, crownL, crownR, hpBack, hpFill);
  scene.add(base);
  const baseLabel = makeSprite();
  scene.add(baseLabel);

  // Animated holographic Shield Wall
  const shieldMat = makeGateCurtainMaterial(0x52e8ff);
  const shield = new Mesh(new PlaneGeometry(laneW * 0.96, 0.95), shieldMat);
  shield.visible = false;
  shield.renderOrder = 4;
  scene.add(shield);

  // AAA Instanced Cyber-Troopers (armored bodies + bright glowing visors + distinct enemy silhouettes!)
  const unitUniforms = { uTime: { value: 0 }, uAnim: { value: 1 } };
  const trooperMat = new MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.58,
    roughness: 0.24,
    envMapIntensity: 1.55,
    emissive: 0x101c2e,
    emissiveIntensity: 0.28,
  });
  trooperMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = unitUniforms.uTime;
    shader.uniforms.uAnim = unitUniforms.uAnim;
    shader.vertexShader =
      "attribute float aPhase;\nattribute float aSquash;\nuniform float uTime;\nuniform float uAnim;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float stride = sin(uTime * 11.0 + aPhase) * 0.12 * uAnim;
        float bob = abs(cos(uTime * 5.5 + aPhase)) * 0.14 * uAnim;
        float sy = 1.0 - aSquash * 0.28;
        float sxz = 1.0 + aSquash * 0.18;
        transformed.x *= sxz;
        transformed.z *= sxz;
        transformed.y = transformed.y * max(0.62, sy) + bob;
        transformed.x += stride * clamp(transformed.y + 0.5, 0.0, 1.2);`
      );
  };
  trooperMat.customProgramCacheKey = () => "trooper-pbr-v2";

  const visorMat = new MeshBasicMaterial({ color: 0xffffff });
  const phaseArray = new Float32Array(MAX_RUNNERS);
  const squashArray = new Float32Array(MAX_RUNNERS);

  let unitDetail = -1;
  let bodies = null;
  const visorGeo = new BoxGeometry(0.62, 0.24, 0.44);
  const visors = new InstancedMesh(visorGeo, visorMat, MAX_RUNNERS);
  visors.instanceMatrix.setUsage(DynamicDrawUsage);
  visors.count = 0;
  visors.frustumCulled = false;
  scene.add(visors);

  // Distinct instanced meshes for special unit silhouettes
  const fastGeo = new ConeGeometry(0.54, 1.35, 6);
  fastGeo.rotateX(Math.PI / 2);
  const fastMat = new MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.65,
    roughness: 0.22,
    emissive: 0x3a1408,
    emissiveIntensity: 0.6,
  });
  const fastMeshes = new InstancedMesh(fastGeo, fastMat, MAX_RUNNERS);
  fastMeshes.instanceMatrix.setUsage(DynamicDrawUsage);
  fastMeshes.count = 0;
  fastMeshes.frustumCulled = false;
  scene.add(fastMeshes);

  const armorGeo = new BoxGeometry(1.18, 1.12, 0.92);
  const armorMat = new MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.78,
    roughness: 0.28,
    emissive: 0x260c10,
    emissiveIntensity: 0.4,
  });
  const armorMeshes = new InstancedMesh(armorGeo, armorMat, MAX_RUNNERS);
  armorMeshes.instanceMatrix.setUsage(DynamicDrawUsage);
  armorMeshes.count = 0;
  armorMeshes.frustumCulled = false;
  scene.add(armorMeshes);

  const splitGeo = new OctahedronGeometry(0.76, 0);
  const splitMat = new MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.65,
    roughness: 0.12,
    envMapIntensity: 2.0,
    emissive: 0x521072,
    emissiveIntensity: 0.9,
  });
  const splitMeshes = new InstancedMesh(splitGeo, splitMat, MAX_RUNNERS);
  splitMeshes.instanceMatrix.setUsage(DynamicDrawUsage);
  splitMeshes.count = 0;
  splitMeshes.frustumCulled = false;
  scene.add(splitMeshes);

  const beamGeo = new CapsuleGeometry(0.24, 1.4, 4, 8);
  beamGeo.rotateX(Math.PI / 2);
  const beamMat = new MeshBasicMaterial({
    color: 0x62ffe0,
    transparent: true,
    opacity: 0.92,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const beamMeshes = new InstancedMesh(beamGeo, beamMat, MAX_RUNNERS);
  beamMeshes.instanceMatrix.setUsage(DynamicDrawUsage);
  beamMeshes.count = 0;
  beamMeshes.frustumCulled = false;
  scene.add(beamMeshes);

  function mountBodies(detail, disposeOld = true) {
    if (bodies) {
      scene.remove(bodies);
      if (disposeOld) bodies.geometry.dispose();
      bodies = null;
    }
    const geo = new CapsuleGeometry(0.46, 0.62, detail ? 5 : 3, detail ? 12 : 8);
    geo.setAttribute("aPhase", new InstancedBufferAttribute(phaseArray, 1));
    geo.setAttribute("aSquash", new InstancedBufferAttribute(squashArray, 1));
    bodies = new InstancedMesh(geo, trooperMat, MAX_RUNNERS);
    bodies.instanceMatrix.setUsage(DynamicDrawUsage);
    bodies.count = 0;
    bodies.frustumCulled = false;
    bodies.castShadow = !mobile;
    bodies.receiveShadow = false;
    scene.add(bodies);
    unitDetail = detail;
  }
  mountBodies(1);

  // Dedicated multi-part Mech pool for Player Giants & Boss Titans
  const mechTorsoGeo = new BoxGeometry(1.05, 1.12, 0.82);
  const mechPauldronGeo = new BoxGeometry(0.46, 0.52, 0.68);
  const mechHeadGeo = new BoxGeometry(0.56, 0.44, 0.56);
  const mechCoreGeo = new SphereGeometry(0.28, 12, 10);
  const mechRingGeo = new RingGeometry(0.82, 1.02, 24);
  const mechPool = [];
  for (let i = 0; i < MAX_MECHS; i++) {
    const g = new Group();
    const bodyMat = new MeshStandardMaterial({
      color: 0xffc94a,
      metalness: 0.82,
      roughness: 0.18,
      envMapIntensity: 1.85,
      emissive: 0x3a2000,
      emissiveIntensity: 0.45,
    });
    const coreMat = new MeshBasicMaterial({ color: 0xfff0a0 });
    const ringMat = new MeshBasicMaterial({
      color: 0xffd15a,
      transparent: true,
      opacity: 0.55,
      blending: AdditiveBlending,
      side: DoubleSide,
      depthWrite: false,
    });
    const torso = new Mesh(mechTorsoGeo, bodyMat);
    torso.position.y = 0.82;
    torso.castShadow = true;
    const pL = new Mesh(mechPauldronGeo, bodyMat);
    pL.position.set(-0.74, 1.12, 0);
    const pR = new Mesh(mechPauldronGeo, bodyMat);
    pR.position.set(0.74, 1.12, 0);
    const head = new Mesh(mechHeadGeo, bodyMat);
    head.position.set(0, 1.56, 0);
    const core = new Mesh(mechCoreGeo, coreMat);
    core.position.set(0, 0.92, 0.36);
    const ring = new Mesh(mechRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    const hpSprite = makeSprite();
    hpSprite.position.set(0, 2.35, 0);
    g.add(torso, pL, pR, head, core, ring, hpSprite);
    g.visible = false;
    scene.add(g);
    mechPool.push({ group: g, bodyMat, coreMat, ringMat, core, ring, hpSprite });
  }

  // Contact shadows, splats, sparks, and expanding shockwave rings
  const disc = makeSoftDisc();
  const shadowGeo = new CircleGeometry(1, 10);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadows = new InstancedMesh(
    shadowGeo,
    new MeshBasicMaterial({
      map: disc,
      color: 0x000000,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
    MAX_RUNNERS
  );
  shadows.count = 0;
  shadows.frustumCulled = false;
  shadows.renderOrder = 1;
  scene.add(shadows);

  const splats = new InstancedMesh(
    shadowGeo,
    new MeshBasicMaterial({
      map: disc,
      color: 0xffffff,
      transparent: true,
      opacity: 0.58,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
    40
  );
  splats.count = 0;
  splats.frustumCulled = false;
  splats.renderOrder = 2;
  scene.add(splats);

  const specks = new InstancedMesh(
    new IcosahedronGeometry(1, 0),
    new MeshBasicMaterial({
      color: 0xffffff,
      blending: AdditiveBlending,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    }),
    MAX_PARTICLES
  );
  specks.count = 0;
  specks.frustumCulled = false;
  specks.renderOrder = 5;
  scene.add(specks);

  const shockRingGeo = new RingGeometry(0.74, 1.0, 28);
  shockRingGeo.rotateX(-Math.PI / 2);
  const ringPool = [];
  for (let i = 0; i < MAX_RINGS; i++) {
    const mat = new MeshBasicMaterial({
      color: 0x3cf0ff,
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      side: DoubleSide,
      depthWrite: false,
    });
    const m = new Mesh(shockRingGeo, mat);
    m.visible = false;
    m.renderOrder = 5;
    scene.add(m);
    ringPool.push({ mesh: m, mat });
  }

  // Holographic Energy Gates with ALWAYS-VISIBLE high-contrast labels
  const gatePostGeo = new BoxGeometry(0.14, 0.96, 0.14);
  const gateCapGeo = new BoxGeometry(0.22, 0.12, 0.22);
  const gateBarGeo = new BoxGeometry(1, 0.14, 0.16);
  const gateCurtainGeo = new PlaneGeometry(1, 0.88);
  const gateFrameMat = new MeshStandardMaterial({
    color: 0x1b263c,
    roughness: 0.28,
    metalness: 0.82,
    envMapIntensity: 1.5,
  });
  const gatePool = [];
  for (let i = 0; i < MAX_GATES; i++) {
    const group = new Group();
    const curtainMat = makeGateCurtainMaterial(0x22f0a8);
    const barMat = new MeshStandardMaterial({
      color: 0x164a5c,
      emissive: 0x1ce0a8,
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.5,
    });
    const left = new Mesh(gatePostGeo, gateFrameMat);
    const right = new Mesh(gatePostGeo, gateFrameMat);
    const capL = new Mesh(gateCapGeo, barMat);
    const capR = new Mesh(gateCapGeo, barMat);
    const bar = new Mesh(gateBarGeo, barMat);
    const curtain = new Mesh(gateCurtainGeo, curtainMat);
    left.castShadow = right.castShadow = bar.castShadow = true;
    left.position.y = right.position.y = 0.48;
    capL.position.y = capR.position.y = 0.98;
    bar.position.y = 0.96;
    curtain.position.y = 0.46;
    curtain.renderOrder = 3;
    const label = makeSprite();
    label.position.set(0, 1.32, 0.04);
    label.renderOrder = 7;
    group.add(left, right, capL, capR, bar, curtain, label);
    group.visible = false;
    scene.add(group);
    gatePool.push({ group, left, right, capL, capR, bar, curtain, curtainMat, barMat, label, key: "" });
  }

  // Heavy industrial hazard obstacles
  const obsMat = new MeshStandardMaterial({
    map: makeHazardTexture(),
    roughness: 0.38,
    metalness: 0.52,
    envMapIntensity: 1.3,
  });
  const obsGeo = new BoxGeometry(1, 0.48, 0.34);
  const obsTopGeo = new BoxGeometry(1, 0.06, 0.36);
  const obsGlowMat = new MeshStandardMaterial({
    color: 0xffb830,
    emissive: 0xff8c18,
    emissiveIntensity: 1.3,
    roughness: 0.2,
  });
  const obsPool = [];
  for (let i = 0; i < MAX_OBS; i++) {
    const g = new Group();
    const block = new Mesh(obsGeo, obsMat);
    block.castShadow = true;
    block.receiveShadow = true;
    const top = new Mesh(obsTopGeo, obsGlowMat);
    top.position.y = 0.26;
    g.add(block, top);
    g.visible = false;
    scene.add(g);
    obsPool.push(g);
  }

  // Holographic Bonus Crates / Cards with vertical light beacon + ground pickup ring
  const cardSlabGeo = new BoxGeometry(1.26, 0.82, 0.09);
  const cardFaceGeo = new PlaneGeometry(1.18, 0.74);
  const cardPillarGeo = new CylinderGeometry(0.14, 0.42, 2.4, 12, 1, true);
  const cardRingGeo = new RingGeometry(0.56, 0.72, 24);
  cardRingGeo.rotateX(-Math.PI / 2);
  const cardPool = [];
  for (let i = 0; i < MAX_CARDS; i++) {
    const group = new Group();
    const slabMat = new MeshStandardMaterial({
      color: 0x3cf0ff,
      emissive: 0x1a88aa,
      emissiveIntensity: 0.7,
      roughness: 0.18,
      metalness: 0.78,
      envMapIntensity: 1.8,
    });
    const slab = new Mesh(cardSlabGeo, slabMat);
    slab.castShadow = true;
    const face = new Mesh(
      cardFaceGeo,
      new MeshBasicMaterial({ transparent: true, depthWrite: false })
    );
    face.position.z = 0.06;
    const cardHolder = new Group();
    cardHolder.position.y = 0.82;
    cardHolder.rotation.x = -0.45;
    cardHolder.add(slab, face);

    const pillarMat = new MeshBasicMaterial({
      color: 0x3cf0ff,
      transparent: true,
      opacity: 0.16,
      blending: AdditiveBlending,
      side: DoubleSide,
      depthWrite: false,
    });
    const pillar = new Mesh(cardPillarGeo, pillarMat);
    pillar.position.y = 1.2;

    const groundRingMat = new MeshBasicMaterial({
      color: 0x3cf0ff,
      transparent: true,
      opacity: 0.72,
      blending: AdditiveBlending,
      side: DoubleSide,
      depthWrite: false,
    });
    const groundRing = new Mesh(cardRingGeo, groundRingMat);
    groundRing.position.y = 0.04;

    group.add(cardHolder, pillar, groundRing);
    group.visible = false;
    scene.add(group);
    cardPool.push({ group, cardHolder, slab, slabMat, face, pillar, pillarMat, groundRing, groundRingMat, key: "" });
  }

  // Floating combat text & crowd power badges
  const floaters = [];
  function makeSprite() {
    const mat = new SpriteMaterial({ transparent: true, depthWrite: false });
    const sprite = new Sprite(mat);
    sprite.visible = false;
    sprite.renderOrder = 7;
    return sprite;
  }
  for (let i = 0; i < MAX_FLOATS; i++) {
    const s = makeSprite();
    scene.add(s);
    floaters.push(s);
  }
  const powerL = makeSprite();
  const powerR = makeSprite();
  const banner = makeSprite();
  scene.add(powerL, powerR, banner);

  let cssW = 1;
  let cssH = 1;
  let applied = "high";
  let pixelRatio = 1;

  function targetRatio(lite) {
    if (lite) return 1;
    return Math.min(mobile ? 1.5 : 2, window.devicePixelRatio || 1);
  }

  let bufferW = 0;
  let bufferH = 0;

  function applyQuality(mode) {
    applied = mode;
    const lite = mode === "lite";
    const detail = lite ? 0 : 1;
    if (detail !== unitDetail) mountBodies(detail);
    renderer.shadowMap.enabled = !lite;
    sun.castShadow = !lite;
    track.receiveShadow = !lite;
    const nextRatio = targetRatio(lite);
    if (nextRatio !== pixelRatio) {
      pixelRatio = nextRatio;
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(cssW, cssH, false);
      bufferW = cssW;
      bufferH = cssH;
    }
  }

  function resize(w, h) {
    const nextW = Math.max(1, Math.round(w));
    const nextH = Math.max(1, Math.round(h));
    const ratio = targetRatio(applied === "lite");
    const same =
      bufferW > 0 &&
      Math.abs(nextW - cssW) < 8 &&
      Math.abs(nextH - cssH) < 8 &&
      ratio === pixelRatio;
    cssW = nextW;
    cssH = nextH;
    const aspect = cssW / cssH;
    camera.aspect = aspect;
    const portrait = aspect < 0.85;
    camera.fov = portrait ? 52 : 42;
    camBase.y = portrait ? 6.5 : 5.0;
    camBase.z = portrait ? 4.95 : 3.85;
    camBase.lookZ = portrait ? -5.3 : -6.0;
    camera.updateProjectionMatrix();
    if (same) return;
    applyQuality(applied);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(cssW, cssH, false);
    bufferW = cssW;
    bufferH = cssH;
  }

  function placeCamera(state) {
    const s = (state.shake || 0) * (state.reduced ? 0.004 : 0.013);
    const ox = Math.sin(state.time * 33) * s;
    const oy = Math.cos(state.time * 27) * s * 0.6;
    camera.position.set(ox, camBase.y + oy, camBase.z);
    look.set(ox * 0.22, 0.26, camBase.lookZ);
    camera.lookAt(look);
    camera.up.set(0, 1, 0);
  }

  function shadowMatrix(x, z, radius) {
    dummy.position.set(x, 0.03, z);
    dummy.scale.set(radius, 1, radius * 0.78);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    return dummy.matrix;
  }

  function drawUnits(state) {
    const layout = state.layout;
    const runners = state.runners;
    const freeze = state.freezeT > 0;
    const cb = !!state.colorBlind;
    const t = state.time || 0;

    let nBody = 0;
    let nVisor = 0;
    let nFast = 0;
    let nArmor = 0;
    let nSplit = 0;
    let nBeam = 0;
    let nShadow = 0;
    let nMech = 0;

    for (let i = 0; i < MAX_RUNNERS; i++) {
      const r = runners[i];
      if (!r.alive) continue;
      const p = world(r.x, r.y, layout);
      const baseScale = Math.max(0.11, r.r * S * 1.48);

      // Dedicated multi-part Mechs for Giants and Boss Titans
      if ((r.giant || r.kind === "boss") && nMech < MAX_MECHS) {
        const slot = mechPool[nMech++];
        const isBoss = r.kind === "boss";
        const sc = isBoss ? 0.56 : 0.44;
        slot.group.visible = true;
        slot.group.position.set(p.x, 0, p.z);
        slot.group.scale.setScalar(sc);
        slot.group.rotation.y = r.team === 0 ? Math.PI : 0;
        slot.ring.rotation.z = t * (isBoss ? -2.2 : 2.6);

        if (isBoss) {
          tmpColor.copy(freeze ? ICE : cb ? CB_BOSS_RED : BOSS_RED);
          slot.bodyMat.color.copy(tmpColor);
          slot.bodyMat.emissive.copy(tmpColor).multiplyScalar(0.45);
          slot.coreMat.color.copy(freeze ? ICE : GOLD_HOT);
          slot.ringMat.color.copy(freeze ? ICE : tmpColor);
          const hpKey = `BOSS ${Math.ceil(r.hp)}`;
          if (slot.hpSprite.userData.key !== hpKey) {
            paintLabel(liveMap(slot.hpSprite.material, 256, 72), hpKey, "#ffe4a8");
            slot.hpSprite.userData.key = hpKey;
          }
          slot.hpSprite.visible = true;
          slot.hpSprite.scale.set(2.4, 0.68, 1);
        } else {
          slot.bodyMat.color.copy(GOLD);
          slot.bodyMat.emissive.setHex(0x664000);
          slot.coreMat.color.copy(GOLD_HOT);
          slot.ringMat.color.copy(GOLD);
          slot.hpSprite.visible = false;
        }
        shadows.setMatrixAt(nShadow++, shadowMatrix(p.x, p.z, baseScale * 1.55));
        continue;
      }

      // Laser beam bolts
      if (r.beam) {
        dummy.position.set(p.x, 0.34, p.z);
        dummy.scale.set(baseScale * 0.9, baseScale * 0.9, baseScale * 1.3);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        beamMeshes.setMatrixAt(nBeam++, dummy.matrix);
        continue;
      }

      // Enemy Fast Rushers (razor dart silhouette)
      if (r.team === 1 && r.kind === "fast") {
        dummy.position.set(p.x, baseScale * 0.72, p.z);
        dummy.scale.setScalar(baseScale * 1.05);
        dummy.rotation.set(0, 0, Math.sin(t * 14 + (r.phase || 0)) * 0.16);
        dummy.updateMatrix();
        fastMeshes.setMatrixAt(nFast, dummy.matrix);
        fastMeshes.setColorAt(nFast, tmpColor.copy(freeze ? ICE : cb ? CB_FAST_RED : FAST_RED));
        nFast += 1;
        shadows.setMatrixAt(nShadow++, shadowMatrix(p.x, p.z, baseScale * 1.2));
        continue;
      }

      // Enemy Armored Brutes (heavy shielded box chassis)
      if (r.team === 1 && r.kind === "armored") {
        dummy.position.set(p.x, baseScale * 0.68, p.z);
        dummy.scale.setScalar(baseScale * 1.02);
        dummy.rotation.set(0, 0, Math.sin(t * 7 + (r.phase || 0)) * 0.06);
        dummy.updateMatrix();
        armorMeshes.setMatrixAt(nArmor, dummy.matrix);
        armorMeshes.setColorAt(nArmor, tmpColor.copy(freeze ? ICE : cb ? CB_ARMOR_RED : ARMOR_RED));
        nArmor += 1;
        // Glowing visor on brute
        dummy.position.set(p.x, baseScale * 0.95, p.z + baseScale * 0.44);
        dummy.scale.set(baseScale * 0.9, baseScale * 0.45, baseScale * 0.3);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        visors.setMatrixAt(nVisor, dummy.matrix);
        visors.setColorAt(nVisor, tmpColor.copy(freeze ? ICE : cb ? CB_VISOR : RED_VISOR));
        nVisor += 1;
        shadows.setMatrixAt(nShadow++, shadowMatrix(p.x, p.z, baseScale * 1.4));
        continue;
      }

      // Enemy Splitters (spinning plasma crystal)
      if (r.team === 1 && r.kind === "splitter") {
        dummy.position.set(p.x, baseScale * 0.92 + Math.sin(t * 6 + (r.phase || 0)) * 0.06, p.z);
        dummy.scale.setScalar(baseScale * 1.12);
        dummy.rotation.set(t * 2.2 + (r.phase || 0), t * 3.1, 0);
        dummy.updateMatrix();
        splitMeshes.setMatrixAt(nSplit, dummy.matrix);
        splitMeshes.setColorAt(nSplit, tmpColor.copy(freeze ? ICE : SPLIT_RED));
        nSplit += 1;
        shadows.setMatrixAt(nShadow++, shadowMatrix(p.x, p.z, baseScale * 1.25));
        continue;
      }

      // Standard Cyber-Troopers (Player & Normal Enemy & Pierce & Bomb)
      const tilt = r.team === 0 ? -0.18 : 0.18;
      dummy.position.set(p.x, baseScale * 0.78, p.z);
      dummy.scale.setScalar(baseScale);
      dummy.rotation.set(tilt, 0, 0);
      dummy.updateMatrix();
      bodies.setMatrixAt(nBody, dummy.matrix);
      phaseArray[nBody] = r.phase || 0;
      squashArray[nBody] = r.squash || 0;

      if (r.team === 1) {
        tmpColor.copy(freeze ? ICE : cb ? CB_RED : RED);
        if (!freeze && r.hp > 1) tmpColor.lerp(cb ? CB_RED_DIM : RED_DIM, 0.25);
      } else if (r.bomb) {
        tmpColor.copy(BOMB);
      } else if (r.maxHp >= 6) {
        tmpColor.copy(PIERCE);
      } else {
        tmpColor.copy(cb ? CB_BLUE : BLUE).lerp(cb ? CB_BLUE_HOT : BLUE_HOT, 0.5 + 0.5 * Math.sin(r.phase || 0));
      }
      bodies.setColorAt(nBody, tmpColor);
      nBody += 1;

      // Crisp glowing visor facing march direction
      const vz = r.team === 0 ? -baseScale * 0.34 : baseScale * 0.34;
      dummy.position.set(p.x, baseScale * 1.08, p.z + vz);
      dummy.scale.setScalar(baseScale * 0.85);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      visors.setMatrixAt(nVisor, dummy.matrix);
      if (r.team === 1) tmpColor.copy(freeze ? ICE : cb ? CB_VISOR : RED_VISOR);
      else if (r.bomb) tmpColor.copy(GOLD_HOT);
      else tmpColor.copy(BLUE_VISOR);
      visors.setColorAt(nVisor, tmpColor);
      nVisor += 1;

      shadows.setMatrixAt(nShadow++, shadowMatrix(p.x, p.z, baseScale * 1.25));
    }

    for (let i = nMech; i < MAX_MECHS; i++) mechPool[i].group.visible = false;

    bodies.count = nBody;
    visors.count = nVisor;
    fastMeshes.count = nFast;
    armorMeshes.count = nArmor;
    splitMeshes.count = nSplit;
    beamMeshes.count = nBeam;
    shadows.count = nShadow;

    bodies.instanceMatrix.needsUpdate = true;
    if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
    visors.instanceMatrix.needsUpdate = true;
    if (visors.instanceColor) visors.instanceColor.needsUpdate = true;
    fastMeshes.instanceMatrix.needsUpdate = true;
    if (fastMeshes.instanceColor) fastMeshes.instanceColor.needsUpdate = true;
    armorMeshes.instanceMatrix.needsUpdate = true;
    if (armorMeshes.instanceColor) armorMeshes.instanceColor.needsUpdate = true;
    splitMeshes.instanceMatrix.needsUpdate = true;
    if (splitMeshes.instanceColor) splitMeshes.instanceColor.needsUpdate = true;
    beamMeshes.instanceMatrix.needsUpdate = true;
    shadows.instanceMatrix.needsUpdate = true;

    const geo = bodies.geometry;
    geo.getAttribute("aPhase").needsUpdate = true;
    geo.getAttribute("aSquash").needsUpdate = true;
  }

  function drawSplatsAndRings(state) {
    const layout = state.layout;
    let n = 0;
    const list = state.splats;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (!s.alive) continue;
      const p = world(s.x, s.y, layout);
      const k = s.age / s.life;
      const radius = s.r * S * 1.8 * (0.9 + k * 2.2);
      splats.setMatrixAt(n, shadowMatrix(p.x, p.z, radius));
      tmpColor.set(s.team === 0 ? "#66d4ff" : state.colorBlind ? "#ffaa44" : "#ff5a78");
      splats.setColorAt(n, tmpColor);
      n += 1;
    }
    splats.count = n;
    splats.instanceMatrix.needsUpdate = true;
    if (splats.instanceColor) splats.instanceColor.needsUpdate = true;

    const rings = state.rings || [];
    for (let i = 0; i < MAX_RINGS; i++) {
      const slot = ringPool[i];
      const r = rings[i];
      if (!r || !r.alive) {
        slot.mesh.visible = false;
        continue;
      }
      const k = Math.min(1, r.age / Math.max(0.01, r.life));
      const p = world(r.x, r.y, layout);
      const rad = Math.max(0.15, r.maxR * S * (0.25 + k * 0.95));
      slot.mesh.visible = true;
      slot.mesh.position.set(p.x, 0.08, p.z);
      slot.mesh.scale.setScalar(rad);
      slot.mat.color.set(r.color || "#3cf0ff");
      slot.mat.opacity = (1 - k) * 0.85;
    }
  }

  function drawSpecks(state) {
    const layout = state.layout;
    const lite = state.quality === "lite";
    let n = 0;
    const list = state.particles;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p.alive) continue;
      if (lite && (i & 1)) continue;
      const w = world(p.x, p.y, layout);
      const lift = 0.2 + (1 - p.life / p.max) * 0.55;
      dummy.position.set(w.x, lift, w.z);
      const sc = Math.max(0.035, p.r * S * 1.55) * (p.life / p.max);
      dummy.scale.set(sc * 0.7, sc * 1.6, sc * 0.7);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      specks.setMatrixAt(n, dummy.matrix);
      specks.setColorAt(n, tmpColor.set(p.color));
      n += 1;
    }
    specks.count = n;
    specks.instanceMatrix.needsUpdate = true;
    if (specks.instanceColor) specks.instanceColor.needsUpdate = true;
  }

  function drawGates(state) {
    const layout = state.layout;
    const gates = state.gates;
    const cb = !!state.colorBlind;
    const t = state.time || 0;

    for (let i = 0; i < gatePool.length; i++) {
      const slot = gatePool[i];
      const g = gates[i];
      if (!g) {
        slot.group.visible = false;
        slot.label.visible = false;
        continue;
      }
      slot.group.visible = true;
      slot.label.visible = true;

      const p = world(g.x + g.w * 0.5, g.y + g.h * 0.5, layout);
      const width = Math.max(0.8, g.w * S);
      slot.group.position.set(p.x, 0, p.z);
      slot.left.position.x = -width * 0.5;
      slot.right.position.x = width * 0.5;
      slot.capL.position.x = -width * 0.5;
      slot.capR.position.x = width * 0.5;
      slot.bar.scale.x = width;
      slot.curtain.scale.x = Math.max(0.5, width - 0.14);

      const bad = g.kind === "sub" || g.kind === "div";
      const accentHex = bad
        ? cb ? 0xff8c1a : 0xff2e58
        : g.boost
          ? 0x4ef6ff
          : g.pulse
            ? 0xffd14a
            : cb ? 0x1ca4ff : 0x1ef2a8;

      slot.barMat.color.setHex(accentHex).multiplyScalar(0.45);
      slot.barMat.emissive.setHex(accentHex);
      slot.barMat.emissiveIntensity = 0.85 + (g.flash || 0) * 1.1;

      slot.curtainMat.uniforms.uTime.value = t;
      slot.curtainMat.uniforms.uColor.value.setHex(accentHex);
      slot.curtainMat.uniforms.uFlash.value = g.flash || 0;

      const rawLabel = g.boost ? `${g.label} >>` : g.pulse ? `* ${g.label} *` : g.label;
      const labelText = cb && bad ? `! ${rawLabel}` : rawLabel;
      const key = `${labelText}|${accentHex.toString(16)}`;
      if (slot.key !== key) {
        const accentCss = "#" + accentHex.toString(16).padStart(6, "0");
        const fgCss = bad ? (cb ? "#ffe0b8" : "#ffe0e8") : "#f2fffb";
        paintGateSign(liveMap(slot.label.material, 256, 96), labelText, accentCss, fgCss);
        slot.key = key;
      }
      slot.label.position.set(0, 1.32, 0.05);
      slot.label.scale.set(Math.min(1.62, Math.max(1.12, width * 0.68)), 0.52, 1);
    }
  }

  function drawObstacles(state) {
    const layout = state.layout;
    for (let i = 0; i < obsPool.length; i++) {
      const g = obsPool[i];
      const o = state.obstacles[i];
      if (!o) {
        g.visible = false;
        continue;
      }
      g.visible = true;
      const p = world(o.x + o.w * 0.5, o.y + o.h * 0.5, layout);
      g.position.set(p.x, 0.24, p.z);
      g.scale.set(Math.max(0.35, o.w * S), 1, 1);
    }
  }

  function drawCards(state) {
    const layout = state.layout;
    const t = state.time || 0;
    for (let i = 0; i < cardPool.length; i++) {
      const slot = cardPool[i];
      const c = state.cards[i];
      if (!c) {
        slot.group.visible = false;
        continue;
      }
      slot.group.visible = true;
      const p = world(c.x, c.y, layout);
      const near = Math.abs(state.cannonX - c.x) < 54;
      const info = BUFFS[c.kind];
      const bob = Math.sin(t * 5.2 + i) * 0.08;
      slot.group.position.set(p.x, 0, p.z);
      slot.cardHolder.position.y = 0.88 + bob + (near ? 0.14 : 0);
      slot.cardHolder.scale.setScalar(near ? 1.28 : 1.15);
      slot.groundRing.scale.setScalar(near ? 1.18 : 0.96 + 0.08 * Math.sin(t * 7));
      slot.groundRing.rotation.z = t * 1.8;

      const chargeStep = Math.min(c.need || 5, c.hits || 0);
      const key = `${c.kind}|${chargeStep}`;
      if (slot.key !== key) {
        slot.slabMat.color.set(info.color);
        slot.slabMat.emissive.set(info.color);
        slot.pillarMat.color.set(info.color);
        slot.groundRingMat.color.set(info.color);
        paintCard(liveMap(slot.face.material, 256, 160), c.kind, chargeStep / (c.need || 5));
        slot.key = key;
      }
      slot.slabMat.emissiveIntensity = (near ? 1.2 : 0.55) + (c.flash || 0) * 1.4;
      slot.pillarMat.opacity = near ? 0.28 : 0.15;
    }
  }

  function drawActors(state) {
    const layout = state.layout;
    const t = state.time || 0;
    const c = world(state.cannonX, state.cannonY, layout);
    const recoil = (state.recoil || 0) * 0.015;
    cannon.position.set(c.x, 0, c.z + recoil);

    const ready = state.chargeReady;
    trimMat.color.setHex(ready ? 0xffcf4a : 0x268eff);
    trimMat.emissive.setHex(ready ? 0xffa618 : 0x1668e0);
    trimMat.emissiveIntensity = ready ? 1.5 + 0.4 * Math.sin(t * 10) : 0.85;
    plasmaChannel.material.color.setHex(ready ? 0xfff0a0 : 0x64f4ff);
    plasmaChannel.material.emissive.setHex(ready ? 0xffb824 : 0x28d6ff);
    plasmaChannel.material.emissiveIntensity = ready ? 2.4 : 1.4 + (state.muzzle || 0) * 1.2;
    coreCollar.rotation.z = t * (ready ? 4.5 : 1.4);
    hoverPad.material.color.setHex(ready ? 0xffd15a : 0x3cf0ff);

    const charge = state.charge / 100;
    for (let i = 0; i < pips.length; i++) {
      const on = charge >= (i + 0.15) / pips.length || ready;
      pips[i].material.emissive.setHex(on ? 0xffc13b : 0x000000);
      pips[i].material.color.setHex(on ? 0xffe9a6 : 0x1e2c42);
      pips[i].material.emissiveIntensity = on ? 1.2 : 0;
    }
    const mVal = state.muzzle || 0;
    muzzle.material.opacity = mVal * 0.9;
    muzzle.scale.setScalar(0.55 + mVal * 1.35);

    // Dynamic muzzle flash light
    muzzleLight.position.set(c.x, 0.85, c.z - 0.9);
    muzzleLight.color.setHex(ready ? 0xffd15a : 0x52e8ff);
    muzzleLight.intensity = mVal * 3.8 + (ready ? 0.8 : 0.25);

    // Holographic aim laser tinted by what is directly ahead in the lane
    aimBeam.visible = state.phase === "play";
    if (aimBeam.visible) {
      let aimColor = 0x3cf0ff;
      let hitCard = false;
      for (let i = 0; i < state.cards.length; i++) {
        if (Math.abs(state.cards[i].x - state.cannonX) < 36) {
          aimColor = 0xffd85a;
          hitCard = true;
          break;
        }
      }
      if (!hitCard) {
        let lowestGate = null;
        for (let i = 0; i < state.gates.length; i++) {
          const g = state.gates[i];
          if (state.cannonX < g.x || state.cannonX > g.x + g.w) continue;
          if (!lowestGate || g.y > lowestGate.y) lowestGate = g;
        }
        if (lowestGate) {
          const isBad = lowestGate.kind === "sub" || lowestGate.kind === "div";
          aimColor = isBad ? (state.colorBlind ? 0xff9422 : 0xff3b64) : 0x32ffb8;
        }
      }
      aimBeam.position.set(c.x, 0.06, c.z - 5.9);
      aimBeamMat.color.setHex(aimColor);
      aimBeamMat.opacity = 0.22 + 0.06 * Math.sin(t * 8);
    }

    // Dynamic frontline clash light
    if (state.enemyPower > 0 && state.playerPower > 0) {
      const cp = world((state.cen0x + state.cen1x) * 0.5, (state.cen0y + state.cen1y) * 0.5, layout);
      clashLight.position.set(cp.x, 1.2, cp.z);
      clashLight.intensity = 1.4 + Math.min(2.6, (state.shake || 0) * 0.35);
    } else {
      clashLight.intensity *= 0.9;
    }

    // Enemy Citadel Base
    const b = world(VIEW_W * 0.5, layout.baseY + layout.baseH * 0.5, layout);
    base.position.set(0, 0, b.z);
    baseLight.position.set(0, 2.2, b.z + 1.0);
    const hp = state.base.max > 0 ? Math.max(0, state.base.hp / state.base.max) : 0;
    hpFill.scale.x = Math.max(0.01, hp);
    hpFill.position.x = -((laneW * 0.74) * 0.5) * (1 - hp);
    tmpColor.setHex(hp > 0.55 ? 0x10ee88 : hp > 0.25 ? 0xffaa18 : 0xff2448);
    hpFill.material.color.copy(tmpColor);
    fortMat.emissiveIntensity = 0.55 + (state.baseFlash || 0) * 1.4;
    reactorMat.emissiveIntensity = (state.isBoss ? 2.6 : 1.9) + 0.5 * Math.sin(t * (6 + (1 - hp) * 10));
    crownL.rotation.y = t * 1.6;
    crownR.rotation.y = -t * 1.6;

    const hpText = state.isBoss ? `BOSS  ${Math.ceil(state.base.hp)}` : `${Math.ceil(state.base.hp)}`;
    if (baseLabel.userData.key !== hpText) {
      paintLabel(liveMap(baseLabel.material, 256, 80), hpText, state.isBoss ? "#ffe296" : "#fff0de");
      baseLabel.userData.key = hpText;
    }
    baseLabel.visible = state.phase !== "menu";
    baseLabel.position.set(0, 2.02, b.z + 0.35);
    baseLabel.scale.set(state.isBoss ? 1.95 : 1.45, 0.48, 1);

    // Animated Shield Wall
    const showShield = state.shieldT > 0 && state.shieldHp > 0;
    shield.visible = showShield;
    if (showShield) {
      const s = world(state.cannonX, state.loseY - 22, layout);
      shield.position.set(0, 0.48, s.z);
      shieldMat.uniforms.uTime.value = t;
      shieldMat.uniforms.uFlash.value = Math.min(0.6, state.shieldHp / 45);
    }
  }

  function showSprite(sprite, text, color, x, y, z, sx, sy, opacity) {
    const key = `${text}|${color}`;
    if (sprite.userData.key !== key) {
      paintLabel(liveMap(sprite.material, 256, 96), text, color);
      sprite.userData.key = key;
    }
    sprite.visible = true;
    sprite.position.set(x, y, z);
    sprite.scale.set(sx, sy, 1);
    sprite.material.opacity = opacity;
  }

  function drawLabels(state) {
    const layout = state.layout;
    let used = 0;
    const list = state.floaters;
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      if (!f.alive) continue;
      if (used >= floaters.length) break;
      const p = world(f.x, f.y, layout);
      const sprite = floaters[used++];
      showSprite(sprite, f.text, f.color, p.x, 1.38, p.z, 2.25, 0.72, Math.max(0, f.life / f.max));
    }
    for (let i = used; i < floaters.length; i++) floaters[i].visible = false;

    if (state.playerPower > 0) {
      const p = world(state.cen0x, state.cen0y, layout);
      showSprite(powerL, String(state.playerPower), "#d8f6ff", p.x, 0.92, p.z, 0.78, 0.34, 0.96);
    } else powerL.visible = false;
    if (state.enemyPower > 0) {
      const p = world(state.cen1x, state.cen1y, layout);
      showSprite(powerR, String(state.enemyPower), state.colorBlind ? "#ffdfa8" : "#ffd5de", p.x, 0.92, p.z, 0.78, 0.34, 0.96);
    } else powerR.visible = false;

    let bannerText = "";
    if (state.phase === "clear") bannerText = "SECTOR CLEARED";
    else if (state.introT > 0.05 && state.phase === "play") {
      bannerText = state.isBoss ? `BOSS · LEVEL ${state.level}` : `LEVEL ${state.level}`;
    }
    if (bannerText) {
      const p = world(VIEW_W * 0.5, layout.viewH * 0.42, layout);
      showSprite(banner, bannerText, state.isBoss ? "#ffe28a" : "#f4f9ff", p.x, 1.65, p.z, 2.8, 0.78, state.phase === "clear" ? 1 : state.introT);
    } else banner.visible = false;
  }

  function forgetSprite(sprite) {
    sprite.userData.key = "";
    sprite.visible = false;
    if (sprite.material.map && sprite.material.map.userData.live) {
      sprite.material.map = null;
      sprite.material.needsUpdate = true;
    }
  }

  function releaseLevel(options) {
    const disposeGpu = !options || options.disposeGpu !== false;
    forgetSprite(baseLabel);
    forgetSprite(powerL);
    forgetSprite(powerR);
    forgetSprite(banner);
    for (let i = 0; i < floaters.length; i++) forgetSprite(floaters[i]);
    for (let i = 0; i < mechPool.length; i++) forgetSprite(mechPool[i].hpSprite);
    for (let i = 0; i < gatePool.length; i++) {
      forgetSprite(gatePool[i].label);
      gatePool[i].key = "";
    }
    for (let i = 0; i < cardPool.length; i++) {
      const face = cardPool[i].face.material;
      cardPool[i].key = "";
      if (face.map && face.map.userData.live) {
        face.map = null;
        face.needsUpdate = true;
      }
    }
    if (disposeGpu) {
      while (liveTextures.length) dropTexture(liveTextures[0]);
      sun.shadow.dispose();
    } else {
      liveTextures.length = 0;
    }
    sun.shadow.map = null;
    sun.shadow.mapPass = null;
    sun.shadow.needsUpdate = true;
    shadows.count = 0;
    splats.count = 0;
    specks.count = 0;
    mountBodies(applied === "lite" ? 0 : 1, disposeGpu);
    if (disposeGpu) renderer.renderLists.dispose();
  }

  let appliedZone = "";

  function applyZone(zone) {
    if (!zone || zone.id === appliedZone) return;
    appliedZone = zone.id;
    const p = zone.palette;
    scene.background.setHex(p.bg);
    scene.fog.color.setHex(p.bg);
    renderer.setClearColor(p.bg, 1);
    skyMat.uniforms.uTop.value.setHex(p.ground);
    skyMat.uniforms.uMid.value.setHex(p.bg);
    skyMat.uniforms.uHorizon.value.setHex(p.battlement).lerp(new Color(0x2868a8), 0.45);
    groundMat.color.setHex(p.ground);
    stripMat.color.setHex(p.rail);
    stripMat.emissive.setHex(p.rail);
    moteMat.color.setHex(p.rail);
    fortMat.color.setHex(p.fort);
    battlementMat.color.setHex(p.battlement);
    baseLight.color.setHex(p.battlement);
  }

  function draw(state) {
    const gl = renderer.getContext();
    if (!gl || gl.isContextLost()) return;
    if (state.quality !== applied) applyQuality(state.quality);
    if (state.zone) applyZone(state.zone);
    const t = state.time || 0;
    unitUniforms.uTime.value = t;
    unitUniforms.uAnim.value = state.reduced ? 0.25 : 1;
    // Gently scroll track chevrons & float atmospheric embers
    if (!state.reduced) {
      trackTex.map.offset.y = (t * 0.24) % 1;
      motes.position.y = Math.sin(t * 0.5) * 0.25;
    }
    placeCamera(state);
    drawUnits(state);
    drawSplatsAndRings(state);
    drawSpecks(state);
    drawGates(state);
    drawObstacles(state);
    drawCards(state);
    drawActors(state);
    drawLabels(state);
    renderer.render(scene, camera);
  }

  applyQuality("high");
  resize(canvas.clientWidth || 400, canvas.clientHeight || 780);

  const loseExt = renderer.getContext().getExtension("WEBGL_lose_context");

  function isLost() {
    const gl = renderer.getContext();
    return !gl || gl.isContextLost();
  }

  function recover() {
    if (!isLost()) return;
    try {
      loseExt?.restoreContext();
    } catch {
      /* the browser restores the context on its own */
    }
  }

  return {
    resize,
    draw,
    releaseLevel,
    recover,
    isLost,
    liveTextureCount: () => liveTextures.length,
    renderer,
  };
}
