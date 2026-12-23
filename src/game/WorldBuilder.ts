import * as THREE from 'three';
import type { ChestSpawn, NPCDef, RegionDef } from '../types/game';
import { AssetManager } from './AssetManager';
import { EntityController } from './EntityController';
import { createAnimeWaterMaterial, createCobbleTexture, createContactAOTexture } from './ProceduralTextures';
import { createTerrainMesh, getTerrainHeight } from './Terrain';

export interface BuiltNPC {
  def: NPCDef;
  root: THREE.Group;
  controller: EntityController;
  marker: THREE.Mesh;
}

export interface BuiltChest {
  def: ChestSpawn;
  root: THREE.Group;
  glow: THREE.Mesh;
  opened: boolean;
}

export interface BuiltPortal {
  x: number;
  z: number;
  target: RegionDef['id'];
  label: string;
  root: THREE.Group;
  ring: THREE.Mesh;
}

export interface BuiltWildlife {
  root: THREE.Group;
  controller: EntityController;
  x: number;
  z: number;
  yaw: number;
  radius: number;
  speed: number;
  habitat: 'vegetation' | 'shore';
  state: 'idle' | 'walk' | 'drink' | 'flee';
  homeX: number;
  homeZ: number;
  targetX: number;
  targetZ: number;
  drinkYaw: number;
  waitTimer: number;
  fleeTimer: number;
}

export interface ObstacleCollider {
  x: number;
  z: number;
  /** Circle radius (used when hw/hd are omitted). */
  r: number;
  /** Optional oriented box half-width (local X) for accurate wall/building/stall collision. */
  hw?: number;
  /** Optional oriented box half-depth (local Z). */
  hd?: number;
  /** Optional Y rotation in radians for oriented box colliders. */
  rotY?: number;
}

/**
 * Resolves a circle entity against both circular and oriented-box (OBB) colliders.
 * Runs 2 passes so corners between adjacent walls/buildings never push entities through.
 */
export function resolveObstacleColliders(
  x: number,
  z: number,
  entityR: number,
  colliders: ObstacleCollider[]
): { x: number; z: number } {
  let px = x;
  let pz = z;
  for (let pass = 0; pass < 2; pass++) {
    for (const c of colliders) {
      if (c.hw !== undefined && c.hd !== undefined) {
        const dx = px - c.x;
        const dz = pz - c.z;
        const rot = c.rotY ?? 0;
        const cos = Math.cos(rot);
        const sin = Math.sin(rot);
        // World -> box local (inverse rotation by -rotY)
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        const clx = Math.max(-c.hw, Math.min(c.hw, lx));
        const clz = Math.max(-c.hd, Math.min(c.hd, lz));
        const ex = lx - clx;
        const ez = lz - clz;
        const d = Math.hypot(ex, ez);
        if (d < entityR) {
          let nlx = lx;
          let nlz = lz;
          if (d > 0.0001) {
            nlx = clx + (ex / d) * entityR;
            nlz = clz + (ez / d) * entityR;
          } else {
            const penX = c.hw - Math.abs(lx);
            const penZ = c.hd - Math.abs(lz);
            if (penX < penZ) {
              nlx = (lx >= 0 ? 1 : -1) * (c.hw + entityR);
            } else {
              nlz = (lz >= 0 ? 1 : -1) * (c.hd + entityR);
            }
          }
          // Box local -> world (forward rotation by +rotY)
          px = c.x + nlx * cos + nlz * sin;
          pz = c.z - nlx * sin + nlz * cos;
        }
      } else {
        const dx = px - c.x;
        const dz = pz - c.z;
        const d = Math.hypot(dx, dz);
        const minR = c.r + entityR;
        if (d < minR) {
          if (d > 0.0001) {
            px = c.x + (dx / d) * minR;
            pz = c.z + (dz / d) * minR;
          } else {
            px = c.x + minR;
          }
        }
      }
    }
  }
  return { x: px, z: pz };
}

/**
 * Samples the 9-point rotated footprint of a structure (center, mid-edges, corners)
 * against terrain height and water level (including GLSL wave crest margin).
 * If any corner dips below safeWaterY, searches radially for the nearest dry firm spot
 * and returns the exact ground elevation so the mesh base never clips into the water mesh
 * or floats in mid-air.
 */
export function findFirmStructureSpot(
  region: RegionDef,
  x: number,
  z: number,
  halfW: number,
  halfD: number,
  rotY: number,
  waterMargin = 0.28
): { x: number; z: number; baseY: number; minY: number; maxY: number; relocated: boolean } {
  const safeWaterY = region.waterLevel + waterMargin;
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const sampleFootprint = (cx: number, cz: number) => {
    let minY = Infinity;
    let maxY = -Infinity;
    for (const sx of [-1, 0, 1]) {
      for (const sz of [-1, 0, 1]) {
        const lx = sx * halfW;
        const lz = sz * halfD;
        const wx = cx + lx * cos + lz * sin;
        const wz = cz - lx * sin + lz * cos;
        const h = getTerrainHeight(region, wx, wz);
        if (h < minY) minY = h;
        if (h > maxY) maxY = h;
      }
    }
    return { minY, maxY, centerY: getTerrainHeight(region, cx, cz) };
  };

  const initial = sampleFootprint(x, z);
  if (initial.minY >= safeWaterY) {
    return { x, z, baseY: initial.minY, minY: initial.minY, maxY: initial.maxY, relocated: false };
  }

  let bestX = x;
  let bestZ = z;
  let bestMinY = initial.minY;
  let bestMaxY = initial.maxY;

  for (let radius = 1.5; radius <= 24.0; radius += 1.5) {
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const cx = x + Math.cos(ang) * radius;
      const cz = z + Math.sin(ang) * radius;
      // Avoid sliding onto the main paved avenue during shoreline relocation
      if (cz > -22 && cz < 44 && Math.abs(cx) < 5.5 + halfW * 0.5) continue;
      const s = sampleFootprint(cx, cz);
      if (s.minY >= safeWaterY) {
        return { x: cx, z: cz, baseY: s.minY, minY: s.minY, maxY: s.maxY, relocated: true };
      }
      if (s.minY > bestMinY) {
        bestMinY = s.minY;
        bestMaxY = s.maxY;
        bestX = cx;
        bestZ = cz;
      }
    }
  }

  return {
    x: bestX,
    z: bestZ,
    baseY: Math.max(bestMinY, safeWaterY),
    minY: bestMinY,
    maxY: bestMaxY,
    relocated: bestX !== x || bestZ !== z,
  };
}

