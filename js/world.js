// Estetik ve gerçekçi kış kasabası: sırtlı Alp dağları, ahşap dokulu kulübeler, katmanlı karlı çamlar, fener haleleri ve baca dumanı
(function () {
  const CFG = window.GAME_CONFIG;

  class WinterWorld {
    constructor(scene, snowSystem) {
      this.scene = scene;
      this.snowSystem = snowSystem;
      this.mapId = 'village';

      this.villageGroup = new THREE.Group();
      this.driftGroup = new THREE.Group();
      this.driftGroup.visible = false;
      this.scene.add(this.villageGroup, this.driftGroup);

      this.villageColliders = [];
      this.driftColliders = [];
      this.colliders = this.villageColliders;

      this.windowMaterials = [];
      this.lampHalos = [];
      this.lampLights = [];
      this.driftLights = [];
      this.chimneyTops = [];
      this.fairyLights = [];
      this._driftBuilt = false;
      this._lastLightingMode = 'sunset';

      this._buildAlpineMountainRing();
      this._buildHouses();
      this._buildChimneySmoke();
      this._buildTrees();
      this._buildFestiveTrees();
      this._buildStreetLamps();
      this._buildRoadMarkers();
    }

    setMap(mapId) {
      this.mapId = mapId;
      if (mapId === 'drift_track' && !this._driftBuilt) {
        this._buildDriftTrackScenery();
        this._driftBuilt = true;
      }
      this.villageGroup.visible = mapId === 'village';
      this.driftGroup.visible = mapId === 'drift_track';
      this.colliders = mapId === 'drift_track' ? this.driftColliders : this.villageColliders;
      this.setLightingMode(this._lastLightingMode);
    }

    // 360 derece doğal sırtlı ve karlı Alp dağ silsilesi (tek mesh = süper hızlı!)
    _buildAlpineMountainRing() {
      const segsAround = 144;
      const segsRadial = 10;
      const innerR = 76;
      const outerR = 165;

      const vertCount = (segsAround + 1) * (segsRadial + 1);
      const positions = new Float32Array(vertCount * 3);
      const colors = new Float32Array(vertCount * 3);
      const indices = [];

      const ridgeNoise = (ang, radT) => {
        const a = ang;
        const n1 = Math.abs(Math.sin(a * 3.0 + 0.4));
        const n2 = Math.abs(Math.cos(a * 7.0 - 1.1)) * 0.55;
        const n3 = Math.abs(Math.sin(a * 13.0 + radT * 2.5)) * 0.25;
        const n4 = Math.sin(a * 23.0 + 0.8) * 0.10;
        return n1 + n2 + n3 + n4;
      };

      const rockCol = new THREE.Color(0x415066);
      const slopeCol = new THREE.Color(0x697c96);
      const snowCol = new THREE.Color(0xe6eff8);
      const tmpCol = new THREE.Color();

      let ptr = 0;
      for (let r = 0; r <= segsRadial; r++) {
        const rt = r / segsRadial; // 0 = iç etek, 1 = dış etek
        const radius = innerR + (outerR - innerR) * rt;
        // Ortada yükselen doğal dağ sırt profili
        const profile = Math.sin(rt * Math.PI);
        const ridgeSharp = Math.pow(profile, 0.85);

        for (let s = 0; s <= segsAround; s++) {
          const ang = (s / segsAround) * Math.PI * 2;
          const x = Math.cos(ang) * radius;
          const z = Math.sin(ang) * radius;

          const noise = ridgeNoise(ang, rt);
          const h = rt === 0 || rt === 1 ? -1.5 : -0.8 + ridgeSharp * (10.0 + noise * 22.0);

          positions[ptr * 3] = x;
          positions[ptr * 3 + 1] = h;
          positions[ptr * 3 + 2] = z;

          // Yüksekliğe göre kayalık etek -> karlı zirve renk geçişi
          const snowFactor = Math.max(0, Math.min(1, (h - 7.0) / 14.0 + Math.sin(ang * 11) * 0.12));
          if (snowFactor < 0.4) {
            tmpCol.lerpColors(rockCol, slopeCol, snowFactor / 0.4);
          } else {
            tmpCol.lerpColors(slopeCol, snowCol, (snowFactor - 0.4) / 0.6);
          }

          colors[ptr * 3] = tmpCol.r;
          colors[ptr * 3 + 1] = tmpCol.g;
          colors[ptr * 3 + 2] = tmpCol.b;
          ptr++;
        }
      }

      const stride = segsAround + 1;
      for (let r = 0; r < segsRadial; r++) {
        for (let s = 0; s < segsAround; s++) {
          const a = r * stride + s;
          const b = a + 1;
          const c = (r + 1) * stride + s;
          const d = c + 1;
          indices.push(a, c, b);
          indices.push(b, c, d);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.02,
        flatShading: true
      });

      const mountainMesh = new THREE.Mesh(geo, mat);
      this.scene.add(mountainMesh);
    }

    _buildHouses() {
      const PT = window.ProceduralTextures;
      const woodBump = PT.createWoodBump();
      const stoneTex = PT.createStoneWall();
      const brickTex = PT.createBrickTexture();
      const shadowTex = PT.createContactShadowTexture();

      const houseSpecs = [
        // İç bloklar (daha doğal İskandinav / dağ evi paleti)
        { x: -20, z: -20, rot: 0, color: 0xa6463a, w: 7.6, d: 6.2, h: 4.4 },
        { x: -20, z: 20, rot: Math.PI, color: 0x3f5e78, w: 8.2, d: 6.4, h: 4.5 },
        { x: 20, z: -20, rot: 0, color: 0xb67a3e, w: 7.8, d: 6.0, h: 4.4 },
        { x: 20, z: 20, rot: Math.PI, color: 0x486650, w: 7.6, d: 6.4, h: 4.3 },
        // Dış kuzey
        { x: -34, z: -51, rot: 0, color: 0x8f4148, w: 8.4, d: 6.2, h: 4.5 },
        { x: -12, z: -51, rot: 0, color: 0x425e73, w: 7.4, d: 5.8, h: 4.2 },
        { x: 14, z: -51, rot: 0, color: 0xa86f38, w: 8.0, d: 6.0, h: 4.5 },
        { x: 35, z: -51, rot: 0, color: 0x52694f, w: 7.6, d: 6.2, h: 4.3 },
        // Dış güney
        { x: -32, z: 51, rot: Math.PI, color: 0x466277, w: 8.0, d: 6.0, h: 4.3 },
        { x: 30, z: 51, rot: Math.PI, color: 0x9e4b3c, w: 8.4, d: 6.2, h: 4.4 },
        // Dış batı & doğu
        { x: -51, z: -14, rot: Math.PI * 0.5, color: 0xb0783f, w: 7.8, d: 6.0, h: 4.4 },
        { x: -51, z: 16, rot: Math.PI * 0.5, color: 0x4f6857, w: 7.4, d: 6.2, h: 4.2 },
        { x: 51, z: -15, rot: -Math.PI * 0.5, color: 0x954442, w: 7.8, d: 6.0, h: 4.4 },
        { x: 51, z: 15, rot: -Math.PI * 0.5, color: 0x415e73, w: 8.0, d: 6.2, h: 4.3 }
      ];

      const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.92 });
      const timberMat = new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.85 });
      const roofDarkMat = new THREE.MeshStandardMaterial({ color: 0x362b26, roughness: 0.86 });
      const roofSnowMat = new THREE.MeshStandardMaterial({ color: 0xecf3fa, roughness: 0.72, metalness: 0.04 });
      const chimneyMat = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.9 });
      const doorMat = new THREE.MeshStandardMaterial({ color: 0x4f2e1d, roughness: 0.72 });
      const icicleMat = new THREE.MeshStandardMaterial({
        color: 0xdaf0ff,
        roughness: 0.12,
        metalness: 0.15,
        transparent: true,
        opacity: 0.82
      });
      const winMat = new THREE.MeshStandardMaterial({
        color: 0xffebb8,
        emissive: 0xffaa38,
        emissiveIntensity: 0.65,
        roughness: 0.18,
        metalness: 0.25
      });
      this.windowMaterials.push(winMat);

      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.45,
        depthWrite: false
      });

      const addFramedWindow = (parent, x, y, z, rotY) => {
        const wg = new THREE.Group();
        wg.position.set(x, y, z);
        wg.rotation.y = rotY;
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.44, 1.32, 0.16), timberMat);
        const glass = new THREE.Mesh(new THREE.BoxGeometry(1.22, 1.1, 0.18), winMat);
        const barV = new THREE.Mesh(new THREE.BoxGeometry(0.075, 1.14, 0.2), timberMat);
        const barH = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.075, 0.2), timberMat);
        const sill = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.14, 0.30), roofSnowMat);
        sill.position.set(0, -0.66, 0.07);
        wg.add(frame, glass, barV, barH, sill);
        parent.add(wg);
      };

      // Gerçekçi kırma/beşik çatı oluşturucu (iki eğimli ahşap + üstünde kalın kar tabakası + saçak sarkıtları)
      const buildGableRoof = (w, d, h) => {
        const rg = new THREE.Group();
        const roofH = 2.45;
        const overhangW = w + 1.0;
        const halfD = d * 0.5 + 0.55;
        const slopeLen = Math.hypot(halfD, roofH);
        const slopeAng = Math.atan2(roofH, halfD);

        // İki çatı eğimi (ön ve arka)
        for (const side of [-1, 1]) {
          const panel = new THREE.Group();
          panel.position.set(0, h + roofH * 0.5, side * halfD * 0.5);
          panel.rotation.x = side * slopeAng;

          const under = new THREE.Mesh(new THREE.BoxGeometry(overhangW, 0.16, slopeLen), roofDarkMat);
          under.castShadow = true;
          const snowLayer = new THREE.Mesh(new THREE.BoxGeometry(overhangW + 0.08, 0.24, slopeLen + 0.06), roofSnowMat);
          snowLayer.position.y = 0.18;
          snowLayer.castShadow = true;
          snowLayer.receiveShadow = true;

          panel.add(under, snowLayer);
          rg.add(panel);

          // Saçak altı küçük buz sarkıtları
          for (let ix = -w * 0.42; ix <= w * 0.42; ix += 1.4) {
            const icicle = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.32 + (Math.abs(ix) % 0.18), 5), icicleMat);
            icicle.rotation.x = Math.PI;
            icicle.position.set(ix, h - 0.15, side * (d * 0.5 + 0.42));
            rg.add(icicle);
          }
        }

        // Çatı mahya (tepe) kar sırtı
        const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, overhangW + 0.06, 6), roofSnowMat);
        ridge.rotation.z = Math.PI * 0.5;
        ridge.position.y = h + roofH + 0.12;
        rg.add(ridge);

        return { rg, roofH };
      };

      // Ahşap renk dokusu önbelleği
      const woodMatCache = new Map();

      for (const spec of houseSpecs) {
        const g = new THREE.Group();
        g.position.set(spec.x, 0, spec.z);
        g.rotation.y = spec.rot;

        // Yumuşak zemin temas gölgesi
        const cs = new THREE.Mesh(new THREE.PlaneGeometry(spec.w * 1.48, spec.d * 1.52), shadowMat);
        cs.rotation.x = -Math.PI / 2;
        cs.position.y = 0.04;
        g.add(cs);

        // Taş temel kaide
        const base = new THREE.Mesh(new THREE.BoxGeometry(spec.w + 0.3, 0.85, spec.d + 0.3), stoneMat);
        base.position.y = 0.425;
        base.receiveShadow = true;
        g.add(base);

        // Ahşap kaplamalı ev gövdesi
        let bodyMat = woodMatCache.get(spec.color);
        if (!bodyMat) {
          bodyMat = new THREE.MeshStandardMaterial({
            map: PT.createWoodPlanks(spec.color),
            bumpMap: woodBump,
            bumpScale: 0.045,
            roughness: 0.84
          });
          woodMatCache.set(spec.color, bodyMat);
        }

        const wallH = spec.h - 0.7;
        const body = new THREE.Mesh(new THREE.BoxGeometry(spec.w, wallH, spec.d), bodyMat);
        body.position.y = 0.7 + wallH * 0.5;
        body.castShadow = true;
        body.receiveShadow = true;
        g.add(body);

        // Beşik çatı yan üçgen duvarları (gable walls)
        const gableShape = new THREE.Shape();
        gableShape.moveTo(-spec.d * 0.5, 0);
        gableShape.lineTo(spec.d * 0.5, 0);
        gableShape.lineTo(0, 2.45);
        gableShape.closePath();
        const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: spec.w - 0.04, bevelEnabled: false });
        gableGeo.rotateY(Math.PI * 0.5);
        gableGeo.translate(-(spec.w - 0.04) * 0.5, spec.h, 0);
        const gableMesh = new THREE.Mesh(gableGeo, bodyMat);
        gableMesh.castShadow = true;
        g.add(gableMesh);

        // Köşe ahşap kolonları
        const cornerGeo = new THREE.BoxGeometry(0.24, wallH + 0.1, 0.24);
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const col = new THREE.Mesh(cornerGeo, timberMat);
            col.position.set(sx * (spec.w * 0.5 - 0.02), 0.7 + wallH * 0.5, sz * (spec.d * 0.5 - 0.02));
            g.add(col);
          }
        }

        // Beşik çatı + kar + sarkıtlar
        const { rg, roofH } = buildGableRoof(spec.w, spec.d, spec.h);
        g.add(rg);

        // Kapı + ahşap direkli sundurma
        const door = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.15, 0.16), doorMat);
        door.position.set(0, 1.45, spec.d * 0.5 + 0.04);
        const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.36, 2.28, 0.12), timberMat);
        doorFrame.position.set(0, 1.48, spec.d * 0.5 + 0.02);
        const porch = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.22, 1.05), roofSnowMat);
        porch.position.set(0, 2.72, spec.d * 0.5 + 0.48);
        porch.rotation.x = 0.22;
        const postGeo = new THREE.BoxGeometry(0.12, 2.1, 0.12);
        const postL = new THREE.Mesh(postGeo, timberMat);
        postL.position.set(-0.92, 1.55, spec.d * 0.5 + 0.85);
        const postR = postL.clone();
        postR.position.x = 0.92;
        g.add(doorFrame, door, porch, postL, postR);

        // Çerçeveli sıcak pencereler
        addFramedWindow(g, -spec.w * 0.28, spec.h * 0.58, spec.d * 0.5 + 0.02, 0);
        addFramedWindow(g, spec.w * 0.28, spec.h * 0.58, spec.d * 0.5 + 0.02, 0);
        addFramedWindow(g, spec.w * 0.5 + 0.02, spec.h * 0.58, 0, Math.PI * 0.5);
        addFramedWindow(g, -spec.w * 0.5 - 0.02, spec.h * 0.58, 0, -Math.PI * 0.5);

        // Tuğla baca
        const chimLocalX = spec.w * 0.26;
        const chimLocalZ = -spec.d * 0.16;
        const chimTopY = spec.h + roofH + 0.85;
        const chim = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.2, 0.92), chimneyMat);
        chim.position.set(chimLocalX, spec.h + roofH - 0.25, chimLocalZ);
        const chimCap = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 1.1), roofSnowMat);
        chimCap.position.set(chimLocalX, chimTopY, chimLocalZ);
        g.add(chim, chimCap);

        this.villageGroup.add(g);

        const wx = spec.x + chimLocalX * Math.cos(spec.rot) + chimLocalZ * Math.sin(spec.rot);
        const wz = spec.z - chimLocalX * Math.sin(spec.rot) + chimLocalZ * Math.cos(spec.rot);
        this.chimneyTops.push({ x: wx, y: chimTopY + 0.2, z: wz });

        const halfX = (Math.abs(Math.cos(spec.rot)) * spec.w + Math.abs(Math.sin(spec.rot)) * spec.d) * 0.5 + 0.55;
        const halfZ = (Math.abs(Math.sin(spec.rot)) * spec.w + Math.abs(Math.cos(spec.rot)) * spec.d) * 0.5 + 0.55;
        this.villageColliders.push({
          type: 'box',
          minX: spec.x - halfX,
          maxX: spec.x + halfX,
          minZ: spec.z - halfZ,
          maxZ: spec.z + halfZ
        });
      }
    }

    _buildChimneySmoke() {
      const puffsPerChimney = 6;
      const total = this.chimneyTops.length * puffsPerChimney;
      const positions = new Float32Array(total * 3);
      this.smokeMeta = [];

      for (let c = 0; c < this.chimneyTops.length; c++) {
        const top = this.chimneyTops[c];
        for (let p = 0; p < puffsPerChimney; p++) {
          const idx = c * puffsPerChimney + p;
          const phase = p / puffsPerChimney;
          this.smokeMeta.push({
            origin: top,
            age: phase * 5.0,
            maxAge: 5.0,
            driftSeed: Math.random() * Math.PI * 2
          });
          positions[idx * 3] = top.x;
          positions[idx * 3 + 1] = top.y + phase * 5.6;
          positions[idx * 3 + 2] = top.z;
        }
      }

      const smokeTex = window.ProceduralTextures.createSoftDotTexture('rgba(235, 242, 250, 0.72)', 'rgba(220, 230, 244, 0.25)');
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

      const mat = new THREE.PointsMaterial({
        size: 2.3,
        map: smokeTex,
        transparent: true,
        opacity: 0.38,
        depthWrite: false
      });

      this.smokePoints = new THREE.Points(geo, mat);
      this.villageGroup.add(this.smokePoints);
    }

    // 4 katmanlı organik ladin/çam ağaçları + her katta doğal kar örtüsü + zemin temas gölgesi!
    _buildTrees() {
      const treePositions = [];
      let seed = 4219;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };

      const isClearSpot = (x, z) => {
        if (this.snowSystem.classifyPoint(x, z) !== 0) return false;
        if (Math.hypot(x + 17.8, z) < 4.8 || Math.hypot(x - 17.8, z) < 4.8) return false;
        for (const c of this.colliders) {
          if (c.type === 'box') {
            if (x > c.minX - 2.9 && x < c.maxX + 2.9 && z > c.minZ - 2.9 && z < c.maxZ + 2.9) {
              return false;
            }
          }
        }
        for (const p of treePositions) {
          if (Math.hypot(x - p.x, z - p.z) < 4.6) return false;
        }
        return true;
      };

      const fixedTrees = [
        [-23, -7], [-23, 8], [23, -7], [23, 8],
        [-12, -23], [12, -23], [-12, 23], [12, 23]
      ];
      for (const [fx, fz] of fixedTrees) {
        if (isClearSpot(fx, fz)) {
          treePositions.push({ x: fx, z: fz, s: 0.95 + rand() * 0.35, tilt: (rand() - 0.5) * 0.06 });
        }
      }

      for (let attempt = 0; attempt < 280 && treePositions.length < 80; attempt++) {
        const x = (rand() - 0.5) * 114;
        const z = (rand() - 0.5) * 114;
        if (isClearSpot(x, z)) {
          treePositions.push({ x, z, s: 0.78 + rand() * 0.58, tilt: (rand() - 0.5) * 0.07 });
        }
      }

      const count = treePositions.length;
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3322, roughness: 0.95 });
      const pineDarkMat = new THREE.MeshStandardMaterial({ color: 0x1d4334, roughness: 0.88 });
      const pineMidMat = new THREE.MeshStandardMaterial({ color: 0x265441, roughness: 0.86 });
      const snowMat = new THREE.MeshStandardMaterial({ color: 0xeaf2fa, roughness: 0.76, metalness: 0.03 });
      const shadowMat = new THREE.MeshBasicMaterial({
        map: window.ProceduralTextures.createContactShadowTexture(),
        transparent: true,
        opacity: 0.42,
        depthWrite: false
      });

      const trunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.24, 0.4, 2.0, 7), trunkMat, count);
      const t1Inst = new THREE.InstancedMesh(new THREE.ConeGeometry(2.25, 2.4, 9), pineDarkMat, count);
      const t2Inst = new THREE.InstancedMesh(new THREE.ConeGeometry(1.82, 2.25, 9), pineMidMat, count);
      const t3Inst = new THREE.InstancedMesh(new THREE.ConeGeometry(1.36, 2.0, 8), pineDarkMat, count);
      const t4Inst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.86, 1.6, 8), pineMidMat, count);

      // Her dal katmanına yaslanan ince organik kar şapkaları
      const s1Inst = new THREE.InstancedMesh(new THREE.ConeGeometry(1.92, 0.95, 9), snowMat, count);
      const s2Inst = new THREE.InstancedMesh(new THREE.ConeGeometry(1.48, 0.9, 9), snowMat, count);
      const s3Inst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.92, 0.95, 8), snowMat, count);
      const shGeo = new THREE.PlaneGeometry(4.4, 4.4);
      shGeo.rotateX(-Math.PI / 2);
      const shInst = new THREE.InstancedMesh(shGeo, shadowMat, count);

      t1Inst.castShadow = true;
      t2Inst.castShadow = true;
      t3Inst.castShadow = true;

      const dummy = new THREE.Object3D();
      for (let i = 0; i < count; i++) {
        const p = treePositions[i];
        const s = p.s;

        dummy.rotation.set(0, 0, 0);
        dummy.position.set(p.x, 0.04, p.z);
        dummy.scale.set(s, 1, s);
        dummy.updateMatrix();
        shInst.setMatrixAt(i, dummy.matrix);

        dummy.rotation.set(p.tilt, i * 1.17, p.tilt * 0.7);
        dummy.scale.set(s, s, s);

        dummy.position.set(p.x, 1.0 * s, p.z);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(p.x, 2.35 * s, p.z);
        dummy.updateMatrix();
        t1Inst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(p.x, 3.0 * s, p.z);
        dummy.updateMatrix();
        s1Inst.setMatrixAt(i, dummy.matrix);

        dummy.rotation.y += 0.45;
        dummy.position.set(p.x, 3.75 * s, p.z);
        dummy.updateMatrix();
        t2Inst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(p.x, 4.35 * s, p.z);
        dummy.updateMatrix();
        s2Inst.setMatrixAt(i, dummy.matrix);

        dummy.rotation.y += 0.5;
        dummy.position.set(p.x, 5.0 * s, p.z);
        dummy.updateMatrix();
        t3Inst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(p.x, 6.0 * s, p.z);
        dummy.updateMatrix();
        t4Inst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(p.x, 6.42 * s, p.z);
        dummy.updateMatrix();
        s3Inst.setMatrixAt(i, dummy.matrix);

        this.villageColliders.push({ type: 'circle', x: p.x, z: p.z, r: 0.92 * s });
      }

      this.villageGroup.add(shInst, trunkInst, t1Inst, t2Inst, t3Inst, t4Inst, s1Inst, s2Inst, s3Inst);
    }

    _buildFestiveTrees() {
      const pineMat = new THREE.MeshStandardMaterial({ color: 0x184231, roughness: 0.84 });
      const snowMat = new THREE.MeshStandardMaterial({ color: 0xeef5fc, roughness: 0.75 });
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3322, roughness: 0.92 });
      const starMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
      const bulbColors = [0xff595e, 0xffca3a, 0x38bdf8, 0xf472b6];

      const spots = [[-17.8, 0], [17.8, 0]];
      for (const [x, z] of spots) {
        const g = new THREE.Group();
        g.position.set(x, 0, z);

        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.52, 1.8, 8), trunkMat);
        trunk.position.y = 0.9;
        const c1 = new THREE.Mesh(new THREE.ConeGeometry(2.7, 3.2, 10), pineMat);
        c1.position.y = 2.9;
        c1.castShadow = true;
        const c2 = new THREE.Mesh(new THREE.ConeGeometry(2.15, 2.9, 10), pineMat);
        c2.position.y = 4.7;
        c2.castShadow = true;
        const c3 = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.5, 9), pineMat);
        c3.position.y = 6.4;
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.2, 9), snowMat);
        cap.position.y = 7.45;

        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), starMat);
        star.position.y = 8.45;
        g.add(trunk, c1, c2, c3, cap, star);

        const bulbGeo = new THREE.SphereGeometry(0.14, 7, 7);
        for (let k = 0; k < 22; k++) {
          const t = k / 22;
          const y = 1.9 + t * 5.8;
          const rad = (1 - t) * 2.25 + 0.35;
          const ang = k * 1.45;
          const bMat = new THREE.MeshBasicMaterial({ color: bulbColors[k % bulbColors.length] });
          const bulb = new THREE.Mesh(bulbGeo, bMat);
          bulb.position.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
          g.add(bulb);
          this.fairyLights.push({ mesh: bulb, phase: k * 0.7 });
        }

        this.villageGroup.add(g);
        this.villageColliders.push({ type: 'circle', x, z, r: 1.55 });
      }
    }

    _buildStreetLamps() {
      const lampSpots = [
        [-28, -28.5], [28, -28.5], [-28, 28.5], [28, 28.5],
        [-14.8, -11.5], [14.8, -11.5], [-14.8, 11.5], [14.8, 11.5],
        [-43.5, 0], [43.5, 0], [0, -43.5], [0, 43.5]
      ];

      const poleMat = new THREE.MeshStandardMaterial({ color: 0x222933, roughness: 0.45, metalness: 0.6 });
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xffe8ad });
      const haloTex = window.ProceduralTextures.createSoftDotTexture('rgba(255, 204, 112, 0.95)', 'rgba(255, 180, 90, 0.35)');
      const poleGeo = new THREE.CylinderGeometry(0.10, 0.17, 5.6, 8);
      const baseGeo = new THREE.CylinderGeometry(0.24, 0.3, 0.7, 8);
      const headGeo = new THREE.SphereGeometry(0.32, 10, 8);
      const capGeo = new THREE.ConeGeometry(0.58, 0.28, 8);

      for (let i = 0; i < lampSpots.length; i++) {
        const [x, z] = lampSpots[i];
        const g = new THREE.Group();
        g.position.set(x, 0, z);

        const base = new THREE.Mesh(baseGeo, poleMat);
        base.position.y = 0.35;
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.y = 2.8;
        const bulb = new THREE.Mesh(headGeo, glowMat);
        bulb.position.y = 5.5;
        const cap = new THREE.Mesh(capGeo, poleMat);
        cap.position.y = 5.82;
        g.add(base, pole, bulb, cap);

        const haloMat = new THREE.SpriteMaterial({
          map: haloTex,
          transparent: true,
          opacity: 0.25,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const halo = new THREE.Sprite(haloMat);
        halo.position.y = 5.5;
        halo.scale.set(3.8, 3.8, 1);
        g.add(halo);
        this.lampHalos.push(haloMat);

        if (i >= 4 && i < 8) {
          const pl = new THREE.PointLight(0xffb55a, 0, 26, 1.65);
          pl.position.set(x, 5.2, z);
          this.villageGroup.add(pl);
          this.lampLights.push(pl);
        }

        this.villageGroup.add(g);
        this.villageColliders.push({ type: 'circle', x, z, r: 0.42 });
      }
    }

    _buildRoadMarkers() {
      const R = CFG.ROADS;
      const lc = R.loopCenter;
      const outEdge = lc + R.loopWidth * 0.5 + 0.7;
      const inEdge = lc - R.loopWidth * 0.5 - 0.7;
      const aveEdge = R.centerAveWidth * 0.5 + 0.7;
      const spots = [];

      for (let v = -36; v <= 36; v += 12) {
        spots.push([v, -outEdge], [v, outEdge], [-outEdge, v], [outEdge, v]);
      }
      for (const s of [-1, 1]) {
        spots.push([s * aveEdge, -22], [s * aveEdge, 22]);
        spots.push([s * inEdge, -16], [s * inEdge, 16]);
      }

      const poleGeo = new THREE.CylinderGeometry(0.055, 0.055, 1.35, 6);
      const tipGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.28, 6);
      const poleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
      const tipMat = new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xea580c,
        emissiveIntensity: 0.45,
        roughness: 0.3
      });

      const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, spots.length);
      const tipInst = new THREE.InstancedMesh(tipGeo, tipMat, spots.length);
      const dummy = new THREE.Object3D();

      for (let i = 0; i < spots.length; i++) {
        const [x, z] = spots[i];
        dummy.position.set(x, 0.68, z);
        dummy.updateMatrix();
        poleInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(x, 1.2, z);
        dummy.updateMatrix();
        tipInst.setMatrixAt(i, dummy.matrix);
      }

      this.villageGroup.add(poleInst, tipInst);
    }

    // === ÖZEL KAR DRİFT PİSTİ HARİTASI (Start Kemeri, Çelik Bariyerler, Projektörler, Tribünler, Çam Ormanı) ===
    _buildDriftTrackScenery() {
      const grp = this.driftGroup;
      const cols = this.driftColliders;
      const PT = window.ProceduralTextures;

      // 1. Işıklı Start / Finiş Drift Kemeri (z = 34 güney düzlüğünü dik keser — araç rahatça altından geçer!)
      const archG = new THREE.Group();
      archG.position.set(6, 0, 34);
      archG.rotation.y = Math.PI * 0.5;
      const trussMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.7 });
      const neonCyan = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      const neonAmber = new THREE.MeshBasicMaterial({ color: 0xf97316 });

      for (const sx of [-1, 1]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 7.6, 0.95), trussMat);
        pillar.position.set(sx * 9.2, 3.8, 0);
        pillar.castShadow = true;
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.02, 5.4, 0.14), neonAmber);
        stripe.position.set(sx * 9.2, 3.8, 0.46);
        const stripeB = stripe.clone();
        stripeB.position.z = -0.46;
        archG.add(pillar, stripe, stripeB);
        // Kemer 90 derece döndüğü için direkler (6, 34 ± 9.2) noktalarındadır
        cols.push({ type: 'circle', x: 6, z: 34 - sx * 9.2, r: 0.8 });
      }

      // Üst tabela ("❄️ KAR DRİFT PİSTİ ❄️")
      const signC = document.createElement('canvas');
      signC.width = 512;
      signC.height = 112;
      const sctx = signC.getContext('2d');
      const sg = sctx.createLinearGradient(0, 0, 512, 0);
      sg.addColorStop(0, '#0f172a');
      sg.addColorStop(0.5, '#1e293b');
      sg.addColorStop(1, '#0f172a');
      sctx.fillStyle = sg;
      sctx.fillRect(0, 0, 512, 112);
      sctx.strokeStyle = '#38bdf8';
      sctx.lineWidth = 6;
      sctx.strokeRect(4, 4, 504, 104);
      sctx.fillStyle = '#fde68a';
      sctx.font = '900 42px Segoe UI, sans-serif';
      sctx.textAlign = 'center';
      sctx.textBaseline = 'middle';
      sctx.fillText('KAR DRİFT PİSTİ', 256, 58);
      const signTex = new THREE.CanvasTexture(signC);
      signTex.encoding = THREE.sRGBEncoding;

      const beam = new THREE.Mesh(new THREE.BoxGeometry(19.4, 1.9, 1.15), trussMat);
      beam.position.set(0, 7.4, 0);
      const signFront = new THREE.Mesh(new THREE.PlaneGeometry(17.8, 1.65), new THREE.MeshBasicMaterial({ map: signTex }));
      signFront.position.set(0, 7.4, 0.59);
      const signBack = signFront.clone();
      signBack.position.z = -0.59;
      signBack.rotation.y = Math.PI;
      const neonTop = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.14, 1.22), neonCyan);
      neonTop.position.set(0, 8.42, 0);
      archG.add(beam, signFront, signBack, neonTop);
      grp.add(archG);

      // 2. Pist Dış Çevresi Metal Bariyerler (BMW videosundaki pist korkuluğu!)
      const railMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.32, metalness: 0.78 });
      const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6, metalness: 0.5 });
      const railSegs = 56;
      const rxOut = 38.5 * 1.29;
      const rzOut = 34.0 * 1.29;
      const postGeo = new THREE.BoxGeometry(0.18, 1.1, 0.18);

      for (let i = 0; i < railSegs; i++) {
        const a1 = (i / railSegs) * Math.PI * 2;
        const a2 = ((i + 1) / railSegs) * Math.PI * 2;
        const x1 = Math.cos(a1) * rxOut;
        const z1 = Math.sin(a1) * rzOut;
        const x2 = Math.cos(a2) * rxOut;
        const z2 = Math.sin(a2) * rzOut;
        const mx = (x1 + x2) * 0.5;
        const mz = (z1 + z2) * 0.5;
        const len = Math.hypot(x2 - x1, z2 - z1);
        const ang = Math.atan2(x2 - x1, z2 - z1);

        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, len + 0.12), railMat);
        rail.position.set(mx, 0.72, mz);
        rail.rotation.y = ang;
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(x1, 0.55, z1);
        grp.add(rail, post);
      }

      // 2b. Karın üstünden net görünen 3D Kırmızı-Beyaz Yarış Apex Bordürleri!
      const curbRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 });
      const curbWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });
      const curbSegs = 44;
      const rxIn = 38.5 * 0.77;
      const rzIn = 34.0 * 0.77;
      for (let i = 0; i < curbSegs; i++) {
        const a1 = (i / curbSegs) * Math.PI * 2;
        const a2 = ((i + 1) / curbSegs) * Math.PI * 2;
        const mx = Math.cos((a1 + a2) * 0.5) * rxIn;
        const mz = Math.sin((a1 + a2) * 0.5) * rzIn;
        // Orta bağlantı yolunun geçişlerini açık bırak
        if (Math.abs(mx) < 8.0) continue;
        const x1 = Math.cos(a1) * rxIn, z1 = Math.sin(a1) * rzIn;
        const x2 = Math.cos(a2) * rxIn, z2 = Math.sin(a2) * rzIn;
        const len = Math.hypot(x2 - x1, z2 - z1);
        const ang = Math.atan2(x2 - x1, z2 - z1);
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.24, len + 0.08), i % 2 === 0 ? curbRedMat : curbWhiteMat);
        curb.position.set(mx, 0.16, mz);
        curb.rotation.y = ang;
        grp.add(curb);
      }

      // 3. Merkez Donut Adasında Dev Işıklı Festival Çam Ağacı!
      const centerTree = new THREE.Group();
      const pineMat = new THREE.MeshStandardMaterial({ color: 0x164030, roughness: 0.82 });
      const snowMat = new THREE.MeshStandardMaterial({ color: 0xedf5fc, roughness: 0.72 });
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3322, roughness: 0.92 });
      const bulbColors = [0xff595e, 0xffca3a, 0x38bdf8, 0xf472b6, 0x34d399];

      const ctTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 2.2, 8), trunkMat);
      ctTrunk.position.y = 1.1;
      const cc1 = new THREE.Mesh(new THREE.ConeGeometry(3.5, 4.0, 10), pineMat);
      cc1.position.y = 3.5;
      cc1.castShadow = true;
      const cc2 = new THREE.Mesh(new THREE.ConeGeometry(2.75, 3.6, 10), pineMat);
      cc2.position.y = 5.8;
      cc2.castShadow = true;
      const cc3 = new THREE.Mesh(new THREE.ConeGeometry(1.9, 3.0, 10), pineMat);
      cc3.position.y = 7.9;
      const ccCap = new THREE.Mesh(new THREE.ConeGeometry(1.05, 1.4, 10), snowMat);
      ccCap.position.y = 9.2;
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
      star.position.y = 10.4;
      centerTree.add(ctTrunk, cc1, cc2, cc3, ccCap, star);

      const bulbGeo = new THREE.SphereGeometry(0.17, 7, 7);
      for (let k = 0; k < 32; k++) {
        const t = k / 32;
        const y = 2.2 + t * 7.2;
        const rad = (1 - t) * 2.95 + 0.45;
        const ang = k * 1.4;
        const bulb = new THREE.Mesh(bulbGeo, new THREE.MeshBasicMaterial({ color: bulbColors[k % bulbColors.length] }));
        bulb.position.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
        centerTree.add(bulb);
        this.fairyLights.push({ mesh: bulb, phase: k * 0.55 });
      }
      grp.add(centerTree);
      cols.push({ type: 'circle', x: 0, z: 0, r: 3.4 });

      // 4. 4 Köşe Stadyum Projektör Kuleleri (Gece drift pistini aydınlatır!)
      const haloTex = PT.createSoftDotTexture('rgba(220, 240, 255, 0.95)', 'rgba(180, 220, 255, 0.35)');
      const towerSpots = [[-36, -32], [36, -32], [-36, 32], [36, 32]];
      for (const [tx, tz] of towerSpots) {
        const tg = new THREE.Group();
        tg.position.set(tx, 0, tz);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 11.5, 8), postMat);
        pole.position.y = 5.75;
        const head = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 0.65), trussMat);
        head.position.y = 11.6;
        head.lookAt(0, 2, 0);
        const lamps = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.8, 0.14), new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
        lamps.position.set(0, 11.6, 0);
        lamps.lookAt(0, 2, 0);

        const haloMat = new THREE.SpriteMaterial({
          map: haloTex,
          transparent: true,
          opacity: 0.75,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const halo = new THREE.Sprite(haloMat);
        halo.position.y = 11.6;
        halo.scale.set(8.5, 8.5, 1);
        this.lampHalos.push(haloMat);

        const pl = new THREE.PointLight(0xe0f2fe, 0, 48, 1.4);
        pl.position.set(tx * 0.85, 10.5, tz * 0.85);
        grp.add(pl);
        this.driftLights.push(pl);

        tg.add(pole, head, lamps, halo);
        grp.add(tg);
        cols.push({ type: 'circle', x: tx, z: tz, r: 0.8 });
      }

      // 5. Ahşap Kış Seyirci Tribünleri (Kuzey ve Batı dış kenarlar)
      const woodMat = new THREE.MeshStandardMaterial({ map: PT.createWoodPlanks(0x7c4d2b), roughness: 0.86 });
      const buildGrandstand = (x, z, rotY) => {
        const sg2 = new THREE.Group();
        sg2.position.set(x, 0, z);
        sg2.rotation.y = rotY;
        for (let step = 0; step < 3; step++) {
          const bench = new THREE.Mesh(new THREE.BoxGeometry(13.0, 0.9 + step * 0.8, 1.4), woodMat);
          bench.position.set(0, (0.9 + step * 0.8) * 0.5, -step * 1.4);
          bench.castShadow = true;
          sg2.add(bench);
        }
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.28, 5.2), snowMat);
        canopy.position.set(0, 5.4, -1.2);
        canopy.rotation.x = 0.14;
        for (const px of [-6.2, 0, 6.2]) {
          const p = new THREE.Mesh(new THREE.BoxGeometry(0.26, 5.2, 0.26), postMat);
          p.position.set(px, 2.6, -3.2);
          sg2.add(p);
        }
        sg2.add(canopy);
        grp.add(sg2);
      };
      buildGrandstand(0, -51, 0);
      buildGrandstand(-53.5, 0, Math.PI * 0.5);

      // 6. Pist Dışında Karlı Alp Çam Ormanı (InstancedMesh)
      const treeSpots = [];
      let seed = 9182;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let k = 0; k < 260 && treeSpots.length < 72; k++) {
        const x = (rand() - 0.5) * 116;
        const z = (rand() - 0.5) * 116;
        if (this.snowSystem.classifyPoint(x, z, 'drift_track') !== 0) continue;
        if (Math.hypot(x, z + 51) < 10 || Math.hypot(x + 53.5, z) < 10) continue;
        let ok = true;
        for (const p of treeSpots) {
          if (Math.hypot(x - p.x, z - p.z) < 4.8) { ok = false; break; }
        }
        if (ok) treeSpots.push({ x, z, s: 0.85 + rand() * 0.65 });
      }

      const cnt = treeSpots.length;
      const pineDark = new THREE.MeshStandardMaterial({ color: 0x1b4233, roughness: 0.88 });
      const tTrunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.24, 0.4, 2.0, 7), trunkMat, cnt);
      const tLow = new THREE.InstancedMesh(new THREE.ConeGeometry(2.2, 2.5, 9), pineDark, cnt);
      const tMid = new THREE.InstancedMesh(new THREE.ConeGeometry(1.7, 2.3, 9), pineMat, cnt);
      const tTop = new THREE.InstancedMesh(new THREE.ConeGeometry(1.15, 2.0, 8), pineDark, cnt);
      const tSnow = new THREE.InstancedMesh(new THREE.ConeGeometry(1.3, 1.1, 8), snowMat, cnt);
      tLow.castShadow = true;

      const dummy = new THREE.Object3D();
      for (let i = 0; i < cnt; i++) {
        const p = treeSpots[i];
        const s = p.s;
        dummy.scale.set(s, s, s);
        dummy.rotation.set(0, i * 1.1, 0);
        dummy.position.set(p.x, 1.0 * s, p.z);
        dummy.updateMatrix(); tTrunk.setMatrixAt(i, dummy.matrix);
        dummy.position.set(p.x, 2.5 * s, p.z);
        dummy.updateMatrix(); tLow.setMatrixAt(i, dummy.matrix);
        dummy.position.set(p.x, 4.1 * s, p.z);
        dummy.updateMatrix(); tMid.setMatrixAt(i, dummy.matrix);
        dummy.position.set(p.x, 5.5 * s, p.z);
        dummy.updateMatrix(); tTop.setMatrixAt(i, dummy.matrix);
        dummy.position.set(p.x, 6.2 * s, p.z);
        dummy.updateMatrix(); tSnow.setMatrixAt(i, dummy.matrix);
        cols.push({ type: 'circle', x: p.x, z: p.z, r: 0.95 * s });
      }
      grp.add(tTrunk, tLow, tMid, tTop, tSnow);
    }

    update(dt, timeSec) {
      const posAttr = this.smokePoints.geometry.attributes.position;
      const arr = posAttr.array;

      for (let i = 0; i < this.smokeMeta.length; i++) {
        const m = this.smokeMeta[i];
        m.age += dt;
        if (m.age >= m.maxAge) m.age -= m.maxAge;
        const t = m.age / m.maxAge;
        arr[i * 3] = m.origin.x + t * 2.5 + Math.sin(timeSec * 1.2 + m.driftSeed) * 0.55 * t;
        arr[i * 3 + 1] = m.origin.y + t * 6.4;
        arr[i * 3 + 2] = m.origin.z + t * 1.1 + Math.cos(timeSec * 1.0 + m.driftSeed) * 0.4 * t;
      }
      posAttr.needsUpdate = true;

      for (let i = 0; i < this.fairyLights.length; i++) {
        const f = this.fairyLights[i];
        const s = 0.85 + 0.3 * Math.sin(timeSec * 3.8 + f.phase);
        f.mesh.scale.setScalar(s);
      }
    }

    setLightingMode(mode) {
      this._lastLightingMode = mode;
      const winIntensity = mode === 'night' ? 1.65 : (mode === 'sunset' ? 1.15 : 0.35);
      const haloOpacity = mode === 'night' ? 0.92 : (mode === 'sunset' ? 0.6 : 0.14);
      const lampIntensity = mode === 'night' ? 2.0 : (mode === 'sunset' ? 1.0 : 0);
      const driftLampIntensity = this.mapId === 'drift_track'
        ? (mode === 'night' ? 2.4 : (mode === 'sunset' ? 1.3 : 0.2))
        : 0;

      for (const mat of this.windowMaterials) {
        mat.emissiveIntensity = winIntensity;
      }
      for (const h of this.lampHalos) {
        h.opacity = haloOpacity;
      }
      for (const light of this.lampLights) {
        light.intensity = this.mapId === 'village' ? lampIntensity : 0;
      }
      for (const dl of this.driftLights) {
        dl.intensity = driftLampIntensity;
      }
    }

    resolveCollisions(pos, radius) {
      let hit = false;
      const lim = CFG.PLAYABLE_LIMIT;
      if (pos.x < -lim) { pos.x = -lim; hit = true; }
      if (pos.x > lim) { pos.x = lim; hit = true; }
      if (pos.z < -lim) { pos.z = -lim; hit = true; }
      if (pos.z > lim) { pos.z = lim; hit = true; }

      for (const c of this.colliders) {
        if (c.type === 'circle') {
          const dx = pos.x - c.x;
          const dz = pos.z - c.z;
          const minDist = radius + c.r;
          const distSq = dx * dx + dz * dz;
          if (distSq < minDist * minDist && distSq > 0.0001) {
            const dist = Math.sqrt(distSq);
            const push = minDist - dist;
            pos.x += (dx / dist) * push;
            pos.z += (dz / dist) * push;
            hit = true;
          }
        } else if (c.type === 'box') {
          const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
          const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
          const dx = pos.x - closestX;
          const dz = pos.z - closestZ;
          const distSq = dx * dx + dz * dz;
          if (distSq < radius * radius) {
            if (distSq > 0.0001) {
              const dist = Math.sqrt(distSq);
              const push = radius - dist;
              pos.x += (dx / dist) * push;
              pos.z += (dz / dist) * push;
            } else {
              pos.z += radius;
            }
            hit = true;
          }
        }
      }
      return hit;
    }
  }

  window.WinterWorld = WinterWorld;
})();
