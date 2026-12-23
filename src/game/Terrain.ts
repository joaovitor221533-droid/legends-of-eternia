import * as THREE from 'three';
import type { RegionDef } from '../types/game';
import { createAnimeWaterMaterial, createCobbleTexture, createGroundTexture, createSurfaceBumpTexture } from './ProceduralTextures';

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

  // Flatten village plateau (wide dry terrace so every building, tower, and stall rests on firm ground above water!)
  const isExpandedCity = region.biome === 'forest';
  const dvx = x - region.villageCenter[0];
  const dvz = z - region.villageCenter[1];
  const dVillage = Math.hypot(dvx, dvz);
  const villageFlat = 1 - smoothstep(isExpandedCity ? 38 : 18, isExpandedCity ? 52 : 28, dVillage);
  h = h * (1 - villageFlat) + 0.1 * villageFlat;

  // Flatten boss arena
  const dbx = x - region.bossArena[0];
  const dbz = z - region.bossArena[1];
  const dBoss = Math.hypot(dbx, dbz);
  const bossFlat = 1 - smoothstep(14, 24, dBoss);
  h = h * (1 - bossFlat) + 0.3 * bossFlat;

  // Flatten main road running north from village to boss arena (and south toward bridge)
  const dRoad = Math.abs(x);
  if (z < (isExpandedCity ? 46 : 16) && z > region.bossArena[1] - 4) {
    const roadFlat = 1 - smoothstep(3.5, 8.0, dRoad);
    h = h * (1 - roadFlat * 0.88) + 0.14 * (roadFlat * 0.88);
  }

  // River bed across southern valley (kept cleanly south of town watchtowers & market promenade!)
  if (region.biome === 'forest' || region.biome === 'autumn') {
    const riverZ = (region.biome === 'forest' ? 40 : 22) + Math.sin(x * 0.06) * 6;
    const dRiver = Math.abs(z - riverZ);
    const bridgeMask = 1 - smoothstep(4.5, 8.5, Math.abs(x));
    const riverCut = (1 - smoothstep(3.2, 8.5, dRiver)) * (1 - bridgeMask * 0.92);
    const townGuard =
      region.biome === 'forest'
        ? Math.abs(x) < 35
          ? smoothstep(32.0, 37.5, z)
          : 1.0
        : Math.abs(x) < 22
          ? smoothstep(14.5, 20.0, z)
          : 1.0;
    h -= riverCut * 2.2 * townGuard;

    // Scenic Lago da Aurora basin connected to the eastern river in Vale de Aethelgard
    if (region.biome === 'forest') {
      const dLake = Math.hypot((x - 58) * 0.92, (z - 38) * 1.05);
      const lakeCut = 1 - smoothstep(9.0, 16.5, dLake);
      h -= lakeCut * 2.5;
    }
  }

  // Natural mountain border rim so player stays inside the expanded open-world zone
  const rim = smoothstep(half - 18, half + 8, distEdge);
  h += rim * 18;

  return h;
}

