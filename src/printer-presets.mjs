// Nominal manufacturer build volumes, checked 2026-11-07. These are planning
// envelopes, not a slicer's exclusion zones, nozzle clearance, or printability check.
// Add future printers as data; every entry supplies its manufacturer source.
const preset = (id, name, widthMm, depthMm, heightMm, source, note = '') =>
  Object.freeze({id, name, widthMm, depthMm, heightMm, source, note, bedShape:'rectangular'});
export const printerPresets = Object.freeze([
  preset('bambu-p1p', 'Bambu Lab P1P', 256, 256, 256, 'https://public-cdn.bambulab.com/store/bambulab-P1P-tech-specs.pdf'),
  preset('bambu-p1s', 'Bambu Lab P1S', 256, 256, 256, 'https://cdn1.bambulab.com/documentation/quick-start-59b0cefdc0fc4/P1S/English%20version-Quick%20Start%20Guide%20for%20P1S.pdf'),
  preset('bambu-x1c', 'Bambu Lab X1 Carbon', 256, 256, 256, 'https://public-cdn.bambulab.com/store/bambulab-X1-carbon-tech-specs.pdf?v=20250715085516'),
  preset('bambu-a1', 'Bambu Lab A1', 256, 256, 256, 'https://store.bblcdn.com/8137fad1525a4454ac8a28502edbc919.pdf'),
  preset('bambu-a1-mini', 'Bambu Lab A1 mini', 180, 180, 180, 'https://cdn1.bambulab.com/documentation/quick-start-f507128172bdf/Quick%20start%20guide%20-%20A1%20mini-EN.pdf'),
  preset('bambu-h2d', 'Bambu Lab H2D · single nozzle', 325, 320, 325, 'https://cdn1.bambulab.com/documentation/h2d/en/H2D_Laser_Full_Combo_20250305.pdf', 'Single-nozzle envelope. Dual-nozzle shared area is 300 × 320 mm; combined nozzle reach is 350 × 320 mm.'),
  preset('prusa-mk4s', 'Prusa MK4S', 250, 210, 220, 'https://www.prusa3d.com/en/product/original-prusa-mk4s-3d-printer-kit/'),
  preset('prusa-core-one', 'Prusa CORE One+', 250, 220, 270, 'https://www.prusa3d.com/en/product/prusa-core-one-kit/'),
  preset('prusa-mini', 'Prusa MINI+', 180, 180, 180, 'https://www.prusa3d.com/product/original-prusa-mini-3/'),
  preset('prusa-xl', 'Prusa XL / XL+', 360, 360, 360, 'https://www.prusa3d.com/p/3d-printers/for-makers/original-prusa-xl/'),
  preset('creality-k1', 'Creality K1', 220, 220, 250, 'https://store.creality.com/blogs/all/k1-vs-k1-max-vs-k1c'),
  preset('creality-k1c', 'Creality K1C', 220, 220, 250, 'https://store.creality.com/blogs/all/k1-vs-k1-max-vs-k1c'),
  preset('creality-k1-max', 'Creality K1 Max', 300, 300, 300, 'https://store.creality.com/blogs/all/k1-vs-k1-max-vs-k1c'),
  preset('creality-ender3-v3-se', 'Creality Ender-3 V3 SE', 220, 220, 250, 'https://www.creality.cn/support/creality-ender-3-v3-se'),
  preset('elegoo-neptune4-pro', 'ELEGOO Neptune 4 Pro', 225, 225, 265, 'https://global.elegoo.com/products/elegoo-neptune-4-pro-fdm-3d-printer'),
  preset('elegoo-neptune4-plus', 'ELEGOO Neptune 4 Plus', 320, 320, 385, 'https://us.elegoo.com/products/neptune-4-plus-fdm-3d-printer'),
  preset('elegoo-neptune4-max', 'ELEGOO Neptune 4 Max', 420, 420, 480, 'https://www.elegoo.com/products/neptune-4-max-fdm-3d-printer'),
  preset('anycubic-kobra3', 'Anycubic Kobra 3', 250, 250, 260, 'https://wiki.anycubic.com/kobra-3-combo/anycubic_kobra_3_user_manual-en-v1.2-20240529.pdf'),
  preset('flashforge-ad5m', 'Flashforge Adventurer 5M', 220, 220, 220, 'https://www.flashforge.com/products/adventurer-5m-3d-printer'),
  preset('qidi-plus4', 'QIDI Plus4', 305, 305, 280, 'https://qidi3d.com/pages/qidi-plus-4-techspecs')
]);
export const getPrinterPreset = id => printerPresets.find(p => p.id === id) || null;
