import * as THREE from 'three';
import {
  HardwareMaterialPalette,
  addHotspotAnchor,
  createBusPirateIpsTexture,
  createChipIC,
  createLed,
  createMicroUsbPort,
  createPinHeader,
  createRj45Jack,
  createRoundedBoxGeometry,
  createSilkscreenDecal,
  createSilkscreenTexture,
  createSmaConnector,
  createTactileButton,
  createUsbCPort,
} from './materials';

/** 11. Bus Pirate 5 (RP2040 Rev 10, Dangerous Prototypes) */
export function buildBusPirate(mats: HardwareMaterialPalette): THREE.Group {
  const root = new THREE.Group();

  // Translucent smoked-acrylic square enclosure revealing internal PCB & RGB ring
  const lowerCase = new THREE.Mesh(createRoundedBoxGeometry(2.26, 0.24, 2.26, 0.22, 0.03), mats.smokedAcrylic);
  lowerCase.position.y = -0.12;
  root.add(lowerCase);

  // Internal matte black PCB
  const pcb = new THREE.Mesh(createRoundedBoxGeometry(2.04, 0.08, 2.04, 0.16, 0.01), mats.pcbBlack);
  root.add(pcb);

  // 18-LED perimeter RGB NeoPixel ring visible glowing through translucent walls
  const ringColors = [0x38bdf8, 0x22d3ee, 0x34d399, 0xa78bfa, 0xf472b6, 0x38bdf8];
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    const led = createLed(ringColors[i % ringColors.length], 0.065, 1.1);
    led.position.set(Math.cos(angle) * 0.86, 0.06, Math.sin(angle) * 0.86);
    root.add(led);
  }

  // Translucent top lid
  const upperCase = new THREE.Mesh(createRoundedBoxGeometry(2.26, 0.28, 2.26, 0.22, 0.03), mats.smokedAcrylic);
  upperCase.position.y = 0.16;
  root.add(upperCase);

  // Center 240x320 Color IPS Status Display
  const ipsBezel = new THREE.Mesh(createRoundedBoxGeometry(1.18, 0.06, 1.48, 0.08, 0.01), mats.matteBlackPlastic);
  ipsBezel.position.set(0, 0.295, -0.05);
  root.add(ipsBezel);

  const ipsTex = createBusPirateIpsTexture();
  mats.textures.push(ipsTex);
  const ipsMat = new THREE.MeshStandardMaterial({
    map: ipsTex,
    emissive: new THREE.Color(0x1e3a5f),
    emissiveMap: ipsTex,
    emissiveIntensity: 0.45,
    roughness: 0.15,
    metalness: 0.06,
  });
  const ipsScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 1.32), ipsMat);
  ipsScreen.rotation.x = -Math.PI / 2;
  ipsScreen.position.set(0, 0.33, -0.05);
  root.add(ipsScreen);
  addHotspotAnchor(root, 'ips-lcd', 0, 0.36, -0.05);

  // 10-Pin Shrouded Buffered I/O Header protruding from front edge (+Z)
  const ioHeader = createPinHeader(1, 10, 0.135, mats, { shrouded: true, pinHeight: 0.24 });
  ioHeader.rotation.x = Math.PI / 2;
  ioHeader.position.set(0, 0.02, 1.12);
  root.add(ioHeader);
  addHotspotAnchor(root, 'io-header', 0, 0.08, 1.28);

  // USB Type-C Console & Storage Port on rear edge (-Z)
  const usbc = createUsbCPort(mats, 'female');
  usbc.rotation.y = Math.PI / 2;
  usbc.position.set(0, 0.02, -1.12);
  root.add(usbc);
  addHotspotAnchor(root, 'usbc-port', 0, 0.08, -1.2);

  // Programmable Tactile User Button on right corner
  const userBtn = createTactileButton(mats, { radius: 0.12, height: 0.09, capMaterial: mats.flipperOrange });
  userBtn.position.set(0.84, 0.28, 0.72);
  root.add(userBtn);
  addHotspotAnchor(root, 'user-button', 0.84, 0.38, 0.72);

  return root;
}

