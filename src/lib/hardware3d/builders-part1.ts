import * as THREE from 'three';
import {
  HardwareMaterialPalette,
  addHotspotAnchor,
  createChipIC,
  createFlipperLcdTexture,
  createLed,
  createMicroSdSlot,
  createMicroUsbPort,
  createPinHeader,
  createRj45Jack,
  createRoundedBoxGeometry,
  createSilkscreenDecal,
  createSilkscreenTexture,
  createSmaConnector,
  createTactileButton,
  createUsbAPlug,
  createUsbCPort,
} from './materials';

/** 1. Flipper Zero (FZ.1) */
export function buildFlipperZero(mats: HardwareMaterialPalette): THREE.Group {
  const root = new THREE.Group();

  // Main rounded off-white polycarbonate handheld body (X: length, Y: thickness, Z: width)
  const body = new THREE.Mesh(createRoundedBoxGeometry(4.1, 0.84, 1.62, 0.24, 0.08), mats.whitePlastic);
  root.add(body);

  // Subtle orange side trim accent band along front/back seam
  const trim = new THREE.Mesh(createRoundedBoxGeometry(4.12, 0.09, 1.63, 0.24, 0.01), mats.flipperOrange);
  trim.position.y = -0.04;
  root.add(trim);

  // Recessed black display bezel on left-center of top face
  const bezel = new THREE.Mesh(createRoundedBoxGeometry(1.76, 0.05, 1.14, 0.1, 0.015), mats.matteBlackPlastic);
  bezel.position.set(-0.78, 0.415, 0.03);
  root.add(bezel);

  // 1.4" backlit monochrome orange LCD (128x64)
  const lcdTex = createFlipperLcdTexture();
  mats.textures.push(lcdTex);
  const lcdMat = new THREE.MeshStandardMaterial({
    map: lcdTex,
    emissive: new THREE.Color(0xff7d0a),
    emissiveMap: lcdTex,
    emissiveIntensity: 0.42,
    roughness: 0.18,
    metalness: 0.06,
  });
  const lcd = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.86), lcdMat);
  lcd.rotation.x = -Math.PI / 2;
  lcd.position.set(-0.78, 0.445, 0.03);
  root.add(lcd);
  addHotspotAnchor(root, 'display', -0.78, 0.46, 0.03);

  // Iconic circular white 5-way D-pad on right-center + raised orange center OK button
  const dpadBase = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.07, 32), mats.whitePlastic);
  dpadBase.position.set(0.68, 0.435, -0.02);
  root.add(dpadBase);

  const dpadRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.065, 12, 32), mats.whitePlastic);
  dpadRing.rotation.x = Math.PI / 2;
  dpadRing.position.set(0.68, 0.455, -0.02);
  root.add(dpadRing);

  const okBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.095, 24), mats.flipperOrange);
  okBtn.position.set(0.68, 0.46, -0.02);
  root.add(okBtn);

  // Back button tucked below-right of D-pad
  const backBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.07, 20), mats.whitePlastic);
  backBtn.position.set(1.24, 0.435, 0.36);
  root.add(backBtn);
  const backRing = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.016, 8, 20), mats.flipperOrange);
  backRing.rotation.x = Math.PI / 2;
  backRing.position.set(1.24, 0.45, 0.36);
  root.add(backRing);
  addHotspotAnchor(root, 'dpad', 0.78, 0.5, 0.05);

  // Status RGB LED dot above-left of D-pad
  const statusLed = createLed(0x38bdf8, 0.065, 0.9);
  statusLed.position.set(0.24, 0.43, -0.46);
  root.add(statusLed);

  // 18-Pin 2.54mm GPIO Female Header along top edge (-Z)
  const gpioStrip = createPinHeader(1, 18, 0.105, mats, { female: true });
  gpioStrip.scale.set(1, 0.65, 0.85);
  gpioStrip.position.set(-0.22, 0.25, -0.76);
  gpioStrip.rotation.x = -Math.PI / 2;
  root.add(gpioStrip);
  addHotspotAnchor(root, 'gpio', -0.22, 0.35, -0.82);

  // Glossy dark-red Infrared transceiver window along bottom edge (+Z)
  const irWindow = new THREE.Mesh(createRoundedBoxGeometry(1.18, 0.42, 0.09, 0.06, 0.015), mats.irDarkRedAcrylic);
  irWindow.position.set(-0.55, 0.0, 0.805);
  root.add(irWindow);
  addHotspotAnchor(root, 'ir-window', -0.55, 0.08, 0.85);

  // iButton 1-Wire magnetic concentric contact pad on right tail (+X)
  const iBtnBevel = new THREE.Mesh(createRoundedBoxGeometry(0.28, 0.56, 0.86, 0.14, 0.02), mats.matteBlackPlastic);
  iBtnBevel.position.set(1.98, 0.02, 0);
  root.add(iBtnBevel);

  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 12, 24), mats.usbMetal);
  outerRing.rotation.y = Math.PI / 2;
  outerRing.position.set(2.11, 0.02, 0);
  root.add(outerRing);

  const centerPad = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 20), mats.goldMetal);
  centerPad.rotation.z = Math.PI / 2;
  centerPad.position.set(2.11, 0.02, 0);
  root.add(centerPad);
  addHotspotAnchor(root, 'ibutton', 2.13, 0.06, 0);

  // USB-C port & microSD slot on left edge (-X)
  const usbc = createUsbCPort(mats, 'female');
  usbc.rotation.y = Math.PI;
  usbc.position.set(-2.03, 0.02, -0.26);
  root.add(usbc);

  const sdSlot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.44), mats.matteBlackPlastic);
  sdSlot.position.set(-2.03, 0.02, 0.28);
  root.add(sdSlot);
  const sdCardEdge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, 0.36), mats.flipperOrange);
  sdCardEdge.position.set(-2.05, 0.02, 0.28);
  root.add(sdCardEdge);
  addHotspotAnchor(root, 'usb-sd', -2.08, 0.04, 0.02);

  // Side speaker grille slots
  for (let i = 0; i < 4; i++) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.03), mats.charcoalPlastic);
    vent.position.set(1.38 + i * 0.1, 0.0, 0.81);
    root.add(vent);
  }

  return root;
}