export function createTerrainMesh(region: RegionDef, segments = 112): THREE.Group {
  const group = new THREE.Group();
  const totalSize = region.size + 68;
  const geo = new THREE.PlaneGeometry(totalSize, totalSize, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cBase = new THREE.Color(0xffffff);
  const cPath = new THREE.Color(region.biome === 'citadel' ? 0xcfd3e8 : region.biome === 'snow' ? 0xd9e8f5 : 0xf2dfc0);
  const cRock = new THREE.Color(region.biome === 'snow' ? 0xa3b9cf : region.biome === 'desert' ? 0xc99672 : 0x8f9ab0);
  const cAoTint = new THREE.Color(region.biome === 'citadel' ? 0x2c304f : region.biome === 'desert' ? 0x7c4e32 : 0x3b593c);
  const cTemp = new THREE.Color();
  const isCity = region.biome === 'forest';
  const plazaR = isCity ? 18.5 : 15.5;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getTerrainHeight(region, x, z);
    pos.setY(i, y);

    const n = (Math.sin(x * 0.14) * Math.cos(z * 0.14) + 1) * 0.5;
    cTemp.copy(cBase).multiplyScalar(0.88 + n * 0.22);

    const dVillage = Math.hypot(x - region.villageCenter[0], z - region.villageCenter[1]);
    const roadMask = z < (isCity ? 46 : 16) && z > region.bossArena[1] - 4 ? 1 - smoothstep(2.8, 5.5, Math.abs(x)) : 0;
    const villageMask = 1 - smoothstep(isCity ? 26 : 9, isCity ? 36 : 15, dVillage);
    cTemp.lerp(cPath, Math.max(roadMask * 0.45, villageMask * 0.35));

    if (y > 4.4) {
      cTemp.lerp(cRock, Math.min(1, (y - 4.4) / 6));
    }

    // Procedural Ambient Occlusion: cavity curvature + wet shoreline + cliff base + cobblestone curb
    const hAvg =
      (getTerrainHeight(region, x + 2.2, z) +
        getTerrainHeight(region, x - 2.2, z) +
        getTerrainHeight(region, x, z + 2.2) +
        getTerrainHeight(region, x, z - 2.2)) *
      0.25;
    const concavity = Math.max(0, Math.min(1, (hAvg - y) * 0.85));
    const shoreDist = Math.abs(y - region.waterLevel);
    const wetAO = y < region.waterLevel + 0.9 ? (1 - smoothstep(0.0, 0.9, Math.max(0, shoreDist))) * 0.28 : 0;
    const curbAO = (1 - smoothstep(0.0, 1.4, Math.abs(dVillage - plazaR))) * 0.16;
    const aoStrength = Math.min(0.42, concavity * 0.55 + wetAO + curbAO);
    cTemp.lerp(cAoTint, aoStrength);

    colors[i * 3] = cTemp.r;
    colors[i * 3 + 1] = cTemp.g;
    colors[i * 3 + 2] = cTemp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  // Painterly tiled anime ground texture scaled proportionally to world size!
  const groundTex = createGroundTexture(region.biome);
  const rep = Math.round(totalSize / 12);
  groundTex.repeat.set(rep, rep);
  const groundBump = createSurfaceBumpTexture().clone();
  groundBump.needsUpdate = true;
  groundBump.repeat.set(rep * 2, rep * 2);
  const mat = new THREE.MeshStandardMaterial({
    map: groundTex,
    bumpMap: groundBump,
    bumpScale: 0.14,
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.03,
  });

  const terrain = new THREE.Mesh(geo, mat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // Mondstadt-style golden cobblestone circular village plaza + paved avenues!
  const cobbleTint = region.biome === 'citadel' ? '#8c93b5' : region.biome === 'snow' ? '#c9d9eb' : '#e0cfa8';
  const mortarTint = region.biome === 'citadel' ? '#565b78' : region.biome === 'snow' ? '#95adc7' : '#a89670';
  const cobbleTex = createCobbleTexture(cobbleTint, mortarTint);
  const cobbleBump = createSurfaceBumpTexture().clone();
  cobbleBump.needsUpdate = true;
  cobbleBump.repeat.set(6, 6);
  const plazaMat = new THREE.MeshStandardMaterial({
    map: cobbleTex,
    bumpMap: cobbleBump,
    bumpScale: 0.09,
    roughness: 0.82,
    metalness: 0.06,
  });

  const plaza = new THREE.Mesh(new THREE.CircleGeometry(plazaR, 48), plazaMat);
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(region.villageCenter[0], 0.16, region.villageCenter[1]);
  plaza.receiveShadow = true;
  group.add(plaza);

  const curb = new THREE.Mesh(
    new THREE.RingGeometry(plazaR - 0.4, plazaR + 0.4, 48),
    new THREE.MeshStandardMaterial({ color: region.biome === 'citadel' ? 0x9aa2c4 : 0xebe0ca, roughness: 0.75 })
  );
  curb.rotation.x = -Math.PI / 2;
  curb.position.set(region.villageCenter[0], 0.18, region.villageCenter[1]);
  curb.receiveShadow = true;
  group.add(curb);

  // Paved north-south avenue connecting boss shrine -> plaza -> southern market & bridge
  const roadLen = Math.abs(region.bossArena[1]) + (isCity ? 38 : 0);
  const roadCenterZ = (region.bossArena[1] + (isCity ? 38 : 0)) * 0.5;
  const roadTex = cobbleTex.clone();
  roadTex.needsUpdate = true;
  roadTex.repeat.set(1.5, Math.round(roadLen / 5));
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(6.0, roadLen),
    new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85 })
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.19, roadCenterZ);
  road.receiveShadow = true;
  group.add(road);

  // East-West town street in expanded Vila Aurora
  if (isCity) {
    const ewTex = cobbleTex.clone();
    ewTex.needsUpdate = true;
    ewTex.repeat.set(14, 1.5);
    const ewRoad = new THREE.Mesh(
      new THREE.PlaneGeometry(68, 5.2),
      new THREE.MeshStandardMaterial({ map: ewTex, roughness: 0.85 })
    );
    ewRoad.rotation.x = -Math.PI / 2;
    ewRoad.position.set(0, 0.185, 0);
    ewRoad.receiveShadow = true;
    group.add(ewRoad);
  }

  // Instanced swaying anime 3D grass tufts (single draw call for iPhone Safari 60fps!)
  if (region.biome === 'forest' || region.biome === 'autumn') {
    const grassCount = isCity ? 680 : 460;
    const tuftGeo = new THREE.ConeGeometry(0.18, 0.78, 3);
    tuftGeo.translate(0, 0.36, 0);
    const grassColor = region.biome === 'autumn' ? 0xefb948 : 0x76d156;
    const grassMat = new THREE.MeshStandardMaterial({
      color: grassColor,
      roughness: 0.85,
      emissive: region.biome === 'autumn' ? 0x3b2600 : 0x183810,
      emissiveIntensity: 0.14,
    });
    const inst = new THREE.InstancedMesh(tuftGeo, grassMat, grassCount);
    inst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const minGrassR = isCity ? 38 : 17;
    let placed = 0;
    for (let i = 0; i < grassCount * 3 && placed < grassCount; i++) {
      const gx = (Math.sin(i * 12.9898) * 43758.5453 % 1) * (region.size - 28);
      const gz = (Math.cos(i * 78.233) * 24634.6345 % 1) * (region.size - 28);
      const dV = Math.hypot(gx - region.villageCenter[0], gz - region.villageCenter[1]);
      const dB = Math.hypot(gx - region.bossArena[0], gz - region.bossArena[1]);
      if (dV < minGrassR || dB < 16 || (Math.abs(gx) < 5 && gz < 44 && gz > region.bossArena[1])) continue;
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