/** 12. Raspberry Pi 5 (8GB Model) */
export function buildRaspberryPi5(mats: HardwareMaterialPalette): THREE.Group {
  const root = new THREE.Group();

  // Signature emerald-green 85mm x 56mm PCB
  const pcb = new THREE.Mesh(createRoundedBoxGeometry(3.4, 0.1, 2.24, 0.1, 0.01), mats.pcbGreen);
  root.add(pcb);

  // 4 Gold-plated mounting holes at corners
  for (const [mx, mz] of [
    [-1.46, -0.88],
    [1.46, -0.88],
    [-1.46, 0.88],
    [1.46, 0.88],
  ]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 8, 18), mats.goldMetal);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(mx, 0.055, mz);
    root.add(ring);
  }

  // 40-Pin (2x20) Male Gold GPIO Header along rear edge (-Z)
  const gpio = createPinHeader(2, 20, 0.115, mats, { pinHeight: 0.28 });
  gpio.position.set(-0.22, 0.05, -0.86);
  root.add(gpio);
  addHotspotAnchor(root, 'gpio-40', -0.22, 0.38, -0.86);

  // Broadcom BCM2712 silver-lidded SoC + Black RP1 Southbridge I/O Controller + LPDDR4X RAM
  const bcm2712 = createChipIC(0.68, 0.11, 0.68, mats, { metallicLid: true, label: 'BCM2712' });
  bcm2712.position.set(-0.42, 0.05, 0.05);
  root.add(bcm2712);

  const rp1 = createChipIC(0.48, 0.08, 0.48, mats, { label: 'RP1' });
  rp1.position.set(0.45, 0.05, 0.32);
  root.add(rp1);

  const ram = createChipIC(0.46, 0.07, 0.36, mats, { label: '8GB' });
  ram.position.set(-0.42, 0.05, -0.46);
  root.add(ram);

  // Metal RF Wi-Fi/BLE shield can on top-left corner
  const rfCan = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.44), mats.usbMetal);
  rfCan.position.set(-1.18, 0.12, -0.35);
  root.add(rfCan);
  addHotspotAnchor(root, 'bcm2712-rp1', -0.05, 0.24, 0.16);

  // Right-edge port bank: Gigabit Ethernet RJ45 + 2x USB 3.0 (blue) + 2x USB 2.0 (black)
  const eth = createRj45Jack(mats, 0.96);
  eth.position.set(1.44, 0.05, 0.62);
  root.add(eth);

  const makeDualUsbStack = (zPos: number, isUsb3: boolean) => {
    const stack = new THREE.Group();
    const cage = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 0.54), mats.usbMetal);
    cage.position.y = 0.28;
    stack.add(cage);
    for (const yOff of [0.16, 0.4]) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.15, 0.44), mats.icEpoxy);
      slot.position.set(0.26, yOff, 0);
      stack.add(slot);
      const tongue = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.045, 0.38),
        isUsb3 ? mats.usbBlueTongue : mats.usbBlackTongue,
      );
      tongue.position.set(0.25, yOff - 0.02, 0);
      stack.add(tongue);
    }
    stack.position.set(1.44, 0.05, zPos);
    return stack;
  };
  root.add(makeDualUsbStack(-0.02, true));
  root.add(makeDualUsbStack(-0.64, false));
  addHotspotAnchor(root, 'usb-eth', 1.62, 0.38, 0.02);

  // PCIe 2.0 x1 FFC Connector on left edge (-X)
  const pcieBody = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.72), mats.whitePlastic);
  pcieBody.position.set(-1.54, 0.13, 0.22);
  const pcieLatch = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.74), mats.matteBlackPlastic);
  pcieLatch.position.set(-1.62, 0.14, 0.22);
  root.add(pcieBody, pcieLatch);
  addHotspotAnchor(root, 'pcie-ffc', -1.62, 0.24, 0.22);

  // Front-edge (+Z) USB-C PD power + Dual Micro-HDMI + Power Button
  const usbcPd = createUsbCPort(mats, 'female');
  usbcPd.rotation.y = -Math.PI / 2;
  usbcPd.position.set(-1.12, 0.11, 1.06);
  root.add(usbcPd);

  for (const hx of [-0.46, 0.1]) {
    const hdmi = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.13, 0.22), mats.usbMetal);
    hdmi.position.set(hx, 0.115, 1.04);
    const hdmiSlot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.05), mats.icEpoxy);
    hdmiSlot.position.set(hx, 0.115, 1.14);
    root.add(hdmi, hdmiSlot);
  }
  const pwrBtn = createTactileButton(mats, { radius: 0.06, height: 0.06 });
  pwrBtn.rotation.z = Math.PI / 2;
  pwrBtn.position.set(-1.68, 0.1, 0.76);
  root.add(pwrBtn);
  addHotspotAnchor(root, 'usbc-hdmi', -0.5, 0.22, 1.12);

  // Dual MIPI CSI/DSI ribbon connectors
  for (const mx of [0.55, 0.85]) {
    const mipi = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.62), mats.matteBlackPlastic);
    mipi.position.set(mx, 0.13, -0.22);
    root.add(mipi);
  }

  return root;
}

