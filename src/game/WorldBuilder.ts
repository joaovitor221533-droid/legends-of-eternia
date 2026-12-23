import * as THREE from 'three';
import type { ChestSpawn, NPCDef, RegionDef } from '../types/game';
import { AssetManager } from './AssetManager';
import { EntityController } from './EntityController';
import { createAnimeWaterMaterial, createCobbleTexture } from './ProceduralTextures';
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
  homeX: number;
  homeZ: number;
  targetX: number;
  targetZ: number;
  waitTimer: number;
}

export interface ObstacleCollider {
  x: number;
  z: number;
  r: number;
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

    const place = async (
      url: string,
      x: number,
      z: number,
      opts: { scale?: number; targetHeight?: number; rotY?: number; colliderR?: number; tint?: number; useToon?: boolean; yOffset?: number; emissive?: number; emissiveIntensity?: number } = {}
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
        const y = getTerrainHeight(region, x, z) + (opts.yOffset ?? 0);
        inst.root.position.set(x, y, z);
        inst.root.rotation.y = opts.rotY ?? 0;
        group.add(inst.root);
        if (opts.colliderR && opts.colliderR > 0) {
          colliders.push({ x, z, r: opts.colliderR });
        }
        return inst.root;
      } catch {
        return null;
      }
    };

    const addCampfireLight = (x: number, z: number, color = 0xff9436) => {
      const y = getTerrainHeight(region, x, z) + 1.4;
      const pl = new THREE.PointLight(color, 1.8, 18);
      pl.position.set(x, y, z);
      group.add(pl);
      bonfireLights.push(pl);
    };

    onProgress?.(35, 'Ergendo cidades, moinhos, fontes e salões...');

    // ==================== BIOME ARCHITECTURE (Mondstadt-style!) ====================
    if (region.biome === 'forest') {
      // Grand central marble fountain (signature Mondstadt plaza centerpiece!)
      const fountain = buildGrandFountain(animatedWaterMats, spinObjects);
      fountain.position.set(0, getTerrainHeight(region, 0, 1.2) + 0.14, 1.2);
      group.add(fountain);
      colliders.push({ x: 0, z: 1.2, r: 3.1 });

      // Explorable open-archway Guild Hall / Tavern courtyard on the east edge of the plaza!
      const hall = buildExplorableHall(cobbleTex);
      hall.position.set(20, getTerrainHeight(region, 20, -1), -1);
      hall.rotation.y = -Math.PI / 2;
      group.add(hall);
      colliders.push({ x: 23.6, z: -1, r: 1.2 });

      // Heraldic Mondstadt streetlamps lining the central square & avenue
      for (const [lx, lz, bc] of [[-5.2, -9, 0x2f7ec9], [5.2, -9, 0x2f7ec9], [-5.2, -24, 0xd95745], [5.2, -24, 0xd95745], [-5.2, -40, 0x2f7ec9], [5.2, -40, 0x2f7ec9]] as const) {
        const lamp = buildStreetLamp(bc);
        lamp.position.set(lx, getTerrainHeight(region, lx, lz), lz);
        group.add(lamp);
      }

      await Promise.all([
        place('/models/world/mill.glb', -18, -14, { targetHeight: 13.5, rotY: 0.52, colliderR: 4.5 }),
        place('/models/world/inn.glb', -17, -2, { targetHeight: 9.2, rotY: 1.1, colliderR: 4.8, tint: 0xffe4d6 }),
        place('/models/world/blacksmith.glb', -16, 10, { targetHeight: 6.8, rotY: 1.45, colliderR: 4.0 }),
        place('/models/world/house_1.glb', 18, -13, { targetHeight: 8.2, rotY: -0.58, colliderR: 4.0, tint: 0xffe8dc }),
        place('/models/world/house_2.glb', 18, 12, { targetHeight: 7.8, rotY: -1.65, colliderR: 3.9, tint: 0xf7e1d0 }),
        place('/models/world/bell_tower.glb', -8, -22, { targetHeight: 14.5, rotY: 0.1, colliderR: 2.8, tint: 0xdff0ee }),
        place('/models/world/wall_entrance.glb', 0, -17, { targetHeight: 8.0, tint: 0xe6dfd0 }),
        place('/models/world/wall_bricks.glb', -12, -17, { targetHeight: 6.4, tint: 0xe6dfd0, colliderR: 3.5 }),
        place('/models/world/wall_bricks.glb', 12, -17, { targetHeight: 6.4, tint: 0xe6dfd0, colliderR: 3.5 }),
        place('/models/world/market_1.glb', 9.0, -7.5, { targetHeight: 3.4, rotY: -0.8, colliderR: 1.6 }),
        place('/models/world/market_2.glb', -9.0, 7.5, { targetHeight: 3.4, rotY: 0.9, colliderR: 1.6 }),
        place('/models/world/gazebo.glb', 11, 13, { targetHeight: 5.2, rotY: 0, colliderR: 2.4 }),
        place('/models/world/bonfire.glb', 6.5, 4.5, { targetHeight: 1.15, colliderR: 0.7 }),
        place('/models/world/cart.glb', 6, -12, { targetHeight: 2.0, rotY: 0.5, colliderR: 1.2 }),
        place('/models/world/bridge.glb', 0, 22, { scale: 2.5, rotY: 0, yOffset: -0.5 }),
        place('/models/world/arch.glb', 0, -54, { targetHeight: 7.4, rotY: 0, tint: 0xded7c8 }),
        place('/models/world/column.glb', -11, -60, { targetHeight: 6.5, colliderR: 0.9 }),
        place('/models/world/column.glb', 11, -60, { targetHeight: 6.5, colliderR: 0.9 }),
        place('/models/world/torch.glb', -5, -54, { targetHeight: 2.4 }),
        place('/models/world/torch.glb', 5, -54, { targetHeight: 2.4 }),
      ]);
      addCampfireLight(6.5, 4.5);
      addCampfireLight(0, -54, 0x66f0a5);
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
    const treeCount = region.biome === 'citadel' ? 26 : region.biome === 'desert' ? 38 : 58;
    for (let i = 0; i < treeCount; i++) {
      const x = (rng() - 0.5) * (region.size - 16);
      const z = (rng() - 0.5) * (region.size - 16);
      const dVillage = Math.hypot(x - region.villageCenter[0], z - region.villageCenter[1]);
      const dBoss = Math.hypot(x - region.bossArena[0], z - region.bossArena[1]);
      const onRoad = z < 16 && z > -70 && Math.abs(x) < 8;
      if (dVillage < 24 || dBoss < 19 || onRoad) continue;
      if (getTerrainHeight(region, x, z) < region.waterLevel + 0.35) continue;
      const url = treeUrls[Math.floor(rng() * treeUrls.length)];
      const scale = 1.25 + rng() * 0.95;
      natureJobs.push(place(url, x, z, { scale, rotY: rng() * Math.PI * 2, colliderR: 0.7 }));
    }

    for (let i = 0; i < 24; i++) {
      const x = (rng() - 0.5) * (region.size - 14);
      const z = (rng() - 0.5) * (region.size - 14);
      const dVillage = Math.hypot(x - region.villageCenter[0], z - region.villageCenter[1]);
      const dBoss = Math.hypot(x - region.bossArena[0], z - region.bossArena[1]);
      if (dVillage < 22 || dBoss < 16) continue;
      const s = 0.9 + rng() * 1.4;
      natureJobs.push(place(rockUrl, x, z, { scale: s, rotY: rng() * Math.PI * 2, colliderR: 0.8 * s }));
    }

    if (region.biome === 'forest' || region.biome === 'autumn') {
      for (let i = 0; i < 34; i++) {
        const x = (rng() - 0.5) * (region.size - 24);
        const z = (rng() - 0.5) * (region.size - 24);
        if (Math.hypot(x, z) < 16) continue;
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
        });
        const y = getTerrainHeight(region, def.x, def.z);
        inst.root.position.set(def.x, y, def.z);
        inst.root.rotation.y = def.rotY;
        group.add(inst.root);

        const marker = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.28, 0),
          new THREE.MeshBasicMaterial({ color: def.questIds?.length ? 0xffd45c : 0x62d4ff })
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

    // ==================== WILDLIFE ====================
    if (region.ambientWildlife) {
      for (const w of region.ambientWildlife) {
        const wHeight = w.modelUrl.includes('stag') ? 1.55 : 0.72;
        for (let i = 0; i < w.count; i++) {
          let x = 0;
          let z = 0;
          let valid = false;
          for (let tries = 0; tries < 25; tries++) {
            x = (rng() - 0.5) * 95;
            z = (rng() - 0.5) * 75 - 12;
            const dVillage = Math.hypot(x - region.villageCenter[0], z - region.villageCenter[1]);
            const dBoss = Math.hypot(x - region.bossArena[0], z - region.bossArena[1]);
            if (dVillage >= 26 && dBoss >= 20 && getTerrainHeight(region, x, z) > region.waterLevel + 0.55) {
              valid = true;
              break;
            }
          }
          if (!valid) continue;
          try {
            const inst = await this.assets.instantiate(w.modelUrl, { targetHeight: wHeight, useToon: true });
            inst.root.position.set(x, getTerrainHeight(region, x, z), z);
            group.add(inst.root);
            wildlife.push({
              root: inst.root,
              controller: new EntityController(inst.root, inst.model, inst.animations),
              homeX: x,
              homeZ: z,
              targetX: x,
              targetZ: z,
              waitTimer: 1 + rng() * 3,
            });
          } catch {
            // ignore
          }
        }
      }
    }

    return { group, npcs, chests, portals, wildlife, colliders, bonfireLights, animatedWaterMats, spinObjects };
  }
}