/** 2. HackRF One (Great Scott Gadgets) */
export function buildHackrfOne(mats: HardwareMaterialPalette): THREE.Group {
  const root = new THREE.Group();

  // Matte black injection-molded rectangular enclosure
  const enclosure = new THREE.Mesh(createRoundedBoxGeometry(4.4, 0.64, 2.75, 0.16, 0.045), mats.matteBlackPlastic);
  root.add(enclosure);

  // Recessed top faceplate with authentic HackRF One silkscreen
  const labelTex = createSilkscreenTexture({
    bg: '#1c2026',
    fg: '#e2e8f0',
    accent: '#94a3b8',
    title: 'HackRF One',
    subtitle: '1 MHz – 6 GHz SDR · GREAT SCOTT GADGETS',
    badge: 'REV 9',
    width: 640,
    height: 360,
  });
  const faceplate = createSilkscreenDecal(3.92, 2.32, labelTex, mats, 0.52);
  faceplate.position.y = 0.323;
  root.add(faceplate);

  // Subtle raised internal RF shield silhouette indicator window
  const shieldOutline = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.015, 1.38), mats.charcoalPlastic);
  shieldOutline.position.set(0.35, 0.326, 0.05);
  root.add(shieldOutline);
  addHotspotAnchor(root, 'rf-shield', 0.35, 0.36, 0.05);

  // Primary SMA Female 50-ohm antenna port on right edge (+X) + articulated hinged SDR antenna
  const smaMain = createSmaConnector(mats, {
    withAntenna: true,
    antennaLength: 2.65,
    bendAngle: Math.PI / 2.2,
    scale: 1.0,
  });
  smaMain.position.set(2.2, 0.02, 0);
  root.add(smaMain);
  addHotspotAnchor(root, 'sma-ant', 2.55, 0.18, 0);

  // Dual CLK IN & CLK OUT SMA ports on bottom-left side edge (+Z)
  const clkIn = createSmaConnector(mats, { withAntenna: false, scale: 0.85 });
  clkIn.rotation.y = -Math.PI / 2;
  clkIn.position.set(-1.35, 0.0, 1.36);
  const clkOut = createSmaConnector(mats, { withAntenna: false, scale: 0.85 });
  clkOut.rotation.y = -Math.PI / 2;
  clkOut.position.set(-0.72, 0.0, 1.36);
  root.add(clkIn, clkOut);
  addHotspotAnchor(root, 'clk-ports', -1.04, 0.08, 1.65);

  // Micro-USB 2.0 + RESET & DFU recessed tactile buttons on left edge (-X)
  const microUsb = createMicroUsbPort(mats, 1.05);
  microUsb.rotation.y = Math.PI;
  microUsb.position.set(-2.18, 0.0, 0.0);
  root.add(microUsb);

  const resetBtn = createTactileButton(mats, { radius: 0.07, height: 0.08 });
  resetBtn.rotation.z = Math.PI / 2;
  resetBtn.position.set(-2.22, 0.0, -0.58);
  const dfuBtn = createTactileButton(mats, { radius: 0.07, height: 0.08 });
  dfuBtn.rotation.z = Math.PI / 2;
  dfuBtn.position.set(-2.22, 0.0, 0.58);
  root.add(resetBtn, dfuBtn);
  addHotspotAnchor(root, 'usb-buttons', -2.26, 0.06, 0.0);

  // 6 Hardware Telemetry LEDs along left top edge (3V3, 1V8, RF, USB, RX, TX)
  const ledColors = [0x22c55e, 0x22c55e, 0xf59e0b, 0x38bdf8, 0xf97316, 0xef4444];
  ledColors.forEach((col, i) => {
    const led = createLed(col, 0.075, 0.9);
    led.position.set(-1.82, 0.33, -0.75 + i * 0.28);
    root.add(led);
  });
  addHotspotAnchor(root, 'status-leds', -1.82, 0.38, -0.05);

  return root;
}

