// 3D Havai Fişek Sistemi: gökyüzüne fırlayan roketler, renkli yıldız patlamaları ve kar üstüne vuran ışık parıltısı
(function () {
  const PALETTES = [
    [0xffd166, 0xff9f1c, 0xfff3b0], // Altın / Kehribar
    [0x38bdf8, 0x7dd3fc, 0xe0f2fe], // Buz Mavisi / Turkuaz
    [0xf472b6, 0xfb7185, 0xfde047], // Pembe / Mercan / Sarı
    [0x34d399, 0x6ee7b7, 0xfef08a], // Zümrüt / Altın
    [0xa78bfa, 0x60a5fa, 0xf9a8d4]  // Mor / Elektrik Mavi
  ];

  // Drift pisti çevresinde ve ufukta kameradan net görünen fırlatma noktaları
  const LAUNCH_SPOTS = [
    { x: 26, z: 10 },
    { x: 34, z: -20 },
    { x: 0, z: -34 },
    { x: -32, z: -18 },
    { x: -28, z: 18 },
    { x: 18, z: 32 }
  ];

  class FireworkSystem {
    constructor(scene, onExplodeCallback) {
      this.scene = scene;
      this.onExplode = onExplodeCallback || null;
      this.active = false;

      // Havuz boyutları (düşük GPU yükü, zengin görsel)
      this.maxSparks = 520;
      this.sparkPos = new Float32Array(this.maxSparks * 3);
      this.sparkCol = new Float32Array(this.maxSparks * 3);
      this.sparkVel = new Float32Array(this.maxSparks * 3);
      this.sparkLife = new Float32Array(this.maxSparks);
      this.sparkMaxLife = new Float32Array(this.maxSparks);
      this.sparkBaseCol = new Float32Array(this.maxSparks * 3);
      this.sparkCursor = 0;

      for (let i = 0; i < this.maxSparks; i++) {
        this.sparkPos[i * 3 + 1] = -200;
        this.sparkLife[i] = 0;
      }

      const dotTex = window.ProceduralTextures
        ? window.ProceduralTextures.createSoftDotTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.65)')
        : null;

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(this.sparkCol, 3));

      const mat = new THREE.PointsMaterial({
        size: 2.55,
        map: dotTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });

      this.points = new THREE.Points(geo, mat);
      this.points.frustumCulled = false;
      this.points.visible = false;
      this.scene.add(this.points);

      // Patlama anında karı ve çamları aydınlatan hafif flash ışığı
      this.flashLight = new THREE.PointLight(0xffd166, 0, 95, 1.5);
      this.flashLight.position.set(0, 35, 0);
      this.scene.add(this.flashLight);

      this.rockets = [];
      this.spawnTimer = 0.4;
      this._tmpCol = new THREE.Color();
    }

    setActive(val) {
      this.active = val;
      this.points.visible = val;
      if (!val) {
        this.rockets = [];
        this.flashLight.intensity = 0;
        for (let i = 0; i < this.maxSparks; i++) {
          this.sparkLife[i] = 0;
          this.sparkPos[i * 3 + 1] = -200;
        }
        this.points.geometry.attributes.position.needsUpdate = true;
      } else {
        this.spawnTimer = 0.15;
        // Haritaya girer girmez gökyüzünde hemen 2 renkli karşılama havai fişeği fırlat!
        this._launchRocket(28, 22, 16);
        this._launchRocket(32, -8, 19);
      }
    }

    _spawnSpark(x, y, z, vx, vy, vz, hexColor, life) {
      const idx = this.sparkCursor;
      this.sparkCursor = (this.sparkCursor + 1) % this.maxSparks;

      this.sparkPos[idx * 3] = x;
      this.sparkPos[idx * 3 + 1] = y;
      this.sparkPos[idx * 3 + 2] = z;

      this.sparkVel[idx * 3] = vx;
      this.sparkVel[idx * 3 + 1] = vy;
      this.sparkVel[idx * 3 + 2] = vz;

      this._tmpCol.setHex(hexColor);
      this.sparkBaseCol[idx * 3] = this._tmpCol.r;
      this.sparkBaseCol[idx * 3 + 1] = this._tmpCol.g;
      this.sparkBaseCol[idx * 3 + 2] = this._tmpCol.b;

      this.sparkCol[idx * 3] = this._tmpCol.r;
      this.sparkCol[idx * 3 + 1] = this._tmpCol.g;
      this.sparkCol[idx * 3 + 2] = this._tmpCol.b;

      this.sparkLife[idx] = life;
      this.sparkMaxLife[idx] = life;
    }

    _launchRocket(optX, optZ, optTargetY) {
      const spot = LAUNCH_SPOTS[Math.floor(Math.random() * LAUNCH_SPOTS.length)];
      const palette = PALETTES[Math.floor(Math.random() * PALETTES.length)];
      const targetY = optTargetY !== undefined ? optTargetY : (13.5 + Math.random() * 8.5);

      this.rockets.push({
        x: optX !== undefined ? optX : spot.x + (Math.random() - 0.5) * 10,
        y: 1.5,
        z: optZ !== undefined ? optZ : spot.z + (Math.random() - 0.5) * 10,
        vx: (Math.random() - 0.5) * 2.2,
        vy: 20 + Math.random() * 6,
        vz: (Math.random() - 0.5) * 2.2,
        targetY,
        palette,
        trailTimer: 0
      });
    }

    _explode(rocket) {
      const count = 64;
      const isRing = Math.random() < 0.35;
      const baseSpeed = 11.5 + Math.random() * 5.5;

      for (let i = 0; i < count; i++) {
        const hex = rocket.palette[i % rocket.palette.length];
        let vx, vy, vz;

        if (isRing) {
          // Estetik halka havai fişek patlaması
          const ang = (i / count) * Math.PI * 2;
          const spd = baseSpeed * (0.9 + Math.random() * 0.2);
          vx = Math.cos(ang) * spd;
          vy = (Math.random() - 0.5) * 3.2;
          vz = Math.sin(ang) * spd;
        } else {
          // Küresel krizantem yıldız patlaması
          const u = Math.random() * 2 - 1;
          const theta = Math.random() * Math.PI * 2;
          const r = Math.sqrt(1 - u * u);
          const spd = baseSpeed * (0.55 + Math.random() * 0.55);
          vx = r * Math.cos(theta) * spd;
          vy = u * spd;
          vz = r * Math.sin(theta) * spd;
        }

        this._spawnSpark(
          rocket.x,
          rocket.y,
          rocket.z,
          vx,
          vy,
          vz,
          hex,
          1.25 + Math.random() * 0.7
        );
      }

      // Kar ve ağaçlara anlık renkli ışık parlaması
      this.flashLight.color.setHex(rocket.palette[0]);
      this.flashLight.position.set(rocket.x, rocket.y, rocket.z);
      this.flashLight.intensity = 3.2;

      if (this.onExplode) {
        this.onExplode();
      }
    }

    update(dt) {
      if (!this.active) return;

      // Yeni roket fırlatma zamanlayıcısı
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this._launchRocket();
        // Bazen ikili şölen fırlatışı!
        if (Math.random() < 0.32) {
          this._launchRocket();
        }
        this.spawnTimer = 0.95 + Math.random() * 0.95;
      }

      // Roketleri yükselt ve iz kıvılcımı bırak
      for (let i = this.rockets.length - 1; i >= 0; i--) {
        const r = this.rockets[i];
        r.vy -= 7.5 * dt;
        r.x += r.vx * dt;
        r.y += r.vy * dt;
        r.z += r.vz * dt;

        r.trailTimer += dt;
        if (r.trailTimer >= 0.03) {
          r.trailTimer = 0;
          this._spawnSpark(
            r.x,
            r.y,
            r.z,
            (Math.random() - 0.5) * 1.2,
            -2.0 - Math.random() * 1.5,
            (Math.random() - 0.5) * 1.2,
            0xffe8a3,
            0.35
          );
        }

        if (r.y >= r.targetY || r.vy <= 2.0) {
          this._explode(r);
          this.rockets.splice(i, 1);
        }
      }

      // Flash ışığını yumuşak söndür
      if (this.flashLight.intensity > 0.01) {
        this.flashLight.intensity *= Math.exp(-4.5 * dt);
      } else {
        this.flashLight.intensity = 0;
      }

      // Tüm kıvılcımları güncelle (yerçekimi, hava direnci, parıltılı sönüm)
      const pos = this.sparkPos;
      const col = this.sparkCol;
      const vel = this.sparkVel;
      const life = this.sparkLife;
      const maxLife = this.sparkMaxLife;
      const baseCol = this.sparkBaseCol;

      let anyActive = false;
      const airDrag = Math.exp(-1.45 * dt);

      for (let i = 0; i < this.maxSparks; i++) {
        if (life[i] > 0) {
          anyActive = true;
          life[i] -= dt;
          if (life[i] <= 0) {
            pos[i * 3 + 1] = -200;
          } else {
            vel[i * 3] *= airDrag;
            vel[i * 3 + 1] = vel[i * 3 + 1] * airDrag - 5.4 * dt;
            vel[i * 3 + 2] *= airDrag;

            pos[i * 3] += vel[i * 3] * dt;
            pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
            pos[i * 3 + 2] += vel[i * 3 + 2] * dt;

            const t = life[i] / maxLife[i];
            // Hafif kırpışma + yumuşak sönme
            const fade = Math.pow(t, 0.75) * (0.82 + 0.18 * Math.sin(life[i] * 28 + i));
            col[i * 3] = baseCol[i * 3] * fade;
            col[i * 3 + 1] = baseCol[i * 3 + 1] * fade;
            col[i * 3 + 2] = baseCol[i * 3 + 2] * fade;
          }
        }
      }

      if (anyActive) {
        this.points.geometry.attributes.position.needsUpdate = true;
        this.points.geometry.attributes.color.needsUpdate = true;
      }
    }
  }

  window.FireworkSystem = FireworkSystem;
})();
