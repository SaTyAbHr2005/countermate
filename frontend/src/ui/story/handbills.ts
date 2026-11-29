import {
  AmbientLight,
  CanvasTexture,
  Color,
  DirectionalLight,
  Group,
  InstancedMesh,
  MeshLambertMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';

/** The six paper stocks from DESIGN.md, one per triage lane. */
const STOCKS = ['#F6D44B', '#A7DDBF', '#F4AFC0', '#B3CFEA', '#E2D3AE', '#FFFFFF'];
const COUNT = 40;

/** A printed handbill face drawn in code: headline bars, a price block, small print. */
function printTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 340;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 340);
  g.fillStyle = '#16203A';
  g.fillRect(24, 28, 208, 26);
  g.fillRect(24, 62, 150, 14);
  g.fillRect(24, 110, 208, 96);
  g.fillStyle = '#ffffff';
  g.fillRect(40, 130, 120, 56);
  g.fillStyle = '#16203A';
  for (let y = 228; y < 300; y += 14) g.fillRect(24, y, 120 + ((y * 37) % 80), 6);
  g.fillRect(186, 250, 46, 46);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/** A sheet of paper with a gentle curl along its width. */
function curledSheet(): PlaneGeometry {
  const geo = new PlaneGeometry(1.5, 2, 12, 8);
  const pos = geo.attributes.position!;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / 0.75;
    pos.setZ(i, 0.14 * x * x);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Small deterministic generator so the stack looks the same every visit. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

interface Pose {
  x: number;
  y: number;
  z: number;
  rz: number;
}

export interface HandbillScene {
  /** 0 = neat pile, 1 = fanned out across the hero. */
  setProgress: (p: number) => void;
  dispose: () => void;
}

/**
 * The hero's stack of sale handbills. Returns null when WebGL is unavailable,
 * so the static CSS stack behind it stays visible.
 */
export function mountHandbills(host: HTMLElement, still: boolean): HandbillScene | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  host.appendChild(renderer.domElement);
  renderer.domElement.setAttribute('aria-hidden', 'true');

  const scene = new Scene();
  const camera = new PerspectiveCamera(35, 1, 0.1, 50);
  camera.position.set(0, 0, 9);
  scene.add(new AmbientLight(0xffffff, 1.9));
  const sun = new DirectionalLight(0xffffff, 1.4);
  sun.position.set(-3, 4, 6);
  scene.add(sun);

  const texture = printTexture();
  const geometry = curledSheet();
  const material = new MeshLambertMaterial({ map: texture });
  const mesh = new InstancedMesh(geometry, material, COUNT);
  const group = new Group();
  group.add(mesh);
  scene.add(group);

  const rand = seeded(7);
  const pile: Pose[] = [];
  const fan: Pose[] = [];
  for (let i = 0; i < COUNT; i++) {
    mesh.setColorAt(i, new Color(STOCKS[i % STOCKS.length]));
    pile.push({
      x: (rand() - 0.5) * 0.5,
      y: (rand() - 0.5) * 0.4,
      z: i * 0.02,
      rz: (rand() - 0.5) * 0.5,
    });
    const a = (i / COUNT) * Math.PI * 2;
    const r = 1.6 + rand() * 2.4;
    fan.push({
      x: Math.cos(a) * r * 1.3,
      y: Math.sin(a) * r * 0.8,
      z: -rand() * 3,
      rz: (rand() - 0.5) * 1.6,
    });
  }
  mesh.instanceColor!.needsUpdate = true;

  const dummy = new Object3D();
  let progress = 0;
  let tiltX = 0;
  let tiltY = 0;
  let targetX = 0;
  let targetY = 0;

  const place = () => {
    const p = progress * progress * (3 - 2 * progress);
    for (let i = 0; i < COUNT; i++) {
      const a = pile[i]!;
      const b = fan[i]!;
      dummy.position.set(a.x + (b.x - a.x) * p, a.y + (b.y - a.y) * p, a.z + (b.z - a.z) * p);
      dummy.rotation.set(0.1 * p, 0, a.rz + (b.rz - a.rz) * p);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };

  const resize = () => {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };

  const render = () => {
    tiltX += (targetX - tiltX) * 0.06;
    tiltY += (targetY - tiltY) * 0.06;
    group.rotation.set(-0.35 + tiltY * 0.25, 0.25 + tiltX * 0.35, 0);
    renderer.render(scene, camera);
  };

  let raf = 0;
  let visible = true;
  const loop = () => {
    render();
    raf = visible ? requestAnimationFrame(loop) : 0;
  };

  const onPointer = (e: PointerEvent) => {
    targetX = (e.clientX / innerWidth) * 2 - 1;
    targetY = (e.clientY / innerHeight) * 2 - 1;
  };

  // Pause the render loop whenever the hero is off screen.
  const io = new IntersectionObserver(([entry]) => {
    visible = !!entry?.isIntersecting;
    if (visible && !raf && !still) raf = requestAnimationFrame(loop);
  });

  const ro = new ResizeObserver(() => {
    resize();
    if (still) render();
  });

  resize();
  place();
  render();
  ro.observe(host);
  if (!still) {
    io.observe(host);
    addEventListener('pointermove', onPointer, { passive: true });
  }

  return {
    setProgress(p) {
      progress = Math.min(1, Math.max(0, p));
      place();
      if (still) render();
    },
    dispose() {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      removeEventListener('pointermove', onPointer);
      geometry.dispose();
      material.dispose();
      texture.dispose();
      renderer.forceContextLoss();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
