import * as THREE from 'three';
import type {
  AnalyticsNavTarget,
  AnalyticsVizId,
  MetricDataStatus,
  ProgressAnalyticsPayload,
} from '../domain/progress-analytics';
import { createLabelSprite, getAnalyticsPalette, type AnalyticsThemePalette } from './analyticsPalette';

export interface AnalyticsInspectItem {
  id: string;
  label: string;
  subtitle: string;
  primaryValue: string;
  secondaryValue?: string;
  status: MetricDataStatus;
  explanation: string;
  navTarget?: AnalyticsNavTarget;
  navLabel?: string;
}

export interface BuiltAnalyticsScene {
  group: THREE.Group;
  interactables: THREE.Object3D[];
  defaultCamera: {
    position: [number, number, number];
    target: [number, number, number];
  };
  defaultInspectItem: AnalyticsInspectItem | null;
  updateTransition: (progress01: number) => void;
  setHighlight: (id: string | null) => void;
  dispose: () => void;
}

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

function navLabelFor(target: AnalyticsNavTarget): string {
  switch (target) {
    case 'academy':
      return 'Open Academy';
    case 'books':
      return 'Open Books Library';
    case 'labs':
      return 'Open Cyber Labs';
    case 'ctf':
      return 'Open CTF Arena';
    case 'tournaments':
      return 'View Competitions & Leaderboard';
    case 'learn-kali':
      return 'Open Learn KALI';
    case 'profile':
    default:
      return 'View Profile & Achievements';
  }
}

interface SceneRegistry {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
  interactables: THREE.Object3D[];
  highlightTargets: Map<string, THREE.MeshStandardMaterial[]>;
  animatedEntries: Array<(eased: number) => void>;
}

function createRegistry(): SceneRegistry {
  return {
    geometries: [],
    materials: [],
    textures: [],
    interactables: [],
    highlightTargets: new Map(),
    animatedEntries: [],
  };
}

function trackGeo<T extends THREE.BufferGeometry>(reg: SceneRegistry, geo: T): T {
  reg.geometries.push(geo);
  return geo;
}

function trackMat<T extends THREE.Material>(reg: SceneRegistry, mat: T): T {
  reg.materials.push(mat);
  return mat;
}

function registerInteractable(
  reg: SceneRegistry,
  mesh: THREE.Mesh,
  item: AnalyticsInspectItem,
  highlightMat?: THREE.MeshStandardMaterial,
) {
  mesh.userData.inspectItem = item;
  reg.interactables.push(mesh);
  if (highlightMat) {
    const arr = reg.highlightTargets.get(item.id) ?? [];
    arr.push(highlightMat);
    reg.highlightTargets.set(item.id, arr);
  }
}

function addLabel(
  parent: THREE.Object3D,
  reg: SceneRegistry,
  text: string,
  pos: [number, number, number],
  palette: AnalyticsThemePalette,
  options?: { scale?: number; subtext?: string },
) {
  const sprite = createLabelSprite(text, palette, options);
  sprite.position.set(pos[0], pos[1], pos[2]);
  if (sprite.material.map) reg.textures.push(sprite.material.map);
  reg.materials.push(sprite.material);
  parent.add(sprite);
}

function addCalibratedPlinth(
  group: THREE.Group,
  reg: SceneRegistry,
  palette: AnalyticsThemePalette,
  width: number,
  depth: number,
) {
  const baseGeo = trackGeo(reg, new THREE.BoxGeometry(width, 0.24, depth));
  const baseMat = trackMat(
    reg,
    new THREE.MeshStandardMaterial({
      color: palette.plinthBase,
      roughness: 0.78,
      metalness: 0.14,
    }),
  );
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.position.y = -0.14;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  const topGeo = trackGeo(reg, new THREE.BoxGeometry(width - 0.18, 0.04, depth - 0.18));
  const topMat = trackMat(
    reg,
    new THREE.MeshStandardMaterial({
      color: palette.plinthTop,
      roughness: 0.65,
      metalness: 0.12,
    }),
  );
  const topMesh = new THREE.Mesh(topGeo, topMat);
  topMesh.position.y = -0.01;
  topMesh.receiveShadow = true;
  group.add(topMesh);

  // Subtle calibrated grid overlay (offset +0.016 to prevent Z-fighting)
  const gridSize = Math.max(width, depth) - 0.4;
  const grid = new THREE.GridHelper(gridSize, 10, palette.railLine, palette.gridLine);
  grid.position.y = 0.016;
  const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
  for (const m of gridMats) {
    m.transparent = true;
    m.opacity = palette.isDark ? 0.36 : 0.45;
    reg.materials.push(m);
  }
  reg.geometries.push(grid.geometry);
  group.add(grid);
}

function finalizeScene(
  group: THREE.Group,
  reg: SceneRegistry,
  palette: AnalyticsThemePalette,
  defaultCamera: BuiltAnalyticsScene['defaultCamera'],
  defaultInspectItem: AnalyticsInspectItem | null,
): BuiltAnalyticsScene {
  let activeHighlightId: string | null = null;

  const setHighlight = (id: string | null) => {
    if (activeHighlightId === id) return;
    if (activeHighlightId) {
      const prevMats = reg.highlightTargets.get(activeHighlightId);
      if (prevMats) {
        for (const m of prevMats) {
          m.emissive.setHex(0x000000);
          m.emissiveIntensity = 0;
        }
      }
    }
    activeHighlightId = id;
    if (id) {
      const nextMats = reg.highlightTargets.get(id);
      if (nextMats) {
        for (const m of nextMats) {
          m.emissive.setHex(palette.highlightEmissive);
          m.emissiveIntensity = palette.isDark ? 0.85 : 0.45;
        }
      }
    }
  };

  const updateTransition = (progress01: number) => {
    const eased = easeOutCubic(progress01);
    for (const fn of reg.animatedEntries) {
      fn(eased);
    }
  };

  const dispose = () => {
    for (const g of reg.geometries) g.dispose();
    for (const m of reg.materials) m.dispose();
    for (const t of reg.textures) t.dispose();
  };

  return {
    group,
    interactables: reg.interactables,
    defaultCamera,
    defaultInspectItem,
    updateTransition,
    setHighlight,
    dispose,
  };
}

