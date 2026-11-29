// The screenshot scenes behind ?shot=build|collapse|vehicle|goal. Each one builds a real
// yard with the same part factories the player uses, then plays the physics forward a
// fixed number of steps, so the frame is what a short game really looks like and the
// same seed always gives the same frame.
import { STEP } from './config.js';
import { applyBlast, stepPhysics } from './physics.js';
import {
  addDust, buildCart, resetYard, spawnBall, spawnBeam, spawnCrate, spawnPlank,
  spawnRope, spawnTargetCrates, spawnWheel, stepDust,
} from './parts.js';
import { checkChallenges } from './challenges.js';
import { SCREEN_PLAY } from './render.js';

/** Play the yard forward `steps` fixed steps, ageing effects and checking challenges. */
function runSteps(yard, steps, beforeStep) {
  for (let i = 0; i < steps; i += 1) {
    if (beforeStep) beforeStep();
    stepPhysics(yard.physics, STEP);
    for (const part of yard.parts) {
      if (part.kind === 'wheel') {
        const p = part.particles[0];
        part.angle += ((p.x - p.ox) / part.radius) * 0.6;
      }
    }
    for (const hit of yard.physics.impacts) addDust(yard, hit.x, hit.y, 2, 40);
    for (const b of yard.physics.breaks) addDust(yard, b.x, b.y, 8, 90);
    for (const blast of yard.blasts) blast.age += STEP;
    yard.blasts = yard.blasts.filter((b) => b.age < b.life);
    stepDust(yard, STEP);
    checkChallenges(yard, STEP);
  }
}

/** Settle the yard briefly so freshly placed parts rest on each other. */
function settle(yard, steps = 45) {
  runSteps(yard, steps);
}

/** A pyramid of crates and a beam frame, a plank bridge over the pit, balls in the air. */
function stageBuild(yard) {
  resetYard(yard);
  // Crate pyramid, left of the yard, clear of the perch posts.
  spawnCrate(yard, 200, 628, 40);
  spawnCrate(yard, 280, 628, 40);
  spawnCrate(yard, 240, 588, 40);
  spawnCrate(yard, 240, 548, 40);
  // A beam frame: two posts and a lintel, braced. Shared joints snap it into a truss.
  spawnBeam(yard, 430, 648, 430, 520);
  spawnBeam(yard, 560, 648, 560, 520);
  spawnBeam(yard, 430, 520, 560, 520);
  spawnBeam(yard, 430, 648, 560, 520);
  // The bridge: planks across the pit.
  spawnPlank(yard, 872, 644, 1018, 644);
  spawnPlank(yard, 880, 632, 1010, 632);
  // A rope hanging from the perch with a ball tied on.
  spawnRope(yard, 240, 300, 120);
  spawnBall(yard, 240, 430, 14);
  // Balls mid-bounce and a wheel waiting at the gate.
  spawnBall(yard, 620, 300, 14);
  spawnBall(yard, 700, 200, 14);
  spawnBall(yard, 760, 420, 14);
  spawnWheel(yard, 120, 620);
  settle(yard, 75);
  return { screen: SCREEN_PLAY, best: yard.score };
}

/** A tall tower, blasted at its base, caught mid-collapse. */
function stageCollapse(yard) {
  resetYard(yard);
  // A tower of crates with beam braces, standing on the open ground.
  spawnCrate(yard, 460, 628, 40);
  spawnCrate(yard, 540, 628, 40);
  spawnCrate(yard, 500, 588, 40);
  spawnBeam(yard, 440, 648, 500, 588);
  spawnBeam(yard, 560, 648, 500, 588);
  spawnCrate(yard, 500, 548, 40);
  spawnBeam(yard, 460, 548, 540, 548);
  spawnCrate(yard, 500, 508, 40);
  spawnBall(yard, 500, 460, 14);
  settle(yard, 60);
  // The blast: the tower's base gives way.
  applyBlast(yard.physics, 500, 620, 220, 16);
  yard.blasts.push({ x: 500, y: 620, radius: 220, age: 0, life: 0.5 });
  addDust(yard, 500, 620, 30, 160);
  runSteps(yard, 30);
  return { screen: SCREEN_PLAY, best: yard.score };
}

/** A wheel-cart racing down the ramp, caught mid-flight off its end. */
function stageVehicle(yard) {
  resetYard(yard);
  // The cart starts rolling on the flat, gathers speed, climbs the ramp and launches.
  const cart = buildCart(yard, 500, 621);
  const wheels = [cart.rear, cart.front].filter(Boolean).map((w) => w.particles[0]);
  // A motor holds the wheels at a steady rolling speed, so the cart climbs the ramp
  // instead of stalling at its foot, then launches off the end.
  const drive = () => {
    for (const p of wheels) p.ox = p.x - 7;
  };
  spawnBall(yard, 600, 300, 14);
  spawnCrate(yard, 300, 628, 40);
  spawnCrate(yard, 340, 588, 40);
  runSteps(yard, 82, drive);
  return { screen: SCREEN_PLAY, best: yard.score };
}

/** A crate tower on the far platform, tall enough to touch the brass star. */
function stageGoal(yard) {
  resetYard(yard);
  // The tower climbs from the far platform (y 560) to the star (y 110).
  let y = 540;
  for (let i = 0; i < 11; i += 1) {
    spawnCrate(yard, 1120, y, 40);
    y -= 40;
  }
  // Diagonal braces to make the tower read as built, not stacked.
  spawnBeam(yard, 1060, 560, 1120, 420);
  spawnBeam(yard, 1180, 560, 1120, 420);
  spawnBeam(yard, 1060, 420, 1180, 420);
  // A ball and a wheel celebrate at the foot of the tower.
  spawnBall(yard, 1060, 520, 14);
  spawnWheel(yard, 1200, 532);
  // Caught early, while the tower still stands against the star.
  settle(yard, 12);
  return { screen: SCREEN_PLAY, best: yard.score };
}

/**
 * Set `yard` to the named scene (build, collapse, vehicle or goal; any other name is
 * build) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, yard) {
  if (name === 'collapse') return stageCollapse(yard);
  if (name === 'vehicle') return stageVehicle(yard);
  if (name === 'goal') return stageGoal(yard);
  return stageBuild(yard);
}