/** 3. Proxmark3 RDV4.01 (RFID Research Group / Iceman) */
export function buildProxmark3(mats: HardwareMaterialPalette): THREE.Group {
  const root = new THREE.Group();

  // Main compact matte black enclosure
  const base = new THREE.Mesh(createRoundedBoxGeometry(3.25, 0.46, 2.05, 0.14, 0.03), mats.matteBlackPlastic);
  root.add(base);

  // Brass corner standoffs holding the iconic modular LF/HF PCB antenna deck above chassis
  const standoffs = [
    [-1.25, -0.72],
    [1.25, -0.72],
    [-1.25, 0.72],
    [1.25, 0.72],
  ];
  standoffs.forEach(([sx, sz]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.24, 12), mats.brassMetal);
    post.position.set(sx, 0.34, sz);
    root.add(post);
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.04, 12), mats.silverSolder);
    screw.position.set(sx, 0.52, sz);
    root.add(screw);
  });

  // Detachable dual-frequency LF/HF modular black PCB antenna board
  const antPcb = new THREE.Mesh(createRoundedBoxGeometry(3.05, 0.09, 1.86, 0.1, 0.01), mats.pcbBlack);
  antPcb.position.y = 0.47;
  root.add(antPcb);

  // Visible etched copper HF (13.56 MHz) planar coil loops around antenna deck perimeter
  for (let loop = 0; loop < 3; loop++) {
    const inset = loop * 0.14;
    const w = 2.65 - inset * 2;
    const d = 1.52 - inset * 2;
    const t = 0.04;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.015, t), mats.copperCoil);
    topBar.position.set(0, 0.522, -d / 2);
    const botBar = topBar.clone();
    botBar.position.z = d / 2;
    const leftBar = new THREE.Mesh(new THREE.BoxGeometry(t, 0.015, d), mats.copperCoil);
    leftBar.position.set(-w / 2, 0.522, 0);
    const rightBar = leftBar.clone();
    rightBar.position.x = w / 2;
    root.add(topBar, botBar, leftBar, rightBar);
  }

  // LF (125 kHz) ferrite wound coil cylinder mounted in antenna bay
  const lfCoil = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.05, 16), mats.copperCoil);
  lfCoil.rotation.z = Math.PI / 2;
  lfCoil.position.set(0.35, 0.35, -0.35);
  root.add(lfCoil);

  const antTex = createSilkscreenTexture({
    bg: '#14181e',
    fg: '#e2e8f0',
    accent: '#d4a64a',
    title: 'PROXMARK3 RDV4',
    subtitle: 'LF 125 kHz · HF 13.56 MHz MODULAR',
    width: 512,
    height: 256,
  });
  const antLabel = createSilkscreenDecal(1.85, 0.85, antTex, mats, 0.46);
  antLabel.position.set(0, 0.523, 0);
  root.add(antLabel);
  addHotspotAnchor(root, 'antenna-module', 0, 0.56, 0);

  // Internal Spartan-II FPGA & ARM7 core visible slightly through recessed side inspection vent
  const fpgaCore = createChipIC(0.68, 0.08, 0.68, mats, { leadsPerSide: 8, label: 'XC2S30' });
  fpgaCore.position.set(-0.25, 0.23, 0.15);
  root.add(fpgaCore);
  addHotspotAnchor(root, 'fpga-core', -0.25, 0.3, 0.45);

  // Integrated SIM/SAM smartcard slot exposed on front edge (+Z)
  const simHousing = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.12, 0.12), mats.usbMetal);
  simHousing.position.set(0.55, -0.05, 1.02);
  root.add(simHousing);
  const simSlot = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.045, 0.05), mats.icEpoxy);
  simSlot.position.set(0.55, -0.05, 1.07);
  root.add(simSlot);
  addHotspotAnchor(root, 'sim-sam', 0.55, -0.02, 1.08);

  // 4 Status LEDs (A-D) & tactile side button
  const p3Leds = [0xef4444, 0xf59e0b, 0x22c55e, 0x38bdf8];
  p3Leds.forEach((col, i) => {
    const led = createLed(col, 0.065, 0.9);
    led.position.set(-1.12 + i * 0.2, 0.24, 0.88);
    root.add(led);
  });
  const btn = createTactileButton(mats, { radius: 0.07, height: 0.08 });
  btn.rotation.x = Math.PI / 2;
  btn.position.set(-0.32, 0.0, 1.04);
  root.add(btn);
  addHotspotAnchor(root, 'leds-btn', -0.75, 0.22, 1.02);

  // Micro-USB host interface on left edge (-X)
  const usb = createMicroUsbPort(mats, 1.0);
  usb.rotation.y = Math.PI;
  usb.position.set(-1.62, 0.0, 0);
  root.add(usb);
  addHotspotAnchor(root, 'micro-usb', -1.7, 0.02, 0);

  return root;
}