// ============================================================================
// 1. OVERALL PROGRESS — 3D ARCHITECTURAL BAR GRAPH
// ============================================================================
function buildOverviewBarScene(
  data: ProgressAnalyticsPayload,
  palette: AnalyticsThemePalette,
): BuiltAnalyticsScene {
  const group = new THREE.Group();
  const reg = createRegistry();

  addCalibratedPlinth(group, reg, palette, 9.6, 4.6);

  // Back reference elevation rails (25%, 50%, 75%, 100%)
  const railMat = trackMat(
    reg,
    new THREE.MeshStandardMaterial({ color: palette.railLine, roughness: 0.6, metalness: 0.15 }),
  );
  for (let i = 1; i <= 4; i++) {
    const railGeo = trackGeo(reg, new THREE.BoxGeometry(8.6, 0.025, 0.025));
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.position.set(0, i * 0.9, -1.65);
    group.add(rail);
  }

  const barColors = [
    palette.emeraldBright,
    palette.cyanSoft,
    palette.emeraldPrimary,
    palette.tealDeep,
    palette.mintAccent,
    palette.amberDiagnostic,
  ];

  const bars = data.overview.bars;
  const spacing = 1.42;
  const startX = -((bars.length - 1) * spacing) / 2;
  let firstItem: AnalyticsInspectItem | null = null;

  bars.forEach((bar, idx) => {
    const x = startX + idx * spacing;
    const isActive = bar.value > 0;
    const targetHeight = isActive ? Math.max(0.45, bar.normalizedHeight * 3.4) : 0.22;

    const item: AnalyticsInspectItem = {
      id: `overview-${bar.id}`,
      label: bar.label,
      subtitle: 'Overall Progress Metric',
      primaryValue: `${bar.value.toLocaleString()} ${bar.unit}`,
      secondaryValue: `Reference scale: ${bar.maxReference.toLocaleString()}`,
      status: bar.status,
      explanation: bar.explanation,
      navTarget: bar.navTarget,
      navLabel: navLabelFor(bar.navTarget),
    };
    if (!firstItem) firstItem = item;

    // Grounded socket collar
    const socketGeo = trackGeo(reg, new THREE.BoxGeometry(0.92, 0.08, 0.92));
    const socketMat = trackMat(
      reg,
      new THREE.MeshStandardMaterial({
        color: palette.plinthBase,
        roughness: 0.55,
        metalness: 0.2,
      }),
    );
    const socket = new THREE.Mesh(socketGeo, socketMat);
    socket.position.set(x, 0.05, 0);
    group.add(socket);

    // Fluted column group (scales vertically from bottom pivot)
    const colPivot = new THREE.Group();
    colPivot.position.set(x, 0.09, 0);
    group.add(colPivot);

    const colGeo = trackGeo(reg, new THREE.BoxGeometry(0.74, 1, 0.74));
    const colMat = trackMat(
      reg,
      new THREE.MeshStandardMaterial({
        color: isActive ? barColors[idx % barColors.length] : palette.slateMuted,
        roughness: isActive ? 0.34 : 0.78,
        metalness: isActive ? 0.18 : 0.08,
        transparent: !isActive,
        opacity: isActive ? 1 : 0.65,
      }),
    );
    const colMesh = new THREE.Mesh(colGeo, colMat);
    colMesh.position.y = 0.5;
    colMesh.castShadow = true;
    colMesh.receiveShadow = true;
    registerInteractable(reg, colMesh, item, colMat);
    colPivot.add(colMesh);

    // Metallic bevel cap collar
    const capGeo = trackGeo(reg, new THREE.BoxGeometry(0.82, 0.08, 0.82));
    const capMat = trackMat(
      reg,
      new THREE.MeshStandardMaterial({
        color: isActive ? palette.mintAccent : palette.slateGhost,
        roughness: 0.22,
        metalness: 0.32,
      }),
    );
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.set(x, 0.13 + targetHeight, 0);
    registerInteractable(reg, cap, item, colMat);
    group.add(cap);

    addLabel(group, reg, bar.shortLabel, [x, 0.12, 1.35], palette, {
      scale: 1.25,
      subtext: bar.value.toLocaleString(),
    });

    reg.animatedEntries.push((eased) => {
      const h = Math.max(0.06, targetHeight * eased);
      colPivot.scale.set(1, h, 1);
      cap.position.y = 0.13 + h;
    });
  });

  return finalizeScene(
    group,
    reg,
    palette,
    { position: [0.4, 4.3, 8.6], target: [0, 1.3, 0] },
    firstItem,
  );
}

