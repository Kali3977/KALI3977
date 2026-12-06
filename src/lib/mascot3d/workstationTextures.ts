import * as THREE from 'three';

function makeCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D canvas context for mascot textures');
  }
  return { canvas, ctx };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  colorSpace: THREE.ColorSpace = THREE.SRGBColorSpace,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = colorSpace;
  tex.anisotropy = 4;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Primary Kali Terminal & Security Monitor screen texture (readable, authentic UI).
 */
export function createMainMonitorTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(640, 384);

  // Dark deep-forest slate desktop background
  const bg = ctx.createLinearGradient(0, 0, 0, 384);
  bg.addColorStop(0, '#0a1210');
  bg.addColorStop(1, '#0e1715');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 640, 384);

  // Top title bar
  ctx.fillStyle = '#15201c';
  ctx.fillRect(0, 0, 640, 32);
  ctx.fillStyle = '#24352e';
  ctx.fillRect(0, 31, 640, 1);

  // Window control dots
  const dots = ['#ef7d85', '#e4b85e', '#5cb88a'];
  dots.forEach((color, idx) => {
    ctx.beginPath();
    ctx.arc(18 + idx * 16, 16, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  });

  ctx.font = '600 12px "JetBrains Mono", monospace';
  ctx.fillStyle = '#9ec4b2';
  ctx.fillText('kali@kali3977: ~/sec-lab — zsh', 74, 20);

  ctx.fillStyle = '#5cb88a';
  ctx.fillText('TLS 1.3 · ML-KEM', 506, 20);

  // Left Terminal Pane
  ctx.fillStyle = '#0c1512';
  ctx.fillRect(14, 44, 412, 324);
  ctx.strokeStyle = '#20332b';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(14, 44, 412, 324);

  const lines: Array<{ text: string; color: string; y: number; bold?: boolean }> = [
    { text: 'kali@kali3977:~$ nmap -sV --top-ports 6 10.10.24.8', color: '#6ee7b7', y: 72, bold: true },
    { text: 'Starting Nmap 7.95 ( https://nmap.org )', color: '#8ba399', y: 94 },
    { text: 'PORT     STATE  SERVICE   VERSION', color: '#93c5fd', y: 120, bold: true },
    { text: '22/tcp   open   ssh       OpenSSH 9.6p1', color: '#e2f1ea', y: 142 },
    { text: '80/tcp   closed http      filtered', color: '#8ba399', y: 162 },
    { text: '443/tcp  open   ssl/http  TLSv1.3 PQC', color: '#5cb88a', y: 182 },
    { text: '8443/tcp open   https-alt Kali3977 Lab', color: '#e2f1ea', y: 202 },
    { text: 'kali@kali3977:~$ ss -tulpn | grep LISTEN', color: '#6ee7b7', y: 236, bold: true },
    { text: 'tcp  LISTEN  0 128  0.0.0.0:443   tls_gw', color: '#cbd5e1', y: 258 },
    { text: 'tcp  LISTEN  0 64   127.0.0.1:5432 postgres', color: '#cbd5e1', y: 278 },
    { text: 'kali@kali3977:~$ verify-flag --lab recon-01', color: '#6ee7b7', y: 312, bold: true },
    { text: '[OK] Signature verified · +150 XP ready', color: '#38bdf8', y: 334, bold: true },
    { text: 'kali@kali3977:~$ ', color: '#6ee7b7', y: 356, bold: true },
  ];

  for (const line of lines) {
    ctx.font = `${line.bold ? '600' : '400'} 12px "JetBrains Mono", monospace`;
    ctx.fillStyle = line.color;
    ctx.fillText(line.text, 26, line.y);
  }
  // Cursor block
  ctx.fillStyle = '#5cb88a';
  ctx.fillRect(150, 345, 8, 13);

  // Right Security Telemetry Pane
  ctx.fillStyle = '#101a17';
  ctx.fillRect(438, 44, 188, 324);
  ctx.strokeStyle = '#20332b';
  ctx.strokeRect(438, 44, 188, 324);

  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText('SECURITY MONITOR', 452, 68);

  const metrics = [
    { label: 'FIREWALL', value: 'ACTIVE', pct: 0.92, color: '#5cb88a' },
    { label: 'IDS ENGINE', value: 'CLEAN', pct: 0.84, color: '#38bdf8' },
    { label: 'PQC KEYS', value: 'ML-KEM', pct: 0.96, color: '#5cb88a' },
    { label: 'SANDBOX', value: 'ISOLATED', pct: 0.78, color: '#a7f3d0' },
  ];

  metrics.forEach((m, idx) => {
    const baseY = 92 + idx * 46;
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#94a89e';
    ctx.fillText(m.label, 452, baseY);
    ctx.fillStyle = m.color;
    ctx.fillText(m.value, 548, baseY);

    ctx.fillStyle = '#1c2b25';
    ctx.fillRect(452, baseY + 8, 160, 7);
    ctx.fillStyle = m.color;
    ctx.fillRect(452, baseY + 8, Math.round(160 * m.pct), 7);
  });

  // Mini live throughput waveform
  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.fillStyle = '#94a89e';
  ctx.fillText('PACKET RATE (kpps)', 452, 286);

  ctx.strokeStyle = '#1e3028';
  ctx.lineWidth = 1;
  ctx.strokeRect(452, 296, 160, 56);

  ctx.beginPath();
  ctx.strokeStyle = '#5cb88a';
  ctx.lineWidth = 2;
  const wave = [38, 34, 40, 26, 30, 18, 22, 28, 16, 20, 32, 24, 14, 22, 26, 18];
  wave.forEach((v, i) => {
    const px = 458 + (i / (wave.length - 1)) * 148;
    const py = 296 + v;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();

  return finalizeTexture(canvas);
}

/**
 * Secondary angled monitor: Clean Network Topology & Packet Analyzer.
 */
export function createSideMonitorTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(512, 320);

  ctx.fillStyle = '#0b1315';
  ctx.fillRect(0, 0, 512, 320);

  // Header
  ctx.fillStyle = '#132024';
  ctx.fillRect(0, 0, 512, 30);
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText('NET-MAP // TOPOLOGY & PACKET INSPECTOR', 16, 19);

  // Network topology graph box
  ctx.fillStyle = '#0e181b';
  ctx.fillRect(14, 42, 484, 152);
  ctx.strokeStyle = '#1f353d';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(14, 42, 484, 152);

  const nodes = [
    { label: 'EDGE GW', x: 76, y: 118, color: '#38bdf8' },
    { label: 'WAF/FW', x: 186, y: 118, color: '#5cb88a' },
    { label: 'APP API', x: 312, y: 78, color: '#5cb88a' },
    { label: 'SIEM', x: 312, y: 158, color: '#7dd3fc' },
    { label: 'PGSQL', x: 432, y: 118, color: '#a7f3d0' },
  ];
  const edges: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [1, 3],
    [2, 4],
    [3, 4],
    [2, 3],
  ];

  // Edges
  ctx.strokeStyle = 'rgba(92, 184, 138, 0.55)';
  ctx.lineWidth = 2;
  for (const [a, b] of edges) {
    ctx.beginPath();
    ctx.moveTo(nodes[a].x, nodes[a].y);
    ctx.lineTo(nodes[b].x, nodes[b].y);
    ctx.stroke();
  }

  // Nodes
  for (const n of nodes) {
    ctx.beginPath();
    ctx.arc(n.x, n.y, 17, 0, Math.PI * 2);
    ctx.fillStyle = '#132429';
    ctx.fill();
    ctx.strokeStyle = n.color;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.font = '700 9px "JetBrains Mono", monospace';
    ctx.fillStyle = '#e8f4f0';
    ctx.textAlign = 'center';
    ctx.fillText(n.label, n.x, n.y + 3);
  }
  ctx.textAlign = 'left';

  // Packet table
  ctx.fillStyle = '#0e171a';
  ctx.fillRect(14, 206, 484, 100);
  ctx.strokeStyle = '#1f353d';
  ctx.strokeRect(14, 206, 484, 100);

  const packets = [
    { src: '10.10.4.12', dst: '10.10.24.8:443', proto: 'TLSv1.3', info: 'Client Hello (ML-KEM)', color: '#5cb88a' },
    { src: '10.10.24.8', dst: '10.10.4.12:51842', proto: 'TLSv1.3', info: 'Server Hello + Cert', color: '#38bdf8' },
    { src: '10.10.4.19', dst: '10.10.0.53:53', proto: 'DNS', info: 'Standard query AAAA', color: '#cbd5e1' },
    { src: '10.10.4.12', dst: '10.10.24.8:22', proto: 'SSHv2', info: 'Ed25519 Host Verify', color: '#a7f3d0' },
  ];

  ctx.font = '600 10px "JetBrains Mono", monospace';
  packets.forEach((p, idx) => {
    const y = 228 + idx * 21;
    ctx.fillStyle = '#7b97a0';
    ctx.fillText(p.src, 26, y);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(p.dst, 122, y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.proto, 264, y);
    ctx.fillStyle = '#e2f1ea';
    ctx.fillText(p.info, 336, y);
  });

  return finalizeTexture(canvas);
}