/** 4. Wi-Fi Pineapple Mark VII (Hak5) */
export function buildWifiPineapple(mats: HardwareMaterialPalette): THREE.Group {
  const root = new THREE.Group();

  // Matte black angled wedge base
  const chassis = new THREE.Mesh(createRoundedBoxGeometry(3.2, 0.72, 2.25, 0.14, 0.04), mats.matteBlackPlastic);
  root.add(chassis);

  // Signature brushed dark anodized aluminum top plate
  const topPlate = new THREE.Mesh(createRoundedBoxGeometry(2.96, 0.06, 2.02, 0.1, 0.015), mats.darkAnodizedAluminum);
  topPlate.position.y = 0.37;
  root.add(topPlate);

  const plateTex = createSilkscreenTexture({
    bg: '#232931',
    fg: '#e2e8f0',
    accent: '#eab308',
    title: 'WiFi Pineapple',
    subtitle: 'MARK VII · HAK5',
    badge: '3× RP-SMA',
    width: 512,
    height: 320,
  });
  const decal = createSilkscreenDecal(2.55, 1.65, plateTex, mats, 0.36);
  decal.position.y = 0.405;
  root.add(decal);

  // Front-edge glowing cyan-blue status LED bar
  const ledBar = createLed(0x38bdf8, 0.14, 1.0);
  ledBar.scale.set(3.2, 0.55, 0.45);
  ledBar.position.set(0, 0.12, 1.13);
  root.add(ledBar);
  addHotspotAnchor(root, 'chassis-led', 0, 0.38, 0.82);

  // 3× High-Gain External RP-SMA Articulated Antennas (Left, Center-Rear, Right)
  const antLeft = createSmaConnector(mats, {
    withAntenna: true,
    antennaLength: 2.35,
    bendAngle: Math.PI / 2.05,
    scale: 0.92,
  });
  antLeft.rotation.y = Math.PI;
  antLeft.position.set(-1.58, 0.08, -0.42);
  root.add(antLeft);

  const antRight = createSmaConnector(mats, {
    withAntenna: true,
    antennaLength: 2.35,
    bendAngle: Math.PI / 2.05,
    scale: 0.92,
  });
  antRight.position.set(1.58, 0.08, -0.42);
  root.add(antRight);

  const antRear = createSmaConnector(mats, {
    withAntenna: true,
    antennaLength: 2.45,
    bendAngle: Math.PI / 2.0,
    scale: 0.92,
  });
  antRear.rotation.y = Math.PI / 2;
  antRear.position.set(0, 0.08, -1.12);
  root.add(antRear);
  addHotspotAnchor(root, 'antennas', 0, 1.35, -1.55);

  // USB-C power & Ethernet management port on rear-left
  const usbc = createUsbCPort(mats, 'female');
  usbc.rotation.y = Math.PI / 2;
  usbc.position.set(-0.78, -0.02, -1.11);
  root.add(usbc);
  addHotspotAnchor(root, 'usbc-port', -0.78, 0.04, -1.18);

  // USB 2.0 Type-A Host expansion port on right side
  const usbaHousing = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.56), mats.usbMetal);
  usbaHousing.position.set(1.58, -0.04, 0.45);
  root.add(usbaHousing);
  const usbaCavity = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.46), mats.icEpoxy);
  usbaCavity.position.set(1.64, -0.04, 0.45);
  root.add(usbaCavity);
  addHotspotAnchor(root, 'usba-host', 1.68, 0.02, 0.45);

  // Side ventilation cooling slots
  for (let i = 0; i < 6; i++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.04), mats.icEpoxy);
    slot.position.set(-0.85 + i * 0.34, -0.18, 1.12);
    root.add(slot);
  }

  return root;
}

