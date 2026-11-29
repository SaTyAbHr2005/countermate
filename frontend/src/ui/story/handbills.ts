import {
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';

/** One printed handbill: a paper stock, a label, the item and its big number. */
export interface Bill {
  paper: string;
  label: string;
  item: string;
  figure: string;
  note: string;
}

const INK = '#16203A';
const STAMP = '#C8321E';
const FONT = "'Anek Latin Variable', system-ui, sans-serif";

/** Fits text to a width by stepping the size down. */
function fit(g: CanvasRenderingContext2D, text: string, weight: number, size: number, max: number) {
  let s = size;
  do {
    g.font = `${weight} ${s}px ${FONT}`;
    s -= 2;
  } while (g.measureText(text).width > max && s > 12);
}

/** Draws a readable handbill on a canvas, the way the app prints one. */
function printBill(b: Bill, seed: number): CanvasTexture {
  const W = 512;
  const H = 704;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = b.paper;
  g.fillRect(0, 0, W, H);
  // A faint paper grain so it reads as stock, not a flat colour.
  for (let i = 0; i < 900; i++) {
    const x = (Math.sin(i * 12.9898 + seed) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233 + seed) * 12543.123) % 1;
    g.fillStyle = `rgba(22,32,58,${0.025 + (i % 3) * 0.01})`;
    g.fillRect(Math.abs(x) * W, Math.abs(y) * H, 2, 2);
  }
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.strokeRect(18, 18, W - 36, H - 36);

  // Label band
  g.fillStyle = INK;
  g.fillRect(18, 18, W - 36, 72);
  g.fillStyle = b.paper;
  fit(g, b.label.toUpperCase(), 800, 44, W - 80);
  g.textBaseline = 'middle';
  g.fillText(b.label.toUpperCase(), 40, 56);

  // Item
  g.fillStyle = INK;
  g.textBaseline = 'alphabetic';
  fit(g, b.item, 700, 54, W - 80);
  g.fillText(b.item, 40, 170);

  // The big number
  g.fillStyle = STAMP;
  fit(g, b.figure, 800, 190, W - 80);
  g.fillText(b.figure, 36, 390);

  g.fillStyle = INK;
  fit(g, b.note, 500, 34, W - 80);
  g.fillText(b.note, 40, 450);

  // Rule and a QR-like block, as on the shelf poster
  g.fillRect(40, 500, W - 80, 3);
  let s = seed + 7;
  const rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const cell = 12;
  const qx = W - 40 - cell * 11;
  const qy = 528;
  g.fillStyle = '#ffffff';
  g.fillRect(qx - 8, qy - 8, cell * 11 + 16, cell * 11 + 16);
  g.fillStyle = INK;
  for (let r = 0; r < 11; r++)
    for (let q = 0; q < 11; q++) {
      const corner = (r < 3 && q < 3) || (r < 3 && q > 7) || (r > 7 && q < 3);
      if (corner || rand() > 0.55) g.fillRect(qx + q * cell, qy + r * cell, cell, cell);
    }
  g.font = `600 26px ${FONT}`;
  g.fillText('Scan to keep', 40, 580);
  g.fillText('one aside', 40, 614);
  g.font = `800 28px ${FONT}`;
  g.fillText('CounterMate', 40, 664);

  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** A sheet of paper with a slight curl, so the light catches it. */
function sheet(): PlaneGeometry {
  const geo = new PlaneGeometry(1.6, 2.2, 10, 6);
  const pos = geo.attributes.position!;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / 0.8;
    pos.setZ(i, 0.06 * x * x);
  }
  return geo;
}

export interface HandbillScene {
  /** 0 = gathered fan, 1 = spread wide as the visitor scrolls on. */
  setProgress: (p: number) => void;
  dispose: () => void;
}

/**
 * The hero: a hand of five printed handbills, fanned like a shopkeeper holding
 * today's offers. Returns null when WebGL is unavailable, so the static CSS
 * fan behind it stays visible.
 */
export async function mountHandbills(
  host: HTMLElement,
  still: boolean,
  bills: Bill[],
): Promise<HandbillScene | null> {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch {
    return null;
  }
  // Draw with the real typeface, not a fallback.
  await Promise.all([
    document.fonts?.load(`800 60px ${FONT}`),
    document.fonts?.load(`600 30px ${FONT}`),
  ]).catch(() => undefined);

  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  host.appendChild(renderer.domElement);
  renderer.domElement.setAttribute('aria-hidden', 'true');

  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(0, 0, 8.4);

  const geometry = sheet();
  const shadowGeo = new PlaneGeometry(1.6, 2.2);
  const shadowMat = new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 });
  const group = new Group();
  scene.add(group);

  const cards = bills.map((b, i) => {
    const texture = printBill(b, i * 31 + 3);
    const material = new MeshBasicMaterial({ map: texture });
    const card = new Group();
    const face = new Mesh(geometry, material);
    const shadow = new Mesh(shadowGeo, shadowMat);
    shadow.position.set(0.07, -0.09, -0.04);
    card.add(shadow, face);
    group.add(card);
    return { card, texture, material };
  });

  let progress = 0;
  let tiltX = 0;
  let tiltY = 0;
  let targetX = 0;
  let targetY = 0;
  const n = cards.length;

  const place = (t: number) => {
    const spread = 0.22 + progress * 0.1;
    cards.forEach(({ card }, i) => {
      const k = i - (n - 1) / 2;
      const a = k * spread;
      const bob = still ? 0 : Math.sin(t * 0.9 + i * 1.3) * 0.035;
      card.position.set(Math.sin(a) * 3.1, Math.cos(a) * 3.1 - 3.25 + bob, i * 0.06);
      card.rotation.set(0, 0, -a);
    });
  };

  const resize = () => {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Keep the whole fan in view on narrow screens.
    // Fit the whole fan (about 6 units wide and 4 tall, with room for the
    // scroll spread and tilt) inside the stage at any size.
    const half = Math.tan((camera.fov * Math.PI) / 360);
    camera.position.z = Math.max(3.1 / (half * camera.aspect), 2.3 / half);
    group.position.set(0, 0.15, 0);
    camera.updateProjectionMatrix();
  };

  const render = (t: number) => {
    tiltX += (targetX - tiltX) * 0.05;
    tiltY += (targetY - tiltY) * 0.05;
    group.rotation.set(-0.12 + tiltY * 0.18, -0.18 + tiltX * 0.3, 0);
    place(t);
    renderer.render(scene, camera);
  };

  let raf = 0;
  let visible = true;
  const loop = (now: number) => {
    render(now / 1000);
    raf = visible ? requestAnimationFrame(loop) : 0;
  };

  const onPointer = (e: PointerEvent) => {
    targetX = (e.clientX / innerWidth) * 2 - 1;
    targetY = (e.clientY / innerHeight) * 2 - 1;
  };

  // Pause whenever the hero is off screen.
  const io = new IntersectionObserver(([entry]) => {
    visible = !!entry?.isIntersecting;
    if (visible && !raf && !still) raf = requestAnimationFrame(loop);
  });
  const ro = new ResizeObserver(() => {
    resize();
    if (still) render(0);
  });

  resize();
  render(0);
  ro.observe(host);
  if (!still) {
    io.observe(host);
    addEventListener('pointermove', onPointer, { passive: true });
  }

  return {
    setProgress(p) {
      progress = Math.min(1, Math.max(0, p));
      if (still) render(0);
    },
    dispose() {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      removeEventListener('pointermove', onPointer);
      geometry.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      cards.forEach(({ texture, material }) => {
        texture.dispose();
        material.dispose();
      });
      renderer.forceContextLoss();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