// ============================================================================
// 2. CYBERSECURITY SKILLS — 3D RADAR SCULPTURE (10 DOMAINS)
// ============================================================================
function buildSkillsRadarScene(
  data: ProgressAnalyticsPayload,
  palette: AnalyticsThemePalette,
): BuiltAnalyticsScene {
  const group = new THREE.Group();
  const reg = createRegistry();

  // Circular architectural plinth
  const discGeo = trackGeo(reg, new THREE.CylinderGeometry(4.3, 4.5, 0.24, 40));
  const discMat = trackMat(
    reg,
    new THREE.MeshStandardMaterial({
      color: palette.plinthBase,
      roughness: 0.76,
      metalness: 0.14,
    }),
  );
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.position.y = -0.14;
  disc.receiveShadow = true;
  group.add(disc);

  const domains = data.skills.domains;
  const count = domains.length;
  const maxRadius = 3.45;

  // Concentric decagonal elevation rings (25%, 50%, 75%, 100%)
  const ringMat = trackMat(
    reg,
    new THREE.LineBasicMaterial({
      color: palette.railLine,
      transparent: true,
      opacity: palette.isDark ? 0.55 : 0.7,
    }),
  );
  for (let tier = 1; tier <= 4; tier++) {
    const r = (maxRadius * tier) / 4;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= count; i++) {
      const a = (i / count) * Math.PI * 2 - Math.PI / 2;
      pts.push(new THREE.Vector3(Math.cos(a) * r, 0.03 + tier * 0.02, Math.sin(a) * r));
    }
    const lineGeo = trackGeo(reg, new THREE.BufferGeometry().setFromPoints(pts));
    group.add(new THREE.Line(lineGeo, ringMat));
  }

  // Radial spokes + per-domain interactive pillars & diagnostic diamonds
  const radarPivot = new THREE.Group();
  group.add(radarPivot);

  const shape = new THREE.Shape();
  let firstItem: AnalyticsInspectItem | null = null;

  domains.forEach((skill, i) => {
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    // Spoke line
    const spokeGeo = trackGeo(
      reg,
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0.04, 0),
        new THREE.Vector3(cos * maxRadius, 0.04, sin * maxRadius),
      ]),
    );
    group.add(new THREE.Line(spokeGeo, ringMat));

    const ratio = Math.max(0.14, skill.measuredScorePct / 100);
    const radX = cos * maxRadius * ratio;
    const radZ = sin * maxRadius * ratio;
    if (i === 0) {
      shape.moveTo(radX, -radZ);
    } else {
      shape.lineTo(radX, -radZ);
    }

    const item: AnalyticsInspectItem = {
      id: `skill-${skill.domain}`,
      label: skill.domain,
      subtitle: 'Cybersecurity Skill Domain',
      primaryValue: `${skill.measuredScorePct}% Measured`,
      secondaryValue:
        skill.diagnosticScorePct !== null
          ? `Diagnostic Assessment: ${skill.diagnosticScorePct}% (${skill.diagnosticLevel})`
          : `${skill.evidenceCount} verified activity items`,
      status: skill.status,
      explanation: skill.calculationFormula,
      navTarget: skill.navTarget,
      navLabel: navLabelFor(skill.navTarget),
    };
    if (!firstItem) firstItem = item;

    // Interactive radial beacon pillar at domain value position
    const nodeHeight = skill.measuredScorePct > 0 ? 0.35 + (skill.measuredScorePct / 100) * 1.9 : 0.22;
    const beaconGeo = trackGeo(reg, new THREE.CylinderGeometry(0.16, 0.22, nodeHeight, 8));
    const beaconMat = trackMat(
      reg,
      new THREE.MeshStandardMaterial({
        color: skill.measuredScorePct > 0 ? palette.emeraldBright : palette.slateMuted,
        roughness: 0.3,
        metalness: 0.22,
      }),
    );
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(radX, nodeHeight / 2 + 0.04, radZ);
    beacon.castShadow = true;
    registerInteractable(reg, beacon, item, beaconMat);
    radarPivot.add(beacon);

    // Separate elevated amber diamond marker when a diagnostic assessment exists
    if (skill.diagnosticScorePct !== null) {
      const diagRatio = Math.max(0.16, skill.diagnosticScorePct / 100);
      const diagGeo = trackGeo(reg, new THREE.OctahedronGeometry(0.19, 0));
      const diagMat = trackMat(
        reg,
        new THREE.MeshStandardMaterial({
          color: palette.amberDiagnostic,
          roughness: 0.25,
          metalness: 0.28,
        }),
      );
      const diagMesh = new THREE.Mesh(diagGeo, diagMat);
      diagMesh.position.set(cos * maxRadius * diagRatio, 1.35 + diagRatio * 0.9, sin * maxRadius * diagRatio);
      registerInteractable(reg, diagMesh, item, diagMat);
      radarPivot.add(diagMesh);
    }

    // Domain label positioned cleanly around perimeter
    addLabel(
      group,
      reg,
      skill.shortLabel,
      [cos * (maxRadius + 0.85), 0.32, sin * (maxRadius + 0.85)],
      palette,
      { scale: 1.15, subtext: `${skill.measuredScorePct}%` },
    );
  });

  shape.closePath();

  // Extruded translucent emerald radar sculpture surface
  const radarGeo = trackGeo(
    reg,
    new THREE.ExtrudeGeometry(shape, {
      depth: 0.28,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.05,
      bevelSegments: 2,
    }),
  );
  radarGeo.rotateX(-Math.PI / 2);
  const radarMat = trackMat(
    reg,
    new THREE.MeshStandardMaterial({
      color: data.skills.status === 'measured' ? palette.emeraldPrimary : palette.slateGhost,
      roughness: 0.35,
      metalness: 0.15,
      transparent: true,
      opacity: data.skills.status === 'measured' ? 0.62 : 0.32,
    }),
  );
  const radarMesh = new THREE.Mesh(radarGeo, radarMat);
  radarMesh.position.y = 0.08;
  radarPivot.add(radarMesh);

  // Center core hub
  const coreGeo = trackGeo(reg, new THREE.CylinderGeometry(0.28, 0.36, 0.42, 10));
  const coreMat = trackMat(
    reg,
    new THREE.MeshStandardMaterial({ color: palette.tealDeep, roughness: 0.32, metalness: 0.28 }),
  );
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.position.y = 0.22;
  group.add(core);

  reg.animatedEntries.push((eased) => {
    const s = Math.max(0.05, eased);
    radarPivot.scale.set(s, s, s);
  });

  return finalizeScene(
    group,
    reg,
    palette,
    { position: [0.2, 6.8, 9.8], target: [0, 0.0, 0.2] },
    firstItem,
  );
}

