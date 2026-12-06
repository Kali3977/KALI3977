import * as THREE from 'three';

export interface AnalyticsThemePalette {
  isDark: boolean;
  bgHex: number;
  fogHex: number;
  plinthBase: number;
  plinthTop: number;
  gridLine: number;
  railLine: number;
  emeraldPrimary: number;
  emeraldBright: number;
  tealDeep: number;
  cyanSoft: number;
  mintAccent: number;
  amberDiagnostic: number;
  slateMuted: number;
  slateGhost: number;
  highlightEmissive: number;
  labelText: string;
  labelBg: string;
  labelBorder: string;
  keyLightColor: number;
  hemiSky: number;
  hemiGround: number;
}

export function getAnalyticsPalette(isDark: boolean): AnalyticsThemePalette {
  if (isDark) {
    return {
      isDark: true,
      bgHex: 0x0c1412,
      fogHex: 0x0c1412,
      plinthBase: 0x111e1a,
      plinthTop: 0x172924,
      gridLine: 0x264139,
      railLine: 0x2e5147,
      emeraldPrimary: 0x10b981,
      emeraldBright: 0x34d399,
      tealDeep: 0x0f766e,
      cyanSoft: 0x38bdf8,
      mintAccent: 0x6ee7b7,
      amberDiagnostic: 0xf59e0b,
      slateMuted: 0x334943,
      slateGhost: 0x233833,
      highlightEmissive: 0x14533f,
      labelText: '#d9eee4',
      labelBg: 'rgba(13, 24, 21, 0.88)',
      labelBorder: 'rgba(52, 211, 153, 0.28)',
      keyLightColor: 0xfff5e6,
      hemiSky: 0x9ad8c6,
      hemiGround: 0x162420,
    };
  }

  return {
    isDark: false,
    bgHex: 0xedf3f0,
    fogHex: 0xedf3f0,
    plinthBase: 0xc1d2cb,
    plinthTop: 0xd5e2dc,
    gridLine: 0x88a599,
    railLine: 0x688c7f,
    emeraldPrimary: 0x059669,
    emeraldBright: 0x10b981,
    tealDeep: 0x0f766e,
    cyanSoft: 0x0891b2,
    mintAccent: 0x10b981,
    amberDiagnostic: 0xd97706,
    slateMuted: 0x4f685f,
    slateGhost: 0x7b968c,
    highlightEmissive: 0x0a4d3a,
    labelText: '#091f17',
    labelBg: 'rgba(255, 255, 255, 0.96)',
    labelBorder: 'rgba(5, 150, 105, 0.55)',
    keyLightColor: 0xfff8ef,
    hemiSky: 0xd9f2e8,
    hemiGround: 0x7b948a,
  };
}

/**
 * Generates a crisp, high-DPI canvas sprite for 3D axis / category labels.
 * Caller is responsible for disposing returned sprite material & map.
 */
export function createLabelSprite(
  text: string,
  palette: AnalyticsThemePalette,
  options?: { scale?: number; subtext?: string },
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const width = 320;
  const height = options?.subtext ? 96 : 64;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, width, height);
    const radius = 14;
    ctx.fillStyle = palette.labelBg;
    ctx.strokeStyle = palette.labelBorder;
    ctx.lineWidth = 3;

    ctx.beginPath();
    ctx.moveTo(radius, 4);
    ctx.lineTo(width - radius, 4);
    ctx.quadraticCurveTo(width - 4, 4, width - 4, radius);
    ctx.lineTo(width - 4, height - radius);
    ctx.quadraticCurveTo(width - 4, height - 4, width - radius, height - 4);
    ctx.lineTo(radius, height - 4);
    ctx.quadraticCurveTo(4, height - 4, 4, height - radius);
    ctx.lineTo(4, radius);
    ctx.quadraticCurveTo(4, 4, radius, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = palette.labelText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 28px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
    const trimmed = text.length > 18 ? `${text.slice(0, 17)}…` : text;
    ctx.fillText(trimmed, width / 2, options?.subtext ? 34 : height / 2 + 1);

    if (options?.subtext) {
      ctx.font = '600 20px "JetBrains Mono", monospace';
      ctx.globalAlpha = 0.85;
      ctx.fillText(options.subtext.slice(0, 22), width / 2, 69);
      ctx.globalAlpha = 1;
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });

  const sprite = new THREE.Sprite(mat);
  const scale = options?.scale ?? 1.25;
  sprite.scale.set(scale, scale * (height / width), 1);
  return sprite;
}
