// Gelişmiş 3D kar örtüsü (parıltılı bump doku, ıslak asfalt yansıması, tekerlek izleri, kar/tuz parçacıkları)
(function () {
  const CFG = window.GAME_CONFIG;

  function classifyPointForMap(mapId, x, z) {
    if (mapId === 'drift_track') {
      // Geniş oval kar drift pisti + ortada donut/sekiz drift arenası!
      const ovalD = Math.hypot(x / 38.5, z / 34.0);
      const centerR = Math.hypot(x, z);

      // İç ada (ortadaki süslü çam ağacı için güvenli merkez ada)
      if (centerR < 4.5) return 1;

      const onOval = ovalD >= 0.77 && ovalD <= 1.23;
      const onArena = centerR >= 4.5 && centerR <= 15.2;
      const onConnector = Math.abs(x) <= 7.2 && Math.abs(z) <= 35.5;
      if (onOval || onArena || onConnector) return 2;

      const onShoulder = (ovalD >= 0.70 && ovalD <= 1.30) || (centerR <= 17.0) || (Math.abs(x) <= 9.2 && Math.abs(z) <= 37.5);
      if (onShoulder) return 1;
      return 0;
    }

    const R = CFG.ROADS;
    const lc = R.loopCenter;
    const halfLoop = R.loopWidth * 0.5;
    const halfAve = R.centerAveWidth * 0.5;
    const sw = R.sidewalkExtra;

    const inOuterBox = (pad) =>
      Math.abs(x) <= lc + halfLoop + pad && Math.abs(z) <= lc + halfLoop + pad;

    const onRoad =
      (Math.abs(Math.abs(z) - lc) <= halfLoop && Math.abs(x) <= lc + halfLoop) ||
      (Math.abs(Math.abs(x) - lc) <= halfLoop && Math.abs(z) <= lc + halfLoop) ||
      (Math.abs(x) <= halfAve && Math.abs(z) <= lc) ||
      (Math.abs(x) <= R.plazaHalfW && Math.abs(z) <= R.plazaHalfD);

    if (onRoad) return 2;

    const onSidewalk =
      inOuterBox(sw) &&
      (
        (Math.abs(Math.abs(z) - lc) <= halfLoop + sw && Math.abs(x) <= lc + halfLoop + sw) ||
        (Math.abs(Math.abs(x) - lc) <= halfLoop + sw && Math.abs(z) <= lc + halfLoop + sw) ||
        (Math.abs(x) <= halfAve + sw && Math.abs(z) <= lc + halfLoop) ||
        (Math.abs(x) <= R.plazaHalfW + sw && Math.abs(z) <= R.plazaHalfD + sw)
      );

    if (onSidewalk) return 1;
    return 0;
  }

  // Kar yüzeyi için ince taneli pürüz/parıltı bump dokusu
  function createSnowBumpTexture() {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const data = img.data;

    for (let i = 0; i < size * size; i++) {
      // Yumuşak kar kristali gürültüsü + nadir parlak buz kristali noktaları
      let v = 118 + Math.floor(Math.random() * 44);
      if (Math.random() < 0.015) v = 248;
      data[i * 4] = v;
      data[i * 4 + 1] = v;
      data[i * 4 + 2] = v;
      data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 16);
    return tex;
  }

  // Detaylı ıslak asfalt, kaldırım taşları, rögar kapakları ve meydan parkesi dokusu
  function createGroundTexture() {
    const size = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const mapSize = CFG.MAP_SIZE;
    const toPx = (v) => ((v + mapSize * 0.5) / mapSize) * size;
    const toLen = (len) => (len / mapSize) * size;

    // 1. Kış toprağı / donmuş çim
    ctx.fillStyle = '#4e5d56';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 4000; i++) {
      const rx = Math.random() * size;
      const ry = Math.random() * size;
      const alpha = 0.04 + Math.random() * 0.06;
      ctx.fillStyle = i % 2 === 0 ? `rgba(255,255,255,${alpha})` : `rgba(20,30,25,${alpha})`;
      ctx.fillRect(rx, ry, 3, 3);
    }

    const R = CFG.ROADS;
    const lc = R.loopCenter;
    const rw = R.loopWidth;
    const aw = R.centerAveWidth;
    const sw = R.sidewalkExtra;

    // 2. Taş kaldırımlar
    ctx.fillStyle = '#8b96a3';
    const drawRect = (x1, z1, x2, z2) => {
      ctx.fillRect(toPx(x1), toPx(z1), toLen(x2 - x1), toLen(z2 - z1));
    };
    const outerMax = lc + rw * 0.5 + sw;
    const outerMin = lc - rw * 0.5 - sw;
    drawRect(-outerMax, -outerMax, outerMax, -outerMin);
    drawRect(-outerMax, outerMin, outerMax, outerMax);
    drawRect(-outerMax, -outerMax, -outerMin, outerMax);
    drawRect(outerMin, -outerMax, outerMax, outerMax);
    drawRect(-(aw * 0.5 + sw), -lc, aw * 0.5 + sw, lc);
    drawRect(-(R.plazaHalfW + sw), -(R.plazaHalfD + sw), R.plazaHalfW + sw, R.plazaHalfD + sw);

    // Kaldırım bordür çizgileri
    ctx.strokeStyle = '#65707d';
    ctx.lineWidth = 2;
    ctx.strokeRect(toPx(-outerMax), toPx(-outerMax), toLen(outerMax * 2), toLen(outerMax * 2));

    // 3. Islak soğuk asfalt
    ctx.fillStyle = '#262b33';
    const rOuter = lc + rw * 0.5;
    const rInner = lc - rw * 0.5;
    drawRect(-rOuter, -rOuter, rOuter, -rInner);
    drawRect(-rOuter, rInner, rOuter, rOuter);
    drawRect(-rOuter, -rOuter, -rInner, rOuter);
    drawRect(rInner, -rOuter, rOuter, rOuter);
    drawRect(-aw * 0.5, -lc, aw * 0.5, lc);

    // Meydan parke tonu
    ctx.fillStyle = '#313842';
    drawRect(-R.plazaHalfW, -R.plazaHalfD, R.plazaHalfW, R.plazaHalfD);

    // Meydan taş derz çizgileri
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let x = -R.plazaHalfW; x <= R.plazaHalfW; x += 2.2) {
      ctx.beginPath();
      ctx.moveTo(toPx(x), toPx(-R.plazaHalfD));
      ctx.lineTo(toPx(x), toPx(R.plazaHalfD));
      ctx.stroke();
    }
    for (let z = -R.plazaHalfD; z <= R.plazaHalfD; z += 2.2) {
      ctx.beginPath();
      ctx.moveTo(toPx(-R.plazaHalfW), toPx(z));
      ctx.lineTo(toPx(R.plazaHalfW), toPx(z));
      ctx.stroke();
    }

    // Asfalt dokusu + lastik aşınma izi
    for (let i = 0; i < 8500; i++) {
      const rx = Math.random() * size;
      const ry = Math.random() * size;
      const wx = (rx / size) * mapSize - mapSize * 0.5;
      const wz = (ry / size) * mapSize - mapSize * 0.5;
      if (classifyPointForMap('village', wx, wz) === 2) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.09)';
        ctx.fillRect(rx, ry, 2, 2);
      }
    }

    // 4. Beyaz yol kenar şeritleri
    ctx.strokeStyle = 'rgba(235, 242, 250, 0.78)';
    ctx.lineWidth = 2.6;
    const inset = 0.65;
    ctx.strokeRect(
      toPx(-(rOuter - inset)),
      toPx(-(rOuter - inset)),
      toLen((rOuter - inset) * 2),
      toLen((rOuter - inset) * 2)
    );

    // 5. Sarı kesikli orta çizgiler
    ctx.strokeStyle = 'rgba(250, 200, 62, 0.9)';
    ctx.lineWidth = 3.2;
    ctx.setLineDash([14, 12]);
    const drawLine = (x1, z1, x2, z2) => {
      ctx.beginPath();
      ctx.moveTo(toPx(x1), toPx(z1));
      ctx.lineTo(toPx(x2), toPx(z2));
      ctx.stroke();
    };
    drawLine(-lc, -lc, lc, -lc);
    drawLine(-lc, lc, lc, lc);
    drawLine(-lc, -lc, -lc, lc);
    drawLine(lc, -lc, lc, lc);
    drawLine(0, -lc + 4, 0, -R.plazaHalfD - 1);
    drawLine(0, R.plazaHalfD + 1, 0, lc - 4);
    ctx.setLineDash([]);

    // 6. Merkez meydan dairesel mozaik
    ctx.strokeStyle = 'rgba(235, 240, 248, 0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(
      toPx(-R.plazaHalfW + 0.7),
      toPx(-R.plazaHalfD + 0.7),
      toLen((R.plazaHalfW - 0.7) * 2),
      toLen((R.plazaHalfD - 0.7) * 2)
    );
    ctx.beginPath();
    ctx.arc(toPx(0), toPx(0), toLen(5.0), 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(245, 196, 65, 0.55)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // 7. Yaya geçitleri
    ctx.fillStyle = 'rgba(238, 244, 250, 0.78)';
    const drawCrosswalkH = (cx, cz, width) => {
      for (let off = -width * 0.4; off <= width * 0.4; off += 1.4) {
        ctx.fillRect(toPx(cx + off - 0.32), toPx(cz - 1.3), toLen(0.64), toLen(2.6));
      }
    };
    drawCrosswalkH(0, -R.plazaHalfD - 2.0, aw - 1.5);
    drawCrosswalkH(0, R.plazaHalfD + 2.0, aw - 1.5);

    // 8. Rögar kapakları (gerçekçilik detayı)
    const manholes = [[2.8, 20], [-2.8, -20], [33, 12], [-33, -12], [14, 33], [-14, -33]];
    for (const [mx, mz] of manholes) {
      ctx.beginPath();
      ctx.arc(toPx(mx), toPx(mz), toLen(0.55), 0, Math.PI * 2);
      ctx.fillStyle = '#3f4752';
      ctx.fill();
      ctx.strokeStyle = '#1b1f25';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return tex;
  }

  // Özel Kar Drift Pisti zemin dokusu: kırmızı-beyaz yarış bordürleri, damalı start çizgisi ve koyu drift olukları
  function createDriftTrackTexture() {
    const size = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const mapSize = CFG.MAP_SIZE;
    const toPx = (v) => ((v + mapSize * 0.5) / mapSize) * size;
    const toLen = (len) => (len / mapSize) * size;
    const cx = toPx(0);
    const cy = toPx(0);

    // 1. Kış orman zemini
    ctx.fillStyle = '#475550';
    ctx.fillRect(0, 0, size, size);

    // 2. Pist kenar kaçış alanı (açık gri-buz)
    ctx.fillStyle = '#7e8c9c';
    ctx.beginPath();
    ctx.ellipse(cx, cy, toLen(38.5 * 1.29), toLen(34.0 * 1.29), 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. Ana yarış pisti asfaltı
    ctx.fillStyle = '#252b34';
    ctx.beginPath();
    ctx.ellipse(cx, cy, toLen(38.5 * 1.23), toLen(34.0 * 1.23), 0, 0, Math.PI * 2);
    ctx.fill();

    // İç çim/kar boşluğunu geri kes (oval orta boşluk)
    ctx.fillStyle = '#475550';
    ctx.beginPath();
    ctx.ellipse(cx, cy, toLen(38.5 * 0.77), toLen(34.0 * 0.77), 0, 0, Math.PI * 2);
    ctx.fill();

    // Merkez bağlantı düzlüğü ve Drift Donut Arenası
    ctx.fillStyle = '#252b34';
    ctx.fillRect(toPx(-7.2), toPx(-35.5), toLen(14.4), toLen(71.0));
    ctx.beginPath();
    ctx.arc(cx, cy, toLen(15.2), 0, Math.PI * 2);
    ctx.fill();

    // Merkez ada
    ctx.fillStyle = '#7e8c9c';
    ctx.beginPath();
    ctx.arc(cx, cy, toLen(4.5), 0, Math.PI * 2);
    ctx.fill();

    // Pist üzerinde ince asfalt pürüzü
    for (let i = 0; i < 6500; i++) {
      const rx = Math.random() * size;
      const ry = Math.random() * size;
      const wx = (rx / size) * mapSize - mapSize * 0.5;
      const wz = (ry / size) * mapSize - mapSize * 0.5;
      if (classifyPointForMap('drift_track', wx, wz) === 2) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
        ctx.fillRect(rx, ry, 2, 2);
      }
    }

    // 4. Kırmızı-Beyaz Yarış Apex Bordürleri (BMW kar drifti videosundaki ikonik pist kenarları!)
    const drawCurbEllipse = (rx, rz, segs, lineW) => {
      for (let i = 0; i < segs; i++) {
        const a1 = (i / segs) * Math.PI * 2;
        const a2 = ((i + 1) / segs) * Math.PI * 2;
        ctx.strokeStyle = i % 2 === 0 ? '#dc2626' : '#f8fafc';
        ctx.lineWidth = lineW;
        ctx.beginPath();
        ctx.ellipse(cx, cy, toLen(rx), toLen(rz), 0, a1, a2);
        ctx.stroke();
      }
    };
    drawCurbEllipse(38.5 * 0.785, 34.0 * 0.785, 48, 8);
    drawCurbEllipse(38.5 * 1.215, 34.0 * 1.215, 64, 7);
    drawCurbEllipse(4.9, 4.9, 20, 7);

    // 5. Drift ideal çizgi / lastik aşınma izleri (hafif koyu yaylar)
    ctx.strokeStyle = 'rgba(15, 19, 25, 0.45)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.ellipse(cx, cy, toLen(38.5), toLen(34.0), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, toLen(10.0), 0, Math.PI * 2);
    ctx.stroke();

    // 6. Damalı Start / Finiş Çizgisi (güney düzlüğünde z = 34)
    const sq = 9;
    const startX = toPx(-7.5);
    const startZ = toPx(32.5);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 14; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#111827';
        ctx.fillRect(startX + c * sq, startZ + r * sq, sq, sq);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return tex;
  }

  class SnowSystem {
    constructor(scene) {
      this.scene = scene;
      this.mapId = 'village';
      this.res = CFG.GRID_RES;
      this.vertsPerSide = this.res + 1;
      this.totalVerts = this.vertsPerSide * this.vertsPerSide;
      this.cellSize = CFG.MAP_SIZE / this.res;

      this.depth = new Float32Array(this.totalVerts);
      this.cellType = new Uint8Array(this.totalVerts);
      this.roadIndices = [];
      this.clearedRoadCount = 0;
      this.totalPlowedVolume = 0;
      this.groundTextures = {};

      this._rebuildCellMask();
      this._createGround();
      this._createSnowMesh();
      this._createSnowfall();
      this._createSprayParticles();
      this._createSaltParticles();
      this.resetSnow();
    }

    _rebuildCellMask() {
      this.roadIndices = [];
      for (let j = 0; j < this.vertsPerSide; j++) {
        const z = -CFG.HALF_MAP + j * this.cellSize;
        for (let i = 0; i < this.vertsPerSide; i++) {
          const x = -CFG.HALF_MAP + i * this.cellSize;
          const idx = j * this.vertsPerSide + i;
          const type = classifyPointForMap(this.mapId, x, z);
          this.cellType[idx] = type;
          if (type === 2) {
            this.roadIndices.push(idx);
          }
        }
      }
    }

    setMap(mapId) {
      this.mapId = mapId;
      if (!this.groundTextures[mapId]) {
        this.groundTextures[mapId] = mapId === 'drift_track'
          ? createDriftTrackTexture()
          : createGroundTexture();
      }
      this.groundMesh.material.map = this.groundTextures[mapId];
      this.groundMesh.material.needsUpdate = true;
      this._rebuildCellMask();
      this.resetSnow();
    }

    _createGround() {
      this.groundTextures.village = createGroundTexture();
      const groundGeo = new THREE.PlaneGeometry(CFG.MAP_SIZE, CFG.MAP_SIZE);
      groundGeo.rotateX(-Math.PI / 2);
      // Islak soğuk asfalt yansıması (gün batımı ve gece gökyüzünü gerçekçi yansıtır)
      const groundMat = new THREE.MeshStandardMaterial({
        map: this.groundTextures.village,
        roughness: 0.42,
        metalness: 0.16,
        envMapIntensity: 0.95
      });
      this.groundMesh = new THREE.Mesh(groundGeo, groundMat);
      this.groundMesh.receiveShadow = true;
      this.groundMesh.position.y = 0;
      this.scene.add(this.groundMesh);

      const outerGeo = new THREE.PlaneGeometry(380, 380);
      outerGeo.rotateX(-Math.PI / 2);
      const outerMat = new THREE.MeshStandardMaterial({
        color: 0xd9e6f3,
        roughness: 0.9
      });
      const outerMesh = new THREE.Mesh(outerGeo, outerMat);
      outerMesh.position.y = -0.15;
      outerMesh.receiveShadow = true;
      this.scene.add(outerMesh);
    }

    _createSnowMesh() {
      const geo = new THREE.PlaneGeometry(CFG.MAP_SIZE, CFG.MAP_SIZE, this.res, this.res);
      geo.rotateX(-Math.PI / 2);

      const colors = new Float32Array(this.totalVerts * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      const bumpTex = createSnowBumpTexture();
      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        bumpMap: bumpTex,
        bumpScale: 0.09,
        roughness: 0.64,
        metalness: 0.06,
        envMapIntensity: 0.65,
        side: THREE.FrontSide
      });

      this.snowGeo = geo;
      this.snowMesh = new THREE.Mesh(geo, mat);
      this.snowMesh.receiveShadow = true;
      this.scene.add(this.snowMesh);
    }

    _createSoftParticleTex(innerColor, outerColor) {
      const c = document.createElement('canvas');
      c.width = 32;
      c.height = 32;
      const g = c.getContext('2d');
      const grad = g.createRadialGradient(16, 16, 1, 16, 16, 15);
      grad.addColorStop(0, innerColor);
      grad.addColorStop(0.55, outerColor);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 32, 32);
      return new THREE.CanvasTexture(c);
    }

    _createSnowfall() {
      const count = 1300;
      const positions = new Float32Array(count * 3);
      this.flakeData = new Float32Array(count * 3);

      const span = 78;
      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * span;
        positions[i * 3 + 1] = Math.random() * 28;
        positions[i * 3 + 2] = (Math.random() - 0.5) * span;

        this.flakeData[i * 3] = 2.4 + Math.random() * 2.5;
        this.flakeData[i * 3 + 1] = Math.random() * Math.PI * 2;
        this.flakeData[i * 3 + 2] = 0.45 + Math.random() * 0.95;
      }

      const flakeTex = this._createSoftParticleTex('rgba(255,255,255,0.96)', 'rgba(232,244,255,0.75)');
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

      const mat = new THREE.PointsMaterial({
        size: 0.44,
        map: flakeTex,
        transparent: true,
        opacity: 0.88,
        depthWrite: false
      });

      this.snowfall = new THREE.Points(geo, mat);
      this.snowfall.frustumCulled = false;
      this.scene.add(this.snowfall);
      this.snowfallSpan = span;
      this.snowfallTime = 0;
    }

    _createSprayParticles() {
      const count = 260;
      const positions = new Float32Array(count * 3);
      this.sprayVel = new Float32Array(count * 3);
      this.sprayLife = new Float32Array(count);
      this.sprayCursor = 0;

      for (let i = 0; i < count; i++) {
        positions[i * 3 + 1] = -50;
        this.sprayLife[i] = 0;
      }

      const tex = this._createSoftParticleTex('rgba(255,255,255,0.95)', 'rgba(220,238,255,0.7)');
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

      const mat = new THREE.PointsMaterial({
        color: 0xffffff,
        map: tex,
        size: 0.72,
        transparent: true,
        opacity: 0.88,
        depthWrite: false
      });

      this.sprayPoints = new THREE.Points(geo, mat);
      this.sprayPoints.frustumCulled = false;
      this.scene.add(this.sprayPoints);
      this.sprayCount = count;
    }

    _createSaltParticles() {
      // Arka tuz serpiciden fırlayan parıltılı altın-beyaz tuz tanecikleri
      const count = 140;
      const positions = new Float32Array(count * 3);
      this.saltVel = new Float32Array(count * 3);
      this.saltLife = new Float32Array(count);
      this.saltCursor = 0;

      for (let i = 0; i < count; i++) {
        positions[i * 3 + 1] = -50;
        this.saltLife[i] = 0;
      }

      const saltTex = this._createSoftParticleTex('rgba(255, 248, 195, 1)', 'rgba(250, 215, 120, 0.75)');
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

      const mat = new THREE.PointsMaterial({
        color: 0xffffff,
        map: saltTex,
        size: 0.34,
        transparent: true,
        opacity: 0.92,
        depthWrite: false
      });

      this.saltPoints = new THREE.Points(geo, mat);
      this.saltPoints.frustumCulled = false;
      this.scene.add(this.saltPoints);
      this.saltCount = count;
    }

    resetSnow() {
      this.clearedRoadCount = 0;
      this.totalPlowedVolume = 0;

      for (let j = 0; j < this.vertsPerSide; j++) {
        const z = -CFG.HALF_MAP + j * this.cellSize;
        for (let i = 0; i < this.vertsPerSide; i++) {
          const x = -CFG.HALF_MAP + i * this.cellSize;
          const idx = j * this.vertsPerSide + i;
          const type = this.cellType[idx];

          const wave =
            Math.sin(x * 0.14) * Math.cos(z * 0.13) * 0.1 +
            Math.sin((x + z) * 0.31) * 0.05;

          const isDrift = this.mapId === 'drift_track';
          const baseRoad = isDrift ? 0.36 : CFG.INITIAL_ROAD_SNOW;
          if (type === 2) {
            this.depth[idx] = Math.max(0.24, baseRoad + wave * 0.7);
          } else if (type === 1) {
            this.depth[idx] = Math.max(0.45, CFG.INITIAL_ROAD_SNOW + 0.08 + wave);
          } else {
            this.depth[idx] = Math.max(0.55, CFG.INITIAL_TERRAIN_SNOW + wave * 1.4);
          }
        }
      }

      this._syncRegion(0, this.vertsPerSide - 1, 0, this.vertsPerSide - 1);
      this.snowGeo.computeVertexNormals();
    }

    _updateVertexVisual(idx, posArr, colArr) {
      const d = this.depth[idx];
      if (d <= 0.03) {
        posArr[idx * 3 + 1] = -0.06;
      } else {
        posArr[idx * 3 + 1] = 0.02 + d * 0.44;
      }

      const t = Math.min(1, d / 1.25);
      const isRoad = this.cellType[idx] === 2;
      const roadTint = isRoad ? -0.022 : 0.012;
      colArr[idx * 3] = 0.74 + t * 0.16 + roadTint;
      colArr[idx * 3 + 1] = 0.81 + t * 0.13 + roadTint;
      colArr[idx * 3 + 2] = 0.90 + t * 0.08 + roadTint * 0.5;
    }

    _syncRegion(minI, maxI, minJ, maxJ) {
      const posAttr = this.snowGeo.attributes.position;
      const colAttr = this.snowGeo.attributes.color;
      const posArr = posAttr.array;
      const colArr = colAttr.array;
      const n = this.vertsPerSide;

      for (let j = minJ; j <= maxJ; j++) {
        const row = j * n;
        for (let i = minI; i <= maxI; i++) {
          this._updateVertexVisual(row + i, posArr, colArr);
        }
      }

      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    }

    _recomputeRegionNormals(minI, maxI, minJ, maxJ) {
      const posArr = this.snowGeo.attributes.position.array;
      const normAttr = this.snowGeo.attributes.normal;
      const normArr = normAttr.array;
      const n = this.vertsPerSide;
      const cs2 = this.cellSize * 2;

      const sI = Math.max(1, minI);
      const eI = Math.min(n - 2, maxI);
      const sJ = Math.max(1, minJ);
      const eJ = Math.min(n - 2, maxJ);

      for (let j = sJ; j <= eJ; j++) {
        const row = j * n;
        for (let i = sI; i <= eI; i++) {
          const idx = row + i;
          const hL = posArr[(idx - 1) * 3 + 1];
          const hR = posArr[(idx + 1) * 3 + 1];
          const hU = posArr[(idx - n) * 3 + 1];
          const hD = posArr[(idx + n) * 3 + 1];

          const nx = hL - hR;
          const ny = cs2;
          const nz = hU - hD;
          const invLen = 1 / Math.hypot(nx, ny, nz);
          normArr[idx * 3] = nx * invLen;
          normArr[idx * 3 + 1] = ny * invLen;
          normArr[idx * 3 + 2] = nz * invLen;
        }
      }
      normAttr.needsUpdate = true;
    }

    // Kar üzerinde ilerleyen tekerleklerin karda ezilme izi bırakması!
    stampTireTrack(wx, wz) {
      const n = this.vertsPerSide;
      const cs = this.cellSize;
      const ci = Math.round((wx + CFG.HALF_MAP) / cs);
      const cj = Math.round((wz + CFG.HALF_MAP) / cs);
      if (ci < 1 || ci > n - 2 || cj < 1 || cj > n - 2) return;

      const idx = cj * n + ci;
      const prev = this.depth[idx];
      if (prev > 0.24) {
        // Karı lastik ağırlığıyla sıkıştır (tam temizlemez, belirgin tekerlek oluğu açar)
        this.depth[idx] = Math.max(0.20, prev * 0.68);
        this._syncRegion(ci - 1, ci + 1, cj - 1, cj + 1);
        this._recomputeRegionNormals(ci - 1, ci + 1, cj - 1, cj + 1);
      }
    }

    // Bıçağın geçtiği bölgedeki karı temizler ve yana yığar
    plowArea(bladeCenterX, bladeCenterZ, forwardX, forwardZ, bladeWidth, bladeAngleMode, speed) {
      const n = this.vertsPerSide;
      const cs = this.cellSize;
      const halfMap = CFG.HALF_MAP;

      const rightX = -forwardZ;
      const rightZ = forwardX;

      const yaw = -bladeAngleMode * 0.32;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const bx = rightX * cosY + forwardX * sinY;
      const bz = rightZ * cosY + forwardZ * sinY;
      const nx = forwardX * cosY - rightX * sinY;
      const nz = forwardZ * cosY - rightZ * sinY;

      const halfW = bladeWidth * 0.52;
      const halfThick = 0.88;
      const searchR = halfW + 2.4;

      const minI = Math.max(1, Math.floor((bladeCenterX - searchR + halfMap) / cs));
      const maxI = Math.min(n - 2, Math.ceil((bladeCenterX + searchR + halfMap) / cs));
      const minJ = Math.max(1, Math.floor((bladeCenterZ - searchR + halfMap) / cs));
      const maxJ = Math.min(n - 2, Math.ceil((bladeCenterZ + searchR + halfMap) / cs));

      let clearedThisStep = 0;
      let dirty = false;

      for (let j = minJ; j <= maxJ; j++) {
        const wz = -halfMap + j * cs;
        const row = j * n;
        for (let i = minI; i <= maxI; i++) {
          const wx = -halfMap + i * cs;
          const dx = wx - bladeCenterX;
          const dz = wz - bladeCenterZ;

          const along = dx * bx + dz * bz;
          const across = dx * nx + dz * nz;

          if (Math.abs(along) <= halfW && Math.abs(across) <= halfThick) {
            const idx = row + i;
            const prevD = this.depth[idx];
            if (prevD > 0.02) {
              const removed = prevD;
              this.depth[idx] = 0;
              clearedThisStep += removed;
              dirty = true;

              if (this.cellType[idx] === 2 && prevD >= CFG.CLEARED_THRESHOLD) {
                this.clearedRoadCount++;
              }

              let sideSign = bladeAngleMode;
              if (sideSign === 0) {
                sideSign = along >= 0 ? 1 : -1;
              }
              const targetX = bladeCenterX + bx * (sideSign * (halfW + 0.95)) + forwardX * 0.4;
              const targetZ = bladeCenterZ + bz * (sideSign * (halfW + 0.95)) + forwardZ * 0.4;

              const ti = Math.round((targetX + halfMap) / cs);
              const tj = Math.round((targetZ + halfMap) / cs);

              if (ti >= 1 && ti <= n - 2 && tj >= 1 && tj <= n - 2) {
                const tIdx = tj * n + ti;
                const oldTD = this.depth[tIdx];
                const transfer = this.cellType[tIdx] === 2 ? 0.34 : 0.58;
                const newTD = Math.min(CFG.MAX_SNOW_DEPTH, oldTD + removed * transfer);

                if (this.cellType[tIdx] === 2) {
                  if (oldTD < CFG.CLEARED_THRESHOLD && newTD >= CFG.CLEARED_THRESHOLD) {
                    this.clearedRoadCount = Math.max(0, this.clearedRoadCount - 1);
                  }
                }
                this.depth[tIdx] = newTD;
              }
            }
          }
        }
      }

      if (dirty) {
        const pad = 3;
        const uMinI = Math.max(0, minI - pad);
        const uMaxI = Math.min(n - 1, maxI + pad);
        const uMinJ = Math.max(0, minJ - pad);
        const uMaxJ = Math.min(n - 1, maxJ + pad);
        this._syncRegion(uMinI, uMaxI, uMinJ, uMaxJ);
        this._recomputeRegionNormals(uMinI, uMaxI, uMinJ, uMaxJ);

        this.totalPlowedVolume += clearedThisStep * this.cellSize * this.cellSize * 0.4;

        if (clearedThisStep > 0.14 && Math.abs(speed) > 0.7) {
          const sideSign = bladeAngleMode === 0 ? (Math.random() < 0.5 ? 1 : -1) : bladeAngleMode;
          const emitX = bladeCenterX + bx * (sideSign * halfW * 0.85);
          const emitZ = bladeCenterZ + bz * (sideSign * halfW * 0.85);
          const count = Math.min(14, Math.ceil(clearedThisStep * 1.8));
          this._emitSpray(emitX, emitZ, bx * sideSign, bz * sideSign, forwardX, forwardZ, Math.abs(speed), count);
        }
      }

      return clearedThisStep;
    }

    // Kardan adam patlaması veya sert inişler için 360 derece kar patlaması
    emitBurst(x, y, z, count) {
      const posArr = this.sprayPoints.geometry.attributes.position.array;
      for (let k = 0; k < count; k++) {
        const idx = this.sprayCursor;
        this.sprayCursor = (this.sprayCursor + 1) % this.sprayCount;

        const ang = Math.random() * Math.PI * 2;
        const spd = 2.0 + Math.random() * 5.2;
        posArr[idx * 3] = x + (Math.random() - 0.5) * 0.5;
        posArr[idx * 3 + 1] = y + (Math.random() - 0.3) * 0.5;
        posArr[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.5;

        this.sprayVel[idx * 3] = Math.cos(ang) * spd;
        this.sprayVel[idx * 3 + 1] = 2.8 + Math.random() * 4.5;
        this.sprayVel[idx * 3 + 2] = Math.sin(ang) * spd;
        this.sprayLife[idx] = 0.45 + Math.random() * 0.4;
      }
      this.sprayPoints.geometry.attributes.position.needsUpdate = true;
    }

    // Drift sırasında arka tekerleklerden alçak, yoğun pudra kar sisi (BMW kar drifti efekti!)
    emitDriftMist(x, y, z, sideX, sideZ, backX, backZ, intensity, count) {
      const posArr = this.sprayPoints.geometry.attributes.position.array;
      for (let k = 0; k < count; k++) {
        const idx = this.sprayCursor;
        this.sprayCursor = (this.sprayCursor + 1) % this.sprayCount;

        posArr[idx * 3] = x + (Math.random() - 0.5) * 0.55;
        posArr[idx * 3 + 1] = y + Math.random() * 0.25;
        posArr[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.55;

        const spread = 0.8 + Math.random() * 2.2;
        this.sprayVel[idx * 3] = (backX * (2.5 + Math.random() * 2.4) + sideX * spread) * intensity;
        this.sprayVel[idx * 3 + 1] = (1.1 + Math.random() * 1.6) * intensity;
        this.sprayVel[idx * 3 + 2] = (backZ * (2.5 + Math.random() * 2.4) + sideZ * spread) * intensity;
        this.sprayLife[idx] = 0.42 + Math.random() * 0.36;
      }
      this.sprayPoints.geometry.attributes.position.needsUpdate = true;
    }

    // Arka tuz serpiciden etrafa tuz püskürtür
    emitSalt(x, y, z, fwdX, fwdZ, count) {
      const posArr = this.saltPoints.geometry.attributes.position.array;
      for (let k = 0; k < count; k++) {
        const idx = this.saltCursor;
        this.saltCursor = (this.saltCursor + 1) % this.saltCount;

        const ang = Math.random() * Math.PI * 2;
        const spread = 2.6 + Math.random() * 3.8;
        posArr[idx * 3] = x;
        posArr[idx * 3 + 1] = y;
        posArr[idx * 3 + 2] = z;

        this.saltVel[idx * 3] = Math.cos(ang) * spread - fwdX * 1.4;
        this.saltVel[idx * 3 + 1] = 1.2 + Math.random() * 1.4;
        this.saltVel[idx * 3 + 2] = Math.sin(ang) * spread - fwdZ * 1.4;
        this.saltLife[idx] = 0.38 + Math.random() * 0.25;
      }
      this.saltPoints.geometry.attributes.position.needsUpdate = true;
    }

    _emitSpray(x, z, sideX, sideZ, fwdX, fwdZ, speed, count) {
      const posArr = this.sprayPoints.geometry.attributes.position.array;
      const spdFactor = Math.min(2.0, 0.55 + speed * 0.095);

      for (let k = 0; k < count; k++) {
        const idx = this.sprayCursor;
        this.sprayCursor = (this.sprayCursor + 1) % this.sprayCount;

        posArr[idx * 3] = x + (Math.random() - 0.5) * 0.8;
        posArr[idx * 3 + 1] = 0.35 + Math.random() * 0.35;
        posArr[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.8;

        this.sprayVel[idx * 3] = (sideX * (2.8 + Math.random() * 2.8) + fwdX * (1.2 + Math.random())) * spdFactor;
        this.sprayVel[idx * 3 + 1] = (2.4 + Math.random() * 2.6) * spdFactor;
        this.sprayVel[idx * 3 + 2] = (sideZ * (2.8 + Math.random() * 2.8) + fwdZ * (1.2 + Math.random())) * spdFactor;

        this.sprayLife[idx] = 0.4 + Math.random() * 0.35;
      }
      this.sprayPoints.geometry.attributes.position.needsUpdate = true;
    }

    update(dt, focusX, focusZ) {
      // 1. Kar yağışı
      this.snowfallTime += dt;
      const posAttr = this.snowfall.geometry.attributes.position;
      const arr = posAttr.array;
      const count = arr.length / 3;
      const span = this.snowfallSpan;
      const halfSpan = span * 0.5;
      const t = this.snowfallTime;

      for (let i = 0; i < count; i++) {
        const fallSpeed = this.flakeData[i * 3];
        const phase = this.flakeData[i * 3 + 1];
        const sway = this.flakeData[i * 3 + 2];

        let x = arr[i * 3] + (0.85 + Math.sin(t * 1.4 + phase) * sway) * dt;
        let y = arr[i * 3 + 1] - fallSpeed * dt;
        let z = arr[i * 3 + 2] + (0.35 + Math.cos(t * 1.1 + phase) * sway) * dt;

        if (y < 0.05) {
          y = 24 + Math.random() * 6;
          x = focusX + (Math.random() - 0.5) * span;
          z = focusZ + (Math.random() - 0.5) * span;
        } else {
          const dx = x - focusX;
          if (dx > halfSpan) x -= span;
          else if (dx < -halfSpan) x += span;

          const dz = z - focusZ;
          if (dz > halfSpan) z -= span;
          else if (dz < -halfSpan) z += span;
        }

        arr[i * 3] = x;
        arr[i * 3 + 1] = y;
        arr[i * 3 + 2] = z;
      }
      posAttr.needsUpdate = true;

      // 2. Kar püskürtüsü
      const spAttr = this.sprayPoints.geometry.attributes.position;
      const spArr = spAttr.array;
      let anySpray = false;
      for (let i = 0; i < this.sprayCount; i++) {
        if (this.sprayLife[i] > 0) {
          anySpray = true;
          this.sprayLife[i] -= dt;
          if (this.sprayLife[i] <= 0) {
            spArr[i * 3 + 1] = -50;
          } else {
            this.sprayVel[i * 3 + 1] -= 10.2 * dt;
            spArr[i * 3] += this.sprayVel[i * 3] * dt;
            spArr[i * 3 + 1] += this.sprayVel[i * 3 + 1] * dt;
            spArr[i * 3 + 2] += this.sprayVel[i * 3 + 2] * dt;
          }
        }
      }
      if (anySpray) spAttr.needsUpdate = true;

      // 3. Tuz serpici parçacıkları
      const slAttr = this.saltPoints.geometry.attributes.position;
      const slArr = slAttr.array;
      let anySalt = false;
      for (let i = 0; i < this.saltCount; i++) {
        if (this.saltLife[i] > 0) {
          anySalt = true;
          this.saltLife[i] -= dt;
          if (this.saltLife[i] <= 0) {
            slArr[i * 3 + 1] = -50;
          } else {
            this.saltVel[i * 3 + 1] -= 9.8 * dt;
            slArr[i * 3] += this.saltVel[i * 3] * dt;
            slArr[i * 3 + 1] += this.saltVel[i * 3 + 1] * dt;
            slArr[i * 3 + 2] += this.saltVel[i * 3 + 2] * dt;
          }
        }
      }
      if (anySalt) slAttr.needsUpdate = true;
    }

    getClearedPercentage() {
      if (this.roadIndices.length === 0) return 0;
      return Math.min(100, (this.clearedRoadCount / this.roadIndices.length) * 100);
    }

    getSnowDepthAt(wx, wz) {
      const i = Math.round((wx + CFG.HALF_MAP) / this.cellSize);
      const j = Math.round((wz + CFG.HALF_MAP) / this.cellSize);
      if (i < 0 || i >= this.vertsPerSide || j < 0 || j >= this.vertsPerSide) return 0;
      return this.depth[j * this.vertsPerSide + i];
    }

    classifyPoint(x, z, mapId) {
      return classifyPointForMap(mapId || this.mapId, x, z);
    }
  }

  window.SnowSystem = SnowSystem;
})();
