// The three yard challenges and the score. Each challenge is checked once a step from
// the live yard: a challenge completes the moment its condition is true, and the score
// only ever grows.
import { FAR_ZONE, FIELD, STAR } from './config.js';
import { addDust, spawnTestBall } from './parts.js';
import { TEST_BALL } from './config.js';

export const CHALLENGES = [
  { id: 'star', name: 'Touch the Star', detail: 'Get any part up to the brass star', points: 100 },
  { id: 'bridge', name: 'Bridge the Gap', detail: 'Roll the test ball onto the far platform', points: 100 },
  { id: 'crates', name: 'Knock the Crates', detail: 'Knock all 3 target crates off the perch', points: 100 },
];

/** The challenge states the HUD reads: done flags and a line of progress text each. */
export function challengeStates(yard) {
  return [
    { ...CHALLENGES[0], done: yard.starTouched, progress: yard.starTouched ? 'reached!' : 'build high' },
    { ...CHALLENGES[1], done: yard.bridgeDone, progress: yard.bridgeDone ? 'crossed!' : (yard.testBall ? 'ball rolling…' : 'press B for the test ball') },
    { ...CHALLENGES[2], done: yard.cratesDone, progress: yard.knocked >= 3 ? 'all down!' : `${yard.knocked}/3 down` },
  ];
}

/**
 * Check the challenges against the yard. Returns the names of challenges that completed
 * on this step, so the main loop can chime and celebrate them.
 */
export function checkChallenges(yard, dt) {
  const done = [];
  // Star: any particle within the star's reach.
  if (!yard.starTouched) {
    for (const p of yard.physics.particles) {
      if (Math.hypot(p.x - STAR.x, p.y - STAR.y) < STAR.radius + 10) {
        yard.starTouched = true;
        yard.score += 100;
        done.push('star');
        addDust(yard, STAR.x, STAR.y, 26, 120);
        break;
      }
    }
  }
  // Bridge: the test ball rests inside the far zone for 3 seconds.
  if (!yard.bridgeDone && yard.testBall) {
    const ball = yard.testBall.particles[0];
    const speed = Math.hypot(ball.x - ball.ox, ball.y - ball.oy) * 60;
    const inside = ball.x > FAR_ZONE.x1 && ball.x < FAR_ZONE.x2 && ball.y > FAR_ZONE.y1 && ball.y < FAR_ZONE.y2;
    if (inside && speed < 12) {
      yard.testBallRest += dt;
      if (yard.testBallRest >= 3) {
        yard.bridgeDone = true;
        yard.score += 100;
        done.push('bridge');
        addDust(yard, ball.x, ball.y, 26, 120);
      }
    } else {
      yard.testBallRest = 0;
    }
    // A test ball that fell in the pit or rolled away is gone; the player can send another.
    if (ball.y > FIELD.groundY - 4 && (ball.x < 880 || ball.x > 1240)) {
      // It landed on the ground outside the far platform: leave it, the player retries.
    }
  }
  // Crates: a target crate counts as knocked when it leaves the perch or hits the ground.
  if (!yard.cratesDone) {
    let knocked = 0;
    for (const part of yard.parts) {
      if (part.kind !== 'target') continue;
      const c = part.particles[0];
      const offPerch = part.particles.some((p) => p.y > 340 || p.x < 140 || p.x > 340);
      if (offPerch) knocked += 1;
    }
    if (knocked > yard.knocked) {
      yard.score += (knocked - yard.knocked) * 10;
      yard.knocked = knocked;
      addDust(yard, 240, 320, 12, 80);
    }
    if (knocked >= 3) {
      yard.cratesDone = true;
      yard.score += 100;
      done.push('crates');
    }
  }
  return done;
}

/** Send the test ball rolling from the ramp: the bridge challenge's trigger. */
export function launchTestBall(yard) {
  if (yard.testBall) return false;
  const ball = spawnTestBall(yard, TEST_BALL.x, TEST_BALL.y);
  // Give it a push down the ramp so it rolls toward the pit on its own.
  const p = ball.particles[0];
  p.ox = p.x - 3;
  return true;
}