/** 13. JTAGulator Rev B (Grand Idea Studio) */
export function buildJtagulator(mats: HardwareMaterialPalette): THREE.Group {
  const root = new THREE.Group();

  // Signature dark-green rectangular PCB
  const pcb = new THREE.Mesh(createRoundedBoxGeometry(3.85, 0.11, 2.32, 0.08, 0.01), mats.pcbDarkGreen);
  root.add(pcb);

  // 4 Brass corner standoffs
  for (const [sx, sz] of [
    [-1.72, -0.96],
    [1.72, -0.96],
    [-1.72, 0.96],
    [1.72, 0.96],
  ]) {
    const standoff = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.26, 8), mats.brassMetal);
    standoff.position.set(sx, -0.08, sz);
    root.add(standoff);
  }

  // 24-Channel Target I/O Headers (two long 2x12 headers along top and bottom edges)
  const topIo = createPinHeader(2, 12, 0.14, mats, { female: true });
  topIo.position.set(0.32, 0.055, -0.84);
  const botIo = createPinHeader(2, 12, 0.14, mats, { female: true });
  botIo.position.set(0.32, 0.055, 0.84);
  root.add(topIo, botIo);

  // Adjacent male pin test strips
  const topPins = createPinHeader(1, 12, 0.14, mats, { pinHeight: 0.2 });
  topPins.position.set(0.32, 0.055, -0.56);
  const botPins = createPinHeader(1, 12, 0.14, mats, { pinHeight: 0.2 });
  botPins.position.set(0.32, 0.055, 0.56);
  root.add(topPins, botPins);
  addHotspotAnchor(root, 'io-24ch', 0.35, 0.36, -0.84);

  // Central Parallax Propeller P8X32A 8-Core QFP MCU
  const prop = createChipIC(0.62, 0.09, 0.62, mats, { leadsPerSide: 11, label: 'P8X32A' });
  prop.position.set(-0.48, 0.055, 0);
  root.add(prop);
  addHotspotAnchor(root, 'propeller-mcu', -0.48, 0.22, 0);

  // 3× TXS0108E Programmable Voltage-Translator Level-Shifter ICs
  for (let i = 0; i < 3; i++) {
    const sh = createChipIC(0.42, 0.06, 0.24, mats, { leadsPerSide: 8, twoSided: true });
    sh.position.set(0.28 + i * 0.54, 0.055, 0);
    root.add(sh);
  }
  addHotspotAnchor(root, 'level-shifters', 0.82, 0.18, 0);

  // Mini-USB B connector & FTDI FT232RL console bridge on left edge (-X)
  const miniUsb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.44), mats.usbMetal);
  miniUsb.position.set(-1.74, 0.175, 0);
  const miniSlot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.32), mats.icEpoxy);
  miniSlot.position.set(-1.94, 0.175, 0);
  root.add(miniUsb, miniSlot);

  const ftdi = createChipIC(0.44, 0.065, 0.26, mats, { leadsPerSide: 10, twoSided: true, label: 'FT232RL' });
  ftdi.position.set(-1.18, 0.055, 0.24);
  root.add(ftdi);

  // Status LEDs (PWR, VADJ, TX, RX)
  [0x22c55e, 0x38bdf8, 0xf59e0b, 0xef4444].forEach((col, i) => {
    const led = createLed(col, 0.06, 0.9);
    led.position.set(-1.35 + i * 0.14, 0.075, -0.48);
    root.add(led);
  });
  addHotspotAnchor(root, 'mini-usb', -1.78, 0.26, 0);

  return root;
}