export interface BuiltWorld {
  group: THREE.Group;
  npcs: BuiltNPC[];
  chests: BuiltChest[];
  portals: BuiltPortal[];
  wildlife: BuiltWildlife[];
  colliders: ObstacleCollider[];
  bonfireLights: THREE.PointLight[];
  animatedWaterMats: THREE.ShaderMaterial[];
  spinObjects: THREE.Object3D[];
}

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Builds a grand Mondstadt-style marble town fountain with animated shimmering water */
function buildGrandFountain(animatedWaterMats: THREE.ShaderMaterial[], spinObjects: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe6e1d6, roughness: 0.65, metalness: 0.05 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xbfb7a4, roughness: 0.72 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.55, 0.55, 24), trimMat);
  base.position.y = 0.275;
  base.receiveShadow = true;
  base.castShadow = true;
  g.add(base);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(3.05, 0.28, 10, 28), stoneMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.72;
  rim.castShadow = true;
  g.add(rim);

  const waterMat = createAnimeWaterMaterial(0x45c8f5, false);
  animatedWaterMats.push(waterMat);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(2.9, 28), waterMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.65;
  g.add(pool);

  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 2.2, 16), stoneMat);
  pillar.position.y = 1.5;
  pillar.castShadow = true;
  g.add(pillar);

  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 0.55, 0.4, 20), trimMat);
  bowl.position.y = 2.45;
  bowl.castShadow = true;
  g.add(bowl);

  const topWater = new THREE.Mesh(new THREE.CircleGeometry(1.22, 20), waterMat);
  topWater.rotation.x = -Math.PI / 2;
  topWater.position.y = 2.67;
  g.add(topWater);

  // Shimmering water spout arcs
  const spoutGroup = new THREE.Group();
  spoutGroup.position.y = 2.7;
  const jetMat = new THREE.MeshBasicMaterial({ color: 0xbaf2ff, transparent: true, opacity: 0.75 });
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const arc = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.06, 6, 16, Math.PI * 0.65), jetMat);
    arc.position.set(Math.cos(ang) * 0.9, -0.35, Math.sin(ang) * 0.9);
    arc.rotation.y = -ang;
    spoutGroup.add(arc);
  }
  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.15, 10), jetMat);
  crown.position.y = 0.55;
  spoutGroup.add(crown);
  g.add(spoutGroup);
  spinObjects.push(spoutGroup);

  return g;
}

/** Builds an explorable sunlit Guild Hall / Tavern courtyard interior that players can walk right inside */
function buildExplorableHall(cobbleTex: THREE.CanvasTexture): THREE.Group {
  const g = new THREE.Group();
  const floorMat = new THREE.MeshStandardMaterial({ map: cobbleTex, roughness: 0.78 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xefe6d5, roughness: 0.8 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4b32, roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b7c82, roughness: 0.7 }); // Mondstadt teal mansion roof!

  // Stone floor (open entry!)
  const floor = new THREE.Mesh(new THREE.BoxGeometry(9, 0.25, 8), floorMat);
  floor.position.y = 0.12;
  floor.receiveShadow = true;
  g.add(floor);

  // Corner timber columns (walkable inside!)
  const cols: [number, number][] = [[-4.1, -3.6], [4.1, -3.6], [-4.1, 3.6], [4.1, 3.6]];
  for (const [cx, cz] of cols) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 4.8, 10), woodMat);
    col.position.set(cx, 2.4, cz);
    col.castShadow = true;
    col.receiveShadow = true;
    g.add(col);
  }

  // Back wall + arched stained-glass window frame (front & sides remain open to walk inside!)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(9, 4.6, 0.45), wallMat);
  backWall.position.set(0, 2.3, -3.8);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  g.add(backWall);

  const windowGlow = new THREE.Mesh(
    new THREE.CircleGeometry(1.15, 20),
    new THREE.MeshBasicMaterial({ color: 0x99e6ff })
  );
  windowGlow.position.set(0, 2.9, -3.55);
  g.add(windowGlow);

  // Pitched teal Mondstadt roof
  const roof = new THREE.Mesh(new THREE.ConeGeometry(7.2, 3.2, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 6.2;
  roof.castShadow = true;
  g.add(roof);

  // Wooden counter inside
  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.0, 0.9), woodMat);
  counter.position.set(0, 0.65, -2.0);
  counter.castShadow = true;
  g.add(counter);

  // Warm interior chandelier glow
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xffe4a1 })
  );
  bulb.position.set(0, 3.9, 0);
  g.add(bulb);

  const light = new THREE.PointLight(0xffd280, 2.4, 16);
  light.position.set(0, 3.5, 0);
  g.add(light);

  return g;
}

/** Elegant Mondstadt streetlamp with warm glowing globe & heraldic banner */
function buildStreetLamp(bannerColor = 0x2f7ec9): THREE.Group {
  const g = new THREE.Group();
  const iron = new THREE.MeshStandardMaterial({ color: 0x384152, roughness: 0.5, metalness: 0.65 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 4.4, 8), iron);
  pole.position.y = 2.2;
  pole.castShadow = true;
  g.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.08), iron);
  arm.position.set(0.42, 4.0, 0);
  g.add(arm);

  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff0b3 })
  );
  globe.position.set(0.85, 3.76, 0);
  g.add(globe);

  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(0.58, 1.55),
    new THREE.MeshStandardMaterial({ color: bannerColor, side: THREE.DoubleSide, roughness: 0.8 })
  );
  banner.position.set(0.32, 2.65, 0);
  g.add(banner);
  return g;
}

export class WorldBuilder {
  private assets: AssetManager;
  constructor(assets: AssetManager) {
    this.assets = assets;
  }

