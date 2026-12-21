// Gelişmiş 3D Kar Küreyici: yaylı süspansiyon, kar/buz kayma (drift) fiziği, dönen tuz serpici ve hacimsel far huzmeleri
// Koordinat kuralı: Lokal +Z ileri, +Y yukarı, +X sol (sürücü koltuğu +X tarafında)
(function () {
  const CFG = window.GAME_CONFIG;

  function createHazardTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 32;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f5b82e';
    ctx.fillRect(0, 0, 128, 32);
    ctx.fillStyle = '#1d2228';
    for (let x = -32; x < 160; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 32);
      ctx.lineTo(x + 12, 32);
      ctx.lineTo(x + 26, 0);
      ctx.lineTo(x + 14, 0);
      ctx.closePath();
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  class SnowplowTruck {
    constructor(scene) {
      this.scene = scene;
      this.group = new THREE.Group();

      // 2D gerçekçi hız vektörü & kayma (drift) fiziği
      this.position = new THREE.Vector3(0, 0, 26);
      this.heading = Math.PI;
      this.travelHeading = Math.PI;
      this.driftAngle = 0;       // Sinematik kar drifti yanlama açısı (rad)
      this.driftAngleVel = 0;
      this.vx = 0;
      this.vz = 0;
      this.speed = 0;          // ileri bileşen (m/s)
      this.lateralSlip = 0;    // yanal kayma hızı (m/s)
      this.onIce = false;
      this.steerAngle = 0;
      this.wheelSpin = 0;

      // Yay-amortisör süspansiyon durumu (eğim/yatma/zıplama)
      this.suspPitch = 0;
      this.suspPitchVel = 0;
      this.suspRoll = 0;
      this.suspRollVel = 0;
      this.suspBounce = 0;
      this.suspBounceVel = 0;

      // Bıçak, Tuzlama ve Drift durumu
      this.bladeDown = true;
      this.bladeHeight = 0;
      this.bladeAngleMode = 1;
      this.bladeYawCurrent = -0.32;
      this.saltOn = false;
      this.driftMode = false;

      // Işık & animasyon
      this.lightsOn = true;
      this.beaconAngle = 0;
      this.wiperTime = 0;
      this.wipersOn = true;
      this.engineBob = 0;
      this.plowingIntensity = 0;
      this._trackTimer = 0;
      this._saltTimer = 0;
      this._lastSpeed = 0;

      this._buildModel();
      this.syncTransform();
      this.scene.add(this.group);
    }

    _buildModel() {
      const PT = window.ProceduralTextures;
      const hazardTex = createHazardTexture();
      const paintBump = PT.createTruckPaintBump();
      const tireBump = PT.createTireTreadBump();
      const dashTex = PT.createDashboardTexture();
      const beamTex = PT.createSoftBeamTexture();
      const shadowTex = PT.createContactShadowTexture();

      const orangeMat = new THREE.MeshStandardMaterial({
        color: 0xea6a17,
        bumpMap: paintBump,
        bumpScale: 0.015,
        roughness: 0.28,
        metalness: 0.32
      });
      const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x222933, roughness: 0.48, metalness: 0.58 });
      const chassisMat = new THREE.MeshStandardMaterial({ color: 0x181d24, roughness: 0.72, metalness: 0.35 });
      const bladeYellowMat = new THREE.MeshStandardMaterial({
        color: 0xf4b21d,
        bumpMap: paintBump,
        bumpScale: 0.025,
        roughness: 0.3,
        metalness: 0.36
      });
      const rubberMat = new THREE.MeshStandardMaterial({
        color: 0x171a1f,
        bumpMap: tireBump,
        bumpScale: 0.04,
        roughness: 0.9
      });
      const smoothRubberMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.72 });
      const chromeMat = new THREE.MeshStandardMaterial({ color: 0xedf2f7, roughness: 0.14, metalness: 0.9 });
      const hazardMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.45, metalness: 0.15 });
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0xaad4f5,
        transparent: true,
        opacity: 0.18,
        roughness: 0.06,
        metalness: 0.4,
        depthWrite: false
      });
      const cabInteriorMat = new THREE.MeshStandardMaterial({ color: 0x1b212b, roughness: 0.85 });

      // Araç altı yumuşak temas gölgesi (kar üstünde gerçekçi ağırlık hissi)
      const truckShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(4.4, 7.6),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.58, depthWrite: false })
      );
      truckShadow.rotation.x = -Math.PI / 2;
      truckShadow.position.set(0, 0.045, 0.15);
      this.group.add(truckShadow);

      // Süspansiyona bağlı üst gövde grubu
      this.bodyGroup = new THREE.Group();
      this.group.add(this.bodyGroup);

      // 1. Şasi, yakıt tankları, çamurluklar ve basamaklar
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.45, 5.45), chassisMat);
      chassis.position.set(0, 0.68, -0.15);
      chassis.castShadow = true;
      this.bodyGroup.add(chassis);

      // Silindirik krom yakıt tankları (sol ve sağ)
      const tankGeo = new THREE.CylinderGeometry(0.24, 0.24, 1.15, 12);
      tankGeo.rotateX(Math.PI * 0.5);
      for (const sx of [1, -1]) {
        const tank = new THREE.Mesh(tankGeo, chromeMat);
        tank.position.set(sx * 1.08, 0.66, -0.05);
        this.bodyGroup.add(tank);
      }

      // Yan basamaklar ve arka çamurluk davlumbazları
      const stepGeo = new THREE.BoxGeometry(0.18, 0.08, 1.35);
      const fenderGeo = new THREE.BoxGeometry(0.42, 0.14, 1.38);
      for (const sx of [1, -1]) {
        const step = new THREE.Mesh(stepGeo, chromeMat);
        step.position.set(sx * 1.18, 0.72, 0.56);
        const fender = new THREE.Mesh(fenderGeo, darkMetalMat);
        fender.position.set(sx * 1.16, 1.16, -1.55);
        this.bodyGroup.add(step, fender);
      }

      // Arka uyarı tamponu
      const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.36, 0.25), hazardMat);
      rearBumper.position.set(0, 0.66, -2.92);
      this.bodyGroup.add(rearBumper);

      // 2. Arka Tuz / Kum Kasası + Kaburgalı Çelik Duvar + Dönen Tuz Serpici
      const bedBase = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.95, 2.75), darkMetalMat);
      bedBase.position.set(0, 1.38, -1.42);
      bedBase.castShadow = true;
      this.bodyGroup.add(bedBase);

      const sidePanelGeo = new THREE.BoxGeometry(0.1, 0.72, 2.68);
      const ribGeo = new THREE.BoxGeometry(0.14, 0.82, 0.1);
      for (const sx of [1, -1]) {
        const panel = new THREE.Mesh(sidePanelGeo, orangeMat);
        panel.position.set(sx * 1.18, 1.45, -1.42);
        this.bodyGroup.add(panel);
        for (const rz of [-2.4, -1.42, -0.45]) {
          const rib = new THREE.Mesh(ribGeo, darkMetalMat);
          rib.position.set(sx * 1.19, 1.45, rz);
          this.bodyGroup.add(rib);
        }
      }

      // Doğal bombeli tuz/kum yığını
      const saltPile = new THREE.Mesh(
        new THREE.SphereGeometry(1.12, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
        new THREE.MeshStandardMaterial({ color: 0xe3dccb, bumpMap: paintBump, bumpScale: 0.06, roughness: 0.92 })
      );
      saltPile.scale.set(0.95, 0.62, 1.12);
      saltPile.position.set(0, 1.82, -1.42);
      this.bodyGroup.add(saltPile);

      // Arka Tuz Serpici Oluk ve Dönen Disk (T tuşuyla döner!)
      const chute = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 0.36), darkMetalMat);
      chute.position.set(0, 0.96, -2.95);
      this.bodyGroup.add(chute);

      this.spreaderDisc = new THREE.Group();
      this.spreaderDisc.position.set(0, 0.62, -3.12);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 12), bladeYellowMat);
      const vane1 = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.09, 0.04), darkMetalMat);
      vane1.position.y = 0.05;
      const vane2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 0.58), darkMetalMat);
      vane2.position.y = 0.05;
      this.spreaderDisc.add(disc, vane1, vane2);
      this.bodyGroup.add(this.spreaderDisc);

      // Arka stop lambaları (fren yapınca parlar!)
      this.tailMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
      const tailGeo = new THREE.BoxGeometry(0.34, 0.17, 0.08);
      const tailL = new THREE.Mesh(tailGeo, this.tailMat);
      tailL.position.set(0.88, 0.94, -2.85);
      const tailR = new THREE.Mesh(tailGeo, this.tailMat);
      tailR.position.set(-0.88, 0.94, -2.85);
      this.bodyGroup.add(tailL, tailR);

      // 3. Motor Kaputu (hafif eğimli - kabin içinden harika görüş sağlar)
      const hood = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.74, 1.46), orangeMat);
      hood.position.set(0, 1.26, 1.88);
      hood.rotation.x = 0.07;
      hood.castShadow = true;
      this.bodyGroup.add(hood);

      // Ön panjur
      const grille = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.58, 0.12), darkMetalMat);
      grille.position.set(0, 1.24, 2.62);
      this.bodyGroup.add(grille);

      for (let g = -2; g <= 2; g++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 0.15), chromeMat);
        slat.position.set(0, 1.24 + g * 0.10, 2.63);
        this.bodyGroup.add(slat);
      }

      // 4. Kabin
      const cabLower = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.92, 1.65), orangeMat);
      cabLower.position.set(0, 1.36, 0.56);
      cabLower.castShadow = true;
      this.bodyGroup.add(cabLower);

      const cabBack = new THREE.Mesh(new THREE.BoxGeometry(2.24, 1.15, 0.14), orangeMat);
      cabBack.position.set(0, 2.28, -0.2);
      cabBack.castShadow = true;
      this.bodyGroup.add(cabBack);

      const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.15, 1.62), orangeMat);
      cabRoof.position.set(0, 2.86, 0.54);
      cabRoof.castShadow = true;
      this.bodyGroup.add(cabRoof);

      const visor = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.11, 0.24), darkMetalMat);
      visor.position.set(0, 2.76, 1.36);
      visor.rotation.x = 0.25;
      this.bodyGroup.add(visor);

      const pillarGeo = new THREE.BoxGeometry(0.11, 1.06, 0.12);
      const aPillarL = new THREE.Mesh(pillarGeo, orangeMat);
      aPillarL.position.set(1.06, 2.32, 1.28);
      aPillarL.rotation.x = -0.14;
      const aPillarR = new THREE.Mesh(pillarGeo, orangeMat);
      aPillarR.position.set(-1.06, 2.32, 1.28);
      aPillarR.rotation.x = -0.14;
      this.bodyGroup.add(aPillarL, aPillarR);

      // Şeffaf ön ve yan camlar
      const windshield = new THREE.Mesh(new THREE.PlaneGeometry(2.02, 0.96), glassMat);
      windshield.position.set(0, 2.32, 1.33);
      windshield.rotation.x = -0.14;
      this.bodyGroup.add(windshield);

      const sideWinGeo = new THREE.PlaneGeometry(1.32, 0.92);
      const winL = new THREE.Mesh(sideWinGeo, glassMat);
      winL.position.set(1.13, 2.32, 0.54);
      winL.rotation.y = Math.PI * 0.5;
      const winR = new THREE.Mesh(sideWinGeo, glassMat);
      winR.position.set(-1.13, 2.32, 0.54);
      winR.rotation.y = -Math.PI * 0.5;
      this.bodyGroup.add(winL, winR);

      // Yan aynalar ve krom egzoz
      const mirrorArmGeo = new THREE.BoxGeometry(0.28, 0.06, 0.06);
      const mirrorGeo = new THREE.BoxGeometry(0.08, 0.36, 0.18);
      for (const sx of [1, -1]) {
        const m = new THREE.Mesh(mirrorGeo, darkMetalMat);
        m.position.set(sx * 1.32, 2.15, 1.22);
        const a = new THREE.Mesh(mirrorArmGeo, darkMetalMat);
        a.position.set(sx * 1.18, 2.15, 1.22);
        this.bodyGroup.add(m, a);
      }

      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.05, 8), chromeMat);
      exhaust.position.set(-1.18, 2.05, -0.18);
      this.bodyGroup.add(exhaust);

      // Tavan havalı kornaları
      const hornGeo = new THREE.CylinderGeometry(0.055, 0.025, 0.42, 7);
      hornGeo.rotateX(Math.PI * 0.5);
      for (const hx of [0.76, -0.76]) {
        const horn = new THREE.Mesh(hornGeo, chromeMat);
        horn.position.set(hx, 2.98, 1.02);
        this.bodyGroup.add(horn);
      }

      // 5. İÇ KABİN DETAYLARI (Işıklı analog kadranlar + dikiz aynası + direksiyon)
      const dash = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.42, 0.58), cabInteriorMat);
      dash.position.set(0, 1.72, 1.06);
      this.bodyGroup.add(dash);

      const gaugeScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.76, 0.24),
        new THREE.MeshBasicMaterial({ map: dashTex })
      );
      gaugeScreen.position.set(0.42, 1.98, 1.06);
      gaugeScreen.rotation.y = Math.PI;
      gaugeScreen.rotation.x = 0.28;
      this.bodyGroup.add(gaugeScreen);

      // İç dikiz aynası (tavan üst orta)
      const rvStem = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.03), darkMetalMat);
      rvStem.position.set(0, 2.74, 1.24);
      const rvFrame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.03), darkMetalMat);
      rvFrame.position.set(0, 2.66, 1.22);
      const rvGlass = new THREE.Mesh(
        new THREE.PlaneGeometry(0.28, 0.068),
        new THREE.MeshStandardMaterial({ color: 0x8fb8de, roughness: 0.05, metalness: 0.95 })
      );
      rvGlass.position.set(0, 2.66, 1.204);
      rvGlass.rotation.y = Math.PI;
      this.bodyGroup.add(rvStem, rvFrame, rvGlass);

      // Direksiyon
      const steerMount = new THREE.Group();
      steerMount.position.set(0.42, 1.88, 0.84);
      steerMount.rotation.x = 0.36;
      this.bodyGroup.add(steerMount);

      this.steeringWheel = new THREE.Group();
      steerMount.add(this.steeringWheel);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.022, 8, 20), smoothRubberMat);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.045, 10), darkMetalMat);
      hub.rotation.x = Math.PI * 0.5;
      const spoke1 = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.026, 0.022), darkMetalMat);
      const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.022), darkMetalMat);
      spoke2.position.y = -0.09;
      const topMark = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.048, 0.052), orangeMat);
      topMark.position.y = 0.20;
      this.steeringWheel.add(rim, hub, spoke1, spoke2, topMark);

      // Ön cam silecekleri
      this.wipers = [];
      for (const wx of [0.68, -0.22]) {
        const pivot = new THREE.Group();
        pivot.position.set(wx, 1.86, 1.38);
        pivot.rotation.x = -0.14;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.48, 0.018), smoothRubberMat);
        arm.position.y = 0.24;
        pivot.add(arm);
        this.bodyGroup.add(pivot);
        this.wipers.push(pivot);
      }

      // 6. Tavan Dönen Sarı Tepe Lambası
      const beaconBase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, 0.34), darkMetalMat);
      beaconBase.position.set(0, 2.98, 0.62);
      this.bodyGroup.add(beaconBase);

      const beaconDome = new THREE.Mesh(
        new THREE.BoxGeometry(1.05, 0.22, 0.28),
        new THREE.MeshStandardMaterial({
          color: 0xffb300,
          emissive: 0xff8800,
          emissiveIntensity: 0.95,
          transparent: true,
          opacity: 0.86
        })
      );
      beaconDome.position.set(0, 3.12, 0.62);
      this.bodyGroup.add(beaconDome);

      this.beaconPivot = new THREE.Group();
      this.beaconPivot.position.set(0, 3.15, 0.62);
      const flashMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.16, 0.24),
        new THREE.MeshBasicMaterial({ color: 0xfff5c0 })
      );
      flashMesh.position.x = 0.32;
      const flashMesh2 = flashMesh.clone();
      flashMesh2.position.x = -0.32;
      this.beaconPivot.add(flashMesh, flashMesh2);
      this.bodyGroup.add(this.beaconPivot);

      this.beaconLight = new THREE.PointLight(0xffa500, 0.8, 16, 1.7);
      this.beaconLight.position.set(0, 3.5, 0.62);
      this.bodyGroup.add(this.beaconLight);

      // 7. Ön Farlar ve Yumuşak Sönümlenen Hacimsel Işık Huzmeleri
      const headMat = new THREE.MeshBasicMaterial({ color: 0xfff8d6 });
      const coneGeo = new THREE.ConeGeometry(2.4, 14.0, 18, 1, true);
      coneGeo.translate(0, -7.0, 0);
      coneGeo.rotateX(-Math.PI * 0.5);
      this.beamMat = new THREE.MeshBasicMaterial({
        map: beamTex,
        color: 0xfff4cc,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });

      for (const hx of [0.78, -0.78]) {
        const housing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, 0.1), darkMetalMat);
        housing.position.set(hx, 1.2, 2.61);
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.08), headMat);
        hl.position.set(hx, 1.2, 2.64);
        this.bodyGroup.add(housing, hl);

        const beam = new THREE.Mesh(coneGeo, this.beamMat);
        beam.position.set(hx, 1.18, 2.68);
        beam.rotation.x = 0.06;
        this.bodyGroup.add(beam);
      }

      this.headlightSpot = new THREE.SpotLight(0xfff1c9, 0, 48, Math.PI / 4.0, 0.45, 1.25);
      this.headlightSpot.position.set(0, 1.6, 2.6);
      this.headlightTarget = new THREE.Object3D();
      this.headlightTarget.position.set(0, 0.1, 17);
      this.bodyGroup.add(this.headlightSpot, this.headlightTarget);
      this.headlightSpot.target = this.headlightTarget;

      // 8. TEKERLEKLER
      const tireGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.46, 14);
      tireGeo.rotateZ(Math.PI * 0.5);
      const hubGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.49, 10);
      hubGeo.rotateZ(Math.PI * 0.5);

      const makeWheel = () => {
        const w = new THREE.Group();
        const tire = new THREE.Mesh(tireGeo, rubberMat);
        tire.castShadow = true;
        const hubM = new THREE.Mesh(hubGeo, chromeMat);
        w.add(tire, hubM);
        return w;
      };

      this.frontWheelPivots = [];
      this.allWheelMeshes = [];

      for (const [wx, wy, wz] of [[1.15, 0.56, 1.65], [-1.15, 0.56, 1.65]]) {
        const pivot = new THREE.Group();
        pivot.position.set(wx, wy, wz);
        const wheel = makeWheel();
        pivot.add(wheel);
        this.group.add(pivot);
        this.frontWheelPivots.push(pivot);
        this.allWheelMeshes.push(wheel);
      }

      for (const [wx, wy, wz] of [[1.15, 0.56, -1.55], [-1.15, 0.56, -1.55]]) {
        const wheel = makeWheel();
        wheel.position.set(wx, wy, wz);
        this.group.add(wheel);
        this.allWheelMeshes.push(wheel);
      }

      // 9. ÖN KAR KÜREME BIÇAĞI
      this.plowArmGroup = new THREE.Group();
      this.plowArmGroup.position.set(0, 0.62, 2.55);
      this.bodyGroup.add(this.plowArmGroup);

      const armGeo = new THREE.BoxGeometry(0.18, 0.16, 1.15);
      const pistonSleeveGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.55, 8);
      pistonSleeveGeo.rotateX(Math.PI * 0.5);
      const pistonRodGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.52, 8);
      pistonRodGeo.rotateX(Math.PI * 0.5);

      for (const sx of [1, -1]) {
        const hArm = new THREE.Mesh(armGeo, darkMetalMat);
        hArm.position.set(sx * 0.52, -0.05, 0.45);
        const sleeve = new THREE.Mesh(pistonSleeveGeo, darkMetalMat);
        sleeve.position.set(sx * 0.72, 0.14, 0.34);
        const rod = new THREE.Mesh(pistonRodGeo, chromeMat);
        rod.position.set(sx * 0.72, 0.14, 0.68);
        this.plowArmGroup.add(hArm, sleeve, rod);
      }

      this.bladePivot = new THREE.Group();
      this.bladePivot.position.set(0, -0.02, 1.0);
      this.plowArmGroup.add(this.bladePivot);

      const bw = CFG.TRUCK.bladeWidth;
      const bladeMid = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.48, 0.14), bladeYellowMat);
      bladeMid.position.set(0, -0.02, 0.08);
      bladeMid.castShadow = true;

      const bladeTop = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.42, 0.13), bladeYellowMat);
      bladeTop.position.set(0, 0.34, 0.16);
      bladeTop.rotation.x = 0.42;
      bladeTop.castShadow = true;

      const bladeBot = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.34, 0.14), bladeYellowMat);
      bladeBot.position.set(0, -0.34, 0.14);
      bladeBot.rotation.x = -0.34;

      const scraper = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.04, 0.14, 0.16), rubberMat);
      scraper.position.set(0, -0.52, 0.18);

      const backStrip = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.1, 0.24, 0.06), hazardMat);
      backStrip.position.set(0, 0.28, 0.03);

      const poleGeo = new THREE.CylinderGeometry(0.032, 0.032, 1.08, 6);
      const poleMat = new THREE.MeshBasicMaterial({ color: 0xff4d1a });
      const poleTipMat = new THREE.MeshBasicMaterial({ color: 0xffe600 });

      for (const sx of [bw * 0.49, -bw * 0.49]) {
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.set(sx, 0.82, 0.18);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), poleTipMat);
        tip.position.set(sx, 1.36, 0.18);
        this.bladePivot.add(pole, tip);
      }

      this.bladePivot.add(bladeMid, bladeTop, bladeBot, scraper, backStrip);
    }

    reset(mapId = 'village') {
      if (mapId === 'drift_track') {
        // Start / Finiş Drift Kemerinin hemen altında, geniş oval viraja dönük başla!
        this.position.set(0, 0, 34);
        this.heading = Math.PI * 0.5;
        this.travelHeading = Math.PI * 0.5;
      } else {
        this.position.set(0, 0, 26);
        this.heading = Math.PI;
        this.travelHeading = Math.PI;
      }
      this.driftAngle = 0;
      this.driftAngleVel = 0;
      this.vx = 0;
      this.vz = 0;
      this.speed = 0;
      this.lateralSlip = 0;
      this.steerAngle = 0;
      this.bladeDown = mapId !== 'drift_track';
      this.bladeAngleMode = 1;
      this.saltOn = false;
      this.driftMode = mapId === 'drift_track';
      this.suspPitch = 0;
      this.suspRoll = 0;
      this.suspBounce = 0;
      this.syncTransform();
    }

    toggleBlade() {
      this.bladeDown = !this.bladeDown;
      this.applyImpactJolt(0.04, this.bladeDown ? 0.16 : -0.14);
      return this.bladeDown;
    }

    toggleSalt() {
      this.saltOn = !this.saltOn;
      return this.saltOn;
    }

    toggleDrift() {
      this.driftMode = !this.driftMode;
      if (this.driftMode) {
        this.travelHeading = this.heading;
        this.driftAngle = 0;
        this.driftAngleVel = 0;
      } else {
        this.driftAngle = 0;
        this.driftAngleVel = 0;
      }
      return this.driftMode;
    }

    setBladeAngle(mode) {
      this.bladeAngleMode = Math.max(-1, Math.min(1, mode));
    }

    setLightingMode(mode) {
      if (mode === 'night') {
        this.headlightSpot.intensity = 2.8;
        this.beaconLight.intensity = 1.9;
        this.beamMat.opacity = 0.36;
      } else if (mode === 'sunset') {
        this.headlightSpot.intensity = 1.1;
        this.beaconLight.intensity = 1.2;
        this.beamMat.opacity = 0.14;
      } else {
        this.headlightSpot.intensity = 0;
        this.beaconLight.intensity = 0.65;
        this.beamMat.opacity = 0.0;
      }
    }

    // Çarpışma veya bıçak darbesinde süspansiyonu sarsar
    applyImpactJolt(bounceImpulse, pitchImpulse) {
      this.suspBounceVel -= bounceImpulse * 3.5;
      this.suspPitchVel += pitchImpulse * 1.4;
    }

    // Gerçekçi 2D sürüş + buzda/karda kayma (drift) + yaylı süspansiyon fiziği
    update(dt, input, snowSystem, world, physicsWorld) {
      const T = CFG.TRUCK;

      // 1. Direksiyon
      let steerInput = 0;
      if (input.left) steerInput += 1;
      if (input.right) steerInput -= 1;

      if (steerInput !== 0) {
        this.steerAngle += steerInput * 3.4 * dt;
        this.steerAngle = Math.max(-T.maxSteerAngle, Math.min(T.maxSteerAngle, this.steerAngle));
      } else {
        const decay = Math.min(1, T.steerReturnSpeed * dt);
        this.steerAngle *= 1 - decay;
        if (Math.abs(this.steerAngle) < 0.005) this.steerAngle = 0;
      }

      // 2. Zemin tutuş analizi (asfalt / kar / kara buz!)
      const fwdX = Math.sin(this.heading);
      const fwdZ = Math.cos(this.heading);
      const rightX = -fwdZ;
      const rightZ = fwdX;

      const snowUnder = snowSystem.getSnowDepthAt(this.position.x, this.position.z);
      const bladeWorldX = this.position.x + fwdX * T.bladeOffsetZ;
      const bladeWorldZ = this.position.z + fwdZ * T.bladeOffsetZ;
      const snowAhead = snowSystem.getSnowDepthAt(bladeWorldX, bladeWorldZ);

      const iceFactor = physicsWorld ? physicsWorld.getIceFactorAt(this.position.x, this.position.z) : 0;
      this.onIce = iceFactor > 0.25;

      // Mevcut hızı ileri ve yanal bileşenlere ayır
      let vFwd = this.vx * fwdX + this.vz * fwdZ;
      let vLat = this.vx * rightX + this.vz * rightZ;

      const throttle = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
      const isBraking = (throttle < 0 && vFwd > 0.4) || (throttle > 0 && vFwd < -0.4);
      this.tailMat.color.setHex(isBraking ? 0xff2a2a : 0x991b1b);

      let newFwdX = fwdX;
      let newFwdZ = fwdZ;
      let newRightX = rightX;
      let newRightZ = rightZ;

      if (this.driftMode) {
        // === SİNEMATİK KAR DRİFTİ FİZİĞİ (BMW Kar Drifti tarzı: geniş 45°-55° pürüzsüz yanlama + ters kontra) ===
        let travelSpd = Math.hypot(this.vx, this.vz);
        const movingDir = (this.vx * Math.sin(this.travelHeading) + this.vz * Math.cos(this.travelHeading)) >= -0.05 ? 1 : -1;
        let signedTravel = travelSpd * movingDir;

        const maxDriftSpd = (this.bladeDown
          ? T.maxForwardSpeed * (1 - Math.min(0.18, snowAhead * 0.16))
          : T.maxForwardSpeed) * 1.42;

        if (throttle > 0) {
          if (signedTravel < 0) {
            signedTravel = Math.min(0, signedTravel + T.brakeDecel * dt);
          } else {
            signedTravel = Math.min(maxDriftSpd, signedTravel + T.accel * 1.45 * dt);
          }
        } else if (throttle < 0) {
          if (signedTravel > 0) {
            signedTravel = Math.max(0, signedTravel - T.brakeDecel * 0.85 * dt);
          } else {
            signedTravel = Math.max(-T.maxReverseSpeed, signedTravel - T.accel * 0.85 * dt);
          }
        } else {
          const drag = 1.85;
          if (Math.abs(signedTravel) <= drag * dt) signedTravel = 0;
          else signedTravel -= Math.sign(signedTravel) * drag * dt;
        }

        const absSpd = Math.abs(signedTravel);
        const dirSign = signedTravel >= 0 ? 1 : -1;
        const spdNorm = Math.min(1, absSpd / 5.0);

        // Viraj yayını takip eden akıcı hareket yönü (travelHeading)
        if (absSpd > 0.15) {
          const curveRate = input.handbrake ? 2.15 : 1.75;
          this.travelHeading += this.steerAngle * curveRate * spdNorm * dirSign * dt;
        }

        // Geniş, kesintisiz 45°-53° yanlama açısı (gaz + direksiyon veya Shift el freniyle anında açılır)
        let targetDrift = 0;
        if (absSpd > 2.2 && dirSign > 0) {
          const steerRatio = this.steerAngle / T.maxSteerAngle;
          const handbrakeBoost = input.handbrake ? 0.94 : 0.84; // ~48°-54°
          const throttleFactor = throttle > 0 ? 1.0 : 0.62;
          targetDrift = steerRatio * handbrakeBoost * throttleFactor * Math.min(1, (absSpd - 1.5) / 6.5);
        }

        // Yumuşak yaylı geçiş: arkayı akıcı savurur, kontrada S-drift yapar, bırakınca pürüzsüz toplar
        const isBuilding = Math.abs(targetDrift) > Math.abs(this.driftAngle) && Math.sign(targetDrift) === Math.sign(this.driftAngle || targetDrift);
        const stiffness = isBuilding ? 18.0 : 12.0;
        const damping = 6.2;
        this.driftAngleVel += ((targetDrift - this.driftAngle) * stiffness - this.driftAngleVel * damping) * dt;
        this.driftAngle += this.driftAngleVel * dt;
        this.driftAngle = Math.max(-0.96, Math.min(0.96, this.driftAngle));

        // Gövde yönü = hareket yönü + drift açısı (burun viraj içine, arka dışa savrulur!)
        this.heading = this.travelHeading + this.driftAngle;

        this.vx = Math.sin(this.travelHeading) * signedTravel;
        this.vz = Math.cos(this.travelHeading) * signedTravel;
        this.speed = signedTravel * Math.cos(this.driftAngle);
        this.lateralSlip = Math.abs(signedTravel * Math.sin(this.driftAngle));

        newFwdX = Math.sin(this.heading);
        newFwdZ = Math.cos(this.heading);
        newRightX = -newFwdZ;
        newRightZ = newFwdX;
      } else {
        // === STANDART GERÇEKÇİ KAR KÜREME FİZİĞİ ===
        const gripMult = this.onIce ? (this.saltOn ? 0.45 : 0.24) : (snowUnder > 0.16 ? 0.68 : 1.0);
        const lateralGrip = this.onIce ? (this.saltOn ? 2.8 : 1.45) : (snowUnder > 0.16 ? 5.2 : 10.5);

        const effectiveMaxFwd = this.bladeDown
          ? T.maxForwardSpeed * (1 - Math.min(0.28, snowAhead * 0.25))
          : T.maxForwardSpeed;

        if (throttle > 0) {
          if (vFwd < 0) {
            vFwd = Math.min(0, vFwd + T.brakeDecel * gripMult * dt);
          } else {
            vFwd = Math.min(effectiveMaxFwd, vFwd + T.accel * (0.55 + 0.45 * gripMult) * dt);
          }
        } else if (throttle < 0) {
          if (vFwd > 0) {
            vFwd = Math.max(0, vFwd - T.brakeDecel * gripMult * dt);
          } else {
            vFwd = Math.max(-T.maxReverseSpeed, vFwd - T.accel * 0.72 * gripMult * dt);
          }
        } else {
          const bladeDownFactor = 1 - this.bladeHeight;
          const drag = (this.onIce ? 1.1 : T.coastDrag) + (bladeDownFactor > 0.5 ? snowAhead * T.snowDragFactor * 4.2 : 0);
          if (Math.abs(vFwd) <= drag * dt) {
            vFwd = 0;
          } else {
            vFwd -= Math.sign(vFwd) * drag * dt;
          }
        }

        const prevHeading = this.heading;
        if (Math.abs(vFwd) > 0.12) {
          const speedNorm = Math.min(1, Math.abs(vFwd) / 5.5);
          const dirSign = vFwd >= 0 ? 1 : -1;
          const turnGrip = this.onIce ? 0.62 : 1.0;
          this.heading += this.steerAngle * T.turnSpeed * speedNorm * dirSign * turnGrip * dt;
        }

        newFwdX = Math.sin(this.heading);
        newFwdZ = Math.cos(this.heading);
        newRightX = -newFwdZ;
        newRightZ = newFwdX;

        const dHeading = this.heading - prevHeading;
        vLat -= vFwd * Math.sin(dHeading) * (this.onIce ? 1.15 : 0.85);
        vLat *= Math.exp(-lateralGrip * dt);

        this.vx = newFwdX * vFwd + newRightX * vLat;
        this.vz = newFwdZ * vFwd + newRightZ * vLat;
        this.speed = vFwd;
        this.lateralSlip = Math.abs(vLat);
        this.travelHeading = this.heading;
      }

      // 4. Konum ve statik bina/ağaç çarpışması
      this.position.x += this.vx * dt;
      this.position.z += this.vz * dt;

      const hit = world.resolveCollisions(this.position, T.radius);
      if (hit) {
        const impactSpd = Math.hypot(this.vx, this.vz);
        if (impactSpd > 2.2) {
          this.applyImpactJolt(Math.min(0.18, impactSpd * 0.015), Math.min(0.3, impactSpd * 0.025));
        }
        this.vx *= 0.35;
        this.vz *= 0.35;
        this.speed *= 0.35;
      }

      // 5. Yay-amortisör süspansiyon simülasyonu (Drift Modunda videodaki gibi daha oturaklı/düz gövde!)
      const accelVal = (this.speed - this._lastSpeed) / Math.max(0.008, dt);
      this._lastSpeed = this.speed;

      const rollScale = this.driftMode ? 0.45 : 1.0;
      const targetPitch = Math.max(-0.065, Math.min(0.07, -accelVal * 0.0024 * rollScale));
      const targetRoll = Math.max(-0.085, Math.min(0.085, -this.steerAngle * Math.min(1, Math.abs(this.speed) / 11) * 0.095 * rollScale));

      // Harmonik yay fiziği (k = sertlik, c = sönümleme)
      const springK = 52;
      const dampC = 9.5;
      this.suspPitchVel += ((targetPitch - this.suspPitch) * springK - this.suspPitchVel * dampC) * dt;
      this.suspPitch += this.suspPitchVel * dt;

      this.suspRollVel += ((targetRoll - this.suspRoll) * springK - this.suspRollVel * dampC) * dt;
      this.suspRoll += this.suspRollVel * dt;

      this.suspBounceVel += ((-this.suspBounce) * 65 - this.suspBounceVel * 10.5) * dt;
      this.suspBounce += this.suspBounceVel * dt;

      // 6. Bıçak kaldırma / açı animasyonu ve kar küreme
      const targetHeight = this.bladeDown ? 0 : 1;
      this.bladeHeight += (targetHeight - this.bladeHeight) * Math.min(1, dt * 8.5);
      this.plowArmGroup.position.y = 0.62 + this.bladeHeight * 0.44;
      this.plowArmGroup.rotation.x = -this.bladeHeight * 0.22;

      const targetYaw = -this.bladeAngleMode * 0.32;
      this.bladeYawCurrent += (targetYaw - this.bladeYawCurrent) * Math.min(1, dt * 9.0);
      this.bladePivot.rotation.y = this.bladeYawCurrent;

      let clearedNow = 0;
      if (this.bladeHeight < 0.32 && Math.abs(this.speed) > 0.2) {
        const bX = this.position.x + newFwdX * T.bladeOffsetZ;
        const bZ = this.position.z + newFwdZ * T.bladeOffsetZ;
        clearedNow = snowSystem.plowArea(
          bX,
          bZ,
          newFwdX,
          newFwdZ,
          T.bladeWidth,
          this.bladeAngleMode,
          this.speed
        );
      }
      this.plowingIntensity += ((clearedNow > 0.05 ? Math.min(1, clearedNow * 0.25) : 0) - this.plowingIntensity) * Math.min(1, dt * 10);

      // 7. Karda lastik izi bırakma ve driftte arka tekerleklerden pudra kar sisi püskürtme!
      this._trackTimer += dt;
      if (this._trackTimer >= 0.045 && Math.hypot(this.vx, this.vz) > 1.2) {
        this._trackTimer = 0;
        const rearX = this.position.x - newFwdX * 1.55;
        const rearZ = this.position.z - newFwdZ * 1.55;
        snowSystem.stampTireTrack(rearX + newRightX * 1.12, rearZ + newRightZ * 1.12);
        snowSystem.stampTireTrack(rearX - newRightX * 1.12, rearZ - newRightZ * 1.12);

        if (this.driftMode && Math.abs(this.driftAngle) > 0.16 && Math.hypot(this.vx, this.vz) > 2.5) {
          const frontX = this.position.x + newFwdX * 1.65;
          const frontZ = this.position.z + newFwdZ * 1.65;
          snowSystem.stampTireTrack(frontX + newRightX * 1.12, frontZ + newRightZ * 1.12);
          snowSystem.stampTireTrack(frontX - newRightX * 1.12, frontZ - newRightZ * 1.12);

          const mistInt = Math.min(1.35, 0.55 + Math.abs(this.driftAngle) * 0.9);
          const sideSign = Math.sign(this.driftAngle) || 1;
          snowSystem.emitDriftMist(rearX + newRightX * 1.12, 0.22, rearZ + newRightZ * 1.12, newRightX * sideSign, newRightZ * sideSign, -newFwdX, -newFwdZ, mistInt, 4);
          snowSystem.emitDriftMist(rearX - newRightX * 1.12, 0.22, rearZ - newRightZ * 1.12, newRightX * sideSign, newRightZ * sideSign, -newFwdX, -newFwdZ, mistInt, 4);
        }
      }

      // 8. Tuz Serpici (T tuşu açıkken arka disk döner, tuz saçar ve buzu eritir!)
      if (this.saltOn) {
        this.spreaderDisc.rotation.y += dt * 18.0;
        const spX = this.position.x - newFwdX * 3.15;
        const spZ = this.position.z - newFwdZ * 3.15;
        this._saltTimer += dt;
        if (this._saltTimer >= 0.045) {
          this._saltTimer = 0;
          snowSystem.emitSalt(spX, 0.72, spZ, newFwdX, newFwdZ, 4);
        }
        if (physicsWorld) {
          physicsWorld.applySaltAt(spX, spZ, dt);
          physicsWorld.applySaltAt(this.position.x, this.position.z, dt * 0.8);
        }
      }

      // 9. Görsel animasyonlar (Drift sırasında ön tekerlekler gerçek ters kontra verir!)
      const wheelSpd = this.driftMode ? Math.hypot(this.vx, this.vz) * (this.speed >= 0 ? 1 : -1) * 1.25 : this.speed;
      this.wheelSpin += (wheelSpd * dt) / 0.56;
      const visualFrontSteer = this.driftMode && Math.abs(this.driftAngle) > 0.14
        ? Math.max(-0.68, Math.min(0.68, -this.driftAngle * 0.78 + this.steerAngle * 0.12))
        : this.steerAngle * 0.82;

      for (const p of this.frontWheelPivots) {
        p.rotation.y = visualFrontSteer;
      }
      for (const w of this.allWheelMeshes) {
        w.rotation.x = this.wheelSpin;
      }

      this.steeringWheel.rotation.z = -(this.driftMode && Math.abs(this.driftAngle) > 0.14 ? visualFrontSteer : this.steerAngle) * 3.1;

      if (this.wipersOn) {
        this.wiperTime += dt * 2.9;
        const sweep = Math.sin(this.wiperTime) * 0.58;
        for (const w of this.wipers) {
          w.rotation.z = sweep;
        }
      }

      this.beaconAngle += dt * 8.5;
      this.beaconPivot.rotation.y = this.beaconAngle;
      this.beaconLight.position.x = Math.cos(this.beaconAngle) * 0.35;
      this.beaconLight.position.z = 0.62 + Math.sin(this.beaconAngle) * 0.35;

      this.engineBob += dt * (8 + Math.abs(this.speed) * 1.4);
      this.bodyGroup.position.y = this.suspBounce + Math.sin(this.engineBob) * (0.007 + Math.abs(this.speed) * 0.001);
      this.bodyGroup.rotation.x = this.suspPitch;
      this.bodyGroup.rotation.z = this.suspRoll;

      this.syncTransform();
      return clearedNow;
    }

    syncTransform() {
      this.group.position.copy(this.position);
      this.group.rotation.y = this.heading;
    }

    getCabCameraPose(outPos, outLookAt) {
      const localEye = new THREE.Vector3(0.42, 2.42, 0.38);
      const localLook = new THREE.Vector3(0.22, 1.48, 8.6);

      this.group.updateMatrixWorld(true);
      outPos.copy(localEye).applyMatrix4(this.bodyGroup.matrixWorld);
      outLookAt.copy(localLook).applyMatrix4(this.bodyGroup.matrixWorld);
    }

    getSpeedKmh() {
      return Math.round(Math.hypot(this.vx, this.vz) * 3.6);
    }
  }

  window.SnowplowTruck = SnowplowTruck;
})();
