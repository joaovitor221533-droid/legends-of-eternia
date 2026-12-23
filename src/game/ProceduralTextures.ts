import * as THREE from 'three';
import type { RegionDef } from '../types/game';

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Generates lush, painterly anime-style grass / ground textures matching
 * Genshin Impact's sunlit stylized terrain (tileable 512x512).
 */
export function createGroundTexture(biome: RegionDef['biome']): THREE.CanvasTexture {
  const size = 512;
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext('2d')!;
  const rng = seeded(biome.charCodeAt(0) * 1931);

  const palettes: Record<RegionDef['biome'], { base: string; mid: string; light: string; dark: string; speck: string }> = {
    forest: { base: '#5ea84d', mid: '#6fbd52', light: '#99db66', dark: '#3f7f38', speck: '#fff5c2' },
    autumn: { base: '#c29c46', mid: '#d6ae4c', light: '#f0cf6b', dark: '#946e2b', speck: '#ffe699' },
    snow: { base: '#dcebf7', mid: '#eaf3fc', light: '#ffffff', dark: '#b3cde3', speck: '#c8e6ff' },
    desert: { base: '#d9a466', mid: '#e6b87a', light: '#f5d29b', dark: '#b07642', speck: '#ffe9b8' },
    citadel: { base: '#535978', mid: '#636a8c', light: '#7e86ad', dark: '#3b3f57', speck: '#a99cff' },
  };
  const p = palettes[biome];

  ctx.fillStyle = p.base;
  ctx.fillRect(0, 0, size, size);

  // Soft painterly patches
  for (let i = 0; i < 120; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 22 + rng() * 54;
    const col = i % 3 === 0 ? p.light : i % 2 === 0 ? p.mid : p.dark;
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    // wrap seamlessly
    if (x + r > size) { ctx.beginPath(); ctx.arc(x - size, y, r, 0, Math.PI * 2); ctx.fill(); }
    if (y + r > size) { ctx.beginPath(); ctx.arc(x, y - size, r, 0, Math.PI * 2); ctx.fill(); }
  }

  // Stylized brushstroke grass blades / snow drifts / stone grain
  ctx.globalAlpha = 0.42;
  ctx.lineCap = 'round';
  const count = biome === 'citadel' ? 260 : 900;
  for (let i = 0; i < count; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const h = 6 + rng() * 14;
    const lean = (rng() - 0.5) * 6;
    ctx.strokeStyle = rng() > 0.45 ? p.light : p.dark;
    ctx.lineWidth = biome === 'citadel' ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + lean, y - h);
    ctx.stroke();
  }

  // Subtle sunlit wildflower / crystal specks
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = p.speck;
  for (let i = 0; i < 45; i++) {
    ctx.beginPath();
    ctx.arc(rng() * size, rng() * size, 1.4 + rng() * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 18);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Mondstadt-style golden cobblestone street & plaza texture with beveled grain & subtle mossy seams */
export function createCobbleTexture(tintHex = '#d4c39e', mortarHex = '#9e8d6b'): THREE.CanvasTexture {
  const size = 512;
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext('2d')!;
  const rng = seeded(4421);

  ctx.fillStyle = mortarHex;
  ctx.fillRect(0, 0, size, size);

  const rows = 12;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 8;
    const colW = size / cols;
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset + 3;
      const y = r * rowH + 3;
      const w = colW - 6;
      const h = rowH - 6;
      const shade = 0.86 + rng() * 0.24;

      // Subtle bevel shadow at bottom edge
      ctx.fillStyle = 'rgba(20, 24, 30, 0.24)';
      ctx.beginPath();
      ctx.roundRect(x, y + 2, w, h, 8);
      ctx.fill();

      ctx.fillStyle = tintHex;
      ctx.filter = `brightness(${shade.toFixed(2)}) saturate(${(0.92 + rng() * 0.16).toFixed(2)})`;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 8);
      ctx.fill();

      // Highlight top lip
      ctx.filter = 'none';
      ctx.fillStyle = 'rgba(255, 252, 238, 0.28)';
      ctx.beginPath();
      ctx.roundRect(x + 4, y + 3, w - 8, 5, 3);
      ctx.fill();

      // Fine mineral speckle grain
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(30,26,20,0.12)';
      for (let g = 0; g < 3; g++) {
        ctx.fillRect(x + 6 + rng() * (w - 12), y + 6 + rng() * (h - 12), 2, 2);
      }

      // Occasional soft moss accent in sunlit stone mortar corners
      if (rng() > 0.78) {
        ctx.fillStyle = 'rgba(92, 148, 72, 0.32)';
        ctx.beginPath();
        ctx.arc(x + (rng() > 0.5 ? 2 : w - 2), y + h - 1, 3 + rng() * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft round glowing sprite textures for weather, magic, sparks, petals, clouds */
export function createSoftSpriteTexture(kind: 'glow' | 'sparkle' | 'petal' | 'leaf' | 'cloud'): THREE.CanvasTexture {
  const size = 128;
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  if (kind === 'glow') {
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 60);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.32, 'rgba(255,255,255,0.75)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.18)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  } else if (kind === 'sparkle') {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 52);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.65)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(64, 4);
    ctx.quadraticCurveTo(72, 56, 124, 64);
    ctx.quadraticCurveTo(72, 72, 64, 124);
    ctx.quadraticCurveTo(56, 72, 4, 64);
    ctx.quadraticCurveTo(56, 56, 64, 4);
    ctx.fill();
  } else if (kind === 'petal' || kind === 'leaf') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(64, 64, kind === 'petal' ? 26 : 36, kind === 'petal' ? 16 : 14, -0.45, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Fluffy anime cumulus cloud puff
    const puffs: [number, number, number][] = [
      [64, 76, 40],
      [34, 82, 28],
      [94, 82, 28],
      [48, 56, 30],
      [78, 58, 28],
    ];
    for (const [px, py, pr] of puffs) {
      const g = ctx.createRadialGradient(px, py - 6, 4, px, py, pr);
      g.addColorStop(0, 'rgba(255,255,255,0.96)');
      g.addColorStop(0.65, 'rgba(232,244,255,0.75)');
      g.addColorStop(1, 'rgba(215,235,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Iridescent flowing energy ribbon gradient texture (Barbara/Genshin style) */
export function createRibbonTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 64;
  const ctx = cv.getContext('2d')!;

  const horiz = ctx.createLinearGradient(0, 0, 256, 0);
  horiz.addColorStop(0, 'rgba(255,255,255,0)');
  horiz.addColorStop(0.25, 'rgba(255,255,255,0.95)');
  horiz.addColorStop(0.75, 'rgba(255,255,255,0.95)');
  horiz.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = horiz;
  ctx.fillRect(0, 0, 256, 64);

  // Soft vertical wave fade
  ctx.globalCompositeOperation = 'destination-in';
  const vert = ctx.createLinearGradient(0, 0, 0, 64);
  vert.addColorStop(0, 'rgba(255,255,255,0)');
  vert.addColorStop(0.35, 'rgba(255,255,255,1)');
  vert.addColorStop(0.5, 'rgba(255,255,255,1)');
  vert.addColorStop(0.65, 'rgba(255,255,255,1)');
  vert.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = vert;
  ctx.fillRect(0, 0, 256, 64);

  ctx.globalCompositeOperation = 'source-over';
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Animated stylized water shader with dual caustics, sunlit sparkle glints, and curling foam */
export function createAnimeWaterMaterial(colorHex: number, isLava = false): THREE.ShaderMaterial {
  const deep = new THREE.Color(colorHex).multiplyScalar(isLava ? 0.8 : 0.65);
  const shallow = new THREE.Color(colorHex).lerp(new THREE.Color(isLava ? 0xffbb55 : 0xbdf6ff), 0.5);
  return new THREE.ShaderMaterial({
    transparent: !isLava,
    uniforms: {
      uTime: { value: 0 },
      uDeep: { value: deep },
      uShallow: { value: shallow },
      uFoam: { value: new THREE.Color(isLava ? 0xffe87a : 0xffffff) },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.y += sin(p.x * 0.25 + uTime * 1.4) * 0.08 + cos(p.z * 0.22 + uTime * 1.1) * 0.07;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform vec3 uFoam;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vec2 wp = vWorldPos.xz;
        float w1 = sin(wp.x * 0.42 + uTime * 1.45) * cos(wp.y * 0.39 - uTime * 1.15);
        float w2 = sin((wp.x + wp.y) * 0.68 - uTime * 1.95);
        float w3 = cos((wp.x - wp.y * 1.1) * 0.54 + uTime * 1.3);
        float caustic = smoothstep(0.45, 0.92, (w1 + w2 * 0.8 + w3 * 0.6) * 0.42 + 0.52);
        float foamLine = smoothstep(0.8, 0.95, sin(wp.x * 1.05 + w1 * 2.2 + uTime * 0.85) * 0.5 + 0.5);
        float glint = smoothstep(0.955, 0.995, sin(wp.x * 2.4 + uTime * 2.6) * cos(wp.y * 2.1 - uTime * 2.1));
        vec3 col = mix(uDeep, uShallow, caustic * 0.68 + 0.14);
        col = mix(col, uFoam, foamLine * 0.34);
        col += uFoam * glint * ${isLava ? '0.65' : '0.45'};
        gl_FragColor = vec4(col, ${isLava ? '1.0' : '0.86'});
      }
    `,
  });
}

let cachedContactAOTex: THREE.CanvasTexture | null = null;

/** Soft cool-tinted radial ambient occlusion decal texture used under buildings, trees, props, and characters. */
export function createContactAOTexture(): THREE.CanvasTexture {
  if (cachedContactAOTex) return cachedContactAOTex;
  const size = 128;
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext('2d')!;
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 4, half, half, half);
  grad.addColorStop(0.0, 'rgba(18, 28, 46, 0.52)');
  grad.addColorStop(0.45, 'rgba(22, 34, 54, 0.28)');
  grad.addColorStop(0.78, 'rgba(24, 38, 60, 0.08)');
  grad.addColorStop(1.0, 'rgba(24, 38, 60, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(cv);
  tex.needsUpdate = true;
  cachedContactAOTex = tex;
  return tex;
}

let cachedMagicCircleTex: THREE.CanvasTexture | null = null;

/** Intricate glowing arcane sigil ring texture for spell casts, heals, frost novas, and ultimates */
export function createMagicCircleTexture(): THREE.CanvasTexture {
  if (cachedMagicCircleTex) return cachedMagicCircleTex;
  const size = 512;
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext('2d')!;
  const cx = size * 0.5;
  const cy = size * 0.5;
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineCap = 'round';

  // Soft inner radial aura
  const g = ctx.createRadialGradient(cx, cy, 18, cx, cy, 240);
  g.addColorStop(0, 'rgba(255,255,255,0.28)');
  g.addColorStop(0.58, 'rgba(255,255,255,0.06)');
  g.addColorStop(0.88, 'rgba(255,255,255,0.22)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Outer double circle rings
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(cx, cy, 224, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, 206, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 146, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 62, 0, Math.PI * 2); ctx.stroke();

  // Interlocking 6-point hexagram star
  ctx.lineWidth = 4;
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + (pass * Math.PI) / 3;
      const px = cx + Math.cos(a) * 202;
      const py = cy + Math.sin(a) * 202;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }

  // Celestial rune notches & diamond pips around ring
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const r0 = i % 2 === 0 ? 206 : 211;
    const r1 = 224;
    ctx.lineWidth = i % 4 === 0 ? 5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();

    if (i % 4 === 0) {
      const dx = cx + Math.cos(a) * 146;
      const dy = cy + Math.sin(a) * 146;
      ctx.beginPath();
      ctx.arc(dx, dy, 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedMagicCircleTex = tex;
  return tex;
}

let cachedBumpTex: THREE.CanvasTexture | null = null;

/** Tileable subtle surface relief bump map for painted terrain and cobblestone lighting response */
export function createSurfaceBumpTexture(): THREE.CanvasTexture {
  if (cachedBumpTex) return cachedBumpTex;
  const size = 256;
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext('2d')!;
  const rng = seeded(7719);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 650; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 3 + rng() * 14;
    const v = Math.floor(95 + rng() * 85);
    ctx.fillStyle = `rgba(${v},${v},${v},0.16)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedBumpTex = tex;
  return tex;
}