/** 5. USB Rubber Ducky (Mk II Dual-Connector, Hak5) */
export function buildUsbRubberDucky(mats: HardwareMaterialPalette): THREE.Group {
  const root = new THREE.Group();

  // Slim matte black covert flash-drive body with chamfered stealth contour
  const body = new THREE.Mesh(createRoundedBoxGeometry(2.35, 0.36, 0.86, 0.1, 0.03), mats.matteBlackPlastic);
  root.add(body);

  // Subtle ribbed grip band near center
  for (let i = -2; i <= 2; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.375, 0.87), mats.charcoalPlastic);
    rib.position.x = i * 0.11;
    root.add(rib);
  }

  // USB Type-A male connector on right (+X)
  const usba = createUsbAPlug(mats, { length: 0.64, width: 0.52, height: 0.2, tongue: 'black' });
  usba.position.set(1.16, 0, 0);
  root.add(usba);
  addHotspotAnchor(root, 'usb-a', 1.52, 0.06, 0);

  // USB Type-C male connector on left (-X) — Mk II dual-connector signature!
  const usbc = createUsbCPort(mats, 'male');
  usbc.rotation.y = Math.PI;
  usbc.position.set(-1.16, 0, 0);
  root.add(usbc);
  addHotspotAnchor(root, 'usb-c', -1.36, 0.04, 0);

  // Recessed side microSD slot on front edge (+Z)
  const sdRecess = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 0.05), mats.icEpoxy);
  sdRecess.position.set(0.32, 0, 0.425);
  root.add(sdRecess);
  const sdCard = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.05, 0.07), mats.graphitePlastic);
  sdCard.position.set(0.32, 0, 0.44);
  root.add(sdCard);
  addHotspotAnchor(root, 'microsd', 0.32, 0.06, 0.48);

  // Tactile arming button + subtle green/red status LED on top
  const armBtn = createTactileButton(mats, { radius: 0.07, height: 0.05, capMaterial: mats.graphitePlastic });
  armBtn.position.set(-0.56, 0.18, 0.16);
  root.add(armBtn);

  const led = createLed(0x22c55e, 0.06, 0.9);
  led.position.set(-0.56, 0.185, -0.18);
  root.add(led);
  addHotspotAnchor(root, 'arm-button', -0.56, 0.24, 0.0);

  return root;
}

/** 6. Bash Bunny Mark II (Hak5) */
export function buildBashBunny(mats: HardwareMaterialPalette): THREE.Group {
  const root = new THREE.Group();

  // Slightly thicker stealth matte black USB body
  const body = new THREE.Mesh(createRoundedBoxGeometry(2.65, 0.46, 1.02, 0.12, 0.035), mats.matteBlackPlastic);
  root.add(body);

  // Top subtle recessed seam plate
  const topPanel = new THREE.Mesh(createRoundedBoxGeometry(2.35, 0.03, 0.82, 0.08, 0.01), mats.charcoalPlastic);
  topPanel.position.y = 0.23;
  root.add(topPanel);

  // USB-A 2.0 OTG male plug on right (+X)
  const usbPlug = createUsbAPlug(mats, { length: 0.68, width: 0.56, height: 0.22, tongue: 'blue' });
  usbPlug.position.set(1.31, 0, 0);
  root.add(usbPlug);
  addHotspotAnchor(root, 'usb-plug', 1.68, 0.06, 0);

  // Iconic 3-position physical mode slide switch on front side edge (+Z)
  const switchTrack = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.16, 0.07), mats.icEpoxy);
  switchTrack.position.set(-0.12, 0.02, 0.505);
  root.add(switchTrack);
  const switchKnob = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.11), mats.brushedAluminum);
  switchKnob.position.set(0.08, 0.02, 0.53);
  root.add(switchKnob);
  // Position tick marks (1, 2, Arming)
  for (let i = -1; i <= 1; i++) {
    const tick = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.08), mats.whitePlastic);
    tick.position.set(-0.12 + i * 0.22, 0.245, 0.42);
    root.add(tick);
  }
  addHotspotAnchor(root, 'mode-switch', -0.08, 0.08, 0.56);

  // Multi-Color RGB Status LED behind frosted diffuser window on top
  const diffuser = new THREE.Mesh(createRoundedBoxGeometry(0.42, 0.04, 0.22, 0.06, 0.008), mats.clearAcrylic);
  diffuser.position.set(0.65, 0.245, 0);
  root.add(diffuser);
  const rgbCore = createLed(0x22d3ee, 0.14, 1.3);
  rgbCore.scale.set(1.9, 0.5, 1.1);
  rgbCore.position.set(0.65, 0.23, 0);
  root.add(rgbCore);
  addHotspotAnchor(root, 'rgb-led', 0.65, 0.28, 0);

  // MicroSD expansion slot on back side edge (-Z)
  const sdRecess = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.06), mats.icEpoxy);
  sdRecess.position.set(-0.48, 0.0, -0.505);
  root.add(sdRecess);
  const sdEdge = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.055, 0.08), mats.goldMetal);
  sdEdge.position.set(-0.48, 0.0, -0.515);
  root.add(sdEdge);
  addHotspotAnchor(root, 'microsd-slot', -0.48, 0.05, -0.55);

  return root;
}