/**
 * Open Laptop screen: Clean syntax-highlighted Python security script editor.
 */
export function createLaptopScreenTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(512, 320);

  ctx.fillStyle = '#0d1519';
  ctx.fillRect(0, 0, 512, 320);

  // Editor header tab
  ctx.fillStyle = '#162228';
  ctx.fillRect(0, 0, 512, 28);
  ctx.fillStyle = '#0d1519';
  ctx.fillRect(12, 4, 146, 24);
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillStyle = '#5cb88a';
  ctx.fillText('audit_tls.py', 26, 20);
  ctx.fillStyle = '#6d8792';
  ctx.fillText('packet_check.py', 176, 20);

  // Line numbers gutter
  ctx.fillStyle = '#111b20';
  ctx.fillRect(0, 28, 38, 268);

  const codeRows: Array<Array<{ text: string; color: string }>> = [
    [
      { text: 'import ', color: '#7dd3fc' },
      { text: 'ssl, socket', color: '#e2f1ea' },
    ],
    [{ text: '', color: '#e2f1ea' }],
    [
      { text: 'def ', color: '#7dd3fc' },
      { text: 'inspect_cipher', color: '#6ee7b7' },
      { text: '(host: str, port: int = 443):', color: '#e2f1ea' },
    ],
    [
      { text: '    ctx = ssl.create_default_context()', color: '#cbd5e1' },
    ],
    [
      { text: '    ctx.minimum_version = ssl.TLSVersion.TLSv1_3', color: '#a7f3d0' },
    ],
    [
      { text: '    with ', color: '#7dd3fc' },
      { text: 'socket.create_connection((host, port)) ', color: '#cbd5e1' },
      { text: 'as ', color: '#7dd3fc' },
      { text: 'sock:', color: '#e2f1ea' },
    ],
    [
      { text: '        with ', color: '#7dd3fc' },
      { text: 'ctx.wrap_socket(sock, server_hostname=host) ', color: '#cbd5e1' },
      { text: 'as ', color: '#7dd3fc' },
      { text: 's:', color: '#e2f1ea' },
    ],
    [
      { text: '            return ', color: '#7dd3fc' },
      { text: 's.cipher(), s.version()', color: '#fbbf24' },
    ],
    [{ text: '', color: '#e2f1ea' }],
    [
      { text: 'if ', color: '#7dd3fc' },
      { text: '__name__ == ', color: '#cbd5e1' },
      { text: '"__main__"', color: '#6ee7b7' },
      { text: ':', color: '#cbd5e1' },
    ],
    [
      { text: '    print(inspect_cipher(', color: '#cbd5e1' },
      { text: '"lab.kali3977.local"', color: '#6ee7b7' },
      { text: '))', color: '#cbd5e1' },
    ],
  ];

  ctx.font = '500 11.5px "JetBrains Mono", monospace';
  codeRows.forEach((segments, rowIdx) => {
    const y = 54 + rowIdx * 21;
    ctx.fillStyle = '#47616c';
    ctx.fillText(String(rowIdx + 1).padStart(2, ' '), 10, y);

    let x = 48;
    for (const seg of segments) {
      ctx.fillStyle = seg.color;
      ctx.fillText(seg.text, x, y);
      x += ctx.measureText(seg.text).width;
    }
  });

  // Footer status bar
  ctx.fillStyle = '#172924';
  ctx.fillRect(0, 296, 512, 24);
  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.fillStyle = '#5cb88a';
  ctx.fillText('● PYTHON 3.12   UTF-8   NO ISSUES', 14, 312);

  return finalizeTexture(canvas);
}

