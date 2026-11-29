// Part factories: every thing the player can build is a small group of particles tied by
// constraints, plus the data the renderer needs to draw it. The yard holds the parts,
// the dust, and the score.
import {
  BREAK_BEAM, BREAK_CRATE, FIELD, PART_BUDGET, TARGET_CRATES,
} from './config.js';
import {
  addConstraint, addParticle, createPhysics, makeConstraint, makeParticle, removeParticles,
} from './physics.js';

/** A part: its particles and constraints, its kind, and what the renderer draws. */
function makePart(kind, particles, constraints, extra) {
  return { kind, particles, constraints, ...extra };
}

/** The yard: the physics world, every part in it, dust, and the running score. */
export function createYard() {
  return {
    physics: createPhysics(),
    parts: [],
    dust: [],
    score: 0,
    partsUsed: 0,
    knocked: 0,
    testBall: null,
    testBallRest: 0,
    starTouched: false,
    bridgeDone: false,
    cratesDone: false,
    blasts: [],
    windGusts: [],
  };
}

/** How many player-built parts are in the yard (targets and the test ball don't count). */
export function playerPartCount(yard) {
  return yard.parts.filter((p) => p.kind !== 'target' && p.kind !== 'testball').length;
}

export function overBudget(yard) {
  return playerPartCount(yard) >= PART_BUDGET;
}

function addPart(yard, part) {
  yard.parts.push(part);
  if (part.kind !== 'target' && part.kind !== 'testball') yard.partsUsed += 1;
  return part;
}

/** The particle nearest (x, y) within `radius`, or null: beam ends snap to joints. */
function snapPoint(yard, x, y, radius = 16) {
  let best = null;
  let bestD = radius;
  for (const part of yard.parts) {
    for (const p of part.particles) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
  }
  return best;
}

/** A timber beam between two points. Long beams are heavier at the joints. */
export function spawnBeam(yard, x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 36 || len > 340) return null;
  const world = yard.physics;
  // An end dropped near an existing joint snaps onto it, so beams join into trusses.
  const a = snapPoint(yard, x1, y1) ?? addParticle(world, makeParticle(x1, y1, 1, 6));
  const b = snapPoint(yard, x2, y2) ?? addParticle(world, makeParticle(x2, y2, 1, 6));
  if (a === b || Math.hypot(b.x - a.x, b.y - a.y) < 30) return null;
  const c = addConstraint(world, makeConstraint(a, b, BREAK_BEAM));
  return addPart(yard, makePart('beam', [a, b], [c], { width: 13, length: len }));
}

/** A short, light plank: half the mass of a beam, for roofs and braces. */
export function spawnPlank(yard, x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 30 || len > 170) return null;
  const world = yard.physics;
  const a = snapPoint(yard, x1, y1) ?? addParticle(world, makeParticle(x1, y1, 1.6, 5));
  const b = snapPoint(yard, x2, y2) ?? addParticle(world, makeParticle(x2, y2, 1.6, 5));
  if (a === b || Math.hypot(b.x - a.x, b.y - a.y) < 24) return null;
  const c = addConstraint(world, makeConstraint(a, b, BREAK_BEAM));
  return addPart(yard, makePart('plank', [a, b], [c], { width: 9, length: len }));
}

/** A bouncy rubber ball. */
export function spawnBall(yard, x, y, radius = 14) {
  const world = yard.physics;
  const p = addParticle(world, makeParticle(x, y, 1, radius));
  return addPart(yard, makePart('ball', [p], [], { radius }));
}

/** A big wheel that rolls: heavy, with a hub the renderer draws spokes from. */
export function spawnWheel(yard, x, y) {
  const world = yard.physics;
  const p = addParticle(world, makeParticle(x, y, 0.7, 27));
  return addPart(yard, makePart('wheel', [p], [], { radius: 27, angle: 0 }));
}

/** A wooden crate: four corner joints held square by edge and diagonal constraints. */
export function spawnCrate(yard, x, y, size = 40) {
  const world = yard.physics;
  const h = size / 2;
  const corners = [
    makeParticle(x - h, y - h, 0.7, 4),
    makeParticle(x + h, y - h, 0.7, 4),
    makeParticle(x + h, y + h, 0.7, 4),
    makeParticle(x - h, y + h, 0.7, 4),
  ];
  for (const p of corners) addParticle(world, p);
  const [a, b, c, d] = corners;
  const constraints = [
    makeConstraint(a, b, BREAK_CRATE), makeConstraint(b, c, BREAK_CRATE),
    makeConstraint(c, d, BREAK_CRATE), makeConstraint(d, a, BREAK_CRATE),
    makeConstraint(a, c, BREAK_CRATE), makeConstraint(b, d, BREAK_CRATE),
  ];
  for (const con of constraints) addConstraint(world, con);
  return addPart(yard, makePart('crate', corners, constraints, { size }));
}