/** 7. YARD Stick One (Great Scott Gadgets) */
export function buildYardStickOne(mats: HardwareMaterialPalette): THREE.Group {
  const root = new THREE.Group();

  // Sleek translucent-top + matte black base Sub-GHz USB transceiver dongle
  const lowerShell = new THREE.Mesh(createRoundedBoxGeometry(2.5, 0.26, 0.94, 0.12, 0.025), mats.matteBlackPlastic);
  lowerShell.position.y = -0.08;
  root.add(lowerShell);

  // Internal matte black PCB visible under smoked acrylic upper shell
  const pcb = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.07, 0.78), mats.pcbBlack);
  pcb.position.y = 0.02;
  root.add(pcb);

  // TI CC1111 RF SoC + TX/RX RF front-end amps + silver crystal
  const cc1111 = createChipIC(0.46, 0.06, 0.46, mats, { leadsPerSide: 6, label: 'CC1111' });
  cc1111.position.set(-0.15, 0.055, 0);
  root.add(cc1111);

  const rfAmp = createChipIC(0.24, 0.05, 0.24, mats, { leadsPerSide: 4 });
  rfAmp.position.set(0.55, 0.055, 0.04);
  root.add(rfAmp);

  const crystal = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.12), mats.usbMetal);
  crystal.position.set(-0.18, 0.08, -0.28);
  root.add(crystal);

  // 10-pin GoodFET / CC-Debugger gold header pads on PCB
  const dbgHeader = createPinHeader(2, 5, 0.09, mats, { pinHeight: 0.12 });
  dbgHeader.position.set(-0.78, 0.055, 0.18);
  root.add(dbgHeader);
  addHotspotAnchor(root, 'debug-header', -0.78, 0.22, 0.18);

  // Smoked translucent top cover
  const upperShell = new THREE.Mesh(createRoundedBoxGeometry(2.5, 0.22, 0.94, 0.12, 0.025), mats.smokedAcrylic);
  upperShell.position.y = 0.14;
  root.add(upperShell);
  addHotspotAnchor(root, 'cc1111-rf', 0.15, 0.26, 0);

  // LEDs (TX/RX/USB)
  const led1 = createLed(0x22c55e, 0.055, 0.9);
  led1.position.set(-0.62, 0.075, -0.26);
  const led2 = createLed(0xf59e0b, 0.055, 0.9);
  led2.position.set(-0.46, 0.075, -0.26);
  root.add(led1, led2);

  // USB-A Full-Speed host plug on left (-X)
  const usbA = createUsbAPlug(mats, { length: 0.62, width: 0.5, height: 0.2, tongue: 'white' });
  usbA.rotation.y = Math.PI;
  usbA.position.set(-1.24, 0, 0);
  root.add(usbA);
  addHotspotAnchor(root, 'usb-a', -1.58, 0.06, 0);

  // Brass SMA Female Sub-GHz antenna port + Sub-GHz whip antenna on right (+X)
  const sma = createSmaConnector(mats, {
    withAntenna: true,
    antennaLength: 2.3,
    bendAngle: Math.PI / 2.4,
    scale: 0.9,
  });
  sma.position.set(1.24, 0.02, 0);
  root.add(sma);
  addHotspotAnchor(root, 'sma-ant', 1.56, 0.15, 0);

  return root;
}

