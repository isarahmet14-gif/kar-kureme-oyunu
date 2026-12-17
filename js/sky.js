// GLSL Prosedürel Gökyüzü Kubbesi: gün batımı/gündüz/gece degrade geçişleri, parlayan güneş/ay diski ve gece yıldızları
(function () {
  const VERTEX_SHADER = `
    varying vec3 vWorldDir;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldDir = normalize(position);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const FRAGMENT_SHADER = `
    uniform vec3 uTopColor;
    uniform vec3 uMidColor;
    uniform vec3 uHorizonColor;
    uniform vec3 uSunDir;
    uniform vec3 uSunColor;
    uniform float uSunIntensity;
    uniform float uStarIntensity;
    uniform float uTime;

    varying vec3 vWorldDir;

    float hash31(vec3 p) {
      p = fract(p * 0.1031);
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z);
    }

    void main() {
      vec3 dir = normalize(vWorldDir);
      float h = clamp(dir.y, 0.0, 1.0);

      // Yumuşak 3 duraklı atmosferik gökyüzü geçişi
      vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.24, h));
      col = mix(col, uTopColor, smoothstep(0.18, 0.78, h));

      // İnce yüksek kış bulut şeritleri
      float cloudWave = sin(dir.x * 7.5 + uTime * 0.06) * cos(dir.z * 6.2 - uTime * 0.04);
      float cloudBand = smoothstep(0.12, 0.42, h) * (1.0 - smoothstep(0.45, 0.82, h));
      col += uSunColor * max(0.0, cloudWave) * cloudBand * 0.065;

      // Güneş / Ay diski ve yumuşak atmosfer halesi
      float sunCos = max(0.0, dot(dir, normalize(uSunDir)));
      float sunHalo = pow(sunCos, 10.0) * 0.42 + pow(sunCos, 64.0) * 0.55;
      float sunDisc = smoothstep(0.9965, 0.9988, sunCos) * 1.4;
      col += uSunColor * (sunHalo + sunDisc) * uSunIntensity;

      // Gece gökyüzünde kırpışan yıldızlar + hafif kutup ışığı tülü
      if (uStarIntensity > 0.01 && h > 0.08) {
        vec3 grid = floor(dir * 165.0);
        float rnd = hash31(grid);
        if (rnd > 0.9935) {
          float twinkle = 0.55 + 0.45 * sin(uTime * 2.5 + rnd * 120.0);
          col += vec3(0.86, 0.93, 1.0) * twinkle * uStarIntensity * smoothstep(0.08, 0.28, h);
        }
        // Çok hafif kuzey ışığı parıltısı (estetik sürpriz!)
        float aurora = sin(dir.x * 5.0 + uTime * 0.22) * sin(dir.z * 4.0 + dir.x * 2.0 - uTime * 0.14);
        float auroraMask = smoothstep(0.14, 0.36, h) * (1.0 - smoothstep(0.38, 0.68, h));
        col += vec3(0.12, 0.55, 0.48) * max(0.0, aurora) * auroraMask * uStarIntensity * 0.28;
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  class AtmosphericSky {
    constructor(scene) {
      this.uniforms = {
        uTopColor: { value: new THREE.Color(0x28365e) },
        uMidColor: { value: new THREE.Color(0x8a647f) },
        uHorizonColor: { value: new THREE.Color(0xf2a57c) },
        uSunDir: { value: new THREE.Vector3(0.75, 0.25, -0.55).normalize() },
        uSunColor: { value: new THREE.Color(0xffc98b) },
        uSunIntensity: { value: 1.0 },
        uStarIntensity: { value: 0.0 },
        uTime: { value: 0 }
      };

      const geo = new THREE.SphereGeometry(235, 32, 20);
      const mat = new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: VERTEX_SHADER,
        fragmentShader: FRAGMENT_SHADER,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false
      });

      this.mesh = new THREE.Mesh(geo, mat);
      scene.add(this.mesh);
    }

    setMode(mode, sunPosition) {
      this.uniforms.uSunDir.value.copy(sunPosition).normalize();

      if (mode === 'sunset') {
        this.uniforms.uTopColor.value.setHex(0x23325c);
        this.uniforms.uMidColor.value.setHex(0x8e627e);
        this.uniforms.uHorizonColor.value.setHex(0xf4a87e);
        this.uniforms.uSunColor.value.setHex(0xffc882);
        this.uniforms.uSunIntensity.value = 1.05;
        this.uniforms.uStarIntensity.value = 0.12;
      } else if (mode === 'night') {
        this.uniforms.uTopColor.value.setHex(0x050a18);
        this.uniforms.uMidColor.value.setHex(0x0f1d38);
        this.uniforms.uHorizonColor.value.setHex(0x1f3354);
        this.uniforms.uSunColor.value.setHex(0xcbe0ff);
        this.uniforms.uSunIntensity.value = 0.65;
        this.uniforms.uStarIntensity.value = 1.0;
      } else {
        this.uniforms.uTopColor.value.setHex(0x3b76ba);
        this.uniforms.uMidColor.value.setHex(0x8cc0eb);
        this.uniforms.uHorizonColor.value.setHex(0xddebf7);
        this.uniforms.uSunColor.value.setHex(0xfff6dd);
        this.uniforms.uSunIntensity.value = 0.85;
        this.uniforms.uStarIntensity.value = 0.0;
      }
    }

    update(timeSec, focusPos) {
      this.uniforms.uTime.value = timeSec;
      this.mesh.position.set(focusPos.x, 0, focusPos.z);
    }
  }

  window.AtmosphericSky = AtmosphericSky;
})();