// ============================================================================
// 3. LEARNING PROGRESS — 3D INTERACTIVE MILESTONE TIMELINE
// ============================================================================
function buildLearningTimelineScene(
  data: ProgressAnalyticsPayload,
  palette: AnalyticsThemePalette,
): BuiltAnalyticsScene {
  const group = new THREE.Group();
  const reg = createRegistry();

  addCalibratedPlinth(group, reg, palette, 10.2, 5.2);

  const milestones = data.learning.milestones.slice(0, 12);
  const count = Math.max(2, milestones.length);
  const curvePts: THREE.Vector3[] = [];

  for (let i = 0; i < count; i++) {
    const t = i / Math.max(1, count - 1);
    const x = -4.2 + t * 8.4;
    const z = Math.sin(t * Math.PI * 1.4) * 1.25;
    const completed = milestones[i]?.completed ?? false;
    const progressRatio = (milestones[i]?.progressPct ?? 0) / 100;
    const y = 0.45 + (completed ? 1.45 : progressRatio * 1.1) + t * 0.4;
    curvePts.push(new THREE.Vector3(x, y, z));
  }

  const curve = new THREE.CatmullRomCurve3(curvePts);
  const tubeGeo = trackGeo(reg, new THREE.TubeGeometry(curve, 64, 0.065, 10, false));
  const tubeMat = trackMat(
    reg,
    new THREE.MeshStandardMaterial({
      color: palette.tealDeep,
      roughness: 0.35,
      metalness: 0.28,
    }),
  );
  const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
  group.add(tubeMesh);

  const nodesGroup = new THREE.Group();
  group.add(nodesGroup);
  let firstItem: AnalyticsInspectItem | null = null;

  milestones.forEach((m, idx) => {
    const pt = curvePts[idx];
    const item: AnalyticsInspectItem = {
      id: `learning-${m.id}`,
      label: m.title,
      subtitle: m.stageOrCategory,
      primaryValue: m.completed ? 'Completed (100%)' : `${m.progressPct}% Complete`,
      secondaryValue:
        m.kind === 'course'
          ? `${m.completedLessons} / ${m.totalLessons} lessons completed`
          : 'Reference Book Progress',
      status: m.status,
      explanation: m.completed
        ? `All lessons/chapters verified complete${m.updatedAt ? ` (${m.updatedAt.slice(0, 10)})` : ''}.`
        : m.progressPct > 0
          ? `In progress — ${m.progressPct}% recorded. Click below to continue learning.`
          : 'Not started yet in the selected range. Click below to open this curriculum section.',
      navTarget: m.navTarget,
      navLabel: navLabelFor(m.navTarget),
    };
    if (!firstItem) firstItem = item;

    // Vertical stem grounding the milestone onto the plinth
    const stemGeo = trackGeo(reg, new THREE.CylinderGeometry(0.035, 0.045, pt.y, 8));
    const stemMat = trackMat(
      reg,
      new THREE.MeshStandardMaterial({
        color: m.completed ? palette.emeraldPrimary : palette.railLine,
        roughness: 0.5,
        metalness: 0.2,
      }),
    );
    const stem = new THREE.Mesh(stemGeo, stemMat);
    stem.position.set(pt.x, pt.y / 2, pt.z);
    nodesGroup.add(stem);

    // Milestone beacon head
    const headGeo = trackGeo(
      reg,
      m.kind === 'book' ? new THREE.BoxGeometry(0.42, 0.52, 0.32) : new THREE.OctahedronGeometry(0.32, 0),
    );
    const headMat = trackMat(
      reg,
      new THREE.MeshStandardMaterial({
        color: m.completed
          ? palette.emeraldBright
          : m.progressPct > 0
            ? palette.cyanSoft
            : palette.slateMuted,
        roughness: m.completed ? 0.24 : 0.65,
        metalness: m.completed ? 0.25 : 0.1,
        transparent: !m.completed && m.progressPct === 0,
        opacity: !m.completed && m.progressPct === 0 ? 0.72 : 1,
      }),
    );
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.copy(pt);
    head.castShadow = true;
    registerInteractable(reg, head, item, headMat);
    nodesGroup.add(head);

    if (m.completed) {
      const ringGeo = trackGeo(reg, new THREE.TorusGeometry(0.46, 0.035, 10, 24));
      const ringMat = trackMat(
        reg,
        new THREE.MeshStandardMaterial({
          color: palette.mintAccent,
          roughness: 0.25,
          metalness: 0.3,
        }),
      );
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.copy(pt);
      ring.rotation.x = Math.PI / 2;
      nodesGroup.add(ring);
    }

    if (idx % 2 === 0 || idx === milestones.length - 1) {
      addLabel(group, reg, m.title, [pt.x, pt.y + 0.68, pt.z], palette, {
        scale: 1.1,
        subtext: m.completed ? 'Done' : `${m.progressPct}%`,
      });
    }
  });

  reg.animatedEntries.push((eased) => {
    nodesGroup.scale.set(1, Math.max(0.06, eased), 1);
    tubeMesh.scale.set(1, Math.max(0.06, eased), 1);
  });

  return finalizeScene(
    group,
    reg,
    palette,
    { position: [0.5, 4.4, 8.9], target: [0, 1.1, 0] },
    firstItem,
  );
}

