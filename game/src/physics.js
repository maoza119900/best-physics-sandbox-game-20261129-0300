// The physics core: Verlet particles, distance constraints, and collisions against the
// ground, the walls and the yard's static segments. No engine is vendored; this is the
// whole simulation, written for this game.
import { DAMPING, FIELD, GRAVITY, ITERATIONS, SEGMENTS } from './config.js';

/**
 * A point mass. `ox, oy` is where it was last step, so (x - ox) is its velocity.
 * `invMass` is 0 for a fixed anchor. `r` is its collision radius (0 for a bare joint).
 */
export function makeParticle(x, y, invMass, r) {
  return { x, y, ox: x, oy: y, r, invMass, fixed: invMass === 0 };
}

/**
 * A distance constraint between two particles. `strain` is recomputed every step:
 * how far the pair has stretched past its rest length, as a fraction of it. When it
 * passes `breakAt` the constraint snaps and reports itself broken.
 */
export function makeConstraint(a, b, breakAt) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return { a, b, rest: Math.hypot(dx, dy), breakAt, strain: 0, broken: false };
}

/** The world: the particle/constraint lists, the wind, and the frame's events. */
export function createPhysics() {
  return {
    particles: [],
    constraints: [],
    wind: 0,
    gravityScale: 1,
    /** Particles that hit something hard this step, for thuds and dust. */
    impacts: [],
    /** Constraints that snapped this step, for cracks and splinters. */
    breaks: [],
    time: 0,
  };
}

export function addParticle(world, p) {
  world.particles.push(p);
  return p;
}

export function addConstraint(world, c) {
  world.constraints.push(c);
  return c;
}

/** Remove every particle and constraint of a part (see parts.js for the grouping). */
export function removeParticles(world, particles, constraints) {
  const deadP = new Set(particles);
  const deadC = new Set(constraints);
  world.particles = world.particles.filter((p) => !deadP.has(p));
  world.constraints = world.constraints.filter((c) => !deadC.has(c));
}

/** One fixed step of the simulation. */
export function stepPhysics(world, dt) {
  world.impacts.length = 0;
  world.breaks.length = 0;
  const g = GRAVITY * world.gravityScale * dt * dt;
  const wind = world.wind * dt * dt;
  for (const p of world.particles) {
    if (p.fixed) continue;
    const vx = (p.x - p.ox) * DAMPING;
    const vy = (p.y - p.oy) * DAMPING;
    p.ox = p.x;
    p.oy = p.y;
    p.x += vx + wind;
    p.y += vy + g;
  }
  for (let iter = 0; iter < ITERATIONS; iter += 1) {
    solveConstraints(world);
    collideParticles(world);
  }
  collideWorld(world);
  measureStrain(world);
  world.time += dt;
}

function solveConstraints(world) {
  for (const c of world.constraints) {
    if (c.broken) continue;
    const { a, b } = c;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist === 0) continue;
    const diff = (dist - c.rest) / dist;
    const w = a.invMass + b.invMass;
    if (w === 0) continue;
    const fa = a.invMass / w;
    const fb = b.invMass / w;
    a.x += dx * diff * fa;
    a.y += dy * diff * fa;
    b.x -= dx * diff * fb;
    b.y -= dy * diff * fb;
  }
}

/** Push overlapping round particles apart, weighted by inverse mass. */
function collideParticles(world) {
  const ps = world.particles;
  for (let i = 0; i < ps.length; i += 1) {
    const a = ps[i];
    if (a.r <= 0) continue;
    for (let j = i + 1; j < ps.length; j += 1) {
      const b = ps[j];
      if (b.r <= 0) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const min = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      const dist = Math.sqrt(d2);
      const overlap = (min - dist) / dist;
      const w = a.invMass + b.invMass;
      if (w === 0) continue;
      const fa = (a.invMass / w) * overlap;
      const fb = (b.invMass / w) * overlap;
      a.x -= dx * fa;
      a.y -= dy * fa;
      b.x += dx * fb;
      b.y += dy * fb;
    }
  }
}

/** Ground, walls, and the yard's static segments. */
function collideWorld(world) {
  const ground = FIELD.groundY;
  for (const p of world.particles) {
    if (p.fixed) continue;
    // Ground: rest on it, lose a little sideways slide to friction.
    if (p.y + p.r > ground) {
      const impact = (p.y - p.oy) * 60;
      p.y = ground - p.r;
      p.ox += (p.x - p.ox) * 0.25;
      if (impact > 90 && p.r > 0) world.impacts.push({ x: p.x, y: ground, speed: impact });
    }
    // Side walls.
    if (p.x - p.r < 0) {
      p.x = p.r;
      p.ox += (p.x - p.ox) * 0.2;
    } else if (p.x + p.r > FIELD.width) {
      p.x = FIELD.width - p.r;
      p.ox += (p.x - p.ox) * 0.2;
    }
    // Ceiling keeps parts in the yard.
    if (p.y - p.r < 0) p.y = p.r;
    // Static segments: a particle only collides with a segment's top side when the
    // segment is flagged `top`; posts collide from either side.
    for (const s of SEGMENTS) {
      collideSegment(p, s, world);
    }
  }
}

function collideSegment(p, s, world) {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const len2 = dx * dx + dy * dy;
  let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = s.x1 + dx * t;
  const cy = s.y1 + dy * t;
  const px = p.x - cx;
  const py = p.y - cy;
  const dist = Math.hypot(px, py);
  const r = Math.max(p.r, 1);
  if (dist >= r) return;
  // A `top` segment (platform, ramp) only holds a particle that is above it: a
  // particle already below it passes through, so the platform is one-way.
  if (s.top && py > 2) return;
  if (dist === 0) return;
  const nx = px / dist;
  const ny = py / dist;
  const push = r - dist;
  p.x += nx * push;
  p.y += ny * push;
  // Friction along the segment: damp the slide.
  p.ox += (p.x - p.ox) * 0.15;
  p.oy += (p.y - p.oy) * 0.15;
}

/** Recompute each constraint's strain and snap the ones past their limit. */
function measureStrain(world) {
  for (const c of world.constraints) {
    if (c.broken) continue;
    const dx = c.b.x - c.a.x;
    const dy = c.b.y - c.a.y;
    const dist = Math.hypot(dx, dy);
    c.strain = c.rest === 0 ? 0 : Math.abs(dist - c.rest) / c.rest;
    if (c.strain > c.breakAt) {
      c.broken = true;
      world.breaks.push({ x: (c.a.x + c.b.x) / 2, y: (c.a.y + c.b.y) / 2 });
    }
  }
}

/** Shove every particle near (x, y) away from it: the blast tool. */
export function applyBlast(world, x, y, radius, power) {
  for (const p of world.particles) {
    if (p.fixed || p.invMass === 0) continue;
    const dx = p.x - x;
    const dy = p.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist > radius || dist === 0) continue;
    const falloff = 1 - dist / radius;
    const kick = power * falloff;
    const nx = dx / dist;
    const ny = dy / dist;
    // Move the previous position, which is how a Verlet body gains velocity.
    p.ox -= nx * kick;
    p.oy -= ny * kick;
  }
}

/** Pull one particle toward a point, as if by a spring: the grab tool. */
export function pullParticle(p, x, y, strength) {
  p.x += (x - p.x) * strength;
  p.y += (y - p.y) * strength;
}

/** The particle nearest (x, y) within `maxDist`, or null. */
export function nearestParticle(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const p of world.particles) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}
