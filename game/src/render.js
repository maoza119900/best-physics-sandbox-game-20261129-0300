// Canvas drawing: the dusk lumber yard, every part, the dust, the toolbar and the HUD.
// All art is drawn in code; the game ships no image or font assets.
import {
  FIELD, PALETTE, FONT, PART_BUDGET, PIT, SEGMENTS, STAR, TOOL_LABELS, TOOL_KEYS, TOOLS,
} from './config.js';
import { toolRect } from './input.js';
import { challengeStates } from './challenges.js';
import { playerPartCount } from './parts.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';

function lerpColor(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const mix = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `rgb(${mix[0]}, ${mix[1]}, ${mix[2]})`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || FIELD.width;
    const h = canvas.clientHeight || FIELD.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(canvas.width / FIELD.width, 0, 0, canvas.height / FIELD.height, 0, 0);
  }

  function drawSky() {
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(0.55, PALETTE.skyMid);
    grad.addColorStop(1, PALETTE.skyLow);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Low sun.
    const sun = ctx.createRadialGradient(1060, 470, 10, 1060, 470, 130);
    sun.addColorStop(0, 'rgba(242, 201, 76, 0.9)');
    sun.addColorStop(1, 'rgba(242, 201, 76, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(920, 330, 280, 280);
    // Distant hills and the sawmill silhouette.
    ctx.fillStyle = PALETTE.hills;
    ctx.beginPath();
    ctx.moveTo(0, FIELD.groundY);
    ctx.quadraticCurveTo(220, 540, 430, FIELD.groundY);
    ctx.quadraticCurveTo(700, 580, 900, FIELD.groundY);
    ctx.quadraticCurveTo(1100, 560, FIELD.width, FIELD.groundY);
    ctx.lineTo(FIELD.width, FIELD.groundY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.mill;
    ctx.fillRect(60, 560, 90, 88);
    ctx.beginPath();
    ctx.moveTo(50, 560);
    ctx.lineTo(105, 520);
    ctx.lineTo(160, 560);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(120, 500, 12, 60);
    ctx.fillRect(96, 492, 60, 10);
  }

  function drawGround() {
    // The pit: a dark hole in the ground the bridge must cross.
    ctx.fillStyle = PALETTE.pit;
    ctx.fillRect(PIT.x1, FIELD.groundY, PIT.x2 - PIT.x1, FIELD.height - FIELD.groundY);
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(0, FIELD.groundY, PIT.x1, FIELD.height - FIELD.groundY);
    ctx.fillRect(PIT.x2, FIELD.groundY, FIELD.width - PIT.x2, FIELD.height - FIELD.groundY);
    ctx.fillStyle = PALETTE.groundTop;
    ctx.fillRect(0, FIELD.groundY, PIT.x1, 8);
    ctx.fillRect(PIT.x2, FIELD.groundY, FIELD.width - PIT.x2, 8);
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(0, FIELD.groundY, PIT.x1, 3);
    ctx.fillRect(PIT.x2, FIELD.groundY, FIELD.width - PIT.x2, 3);
    // Planks nailed over the pit's edges, hinting where the bridge goes.
    ctx.fillStyle = PALETTE.beamDark;
    ctx.fillRect(PIT.x1 - 14, FIELD.groundY - 4, 14, 6);
    ctx.fillRect(PIT.x2, FIELD.groundY - 4, 14, 6);
  }

  function drawSegments() {
    for (const s of SEGMENTS) {
      ctx.strokeStyle = PALETTE.beamDark;
      ctx.lineCap = 'round';
      ctx.lineWidth = s.top ? 10 : 8;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
      ctx.strokeStyle = PALETTE.beam;
      ctx.lineWidth = s.top ? 5 : 4;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
  }

  function drawStar(yard) {
    const pulse = yard.starTouched ? 1.25 : 1 + 0.06 * Math.sin(yard.physics.time * 3);
    const r = STAR.radius * pulse;
    ctx.save();
    ctx.translate(STAR.x, STAR.y);
    ctx.fillStyle = PALETTE.star;
    ctx.strokeStyle = '#a67c1a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? r : r * 0.45;
      const x = Math.cos(ang) * rad;
      const y = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawBeam(part) {
    const [a, b] = part.particles;
    const strain = Math.max(...part.constraints.map((c) => c.strain));
    const color = lerpColor(part.kind === 'plank' ? PALETTE.plank : PALETTE.beam, PALETTE.danger, Math.min(1, strain * 3));
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    ctx.save();
    ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
    ctx.rotate(angle);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const w = part.width;
    ctx.fillStyle = color;
    ctx.strokeStyle = 'rgba(60, 35, 10, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(-len / 2, -w / 2, len, w, 3);
    ctx.fill();
    ctx.stroke();
    // Wood grain.
    ctx.strokeStyle = 'rgba(90, 55, 15, 0.35)';
    ctx.beginPath();
    ctx.moveTo(-len / 2 + 6, -w / 5);
    ctx.lineTo(len / 2 - 6, -w / 5);
    ctx.moveTo(-len / 2 + 6, w / 5);
    ctx.lineTo(len / 2 - 6, w / 5);
    ctx.stroke();
    // Bolts at the joints.
    ctx.fillStyle = '#3d3d4a';
    ctx.beginPath();
    ctx.arc(-len / 2 + 7, 0, 3, 0, Math.PI * 2);
    ctx.arc(len / 2 - 7, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawCrate(part) {
    const [a, b, c, d] = part.particles;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.closePath();
    ctx.fillStyle = part.kind === 'target' ? '#c98a3e' : PALETTE.crate;
    ctx.fill();
    ctx.strokeStyle = PALETTE.crateDark;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(c.x, c.y);
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(d.x, d.y);
    ctx.stroke();
    if (part.kind === 'target') {
      ctx.fillStyle = PALETTE.danger;
      ctx.font = `700 20px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const cx = (a.x + b.x + c.x + d.x) / 4;
      const cy = (a.y + b.y + c.y + d.y) / 4;
      ctx.fillText('!', cx, cy);
      ctx.textBaseline = 'alphabetic';
    }
  }

  function drawBall(part) {
    const p = part.particles[0];
    const grad = ctx.createRadialGradient(p.x - 5, p.y - 6, 2, p.x, p.y, part.radius);
    grad.addColorStop(0, '#ff8a80');
    grad.addColorStop(1, PALETTE.ball);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, part.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7d1f1a';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function drawWheel(part) {
    const p = part.particles[0];
    ctx.fillStyle = PALETTE.wheel;
    ctx.beginPath();
    ctx.arc(p.x, p.y, part.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1c1c24';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Spokes, turning with the roll.
    ctx.strokeStyle = PALETTE.wheelHub;
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i += 1) {
      const ang = part.angle + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.cos(ang) * (part.radius - 5), p.y + Math.sin(ang) * (part.radius - 5));
      ctx.stroke();
    }
    ctx.fillStyle = PALETTE.wheelHub;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawRope(part) {
    ctx.strokeStyle = PALETTE.rope;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(part.particles[0].x, part.particles[0].y);
    for (let i = 1; i < part.particles.length; i += 1) ctx.lineTo(part.particles[i].x, part.particles[i].y);
    ctx.stroke();
    const last = part.particles[part.particles.length - 1];
    ctx.fillStyle = PALETTE.rope;
    ctx.beginPath();
    ctx.arc(last.x, last.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawParts(yard) {
    for (const part of yard.parts) {
      if (part.kind === 'rope') drawRope(part);
    }
    for (const part of yard.parts) {
      if (part.kind === 'beam' || part.kind === 'plank') drawBeam(part);
      else if (part.kind === 'crate' || part.kind === 'target') drawCrate(part);
      else if (part.kind === 'ball' || part.kind === 'testball') drawBall(part);
      else if (part.kind === 'wheel') drawWheel(part);
    }
  }

  function drawDust(yard) {
    for (const d of yard.dust) {
      ctx.fillStyle = `rgba(216, 192, 138, ${1 - d.age / d.life})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const blast of yard.blasts) {
      const t = blast.age / blast.life;
      ctx.strokeStyle = `rgba(242, 201, 76, ${1 - t})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(blast.x, blast.y, 12 + t * blast.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawDragPreview(view) {
    if (!view.drag || !view.drag.active) return;
    const { tool, x1, y1 } = view.drag;
    const { x, y } = view.pointer;
    if (tool === 'beam' || tool === 'plank' || tool === 'rope') {
      ctx.save();
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = 'rgba(242, 237, 227, 0.9)';
      ctx.lineWidth = tool === 'rope' ? 3 : 10;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawToolIcon(tool, cx, cy) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = PALETTE.text;
    ctx.fillStyle = PALETTE.text;
    ctx.lineWidth = 2;
    if (tool === 'beam' || tool === 'plank') {
      ctx.rotate(-0.4);
      ctx.fillStyle = PALETTE.beam;
      ctx.fillRect(-14, -4, 28, 8);
      ctx.strokeRect(-14, -4, 28, 8);
    } else if (tool === 'ball') {
      ctx.fillStyle = PALETTE.ball;
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
    } else if (tool === 'wheel') {
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(10, 0);
      ctx.moveTo(0, -10);
      ctx.lineTo(0, 10);
      ctx.stroke();
    } else if (tool === 'crate') {
      ctx.strokeRect(-9, -9, 18, 18);
      ctx.beginPath();
      ctx.moveTo(-9, -9);
      ctx.lineTo(9, 9);
      ctx.moveTo(9, -9);
      ctx.lineTo(-9, 9);
      ctx.stroke();
    } else if (tool === 'rope') {
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.quadraticCurveTo(10, 0, 0, 12);
      ctx.stroke();
    } else if (tool === 'grab') {
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 7);
      ctx.lineTo(0, 13);
      ctx.stroke();
    } else if (tool === 'eraser') {
      ctx.rotate(0.6);
      ctx.fillRect(-8, -4, 16, 8);
    } else if (tool === 'blast') {
      for (let i = 0; i < 8; i += 1) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4);
        ctx.lineTo(Math.cos(a) * 11, Math.sin(a) * 11);
        ctx.stroke();
      }
    } else if (tool === 'wind') {
      ctx.beginPath();
      ctx.moveTo(-12, -4);
      ctx.lineTo(8, -4);
      ctx.moveTo(-12, 4);
      ctx.lineTo(12, 4);
      ctx.moveTo(4, -9);
      ctx.lineTo(12, -4);
      ctx.lineTo(4, 1);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawToolbar(view) {
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, 648, FIELD.width, 72);
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(0, 648, FIELD.width, 2);
    for (let i = 0; i < TOOLS.length; i += 1) {
      const tool = TOOLS[i];
      const r = toolRect(i);
      const selected = view.tool === tool;
      ctx.fillStyle = selected ? '#3d4a68' : '#2a2f3d';
      ctx.strokeStyle = selected ? PALETTE.accent : PALETTE.panelEdge;
      ctx.lineWidth = selected ? 2 : 1;
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.width, r.height, 6);
      ctx.fill();
      ctx.stroke();
      drawToolIcon(tool, r.x + r.width / 2, r.y + 17);
      ctx.fillStyle = selected ? PALETTE.accent : PALETTE.text;
      ctx.font = `600 12px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(TOOL_LABELS[tool], r.x + r.width / 2, r.y + 38);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `11px ${FONT}`;
      ctx.fillText(TOOL_KEYS[tool], r.x + r.width - 10, r.y + 13);
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('1–0 tools · Space pause · B test ball · C clear · R reset', FIELD.width / 2, 30);
    ctx.textAlign = 'left';
  }

  function drawHud(yard, best) {
    // Score, top-left.
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(12, 12, 250, 64, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 26px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`Score ${yard.score}`, 26, 42);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    ctx.fillText(`Best ${best} · Parts ${playerPartCount(yard)}/${PART_BUDGET}`, 26, 64);
    // Challenges, top-right.
    const states = challengeStates(yard);
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(FIELD.width - 312, 12, 300, 26 + states.length * 24, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText('YARD CHALLENGES', FIELD.width - 296, 32);
    states.forEach((c, i) => {
      const y = 56 + i * 24;
      ctx.fillStyle = c.done ? '#7dc383' : PALETTE.muted;
      ctx.font = `13px ${FONT}`;
      ctx.fillText(c.done ? '✓' : '○', FIELD.width - 296, y);
      ctx.fillStyle = c.done ? '#7dc383' : PALETTE.text;
      ctx.fillText(`${c.name} +${c.points}`, FIELD.width - 276, y);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `11px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(c.progress, FIELD.width - 24, y);
      ctx.textAlign = 'left';
    });
  }

  function drawOverlay(title, lines) {
    ctx.fillStyle = 'rgba(16, 18, 26, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 54px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(title, FIELD.width / 2, 250);
    ctx.font = `18px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    lines.forEach((line, i) => ctx.fillText(line, FIELD.width / 2, 300 + i * 30));
    ctx.textAlign = 'left';
  }

  return {
    draw(view) {
      fit();
      const { yard } = view;
      drawSky();
      drawStar(yard);
      drawSegments();
      drawGround();
      drawParts(yard);
      drawDust(yard);
      drawDragPreview(view);
      drawHud(yard, view.best);
      drawToolbar(view);
      if (view.screen === SCREEN_TITLE) {
        drawOverlay('TIMBERFALL YARD', [
          'A physics sandbox. Build with timber, then break it.',
          'Drag beams, drop balls and wheels, bridge the pit, reach the star.',
          'Click or press Space to start — 1–0 pick tools, B sends the test ball.',
        ]);
      } else if (view.screen === SCREEN_PAUSED) {
        drawOverlay('PAUSED', ['Space or P to keep building.']);
      }
    },
  };
}
