// Prosedürel PBR dokular (ahşap, taş, tuğla, kiremit, metal, gösterge paneli, yumuşak gölge, far huzmesi ve ortam yansıması)
(function () {
  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function configureTex(canvas, rx = 1, ry = 1, isColor = true) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    if (isColor) tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return tex;
  }

  // 1. Yatay ahşap ev kaplama dokusu + kabartma (bump)
  function createWoodPlanks(baseHex) {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    const col = new THREE.Color(baseHex);
    const r0 = Math.round(col.r * 255);
    const g0 = Math.round(col.g * 255);
    const b0 = Math.round(col.b * 255);

    const planks = 8;
    const ph = 256 / planks;
    for (let p = 0; p < planks; p++) {
      const shade = 0.88 + Math.random() * 0.22;
      ctx.fillStyle = `rgb(${Math.min(255, r0 * shade)},${Math.min(255, g0 * shade)},${Math.min(255, b0 * shade)})`;
      ctx.fillRect(0, p * ph, 256, ph);

      // İnce ahşap damar çizgileri
      for (let l = 0; l < 12; l++) {
        ctx.fillStyle = l % 2 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.04)';
        ctx.fillRect(0, p * ph + Math.random() * ph, 256, 1.4);
      }

      // Tahta arası koyu derz ve üst hafif parlama
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.fillRect(0, (p + 1) * ph - 2.2, 256, 2.2);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(0, p * ph, 256, 1.5);
    }

    return configureTex(c, 2, 1.5, true);
  }

  function createWoodBump() {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#b4b4b4';
    ctx.fillRect(0, 0, 256, 256);
    const planks = 8;
    const ph = 256 / planks;
    for (let p = 0; p < planks; p++) {
      ctx.fillStyle = '#303030';
      ctx.fillRect(0, (p + 1) * ph - 3, 256, 3);
      for (let l = 0; l < 18; l++) {
        const v = 140 + Math.floor(Math.random() * 55);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(0, p * ph + Math.random() * (ph - 4), 256, 1.5);
      }
    }
    return configureTex(c, 2, 1.5, false);
  }

  // 2. Doğal taş temel dokusu
  function createStoneWall() {
    const c = makeCanvas(256, 128);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#3b424c';
    ctx.fillRect(0, 0, 256, 128);

    const rows = 4;
    const rh = 128 / rows;
    for (let r = 0; r < rows; r++) {
      let x = (r % 2) * -18;
      while (x < 256) {
        const w = 34 + Math.floor(Math.random() * 24);
        const shade = 86 + Math.floor(Math.random() * 44);
        ctx.fillStyle = `rgb(${shade},${shade + 5},${shade + 12})`;
        ctx.fillRect(x + 2, r * rh + 2, w - 4, rh - 4);
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(x + 2, r * rh + 2, w - 4, 3);
        x += w;
      }
    }
    return configureTex(c, 3, 1, true);
  }

  // 3. Tuğla baca dokusu
  function createBrickTexture() {
    const c = makeCanvas(128, 128);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#cbd5e1'; // harç
    ctx.fillRect(0, 0, 128, 128);
    const rows = 8;
    const rh = 128 / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * 16;
      for (let x = -16; x < 128; x += 32) {
        const v = 0.85 + Math.random() * 0.25;
        ctx.fillStyle = `rgb(${Math.round(138 * v)},${Math.round(78 * v)},${Math.round(66 * v)})`;
        ctx.fillRect(x + off + 1.5, r * rh + 1.5, 29, rh - 3);
      }
    }
    return configureTex(c, 1, 2, true);
  }

  // 4. Tahta kasa (çapraz çıtalı gerçekçi ahşap sandık)
  function createCrateTexture() {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#9c6e3e';
    ctx.fillRect(0, 0, 256, 256);

    for (let y = 0; y < 256; y += 32) {
      const s = 0.9 + Math.random() * 0.16;
      ctx.fillStyle = `rgb(${Math.round(156 * s)},${Math.round(110 * s)},${Math.round(62 * s)})`;
      ctx.fillRect(0, y, 256, 30);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(0, y + 30, 256, 2);
    }

    // Çapraz destek tahtası ve dış çerçeve
    ctx.strokeStyle = '#6f4824';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(16, 16);
    ctx.lineTo(240, 240);
    ctx.stroke();

    ctx.lineWidth = 26;
    ctx.strokeRect(13, 13, 230, 230);

    // Köşe çivileri
    ctx.fillStyle = '#2d2620';
    for (const [nx, ny] of [[18, 18], [238, 18], [18, 238], [238, 238]]) {
      ctx.beginPath();
      ctx.arc(nx, ny, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    return configureTex(c, 1, 1, true);
  }

  // 5. Kamyon fırçalanmış / hafif aşınmış boya & metal dokusu
  function createTruckPaintBump() {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1600; i++) {
      const v = 115 + Math.floor(Math.random() * 26);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 6, 1.5);
    }
    // Panel perçin hattı
    ctx.fillStyle = '#606060';
    ctx.fillRect(0, 126, 256, 2);
    return configureTex(c, 2, 2, false);
  }

  // 6. Kış lastiği dişli sırt dokusu (bump)
  function createTireTreadBump() {
    const c = makeCanvas(128, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#303030';
    ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = '#d8d8d8';
    for (let y = 0; y < 256; y += 22) {
      ctx.fillRect(8, y + 3, 48, 13);
      ctx.fillRect(72, y + 11, 48, 13);
    }
    return configureTex(c, 1, 3, false);
  }

  // 7. Kabin içi ışıklı analog gösterge paneli dokusu
  function createDashboardTexture() {
    const c = makeCanvas(512, 160);
    const ctx = c.getContext('2d');

    // Koyu mat panel
    ctx.fillStyle = '#111822';
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 504, 152);

    const drawDial = (cx, cy, r, accent, label) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#090e16';
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Kadran çizgileri
      for (let i = 0; i <= 10; i++) {
        const ang = Math.PI * 0.78 + (i / 10) * Math.PI * 1.44;
        ctx.strokeStyle = i >= 8 ? '#ef4444' : accent;
        ctx.lineWidth = i % 2 === 0 ? 3 : 1.5;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * (r - 14), cy + Math.sin(ang) * (r - 14));
        ctx.lineTo(cx + Math.cos(ang) * (r - 5), cy + Math.sin(ang) * (r - 5));
        ctx.stroke();
      }
      // İbre
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(Math.PI * 1.15) * (r - 16), cy + Math.sin(Math.PI * 1.15) * (r - 16));
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();

      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, cx, cy + 28);
    };

    drawDial(118, 82, 56, '#38bdf8', 'KM/S');
    drawDial(394, 82, 56, '#fbbf24', 'DEVİR');

    // Orta küçük dijital bilgi ekranı
    ctx.fillStyle = '#0c1f2e';
    ctx.fillRect(198, 34, 116, 92);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(198, 34, 116, 92);

    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('4x4 KIŞ', 256, 66);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('-6°C', 256, 94);
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('HİDROLİK OK', 256, 116);

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  // 8. Yumuşak sönümlenen hacimsel far huzmesi dokusu (keskin kenarı tamamen yok eder!)
  function createSoftBeamTexture() {
    const c = makeCanvas(64, 256);
    const ctx = c.getContext('2d');
    // Üst = koni ucu (fara yakın, parlak), Alt = koni tabanı (uzak, tamamen şeffaf)
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, 'rgba(255, 245, 210, 0.95)');
    grad.addColorStop(0.22, 'rgba(255, 238, 195, 0.52)');
    grad.addColorStop(0.62, 'rgba(255, 232, 185, 0.16)');
    grad.addColorStop(1.0, 'rgba(255, 232, 185, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 256);

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  // 9. Yumuşak zemin temas gölgesi (Contact Shadow / Ambient Occlusion)
  function createContactShadowTexture() {
    const c = makeCanvas(128, 128);
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    g.addColorStop(0.0, 'rgba(12, 22, 38, 0.62)');
    g.addColorStop(0.55, 'rgba(12, 22, 38, 0.28)');
    g.addColorStop(1.0, 'rgba(12, 22, 38, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  // 10. Atmosfer moduna göre PBR yansıma haritası (metal, cam ve ıslak asfalta gerçek gökyüzü yansıması verir!)
  function createEnvironmentMap(renderer, mode) {
    const c = makeCanvas(256, 128);
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 128);

    if (mode === 'sunset') {
      grad.addColorStop(0.0, '#2a3559');
      grad.addColorStop(0.32, '#7b6285');
      grad.addColorStop(0.50, '#f5a97f');
      grad.addColorStop(0.58, '#e8d7ce');
      grad.addColorStop(1.0, '#62718a');
    } else if (mode === 'night') {
      grad.addColorStop(0.0, '#070d1c');
      grad.addColorStop(0.45, '#182b4a');
      grad.addColorStop(0.56, '#273a57');
      grad.addColorStop(1.0, '#121b2b');
    } else {
      grad.addColorStop(0.0, '#4d82bd');
      grad.addColorStop(0.42, '#b9daf7');
      grad.addColorStop(0.54, '#eef5fc');
      grad.addColorStop(1.0, '#7c91ab');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);

    // Güneş / Ay parlama noktası (metalik yüzeylerde gerçekçi specular parlama üretir)
    const sunGrad = ctx.createRadialGradient(190, mode === 'sunset' ? 60 : 34, 2, 190, mode === 'sunset' ? 60 : 34, 28);
    if (mode === 'sunset') {
      sunGrad.addColorStop(0, 'rgba(255, 240, 200, 1)');
      sunGrad.addColorStop(1, 'rgba(255, 160, 90, 0)');
    } else if (mode === 'night') {
      sunGrad.addColorStop(0, 'rgba(200, 225, 255, 0.7)');
      sunGrad.addColorStop(1, 'rgba(140, 180, 240, 0)');
    } else {
      sunGrad.addColorStop(0, 'rgba(255, 252, 235, 1)');
      sunGrad.addColorStop(1, 'rgba(255, 250, 220, 0)');
    }
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, 256, 128);

    const equirect = new THREE.CanvasTexture(c);
    equirect.mapping = THREE.EquirectangularReflectionMapping;
    equirect.encoding = THREE.sRGBEncoding;

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envRT = pmrem.fromEquirectangular(equirect);
    equirect.dispose();
    pmrem.dispose();
    return envRT.texture;
  }

  // 11. İnce kar tanesi / kristal dokusu
  function createSoftDotTexture(innerRgba, midRgba) {
    const c = makeCanvas(32, 32);
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
    g.addColorStop(0, innerRgba);
    g.addColorStop(0.5, midRgba);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(c);
  }

  window.ProceduralTextures = {
    createWoodPlanks,
    createWoodBump,
    createStoneWall,
    createBrickTexture,
    createCrateTexture,
    createTruckPaintBump,
    createTireTreadBump,
    createDashboardTexture,
    createSoftBeamTexture,
    createContactShadowTexture,
    createEnvironmentMap,
    createSoftDotTexture
  };
})();
