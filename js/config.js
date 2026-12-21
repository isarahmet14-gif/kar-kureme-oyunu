// Oyun yapılandırması ve harita sabitleri
window.GAME_CONFIG = {
  // Harita boyutları (metre)
  MAP_SIZE: 120,
  HALF_MAP: 60,
  PLAYABLE_LIMIT: 55,

  // Kar ızgarası çözünürlüğü (daha keskin ve pürüzsüz yol kenarları için 168x168)
  GRID_RES: 168,

  // Kar derinliği ve yığma parametreleri
  INITIAL_ROAD_SNOW: 0.62,
  INITIAL_TERRAIN_SNOW: 0.78,
  MAX_SNOW_DEPTH: 1.55,
  CLEARED_THRESHOLD: 0.14,     // Bu derinliğin altı "temizlenmiş" sayılır
  WIN_PERCENTAGE: 95,          // %95 yol temizlenince görev tamamlanır

  // Yol geometrisi (merkez 0,0)
  ROADS: {
    loopCenter: 36,            // Dış çevre yolunun merkez ekseni (-36 ve +36)
    loopWidth: 11.5,           // Dış çevre yolu genişliği
    centerAveWidth: 10.5,      // Orta cadde genişliği (x = 0)
    plazaHalfW: 13,            // Merkez meydan yarı genişlik
    plazaHalfD: 9.5,           // Merkez meydan yarı uzunluk
    sidewalkExtra: 2.1         // Kaldırım genişliği
  },

  // Araç fiziği
  TRUCK: {
    maxForwardSpeed: 11.5,     // m/s (~41 km/h)
    maxReverseSpeed: 5.5,      // m/s (~20 km/h)
    accel: 10.5,
    brakeDecel: 22.0,
    coastDrag: 3.4,
    snowDragFactor: 0.38,      // Bıçak inikken karda direnç
    turnSpeed: 2.15,           // rad/s
    steerReturnSpeed: 6.5,
    maxSteerAngle: 0.62,
    bladeWidth: 4.5,
    bladeOffsetZ: 3.55,        // Aracın merkezinden bıçağın öne uzaklığı
    radius: 2.3                // Çarpışma yarıçapı
  },

  // Kamera ön ayarları
  CAMERA_MODES: ['topdown', 'cab', 'chase'],
  CAMERA_LABELS: {
    topdown: 'Üstten Görünüm',
    cab: 'Kabin İçi',
    chase: 'Arka Takip'
  }
};
