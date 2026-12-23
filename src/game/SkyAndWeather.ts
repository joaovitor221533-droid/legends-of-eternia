import * as THREE from 'three';
import type { RegionDef } from '../types/game';

export class SkyAndWeather {
  private skyMesh: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private sunOrb: THREE.Mesh;
  private stars: THREE.Points;
  private weatherPoints: THREE.Points | null = null;
  private weatherVel: Float32Array = new Float32Array(0);
  private weatherType: RegionDef['weather'] = 'petals';
  private scene: THREE.Scene;
  private currentRegion: RegionDef | null = null;
  private lightningTimer = 0;

  constructor(scene: THREE.Scene, shadowMapSize = 1024) {
    this.scene = scene;

    // Anime gradient sky dome shader
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x3b8be0) },
        horizonColor: { value: new THREE.Color(0xdff4ff) },
        bottomColor: { value: new THREE.Color(0x9ac4d9) },
        sunDir: { value: new THREE.Vector3(0.4, 0.7, 0.4).normalize() },
        sunColor: { value: new THREE.Color(0xfff4c2) },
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
        uniform vec3 horizonColor;
        uniform vec3 bottomColor;
        uniform vec3 sunDir;
        uniform vec3 sunColor;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = dir.y;
          vec3 col = h >= 0.0
            ? mix(horizonColor, topColor, pow(h, 0.58))
            : mix(horizonColor, bottomColor, pow(-h, 0.65));
          float sunDot = max(dot(dir, normalize(sunDir)), 0.0);
          col += sunColor * pow(sunDot, 22.0) * 0.45;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(320, 24, 16), this.skyMat);
    scene.add(this.skyMesh);

    // Sun / Moon orb
    this.sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(8, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff5c0 })
    );
    scene.add(this.sunOrb);

    // Starfield visible at twilight/night
    const starCount = 320;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.46;
      const r = 285;
      starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      starPos[i * 3 + 1] = Math.cos(phi) * r + 15;
      starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xffffff, size: 1.8, transparent: true, opacity: 0.0 })
    );
    scene.add(this.stars);

    // Dynamic lights
    this.hemiLight = new THREE.HemisphereLight(0xcbeaff, 0x5c6e46, 0.95);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.65);
    this.sunLight.position.set(45, 75, 45);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 210;
    const d = 52;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);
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
    this.scene.fog = new THREE.Fog(region.fogColor, region.fogNear, region.fogFar);
    this.rebuildWeatherParticles(region.weather);
  }

  private rebuildWeatherParticles(kind: RegionDef['weather']): void {
    if (this.weatherPoints) {
      this.scene.remove(this.weatherPoints);
      this.weatherPoints.geometry.dispose();
      (this.weatherPoints.material as THREE.Material).dispose();
      this.weatherPoints = null;
    }
    const count = kind === 'storm' ? 380 : kind === 'snow' ? 320 : 180;
    const pos = new Float32Array(count * 3);
    this.weatherVel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 90;
      pos[i * 3 + 1] = Math.random() * 34;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
      if (kind === 'petals') {
        this.weatherVel[i * 3] = 0.8 + Math.random() * 0.9;
        this.weatherVel[i * 3 + 1] = -1.2 - Math.random() * 0.7;
        this.weatherVel[i * 3 + 2] = (Math.random() - 0.5) * 0.6;
      } else if (kind === 'autumn') {
        this.weatherVel[i * 3] = 1.6 + Math.random() * 1.2;
        this.weatherVel[i * 3 + 1] = -1.8 - Math.random() * 1.0;
        this.weatherVel[i * 3 + 2] = 0.5;
      } else if (kind === 'snow') {
        this.weatherVel[i * 3] = 0.9 + Math.random() * 0.8;
        this.weatherVel[i * 3 + 1] = -3.4 - Math.random() * 1.5;
        this.weatherVel[i * 3 + 2] = (Math.random() - 0.5) * 0.8;
      } else if (kind === 'sand') {
        this.weatherVel[i * 3] = 4.5 + Math.random() * 3.0;
        this.weatherVel[i * 3 + 1] = -0.6 + Math.random() * 1.2;
        this.weatherVel[i * 3 + 2] = 1.2;
      } else {
        this.weatherVel[i * 3] = 1.4;
        this.weatherVel[i * 3 + 1] = -16.0;
        this.weatherVel[i * 3 + 2] = 0.6;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const colorMap = {
      petals: 0xffd1e6,
      autumn: 0xf4a236,
      snow: 0xeef7ff,
      sand: 0xffa756,
      storm: 0xaab4ff,
    };
    const sizeMap = { petals: 0.45, autumn: 0.5, snow: 0.42, sand: 0.35, storm: 0.3 };
    const mat = new THREE.PointsMaterial({
      color: colorMap[kind],
      size: sizeMap[kind],
      transparent: true,
      opacity: kind === 'storm' ? 0.55 : 0.85,
      depthWrite: false,
    });
    this.weatherPoints = new THREE.Points(geo, mat);
    this.scene.add(this.weatherPoints);
  }

  public update(dt: number, timeOfDay: number, playerPos: THREE.Vector3): void {
    // Sun arc from 0 (midnight) -> 0.5 (noon) -> 1 (midnight)
    const angle = (timeOfDay - 0.25) * Math.PI * 2;
    const elev = Math.sin(angle);
    const sx = Math.cos(angle) * 140;
    const sy = Math.max(-40, elev * 140);
    const sz = 55;

    const dayFactor = Math.max(0, Math.min(1, (elev + 0.15) / 0.65));
    const sunsetFactor = Math.max(0, 1 - Math.abs(elev - 0.08) * 5.0);

    const regTop = new THREE.Color(this.currentRegion?.skyTopDay ?? 0x3b8be0);
    const regHor = new THREE.Color(this.currentRegion?.skyHorizonDay ?? 0xdff4ff);
    const nightTop = new THREE.Color(0x091326);
    const nightHor = new THREE.Color(0x1b2b4a);
    const sunsetHor = new THREE.Color(0xf79b5c);

    const topCol = nightTop.clone().lerp(regTop, dayFactor);
    const horCol = nightHor.clone().lerp(regHor, dayFactor).lerp(sunsetHor, sunsetFactor * (this.currentRegion?.biome === 'citadel' ? 0.25 : 0.55));

    this.skyMat.uniforms.topColor.value.copy(topCol);
    this.skyMat.uniforms.horizonColor.value.copy(horCol);
    this.skyMat.uniforms.bottomColor.value.copy(horCol).multiplyScalar(0.65);
    this.skyMat.uniforms.sunDir.value.set(sx, sy, sz).normalize();

    this.skyMesh.position.copy(playerPos);
    this.sunOrb.position.set(playerPos.x + sx * 1.9, playerPos.y + Math.max(12, sy * 1.9), playerPos.z + sz * 1.9);
    (this.sunOrb.material as THREE.MeshBasicMaterial).color.setHex(elev > 0 ? 0xfff5c0 : 0xd0e4ff);
    this.stars.position.copy(playerPos);
    (this.stars.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - dayFactor * 1.4) * 0.9;

    // Follow player with directional shadow camera
    this.sunLight.position.set(playerPos.x + Math.cos(angle) * 48, playerPos.y + Math.max(24, elev * 68), playerPos.z + 36);
    this.sunLight.target.position.copy(playerPos);
    this.sunLight.target.updateMatrixWorld();

    let intensity = 0.78 + dayFactor * 1.15;
    if (this.currentRegion?.biome === 'citadel') {
      intensity = 1.15;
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
        ? new THREE.Color(0xc2caff)
        : new THREE.Color(0xaec8f5).lerp(new THREE.Color(0xfff1d6), dayFactor)
    );
    this.hemiLight.intensity = this.currentRegion?.biome === 'citadel' ? 1.05 : 0.68 + dayFactor * 0.48;
    this.hemiLight.color.copy(this.currentRegion?.biome === 'citadel' ? new THREE.Color(0x9a95cf) : horCol);
    this.hemiLight.groundColor.setHex(this.currentRegion?.biome === 'citadel' ? 0x3b3f5e : 0x5c6e46);

    if (this.scene.fog && this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(horCol);
    }

    // Update weather particles around player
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