/**
 * Tactile dark charcoal cotton-fleece hoodie albedo & bump maps.
 */
export function createHoodieFabricTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const albedo = makeCanvas(256, 256);
  const bump = makeCanvas(256, 256);

  // Soft matte charcoal knit base
  albedo.ctx.fillStyle = '#252e36';
  albedo.ctx.fillRect(0, 0, 256, 256);
  bump.ctx.fillStyle = '#808080';
  bump.ctx.fillRect(0, 0, 256, 256);

  // Deterministic pseudo-random knit weave grain
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let y = 0; y < 256; y += 3) {
    for (let x = 0; x < 256; x += 3) {
      const diag = ((x + y) % 6 === 0 ? 1 : -1) * 5;
      const jitter = (rand() - 0.5) * 10;
      const v = Math.max(24, Math.min(58, Math.round(39 + diag * 0.5 + jitter * 0.6)));
      albedo.ctx.fillStyle = `rgb(${v - 2}, ${v + 4}, ${v + 10})`;
      albedo.ctx.fillRect(x, y, 3, 2);

      const bv = Math.max(70, Math.min(185, Math.round(128 + diag * 4 + jitter * 2.5)));
      bump.ctx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
      bump.ctx.fillRect(x, y, 2, 2);
    }
  }

  return {
    map: finalizeTexture(albedo.canvas, THREE.SRGBColorSpace, 3, 3),
    bumpMap: finalizeTexture(bump.canvas, THREE.NoColorSpace, 3, 3),
  };
}