/** 8. Ubertooth One (Great Scott Gadgets) */
export function buildUbertoothOne(mats: HardwareMaterialPalette): THREE.Group {
  const root = new THREE.Group();

  // Exposed open-source matte black PCB dongle
  const pcb = new THREE.Mesh(createRoundedBoxGeometry(2.95, 0.11, 0.92, 0.05, 0.01), mats.pcbBlack);
  root.add(pcb);

  // USB-A 2.0 Full-Speed male plug soldered directly to left edge (-X)
  const usbA = createUsbAPlug(mats, { length: 0.64, width: 0.5, height: 0.2, tongue: 'white' });
  usbA.rotation.y = Math.PI;
  usbA.position.set(-1.46, 0.04, 0);
  root.add(usbA);
  addHotspotAnchor(root, 'usb-a', -1.8, 0.1, 0);

  // NXP LPC1754 ARM Cortex-M3 QFP MCU
  const lpc = createChipIC(0.56, 0.075, 0.56, mats, { leadsPerSide: 10, label: 'LPC1754' });
  lpc.position.set(-0.42, 0.055, 0);
  root.add(lpc);
  addHotspotAnchor(root, 'lpc1754', -0.42, 0.18, 0);

  // TI CC2400 2.4 GHz Transceiver + CC2591 RF Front-End + crystal
  const cc2400 = createChipIC(0.4, 0.065, 0.4, mats, { leadsPerSide: 6, label: 'CC2400' });
  cc2400.position.set(0.45, 0.055, 0.04);
  root.add(cc2400);

  const cc2591 = createChipIC(0.24, 0.055, 0.24, mats, { leadsPerSide: 4 });
  cc2591.position.set(1.02, 0.055, 0.02);
  root.add(cc2591);

  const xtal = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.12), mats.brushedAluminum);
  xtal.position.set(0.42, 0.085, -0.3);
  root.add(xtal);
  addHotspotAnchor(root, 'cc2400-rf', 0.68, 0.18, 0.04);

  // 6 SMD Telemetry LEDs in signature neat row (RST, 1V8, 3V3, USR, RX, TX)
  const ledColors = [0xef4444, 0x22c55e, 0x22c55e, 0x38bdf8, 0xf59e0b, 0xf97316];
  ledColors.forEach((col, i) => {
    const led = createLed(col, 0.055, 1.0);
    led.position.set(-1.12, 0.072, -0.32 + i * 0.125);
    root.add(led);
  });
  addHotspotAnchor(root, 'status-leds', -1.12, 0.16, 0);

  // 10-pin Cortex expansion & programming pads
  const expPads = createPinHeader(2, 5, 0.085, mats, { pinHeight: 0.08 });
  expPads.position.set(0.05, 0.055, 0.34);
  root.add(expPads);

  // RP-SMA 2.4 GHz connector & stubby dipole antenna on right (+X)
  const rpsma = createSmaConnector(mats, {
    withAntenna: true,
    antennaLength: 1.95,
    bendAngle: Math.PI / 2.3,
    scale: 0.88,
  });
  rpsma.position.set(1.46, 0.04, 0);
  root.add(rpsma);
  addHotspotAnchor(root, 'rpsma-ant', 1.78, 0.16, 0);

  return root;
}

/** 9. LAN Turtle (Hak5 USB-Ethernet Edition) */
export function buildLanTurtle(mats: HardwareMaterialPalette): THREE.Group {
  const root = new THREE.Group();

  // Matte black compact generic USB-Ethernet adapter shell
  const body = new THREE.Mesh(createRoundedBoxGeometry(2.45, 0.64, 0.98, 0.12, 0.04), mats.matteBlackPlastic);
  root.add(body);

  // Center enclosure snap-fit seam line & subtle side grip channels
  const seam = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.025, 0.99), mats.icEpoxy);
  root.add(seam);

  for (let i = 0; i < 5; i++) {
    const gripL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.38, 0.03), mats.charcoalPlastic);
    gripL.position.set(-0.45 + i * 0.22, 0, 0.495);
    const gripR = gripL.clone();
    gripR.position.z = -0.495;
    root.add(gripL, gripR);
  }

  // Subtle recessed top matte panel
  const topTex = createSilkscreenTexture({
    bg: '#1c2026',
    fg: '#94a3b8',
    accent: '#475569',
    title: 'LAN TURTLE',
    subtitle: '10/100 USB-ETH · AR9331',
    width: 480,
    height: 200,
  });
  const topDecal = createSilkscreenDecal(1.85, 0.68, topTex, mats, 0.58);
  topDecal.position.y = 0.324;
  root.add(topDecal);
  addHotspotAnchor(root, 'ar9331-shell', 0, 0.36, 0);

  // Molded strain-relief neck + USB-A male plug on left (-X)
  const neck = new THREE.Mesh(createRoundedBoxGeometry(0.32, 0.36, 0.62, 0.08, 0.02), mats.rubberGrip);
  neck.position.set(-1.35, 0, 0);
  root.add(neck);

  const usbA = createUsbAPlug(mats, { length: 0.62, width: 0.5, height: 0.2, tongue: 'white' });
  usbA.rotation.y = Math.PI;
  usbA.position.set(-1.48, 0, 0);
  root.add(usbA);
  addHotspotAnchor(root, 'usb-a', -1.82, 0.06, 0);

  // 10/100 Mbps RJ45 Ethernet jack recessed into right end (+X)
  const rj45 = createRj45Jack(mats, 0.96);
  rj45.position.set(1.0, -0.22, 0);
  root.add(rj45);
  addHotspotAnchor(root, 'rj45', 1.32, 0.06, 0);

  return root;
}