/** 14. Saleae Logic Pro 8 (Logic Analyzer) */
export function buildLogicAnalyzer(mats: HardwareMaterialPalette): THREE.Group {
  const root = new THREE.Group();

  // Ultra-clean CNC dark-slate anodized aluminum precision wedge chassis
  const body = new THREE.Mesh(
    createRoundedBoxGeometry(2.65, 0.48, 2.25, 0.16, 0.05),
    mats.darkAnodizedAluminum,
  );
  root.add(body);

  // Precision milled top faceplate decal
  const topTex = createSilkscreenTexture({
    bg: '#232931',
    fg: '#d8e0e8',
    accent: '#64748b',
    title: 'saleae',
    subtitle: 'LOGIC PRO 8 · 500 MS/s',
    width: 512,
    height: 384,
  });
  const topDecal = createSilkscreenDecal(2.1, 1.6, topTex, mats, 0.34);
  topDecal.position.set(0, 0.244, -0.1);
  root.add(topDecal);
  addHotspotAnchor(root, 'aluminum-body', -0.45, 0.28, -0.2);

  // Recessed RGB Status Light Bar near front top edge
  const ledSlot = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.03, 0.075), mats.icEpoxy);
  ledSlot.position.set(0, 0.238, 0.78);
  root.add(ledSlot);
  const rgbBar = createLed(0x38bdf8, 0.07, 1.3);
  rgbBar.scale.set(9.8, 0.4, 0.75);
  rgbBar.position.set(0, 0.242, 0.78);
  root.add(rgbBar);
  addHotspotAnchor(root, 'rgb-bar', 0, 0.3, 0.78);

  // Dual 8-Pin Recessed Front Probe Bays (CH0–CH3 & CH4–CH7) on front edge (+Z)
  for (const bx of [-0.56, 0.56]) {
    const bayRecess = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.26, 0.14), mats.icEpoxy);
    bayRecess.position.set(bx, -0.02, 1.09);
    root.add(bayRecess);

    const pins = createPinHeader(2, 4, 0.15, mats, { pinHeight: 0.16 });
    pins.rotation.x = Math.PI / 2;
    pins.position.set(bx, -0.02, 1.04);
    root.add(pins);
  }
  addHotspotAnchor(root, 'probe-bays', 0, 0.06, 1.18);

  // Rear USB 3.0 Micro-B SuperSpeed port (-Z)
  const usb3 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.16), mats.usbMetal);
  usb3.position.set(0, -0.02, -1.11);
  const usb3Slot = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.06), mats.icEpoxy);
  usb3Slot.position.set(0, -0.02, -1.17);
  root.add(usb3, usb3Slot);
  addHotspotAnchor(root, 'usb3-rear', 0, 0.05, -1.2);

  // Rubber anti-slip base pad
  const pad = new THREE.Mesh(createRoundedBoxGeometry(2.3, 0.04, 1.9, 0.12, 0.005), mats.rubberGrip);
  pad.position.y = -0.25;
  root.add(pad);

  return root;
}

/** 15. FTDI FT232RL USB-to-UART Adapter Breakout (3.3V / 5V) */
export function buildUsbToUartAdapter(mats: HardwareMaterialPalette): THREE.Group {
  const root = new THREE.Group();

  // Iconic SparkFun-style crimson red compact breakout PCB
  const pcb = new THREE.Mesh(createRoundedBoxGeometry(2.15, 0.1, 1.18, 0.06, 0.01), mats.pcbCrimson);
  root.add(pcb);

  // Central 28-Pin SSOP FTDI FT232RL Bridge IC
  const ft232 = createChipIC(0.68, 0.085, 0.38, mats, { leadsPerSide: 14, twoSided: true, label: 'FT232RL' });
  ft232.position.set(0.05, 0.05, 0);
  root.add(ft232);
  addHotspotAnchor(root, 'ft232rl-ic', 0.05, 0.2, 0);

  // Right-angle 6-Pin Gold UART Header (DTR, RXI, TXO, VCC, CTS, GND) on right edge (+X)
  const header = createPinHeader(6, 1, 0.155, mats, { pinHeight: 0.36 });
  header.rotation.z = -Math.PI / 2;
  header.position.set(1.06, 0.1, 0);
  root.add(header);
  addHotspotAnchor(root, 'uart-header', 1.32, 0.14, 0);

  // 3.3V / 5V Logic-Level Slide Selector Switch on front side
  const swBase = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.16), mats.silverSolder);
  swBase.position.set(0.38, 0.1, 0.42);
  const swKnob = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.12), mats.matteBlackPlastic);
  swKnob.position.set(0.31, 0.16, 0.42);
  root.add(swBase, swKnob);
  addHotspotAnchor(root, 'voltage-switch', 0.38, 0.24, 0.42);

  // TX (Red) & RX (Green) SMD Activity LEDs
  const txLed = createLed(0xef4444, 0.075, 1.0);
  txLed.position.set(-0.42, 0.075, -0.32);
  const rxLed = createLed(0x22c55e, 0.075, 1.0);
  rxLed.position.set(-0.42, 0.075, -0.14);
  root.add(txLed, rxLed);
  addHotspotAnchor(root, 'tx-rx-leds', -0.42, 0.18, -0.23);

  // Mini-USB / USB-C Host Connector on left edge (-X)
  const usbHost = createUsbCPort(mats, 'female');
  usbHost.rotation.y = Math.PI;
  usbHost.position.set(-1.02, 0.11, 0);
  root.add(usbHost);
  addHotspotAnchor(root, 'usb-port', -1.16, 0.14, 0);

  return root;
}