/** A hanging rope: a chain of small joints, the first one fixed to its anchor. */
export function spawnRope(yard, x, y, length) {
  const world = yard.physics;
  const links = Math.max(3, Math.min(14, Math.round(length / 14)));
  const particles = [];
  const constraints = [];
  // A rope started near a joint hangs from that joint.
  const anchor = snapPoint(yard, x, y) ?? addParticle(world, makeParticle(x, y, 0, 2));
  let prev = anchor;
  particles.push(prev);
  for (let i = 1; i <= links; i += 1) {
    const p = addParticle(world, makeParticle(x, y + i * 14, 1.2, 2));
    particles.push(p);
    constraints.push(addConstraint(world, makeConstraint(prev, p, 0.6)));
    prev = p;
  }
  return addPart(yard, makePart('rope', particles, constraints, { links }));
}

/** The three target crates on the perch: the "Knock the Crates" challenge. */
export function spawnTargetCrates(yard) {
  for (const t of TARGET_CRATES) {
    const crate = spawnCrate(yard, t.x, t.y, 40);
    if (crate) crate.kind = 'target';
  }
}

/** The test ball for "Bridge the Gap": it rolls from the ramp toward the pit. */
export function spawnTestBall(yard, x, y) {
  const world = yard.physics;
  const p = addParticle(world, makeParticle(x, y, 1, 16));
  const part = makePart('testball', [p], [], { radius: 16 });
  yard.parts.push(part);
  yard.testBall = part;
  return part;
}

/** A little wheel-cart: two wheels, a beam chassis, a crate on top. Used by the shots. */
export function buildCart(yard, x, y) {
  const rear = spawnWheel(yard, x, y);
  const front = spawnWheel(yard, x + 84, y);
  const chassis = spawnBeam(yard, x - 6, y - 26, x + 90, y - 26);
  const load = spawnCrate(yard, x + 42, y - 66, 38);
  const world = yard.physics;
  const links = [];
  if (rear && chassis) links.push(addConstraint(world, makeConstraint(rear.particles[0], chassis.particles[0], BREAK_CRATE)));
  if (front && chassis) links.push(addConstraint(world, makeConstraint(front.particles[0], chassis.particles[1], BREAK_CRATE)));
  if (load && chassis) links.push(addConstraint(world, makeConstraint(load.particles[2], chassis.particles[0], BREAK_CRATE)));
  // The cart's links belong to the chassis, so erasing it frees them too.
  if (chassis) chassis.constraints.push(...links);
  return { rear, front, chassis, load, links };
}

/** Remove a whole part from the yard. Joints shared with another part stay. */
export function removePart(yard, part) {
  const kept = new Set();
  for (const other of yard.parts) {
    if (other === part) continue;
    for (const p of other.particles) kept.add(p);
  }
  const freeParticles = part.particles.filter((p) => !kept.has(p));
  removeParticles(yard.physics, freeParticles, part.constraints);
  yard.parts = yard.parts.filter((p) => p !== part);
  if (yard.testBall === part) yard.testBall = null;
}

/** The part whose particle is nearest (x, y) within `maxDist`, or null. */
export function partAt(yard, x, y, maxDist = 26) {
  let best = null;
  let bestD = maxDist;
  for (const part of yard.parts) {
    for (const p of part.particles) {
      const d = Math.hypot(p.x - x, p.y - y) + (part.kind === 'beam' || part.kind === 'plank' ? 0 : p.r * 0.4);
      if (d < bestD) {
        bestD = d;
        best = part;
      }
    }
  }
  return best;
}

/** A puff of sawdust at (x, y). */
export function addDust(yard, x, y, count, spread = 60) {
  for (let i = 0; i < count; i += 1) {
    yard.dust.push({
      x, y,
      vx: (Math.random() - 0.5) * spread,
      vy: -Math.random() * spread * 0.6,
      life: 0.5 + Math.random() * 0.5,
      age: 0,
      size: 2 + Math.random() * 4,
    });
  }
}

/** Advance the dust; called once a frame from the main loop. */
export function stepDust(yard, dt) {
  for (const d of yard.dust) {
    d.age += dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.vy += 120 * dt;
    d.vx *= 0.98;
  }
  yard.dust = yard.dust.filter((d) => d.age < d.life);
}

/** Drop every player-built part (targets and the test ball stay). */
export function clearPlayerParts(yard) {
  for (const part of [...yard.parts]) {
    if (part.kind !== 'target' && part.kind !== 'testball') removePart(yard, part);
  }
  yard.dust.length = 0;
}

/** Reset the whole yard to its opening state. */
export function resetYard(yard) {
  for (const part of [...yard.parts]) removePart(yard, part);
  yard.parts.length = 0;
  yard.dust.length = 0;
  yard.blasts.length = 0;
  yard.windGusts.length = 0;
  yard.score = 0;
  yard.partsUsed = 0;
  yard.knocked = 0;
  yard.testBallRest = 0;
  yard.starTouched = false;
  yard.bridgeDone = false;
  yard.cratesDone = false;
  spawnTargetCrates(yard);
}
