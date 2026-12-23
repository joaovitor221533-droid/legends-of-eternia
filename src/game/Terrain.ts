import * as THREE from 'three';
import type { RegionDef } from '../types/game';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Deterministic continuous height function shared by rendering, entity grounding, and physics */
export function getTerrainHeight(region: RegionDef, x: number, z: number): number {
  const half = region.size * 0.5;
  const distEdge = Math.max(Math.abs(x), Math.abs(z));

  // Gentle organic hills
  let h =
    Math.sin(x * 0.045) * Math.cos(z * 0.042) * 2.2 +
    Math.sin(x * 0.09 + 1.3) * Math.sin(z * 0.08 - 0.7) * 0.9;

  // Extra dramatic peaks in Borealis
  if (region.biome === 'snow') {
    h += Math.sin(x * 0.06) * Math.sin(z * 0.06) * 2.0;
  } else if (region.biome === 'desert') {
    h = Math.sin(x * 0.05 + z * 0.025) * 2.3 + Math.cos(z * 0.06) * 1.1;
  } else if (region.biome === 'citadel') {
    h *= 0.35;
  }

  // Flatten village plaza
  const dvx = x - region.villageCenter[0];
  const dvz = z - region.villageCenter[1];
  const dVillage = Math.hypot(dvx, dvz);
  const villageFlat = 1 - smoothstep(14, 26, dVillage);
  h = h * (1 - villageFlat) + 0.1 * villageFlat;

  // Flatten boss arena
  const dbx = x - region.bossArena[0];
  const dbz = z - region.bossArena[1];
  const dBoss = Math.hypot(dbx, dbz);
  const bossFlat = 1 - smoothstep(14, 24, dBoss);
  h = h * (1 - bossFlat) + 0.3 * bossFlat;

  // Flatten main road running north from village to boss arena
  const dRoad = Math.abs(x);
  if (z < 12 && z > -70) {
    const roadFlat = 1 - smoothstep(3.2, 7.5, dRoad);
    h = h * (1 - roadFlat * 0.85) + 0.15 * (roadFlat * 0.85);
  }

  // River bed across southern-mid valley for forest/autumn/snow
  if (region.biome === 'forest' || region.biome === 'autumn') {
    const riverZ = 22 + Math.sin(x * 0.07) * 7;
    const dRiver = Math.abs(z - riverZ);
    const bridgeMask = 1 - smoothstep(4, 7.5, Math.abs(x));
    const riverCut = (1 - smoothstep(3.2, 8.5, dRiver)) * (1 - bridgeMask * 0.9);
    h -= riverCut * 2.2;
  }

  // Natural mountain border rim so player stays inside the open-world zone
  const rim = smoothstep(half - 16, half + 6, distEdge);
  h += rim * 16;

  return h;
}

export function createTerrainMesh(region: RegionDef, segments = 88): THREE.Group {
  const group = new THREE.Group();
  const totalSize = region.size + 44;
  const geo = new THREE.PlaneGeometry(totalSize, totalSize, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cMain = new THREE.Color(region.groundColor);
  const cSec = new THREE.Color(region.groundSecondary);
  const cPath = new THREE.Color(region.biome === 'citadel' ? 0x555970 : region.biome === 'snow' ? 0x9ab0c7 : 0xb59b6d);
  const cRock = new THREE.Color(region.biome === 'snow' ? 0x7c90a8 : region.biome === 'desert' ? 0x7d4c30 : 0x5e6066);
  const cTemp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getTerrainHeight(region, x, z);
    pos.setY(i, y);

    const n = (Math.sin(x * 0.17) * Math.cos(z * 0.17) + 1) * 0.5;
    cTemp.copy(cMain).lerp(cSec, n * 0.7);

    // Village & north road cobblestone tint
    const dVillage = Math.hypot(x - region.villageCenter[0], z - region.villageCenter[1]);
    const roadMask = z < 16 && z > -70 ? 1 - smoothstep(2.6, 5.2, Math.abs(x)) : 0;
    const villageMask = 1 - smoothstep(9, 15, dVillage);
    const pathBlend = Math.max(roadMask * 0.85, villageMask * 0.65);
    cTemp.lerp(cPath, pathBlend);

    // Boss arena stone ring
    const dBoss = Math.hypot(x - region.bossArena[0], z - region.bossArena[1]);
    if (dBoss < 16) {
      cTemp.lerp(region.biome === 'desert' ? new THREE.Color(0x6e3124) : new THREE.Color(0x4f5569), 0.75);
    }

    // Elevated mountains / border cliffs
    if (y > 4.2) {
      cTemp.lerp(cRock, Math.min(1, (y - 4.2) / 6));
    }

    colors[i * 3] = cTemp.r;
    colors[i * 3 + 1] = cTemp.g;
    colors[i * 3 + 2] = cTemp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.04,
  });

  const terrain = new THREE.Mesh(geo, mat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // Shimmering water / lava plane
  const waterGeo = new THREE.PlaneGeometry(totalSize, totalSize, 16, 16);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshStandardMaterial({
    color: region.waterColor,
    roughness: region.biome === 'desert' ? 0.25 : 0.16,
    metalness: 0.22,
    transparent: region.biome !== 'desert',
    opacity: region.biome === 'desert' ? 0.96 : 0.78,
    emissive: region.biome === 'desert' ? 0x6e1800 : 0x0b2e45,
    emissiveIntensity: region.biome === 'desert' ? 0.75 : 0.18,
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.y = region.waterLevel;
  water.name = 'region_water';
  water.receiveShadow = true;
  group.add(water);

  // Boss arena glowing rune ring
  const ringGeo = new THREE.RingGeometry(13.2, 14.5, 48);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: region.biome === 'citadel' ? 0xb58df5 : region.biome === 'desert' ? 0xff5a26 : region.biome === 'snow' ? 0x7ad7f0 : 0xffd45c,
    transparent: true,
    opacity: 0.6,
    side: THREE.DoubleSide,
  });
  const bossRing = new THREE.Mesh(ringGeo, ringMat);
  bossRing.position.set(region.bossArena[0], getTerrainHeight(region, region.bossArena[0], region.bossArena[1]) + 0.12, region.bossArena[1]);
  bossRing.name = 'boss_arena_ring';
  group.add(bossRing);

  return group;
}