/** 16. GreatFET One (Azalea, Great Scott Gadgets) */
export function buildGreatfetOne(mats: HardwareMaterialPalette): THREE.Group {
  const root = new THREE.Group();

  // Signature Great Scott Gadgets elongated matte black PCB
  const pcb = new THREE.Mesh(createRoundedBoxGeometry(3.75, 0.11, 1.46, 0.06, 0.01), mats.pcbBlack);
  root.add(pcb);

  // Dual 40-Pin (2x20) Female Expansion ("Neighbor") Headers J1 & J2 along both long rails
  const j1 = createPinHeader(2, 20, 0.135, mats, { female: true });
  j1.position.set(0, 0.055, -0.54);
  const j2 = createPinHeader(2, 20, 0.135, mats, { female: true });
  j2.position.set(0, 0.055, 0.54);
  root.add(j1, j2);
  addHotspotAnchor(root, 'neighbor-headers', 0.35, 0.36, -0.54);

  // Central NXP LPC4330 Dual-Core ARM Cortex-M4/M0 100-pin LQFP
  const lpc4330 = createChipIC(0.64, 0.09, 0.64, mats, { leadsPerSide: 14, label: 'LPC4330' });
  lpc4330.position.set(-0.18, 0.055, 0);
  root.add(lpc4330);

  // SPI Flash chip & crystal next to LPC4330
  const spiFlash = createChipIC(0.28, 0.06, 0.22, mats, { leadsPerSide: 4, twoSided: true });
  spiFlash.position.set(0.55, 0.055, -0.04);
  root.add(spiFlash);
  addHotspotAnchor(root, 'lpc4330', -0.18, 0.22, 0);

  // Dual Hi-Speed USB 2.0 Micro-B Ports (USB0 on left, USB1 on right)
  const usb0 = createMicroUsbPort(mats, 1.05);
  usb0.rotation.y = Math.PI;
  usb0.position.set(-1.82, 0.1, 0);
  const usb1 = createMicroUsbPort(mats, 1.05);
  usb1.position.set(1.82, 0.1, 0);
  root.add(usb0, usb1);
  addHotspotAnchor(root, 'usb-dual', -1.86, 0.18, 0);

  // RESET / DFU Tactile Buttons & 4 Status LEDs
  const rstBtn = createTactileButton(mats, { radius: 0.065, height: 0.06 });
  rstBtn.position.set(-1.26, 0.055, -0.16);
  const dfuBtn = createTactileButton(mats, { radius: 0.065, height: 0.06 });
  dfuBtn.position.set(-1.26, 0.055, 0.16);
  root.add(rstBtn, dfuBtn);

  [0x22c55e, 0x38bdf8, 0xf59e0b, 0xef4444].forEach((col, i) => {
    const led = createLed(col, 0.055, 0.95);
    led.position.set(1.05 + i * 0.14, 0.075, 0);
    root.add(led);
  });
  addHotspotAnchor(root, 'buttons-leds', 1.24, 0.18, 0);

  return root;
}