// ============================================================================
// 4. CTF & COMPETITION PERFORMANCE — 3D PERFORMANCE LANDSCAPE
// ============================================================================
function buildCtfPerformanceScene(
  data: ProgressAnalyticsPayload,
  palette: AnalyticsThemePalette,
): BuiltAnalyticsScene {
  const group = new THREE.Group();
  const reg = createRegistry();

  addCalibratedPlinth(group, reg, palette, 10.0, 5.8);

  let firstItem: AnalyticsInspectItem | null = null;
  const diffs = data.ctf.difficultyDistribution;
  const diffSpacing = 1.95;
  const diffStartX = -((diffs.length - 1) * diffSpacing) / 2;

  // Front row: Difficulty Attempted (outer translucent shell) vs Solved (solid inner core)
  diffs.forEach((d, i) => {
    const x = diffStartX + i * diffSpacing;
    const z = 1.15;
    const maxAvail = Math.max(1, d.available);
    const attemptH = d.attempted > 0 ? Math.max(0.42, (d.attempted / maxAvail) * 2.8) : 0.24;
    const solvedH = d.solved > 0 ? Math.max(0.35, (d.solved / maxAvail) * 2.8) : 0.12;

    const item: AnalyticsInspectItem = {
      id: `ctf-diff-${d.difficulty}`,
      label: `${d.difficulty} Challenges`,
      subtitle: 'CTF Difficulty Breakdown',
      primaryValue: `${d.solved} Solved / ${d.attempted} Attempted`,
      secondaryValue: `${d.available} published in ${d.difficulty} tier`,
      status: d.attempted > 0 ? 'measured' : data.ctf.status,
      explanation:
        d.attempted > 0
          ? `Outer cyan prism shows ${d.attempted} attempted; inner solid emerald core shows ${d.solved} verified solves.`
          : `No ${d.difficulty.toLowerCase()} challenges attempted in this time range (${d.available} available).`,
      navTarget: 'ctf',
      navLabel: 'Open CTF Arena',
    };
    if (!firstItem) firstItem = item;

    // Outer translucent attempted shell
    const outerPivot = new THREE.Group();
    outerPivot.position.set(x, 0.04, z);
    group.add(outerPivot);

    const outerGeo = trackGeo(reg, new THREE.BoxGeometry(0.96, 1, 0.96));
    const outerMat = trackMat(
      reg,
      new THREE.MeshStandardMaterial({
        color: d.attempted > 0 ? palette.cyanSoft : palette.slateGhost,
        roughness: 0.28,
        metalness: 0.14,
        transparent: true,
        opacity: d.attempted > 0 ? 0.34 : 0.22,
      }),
    );
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    outerMesh.position.y = 0.5;
    registerInteractable(reg, outerMesh, item, outerMat);
    outerPivot.add(outerMesh);

    // Solid inner solved core
    const innerPivot = new THREE.Group();
    innerPivot.position.set(x, 0.04, z);
    group.add(innerPivot);

    const innerGeo = trackGeo(reg, new THREE.BoxGeometry(0.62, 1, 0.62));
    const innerMat = trackMat(
      reg,
      new THREE.MeshStandardMaterial({
        color: d.solved > 0 ? palette.emeraldBright : palette.slateMuted,
        roughness: 0.32,
        metalness: 0.22,
      }),
    );
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    innerMesh.position.y = 0.5;
    innerMesh.castShadow = true;
    registerInteractable(reg, innerMesh, item, innerMat);
    innerPivot.add(innerMesh);

    addLabel(group, reg, d.difficulty, [x, 0.14, z + 1.02], palette, {
      scale: 1.15,
      subtext: `${d.solved}/${d.available}`,
    });

    reg.animatedEntries.push((eased) => {
      outerPivot.scale.set(1, Math.max(0.06, attemptH * eased), 1);
      innerPivot.scale.set(1, Math.max(0.05, solvedH * eased), 1);
    });
  });

  // Back row: Category performance spires
  const cats = data.ctf.categoryPerformance.slice(0, 6);
  const catSpacing = 1.45;
  const catStartX = -((cats.length - 1) * catSpacing) / 2;
  const maxCatSolved = Math.max(1, ...cats.map((c) => c.solved));

  cats.forEach((c, idx) => {
    const x = catStartX + idx * catSpacing;
    const z = -1.45;
    const h = c.solved > 0 ? 0.65 + (c.solved / maxCatSolved) * 2.4 : 0.28;

    const item: AnalyticsInspectItem = {
      id: `ctf-cat-${c.category}`,
      label: `${c.category} Category`,
      subtitle: 'CTF Category Performance',
      primaryValue: `${c.solved} Solved (${c.pointsAwarded} pts)`,
      secondaryValue: `${c.attempted} attempted of ${c.available} available`,
      status: c.attempted > 0 ? 'measured' : data.ctf.status,
      explanation: `Verified flag submissions in ${c.category}. Overall success rate across range: ${
        data.ctf.successRatePct !== null ? `${data.ctf.successRatePct}%` : 'No attempts yet'
      }.`,
      navTarget: 'ctf',
      navLabel: 'Open CTF Arena',
    };

    const spirePivot = new THREE.Group();
    spirePivot.position.set(x, 0.04, z);
    group.add(spirePivot);

    const spireGeo = trackGeo(reg, new THREE.CylinderGeometry(0.24, 0.38, 1, 6));
    const spireMat = trackMat(
      reg,
      new THREE.MeshStandardMaterial({
        color: c.solved > 0 ? palette.tealDeep : palette.slateMuted,
        roughness: 0.36,
        metalness: 0.24,
      }),
    );
    const spire = new THREE.Mesh(spireGeo, spireMat);
    spire.position.y = 0.5;
    spire.castShadow = true;
    registerInteractable(reg, spire, item, spireMat);
    spirePivot.add(spire);

    addLabel(group, reg, c.category, [x, h + 0.45, z], palette, {
      scale: 1.0,
      subtext: `${c.solved} solved`,
    });

    reg.animatedEntries.push((eased) => {
      spirePivot.scale.set(1, Math.max(0.06, h * eased), 1);
    });
  });

  return finalizeScene(
    group,
    reg,
    palette,
    { position: [2.8, 5.2, 8.2], target: [0, 1.0, 0] },
    firstItem,
  );
}

// ============================================================================
// 5. ACTIVITY & CONSISTENCY — 3D ACTIVITY HEATMAP MATRIX
// ============================================================================
function buildActivityHeatmapScene(
  data: ProgressAnalyticsPayload,
  palette: AnalyticsThemePalette,
): BuiltAnalyticsScene {
  const group = new THREE.Group();
  const reg = createRegistry();

  const cells = data.activity.cells;
  const cols = data.activity.bucketUnit === 'hour' ? 8 : 7;
  const rows = Math.max(1, Math.ceil(cells.length / cols));
  const stepX = 0.92;
  const stepZ = 0.92;
  const boardW = cols * stepX + 1.2;
  const boardD = rows * stepZ + 1.2;

  addCalibratedPlinth(group, reg, palette, boardW, boardD);

  const intensityColors = [
    palette.slateGhost,
    palette.tealDeep,
    palette.emeraldPrimary,
    palette.emeraldBright,
    palette.mintAccent,
  ];

  const startX = -((cols - 1) * stepX) / 2;
  const startZ = -((rows - 1) * stepZ) / 2;
  const maxCount = Math.max(1, ...cells.map((c) => c.count));
  let firstItem: AnalyticsInspectItem | null = null;

  const cellGeo = trackGeo(reg, new THREE.BoxGeometry(0.72, 1, 0.72));

  cells.forEach((cell, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = startX + col * stepX;
    const z = startZ + row * stepZ;
    const targetH = cell.count > 0 ? 0.35 + (cell.count / maxCount) * 2.15 : 0.14;

    const parts: string[] = [];
    if (cell.breakdown.ctf > 0) parts.push(`${cell.breakdown.ctf} CTF`);
    if (cell.breakdown.labs > 0) parts.push(`${cell.breakdown.labs} Lab`);
    if (cell.breakdown.lessons > 0) parts.push(`${cell.breakdown.lessons} Lesson`);
    if (cell.breakdown.books > 0) parts.push(`${cell.breakdown.books} Book`);
    if (cell.breakdown.missions > 0) parts.push(`${cell.breakdown.missions} Mission`);
    if (cell.breakdown.achievements > 0) parts.push(`${cell.breakdown.achievements} Badge`);

    const item: AnalyticsInspectItem = {
      id: `activity-${cell.key}`,
      label: cell.label,
      subtitle: 'Verified Activity Bucket',
      primaryValue: `${cell.count} verified action${cell.count === 1 ? '' : 's'}`,
      secondaryValue: `Streak: ${data.activity.currentStreak}d current · ${data.activity.longestStreak}d longest`,
      status: cell.count > 0 ? 'measured' : data.activity.status,
      explanation:
        parts.length > 0
          ? `Breakdown: ${parts.join(', ')}. Passive page visits are never counted.`
          : 'No verified practice actions recorded in this period. Opening the site alone does not count.',
      navTarget: 'labs',
      navLabel: 'Start Practice Session',
    };
    if (!firstItem || (firstItem.primaryValue.startsWith('0 ') && cell.count > 0)) {
      firstItem = item;
    }

    const pivot = new THREE.Group();
    pivot.position.set(x, 0.03, z);
    group.add(pivot);

    const mat = trackMat(
      reg,
      new THREE.MeshStandardMaterial({
        color: intensityColors[Math.min(4, Math.max(0, cell.intensity))],
        roughness: cell.count > 0 ? 0.32 : 0.78,
        metalness: cell.count > 0 ? 0.18 : 0.06,
      }),
    );
    const mesh = new THREE.Mesh(cellGeo, mat);
    mesh.position.y = 0.5;
    mesh.castShadow = cell.count > 0;
    mesh.receiveShadow = true;
    registerInteractable(reg, mesh, item, mat);
    pivot.add(mesh);

    reg.animatedEntries.push((eased) => {
      pivot.scale.set(1, Math.max(0.05, targetH * eased), 1);
    });
  });

  addLabel(
    group,
    reg,
    `${data.activity.currentStreak}d Streak`,
    [-boardW / 2 + 1.2, 0.32, boardD / 2 + 0.55],
    palette,
    { scale: 1.25, subtext: `${data.activity.totalActionsInRange} actions` },
  );

  return finalizeScene(
    group,
    reg,
    palette,
    { position: [3.4, 5.8, 7.6], target: [0, 0.45, 0] },
    firstItem,
  );
}

