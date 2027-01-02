import { CONFIG } from '../shared/config';
import { on } from '../shared/events';
import type { Vec3 } from '../shared/types';
import { RIDE_POSITIONS, type EnemyReveal } from '../world/rides';
import { SIDE_PATHS } from '../world/path';
import { isPhoneDevice } from './mobile';

export interface ParkMapOptions {
  /** Initial expanded state (false = compact handheld corner map, true = held full map). */
  startExpanded?: boolean;
}

/**
 * Handheld Park Map overlay for the player.
 * - Shows a compact corner minimap with the player's location, explored areas, & landmarks.
 * - Press `M` to raise/lower the large parchment field map view.
 * - Subscribes to `puzzleSolved` to highlight drained tunnel & powered rides live.
 * - NEVER shows the entity's live location; shows a blip ONLY when spotted from the Ferris wheel.
 */
export function createParkMap(options: ParkMapOptions = {}) {
  let expanded = options.startExpanded ?? false;
  let tunnelDrained = false;
  let powerOn = false;
  const solved = new Set<string>();
  const revealed = new Set<string>();
  let trees: Array<{ x: number; z: number }> = [];
  let lastDrawAt = -1;

  on('puzzleSolved', ({ reward }) => {
    if (reward === 'tunnel') tunnelDrained = true;
    if (reward === 'power') powerOn = true;
    solved.add(reward);
  });

  const isPhone = isPhoneDevice();
  const dim = document.createElement('div');
  dim.style.cssText = isPhone
    ? 'position:fixed;inset:0;background:rgba(4,3,2,0.72);z-index:6;display:none;pointer-events:none'
    : 'position:fixed;inset:0;background:rgba(4,3,2,0.58);backdrop-filter:blur(2px);z-index:6;display:none;pointer-events:none';
  document.body.append(dim);

  const wrap = document.createElement('div');
  wrap.style.cssText =
    `position:fixed;right:16px;bottom:16px;z-index:8;pointer-events:${isPhone ? 'auto' : 'none'};` +
    'border:2px solid #9c8256;border-radius:10px;background:#17130e;' +
    'box-shadow:0 10px 30px rgba(0,0,0,0.75), inset 0 0 0 1px rgba(255,232,185,0.14);' +
    'padding:6px;transition:transform 0.16s ease, opacity 0.16s ease;touch-action:manipulation;';

  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;border-radius:6px;';
  const caption = document.createElement('div');
  caption.style.cssText = 'text-align:center;color:#d6c7a8;font:600 10px Georgia,serif;margin-top:5px;letter-spacing:0.1em;text-transform:uppercase;';
  wrap.append(canvas, caption);
  document.body.append(wrap);

  function applyLayout(): void {
    const compactSize = isPhone ? 84 : 168;
    const size = expanded ? 640 : compactSize;
    canvas.width = size;
    canvas.height = size;
    canvas.style.width = expanded
      ? (isPhone ? 'min(74vh, 78vw)' : 'min(82vmin, 680px)')
      : `${compactSize}px`;
    canvas.style.height = expanded
      ? (isPhone ? 'min(74vh, 78vw)' : 'min(82vmin, 680px)')
      : `${compactSize}px`;
    if (expanded) {
      dim.style.display = 'block';
      dim.style.pointerEvents = isPhone ? 'auto' : 'none';
      wrap.style.zIndex = isPhone ? '90' : '8';
      wrap.style.left = '50%';
      wrap.style.top = '50%';
      wrap.style.right = 'auto';
      wrap.style.bottom = 'auto';
      wrap.style.transform = 'translate(-50%, -50%)';
      wrap.style.background = 'linear-gradient(145deg, #2b2217, #1a140d)';
      wrap.style.borderColor = '#b4945e';
      wrap.style.padding = isPhone ? '8px' : '10px';
      caption.style.color = '#e5d4ae';
      caption.style.fontSize = isPhone ? '10px' : '11px';
      caption.style.marginTop = '5px';
      caption.textContent = isPhone
        ? 'Tap to close map'
        : 'The Cursed Park — Field Map  ·  Press M to close';
    } else {
      dim.style.display = 'none';
      dim.style.pointerEvents = 'none';
      wrap.style.zIndex = '8';
      wrap.style.left = 'auto';
      wrap.style.transform = 'none';
      wrap.style.background = 'rgba(18, 15, 11, 0.9)';
      wrap.style.borderColor = '#8d754c';
      if (isPhone) {
        wrap.style.top = 'calc(34px + env(safe-area-inset-top, 0px))';
        wrap.style.right = 'calc(12px + env(safe-area-inset-right, 0px))';
        wrap.style.bottom = 'auto';
        wrap.style.padding = '3px';
        wrap.style.borderWidth = '1px';
        wrap.style.borderColor = 'rgba(212,186,126,0.45)';
        wrap.style.background = 'rgba(10,13,16,0.84)';
        wrap.style.borderRadius = '8px';
        caption.style.color = '#e0d2b6';
        caption.style.fontSize = '8px';
        caption.style.marginTop = '2px';
        caption.textContent = 'MAP';
      } else {
        wrap.style.top = 'auto';
        wrap.style.right = '16px';
        wrap.style.bottom = '16px';
        wrap.style.padding = '6px';
        caption.style.color = '#d9caa8';
        caption.style.fontSize = '10px';
        caption.style.marginTop = '5px';
        caption.textContent = 'Map [M]';
      }
    }
  }
  applyLayout();

  const toggleMap = () => {
    expanded = !expanded;
    lastDrawAt = -1;
    applyLayout();
  };

  if (isPhone) {
    wrap.addEventListener('pointerdown', e => {
      e.preventDefault();
      e.stopPropagation();
      toggleMap();
    });
    dim.addEventListener('pointerdown', e => {
      if (!expanded) return;
      e.preventDefault();
      e.stopPropagation();
      toggleMap();
    });
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyM' && !e.repeat) {
      toggleMap();
    }
  });

  const g = canvas.getContext('2d')!;
  const half = CONFIG.park;
  const toMap = (wx: number, wz: number, size: number) => ({
    x: ((wx + half) / (half * 2)) * size,
    y: ((wz + half) / (half * 2)) * size,
  });

  function drawHouseIcon(x: number, y: number, scale: number, fill: string, stroke: string): void {
    const r = (expanded ? 4.4 : 3.6) * scale;
    g.save();
    g.translate(x, y);
    g.fillStyle = fill;
    g.strokeStyle = stroke;
    g.lineWidth = Math.max(1, 0.9 * scale);
    g.beginPath();
    g.moveTo(0, -r * 1.15);
    g.lineTo(r * 1.1, -r * 0.15);
    g.lineTo(r * 0.85, -r * 0.15);
    g.lineTo(r * 0.85, r * 0.95);
    g.lineTo(-r * 0.85, r * 0.95);
    g.lineTo(-r * 0.85, -r * 0.15);
    g.lineTo(-r * 1.1, -r * 0.15);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }

  function drawRideIcon(x: number, y: number, scale: number, color: string, stroke: string): void {
    const r = (expanded ? 4.2 : 3.4) * scale;
    g.save();
    g.translate(x, y);
    g.fillStyle = color;
    g.strokeStyle = stroke;
    g.lineWidth = Math.max(1, 0.95 * scale);
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(0, 0, r * 0.36, 0, Math.PI * 2);
    g.fillStyle = stroke;
    g.fill();
    g.restore();
  }

  function drawGateIcon(x: number, y: number, scale: number): void {
    const w = 6 * scale;
    const h = 3.2 * scale;
    g.save();
    g.translate(x, y);
    g.fillStyle = '#b91c1c';
    g.strokeStyle = '#fef2f2';
    g.lineWidth = Math.max(1, 0.8 * scale);
    g.fillRect(-w / 2, -h / 2, w, h);
    g.strokeRect(-w / 2, -h / 2, w, h);
    g.restore();
  }

  function drawLabel(text: string, x: number, y: number, size: number, color: string): void {
    g.save();
    g.font = `bold ${size}px Georgia, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'bottom';
    g.lineWidth = 3;
    g.strokeStyle = expanded ? 'rgba(232, 219, 184, 0.85)' : 'rgba(12, 10, 8, 0.85)';
    g.strokeText(text, x, y);
    g.fillStyle = color;
    g.fillText(text, x, y);
    g.restore();
  }

  function draw(playerPos: Vec3, reveal: EnemyReveal | null, yaw = 0): void {
    const s = canvas.width;
    const scale = s / 168;
    const mid = s / 2;
    g.clearRect(0, 0, s, s);

    // Base surface: aged parchment when expanded, dark obsidian field map when compact.
    if (expanded) {
      const grad = g.createRadialGradient(mid, mid, s * 0.08, mid, mid, s * 0.72);
      grad.addColorStop(0, '#dfd1a8');
      grad.addColorStop(1, '#c3b080');
      g.fillStyle = grad;
      g.fillRect(0, 0, s, s);

      // Subtle cartographic grid lines.
      g.strokeStyle = 'rgba(72, 56, 35, 0.14)';
      g.lineWidth = 1;
      for (let i = 1; i < 8; i += 1) {
        const pos = (s / 8) * i;
        g.beginPath(); g.moveTo(pos, 0); g.lineTo(pos, s); g.stroke();
        g.beginPath(); g.moveTo(0, pos); g.lineTo(s, pos); g.stroke();
      }
    } else {
      const grad = g.createRadialGradient(mid, mid, s * 0.05, mid, mid, s * 0.72);
      grad.addColorStop(0, '#211c15');
      grad.addColorStop(1, '#120f0b');
      g.fillStyle = grad;
      g.fillRect(0, 0, s, s);
    }

    // Perimeter fence line
    g.strokeStyle = expanded ? 'rgba(66, 50, 30, 0.65)' : 'rgba(138, 114, 74, 0.55)';
    g.lineWidth = 1.6 * scale;
    g.setLineDash([4 * scale, 2.5 * scale]);
    g.strokeRect(5 * scale, 5 * scale, s - 10 * scale, s - 10 * scale);
    g.setLineDash([]);

    // Central crossroad paths
    const roadW = 5.4 * scale;
    g.fillStyle = expanded ? 'rgba(102, 85, 60, 0.55)' : 'rgba(92, 79, 60, 0.65)';
    g.fillRect(mid - roadW / 2, 0, roadW, s);
    g.fillRect(0, mid - roadW / 2, s, roadW);

    // Side paths to the buildings
    const meterToPx = s / (half * 2);
    for (const q of SIDE_PATHS) {
      const a = toMap(q.x - q.w / 2, q.z - q.d / 2, s);
      g.fillRect(a.x, a.y, q.w * meterToPx, q.d * meterToPx);
    }

    // Trees as soft organic dots
    if (trees.length) {
      g.fillStyle = expanded ? 'rgba(54, 78, 42, 0.42)' : 'rgba(72, 102, 58, 0.45)';
      for (const tree of trees) {
        const tp = toMap(tree.x, tree.z, s);
        g.beginPath();
        g.arc(tp.x, tp.y, Math.max(1.1, 1.3 * scale), 0, Math.PI * 2);
        g.fill();
      }
    }

    // Carousel dampening zone circle when powered
    if (powerOn) {
      const car = toMap(RIDE_POSITIONS.carousel.x, RIDE_POSITIONS.carousel.z, s);
      g.fillStyle = 'rgba(244, 114, 182, 0.16)';
      g.strokeStyle = 'rgba(244, 114, 182, 0.45)';
      g.lineWidth = Math.max(1, 0.8 * scale);
      g.beginPath();
      g.arc(car.x, car.y, (RIDE_POSITIONS.carousel.radius / (half * 2)) * s, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }

    // Fog of war hides unexplored cells while keeping the parchment feel.
    const cellMeters = 12;
    for (let x = -half; x < half; x += cellMeters) {
      for (let z = -half; z < half; z += cellMeters) {
        const id = `${Math.floor((x + half) / cellMeters)},${Math.floor((z + half) / cellMeters)}`;
        if (revealed.has(id)) continue;
        const a = toMap(x, z, s);
        const b = toMap(x + cellMeters, z + cellMeters, s);
        g.fillStyle = expanded ? 'rgba(34, 29, 22, 0.78)' : 'rgba(8, 7, 6, 0.84)';
        g.fillRect(a.x, a.y, b.x - a.x + 0.8, b.y - a.y + 0.8);
      }
    }

    const iconStroke = expanded ? '#281d12' : '#0f0c09';
    const labelColor = expanded ? '#2a1e12' : '#e7d9bc';

    const houses: Array<{ x: number; z: number; label: string; color: string; reward?: string }> = [
      { x: -32, z: -26, label: 'Garden Shed', color: '#ca8a04', reward: 'hammer' },
      { x: 34, z: -34, label: 'Pump House', color: tunnelDrained ? '#10b981' : '#ea580c', reward: 'tunnel' },
      { x: 32, z: 30, label: 'Control Room', color: powerOn ? '#10b981' : '#d97706', reward: 'power' },
      { x: -36, z: 32, label: 'Mirror House', color: powerOn ? '#0284c7' : '#64748b', reward: 'cctvAccess' },
      { x: -14, z: -48, label: 'CCTV Room', color: solved.has('cctvAccess') ? '#10b981' : '#71717a', reward: 'masterKey' },
    ];
    for (const h of houses) {
      const p = toMap(h.x, h.z, s);
      drawHouseIcon(p.x, p.y, scale, h.color, iconStroke);
      if (expanded) drawLabel(h.label, p.x, p.y - 6.5 * scale, 12, labelColor);
      if (h.reward && solved.has(h.reward)) {
        g.strokeStyle = '#16a34a';
        g.lineWidth = Math.max(1.6, 1.4 * scale);
        g.beginPath();
        g.moveTo(p.x - 2.6 * scale, p.y + 0.3 * scale);
        g.lineTo(p.x - 0.5 * scale, p.y + 2.4 * scale);
        g.lineTo(p.x + 3.2 * scale, p.y - 2.2 * scale);
        g.stroke();
      }
    }

    const rides: Array<{ x: number; z: number; label: string; color: string }> = [
      { x: RIDE_POSITIONS.carousel.x, z: RIDE_POSITIONS.carousel.z, label: 'Carousel', color: powerOn ? '#ec4899' : '#6b7280' },
      { x: RIDE_POSITIONS.ferris.x, z: RIDE_POSITIONS.ferris.z, label: 'Ferris Wheel', color: powerOn ? '#f59e0b' : '#6b7280' },
      { x: RIDE_POSITIONS.swings.x, z: RIDE_POSITIONS.swings.z, label: 'Swings', color: powerOn ? '#a855f7' : '#6b7280' },
    ];
    for (const r of rides) {
      const p = toMap(r.x, r.z, s);
      drawRideIcon(p.x, p.y, scale, r.color, iconStroke);
      if (expanded) drawLabel(r.label, p.x, p.y - 6 * scale, 11, labelColor);
    }

    // Exit gate icon
    const gate = toMap(0, half - 2, s);
    drawGateIcon(gate.x, gate.y, scale);
    if (expanded) drawLabel('Exit Gate', gate.x, gate.y - 4 * scale, 11, '#7f1d1d');

    // Optional Ferris-wheel enemy reveal blip ONLY (never live tracking).
    if (reveal) {
      const ep = toMap(reveal.position.x, reveal.position.z, s);
      const pulse = 0.72 + 0.28 * Math.sin(performance.now() * 0.01);
      g.fillStyle = `rgba(220, 38, 38, ${pulse * 0.45})`;
      g.beginPath();
      g.arc(ep.x, ep.y, (expanded ? 9 : 6) * scale * 0.65, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ef4444';
      g.strokeStyle = '#fff';
      g.lineWidth = 1;
      g.beginPath();
      g.arc(ep.x, ep.y, (expanded ? 4.2 : 2.8) * scale * 0.5, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }

    // Crisp, sensibly-sized player directional cursor.
    const pp = toMap(playerPos.x, playerPos.z, s);
    const arrowLen = expanded ? 9 : 6.5;
    const arrowWing = expanded ? 5.2 : 3.8;
    g.save();
    g.translate(pp.x, pp.y);
    g.rotate(Math.atan2(-Math.sin(yaw), Math.cos(yaw)));

    // Subtle soft sight cone
    g.fillStyle = 'rgba(243, 195, 78, 0.22)';
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, expanded ? 22 : 13, -Math.PI / 2 - 0.42, -Math.PI / 2 + 0.42);
    g.closePath();
    g.fill();

    // Directional chevron
    g.fillStyle = '#f8d26b';
    g.strokeStyle = '#1b140c';
    g.lineWidth = expanded ? 1.8 : 1.3;
    g.beginPath();
    g.moveTo(0, -arrowLen);
    g.lineTo(arrowWing, arrowLen * 0.62);
    g.lineTo(0, arrowLen * 0.25);
    g.lineTo(-arrowWing, arrowLen * 0.62);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();

    // Outer frame stroke
    g.strokeStyle = expanded ? '#5b462c' : '#8c7249';
    g.lineWidth = expanded ? 3 : 2;
    g.strokeRect(1, 1, s - 2, s - 2);

    // Compass directions
    const compassColor = expanded ? '#3b2b19' : '#e0cfa9';
    const compassSize = Math.round(expanded ? 14 : 9.5);
    g.fillStyle = compassColor;
    g.font = `bold ${compassSize}px Georgia, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('N', mid, 10 * (expanded ? 1.3 : 0.9));
    if (expanded) {
      g.fillText('S', mid, s - 13);
      g.fillText('W', 13, mid);
      g.fillText('E', s - 13, mid);
    }
  }

  return {
    update(playerPos: Vec3, reveal: EnemyReveal | null, _entityPosition?: Vec3, yaw = 0) {
      const cell = 12;
      const cx = Math.floor((playerPos.x + half) / cell);
      const cz = Math.floor((playerPos.z + half) / cell);
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dz = -1; dz <= 1; dz += 1) {
          if (dx * dx + dz * dz <= 2) revealed.add(`${cx + dx},${cz + dz}`);
        }
      }
      const now = performance.now();
      if (lastDrawAt >= 0 && now - lastDrawAt < (isPhone ? 220 : 100)) return;
      lastDrawAt = now;
      draw(playerPos, reveal, yaw);
    },
    setTrees(list: Array<{ x: number; z: number }>) {
      trees = list;
    },
    isExpanded: () => expanded,
    toggle() {
      expanded = !expanded;
      lastDrawAt = -1;
      applyLayout();
    },
    setVisible(visible: boolean) {
      wrap.style.display = visible ? 'block' : 'none';
      if (!visible) {
        dim.style.display = 'none';
        expanded = false;
      }
    },
  };
}