/** 17. PandwaRF Standard (ComThings) */
export function buildPandwarf(mats: HardwareMaterialPalette): THREE.Group {
  const root = new THREE.Group();

  // Ergonomic curved matte black pocket Sub-GHz & BLE transceiver enclosure
  const body = new THREE.Mesh(createRoundedBoxGeometry(3.15, 0.62, 1.62, 0.24, 0.06), mats.matteBlackPlastic);
  root.add(body);

  // Rubberized side grip rails
  for (const zSide of [-0.79, 0.79]) {
    const rail = new THREE.Mesh(createRoundedBoxGeometry(2.15, 0.34, 0.08, 0.06, 0.01), mats.rubberGrip);
    rail.position.set(-0.1, 0, zSide);
    root.add(rail);
  }

  // Top silkscreen panel showing PandwaRF RF & BLE architecture
  const topTex = createSilkscreenTexture({
    bg: '#1c2128',
    fg: '#f1f5f9',
    accent: '#f97316',
    title: 'PandwaRF',
    subtitle: 'SUB-GHz CC1111 · BLE nRF51822',
    badge: 'STANDARD',
    width: 512,
    height: 256,
  });
  const topDecal = createSilkscreenDecal(2.45, 1.18, topTex, mats, 0.44);
  topDecal.position.y = 0.314;
  root.add(topDecal);
  addHotspotAnchor(root, 'chassis-rf', -0.1, 0.36, 0);

  // SMA Female Sub-GHz Antenna Jack & attached stubby black antenna on right end (+X)
  const sma = createSmaConnector(mats, {
    withAntenna: true,
    antennaLength: 2.1,
    bendAngle: Math.PI / 2.6,
    scale: 0.95,
  });
  sma.position.set(1.56, 0.02, 0);
  root.add(sma);
  addHotspotAnchor(root, 'sma-ant', 1.92, 0.16, 0);

  // Side Micro-USB port, slide power switch, and 3 telemetry LEDs (BLE blue, RF amber, PWR green)
  const microUsb = createMicroUsbPort(mats, 1.0);
  microUsb.rotation.y = Math.PI;
  microUsb.position.set(-1.56, 0, 0);
  root.add(microUsb);

  const pwrSlide = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.1), mats.graphitePlastic);
  pwrSlide.position.set(-0.98, 0, 0.82);
  root.add(pwrSlide);

  [0x38bdf8, 0xf97316, 0x22c55e].forEach((col, i) => {
    const led = createLed(col, 0.068, 1.0);
    led.position.set(-1.12 + i * 0.22, 0.318, 0.42);
    root.add(led);
  });
  addHotspotAnchor(root, 'side-controls', -1.25, 0.22, 0.45);

  return root;
}

/** 18. ESP32 Development Board (ESP32-DevKitC V4 / ESP32-WROOM-32E) */
export function buildEsp32DevBoard(mats: HardwareMaterialPalette): THREE.Group {
  const root = new THREE.Group();

  // Narrow breadboard-friendly matte black PCB
  const pcb = new THREE.Mesh(createRoundedBoxGeometry(2.92, 0.1, 1.36, 0.05, 0.01), mats.pcbBlack);
  root.add(pcb);

  // ESP32-WROOM-32E Shielded Module on left end (-X) + PCB meander Wi-Fi/BT antenna
  const wroomBase = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.05, 0.92), mats.pcbBlack);
  wroomBase.position.set(-0.95, 0.075, 0);
  root.add(wroomBase);

  const rfShield = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.16, 0.84), mats.brushedAluminum);
  rfShield.position.set(-0.82, 0.16, 0);
  root.add(rfShield);

  const wroomTex = createSilkscreenTexture({
    bg: '#c2cbd4',
    fg: '#1e293b',
    accent: '#475569',
    title: 'ESP32',
    subtitle: 'WROOM-32E',
    width: 256,
    height: 256,
  });
  const wroomLabel = createSilkscreenDecal(0.76, 0.74, wroomTex, mats, 0.3);
  wroomLabel.position.set(-0.82, 0.244, 0);
  root.add(wroomLabel);

  // Visible gold meandering PCB antenna traces sticking out beyond RF can
  for (let i = 0; i < 4; i++) {
    const trace = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.012, 0.56), mats.goldMetal);
    trace.position.set(-1.32 - i * 0.06, 0.105, 0);
    root.add(trace);
  }
  addHotspotAnchor(root, 'wroom-module', -0.92, 0.28, 0);

  // 38-Pin (2x19) Male Breadboard GPIO Pin Headers along both long edges
  const railTop = createPinHeader(1, 19, 0.135, mats, { pinHeight: 0.28 });
  railTop.position.set(0.08, -0.2, -0.56);
  railTop.rotation.x = Math.PI;
  const railBot = createPinHeader(1, 19, 0.135, mats, { pinHeight: 0.28 });
  railBot.position.set(0.08, -0.2, 0.56);
  railBot.rotation.x = Math.PI;
  root.add(railTop, railBot);

  // Gold solder pads visible on top face along header rails
  for (let i = 0; i < 19; i++) {
    const px = -1.135 + i * 0.135;
    for (const pz of [-0.56, 0.56]) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.012, 10), mats.goldMetal);
      pad.position.set(px, 0.056, pz);
      root.add(pad);
    }
  }
  addHotspotAnchor(root, 'gpio-rails', 0.1, 0.08, -0.56);

  // CP2102N USB-UART Bridge IC + AMS1117 regulator + Micro-USB port on right end (+X)
  const cp2102 = createChipIC(0.32, 0.055, 0.32, mats, { leadsPerSide: 6, label: 'CP2102' });
  cp2102.position.set(0.56, 0.05, 0);
  root.add(cp2102);

  const reg = createChipIC(0.28, 0.075, 0.22, mats, { leadsPerSide: 3, twoSided: true });
  reg.position.set(0.05, 0.05, 0.22);
  root.add(reg);

  const microUsb = createMicroUsbPort(mats, 1.05);
  microUsb.position.set(1.42, 0.1, 0);
  root.add(microUsb);

  const pwrLed = createLed(0xef4444, 0.06, 1.0);
  pwrLed.position.set(1.06, 0.072, -0.32);
  root.add(pwrLed);
  addHotspotAnchor(root, 'cp2102-usb', 0.96, 0.18, 0);

  // EN (Reset) & BOOT Tactile Buttons straddling Micro-USB
  const enBtn = createTactileButton(mats, { radius: 0.065, height: 0.065 });
  enBtn.position.set(1.16, 0.05, -0.34);
  const bootBtn = createTactileButton(mats, { radius: 0.065, height: 0.065 });
  bootBtn.position.set(1.16, 0.05, 0.34);
  root.add(enBtn, bootBtn);
  addHotspotAnchor(root, 'en-boot-btns', 1.16, 0.18, 0.34);

  return root;
}