// ============================================================================
// 6. LAB & PRACTICAL EXPERIENCE — 3D DUAL-SHELL CATEGORY DISTRIBUTION
// ============================================================================
function buildLabsCategoryScene(
  data: ProgressAnalyticsPayload,
  palette: AnalyticsThemePalette,
): BuiltAnalyticsScene {
  const group = new THREE.Group();
  const reg = createRegistry();

  const cats = data.labs.categories.slice(0, 7);
  const count = Math.max(1, cats.length);
  const radius = count > 3 ? 2.85 : 2.1;

  // Circular laboratory floor plinth
  const floorGeo = trackGeo(reg, new THREE.CylinderGeometry(4.3, 4.5, 0.24, 36));
  const floorMat = trackMat(
    reg,
    new THREE.MeshStandardMaterial({ color: palette.plinthBase, roughness: 0.75, metalness: 0.14 }),
  );
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = -0.14;
  floor.receiveShadow = true;
  group.add(floor);

  let firstItem: AnalyticsInspectItem | null = null;

  cats.forEach((cat, idx) => {
    const angle = (idx / count) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const avail = Math.max(1, cat.availableCount);
    const startedH = cat.startedCount > 0 ? Math.max(0.55, (cat.startedCount / avail) * 2.9) : 0.34;
    const verifiedH =
      cat.verifiedCompletedCount > 0
        ? Math.max(0.45, (cat.verifiedCompletedCount / avail) * 2.9)
        : 0.14;

    const item: AnalyticsInspectItem = {
      id: `lab-cat-${cat.category}`,
      label: cat.category,
      subtitle: 'Lab Category Distribution',
      primaryValue: `${cat.verifiedCompletedCount} Verified · ${cat.startedCount} Started`,
      secondaryValue:
        cat.recordedMinutes !== null
          ? `Recorded practice duration: ${cat.recordedMinutes} min`
          : `${cat.availableCount} published labs in category`,
      status: cat.startedCount > 0 ? 'measured' : data.labs.status,
      explanation: `Translucent outer cylinder represents started labs (${cat.startedCount}); solid emerald core represents server-verified completions (${cat.verifiedCompletedCount}). Incomplete sessions never inflate completions.`,
      navTarget: 'labs',
      navLabel: 'Open Cyber Labs',
    };
    if (!firstItem) firstItem = item;

    // Grounded base ring
    const ringGeo = trackGeo(reg, new THREE.CylinderGeometry(0.62, 0.68, 0.08, 16));
    const ringMat = trackMat(
      reg,
      new THREE.MeshStandardMaterial({ color: palette.plinthTop, roughness: 0.55, metalness: 0.2 }),
    );
    const baseRing = new THREE.Mesh(ringGeo, ringMat);
    baseRing.position.set(x, 0.04, z);
    group.add(baseRing);

    // Outer translucent Started cylinder
    const outerPivot = new THREE.Group();
    outerPivot.position.set(x, 0.08, z);
    group.add(outerPivot);

    const outerGeo = trackGeo(reg, new THREE.CylinderGeometry(0.52, 0.52, 1, 16));
    const outerMat = trackMat(
      reg,
      new THREE.MeshStandardMaterial({
        color: cat.startedCount > 0 ? palette.cyanSoft : palette.slateGhost,
        roughness: 0.25,
        metalness: 0.12,
        transparent: true,
        opacity: cat.startedCount > 0 ? 0.34 : 0.22,
      }),
    );
    const outerCyl = new THREE.Mesh(outerGeo, outerMat);
    outerCyl.position.y = 0.5;
    registerInteractable(reg, outerCyl, item, outerMat);
    outerPivot.add(outerCyl);

    // Inner solid Verified Completed core
    const innerPivot = new THREE.Group();
    innerPivot.position.set(x, 0.08, z);
    group.add(innerPivot);

    const innerGeo = trackGeo(reg, new THREE.CylinderGeometry(0.32, 0.36, 1, 12));
    const innerMat = trackMat(
      reg,
      new THREE.MeshStandardMaterial({
        color: cat.verifiedCompletedCount > 0 ? palette.emeraldBright : palette.slateMuted,
        roughness: 0.3,
        metalness: 0.22,
      }),
    );
    const innerCyl = new THREE.Mesh(innerGeo, innerMat);
    innerCyl.position.y = 0.5;
    innerCyl.castShadow = true;
    registerInteractable(reg, innerCyl, item, innerMat);
    innerPivot.add(innerCyl);

    addLabel(
      group,
      reg,
      cat.category,
      [Math.cos(angle) * (radius + 0.95), 0.34, Math.sin(angle) * (radius + 0.95)],
      palette,
      { scale: 1.12, subtext: `${cat.verifiedCompletedCount}/${cat.availableCount}` },
    );

    reg.animatedEntries.push((eased) => {
      outerPivot.scale.set(1, Math.max(0.06, startedH * eased), 1);
      innerPivot.scale.set(1, Math.max(0.05, verifiedH * eased), 1);
    });
  });

  // Central summary monument
  const centerGeo = trackGeo(reg, new THREE.CylinderGeometry(0.45, 0.58, 0.5, 8));
  const centerMat = trackMat(
    reg,
    new THREE.MeshStandardMaterial({ color: palette.tealDeep, roughness: 0.35, metalness: 0.26 }),
  );
  const centerMesh = new THREE.Mesh(centerGeo, centerMat);
  centerMesh.position.y = 0.25;
  group.add(centerMesh);

  return finalizeScene(
    group,
    reg,
    palette,
    { position: [0.4, 5.4, 7.8], target: [0, 0.85, 0] },
    firstItem,
  );
}

