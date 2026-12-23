import * as THREE from 'three';
import type { ChestSpawn, NPCDef, RegionDef } from '../types/game';
import { AssetManager } from './AssetManager';
import { EntityController } from './EntityController';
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
}

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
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

    onProgress?.(18, `Moldando relevo de ${region.name}...`);
    group.add(createTerrainMesh(region));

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

    onProgress?.(35, 'Ergendo cidades, muralhas e santuários...');

    // ==================== BIOME ARCHITECTURE ====================
    if (region.biome === 'forest') {
      await Promise.all([
        place('/models/world/well.glb', 0, 1.5, { targetHeight: 2.8, colliderR: 1.4 }),
        place('/models/world/bonfire.glb', 4.5, 2.5, { targetHeight: 1.1, colliderR: 0.7 }),
        place('/models/world/inn.glb', -16, -11, { targetHeight: 8.8, rotY: 0.45, colliderR: 4.8 }),
        place('/models/world/blacksmith.glb', -16, 3, { targetHeight: 6.5, rotY: 1.35, colliderR: 4.0 }),
        place('/models/world/house_1.glb', 17, -10, { targetHeight: 6.8, rotY: -0.5, colliderR: 3.8 }),
        place('/models/world/house_2.glb', 17, 4, { targetHeight: 7.2, rotY: -1.45, colliderR: 3.8 }),
        place('/models/world/bell_tower.glb', -9, -18, { targetHeight: 11.5, rotY: 0.1, colliderR: 2.8 }),
        place('/models/world/market_1.glb', 9.0, -6.5, { targetHeight: 3.2, rotY: -0.8, colliderR: 1.6 }),
        place('/models/world/market_2.glb', -9.0, 8.0, { targetHeight: 3.2, rotY: 0.9, colliderR: 1.6 }),
        place('/models/world/gazebo.glb', 11, 12, { targetHeight: 4.8, rotY: 0, colliderR: 2.4 }),
        place('/models/world/cart.glb', 5, -11, { targetHeight: 1.9, rotY: 0.5, colliderR: 1.2 }),
        place('/models/world/barrel.glb', -11, 5.5, { targetHeight: 1.05 }),
        place('/models/world/crate.glb', -10.5, 6.7, { targetHeight: 0.95 }),
        place('/models/world/bridge.glb', 0, 22, { scale: 2.4, rotY: 0, yOffset: -0.5 }),
        // Boss shrine entrance arches
        place('/models/world/arch.glb', 0, -54, { targetHeight: 6.8, rotY: 0 }),
        place('/models/world/column.glb', -11, -60, { targetHeight: 6.0, colliderR: 0.9 }),
        place('/models/world/column.glb', 11, -60, { targetHeight: 6.0, colliderR: 0.9 }),
        place('/models/world/torch.glb', -5, -54, { targetHeight: 2.2 }),
        place('/models/world/torch.glb', 5, -54, { targetHeight: 2.2 }),
      ]);
      addCampfireLight(4.5, 2.5);
      addCampfireLight(0, -54, 0x66f0a5);
    } else if (region.biome === 'autumn') {
      await Promise.all([
        place('/models/world/mill.glb', -16, -9, { targetHeight: 9.2, rotY: 0.4, colliderR: 4.2 }),
        place('/models/world/house_3.glb', 16, -9, { targetHeight: 6.8, rotY: -0.5, colliderR: 3.6 }),
        place('/models/world/house_2.glb', -15, 8, { targetHeight: 7.0, rotY: 1.2, colliderR: 3.6 }),
        place('/models/world/gazebo.glb', 0, 2, { targetHeight: 4.8, colliderR: 2.3 }),
        place('/models/world/market_1.glb', -8.5, -4, { targetHeight: 3.2, rotY: 1.1, colliderR: 1.6 }),
        place('/models/world/bonfire.glb', 5.5, 4, { targetHeight: 1.1, colliderR: 0.7 }),
        place('/models/world/bridge.glb', 0, 22, { scale: 2.4, yOffset: -0.5 }),
        // Elven ruins around boss arena
        place('/models/world/arch.glb', 0, -53, { targetHeight: 7.2 }),
        place('/models/world/column.glb', -13, -64, { targetHeight: 6.5, colliderR: 1.0 }),
        place('/models/world/column.glb', 13, -64, { targetHeight: 6.5, colliderR: 1.0 }),
        place('/models/world/column.glb', -10, -76, { targetHeight: 6.0, colliderR: 1.0 }),
        place('/models/world/column.glb', 10, -76, { targetHeight: 6.0, colliderR: 1.0 }),
      ]);
      addCampfireLight(5.5, 4, 0xffaa44);
    } else if (region.biome === 'snow') {
      await Promise.all([
        place('/models/world/bonfire.glb', 0, 2.5, { targetHeight: 1.25, colliderR: 0.8 }),
        place('/models/world/house_1.glb', -15, -8, { targetHeight: 6.8, rotY: 0.5, tint: 0xdceeff, colliderR: 3.7 }),
        place('/models/world/house_3.glb', 15, -8, { targetHeight: 6.8, rotY: -0.5, tint: 0xdceeff, colliderR: 3.6 }),
        place('/models/world/watchtower.glb', -11, -17, { targetHeight: 9.0, tint: 0xd8ebff, colliderR: 2.3 }),
        place('/models/world/watchtower.glb', 11, -17, { targetHeight: 9.0, tint: 0xd8ebff, colliderR: 2.3 }),
        place('/models/world/market_2.glb', 9.5, 4, { targetHeight: 3.2, rotY: -1.1, colliderR: 1.6 }),
        // Frost crystals around Glacius arena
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
        place('/models/world/tower_large.glb', -17, -13, { targetHeight: 11.5, tint: 0xd9a773, colliderR: 3.4 }),
        place('/models/world/tower_large.glb', 17, -13, { targetHeight: 11.5, tint: 0xd9a773, colliderR: 3.4 }),
        place('/models/world/bonfire.glb', 5, 6, { targetHeight: 1.2, colliderR: 0.7 }),
        place('/models/world/arch.glb', 0, -54, { targetHeight: 7.4, tint: 0x994a36 }),
        place('/models/world/crystal_2.glb', -13, -64, { targetHeight: 5.5, tint: 0xff6229, emissive: 0xff3b0d, emissiveIntensity: 0.75, colliderR: 1.2 }),
        place('/models/world/crystal_2.glb', 13, -64, { targetHeight: 5.5, tint: 0xff6229, emissive: 0xff3b0d, emissiveIntensity: 0.75, colliderR: 1.2 }),
      ]);
      addCampfireLight(5, 6, 0xff6e2b);
      addCampfireLight(0, -68, 0xff471a);
    } else {
      // Citadel of Eternia — Grand Dark Castle & Boss Cathedral!
      await Promise.all([
        place('/models/world/wall_entrance.glb', 0, -10, { targetHeight: 8.5, tint: 0x7c82a6 }),
        place('/models/world/wall_bricks.glb', -14, -10, { targetHeight: 7.5, tint: 0x707596, colliderR: 4 }),
        place('/models/world/wall_bricks.glb', 14, -10, { targetHeight: 7.5, tint: 0x707596, colliderR: 4 }),
        place('/models/world/tower_pointy.glb', -22, -10, { targetHeight: 14.0, tint: 0x797fa6, colliderR: 3.4 }),
        place('/models/world/tower_pointy.glb', 22, -10, { targetHeight: 14.0, tint: 0x797fa6, colliderR: 3.4 }),
        place('/models/world/tower_pointy.glb', -22, -62, { targetHeight: 15.0, tint: 0x676d91, colliderR: 3.6 }),
        place('/models/world/tower_pointy.glb', 22, -62, { targetHeight: 15.0, tint: 0x676d91, colliderR: 3.6 }),
        place('/models/world/tower_large.glb', 0, -86, { targetHeight: 18.0, tint: 0x5c6288, colliderR: 4.5 }),
        place('/models/world/banner.glb', -5, -8, { targetHeight: 4.0, tint: 0xb58df5 }),
        place('/models/world/banner.glb', 5, -8, { targetHeight: 4.0, tint: 0xb58df5 }),
        place('/models/world/torch.glb', -6, -24, { targetHeight: 2.8 }),
        place('/models/world/torch.glb', 6, -24, { targetHeight: 2.8 }),
        place('/models/world/torch.glb', -6, -42, { targetHeight: 2.8 }),
        place('/models/world/torch.glb', 6, -42, { targetHeight: 2.8 }),
        place('/models/world/crystal_1.glb', -14, -68, { targetHeight: 6.2, tint: 0xc084fc, emissive: 0x9b66f2, emissiveIntensity: 0.9, colliderR: 1.2 }),
        place('/models/world/crystal_1.glb', 14, -68, { targetHeight: 6.2, tint: 0xc084fc, emissive: 0x9b66f2, emissiveIntensity: 0.9, colliderR: 1.2 }),
        place('/models/world/bridge.glb', 0, 22, { scale: 2.4, tint: 0x767c9e, yOffset: -0.4 }),
      ]);
      addCampfireLight(-6, -24, 0xc7a6ff);
      addCampfireLight(6, -24, 0xc7a6ff);
      addCampfireLight(0, 6, 0x9ab0ff);
      addCampfireLight(0, -68, 0xc7a6ff);
    }

    onProgress?.(55, 'Semeando florestas, montanhas e tesouros...');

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
    const treeCount = region.biome === 'citadel' ? 28 : region.biome === 'desert' ? 38 : 54;
    for (let i = 0; i < treeCount; i++) {
      const x = (rng() - 0.5) * (region.size - 16);
      const z = (rng() - 0.5) * (region.size - 16);
      const dVillage = Math.hypot(x - region.villageCenter[0], z - region.villageCenter[1]);
      const dBoss = Math.hypot(x - region.bossArena[0], z - region.bossArena[1]);
      const onRoad = z < 16 && z > -70 && Math.abs(x) < 8;
      if (dVillage < 21 || dBoss < 19 || onRoad) continue;
      if (getTerrainHeight(region, x, z) < region.waterLevel + 0.35) continue;
      const url = treeUrls[Math.floor(rng() * treeUrls.length)];
      const scale = 1.2 + rng() * 0.9;
      natureJobs.push(place(url, x, z, { scale, rotY: rng() * Math.PI * 2, colliderR: 0.7 }));
    }

    for (let i = 0; i < 24; i++) {
      const x = (rng() - 0.5) * (region.size - 14);
      const z = (rng() - 0.5) * (region.size - 14);
      const dVillage = Math.hypot(x - region.villageCenter[0], z - region.villageCenter[1]);
      const dBoss = Math.hypot(x - region.bossArena[0], z - region.bossArena[1]);
      if (dVillage < 18 || dBoss < 16) continue;
      const s = 0.8 + rng() * 1.4;
      natureJobs.push(place(rockUrl, x, z, { scale: s, rotY: rng() * Math.PI * 2, colliderR: 0.8 * s }));
    }

    if (region.biome === 'forest' || region.biome === 'autumn') {
      for (let i = 0; i < 28; i++) {
        const x = (rng() - 0.5) * (region.size - 24);
        const z = (rng() - 0.5) * (region.size - 24);
        if (Math.hypot(x, z) < 10) continue;
        if (getTerrainHeight(region, x, z) < region.waterLevel + 0.25) continue;
        natureJobs.push(place(i % 2 === 0 ? '/models/world/flowers.glb' : '/models/world/bush.glb', x, z, { scale: 0.8 + rng() * 0.5, rotY: rng() * Math.PI * 2 }));
      }
    } else if (region.biome === 'snow') {
      for (let i = 0; i < 18; i++) {
        const x = (rng() - 0.5) * (region.size - 24);
        const z = (rng() - 0.5) * (region.size - 24);
        if (Math.hypot(x, z) < 12) continue;
        natureJobs.push(place('/models/world/bush_snow.glb', x, z, { scale: 0.9 + rng() * 0.5, rotY: rng() * Math.PI * 2 }));
      }
    }

    await Promise.all(natureJobs);

    // ==================== NPCs ====================
    onProgress?.(72, 'Reunindo moradores e guardiões...');
    for (const def of region.npcs) {
      try {
        const inst = await this.assets.instantiate(def.modelUrl, {
          targetHeight: 1.95,
          tint: def.tint ?? 0xffffff,
          useToon: true,
        });
        const y = getTerrainHeight(region, def.x, def.z);
        inst.root.position.set(def.x, y, def.z);
        inst.root.rotation.y = def.rotY;
        group.add(inst.root);

        // Floating golden diamond quest/interaction marker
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
        // skip broken npc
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
        opacity: 0.85,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.22, 10, 28), ringMat);
      ring.position.y = 2.4;
      root.add(ring);

      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(1.9, 24),
        new THREE.MeshBasicMaterial({
          color: ringMat.color.getHex(),
          transparent: true,
          opacity: 0.26,
          side: THREE.DoubleSide,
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

    return { group, npcs, chests, portals, wildlife, colliders, bonfireLights };
  }
}
