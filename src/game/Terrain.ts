import * as THREE from 'three';
import type { RegionDef } from '../types/game';
import { createAnimeWaterMaterial, createCobbleTexture, createGroundTexture } from './ProceduralTextures';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Deterministic continuous height function shared by rendering, entity grounding, and physics */
export function getTerrainHeight(region: RegionDef, x: number, z: number): number {
  const half = region.size * 0.5;
  const distEdge = Math.max(Math.abs(x), Math.abs(z));

  let h =
    Math.sin(x * 0.045) * Math.cos(z * 0.042) * 2.2 +
    Math.sin(x * 0.09 + 1.3) * Math.sin(z * 0.08 - 0.7) * 0.9;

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

  // River bed across southern-mid valley for forest/autumn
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

export function createTerrainMesh(region: RegionDef, segments = 96): THREE.Group {
  const group = new THREE.Group();
  const totalSize = region.size + 48;
  const geo = new THREE.PlaneGeometry(totalSize, totalSize, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cBase = new THREE.Color(0xffffff);
  const cPath = new THREE.Color(region.biome === 'citadel' ? 0xcfd3e8 : region.biome === 'snow' ? 0xd9e8f5 : 0xf2dfc0);
  const cRock = new THREE.Color(region.biome === 'snow' ? 0xa3b9cf : region.biome === 'desert' ? 0xc99672 : 0x8f9ab0);
  const cTemp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getTerrainHeight(region, x, z);
    pos.setY(i, y);

    const n = (Math.sin(x * 0.14) * Math.cos(z * 0.14) + 1) * 0.5;
    cTemp.copy(cBase).multiplyScalar(0.88 + n * 0.22);

    // Subtle sunlit road & village warm tinting
    const dVillage = Math.hypot(x - region.villageCenter[0], z - region.villageCenter[1]);
    const roadMask = z < 16 && z > -70 ? 1 - smoothstep(2.6, 5.2, Math.abs(x)) : 0;
    const villageMask = 1 - smoothstep(9, 15, dVillage);
    cTemp.lerp(cPath, Math.max(roadMask * 0.5, villageMask * 0.4));

    // Distant cliffs
    if (y > 4.2) {
      cTemp.lerp(cRock, Math.min(1, (y - 4.2) / 6));
    }

    colors[i * 3] = cTemp.r;
    colors[i * 3 + 1] = cTemp.g;
    colors[i * 3 + 2] = cTemp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  // Painterly tiled anime ground texture!
  const groundTex = createGroundTexture(region.biome);
  const mat = new THREE.MeshStandardMaterial({
    map: groundTex,
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
  });

  const terrain = new THREE.Mesh(geo, mat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // Mondstadt-style golden cobblestone circular village plaza + paved avenue!
  const cobbleTint = region.biome === 'citadel' ? '#8c93b5' : region.biome === 'snow' ? '#c9d9eb' : '#e0cfa8';
  const mortarTint = region.biome === 'citadel' ? '#565b78' : region.biome === 'snow' ? '#95adc7' : '#a89670';
  const cobbleTex = createCobbleTexture(cobbleTint, mortarTint);
  const plazaMat = new THREE.MeshStandardMaterial({ map: cobbleTex, roughness: 0.85, metalness: 0.05 });

  const plaza = new THREE.Mesh(new THREE.CircleGeometry(15.5, 48), plazaMat);
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(region.villageCenter[0], 0.16, region.villageCenter[1]);
  plaza.receiveShadow = true;
  group.add(plaza);

  // Stone border curb ring around Mondstadt plaza
  const curb = new THREE.Mesh(
    new THREE.RingGeometry(15.1, 15.9, 48),
    new THREE.MeshStandardMaterial({ color: region.biome === 'citadel' ? 0x9aa2c4 : 0xebe0ca, roughness: 0.75 })
  );
  curb.rotation.x = -Math.PI / 2;
  curb.position.set(region.villageCenter[0], 0.18, region.villageCenter[1]);
  curb.receiveShadow = true;
  group.add(curb);

  // Paved cobblestone road running north toward boss arena
  const roadTex = cobbleTex.clone();
  roadTex.needsUpdate = true;
  roadTex.repeat.set(1.5, 11);
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 52),
    new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85 })
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.19, -34);
  road.receiveShadow = true;
  group.add(road);

  // Instanced swaying anime 3D grass tufts (single draw call for iPhone Safari 60fps!)
  if (region.biome === 'forest' || region.biome === 'autumn') {
    const grassCount = 460;
    const tuftGeo = new THREE.ConeGeometry(0.18, 0.78, 3);
    tuftGeo.translate(0, 0.36, 0);
    const grassColor = region.biome === 'autumn' ? 0xefb948 : 0x76d156;
    const grassMat = new THREE.MeshStandardMaterial({
      color: grassColor,
      roughness: 0.85,
      emissive: region.biome === 'autumn' ? 0x3b2600 : 0x183810,
      emissiveIntensity: 0.18,
    });
    const inst = new THREE.InstancedMesh(tuftGeo, grassMat, grassCount);
    const dummy = new THREE.Object3D();
    let placed = 0;
    for (let i = 0; i < grassCount * 2 && placed < grassCount; i++) {
      const gx = (Math.sin(i * 12.9898) * 43758.5453 % 1) * (region.size - 24);
      const gz = (Math.cos(i * 78.233) * 24634.6345 % 1) * (region.size - 24);
      const dV = Math.hypot(gx - region.villageCenter[0], gz - region.villageCenter[1]);
      const dB = Math.hypot(gx - region.bossArena[0], gz - region.bossArena[1]);
      if (dV < 17 || dB < 16 || Math.abs(gx) < 4.5 && gz < 10 && gz > -68) continue;
      const gy = getTerrainHeight(region, gx, gz);
      if (gy < region.waterLevel + 0.35) continue;
      dummy.position.set(gx, gy - 0.05, gz);
      dummy.rotation.set((Math.random() - 0.5) * 0.2, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.2);
      const sc = 0.75 + Math.random() * 0.85;
      dummy.scale.set(sc * 1.15, sc, sc * 1.15);
      dummy.updateMatrix();
      inst.setMatrixAt(placed++, dummy.matrix);
    }
    inst.count = placed;
    inst.name = 'swaying_grass';
    group.add(inst);
  }

  // Animated stylized GLSL water / lava shader plane
  const waterGeo = new THREE.PlaneGeometry(totalSize, totalSize, 32, 32);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = createAnimeWaterMaterial(region.waterColor, region.biome === 'desert');
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.y = region.waterLevel;
  water.name = 'region_water';
  group.add(water);

  // Boss arena glowing elemental rune ring
  const ringGeo = new THREE.RingGeometry(13.2, 14.8, 48);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: region.biome === 'citadel' ? 0xb58df5 : region.biome === 'desert' ? 0xff5a26 : region.biome === 'snow' ? 0x7ad7f0 : 0xffd45c,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const bossRing = new THREE.Mesh(ringGeo, ringMat);
  bossRing.position.set(region.bossArena[0], getTerrainHeight(region, region.bossArena[0], region.bossArena[1]) + 0.14, region.bossArena[1]);
  bossRing.name = 'boss_arena_ring';
  group.add(bossRing);

  return group;
}