/**
 * Warm dark walnut desk wood grain albedo & bump maps.
 */
export function createDeskWoodTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const albedo = makeCanvas(512, 256);
  const bump = makeCanvas(512, 256);

  const grad = albedo.ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#5a4132');
  grad.addColorStop(0.5, '#4f382a');
  grad.addColorStop(1, '#583f30');
  albedo.ctx.fillStyle = grad;
  albedo.ctx.fillRect(0, 0, 512, 256);

  bump.ctx.fillStyle = '#808080';
  bump.ctx.fillRect(0, 0, 512, 256);

  // Subtle horizontal wood fibers
  for (let i = 0; i < 140; i++) {
    const y = (i / 140) * 256;
    const amp = 1.8 + (i % 5) * 0.7;
    const freq = 0.012 + (i % 7) * 0.002;
    const dark = i % 3 === 0;

    albedo.ctx.beginPath();
    bump.ctx.beginPath();
    for (let x = 0; x <= 512; x += 16) {
      const py = y + Math.sin(x * freq + i * 0.8) * amp;
      if (x === 0) {
        albedo.ctx.moveTo(x, py);
        bump.ctx.moveTo(x, py);
      } else {
        albedo.ctx.lineTo(x, py);
        bump.ctx.lineTo(x, py);
      }
    }
    albedo.ctx.strokeStyle = dark ? 'rgba(38, 24, 16, 0.24)' : 'rgba(116, 86, 65, 0.16)';
    albedo.ctx.lineWidth = 1.2 + (i % 3) * 0.5;
    albedo.ctx.stroke();

    bump.ctx.strokeStyle = dark ? 'rgba(90, 90, 90, 0.35)' : 'rgba(165, 165, 165, 0.25)';
    bump.ctx.lineWidth = 1.2;
    bump.ctx.stroke();
  }

  return {
    map: finalizeTexture(albedo.canvas, THREE.SRGBColorSpace, 2, 1),
    bumpMap: finalizeTexture(bump.canvas, THREE.NoColorSpace, 2, 1),
  };
}