// ============================================================================
// 7. XP PROGRESSION — 3D GROWTH CURVE + RIBBON
// ============================================================================
function buildXpCurveScene(
  data: ProgressAnalyticsPayload,
  palette: AnalyticsThemePalette,
): BuiltAnalyticsScene {
  const group = new THREE.Group();
  const reg = createRegistry();

  addCalibratedPlinth(group, reg, palette, 10.0, 4.6);

  // Calibrated backdrop elevation lines
  const wallMat = trackMat(
    reg,
    new THREE.MeshStandardMaterial({ color: palette.railLine, roughness: 0.65, metalness: 0.14 }),
  );
  for (let i = 1; i <= 4; i++) {
    const barGeo = trackGeo(reg, new THREE.BoxGeometry(8.8, 0.025, 0.025));
    const bar = new THREE.Mesh(barGeo, wallMat);
    bar.position.set(0, i * 0.88, -1.2);
    group.add(bar);
  }

  const pts =
    data.xp.points.length >= 2
      ? data.xp.points
      : [
          {
            key: 'start',
            label: 'Start',
            dateIso: data.generatedAt,
            gainedXp: 0,
            cumulativeXp: 0,
            eventsCount: 0,
            sourcesSummary: data.authenticated ? 'No XP recorded yet' : 'Sign in to track XP',
          },
          {
            key: 'now',
            label: 'Now',
            dateIso: data.generatedAt,
            gainedXp: 0,
            cumulativeXp: 0,
            eventsCount: 0,
            sourcesSummary: data.authenticated ? 'No XP recorded yet' : 'Sign in to track XP',
          },
        ];

  const maxXp = Math.max(100, ...pts.map((p) => p.cumulativeXp));
  const minXp = Math.min(...pts.map((p) => p.cumulativeXp));
  const spanXp = Math.max(100, maxXp - Math.min(0, minXp));

  const vectors: THREE.Vector3[] = [];
  const ribbonShape = new THREE.Shape();
  let firstItem: AnalyticsInspectItem | null = null;

  const curveGroup = new THREE.Group();
  group.add(curveGroup);

  pts.forEach((p, i) => {
    const t = i / Math.max(1, pts.length - 1);
    const x = -4.1 + t * 8.2;
    const y = p.cumulativeXp > 0 ? 0.35 + (p.cumulativeXp / spanXp) * 3.15 : 0.24;
    const z = 0;
    vectors.push(new THREE.Vector3(x, y, z));

    if (i === 0) {
      ribbonShape.moveTo(x, 0.05);
      ribbonShape.lineTo(x, y);
    } else {
      ribbonShape.lineTo(x, y);
    }
    if (i === pts.length - 1) {
      ribbonShape.lineTo(x, 0.05);
      ribbonShape.closePath();
    }

    const item: AnalyticsInspectItem = {
      id: `xp-${p.key}`,
      label: `XP Snapshot · ${p.label}`,
      subtitle: `Cumulative XP (${data.rangeLabel})`,
      primaryValue: `${p.cumulativeXp.toLocaleString()} XP`,
      secondaryValue: `+${p.gainedXp.toLocaleString()} XP in bucket (${p.eventsCount} event${p.eventsCount === 1 ? '' : 's'})`,
      status: data.xp.status,
      explanation: `${p.sourcesSummary}. ${data.xp.calculationNote}`,
      navTarget: 'profile',
      navLabel: 'Open Player Profile',
    };
    firstItem = item; // default to most recent XP point

    // Vertical drop stem
    const stemGeo = trackGeo(reg, new THREE.CylinderGeometry(0.025, 0.03, Math.max(0.1, y - 0.04), 6));
    const stemMat = trackMat(
      reg,
      new THREE.MeshStandardMaterial({ color: palette.railLine, roughness: 0.6, metalness: 0.15 }),
    );
    const stem = new THREE.Mesh(stemGeo, stemMat);
    stem.position.set(x, (y + 0.04) / 2, z);
    curveGroup.add(stem);

    // Interactive milestone node sphere
    const nodeGeo = trackGeo(reg, new THREE.SphereGeometry(p.gainedXp > 0 ? 0.19 : 0.14, 16, 12));
    const nodeMat = trackMat(
      reg,
      new THREE.MeshStandardMaterial({
        color: p.gainedXp > 0 ? palette.mintAccent : p.cumulativeXp > 0 ? palette.emeraldPrimary : palette.slateMuted,
        roughness: 0.22,
        metalness: 0.25,
      }),
    );
    const node = new THREE.Mesh(nodeGeo, nodeMat);
    node.position.set(x, y, z);
    node.castShadow = true;
    registerInteractable(reg, node, item, nodeMat);
    curveGroup.add(node);

    if (i === 0 || i === pts.length - 1 || i % Math.max(1, Math.floor(pts.length / 4)) === 0) {
      addLabel(group, reg, p.label, [x, 0.14, 1.15], palette, {
        scale: 1.05,
        subtext: `${p.cumulativeXp.toLocaleString()} XP`,
      });
    }
  });

  // Extruded translucent area ribbon beneath the growth curve
  const ribbonGeo = trackGeo(
    reg,
    new THREE.ExtrudeGeometry(ribbonShape, { depth: 0.28, bevelEnabled: false }),
  );
  ribbonGeo.translate(0, 0, -0.14);
  const ribbonMat = trackMat(
    reg,
    new THREE.MeshStandardMaterial({
      color: data.xp.endingXp > 0 ? palette.emeraldPrimary : palette.slateGhost,
      roughness: 0.4,
      metalness: 0.12,
      transparent: true,
      opacity: data.xp.endingXp > 0 ? 0.36 : 0.2,
    }),
  );
  curveGroup.add(new THREE.Mesh(ribbonGeo, ribbonMat));

  // Smooth 3D Tube trajectory along the top edge
  const spline = new THREE.CatmullRomCurve3(vectors);
  const tubeGeo = trackGeo(reg, new THREE.TubeGeometry(spline, 64, 0.075, 10, false));
  const tubeMat = trackMat(
    reg,
    new THREE.MeshStandardMaterial({
      color: data.xp.endingXp > 0 ? palette.emeraldBright : palette.slateMuted,
      roughness: 0.25,
      metalness: 0.3,
    }),
  );
  curveGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

  reg.animatedEntries.push((eased) => {
    curveGroup.scale.set(1, Math.max(0.06, eased), 1);
  });

  return finalizeScene(
    group,
    reg,
    palette,
    { position: [0.6, 3.9, 8.6], target: [0, 1.35, 0] },
    firstItem,
  );
}

