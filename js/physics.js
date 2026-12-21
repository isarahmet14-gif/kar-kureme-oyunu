// Gerçekçi nesne etkileşimi ve hafif 3D katı cisim (rigid-body) fizik motoru
// Trafik konileri, tahta kasalar, variller, banklar, posta kutuları, kırılabilir kardan adamlar ve buz yamaları
(function () {
  const CFG = window.GAME_CONFIG;

  class DynamicBody {
    constructor(mesh, opts) {
      this.mesh = mesh;
      this.kind = opts.kind || 'box';          // 'cone' | 'crate' | 'barrel' | 'bench' | 'snowball' | 'stake' | 'mailbox'
      this.materialSound = opts.sound || 'wood'; // 'plastic' | 'wood' | 'metal' | 'snow'
      this.mass = opts.mass || 1.0;
      this.radius = opts.radius || 0.55;
      this.halfHeight = opts.halfHeight || 0.5;
      this.restitution = opts.restitution !== undefined ? opts.restitution : 0.32;
      this.friction = opts.friction !== undefined ? opts.friction : 0.86;
      this.tippable = opts.tippable !== undefined ? opts.tippable : true;

      this.pos = mesh.position.clone();
      this.vel = new THREE.Vector3();
      this.angVel = new THREE.Vector3();
      this.sleeping = true;
      this.knocked = false;
      this.initialPos = this.pos.clone();
      this.initialQuat = mesh.quaternion.clone();
      this.active = true;
    }

    wake(vx, vy, vz, ax, ay, az) {
      this.sleeping = false;
      this.vel.x += vx;
      this.vel.y += vy;
      this.vel.z += vz;
      this.angVel.x += ax;
      this.angVel.y += ay;
      this.angVel.z += az;
    }

    reset() {
      this.pos.copy(this.initialPos);
      this.vel.set(0, 0, 0);
      this.angVel.set(0, 0, 0);
      this.mesh.position.copy(this.initialPos);
      this.mesh.quaternion.copy(this.initialQuat);
      this.sleeping = true;
      this.knocked = false;
      this.active = true;
      this.mesh.visible = true;
    }
  }

  class PhysicsWorld {
    constructor(scene) {
      this.scene = scene;
      this.mapId = 'village';

      this.villageGroup = new THREE.Group();
      this.driftGroup = new THREE.Group();
      this.driftGroup.visible = false;
      this.scene.add(this.villageGroup, this.driftGroup);

      this.villageBodies = [];
      this.villageSnowmen = [];
      this.villageIce = [];

      this.driftBodies = [];
      this.driftSnowmen = [];
      this.driftIce = [];
      this._driftBuilt = false;

      this.bodies = this.villageBodies;
      this.snowmen = this.villageSnowmen;
      this.icePatches = this.villageIce;

      this.events = [];
      this.knockedCount = 0;

      this._tmpQuat = new THREE.Quaternion();
      this._tmpAxis = new THREE.Vector3();

      this._buildInteractiveProps();
      this._buildDestructibleSnowmen();
      this._buildIcePatches();
    }

    setMap(mapId) {
      this.mapId = mapId;
      if (mapId === 'drift_track' && !this._driftBuilt) {
        this._buildDriftTrackProps();
        this._driftBuilt = true;
      }
      this.villageGroup.visible = mapId === 'village';
      this.driftGroup.visible = mapId === 'drift_track';

      if (mapId === 'drift_track') {
        this.bodies = this.driftBodies;
        this.snowmen = this.driftSnowmen;
        this.icePatches = this.driftIce;
      } else {
        this.bodies = this.villageBodies;
        this.snowmen = this.villageSnowmen;
        this.icePatches = this.villageIce;
      }
      this.resetAll();
    }

    _pushEvent(type, payload) {
      this.events.push({ type, payload });
    }

    consumeEvents() {
      if (this.events.length === 0) return [];
      const out = this.events;
      this.events = [];
      return out;
    }

    _buildInteractiveProps() {
      // Paylaşılan geometriler ve malzemeler (yüksek FPS için)
      const coneMat = new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.45 });
      const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
      const darkBaseMat = new THREE.MeshLambertMaterial({ color: 0x1e242b });

      const woodMat = new THREE.MeshStandardMaterial({
        map: window.ProceduralTextures ? window.ProceduralTextures.createCrateTexture() : null,
        color: 0xffffff,
        roughness: 0.85
      });
      const woodDarkMat = new THREE.MeshStandardMaterial({ color: 0x6e4726, roughness: 0.9 });
      const barrelMat = new THREE.MeshStandardMaterial({ color: 0x2563a8, roughness: 0.32, metalness: 0.65 });
      const barrelBandMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.28, metalness: 0.78 });
      const ironMat = new THREE.MeshStandardMaterial({ color: 0x252e3d, roughness: 0.48, metalness: 0.65 });
      const redBoxMat = new THREE.MeshStandardMaterial({ color: 0xcf2626, roughness: 0.34, metalness: 0.4 });

      // 1. Turuncu Trafik Konileri (meydan çevresi ve kavşak kenarları)
      const makeCone = (x, z) => {
        const g = new THREE.Group();
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.56), darkBaseMat);
        base.position.y = -0.36;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.72, 10), coneMat);
        cone.position.y = 0.02;
        cone.castShadow = true;
        const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.16, 0.14, 10), stripeMat);
        stripe.position.y = 0.06;
        g.add(base, cone, stripe);
        g.position.set(x, 0.42, z);
        this.villageGroup.add(g);
        this.villageBodies.push(new DynamicBody(g, {
          kind: 'cone',
          sound: 'plastic',
          mass: 0.45,
          radius: 0.36,
          halfHeight: 0.4,
          restitution: 0.42,
          friction: 0.84
        }));
      };

      const coneSpots = [
        [-4.8, 12.5], [4.8, 12.5], [-11.5, 8.2], [11.5, 8.2],
        [-11.5, -8.2], [11.5, -8.2], [-4.8, -14.5], [4.8, -14.5],
        [30.5, 30.5], [-30.5, -30.5], [30.5, -30.5], [-30.5, 30.5]
      ];
      for (const [cx, cz] of coneSpots) makeCone(cx, cz);

      // 2. Tahta Kasalar (kaldırım ve yol kenarı malzeme yığınları)
      const makeCrate = (x, y, z, size = 0.92) => {
        const g = new THREE.Group();
        const box = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), woodMat);
        box.castShadow = true;
        box.receiveShadow = true;
        const frame1 = new THREE.Mesh(new THREE.BoxGeometry(size + 0.04, 0.12, size + 0.04), woodDarkMat);
        frame1.position.y = size * 0.38;
        const frame2 = frame1.clone();
        frame2.position.y = -size * 0.38;
        g.add(box, frame1, frame2);
        g.position.set(x, y, z);
        this.villageGroup.add(g);
        this.villageBodies.push(new DynamicBody(g, {
          kind: 'crate',
          sound: 'wood',
          mass: 1.35,
          radius: size * 0.56,
          halfHeight: size * 0.5,
          restitution: 0.25,
          friction: 0.82
        }));
      };

      // İkili ve üçlü kasa yığınları (çarpınca şahane devrilirler!)
      makeCrate(-7.2, 0.48, 18.0);
      makeCrate(-7.2, 1.42, 18.0);
      makeCrate(-8.2, 0.48, 18.2);

      makeCrate(13.8, 0.48, -2.5);
      makeCrate(13.8, 1.42, -2.5);

      makeCrate(-31.5, 0.48, 10.0);
      makeCrate(-31.5, 0.48, 11.1);
      makeCrate(-31.5, 1.42, 10.55);

      makeCrate(31.5, 0.48, -10.5);
      makeCrate(31.5, 1.42, -10.5);

      // 3. Metal Tuz / Yakıt Varilleri (yuvarlanan silindirik cisimler)
      const makeBarrel = (x, z) => {
        const g = new THREE.Group();
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.15, 12), barrelMat);
        cyl.castShadow = true;
        const band1 = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.08, 12), barrelBandMat);
        band1.position.y = 0.28;
        const band2 = band1.clone();
        band2.position.y = -0.28;
        g.add(cyl, band1, band2);
        g.position.set(x, 0.58, z);
        this.villageGroup.add(g);
        this.villageBodies.push(new DynamicBody(g, {
          kind: 'barrel',
          sound: 'metal',
          mass: 1.9,
          radius: 0.48,
          halfHeight: 0.58,
          restitution: 0.34,
          friction: 0.88
        }));
      };

      const barrelSpots = [
        [7.4, 17.5], [8.3, 18.0], [-14.2, -3.5], [-14.2, -2.4],
        [24.5, 31.2], [-24.5, -31.2]
      ];
      for (const [bx, bz] of barrelSpots) makeBarrel(bx, bz);

      // 4. Park Bankları (ağır, itince karda kayarak sürüklenir)
      const makeBench = (x, z, rotY) => {
        const g = new THREE.Group();
        const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.62), woodMat);
        seat.position.y = 0.02;
        seat.castShadow = true;
        const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 0.1), woodMat);
        back.position.set(0, 0.36, -0.26);
        back.rotation.x = -0.18;
        const legL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.55, 0.56), ironMat);
        legL.position.set(-0.82, -0.24, 0);
        const legR = legL.clone();
        legR.position.x = 0.82;
        g.add(seat, back, legL, legR);
        g.position.set(x, 0.52, z);
        g.rotation.y = rotY;
        this.villageGroup.add(g);
        this.villageBodies.push(new DynamicBody(g, {
          kind: 'bench',
          sound: 'wood',
          mass: 3.4,
          radius: 0.95,
          halfHeight: 0.5,
          restitution: 0.16,
          friction: 0.78
        }));
      };

      makeBench(-14.6, 5.5, Math.PI * 0.5);
      makeBench(14.6, -5.5, -Math.PI * 0.5);
      makeBench(0, -43.0, 0);

      // 5. Kırmızı Posta Kutuları (ev önlerinde devrilebilir)
      const makeMailbox = (x, z, rotY) => {
        const g = new THREE.Group();
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, 0.12), woodDarkMat);
        post.position.y = -0.05;
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 0.52), redBoxMat);
        box.position.set(0, 0.58, 0.08);
        box.castShadow = true;
        g.add(post, box);
        g.position.set(x, 0.65, z);
        g.rotation.y = rotY;
        this.villageGroup.add(g);
        this.villageBodies.push(new DynamicBody(g, {
          kind: 'mailbox',
          sound: 'metal',
          mass: 0.9,
          radius: 0.35,
          halfHeight: 0.62,
          restitution: 0.3,
          friction: 0.82
        }));
      };

      makeMailbox(-14.8, -16.2, Math.PI * 0.5);
      makeMailbox(14.8, -16.2, -Math.PI * 0.5);
      makeMailbox(-14.8, 16.5, Math.PI * 0.5);
      makeMailbox(14.8, 16.5, -Math.PI * 0.5);
    }

    // Parçalanabilir Kardan Adamlar! Çarpınca 3 kartopu + atkı + şapka + havuç fiziksel olarak etrafa saçılır!
    _buildDestructibleSnowmen() {
      const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.85 });
      const carrotMat = new THREE.MeshLambertMaterial({ color: 0xf97316 });
      const scarfMat = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
      const hatMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
      const coalMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

      const spots = [
        { x: -13.6, z: -11.0 },
        { x: 13.6, z: 11.0 },
        { x: -28.8, z: 28.8 },
        { x: 28.8, z: -28.8 }
      ];

      for (const sp of spots) {
        const parts = [];

        // Alt kartopu
        const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.72, 12, 10), snowMat);
        b1.position.set(sp.x, 0.72, sp.z);
        b1.castShadow = true;
        this.villageGroup.add(b1);
        const body1 = new DynamicBody(b1, {
          kind: 'snowball', sound: 'snow', mass: 1.6, radius: 0.72, halfHeight: 0.72, restitution: 0.35, friction: 0.89
        });

        // Orta gövde kartopu + kömür düğmeler
        const b2Group = new THREE.Group();
        const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.52, 12, 10), snowMat);
        b2.castShadow = true;
        const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.085, 6, 12), scarfMat);
        scarf.rotation.x = Math.PI * 0.5;
        scarf.position.y = 0.38;
        const btn1 = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), coalMat);
        btn1.position.set(0, 0.1, 0.5);
        const btn2 = btn1.clone();
        btn2.position.set(0, -0.1, 0.5);
        b2Group.add(b2, scarf, btn1, btn2);
        b2Group.position.set(sp.x, 1.68, sp.z);
        this.villageGroup.add(b2Group);
        const body2 = new DynamicBody(b2Group, {
          kind: 'snowball', sound: 'snow', mass: 1.0, radius: 0.52, halfHeight: 0.52, restitution: 0.42, friction: 0.9
        });

        // Kafa + havuç burun + silindir şapka
        const b3Group = new THREE.Group();
        const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.37, 10, 8), snowMat);
        b3.castShadow = true;
        const nose = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.44, 6), carrotMat);
        nose.rotation.x = Math.PI * 0.5;
        nose.position.set(0, 0, 0.44);
        const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), coalMat);
        eyeL.position.set(0.13, 0.11, 0.33);
        const eyeR = eyeL.clone();
        eyeR.position.x = -0.13;
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 10), hatMat);
        brim.position.y = 0.34;
        const topHat = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.42, 10), hatMat);
        topHat.position.y = 0.56;
        b3Group.add(b3, nose, eyeL, eyeR, brim, topHat);
        b3Group.position.set(sp.x, 2.38, sp.z);
        this.villageGroup.add(b3Group);
        const body3 = new DynamicBody(b3Group, {
          kind: 'snowball', sound: 'snow', mass: 0.55, radius: 0.38, halfHeight: 0.38, restitution: 0.48, friction: 0.91
        });

        parts.push(body1, body2, body3);
        this.villageBodies.push(body1, body2, body3);
        this.villageSnowmen.push({
          x: sp.x,
          z: sp.z,
          intact: true,
          parts
        });
      }
    }

    // Parlak mavi kaygan "Kara Buz" (Black Ice) yamaları — Tuzlama (T) ile eritilebilir!
    _buildIcePatches() {
      const iceSpecs = [
        { x: 0, z: -22, rx: 4.5, rz: 6.5 },
        { x: -36, z: 0, rx: 5.0, rz: 7.5 },
        { x: 36, z: 0, rx: 5.0, rz: 7.5 },
        { x: 0, z: 36, rx: 7.0, rz: 4.8 }
      ];

      for (const spec of iceSpecs) {
        const geo = new THREE.CircleGeometry(1, 20);
        geo.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshStandardMaterial({
          color: 0x7dd3fc,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.15,
          roughness: 0.08,
          metalness: 0.35,
          transparent: true,
          opacity: 0.52,
          depthWrite: false
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.scale.set(spec.rx, 1, spec.rz);
        mesh.position.set(spec.x, 0.032, spec.z);
        this.villageGroup.add(mesh);

        this.villageIce.push({
          x: spec.x,
          z: spec.z,
          rx: spec.rx,
          rz: spec.rz,
          melt: 0,
          mesh,
          mat
        });
      }
    }

    // === KAR DRİFT PİSTİ FİZİKSEL NESNELERİ (Apex Konileri, Lastik Bariyerler, Kardan Adamlar, Buz Virajları) ===
    _buildDriftTrackProps() {
      const grp = this.driftGroup;
      const coneMat = new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.42 });
      const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
      const darkBaseMat = new THREE.MeshLambertMaterial({ color: 0x1e242b });
      const redTireMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.85 });
      const whiteTireMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 });

      // 1. İç ve dış viraj kenarlarında 16 drift apex konisi
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2 + 0.2;
        const useInner = i % 2 === 0;
        const rx = useInner ? 38.5 * 0.80 : 38.5 * 1.19;
        const rz = useInner ? 34.0 * 0.80 : 34.0 * 1.19;
        const x = Math.cos(ang) * rx;
        const z = Math.sin(ang) * rz;

        const g = new THREE.Group();
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.56), darkBaseMat);
        base.position.y = -0.36;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.72, 10), coneMat);
        cone.position.y = 0.02;
        cone.castShadow = true;
        const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.16, 0.14, 10), stripeMat);
        stripe.position.y = 0.06;
        g.add(base, cone, stripe);
        g.position.set(x, 0.42, z);
        grp.add(g);
        this.driftBodies.push(new DynamicBody(g, {
          kind: 'cone', sound: 'plastic', mass: 0.45, radius: 0.36, halfHeight: 0.4, restitution: 0.45, friction: 0.84
        }));
      }

      // 2. Kırmızı-Beyaz Yarış Lastik Bariyerleri (çarpınca yuvarlanır!)
      const tireGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.42, 14);
      const tireSpots = [
        [-45, -16], [-46, -14.8], [45, 16], [46, 14.8],
        [-22, 41], [-20.8, 41.5], [22, -41], [20.8, -41.5],
        [-18, -14], [18, 14]
      ];
      tireSpots.forEach(([tx, tz], idx) => {
        const mesh = new THREE.Mesh(tireGeo, idx % 2 === 0 ? redTireMat : whiteTireMat);
        mesh.position.set(tx, 0.38, tz);
        mesh.castShadow = true;
        grp.add(mesh);
        this.driftBodies.push(new DynamicBody(mesh, {
          kind: 'barrel', sound: 'plastic', mass: 1.2, radius: 0.56, halfHeight: 0.35, restitution: 0.5, friction: 0.86
        }));
      });

      // 3. Pist ortasında 2 buzlu ekstra kaygan viraj bölgesi
      const iceSpecs = [
        { x: -38.5, z: 0, rx: 5.5, rz: 9.5 },
        { x: 38.5, z: 0, rx: 5.5, rz: 9.5 }
      ];
      for (const spec of iceSpecs) {
        const geo = new THREE.CircleGeometry(1, 20);
        geo.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshStandardMaterial({
          color: 0x7dd3fc,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.18,
          roughness: 0.08,
          metalness: 0.35,
          transparent: true,
          opacity: 0.48,
          depthWrite: false
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.scale.set(spec.rx, 1, spec.rz);
        mesh.position.set(spec.x, 0.032, spec.z);
        grp.add(mesh);
        this.driftIce.push({ x: spec.x, z: spec.z, rx: spec.rx, rz: spec.rz, melt: 0, mesh, mat });
      }
    }

    // Verilen konumda buzlanma şiddetini (0..1) döndürür
    getIceFactorAt(x, z) {
      for (const patch of this.icePatches) {
        if (patch.melt >= 0.95) continue;
        const nx = (x - patch.x) / patch.rx;
        const nz = (z - patch.z) / patch.rz;
        if (nx * nx + nz * nz <= 1.0) {
          return 1 - patch.melt;
        }
      }
      return 0;
    }

    // Tuz serpici (T) açıkken arka tekerlek bölgesindeki buzu eritir
    applySaltAt(x, z, dt) {
      let meltedAny = false;
      for (const patch of this.icePatches) {
        if (patch.melt >= 1) continue;
        const nx = (x - patch.x) / (patch.rx + 2.2);
        const nz = (z - patch.z) / (patch.rz + 2.2);
        if (nx * nx + nz * nz <= 1.0) {
          const prev = patch.melt;
          patch.melt = Math.min(1, patch.melt + dt * 0.72);
          patch.mat.opacity = 0.52 * (1 - patch.melt);
          if (patch.melt >= 0.99) {
            patch.mesh.visible = false;
            if (prev < 0.99) {
              this._pushEvent('ice_melted', null);
            }
          }
          meltedAny = true;
        }
      }
      return meltedAny;
    }

    resetAll() {
      this.knockedCount = 0;
      for (const b of this.bodies) b.reset();
      for (const sm of this.snowmen) sm.intact = true;
      for (const p of this.icePatches) {
        p.melt = 0;
        p.mat.opacity = 0.52;
        p.mesh.visible = true;
      }
      this.events = [];
    }

    // Araç gövdesi ve küreme bıçağıyla tüm dinamik nesnelerin fizik etkileşimini hesapla
    update(dt, truck, world, snowSystem) {
      const fwdX = Math.sin(truck.heading);
      const fwdZ = Math.cos(truck.heading);
      const rightX = -fwdZ;
      const rightZ = fwdX;

      const truckVx = truck.vx;
      const truckVz = truck.vz;
      const truckSpeed = Math.hypot(truckVx, truckVz);

      // Bıçağın dünya üzerindeki 3 çarpışma küresi (sol, orta, sağ) — hassas bıçak itişi için!
      const bladeCenterX = truck.position.x + fwdX * CFG.TRUCK.bladeOffsetZ;
      const bladeCenterZ = truck.position.z + fwdZ * CFG.TRUCK.bladeOffsetZ;
      const yaw = -truck.bladeAngleMode * 0.32;
      const bx = rightX * Math.cos(yaw) + fwdX * Math.sin(yaw);
      const bz = rightZ * Math.cos(yaw) + fwdZ * Math.sin(yaw);

      const hitSpheres = [
        // Araç gövdesi (ön ve arka)
        { x: truck.position.x + fwdX * 1.1, z: truck.position.z + fwdZ * 1.1, r: 1.55, isBlade: false },
        { x: truck.position.x - fwdX * 1.2, z: truck.position.z - fwdZ * 1.2, r: 1.55, isBlade: false },
        // Bıçak 3 nokta
        { x: bladeCenterX, z: bladeCenterZ, r: 1.05, isBlade: true },
        { x: bladeCenterX + bx * 1.65, z: bladeCenterZ + bz * 1.65, r: 0.95, isBlade: true },
        { x: bladeCenterX - bx * 1.65, z: bladeCenterZ - bz * 1.65, r: 0.95, isBlade: true }
      ];

      // Kardan adam bütünlük kontrolü (herhangi bir parçaya çarpılırsa hepsi birden dağılır!)
      for (const sm of this.snowmen) {
        if (!sm.intact) continue;
        for (const hs of hitSpheres) {
          const dx = sm.x - hs.x;
          const dz = sm.z - hs.z;
          const minD = hs.r + 0.85;
          if (dx * dx + dz * dz < minD * minD) {
            sm.intact = false;
            this.knockedCount++;
            const dist = Math.hypot(dx, dz) || 0.1;
            const nx = dx / dist;
            const nz = dz / dist;
            const impactSpd = Math.max(4.5, truckSpeed * 1.25);

            sm.parts.forEach((part, idx) => {
              const spread = (idx - 1) * 0.55;
              const px = nx + rightX * spread;
              const pz = nz + rightZ * spread;
              part.wake(
                px * impactSpd * (0.75 + idx * 0.25) + truckVx * 0.35,
                2.5 + idx * 1.8 + Math.min(3.5, truckSpeed * 0.22),
                pz * impactSpd * (0.75 + idx * 0.25) + truckVz * 0.35,
                (Math.random() - 0.5) * 9,
                (Math.random() - 0.5) * 6,
                (Math.random() - 0.5) * 9
              );
              part.knocked = true;
            });

            // Kar patlaması püskürtüsü
            if (snowSystem) {
              snowSystem.emitBurst(sm.x, 1.4, sm.z, 26);
            }
            this._pushEvent('snowman_smash', { speed: impactSpd });
            truck.applyImpactJolt(0.08, impactSpd * 0.06);
            break;
          }
        }
      }

      // Tüm katı cisimlerin çarpışma ve hareket entegrasyonu
      const gravity = 21.0;
      const lim = CFG.PLAYABLE_LIMIT - 1;
      const bodies = this.bodies;
      const len = bodies.length;

      for (let i = 0; i < len; i++) {
        const b = bodies[i];
        if (!b.active) continue;

        // 1. Araç / bıçak çarpışması
        for (let s = 0; s < hitSpheres.length; s++) {
          const hs = hitSpheres[s];
          if (b.pos.y > 2.65) continue; // Çok havadaysa temas etmez

          const dx = b.pos.x - hs.x;
          const dz = b.pos.z - hs.z;
          const minDist = b.radius + hs.r;
          const distSq = dx * dx + dz * dz;

          if (distSq < minDist * minDist && distSq > 0.00001) {
            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const nz = dz / dist;
            const overlap = minDist - dist;

            // İç içe geçmeyi anında çöz
            b.pos.x += nx * overlap * 1.05;
            b.pos.z += nz * overlap * 1.05;

            // Göreli hız itişi
            const relVx = truckVx - b.vel.x;
            const relVz = truckVz - b.vel.z;
            const closing = relVx * nx + relVz * nz;

            const pushMag = Math.max(2.2, closing * 1.35 + truckSpeed * 0.45);
            const invMass = Math.min(1.6, 1.25 / Math.sqrt(b.mass));

            // Bıçakla vurulunca hafif yukarı zıplar ve yana savrulur!
            const lift = hs.isBlade
              ? Math.min(6.2, (1.4 + truckSpeed * 0.28) * invMass)
              : Math.min(3.5, (0.6 + truckSpeed * 0.14) * invMass);

            b.wake(
              nx * pushMag * invMass,
              lift,
              nz * pushMag * invMass,
              nz * pushMag * 0.85 * invMass + (Math.random() - 0.5) * 3,
              (Math.random() - 0.5) * 4.5,
              -nx * pushMag * 0.85 * invMass + (Math.random() - 0.5) * 3
            );

            if (!b.knocked) {
              b.knocked = true;
              this.knockedCount++;
            }

            if (pushMag > 2.4) {
              this._pushEvent('impact', {
                sound: b.materialSound,
                intensity: Math.min(1, pushMag / 14)
              });
              // Ağır cisimler kamyon süspansiyonunu hafif sarsar ve yavaşlatır
              if (b.mass >= 1.2) {
                truck.applyImpactJolt(b.mass * 0.025, Math.min(0.4, pushMag * 0.02));
                const slow = Math.max(0.86, 1 - b.mass * 0.025);
                truck.vx *= slow;
                truck.vz *= slow;
              }
            }
          }
        }

        if (b.sleeping) continue;

        // 2. Yerçekimi ve doğrusal hareket
        b.vel.y -= gravity * dt;
        b.pos.x += b.vel.x * dt;
        b.pos.y += b.vel.y * dt;
        b.pos.z += b.vel.z * dt;

        // 3. Zemin ve kar yüksekliği teması
        const snowY = snowSystem ? Math.max(0, snowSystem.getSnowDepthAt(b.pos.x, b.pos.z) * 0.35) : 0;
        const floorY = snowY + b.halfHeight * 0.72;

        if (b.pos.y <= floorY) {
          b.pos.y = floorY;
          if (b.vel.y < -1.8) {
            b.vel.y = -b.vel.y * b.restitution;
            if (b.kind === 'snowball' && snowSystem) {
              snowSystem.emitBurst(b.pos.x, b.pos.y, b.pos.z, 5);
            }
          } else {
            b.vel.y = 0;
          }

          // Kar / zemin sürtünmesi
          const groundDrag = Math.pow(b.friction, dt * 60);
          b.vel.x *= groundDrag;
          b.vel.z *= groundDrag;
          b.angVel.multiplyScalar(Math.pow(0.84, dt * 60));

          // Yuvarlanan cisimlerde (kartopu/varil) doğrusal hıza bağlı doğal yuvarlanma
          if (b.kind === 'snowball' || b.kind === 'barrel') {
            b.angVel.x = b.vel.z / b.radius;
            b.angVel.z = -b.vel.x / b.radius;
          }
        } else {
          // Hava sönümlemesi
          b.vel.x *= 1 - 0.15 * dt;
          b.vel.z *= 1 - 0.15 * dt;
        }

        // 4. Harita ve bina çarpışmaları
        if (b.pos.x < -lim) { b.pos.x = -lim; b.vel.x *= -0.5; }
        if (b.pos.x > lim) { b.pos.x = lim; b.vel.x *= -0.5; }
        if (b.pos.z < -lim) { b.pos.z = -lim; b.vel.z *= -0.5; }
        if (b.pos.z > lim) { b.pos.z = lim; b.vel.z *= -0.5; }

        if (world && world.resolveCollisions(b.pos, b.radius)) {
          b.vel.x *= -0.35;
          b.vel.z *= -0.35;
        }

        // 5. Açısal dönüş (takla / yuvarlanma)
        const angSpeed = b.angVel.length();
        if (angSpeed > 0.01) {
          this._tmpAxis.copy(b.angVel).divideScalar(angSpeed);
          this._tmpQuat.setFromAxisAngle(this._tmpAxis, angSpeed * dt);
          b.mesh.quaternion.premultiply(this._tmpQuat);
        }

        b.mesh.position.copy(b.pos);

        // 6. Uyku kontrolü (durmuş cisimler CPU tüketmez)
        if (
          b.pos.y <= floorY + 0.02 &&
          b.vel.lengthSq() < 0.015 &&
          b.angVel.lengthSq() < 0.02
        ) {
          b.vel.set(0, 0, 0);
          b.angVel.set(0, 0, 0);
          b.sleeping = true;
        }
      }

      // 7. Nesne-nesne çarpışmaları (sadece uyanık cisimler etrafındakileri devirir!)
      for (let i = 0; i < len; i++) {
        const a = bodies[i];
        if (!a.active || a.sleeping) continue;
        for (let j = 0; j < len; j++) {
          if (i === j) continue;
          const b = bodies[j];
          if (!b.active) continue;

          const dx = b.pos.x - a.pos.x;
          const dy = b.pos.y - a.pos.y;
          const dz = b.pos.z - a.pos.z;
          const minD = a.radius + b.radius;
          const dSq = dx * dx + dy * dy + dz * dz;

          if (dSq < minD * minD && dSq > 0.0001) {
            const dist = Math.sqrt(dSq);
            const nx = dx / dist;
            const ny = dy / dist;
            const nz = dz / dist;
            const pen = (minD - dist) * 0.5;

            a.pos.x -= nx * pen;
            a.pos.z -= nz * pen;
            b.pos.x += nx * pen;
            b.pos.z += nz * pen;

            const rvx = a.vel.x - b.vel.x;
            const rvy = a.vel.y - b.vel.y;
            const rvz = a.vel.z - b.vel.z;
            const vn = rvx * nx + rvy * ny + rvz * nz;

            if (vn > 0.2) {
              const imp = (1.25 * vn) / (1 / a.mass + 1 / b.mass);
              a.vel.x -= (imp / a.mass) * nx;
              a.vel.y -= (imp / a.mass) * ny * 0.4;
              a.vel.z -= (imp / a.mass) * nz;
              b.wake(
                (imp / b.mass) * nx,
                Math.max(0.6, (imp / b.mass) * ny * 0.5),
                (imp / b.mass) * nz,
                (Math.random() - 0.5) * 4,
                (Math.random() - 0.5) * 3,
                (Math.random() - 0.5) * 4
              );
              if (!b.knocked) {
                b.knocked = true;
                this.knockedCount++;
              }
            }
          }
        }
      }
    }
  }

  window.PhysicsWorld = PhysicsWorld;
})();