/**
 * Expressive cartoon mascot iris texture with rich warm depth and dual catchlights.
 */
export function createMascotEyeTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(256, 256);
  const cx = 128;
  const cy = 128;

  // Clean soft warm white sclera background
  ctx.fillStyle = '#fcfbfa';
  ctx.fillRect(0, 0, 256, 256);

  // Outer limbal ring
  ctx.beginPath();
  ctx.arc(cx, cy, 108, 0, Math.PI * 2);
  ctx.fillStyle = '#1c1816';
  ctx.fill();

  // Warm deep hazel-teal-espresso iris gradient
  const irisGrad = ctx.createRadialGradient(cx, cy + 28, 12, cx, cy, 100);
  irisGrad.addColorStop(0, '#508f84');
  irisGrad.addColorStop(0.42, '#2d5c57');
  irisGrad.addColorStop(0.82, '#1f3738');
  irisGrad.addColorStop(1, '#142022');
  ctx.beginPath();
  ctx.arc(cx, cy, 98, 0, Math.PI * 2);
  ctx.fillStyle = irisGrad;
  ctx.fill();

  // Subtle lower crescent bounce light (makes cartoon eyes glow warmly)
  ctx.beginPath();
  ctx.arc(cx, cy + 24, 62, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.strokeStyle = 'rgba(147, 232, 206, 0.42)';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Jet-black pupil
  ctx.beginPath();
  ctx.arc(cx, cy - 2, 48, 0, Math.PI * 2);
  ctx.fillStyle = '#0c1012';
  ctx.fill();

  // Primary large crisp specular catchlight (upper-left)
  ctx.beginPath();
  ctx.ellipse(cx - 34, cy - 34, 21, 17, -0.4, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  // Secondary tiny sparkle catchlight (lower-right)
  ctx.beginPath();
  ctx.arc(cx + 30, cy + 26, 9, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.fill();

  return finalizeTexture(canvas);
}

/**
 * Soft radial contact-shadow disc texture for grounding the workstation on the studio floor.
 */
export function createFloorShadowTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(256, 256);
  const grad = ctx.createRadialGradient(128, 128, 20, 128, 128, 122);
  grad.addColorStop(0, 'rgba(6, 12, 10, 0.44)');
  grad.addColorStop(0.55, 'rgba(6, 12, 10, 0.22)');
  grad.addColorStop(1, 'rgba(6, 12, 10, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return finalizeTexture(canvas);
}

/**
 * Subtle low-contrast floating code token sprite for restrained background atmosphere.
 */
export function createCodeFragmentTexture(snippet: string): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(256, 64);
  ctx.clearRect(0, 0, 256, 64);

  ctx.fillStyle = 'rgba(20, 34, 30, 0.34)';
  ctx.strokeStyle = 'rgba(92, 184, 138, 0.32)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(4, 10, 248, 44, 10);
  ctx.fill();
  ctx.stroke();

  ctx.font = '600 15px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(167, 243, 208, 0.88)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(snippet, 128, 33);

  return finalizeTexture(canvas);
}