/** 10. O.MG Cable Elite (USB-C to USB-C) */
export function buildOmgCable(mats: HardwareMaterialPalette): THREE.Group {
  const root = new THREE.Group();

  // Natural smooth S-looped exhibition USB-C cable path
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.85, 0.14, 0.72),
    new THREE.Vector3(-1.05, 0.14, 0.88),
    new THREE.Vector3(-0.15, 0.15, 0.42),
    new THREE.Vector3(0.55, 0.15, -0.45),
    new THREE.Vector3(1.25, 0.15, -0.78),
    new THREE.Vector3(1.82, 0.15, -0.28),
    new THREE.Vector3(1.62, 0.16, 0.42),
    new THREE.Vector3(0.95, 0.16, 0.65),
  ]);

  const cableGeom = new THREE.TubeGeometry(curve, 96, 0.085, 16, false);
  const cableMesh = new THREE.Mesh(cableGeom, mats.rubberGrip);
  root.add(cableMesh);
  addHotspotAnchor(root, 'cable-jacket', 0.45, 0.22, -0.35);

  // Active USB-C Connector Boot (with subtle cutaway inspection window showing internal Wi-Fi implant die)
  const activeGroup = new THREE.Group();
  activeGroup.position.set(-1.88, 0.14, 0.72);
  activeGroup.rotation.y = Math.PI + 0.18;

  const activeStrain = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.34, 16), mats.rubberGrip);
  activeStrain.rotation.z = Math.PI / 2;
  activeStrain.position.x = -0.15;
  activeGroup.add(activeStrain);

  // Smoked-translucent cutaway boot shell revealing microscopic implant PCB
  const activeBoot = new THREE.Mesh(createRoundedBoxGeometry(0.76, 0.24, 0.4, 0.08, 0.02), mats.smokedAcrylic);
  activeBoot.position.x = 0.35;
  activeGroup.add(activeBoot);

  // Tiny internal implant PCB + gold antenna meander + micro ESP die inside active head
  const microPcb = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.045, 0.26), mats.pcbBlack);
  microPcb.position.set(0.35, 0, 0);
  activeGroup.add(microPcb);
  const microDie = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.16), mats.icEpoxy);
  microDie.position.set(0.28, 0.04, 0);
  activeGroup.add(microDie);
  const microAnt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.015, 0.14), mats.goldMetal);
  microAnt.position.set(0.52, 0.03, 0);
  activeGroup.add(microAnt);

  const activePlug = createUsbCPort(mats, 'male');
  activePlug.position.set(0.72, 0, 0);
  activeGroup.add(activePlug);
  root.add(activeGroup);
  addHotspotAnchor(root, 'active-head', -2.28, 0.24, 0.65);

  // Secondary Passive USB-C Connector End
  const passiveGroup = new THREE.Group();
  passiveGroup.position.set(0.95, 0.16, 0.65);
  passiveGroup.rotation.y = Math.PI - 0.32;

  const passiveStrain = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.125, 0.3, 16), mats.rubberGrip);
  passiveStrain.rotation.z = Math.PI / 2;
  passiveStrain.position.x = -0.14;
  passiveGroup.add(passiveStrain);

  const passiveBoot = new THREE.Mesh(createRoundedBoxGeometry(0.66, 0.22, 0.38, 0.08, 0.02), mats.matteBlackPlastic);
  passiveBoot.position.x = 0.3;
  passiveGroup.add(passiveBoot);

  const passivePlug = createUsbCPort(mats, 'male');
  passivePlug.position.set(0.62, 0, 0);
  passiveGroup.add(passivePlug);
  root.add(passiveGroup);
  addHotspotAnchor(root, 'passive-head', 0.56, 0.24, 0.78);

  return root;
}

export { createMicroSdSlot };