/** 19. ChameleonUltra (Dual-Frequency Keyfob, RRG / ProxGrind) */
export function buildChameleonUltra(mats: HardwareMaterialPalette): THREE.Group {
  const root = new THREE.Group();

  // Ultra-compact rounded keyfob base + smoked translucent outer bezel revealing copper coil
  const coreBody = new THREE.Mesh(createRoundedBoxGeometry(1.75, 0.26, 1.08, 0.22, 0.03), mats.matteBlackPlastic);
  root.add(coreBody);

  // Translucent perimeter shell exposing the dual-frequency copper RFID coil
  const outerShell = new THREE.Mesh(createRoundedBoxGeometry(2.2, 0.36, 1.38, 0.32, 0.045), mats.smokedAcrylic);
  root.add(outerShell);

  // Visible perimeter dual-frequency copper coil windings
  for (let loop = 0; loop < 3; loop++) {
    const r = 0.018;
    const xRad = 0.96 - loop * 0.055;
    const zRad = 0.56 - loop * 0.055;
    const pts: THREE.Vector3[] = [];
    const segs = 36;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const sx = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.55) * xRad;
      const sz = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.55) * zRad;
      pts.push(new THREE.Vector3(sx, 0.06, sz));
    }
    const coilCurve = new THREE.CatmullRomCurve3(pts, true);
    const coilMesh = new THREE.Mesh(new THREE.TubeGeometry(coilCurve, 48, r, 8, true), mats.copperCoil);
    root.add(coilMesh);
  }
  addHotspotAnchor(root, 'rfid-coil', 0.88, 0.18, -0.45);

  // 8 RGB Card-Slot Indicator LEDs arranged cleanly on top face
  const slotCols = [0x38bdf8, 0x22c55e, 0x22c55e, 0x38bdf8, 0xf59e0b, 0xa78bfa, 0x38bdf8, 0xef4444];
  slotCols.forEach((col, i) => {
    const led = createLed(col, 0.05, 1.1);
    led.position.set(-0.56 + i * 0.16, 0.188, -0.24);
    root.add(led);
  });
  addHotspotAnchor(root, 'slot-leds', 0, 0.24, -0.24);

  // Flush Tactile A & B Slot Control Buttons
  const btnA = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.06, 20), mats.graphitePlastic);
  btnA.position.set(-0.28, 0.19, 0.16);
  const btnB = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.06, 20), mats.graphitePlastic);
  btnB.position.set(0.28, 0.19, 0.16);
  root.add(btnA, btnB);
  addHotspotAnchor(root, 'buttons-ab', 0, 0.24, 0.16);

  // Reinforced Keychain Eyelet on left end (-X) + USB-C port on right end (+X)
  const eyelet = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.055, 12, 24), mats.brushedAluminum);
  eyelet.rotation.x = Math.PI / 2;
  eyelet.position.set(-1.18, 0, 0);
  root.add(eyelet);

  const usbc = createUsbCPort(mats, 'female');
  usbc.position.set(1.06, 0, 0);
  root.add(usbc);
  addHotspotAnchor(root, 'usbc-keyloop', 1.12, 0.08, 0);

  return root;
}

