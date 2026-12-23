import * as THREE from 'three';
import type { RegionDef } from '../types/game';
import { createSoftSpriteTexture } from './ProceduralTextures';

export class SkyAndWeather {
  private skyMesh: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private sunOrb: THREE.Mesh;
  private stars: THREE.Points;
  private cloudsGroup: THREE.Group;
  private weatherPoints: THREE.Points | null = null;
  private weatherVel: Float32Array = new Float32Array(0);
  private weatherType: RegionDef['weather'] = 'petals';
  private scene: THREE.Scene;
  private currentRegion: RegionDef | null = null;
  private lightningTimer = 0;

  // Soft anime sprite textures (zero square point particles!)
  private petalTex: THREE.CanvasTexture;
  private leafTex: THREE.CanvasTexture;
  private glowTex: THREE.CanvasTexture;
  private cloudTex: THREE.CanvasTexture;

  constructor(scene: THREE.Scene, shadowMapSize = 1024) {
    this.scene = scene;
    this.petalTex = createSoftSpriteTexture('petal');
    this.leafTex = createSoftSpriteTexture('leaf');
    this.glowTex = createSoftSpriteTexture('glow');
    this.cloudTex = createSoftSpriteTexture('cloud');

    // Vibrant Mondstadt-style anime gradient sky dome shader
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x1f79db) },
        midColor: { value: new THREE.Color(0x5eb4f5) },
        horizonColor: { value: new THREE.Color(0xdcf3ff) },
        bottomColor: { value: new THREE.Color(0x9bc5de) },
        sunDir: { value: new THREE.Vector3(0.4, 0.7, 0.4).normalize() },
        sunColor: { value: new THREE.Color(0xfff5c9) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 bottomColor;
        uniform vec3 sunDir;
        uniform vec3 sunColor;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = dir.y;
          vec3 col;
          if (h >= 0.0) {
            col = h < 0.35
              ? mix(horizonColor, midColor, pow(h / 0.35, 0.72))
              : mix(midColor, topColor, pow((h - 0.35) / 0.65, 0.85));
          } else {
            col = mix(horizonColor, bottomColor, pow(-h, 0.65));
          }
          float sunDot = max(dot(dir, normalize(sunDir)), 0.0);
          col += sunColor * pow(sunDot, 16.0) * 0.42;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(480, 28, 18), this.skyMat);
    scene.add(this.skyMesh);

    // Sun / Moon orb + soft atmospheric corona halo
    this.sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(10, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff8d6 })
    );
    const sunHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0xffefc2,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      })
    );
    sunHalo.scale.setScalar(84);
    this.sunOrb.add(sunHalo);
    scene.add(this.sunOrb);

    // Fluffy anime cumulus cloud ring drifting around the horizon (Mondstadt signature!)
    this.cloudsGroup = new THREE.Group();
    const cloudMat = new THREE.SpriteMaterial({
      map: this.cloudTex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      fog: false,
    });
    for (let i = 0; i < 22; i++) {
      const sp = new THREE.Sprite(cloudMat.clone());
      const ang = (i / 22) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const dist = 165 + Math.random() * 85;
      const y = 32 + Math.random() * 48;
      sp.position.set(Math.cos(ang) * dist, y, Math.sin(ang) * dist);
      const w = 55 + Math.random() * 68;
      sp.scale.set(w, w * 0.58, 1);
      this.cloudsGroup.add(sp);
    }
    scene.add(this.cloudsGroup);

    // Starfield visible at twilight/night
    const starCount = 300;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.45;
      const r = 300;
      starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      starPos[i * 3 + 1] = Math.cos(phi) * r + 15;
      starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ map: this.glowTex, color: 0xffffff, size: 2.6, transparent: true, opacity: 0.0, depthWrite: false })
    );
    scene.add(this.stars);

    // Warm sunlit Genshin-style lighting rig with tuned AO sky/ground bounce & cool rim backlight
    this.hemiLight = new THREE.HemisphereLight(0xbfe4ff, 0x46633a, 0.82);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4db, 2.05);
    this.sunLight.position.set(50, 75, 45);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    this.sunLight.shadow.camera.near = 8;
    this.sunLight.shadow.camera.far = 230;
    const d = 66;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.045;
    this.sunLight.shadow.radius = 3.6;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x8ec2f5, 0.42);
    this.rimLight.position.set(-40, 32, -55);
    scene.add(this.rimLight);
  }

  public setShadowQuality(size: number): void {
    this.sunLight.shadow.mapSize.set(size, size);
    if (this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    }
  }

  public setRegion(region: RegionDef): void {
    this.currentRegion = region;
    this.weatherType = region.weather;
    // Soft aerial blue-horizon fog for Genshin-style mountain depth
    this.scene.fog = new THREE.Fog(region.fogColor, region.fogNear, region.fogFar);
    this.rebuildWeatherParticles(region.weather);
    // Tint clouds subtly per biome
    const cloudTint =
      region.biome === 'desert' ? 0xffe4c4 : region.biome === 'citadel' ? 0x8e86bf : region.biome === 'autumn' ? 0xfff0d6 : 0xffffff;
    this.cloudsGroup.children.forEach((c) => {
      ((c as THREE.Sprite).material as THREE.SpriteMaterial).color.setHex(cloudTint);
    });
  }

  private rebuildWeatherParticles(kind: RegionDef['weather']): void {
    if (this.weatherPoints) {
      this.scene.remove(this.weatherPoints);
      this.weatherPoints.geometry.dispose();
      (this.weatherPoints.material as THREE.Material).dispose();
      this.weatherPoints = null;
    }
    const count = kind === 'storm' ? 320 : kind === 'snow' ? 280 : 140;
    const pos = new Float32Array(count * 3);
    this.weatherVel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 90;
      pos[i * 3 + 1] = Math.random() * 34;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
      if (kind === 'petals') {
        this.weatherVel[i * 3] = 0.8 + Math.random() * 0.9;
        this.weatherVel[i * 3 + 1] = -1.1 - Math.random() * 0.6;
        this.weatherVel[i * 3 + 2] = (Math.random() - 0.5) * 0.6;
      } else if (kind === 'autumn') {
        this.weatherVel[i * 3] = 1.6 + Math.random() * 1.1;
        this.weatherVel[i * 3 + 1] = -1.6 - Math.random() * 0.9;
        this.weatherVel[i * 3 + 2] = 0.5;
      } else if (kind === 'snow') {
        this.weatherVel[i * 3] = 0.8 + Math.random() * 0.7;
        this.weatherVel[i * 3 + 1] = -3.0 - Math.random() * 1.4;
        this.weatherVel[i * 3 + 2] = (Math.random() - 0.5) * 0.8;
      } else if (kind === 'sand') {
        this.weatherVel[i * 3] = 4.2 + Math.random() * 2.5;
        this.weatherVel[i * 3 + 1] = -0.5 + Math.random() * 1.1;
        this.weatherVel[i * 3 + 2] = 1.0;
      } else {
        this.weatherVel[i * 3] = 1.2;
        this.weatherVel[i * 3 + 1] = -14.0;
        this.weatherVel[i * 3 + 2] = 0.5;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const colorMap = {
      petals: 0xffd6ec,
      autumn: 0xffb347,
      snow: 0xf4faff,
      sand: 0xffba73,
      storm: 0xbcb8ff,
    };
    const texMap = {
      petals: this.petalTex,
      autumn: this.leafTex,
      snow: this.glowTex,
      sand: this.glowTex,
      storm: this.glowTex,
    };
    const sizeMap = { petals: 0.52, autumn: 0.62, snow: 0.45, sand: 0.36, storm: 0.34 };
    const mat = new THREE.PointsMaterial({
      map: texMap[kind],
      color: colorMap[kind],
      size: sizeMap[kind],
      transparent: true,
      opacity: kind === 'storm' ? 0.5 : 0.88,
      depthWrite: false,
    });
    this.weatherPoints = new THREE.Points(geo, mat);
    this.scene.add(this.weatherPoints);
  }

  public update(dt: number, timeOfDay: number, playerPos: THREE.Vector3): void {
    const angle = (timeOfDay - 0.25) * Math.PI * 2;
    const elev = Math.sin(angle);
    const sx = Math.cos(angle) * 140;
    const sy = Math.max(-35, elev * 140);
    const sz = 55;

    const dayFactor = Math.max(0, Math.min(1, (elev + 0.15) / 0.62));
    const sunsetFactor = Math.max(0, 1 - Math.abs(elev - 0.08) * 5.0);

    const regTop = new THREE.Color(this.currentRegion?.biome === 'forest' ? 0x1e7be0 : this.currentRegion?.skyTopDay ?? 0x2674d6);
    const regMid = regTop.clone().lerp(new THREE.Color(0x7ec8ff), 0.48);
    const regHor = new THREE.Color(this.currentRegion?.skyHorizonDay ?? 0xdff4ff);
    const nightTop = new THREE.Color(0x0f1c38);
    const nightHor = new THREE.Color(0x2d3f6b);
    const sunsetHor = new THREE.Color(0xffb070);

    const topCol = nightTop.clone().lerp(regTop, dayFactor);
    const midCol = nightHor.clone().lerp(regMid, dayFactor);
    const horCol = nightHor.clone().lerp(regHor, dayFactor).lerp(sunsetHor, sunsetFactor * (this.currentRegion?.biome === 'citadel' ? 0.22 : 0.45));

    this.skyMat.uniforms.topColor.value.copy(topCol);
    this.skyMat.uniforms.midColor.value.copy(midCol);
    this.skyMat.uniforms.horizonColor.value.copy(horCol);
    this.skyMat.uniforms.bottomColor.value.copy(horCol).multiplyScalar(0.72);
    this.skyMat.uniforms.sunDir.value.set(sx, sy, sz).normalize();

    this.skyMesh.position.copy(playerPos);
    this.cloudsGroup.position.set(playerPos.x, 0, playerPos.z);
    this.cloudsGroup.rotation.y += dt * 0.008;
    this.cloudsGroup.children.forEach((c) => {
      ((c as THREE.Sprite).material as THREE.SpriteMaterial).opacity =
        this.currentRegion?.biome === 'citadel' ? 0.42 : 0.35 + dayFactor * 0.56;
    });

    this.sunOrb.position.set(playerPos.x + sx * 1.9, playerPos.y + Math.max(14, sy * 1.9), playerPos.z + sz * 1.9);
    (this.sunOrb.material as THREE.MeshBasicMaterial).color.setHex(elev > 0 ? 0xfff8d6 : 0xd6e6ff);
    this.stars.position.copy(playerPos);
    (this.stars.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - dayFactor * 1.4) * 0.9;

    // Texel-snap shadow camera target so soft shadows never shimmer/crawl while walking
    const texelSize = (this.sunLight.shadow.camera.right - this.sunLight.shadow.camera.left) / Math.max(1, this.sunLight.shadow.mapSize.x);
    const snapX = Math.round(playerPos.x / texelSize) * texelSize;
    const snapY = Math.round(playerPos.y / texelSize) * texelSize;
    const snapZ = Math.round(playerPos.z / texelSize) * texelSize;
    this.sunLight.target.position.set(snapX, snapY, snapZ);
    this.sunLight.position.set(snapX + Math.cos(angle) * 56, snapY + Math.max(30, elev * 76), snapZ + 40);
    this.sunLight.target.updateMatrixWorld();

    let intensity = 0.85 + dayFactor * 1.25;
    if (this.currentRegion?.biome === 'citadel') {
      intensity = 1.25;
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 4 + Math.random() * 6;
      } else if (this.lightningTimer > 3.85 && this.lightningTimer < 4.0) {
        intensity += 1.4;
      }
    }
    this.sunLight.intensity = intensity;
    this.sunLight.color.copy(
      this.currentRegion?.biome === 'citadel'
        ? new THREE.Color(0xcbd2ff)
        : new THREE.Color(0xb2cff5).lerp(new THREE.Color(0xfff4db), dayFactor)
    );
    this.hemiLight.intensity = this.currentRegion?.biome === 'citadel' ? 0.92 : 0.58 + dayFactor * 0.34;
    this.hemiLight.color.copy(this.currentRegion?.biome === 'citadel' ? new THREE.Color(0x9a96d6) : horCol);
    this.hemiLight.groundColor.setHex(
      this.currentRegion?.biome === 'citadel' ? 0x303452 : this.currentRegion?.biome === 'snow' ? 0x7392b3 : 0x425e36
    );
    this.rimLight.color.copy(
      this.currentRegion?.biome === 'citadel'
        ? new THREE.Color(0xa699ff)
        : new THREE.Color(0x8ec2f5).lerp(new THREE.Color(0xffcf99), sunsetFactor * 0.72)
    );
    this.rimLight.intensity = 0.38 + sunsetFactor * 0.28 + dayFactor * 0.12;

    if (this.scene.fog && this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(horCol);
    }

    if (this.weatherPoints) {
      this.weatherPoints.position.set(playerPos.x, 0, playerPos.z);
      const posAttr = this.weatherPoints.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += this.weatherVel[i] * dt;
        arr[i + 1] += this.weatherVel[i + 1] * dt;
        arr[i + 2] += this.weatherVel[i + 2] * dt;
        if (this.weatherType === 'petals' || this.weatherType === 'autumn') {
          arr[i] += Math.sin(performance.now() * 0.002 + i) * dt * 0.9;
        }
        if (arr[i + 1] < 0) arr[i + 1] = 32;
        if (arr[i + 1] > 34) arr[i + 1] = 1;
        if (arr[i] > 45) arr[i] = -45;
        if (arr[i] < -45) arr[i] = 45;
        if (arr[i + 2] > 45) arr[i + 2] = -45;
        if (arr[i + 2] < -45) arr[i + 2] = 45;
      }
      posAttr.needsUpdate = true;
    }
  }
}