  public async buildRegion(
    region: RegionDef,
    openedChests: Set<string>,
    onProgress?: (pct: number, label: string) => void
  ): Promise<BuiltWorld> {
    const group = new THREE.Group();
    const colliders: ObstacleCollider[] = [];
    const npcs: BuiltNPC[] = [];
    const chests: BuiltChest[] = [];
    const portals: BuiltPortal[] = [];
    const wildlife: BuiltWildlife[] = [];
    const bonfireLights: THREE.PointLight[] = [];
    const animatedWaterMats: THREE.ShaderMaterial[] = [];
    const spinObjects: THREE.Object3D[] = [];

    onProgress?.(18, `Moldando relevo de ${region.name}...`);
    const terrainGroup = createTerrainMesh(region);
    terrainGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && obj.name === 'region_water') {
        const m = (obj as THREE.Mesh).material;
        if (m instanceof THREE.ShaderMaterial) animatedWaterMats.push(m);
      }
    });
    group.add(terrainGroup);

    const cobbleTex = createCobbleTexture(
      region.biome === 'citadel' ? '#8c93b5' : '#e0cfa8',
      region.biome === 'citadel' ? '#565b78' : '#a89670'
    );

    const aoTex = createContactAOTexture();
    const aoGeo = new THREE.PlaneGeometry(2, 2);
    aoGeo.rotateX(-Math.PI / 2);
    const makeContactAO = (scaleX: number, scaleZ = scaleX, opacity = 0.62): THREE.Mesh => {
      const m = new THREE.Mesh(
        aoGeo,
        new THREE.MeshBasicMaterial({
          map: aoTex,
          transparent: true,
          opacity,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        })
      );
      m.scale.set(scaleX, 1, scaleZ);
      m.position.y = 0.04;
      m.renderOrder = 1;
      return m;
    };

    const place = async (
      url: string,
      x: number,
      z: number,
      opts: { scale?: number; targetHeight?: number; rotY?: number; colliderR?: number; autoBox?: boolean | number; tint?: number; useToon?: boolean; yOffset?: number; emissive?: number; emissiveIntensity?: number } = {}
    ): Promise<THREE.Group | null> => {
      try {
        const inst = await this.assets.instantiate(url, {
          scale: opts.scale,
          targetHeight: opts.targetHeight,
          tint: opts.tint,
          useToon: opts.useToon,
          castShadow: true,
          receiveShadow: true,
          emissive: opts.emissive,
          emissiveIntensity: opts.emissiveIntensity,
        });
        const rotY = opts.rotY ?? 0;
        inst.root.position.set(0, 0, 0);
        inst.root.rotation.y = 0;
        inst.root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(inst.root);
        const sz = new THREE.Vector3();
        const ctr = new THREE.Vector3();
        box.getSize(sz);
        box.getCenter(ctr);
        const localMinY = Number.isFinite(box.min.y) ? box.min.y : 0;

        const isStructure = /watchtower|tower_|bell_tower|market_|house_|inn\.glb|blacksmith|mill\.glb|gazebo|well\.glb/.test(url);
        let px = x;
        let pz = z;
        let baseY = getTerrainHeight(region, x, z);

        if (isStructure && opts.yOffset === undefined) {
          const halfW = Math.max(0.4, sz.x * 0.5);
          const halfD = Math.max(0.4, sz.z * 0.5);
          const spot = findFirmStructureSpot(region, x, z, halfW, halfD, rotY, 0.28);
          px = spot.x;
          pz = spot.z;
          // Seat the exact bottom of the model flush on firm soil without dipping into water or floating
          baseY = spot.baseY - localMinY;
        } else {
          baseY += opts.yOffset ?? 0;
        }

        inst.root.position.set(px, baseY, pz);
        inst.root.updateMatrixWorld(true);

        if (opts.autoBox) {
          const shrink = typeof opts.autoBox === 'number' ? opts.autoBox : 0.88;
          const hw = Math.max(0.35, sz.x * 0.5 * shrink);
          const hd = Math.max(0.35, sz.z * 0.5 * shrink);
          const dxLocal = ctr.x;
          const dzLocal = ctr.z;
          const cos = Math.cos(rotY);
          const sin = Math.sin(rotY);
          colliders.push({
            x: px + dxLocal * cos + dzLocal * sin,
            z: pz - dxLocal * sin + dzLocal * cos,
            r: Math.max(hw, hd),
            hw,
            hd,
            rotY,
          });
          const ao = makeContactAO(sz.x * 0.68, sz.z * 0.68, 0.7);
          ao.position.set(dxLocal, localMinY + 0.05, dzLocal);
          inst.root.add(ao);
        } else if (opts.colliderR && opts.colliderR > 0) {
          colliders.push({ x: px, z: pz, r: opts.colliderR });
          const isTree = url.includes('tree_');
          const ao = makeContactAO(
            isTree ? opts.colliderR * 3.8 : opts.colliderR * 1.45,
            isTree ? opts.colliderR * 3.8 : opts.colliderR * 1.45,
            isTree ? 0.58 : 0.62
          );
          ao.position.y = localMinY + 0.04;
          inst.root.add(ao);
        }
        inst.root.rotation.y = rotY;
        group.add(inst.root);
        return inst.root;
      } catch {
        return null;
      }
    };

    const addCampfireLight = (x: number, z: number, color = 0xff9436) => {
      const y = getTerrainHeight(region, x, z) + 1.4;
      const pl = new THREE.PointLight(color, 2.2, 20);
      pl.position.set(x, y, z);
      group.add(pl);
      bonfireLights.push(pl);
      // Subtle HDR flame core so village bonfires/shrine flames gently bloom!
      const isWarm = color === 0xff9436 || color === 0xffaa44 || color === 0xff9f45 || color === 0xff6e2b || color === 0xff471a;
      if (isWarm) {
        const flameOrb = new THREE.Mesh(
          new THREE.SphereGeometry(0.28, 10, 10),
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(color).multiplyScalar(2.4),
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
          })
        );
        flameOrb.position.set(x, getTerrainHeight(region, x, z) + 0.65, z);
        group.add(flameOrb);
      }
    };

    onProgress?.(35, 'Ergendo cidades, moinhos, torres e mercados...');

    // ==================== BIOME ARCHITECTURE (Mondstadt-style!) ====================
    if (region.biome === 'forest') {
      // Grand central marble fountain (signature Mondstadt plaza centerpiece!)
      const fountain = buildGrandFountain(animatedWaterMats, spinObjects);
      fountain.position.set(0, getTerrainHeight(region, 0, 1.2) + 0.14, 1.2);
      fountain.add(makeContactAO(4.1, 4.1, 0.65));
      group.add(fountain);
      colliders.push({ x: 0, z: 1.2, r: 3.3 });

      // Explorable open-archway Guild Hall / Tavern courtyard on the east edge of the plaza!
      // Front stays wide open along -X so the player can walk right inside, while walls/counter/columns block.
      const hall = buildExplorableHall(cobbleTex);
      const hallX = 22.5;
      const hallZ = -0.5;
      hall.position.set(hallX, getTerrainHeight(region, hallX, hallZ), hallZ);
      hall.rotation.y = -Math.PI / 2;
      group.add(hall);
      colliders.push(
        { x: hallX + 3.8, z: hallZ, r: 4.5, hw: 0.35, hd: 4.55 }, // back wall
        { x: hallX + 2.0, z: hallZ, r: 1.8, hw: 0.55, hd: 1.8 },  // wooden counter
        { x: hallX - 3.6, z: hallZ - 4.1, r: 0.45 },              // front-north column
        { x: hallX - 3.6, z: hallZ + 4.1, r: 0.45 },              // front-south column
        { x: hallX + 3.6, z: hallZ - 4.1, r: 0.45 },              // back-north column
        { x: hallX + 3.6, z: hallZ + 4.1, r: 0.45 }               // back-south column
      );

      // Heraldic Mondstadt streetlamps lining the N-S avenue and E-W street (all with active colliders)
      const lampSpots: [number, number, number][] = [
        [-5.2, -9, 0x2f7ec9], [5.2, -9, 0x2f7ec9],
        [-5.2, -18, 0xd95745], [5.2, -18, 0xd95745],
        [-5.2, -30, 0x2f7ec9], [5.2, -30, 0x2f7ec9],
        [-5.2, -46, 0xd95745], [5.2, -46, 0xd95745],
        [-5.2, 14, 0x2f7ec9], [5.2, 14, 0x2f7ec9],
        [-5.2, 28, 0xd95745], [5.2, 28, 0xd95745],
        [-16, -4.5, 0x2f7ec9], [16, -4.5, 0x2f7ec9],
        [-28, -4.5, 0xd95745], [28, -4.5, 0xd95745],
      ];
      for (const [lx, lz, bc] of lampSpots) {
        const lamp = buildStreetLamp(bc);
        lamp.position.set(lx, getTerrainHeight(region, lx, lz), lz);
        group.add(lamp);
        colliders.push({ x: lx, z: lz, r: 0.42 });
      }

      // Gatehouse pillar colliders at z = -22 leaving the central archway freely walkable
      colliders.push(
        { x: -3.2, z: -22, r: 1.0, hw: 0.65, hd: 1.0 },
        { x: 3.2, z: -22, r: 1.0, hw: 0.65, hd: 1.0 }
      );

      // Continuous northern curtain wall segments (west & east wings) seamlessly meeting corner towers
      const wallPositions = [-5.9, -10.6, -15.3, -20.0, -24.7, -29.4, 5.9, 10.6, 15.3, 20.0, 24.7, 29.4];

      await Promise.all([
        // --- Houses & Civic Buildings (12 total, all with exact autoBox colliders) ---
        place('/models/world/inn.glb', -24.5, -9.5, { targetHeight: 9.2, rotY: 1.25, autoBox: 0.88, tint: 0xffe4d6 }),
        place('/models/world/blacksmith.glb', -19.5, 11.5, { targetHeight: 6.8, rotY: 1.45, autoBox: 0.88 }),
        place('/models/world/house_1.glb', 20.5, -13.5, { targetHeight: 8.2, rotY: -0.55, autoBox: 0.88, tint: 0xffe8dc }),
        place('/models/world/house_2.glb', 21.5, 11.5, { targetHeight: 7.8, rotY: -1.65, autoBox: 0.88, tint: 0xf7e1d0 }),
        place('/models/world/house_3.glb', -24.5, 22.0, { targetHeight: 7.8, rotY: 1.1, autoBox: 0.88, tint: 0xf5e9d6 }),
        place('/models/world/house_1.glb', 24.5, 22.0, { targetHeight: 8.2, rotY: -1.1, autoBox: 0.88, tint: 0xffe3d4 }),
        place('/models/world/house_2.glb', -32.5, 8.5, { targetHeight: 7.8, rotY: 1.55, autoBox: 0.88, tint: 0xf2dfd0 }),
        place('/models/world/house_3.glb', 33.5, 8.5, { targetHeight: 7.8, rotY: -1.55, autoBox: 0.88, tint: 0xe6f0ec }),
        place('/models/world/house_1.glb', -34.5, -11.5, { targetHeight: 8.2, rotY: 0.4, autoBox: 0.88, tint: 0xfce6d2 }),
        place('/models/world/house_2.glb', 31.5, -11.5, { targetHeight: 7.8, rotY: -0.4, autoBox: 0.88, tint: 0xf5e1d8 }),
        place('/models/world/house_3.glb', -22.0, -30.5, { targetHeight: 7.8, rotY: 0.35, autoBox: 0.88, tint: 0xefe3d4 }),
        place('/models/world/house_1.glb', 22.0, -30.5, { targetHeight: 8.2, rotY: -0.35, autoBox: 0.88, tint: 0xe8f0ec }),

        // --- Windmill & Towers (9 total, all with active colliders) ---
        place('/models/world/mill.glb', -12.0, -14.0, { targetHeight: 13.5, rotY: 0.45, autoBox: 0.86 }),
        place('/models/world/bell_tower.glb', -9.5, -26.5, { targetHeight: 14.5, rotY: 0.1, autoBox: 0.9, tint: 0xdff0ee }),
        place('/models/world/tower_large.glb', 9.5, -26.5, { targetHeight: 15.0, rotY: -0.1, autoBox: 0.92, tint: 0xe3e9f2 }),
        place('/models/world/tower_pointy.glb', -33.0, -22.0, { targetHeight: 15.5, rotY: 0, autoBox: 0.92, tint: 0xdce7ef }),
        place('/models/world/tower_pointy.glb', 33.0, -22.0, { targetHeight: 15.5, rotY: 0, autoBox: 0.92, tint: 0xdce7ef }),
        place('/models/world/watchtower.glb', -18.5, 27.5, { targetHeight: 10.5, rotY: 0.3, autoBox: 0.92 }),
        place('/models/world/watchtower.glb', 18.5, 27.5, { targetHeight: 10.5, rotY: -0.3, autoBox: 0.92 }),
        place('/models/world/watchtower.glb', -30.0, -28.5, { targetHeight: 10.5, rotY: 0.2, autoBox: 0.92 }),
        place('/models/world/watchtower.glb', 30.0, -28.5, { targetHeight: 10.5, rotY: -0.2, autoBox: 0.92 }),

        // --- North City Wall & Gatehouse ---
        place('/models/world/wall_entrance.glb', 0, -22, { targetHeight: 10.8, tint: 0xe6dfd0 }),
        ...wallPositions.map((wx) =>
          place('/models/world/wall_bricks.glb', wx, -22, { targetHeight: 7.4, tint: 0xe6dfd0, autoBox: 0.98 })
        ),

        // --- Market Stalls (8 total, plaza + dry southern market promenade) ---
        place('/models/world/market_1.glb', -9.5, -8.5, { targetHeight: 3.4, rotY: 0.85, autoBox: 0.94 }),
        place('/models/world/market_2.glb', 9.5, -8.5, { targetHeight: 3.4, rotY: -0.85, autoBox: 0.94 }),
        place('/models/world/market_1.glb', -9.5, 6.0, { targetHeight: 3.4, rotY: 2.2, autoBox: 0.94 }),
        place('/models/world/market_2.glb', 10.5, 7.5, { targetHeight: 3.4, rotY: -2.1, autoBox: 0.94 }),
        place('/models/world/market_1.glb', -11.2, 19.5, { targetHeight: 3.4, rotY: 1.55, autoBox: 0.94 }),
        place('/models/world/market_2.glb', 11.2, 19.5, { targetHeight: 3.4, rotY: -1.55, autoBox: 0.94 }),
        place('/models/world/market_1.glb', -11.2, 26.5, { targetHeight: 3.4, rotY: 1.45, autoBox: 0.94 }),
        place('/models/world/market_2.glb', 11.2, 26.5, { targetHeight: 3.4, rotY: -1.45, autoBox: 0.94 }),

        // --- Village Props (all with active colliders) ---
        place('/models/world/gazebo.glb', 15.5, 15.5, { targetHeight: 5.2, rotY: 0, autoBox: 0.9 }),
        place('/models/world/well.glb', -14.5, 16.5, { targetHeight: 2.8, rotY: 0.4, colliderR: 1.25 }),
        place('/models/world/bonfire.glb', 6.5, 4.5, { targetHeight: 1.15, colliderR: 0.85 }),
        place('/models/world/cart.glb', 6.5, -14.5, { targetHeight: 2.0, rotY: 0.5, autoBox: 0.94 }),
        place('/models/world/cart.glb', -7.2, 26.0, { targetHeight: 2.0, rotY: -0.4, autoBox: 0.94 }),
        place('/models/world/barrel.glb', -16.0, 7.5, { targetHeight: 1.1, colliderR: 0.55 }),
        place('/models/world/barrel.glb', -15.2, 7.1, { targetHeight: 1.0, colliderR: 0.5 }),
        place('/models/world/crate.glb', 15.5, -12.5, { targetHeight: 1.05, rotY: 0.3, autoBox: 0.98 }),
        place('/models/world/crate.glb', 14.5, -12.0, { targetHeight: 0.95, rotY: -0.2, autoBox: 0.98 }),
        place('/models/world/barrel.glb', -19.2, -5.0, { targetHeight: 1.1, colliderR: 0.55 }),
        place('/models/world/crate.glb', -14.2, 24.5, { targetHeight: 1.05, rotY: 0.5, autoBox: 0.98 }),
        place('/models/world/barrel.glb', 14.2, 24.5, { targetHeight: 1.1, colliderR: 0.55 }),

        // --- Southern Bridge (aligned with shifted riverZ = 40) & Northern Boss Shrine ---
        place('/models/world/bridge.glb', 0, 40, { scale: 2.5, rotY: 0, yOffset: -0.5 }),
        place('/models/world/arch.glb', 0, -80, { targetHeight: 7.4, rotY: 0, tint: 0xded7c8 }),
        place('/models/world/column.glb', -11, -88, { targetHeight: 6.5, colliderR: 0.95 }),
        place('/models/world/column.glb', 11, -88, { targetHeight: 6.5, colliderR: 0.95 }),
        place('/models/world/column.glb', -14, -98, { targetHeight: 6.5, colliderR: 0.95 }),
        place('/models/world/column.glb', 14, -98, { targetHeight: 6.5, colliderR: 0.95 }),
        place('/models/world/torch.glb', -5, -80, { targetHeight: 2.4 }),
        place('/models/world/torch.glb', 5, -80, { targetHeight: 2.4 }),
        place('/models/world/torch.glb', -7, -92, { targetHeight: 2.4 }),
        place('/models/world/torch.glb', 7, -92, { targetHeight: 2.4 }),
      ]);
      addCampfireLight(6.5, 4.5);
      addCampfireLight(0, -80, 0x66f0a5);
    } else if (region.biome === 'autumn') {
      const fountain = buildGrandFountain(animatedWaterMats, spinObjects);
      fountain.position.set(0, getTerrainHeight(region, 0, 1.2) + 0.14, 1.2);
      group.add(fountain);
      colliders.push({ x: 0, z: 1.2, r: 3.1 });

      await Promise.all([
        place('/models/world/mill.glb', -17, -10, { targetHeight: 12.5, rotY: 0.4, colliderR: 4.3 }),
        place('/models/world/house_3.glb', 16, -9, { targetHeight: 7.5, rotY: -0.5, colliderR: 3.8 }),
        place('/models/world/house_2.glb', -15, 8, { targetHeight: 7.4, rotY: 1.2, colliderR: 3.8 }),
        place('/models/world/market_1.glb', -8.5, -4, { targetHeight: 3.4, rotY: 1.1, colliderR: 1.6 }),
        place('/models/world/bonfire.glb', 5.5, 4.5, { targetHeight: 1.15, colliderR: 0.7 }),
        place('/models/world/bridge.glb', 0, 22, { scale: 2.4, yOffset: -0.5 }),
        place('/models/world/arch.glb', 0, -53, { targetHeight: 7.4 }),
        place('/models/world/column.glb', -13, -64, { targetHeight: 6.5, colliderR: 1.0 }),
        place('/models/world/column.glb', 13, -64, { targetHeight: 6.5, colliderR: 1.0 }),
        place('/models/world/column.glb', -10, -76, { targetHeight: 6.0, colliderR: 1.0 }),
        place('/models/world/column.glb', 10, -76, { targetHeight: 6.0, colliderR: 1.0 }),
      ]);
      addCampfireLight(5.5, 4.5, 0xffaa44);
    } else if (region.biome === 'snow') {
      await Promise.all([
        place('/models/world/bonfire.glb', 0, 2.5, { targetHeight: 1.25, colliderR: 0.8 }),
        place('/models/world/house_1.glb', -15, -8, { targetHeight: 7.4, rotY: 0.5, tint: 0xdceeff, colliderR: 3.8 }),
        place('/models/world/house_3.glb', 15, -8, { targetHeight: 7.4, rotY: -0.5, tint: 0xdceeff, colliderR: 3.8 }),
        place('/models/world/watchtower.glb', -11, -17, { targetHeight: 9.8, tint: 0xd8ebff, colliderR: 2.3 }),
        place('/models/world/watchtower.glb', 11, -17, { targetHeight: 9.8, tint: 0xd8ebff, colliderR: 2.3 }),
        place('/models/world/market_2.glb', 9.5, 4, { targetHeight: 3.4, rotY: -1.1, colliderR: 1.6 }),
        place('/models/world/crystal_1.glb', -12, -62, { targetHeight: 5.5, emissive: 0x3baee0, emissiveIntensity: 0.6, colliderR: 1.2 }),
        place('/models/world/crystal_2.glb', 12, -62, { targetHeight: 5.2, emissive: 0x3baee0, emissiveIntensity: 0.6, colliderR: 1.2 }),
        place('/models/world/crystal_4.glb', -10, -76, { targetHeight: 4.8, emissive: 0x62d4ff, emissiveIntensity: 0.65, colliderR: 1.2 }),
        place('/models/world/crystal_4.glb', 10, -76, { targetHeight: 4.8, emissive: 0x62d4ff, emissiveIntensity: 0.65, colliderR: 1.2 }),
      ]);
      addCampfireLight(0, 2.5, 0xff9f45);
      addCampfireLight(0, -68, 0x7ad7f0);
    } else if (region.biome === 'desert') {
      await Promise.all([
        place('/models/world/well.glb', 0, 2, { targetHeight: 2.8, tint: 0xedd1a6, colliderR: 1.4 }),
        place('/models/world/market_1.glb', -9.5, -3, { targetHeight: 3.4, rotY: 1.0, colliderR: 1.6 }),
        place('/models/world/market_2.glb', 9.5, 3, { targetHeight: 3.4, rotY: -1.2, colliderR: 1.6 }),
        place('/models/world/tower_large.glb', -17, -13, { targetHeight: 11.8, tint: 0xd9a773, colliderR: 3.4 }),
        place('/models/world/tower_large.glb', 17, -13, { targetHeight: 11.8, tint: 0xd9a773, colliderR: 3.4 }),
        place('/models/world/bonfire.glb', 5, 6, { targetHeight: 1.2, colliderR: 0.7 }),
        place('/models/world/arch.glb', 0, -54, { targetHeight: 7.4, tint: 0x994a36 }),
        place('/models/world/crystal_2.glb', -13, -64, { targetHeight: 5.5, tint: 0xff6229, emissive: 0xff3b0d, emissiveIntensity: 0.75, colliderR: 1.2 }),
        place('/models/world/crystal_2.glb', 13, -64, { targetHeight: 5.5, tint: 0xff6229, emissive: 0xff3b0d, emissiveIntensity: 0.75, colliderR: 1.2 }),
      ]);
      addCampfireLight(5, 6, 0xff6e2b);
      addCampfireLight(0, -68, 0xff471a);
    } else {
      await Promise.all([
        place('/models/world/wall_entrance.glb', 0, -10, { targetHeight: 8.8, tint: 0x868cb0 }),
        place('/models/world/wall_bricks.glb', -14, -10, { targetHeight: 7.8, tint: 0x7980a3, colliderR: 4 }),
        place('/models/world/wall_bricks.glb', 14, -10, { targetHeight: 7.8, tint: 0x7980a3, colliderR: 4 }),
        place('/models/world/tower_pointy.glb', -22, -10, { targetHeight: 15.0, tint: 0x848ab3, colliderR: 3.4 }),
        place('/models/world/tower_pointy.glb', 22, -10, { targetHeight: 15.0, tint: 0x848ab3, colliderR: 3.4 }),
        place('/models/world/tower_pointy.glb', -22, -62, { targetHeight: 16.0, tint: 0x70769c, colliderR: 3.6 }),
        place('/models/world/tower_pointy.glb', 22, -62, { targetHeight: 16.0, tint: 0x70769c, colliderR: 3.6 }),
        place('/models/world/tower_large.glb', 0, -86, { targetHeight: 19.0, tint: 0x62688f, colliderR: 4.5 }),
        place('/models/world/banner.glb', -5, -8, { targetHeight: 4.2, tint: 0xb58df5 }),
        place('/models/world/banner.glb', 5, -8, { targetHeight: 4.2, tint: 0xb58df5 }),
        place('/models/world/torch.glb', -6, -24, { targetHeight: 2.8 }),
        place('/models/world/torch.glb', 6, -24, { targetHeight: 2.8 }),
        place('/models/world/torch.glb', -6, -42, { targetHeight: 2.8 }),
        place('/models/world/torch.glb', 6, -42, { targetHeight: 2.8 }),
        place('/models/world/crystal_1.glb', -14, -68, { targetHeight: 6.2, tint: 0xc084fc, emissive: 0x9b66f2, emissiveIntensity: 0.9, colliderR: 1.2 }),
        place('/models/world/crystal_1.glb', 14, -68, { targetHeight: 6.2, tint: 0xc084fc, emissive: 0x9b66f2, emissiveIntensity: 0.9, colliderR: 1.2 }),
        place('/models/world/bridge.glb', 0, 22, { scale: 2.4, tint: 0x7b82a6, yOffset: -0.4 }),
      ]);
      addCampfireLight(-6, -24, 0xc7a6ff);
      addCampfireLight(6, -24, 0xc7a6ff);
      addCampfireLight(0, 6, 0x9ab0ff);
      addCampfireLight(0, -68, 0xc7a6ff);
    }

    onProgress?.(55, 'Semeando florestas exuberantes e tesouros...');

    // ==================== BIOME NATURE SCATTER ====================
    const rng = seeded(region.id.charCodeAt(0) * 9973 + region.id.length * 131);
    const treeUrls: string[] =
      region.biome === 'forest'
        ? ['/models/world/tree_common.glb', '/models/world/tree_pine.glb', '/models/world/tree_willow.glb']
        : region.biome === 'autumn'
          ? ['/models/world/tree_autumn.glb', '/models/world/tree_common.glb']
          : region.biome === 'snow'
            ? ['/models/world/tree_pine_snow.glb']
            : region.biome === 'desert'
              ? ['/models/world/tree_palm.glb', '/models/world/cactus.glb']
              : ['/models/world/tree_dead.glb', '/models/world/column.glb'];

    const rockUrl =
      region.biome === 'snow'
        ? '/models/world/rock_snow.glb'
        : region.biome === 'forest'
          ? '/models/world/rock_moss.glb'
          : '/models/world/rock.glb';

    const natureJobs: Promise<THREE.Group | null>[] = [];
    const isExpandedCity = region.biome === 'forest';
    const treeVillageClear = isExpandedCity ? 44 : 24;
    const rockVillageClear = isExpandedCity ? 42 : 22;
    const propVillageClear = isExpandedCity ? 40 : 16;
    const treeCount = region.biome === 'citadel' ? 26 : region.biome === 'desert' ? 38 : isExpandedCity ? 88 : 58;
    const rockCount = isExpandedCity ? 40 : 24;
    const flowerCount = isExpandedCity ? 56 : 34;

    for (let i = 0; i < treeCount; i++) {
      const x = (rng() - 0.5) * (region.size - 16);
      const z = (rng() - 0.5) * (region.size - 16);
      const dVillage = Math.hypot(x - region.villageCenter[0], z - region.villageCenter[1]);
      const dBoss = Math.hypot(x - region.bossArena[0], z - region.bossArena[1]);
      const onRoad = z < (isExpandedCity ? 46 : 16) && z > region.bossArena[1] - 4 && Math.abs(x) < 8;
      if (dVillage < treeVillageClear || dBoss < 19 || onRoad) continue;
      if (getTerrainHeight(region, x, z) < region.waterLevel + 0.35) continue;
      const url = treeUrls[Math.floor(rng() * treeUrls.length)];
      const scale = 1.25 + rng() * 0.95;
      natureJobs.push(place(url, x, z, { scale, rotY: rng() * Math.PI * 2, colliderR: 0.7 }));
    }

    for (let i = 0; i < rockCount; i++) {
      const x = (rng() - 0.5) * (region.size - 14);
      const z = (rng() - 0.5) * (region.size - 14);
      const dVillage = Math.hypot(x - region.villageCenter[0], z - region.villageCenter[1]);
      const dBoss = Math.hypot(x - region.bossArena[0], z - region.bossArena[1]);
      if (dVillage < rockVillageClear || dBoss < 16) continue;
      const s = 0.9 + rng() * 1.4;
      natureJobs.push(place(rockUrl, x, z, { scale: s, rotY: rng() * Math.PI * 2, colliderR: 0.8 * s }));
    }

    if (region.biome === 'forest' || region.biome === 'autumn') {
      for (let i = 0; i < flowerCount; i++) {
        const x = (rng() - 0.5) * (region.size - 24);
        const z = (rng() - 0.5) * (region.size - 24);
        if (Math.hypot(x, z) < propVillageClear) continue;
        if (getTerrainHeight(region, x, z) < region.waterLevel + 0.3) continue;
        natureJobs.push(place(i % 2 === 0 ? '/models/world/flowers.glb' : '/models/world/bush.glb', x, z, { scale: 0.9 + rng() * 0.5, rotY: rng() * Math.PI * 2 }));
      }
    } else if (region.biome === 'snow') {
      for (let i = 0; i < 18; i++) {
        const x = (rng() - 0.5) * (region.size - 24);
        const z = (rng() - 0.5) * (region.size - 24);
        if (Math.hypot(x, z) < 14) continue;
        natureJobs.push(place('/models/world/bush_snow.glb', x, z, { scale: 0.9 + rng() * 0.5, rotY: rng() * Math.PI * 2 }));
      }
    }

    await Promise.all(natureJobs);

    // ==================== NPCs ====================
    onProgress?.(72, 'Reunindo moradores e guardiões...');
    for (const def of region.npcs) {
      try {
        const inst = await this.assets.instantiate(def.modelUrl, {
          targetHeight: 1.9,
          tint: def.tint ?? 0xffffff,
          useToon: true,
          castShadow: true,
          receiveShadow: true,
        });
        const y = getTerrainHeight(region, def.x, def.z);
        inst.root.position.set(def.x, y, def.z);
        inst.root.rotation.y = def.rotY;
        inst.root.add(makeContactAO(0.95, 0.95, 0.62));
        group.add(inst.root);

        const markerColor = def.questIds?.length ? 0xffd45c : def.shopId ? 0x5ee6a0 : 0x62d4ff;
        const marker = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.28, 0),
          new THREE.MeshBasicMaterial({ color: markerColor })
        );
        marker.position.set(0, 2.55, 0);
        inst.root.add(marker);

        npcs.push({
          def,
          root: inst.root,
          controller: new EntityController(inst.root, inst.model, inst.animations),
          marker,
        });
      } catch {
        // skip
      }
    }

    // ==================== CHESTS ====================
    for (const def of region.chests) {
      const opened = openedChests.has(def.id);
      const url = def.isGold ? '/models/world/chest_gold.glb' : '/models/world/chest.glb';
      const inst = await this.assets.instantiate(url, { targetHeight: 1.05, useToon: false });
      let cx = def.x;
      let cz = def.z;
      let y = getTerrainHeight(region, cx, cz);
      if (y < region.waterLevel + 0.45) {
        cz -= 12;
        y = Math.max(region.waterLevel + 0.5, getTerrainHeight(region, cx, cz));
      }
      inst.root.position.set(cx, y, cz);
      inst.root.add(makeContactAO(1.05, 0.85, 0.65));
      group.add(inst.root);

      const glow = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 10, 10),
        new THREE.MeshBasicMaterial({
          color: def.isGold ? 0xffd45c : 0x62e6ff,
          transparent: true,
          opacity: opened ? 0 : 0.28,
          depthWrite: false,
        })
      );
      glow.position.y = 0.7;
      inst.root.add(glow);

      chests.push({ def: { ...def, x: cx, z: cz }, root: inst.root, glow, opened });
    }

    // ==================== REGION TRAVEL PORTALS ====================
    for (const p of region.portals) {
      const root = new THREE.Group();
      const y = getTerrainHeight(region, p.x, p.z);
      root.position.set(p.x, y, p.z);

      const ringMat = new THREE.MeshBasicMaterial({
        color: p.target === 'eternia' ? 0xb58df5 : p.target === 'ignis' ? 0xff7338 : p.target === 'borealis' ? 0x7ad7f0 : 0x5ee6a0,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.22, 10, 28), ringMat);
      ring.position.y = 2.4;
      root.add(ring);

      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(1.9, 24),
        new THREE.MeshBasicMaterial({
          color: ringMat.color.getHex(),
          transparent: true,
          opacity: 0.3,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
        })
      );
      disc.position.y = 2.4;
      root.add(disc);

      group.add(root);
      portals.push({ x: p.x, z: p.z, target: p.target, label: p.label, root, ring });
    }

    // ==================== WILDLIFE (VEGETATION GROVES + LAKE/RIVER SHORES) ====================
    const spawnAnimal = async (
      modelUrl: string,
      x: number,
      z: number,
      targetHeight: number,
      radius: number,
      habitat: 'vegetation' | 'shore',
      drinkYaw: number,
      tint?: number
    ) => {
      try {
        const res = resolveObstacleColliders(x, z, radius + 0.3, colliders);
        const ax = res.x;
        const az = res.z;
        if (getTerrainHeight(region, ax, az) < region.waterLevel + 0.12) return;
        const inst = await this.assets.instantiate(modelUrl, {
          targetHeight,
          tint: tint ?? 0xffffff,
          useToon: true,
          castShadow: true,
          receiveShadow: true,
        });
        const ay = getTerrainHeight(region, ax, az);
        const initYaw = habitat === 'shore' ? drinkYaw : rng() * Math.PI * 2;
        inst.root.position.set(ax, ay, az);
        inst.root.rotation.y = initYaw;
        inst.root.add(makeContactAO(radius * 1.45, radius * 1.65, 0.56));
        group.add(inst.root);

        wildlife.push({
          root: inst.root,
          controller: new EntityController(inst.root, inst.model, inst.animations),
          x: ax,
          z: az,
          yaw: initYaw,
          radius,
          speed: modelUrl.includes('fox') ? 2.45 : 2.1,
          habitat,
          state: habitat === 'shore' && rng() < 0.55 ? 'drink' : 'idle',
          homeX: ax,
          homeZ: az,
          targetX: ax,
          targetZ: az,
          drinkYaw,
          waitTimer: 1.5 + rng() * 3.5,
          fleeTimer: 0,
        });
      } catch {
        // ignore
      }
    };

    if (region.ambientWildlife) {
      for (const w of region.ambientWildlife) {
        const isStag = w.modelUrl.includes('stag');
        const baseHeight = isStag ? 1.58 : 0.72;
        const baseRadius = isStag ? 0.72 : 0.45;
        for (let i = 0; i < w.count; i++) {
          let x = 0;
          let z = 0;
          let valid = false;
          for (let tries = 0; tries < 36; tries++) {
            const span = Math.max(95, region.size * 0.72);
            x = (rng() - 0.5) * span;
            z = (rng() - 0.5) * span - 10;
            const dVillage = Math.hypot(x - region.villageCenter[0], z - region.villageCenter[1]);
            const dBoss = Math.hypot(x - region.bossArena[0], z - region.bossArena[1]);
            const h = getTerrainHeight(region, x, z);
            if (dVillage >= (isExpandedCity ? 44 : 26) && dBoss >= 22 && h > region.waterLevel + 0.55 && Math.abs(x) > 8) {
              valid = true;
              break;
            }
          }
          if (!valid) continue;
          const isYoung = i % 3 === 2;
          const hScale = isYoung ? 0.74 : 0.94 + rng() * 0.16;
          await spawnAnimal(w.modelUrl, x, z, baseHeight * hScale, baseRadius * hScale, 'vegetation', rng() * Math.PI * 2, isYoung ? 0xf5e2c4 : undefined);
        }
      }
    }

    // Extra shoreline animals grazing & drinking right along Lago da Aurora and the riverbanks!
    if (region.biome === 'forest' || region.biome === 'autumn') {
      const shoreSpots: Array<{ x: number; z: number; faceX: number; faceZ: number; model: string; h: number; r: number; tint?: number }> =
        region.biome === 'forest'
          ? [
              // Around Lago da Aurora (58, 38)
              { x: 43, z: 33, faceX: 58, faceZ: 38, model: '/models/monsters/stag.glb', h: 1.62, r: 0.74 },
              { x: 45, z: 27, faceX: 58, faceZ: 38, model: '/models/monsters/stag.glb', h: 1.18, r: 0.56, tint: 0xf7e6cb },
              { x: 70, z: 29, faceX: 58, faceZ: 38, model: '/models/monsters/fox.glb', h: 0.74, r: 0.46 },
              { x: 72, z: 46, faceX: 58, faceZ: 38, model: '/models/monsters/stag.glb', h: 1.56, r: 0.72 },
              { x: 56, z: 22, faceX: 58, faceZ: 38, model: '/models/monsters/fox.glb', h: 0.68, r: 0.44, tint: 0xffe4c4 },
              // Along the Esmeralda riverbanks west & east of the bridge
              { x: -18, z: 31, faceX: -18, faceZ: 35, model: '/models/monsters/fox.glb', h: 0.72, r: 0.45 },
              { x: -34, z: 45, faceX: -34, faceZ: 36, model: '/models/monsters/stag.glb', h: 1.6, r: 0.72 },
              { x: -24, z: 47, faceX: -24, faceZ: 35, model: '/models/monsters/stag.glb', h: 1.15, r: 0.55, tint: 0xf7e6cb },
              { x: 22, z: 38, faceX: 22, faceZ: 45, model: '/models/monsters/fox.glb', h: 0.7, r: 0.44 },
              { x: 30, z: 30, faceX: 30, faceZ: 45, model: '/models/monsters/stag.glb', h: 1.55, r: 0.72 },
            ]
          : [
              // Solária autumn riverbanks
              { x: -16, z: 12, faceX: -16, faceZ: 17, model: '/models/monsters/fox.glb', h: 0.74, r: 0.45 },
              { x: -28, z: 26, faceX: -28, faceZ: 17, model: '/models/monsters/stag.glb', h: 1.58, r: 0.72 },
              { x: 20, z: 19, faceX: 20, faceZ: 27, model: '/models/monsters/fox.glb', h: 0.68, r: 0.44, tint: 0xffdfc2 },
              { x: 26, z: 36, faceX: 26, faceZ: 28, model: '/models/monsters/stag.glb', h: 1.52, r: 0.7 },
            ];

      for (const s of shoreSpots) {
        // Walk from spot toward water face point to find the exact crisp shoreline height
        let sx = s.x;
        let sz = s.z;
        const dirX = s.faceX - s.x;
        const dirZ = s.faceZ - s.z;
        const len = Math.max(0.01, Math.hypot(dirX, dirZ));
        const ux = dirX / len;
        const uz = dirZ / len;
        for (let step = 0; step < 10; step++) {
          const h = getTerrainHeight(region, sx, sz);
          if (h > region.waterLevel + 0.16 && h < region.waterLevel + 1.1) break;
          if (h >= region.waterLevel + 1.1) {
            sx += ux * 1.1;
            sz += uz * 1.1;
          } else {
            sx -= ux * 1.1;
            sz -= uz * 1.1;
          }
        }
        const drinkYaw = Math.atan2(ux, uz);
        await spawnAnimal(s.model, sx, sz, s.h, s.r, 'shore', drinkYaw, s.tint);
      }
    }

    return { group, npcs, chests, portals, wildlife, colliders, bonfireLights, animatedWaterMats, spinObjects };
  }
}