/** 20. Cynthion r1.4 (USB Protocol Analyzer, Great Scott Gadgets) */
export function buildCynthion(mats: HardwareMaterialPalette): THREE.Group {
  const root = new THREE.Group();

  // Protective smoked-translucent laser-cut acrylic sandwich enclosure (bottom + top plates)
  const bottomAcrylic = new THREE.Mesh(createRoundedBoxGeometry(3.25, 0.12, 2.18, 0.14, 0.015), mats.smokedAcrylic);
  bottomAcrylic.position.y = -0.26;
  root.add(bottomAcrylic);

  // Matte black Great Scott Gadgets PCB inside sandwich
  const pcb = new THREE.Mesh(createRoundedBoxGeometry(3.05, 0.1, 1.96, 0.08, 0.01), mats.pcbBlack);
  root.add(pcb);

  // 4 Corner brass standoffs & socket-head screws
  for (const [sx, sz] of [
    [-1.4, -0.86],
    [1.4, -0.86],
    [-1.4, 0.86],
    [1.4, 0.86],
  ]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.56, 12), mats.brassMetal);
    post.position.set(sx, 0, sz);
    root.add(post);
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.05, 12), mats.usbMetal);
    bolt.position.set(sx, 0.34, sz);
    root.add(bolt);
  }

  // Central Lattice ECP5 FPGA (LFE5U-12F) prominently mounted in center
  const ecp5 = createChipIC(0.76, 0.1, 0.76, mats, { leadsPerSide: 14, label: 'ECP5' });
  ecp5.position.set(0, 0.05, 0);
  root.add(ecp5);

  // USB3343 ULPI PHY ICs flanking FPGA
  for (const px of [-0.68, 0.68]) {
    const phy = createChipIC(0.28, 0.06, 0.28, mats, { leadsPerSide: 6 });
    phy.position.set(px, 0.05, 0.12);
    root.add(phy);
  }
  addHotspotAnchor(root, 'ecp5-fpga', 0, 0.34, 0);

  // Inline TARGET C (USB-C) & TARGET A (USB-A receptacle) on right edge (+X)
  const targetC = createUsbCPort(mats, 'female');
  targetC.position.set(1.5, 0.11, -0.42);
  root.add(targetC);

  const targetACage = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.56), mats.usbMetal);
  targetACage.position.set(1.38, 0.18, 0.36);
  const targetACavity = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.17, 0.46), mats.icEpoxy);
  targetACavity.position.set(1.58, 0.18, 0.36);
  root.add(targetACage, targetACavity);
  addHotspotAnchor(root, 'target-ports', 1.62, 0.2, 0);

  // CONTROL & AUX USB-C Ports on left edge (-X)
  const ctrlPort = createUsbCPort(mats, 'female');
  ctrlPort.rotation.y = Math.PI;
  ctrlPort.position.set(-1.5, 0.11, -0.38);
  const auxPort = createUsbCPort(mats, 'female');
  auxPort.rotation.y = Math.PI;
  auxPort.position.set(-1.5, 0.11, 0.38);
  root.add(ctrlPort, auxPort);
  addHotspotAnchor(root, 'control-aux', -1.62, 0.16, 0);

  // 6 FPGA Status LEDs & 2x6 PMOD Expansion Header along front edge (+Z)
  [0x38bdf8, 0x22c55e, 0x22c55e, 0xf59e0b, 0xf97316, 0xef4444].forEach((col, i) => {
    const led = createLed(col, 0.06, 1.0);
    led.position.set(-0.55 + i * 0.18, 0.075, -0.68);
    root.add(led);
  });

  const pmod = createPinHeader(2, 6, 0.12, mats, { female: true });
  pmod.rotation.x = Math.PI / 2;
  pmod.position.set(0, 0.12, 0.96);
  root.add(pmod);
  addHotspotAnchor(root, 'fpga-leds-pmod', 0, 0.24, 0.95);

  // Top translucent acrylic plate with subtle laser etching
  const topAcrylic = new THREE.Mesh(createRoundedBoxGeometry(3.25, 0.1, 2.18, 0.14, 0.015), mats.smokedAcrylic);
  topAcrylic.position.y = 0.28;
  root.add(topAcrylic);

  return root;
}