// ============================================================================
// 8. ACHIEVEMENTS — 3D MILESTONE MONUMENTS
// ============================================================================
function buildAchievementsScene(
  data: ProgressAnalyticsPayload,
  palette: AnalyticsThemePalette,
): BuiltAnalyticsScene {
  const group = new THREE.Group();
  const reg = createRegistry();

  const cats = data.achievements.byCategory;
  addCalibratedPlinth(group, reg, palette, Math.max(7.6, cats.length * 1.85), 5.0);

  const spacing = 1.68;
  const startX = -((cats.length - 1) * spacing) / 2;
  let firstItem: AnalyticsInspectItem | null = null;

  cats.forEach((cat, idx) => {
    const x = startX + idx * spacing;
    const z = idx % 2 === 0 ? -0.35 : 0.45;
    const unlockedRatio = cat.totalCount > 0 ? cat.unlockedCount / cat.totalCount : 0;
    const pedestalH = 0.5 + unlockedRatio * 2.1;
    const hasUnlocked = cat.unlockedCount > 0;

    const item: AnalyticsInspectItem = {
      id: `ach-${cat.category}`,
      label: `${cat.category} Milestones`,
      subtitle: 'Achievement Category',
      primaryValue: `${cat.unlockedCount} / ${cat.totalCount} Unlocked`,
      secondaryValue:
        cat.xpBonusEarned > 0
          ? `+${cat.xpBonusEarned.toLocaleString()} XP bonus earned`
          : `${cat.completionPct}% category completion`,
      status: hasUnlocked ? 'measured' : data.achievements.status,
      explanation: hasUnlocked
        ? `Unlocked ${cat.unlockedCount} of ${cat.totalCount} verified badges in ${cat.category}. Total platform certificates: ${data.achievements.certificatesCount}.`
        : `No ${cat.category} achievements unlocked yet. Complete verified challenges, labs, or academy modules to unlock them.`,
      navTarget: 'profile',
      navLabel: 'Open Achievements',
    };
    if (!firstItem || (firstItem.primaryValue.startsWith('0 /') && hasUnlocked)) {
      firstItem = item;
    }

    // Hexagonal tiered monument pedestal
    const pedPivot = new THREE.Group();
    pedPivot.position.set(x, 0.04, z);
    group.add(pedPivot);

    const pedGeo = trackGeo(reg, new THREE.CylinderGeometry(0.52, 0.64, 1, 6));
    const pedMat = trackMat(
      reg,
      new THREE.MeshStandardMaterial({
        color: hasUnlocked ? palette.tealDeep : palette.slateMuted,
        roughness: hasUnlocked ? 0.35 : 0.72,
        metalness: hasUnlocked ? 0.24 : 0.1,
      }),
    );
    const ped = new THREE.Mesh(pedGeo, pedMat);
    ped.position.y = 0.5;
    ped.castShadow = true;
    registerInteractable(reg, ped, item, pedMat);
    pedPivot.add(ped);

    // Crown crystal trophy (unlocked) vs matte locked capstone
    const crownGeo = trackGeo(
      reg,
      hasUnlocked ? new THREE.OctahedronGeometry(0.38, 0) : new THREE.CylinderGeometry(0.36, 0.42, 0.22, 6),
    );
    const crownMat = trackMat(
      reg,
      new THREE.MeshStandardMaterial({
        color: hasUnlocked ? palette.emeraldBright : palette.slateGhost,
        roughness: hasUnlocked ? 0.18 : 0.78,
        metalness: hasUnlocked ? 0.34 : 0.1,
      }),
    );
    const crown = new THREE.Mesh(crownGeo, crownMat);
    crown.position.set(x, pedestalH + (hasUnlocked ? 0.56 : 0.18), z);
    crown.castShadow = true;
    registerInteractable(reg, crown, item, crownMat);
    group.add(crown);

    // Halo ring around unlocked category crystal
    let halo: THREE.Mesh | null = null;
    if (hasUnlocked) {
      const haloGeo = trackGeo(reg, new THREE.TorusGeometry(0.54, 0.035, 10, 24));
      const haloMat = trackMat(
        reg,
        new THREE.MeshStandardMaterial({
          color: palette.mintAccent,
          roughness: 0.22,
          metalness: 0.3,
        }),
      );
      halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.set(x, pedestalH + 0.56, z);
      halo.rotation.x = Math.PI / 2.6;
      group.add(halo);
    }

    addLabel(group, reg, cat.category, [x, 0.15, z + 1.15], palette, {
      scale: 1.1,
      subtext: `${cat.unlockedCount}/${cat.totalCount}`,
    });

    reg.animatedEntries.push((eased) => {
      const h = Math.max(0.08, pedestalH * eased);
      pedPivot.scale.set(1, h, 1);
      crown.position.y = h + (hasUnlocked ? 0.56 : 0.18);
      if (halo) halo.position.y = h + 0.56;
    });
  });

  return finalizeScene(
    group,
    reg,
    palette,
    { position: [0.5, 4.6, 8.6], target: [0, 1.1, 0] },
    firstItem,
  );
}

export function buildAnalyticsScene(
  vizId: AnalyticsVizId,
  data: ProgressAnalyticsPayload,
  isDark: boolean,
): BuiltAnalyticsScene {
  const palette = getAnalyticsPalette(isDark);
  switch (vizId) {
    case 'skills':
      return buildSkillsRadarScene(data, palette);
    case 'learning':
      return buildLearningTimelineScene(data, palette);
    case 'ctf':
      return buildCtfPerformanceScene(data, palette);
    case 'activity':
      return buildActivityHeatmapScene(data, palette);
    case 'labs':
      return buildLabsCategoryScene(data, palette);
    case 'xp':
      return buildXpCurveScene(data, palette);
    case 'achievements':
      return buildAchievementsScene(data, palette);
    case 'overview':
    default:
      return buildOverviewBarScene(data, palette);
  }
}
