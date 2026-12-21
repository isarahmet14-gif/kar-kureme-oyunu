// Ana oyun döngüsü: 3 atmosfer (Gün Batımı / Gündüz / Gece), fizik olayları, kamera, mini harita ve HUD
(function () {
  const CFG = window.GAME_CONFIG;
  const LIGHTING_MODES = ['sunset', 'day', 'night'];

  class SnowplowGame {
    constructor() {
      this.container = document.getElementById('canvas-container');
      this.started = false;
      this.winShown = false;
      this.elapsedTime = 0;
      this.totalTime = 0;
      this.mapId = 'village'; // 'village' | 'drift_track'
      this.lightingMode = 'sunset'; // Altın saat gün batımı ile çarpıcı ilk izlenim!

      // Kamera durumu
      this.cameraMode = 'topdown';
      this.topdownHeight = 36;
      this.camPosSmooth = new THREE.Vector3(0, 36, 42);
      this.camLookSmooth = new THREE.Vector3(0, 0, 26);

      // Girdi
      this.input = {
        forward: false,
        backward: false,
        left: false,
        right: false,
        handbrake: false
      };

      this._vPos = new THREE.Vector3();
      this._vLook = new THREE.Vector3();
      this._minimapAccum = 0;
      this._hudAccum = 0;
      this._toastTimer = null;
      this._iceToastCooldown = 0;

      this._initRendererAndScene();
      this._initLighting();

      // Atmosferik gökyüzü kubbesi ve PBR yansıma haritaları
      this.sky = new window.AtmosphericSky(this.scene);
      this.envMaps = {
        sunset: window.ProceduralTextures.createEnvironmentMap(this.renderer, 'sunset'),
        day: window.ProceduralTextures.createEnvironmentMap(this.renderer, 'day'),
        night: window.ProceduralTextures.createEnvironmentMap(this.renderer, 'night')
      };
      this.sunDirVec = new THREE.Vector3(66, 26, -42);

      // Sistemler
      this.snowSystem = new window.SnowSystem(this.scene);
      this.world = new window.WinterWorld(this.scene, this.snowSystem);
      this.physics = new window.PhysicsWorld(this.scene);
      this.truck = new window.SnowplowTruck(this.scene);
      this.sound = new window.SoundEngine();
      this.fireworks = new window.FireworkSystem(this.scene, () => {
        this.sound.playFireworkPop();
      });

      this._initUI();
      this._initInput();
      this._applyAtmosphere('sunset');
      this._snapCameraToTruck();
      this._renderMinimap();

      this.lastTime = performance.now();
      requestAnimationFrame((t) => this._loop(t));
    }

    _initRendererAndScene() {
      this.scene = new THREE.Scene();

      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera = new THREE.PerspectiveCamera(54, w / h, 0.12, 280);

      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'default'
      });
      this.renderer.setSize(w, h);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      this.renderer.outputEncoding = THREE.sRGBEncoding;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.04;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      this.container.appendChild(this.renderer.domElement);

      window.addEventListener('resize', () => {
        const nw = window.innerWidth;
        const nh = window.innerHeight;
        this.camera.aspect = nw / nh;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(nw, nh);
      });
    }

    _initLighting() {
      this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x64748b, 0.7);
      this.scene.add(this.hemiLight);

      // Aracı takip eden 2048x2048 yüksek keskinlikli dinamik gölge ışığı
      this.sunLight = new THREE.DirectionalLight(0xfff5e4, 0.95);
      this.sunLight.position.set(42, 62, 34);
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.width = 2048;
      this.sunLight.shadow.mapSize.height = 2048;
      this.sunLight.shadow.camera.near = 8;
      this.sunLight.shadow.camera.far = 175;
      const d = 48;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0005;
      this.scene.add(this.sunLight);
      this.scene.add(this.sunLight.target);
    }

    _applyAtmosphere(mode) {
      this.lightingMode = mode;
      this.scene.environment = this.envMaps[mode];

      if (mode === 'sunset') {
        this.scene.background = new THREE.Color(0xd99b82);
        this.scene.fog = new THREE.FogExp2(0xd89c8a, 0.0046);
        this.hemiLight.color.setHex(0xffd7b3);
        this.hemiLight.groundColor.setHex(0x46567c);
        this.hemiLight.intensity = 0.66;
        this.sunLight.color.setHex(0xffa359);
        this.sunLight.intensity = 1.15;
        this.sunDirVec.set(66, 24, -44);
        this.renderer.toneMappingExposure = 1.05;
        this.ui.btnDayNight.textContent = '🌅 Gün Batımı';
      } else if (mode === 'night') {
        const nightSky = 0x0c1629;
        this.scene.background = new THREE.Color(nightSky);
        this.scene.fog = new THREE.FogExp2(0x13223b, 0.0068);
        this.hemiLight.color.setHex(0x5276ab);
        this.hemiLight.groundColor.setHex(0x152033);
        this.hemiLight.intensity = 0.54;
        this.sunLight.color.setHex(0xa8ceff);
        this.sunLight.intensity = 0.42;
        this.sunDirVec.set(-40, 52, 30);
        this.renderer.toneMappingExposure = 1.1;
        this.ui.btnDayNight.textContent = '🌙 Gece';
      } else {
        const daySky = 0xb9d6f2;
        this.scene.background = new THREE.Color(daySky);
        this.scene.fog = new THREE.FogExp2(0xcde1f5, 0.0042);
        this.hemiLight.color.setHex(0xdbeeff);
        this.hemiLight.groundColor.setHex(0x647c99);
        this.hemiLight.intensity = 0.65;
        this.sunLight.color.setHex(0xfff5e2);
        this.sunLight.intensity = 0.92;
        this.sunDirVec.set(44, 60, 36);
        this.renderer.toneMappingExposure = 1.02;
        this.ui.btnDayNight.textContent = '☀️ Gündüz';
      }

      this.sky.setMode(mode, this.sunDirVec);
      this.world.setLightingMode(mode);
      this.truck.setLightingMode(mode);
    }

    cycleAtmosphere() {
      const idx = (LIGHTING_MODES.indexOf(this.lightingMode) + 1) % LIGHTING_MODES.length;
      const next = LIGHTING_MODES[idx];
      this._applyAtmosphere(next);
      const names = {
        sunset: '🌅 Altın Saat — Kış Gün Batımı',
        day: '☀️ Aydınlık Kış Gündüzü',
        night: '🌙 Karlı Gece — Farlar Aktif'
      };
      this.showToast(names[next], 2200);
    }

    showToast(text, duration = 2600) {
      if (!this.started) return;
      this.ui.toast.textContent = text;
      this.ui.toast.classList.remove('hidden');
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => {
        this.ui.toast.classList.add('hidden');
      }, duration);
    }

    _initUI() {
      this.ui = {
        hud: document.getElementById('hud'),
        toast: document.getElementById('toast'),
        driftMapPrompt: document.getElementById('drift-map-prompt'),
        startOverlay: document.getElementById('start-overlay'),
        winOverlay: document.getElementById('win-overlay'),
        percentText: document.getElementById('percent-text'),
        progressFill: document.getElementById('progress-fill'),
        timerText: document.getElementById('timer-text'),
        volumeText: document.getElementById('volume-text'),
        speedText: document.getElementById('speed-text'),
        surfaceTag: document.getElementById('surface-tag'),
        bladeBtn: document.getElementById('btn-blade-toggle'),
        bladeLabel: document.getElementById('blade-state-label'),
        saltBtn: document.getElementById('btn-salt-toggle'),
        camIndicator: document.getElementById('cam-indicator'),
        btnDrift: document.getElementById('btn-drift'),
        btnDayNight: document.getElementById('btn-daynight'),
        btnSound: document.getElementById('btn-sound'),
        btnReset: document.getElementById('btn-reset'),
        minimapCanvas: document.getElementById('minimap-canvas'),
        winTime: document.getElementById('win-time'),
        winVolume: document.getElementById('win-volume')
      };
      this.minimapCtx = this.ui.minimapCanvas.getContext('2d');

      document.getElementById('btn-start').addEventListener('click', () => {
        this.startGame();
      });

      document.querySelectorAll('.map-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.switchMap(btn.dataset.map);
          btn.blur();
        });
      });

      document.getElementById('btn-prompt-go-drift').addEventListener('click', () => {
        this.ui.driftMapPrompt.classList.add('hidden');
        this.switchMap('drift_track');
      });

      document.getElementById('btn-prompt-stay').addEventListener('click', () => {
        this.ui.driftMapPrompt.classList.add('hidden');
      });

      document.querySelectorAll('.cam-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.setCameraMode(btn.dataset.cam);
          btn.blur();
        });
      });

      this.ui.bladeBtn.addEventListener('click', () => {
        this.toggleBlade();
        this.ui.bladeBtn.blur();
      });

      this.ui.saltBtn.addEventListener('click', () => {
        this.toggleSalt();
        this.ui.saltBtn.blur();
      });

      document.querySelectorAll('.angle-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.setBladeAngle(parseInt(btn.dataset.angle, 10));
          btn.blur();
        });
      });

      this.ui.btnDrift.addEventListener('click', () => {
        this.toggleDrift();
        this.ui.btnDrift.blur();
      });

      this.ui.btnDayNight.addEventListener('click', () => {
        this.cycleAtmosphere();
        this.ui.btnDayNight.blur();
      });

      this.ui.btnSound.addEventListener('click', () => {
        this.sound.init();
        const next = !this.sound.enabled;
        this.sound.setEnabled(next);
        this.ui.btnSound.textContent = next ? '🔊 Ses' : '🔇 Sessiz';
        this.ui.btnSound.blur();
      });

      this.ui.btnReset.addEventListener('click', () => {
        this.resetGame();
        this.ui.btnReset.blur();
      });

      document.getElementById('btn-continue').addEventListener('click', () => {
        this.ui.winOverlay.classList.add('hidden');
      });
      document.getElementById('btn-replay').addEventListener('click', () => {
        this.ui.winOverlay.classList.add('hidden');
        this.resetGame();
      });
    }

    _initInput() {
      window.addEventListener('keydown', (e) => {
        if (!this.started) {
          if (e.code === 'Enter' || e.code === 'Space') {
            e.preventDefault();
            this.startGame();
          }
          return;
        }

        switch (e.code) {
          case 'KeyW':
          case 'ArrowUp':
            this.input.forward = true;
            break;
          case 'KeyS':
          case 'ArrowDown':
            this.input.backward = true;
            break;
          case 'KeyA':
          case 'ArrowLeft':
            this.input.left = true;
            break;
          case 'KeyD':
          case 'ArrowRight':
            this.input.right = true;
            break;
          case 'ShiftLeft':
          case 'ShiftRight':
            this.input.handbrake = true;
            break;
          case 'Space':
            e.preventDefault();
            if (!e.repeat) this.toggleBlade();
            break;
          case 'KeyT':
            if (!e.repeat) this.toggleSalt();
            break;
          case 'KeyX':
            if (!e.repeat) this.toggleDrift();
            break;
          case 'KeyC':
            if (!e.repeat) this.cycleCamera();
            break;
          case 'KeyQ':
            if (!e.repeat) this.setBladeAngle(this.truck.bladeAngleMode - 1);
            break;
          case 'KeyE':
            if (!e.repeat) this.setBladeAngle(this.truck.bladeAngleMode + 1);
            break;
          case 'KeyN':
            if (!e.repeat) this.cycleAtmosphere();
            break;
          case 'KeyM':
            if (!e.repeat) this.ui.btnSound.click();
            break;
          case 'KeyR':
            if (!e.repeat) this.resetGame();
            break;
        }
      });

      window.addEventListener('keyup', (e) => {
        switch (e.code) {
          case 'KeyW':
          case 'ArrowUp':
            this.input.forward = false;
            break;
          case 'KeyS':
          case 'ArrowDown':
            this.input.backward = false;
            break;
          case 'KeyA':
          case 'ArrowLeft':
            this.input.left = false;
            break;
          case 'KeyD':
          case 'ArrowRight':
            this.input.right = false;
            break;
          case 'ShiftLeft':
          case 'ShiftRight':
            this.input.handbrake = false;
            break;
        }
      });

      window.addEventListener('wheel', (e) => {
        if (!this.started || this.cameraMode !== 'topdown') return;
        this.topdownHeight = Math.max(22, Math.min(54, this.topdownHeight + e.deltaY * 0.025));
      }, { passive: true });

      window.addEventListener('blur', () => {
        this.input.forward = false;
        this.input.backward = false;
        this.input.left = false;
        this.input.right = false;
        this.input.handbrake = false;
      });
    }

    startGame() {
      this.started = true;
      this.sound.init();
      this.ui.startOverlay.classList.add('hidden');
      this.ui.hud.classList.remove('hidden');
      this._snapCameraToTruck();
      this.showToast('🚜 Kış ekibi hazır! Konilere ve kardan adamlara dikkat!', 3200);
    }

    switchMap(mapId) {
      if (mapId !== 'village' && mapId !== 'drift_track') return;
      this.mapId = mapId;
      this.ui.driftMapPrompt.classList.add('hidden');

      document.querySelectorAll('.map-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.map === mapId);
      });

      this.snowSystem.setMap(mapId);
      this.world.setMap(mapId);
      this.physics.setMap(mapId);
      this.truck.reset(mapId);
      this.elapsedTime = 0;
      this.winShown = false;
      this.ui.winOverlay.classList.add('hidden');

      if (mapId === 'drift_track') {
        // Drift Pistinde havai fişekler, gece atmosferi, arka drift kamerası ve drift modu otomatik açılır!
        this.fireworks.setActive(true);
        this._applyAtmosphere('night');
        this.setCameraMode('chase');
        this.showToast('🏁 Kar Drift Pisti! Havai fişekler altında W+A/D ve Shift ile yanla!', 3400);
      } else {
        this.fireworks.setActive(false);
        this._applyAtmosphere('sunset');
        this.showToast('🏘️ Kış Kasabası haritasına dönüldü!', 2200);
      }

      this._updateBladeUI();
      this._updateSaltUI();
      this._updateDriftUI();
      this._updateAngleUI();
      this._snapCameraToTruck();
      this._renderMinimap();
      this._updateHUD();
    }

    resetGame() {
      this.snowSystem.resetSnow();
      this.physics.resetAll();
      this.truck.reset(this.mapId);
      this.elapsedTime = 0;
      this.winShown = false;
      this.ui.winOverlay.classList.add('hidden');
      this._updateBladeUI();
      this._updateSaltUI();
      this._updateDriftUI();
      this._updateAngleUI();
      this._snapCameraToTruck();
      this._renderMinimap();
      this._updateHUD();
      this.showToast('❄️ Yeni kar yağışı ve nesneler sıfırlandı!', 2000);
    }

    cycleCamera() {
      const modes = CFG.CAMERA_MODES;
      const nextIdx = (modes.indexOf(this.cameraMode) + 1) % modes.length;
      this.setCameraMode(modes[nextIdx]);
    }

    setCameraMode(mode) {
      if (!CFG.CAMERA_MODES.includes(mode)) return;
      this.cameraMode = mode;

      this.camera.fov = mode === 'cab' ? 68 : (mode === 'chase' ? 58 : 50);
      this.camera.updateProjectionMatrix();

      document.querySelectorAll('.map-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.switchMap(btn.dataset.map);
          btn.blur();
        });
      });

      document.getElementById('btn-prompt-go-drift').addEventListener('click', () => {
        this.ui.driftMapPrompt.classList.add('hidden');
        this.switchMap('drift_track');
      });

      document.getElementById('btn-prompt-stay').addEventListener('click', () => {
        this.ui.driftMapPrompt.classList.add('hidden');
      });

      document.querySelectorAll('.cam-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.cam === mode);
      });
      this.ui.camIndicator.textContent = CFG.CAMERA_LABELS[mode];
      this._snapCameraToTruck();
    }

    toggleBlade() {
      const isDown = this.truck.toggleBlade();
      this.sound.playBladeClick(isDown);
      this._updateBladeUI();
    }

    toggleSalt() {
      const on = this.truck.toggleSalt();
      this._updateSaltUI();
      this.showToast(on ? '🧂 Tuz serpici aktif — buzlu yolları eritir!' : '🧂 Tuz serpici kapatıldı', 2000);
    }

    toggleDrift() {
      const on = this.truck.toggleDrift();
      this._updateDriftUI();
      if (on && this.mapId === 'village') {
        this.ui.driftMapPrompt.classList.remove('hidden');
      } else {
        this.ui.driftMapPrompt.classList.add('hidden');
      }
      this.showToast(on ? '🏎️ Kar Drifti aktif — W+A/D ile geniş yanla, Shift ile el freni!' : '🏎️ Drift Modu kapatıldı', 2800);
    }

    setBladeAngle(mode) {
      this.truck.setBladeAngle(mode);
      this._updateAngleUI();
    }

    _updateBladeUI() {
      const isDown = this.truck.bladeDown;
      this.ui.bladeBtn.classList.toggle('down', isDown);
      this.ui.bladeBtn.classList.toggle('up', !isDown);
      this.ui.bladeLabel.textContent = isDown ? 'Bıçak: Yerde' : 'Bıçak: Kalkık';
    }

    _updateSaltUI() {
      this.ui.saltBtn.classList.toggle('active', this.truck.saltOn);
      this.ui.saltBtn.textContent = this.truck.saltOn ? '🧂 Tuzlama: Açık' : '🧂 Tuzla';
    }

    _updateDriftUI() {
      this.ui.btnDrift.classList.toggle('active', this.truck.driftMode);
      this.ui.btnDrift.textContent = this.truck.driftMode ? '🏎️ Drift: Açık' : '🏎️ Drift';
    }

    _updateAngleUI() {
      const cur = String(this.truck.bladeAngleMode);
      document.querySelectorAll('.angle-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.angle === cur);
      });
    }

    _snapCameraToTruck() {
      const p = this.truck.position;
      const fwdX = Math.sin(this.truck.heading);
      const fwdZ = Math.cos(this.truck.heading);

      if (this.cameraMode === 'topdown') {
        this.camPosSmooth.set(p.x, this.topdownHeight, p.z + this.topdownHeight * 0.42);
        this.camLookSmooth.set(p.x, 0, p.z);
        this.camera.position.copy(this.camPosSmooth);
        this.camera.lookAt(this.camLookSmooth);
      } else if (this.cameraMode === 'chase') {
        this.camPosSmooth.set(p.x - fwdX * 10.5, 5.1, p.z - fwdZ * 10.5);
        this.camLookSmooth.set(p.x + fwdX * 4.5, 1.4, p.z + fwdZ * 4.5);
        this.camera.position.copy(this.camPosSmooth);
        this.camera.lookAt(this.camLookSmooth);
      } else if (this.cameraMode === 'cab') {
        this.truck.getCabCameraPose(this._vPos, this._vLook);
        this.camera.position.copy(this._vPos);
        this.camera.lookAt(this._vLook);
      }
    }

    _updateCamera(dt) {
      if (!this.started) {
        const t = performance.now() * 0.00018;
        this.camera.position.set(Math.sin(t) * 46, 26, Math.cos(t) * 46);
        this.camera.lookAt(0, 1, 0);
        return;
      }

      const p = this.truck.position;
      const fwdX = Math.sin(this.truck.heading);
      const fwdZ = Math.cos(this.truck.heading);
      const smooth = 1 - Math.exp(-6.5 * dt);

      if (this.cameraMode === 'cab') {
        this.truck.getCabCameraPose(this._vPos, this._vLook);
        this.camera.position.copy(this._vPos);
        this.camera.lookAt(this._vLook);
      } else if (this.cameraMode === 'topdown') {
        const lead = Math.min(5, Math.abs(this.truck.speed) * 0.32) * Math.sign(this.truck.speed || 1);
        const targetX = p.x + fwdX * lead;
        const targetZ = p.z + fwdZ * lead;

        this._vPos.set(targetX, this.topdownHeight, targetZ + this.topdownHeight * 0.42);
        this._vLook.set(targetX, 0, targetZ);

        this.camPosSmooth.lerp(this._vPos, smooth);
        this.camLookSmooth.lerp(this._vLook, smooth);
        this.camera.position.copy(this.camPosSmooth);
        this.camera.lookAt(this.camLookSmooth);
      } else {
        // Drift Modunda kamera aracın burnuna değil gidiş yayına bakar -> 45°-55° yanlama açısı net görünür!
        const camHeading = this.truck.driftMode
          ? this.truck.heading - this.truck.driftAngle * 0.72
          : this.truck.heading;
        const cFwdX = Math.sin(camHeading);
        const cFwdZ = Math.cos(camHeading);

        this._vPos.set(p.x - cFwdX * 10.8, 4.8, p.z - cFwdZ * 10.8);
        this._vLook.set(p.x + cFwdX * 4.5, 1.4, p.z + cFwdZ * 4.5);

        this.camPosSmooth.lerp(this._vPos, smooth);
        this.camLookSmooth.lerp(this._vLook, smooth);
        this.camera.position.copy(this.camPosSmooth);
        this.camera.lookAt(this.camLookSmooth);
      }
    }

    _formatTime(sec) {
      const s = Math.floor(sec);
      const m = Math.floor(s / 60);
      const rem = s % 60;
      return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
    }

    _handlePhysicsEvents() {
      const events = this.physics.consumeEvents();
      for (const ev of events) {
        if (ev.type === 'impact') {
          this.sound.playImpact(ev.payload.sound, ev.payload.intensity);
        } else if (ev.type === 'snowman_smash') {
          this.sound.playImpact('snow', 1.0);
          this.showToast('⛄ Eyvah! Kardan adam kartoplarına ayrıldı!', 2800);
        } else if (ev.type === 'ice_melted') {
          this.sound.playIceMelted();
          this.showToast('✨ Buzlu zemin tuzla tamamen eritildi!', 2600);
        }
      }
    }

    _updateHUD() {
      const pct = this.snowSystem.getClearedPercentage();
      const pctRound = Math.floor(pct);
      this.ui.percentText.textContent = `%${pctRound}`;
      this.ui.progressFill.style.width = `${Math.min(100, pct)}%`;
      this.ui.timerText.textContent = this._formatTime(this.elapsedTime);
      this.ui.volumeText.textContent = `${Math.round(this.snowSystem.totalPlowedVolume)} m³`;
      this.ui.speedText.textContent = String(this.truck.getSpeedKmh());

      // Yüzey tutuş etiketi (Drift Açısı / Buz / Kar / Asfalt)
      const snowUnder = this.snowSystem.getSnowDepthAt(this.truck.position.x, this.truck.position.z);
      const driftDeg = Math.round(Math.abs(this.truck.driftAngle || 0) * (180 / Math.PI));
      if (this.truck.driftMode && driftDeg >= 10) {
        this.ui.surfaceTag.textContent = `🏎️ Drift ${driftDeg}°`;
        this.ui.surfaceTag.className = 'surface-tag drift';
      } else if (this.truck.onIce) {
        this.ui.surfaceTag.textContent = '🧊 Buz!';
        this.ui.surfaceTag.className = 'surface-tag ice';
        if (this._iceToastCooldown <= 0 && !this.truck.saltOn) {
          this._iceToastCooldown = 7;
          this.showToast('🧊 Kaygan kara buz! Eritmek için T ile tuz serp!', 2800);
        }
      } else if (snowUnder > 0.16) {
        this.ui.surfaceTag.textContent = '❄️ Kar';
        this.ui.surfaceTag.className = 'surface-tag';
      } else {
        this.ui.surfaceTag.textContent = '🛣️ Asfalt';
        this.ui.surfaceTag.className = 'surface-tag asphalt';
      }

      if (!this.winShown && pct >= CFG.WIN_PERCENTAGE) {
        this.winShown = true;
        this.ui.winTime.textContent = this._formatTime(this.elapsedTime);
        this.ui.winVolume.textContent = `${Math.round(this.snowSystem.totalPlowedVolume)} m³`;
        this.ui.winOverlay.classList.remove('hidden');
        this.sound.playVictory();
      }
    }

    _renderMinimap() {
      const ctx = this.minimapCtx;
      const w = this.ui.minimapCanvas.width;
      const h = this.ui.minimapCanvas.height;

      ctx.fillStyle = '#182332';
      ctx.fillRect(0, 0, w, h);

      const ss = this.snowSystem;
      const n = ss.vertsPerSide;
      const step = 2;
      const pxScaleX = w / n;
      const pxScaleY = h / n;
      const cellW = Math.ceil(step * pxScaleX) + 0.5;
      const cellH = Math.ceil(step * pxScaleY) + 0.5;

      for (let j = 0; j < n; j += step) {
        const row = j * n;
        for (let i = 0; i < n; i += step) {
          const idx = row + i;
          if (ss.cellType[idx] === 2) {
            ctx.fillStyle = ss.depth[idx] < CFG.CLEARED_THRESHOLD ? '#3a4656' : '#e2f0ff';
            ctx.fillRect(i * pxScaleX, j * pxScaleY, cellW, cellH);
          }
        }
      }

      // Erimeyen kara buz yamalarını açık mavi olarak mini haritada göster
      for (const patch of this.physics.icePatches) {
        if (patch.melt >= 0.95) continue;
        const ix = ((patch.x + CFG.HALF_MAP) / CFG.MAP_SIZE) * w;
        const iz = ((patch.z + CFG.HALF_MAP) / CFG.MAP_SIZE) * h;
        const irx = (patch.rx / CFG.MAP_SIZE) * w;
        const irz = (patch.rz / CFG.MAP_SIZE) * h;
        ctx.fillStyle = `rgba(56, 189, 248, ${0.75 * (1 - patch.melt)})`;
        ctx.beginPath();
        ctx.ellipse(ix, iz, irx, irz, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Araç simgesi
      const tx = ((this.truck.position.x + CFG.HALF_MAP) / CFG.MAP_SIZE) * w;
      const tz = ((this.truck.position.z + CFG.HALF_MAP) / CFG.MAP_SIZE) * h;

      ctx.save();
      ctx.translate(tx, tz);
      ctx.rotate(-this.truck.heading + Math.PI);
      ctx.fillStyle = '#f97316';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -6.5);
      ctx.lineTo(5, 5.5);
      ctx.lineTo(0, 3);
      ctx.lineTo(-5, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    _loop(now) {
      requestAnimationFrame((t) => this._loop(t));

      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.totalTime += dt;
      if (this._iceToastCooldown > 0) this._iceToastCooldown -= dt;

      if (this.started) {
        if (!this.winShown) {
          this.elapsedTime += dt;
        }
        this.truck.update(dt, this.input, this.snowSystem, this.world, this.physics);
        this.physics.update(dt, this.truck, this.world, this.snowSystem);
        this._handlePhysicsEvents();

        const speedRatio = Math.min(1, Math.hypot(this.truck.vx, this.truck.vz) / CFG.TRUCK.maxForwardSpeed);
        const slipRatio = Math.min(1, this.truck.lateralSlip / 5.5);
        this.sound.update(speedRatio, this.truck.plowingIntensity, slipRatio, this.truck.saltOn);
      }

      // Dinamik gölge kamerasını ve gökyüzü kubbesini araçla hizala
      const tx = Math.round(this.truck.position.x * 2) * 0.5;
      const tz = Math.round(this.truck.position.z * 2) * 0.5;
      this.sunLight.target.position.set(tx, 0, tz);
      this.sunLight.position.set(tx + this.sunDirVec.x, this.sunDirVec.y, tz + this.sunDirVec.z);

      this.sky.update(this.totalTime, this.truck.position);
      this.world.update(dt, this.totalTime);
      this.fireworks.update(dt);
      this.snowSystem.update(dt, this.truck.position.x, this.truck.position.z);
      this._updateCamera(dt);

      this._hudAccum += dt;
      if (this._hudAccum >= 0.08) {
        this._hudAccum = 0;
        this._updateHUD();
      }

      this._minimapAccum += dt;
      if (this._minimapAccum >= 0.14) {
        this._minimapAccum = 0;
        this._renderMinimap();
      }

      this.renderer.render(this.scene, this.camera);
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.game = new SnowplowGame();
  });
})();
