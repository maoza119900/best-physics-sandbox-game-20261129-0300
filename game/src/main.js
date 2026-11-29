// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between three screens: title, play and paused.
//
// ?seed=N fixes the random dust. ?shot=build|collapse|vehicle|goal (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import { applyBlast, nearestParticle, pullParticle, stepPhysics } from './physics.js';
import {
  addDust, clearPlayerParts, createYard, overBudget, partAt, removePart, resetYard,
  spawnBall, spawnBeam, spawnCrate, spawnPlank, spawnRope, spawnWheel, stepDust,
} from './parts.js';
import { checkChallenges, launchTestBall } from './challenges.js';
import {
  ACTION_CLEAR, ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESET, ACTION_TESTBALL,
  createInput, toolAt,
} from './input.js';
import { createRenderer, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
void createRandom(seed);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const yard = createYard();
const renderer = createRenderer(canvas);
const sound = createSound();
resetYard(yard);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, yard);
  let painted = 0;
  function paint() {
    renderer.draw({
      yard, screen: scene.screen, best: Math.max(scene.best, readBest()),
      tool: 'beam', pointer: { x: 0, y: 0 }, drag: null,
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let drag = null;
  let grabbed = null;
  let windAnchor = null;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    resetYard(yard);
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Build with the toolbar, or press B for the test ball.');
  }

  function finishStep(dt) {
    stepPhysics(yard.physics, dt);
    for (const part of yard.parts) {
      if (part.kind === 'wheel') {
        const p = part.particles[0];
        part.angle += ((p.x - p.ox) / part.radius) * 0.6;
      }
    }
    for (const hit of yard.physics.impacts) {
      addDust(yard, hit.x, hit.y, 2, 40);
      sound.thud(hit.speed);
    }
    for (const b of yard.physics.breaks) {
      addDust(yard, b.x, b.y, 10, 100);
      sound.crack();
    }
    for (const blast of yard.blasts) blast.age += dt;
    yard.blasts = yard.blasts.filter((b) => b.age < b.life);
    stepDust(yard, dt);
    const done = checkChallenges(yard, dt);
    if (done.length > 0) {
      sound.chime();
      announce(`Challenge complete: ${done.join(', ')}! Score ${yard.score}.`);
    }
    if (yard.score > best) {
      best = yard.score;
      saveBest(best);
    }
  }

  function placeOnPress(tool, pointer) {
    if (overBudget(yard) && tool !== 'grab' && tool !== 'eraser' && tool !== 'blast' && tool !== 'wind') {
      announce(`Part budget reached: ${yard.parts.length} parts. Erase something first.`);
      return;
    }
    if (tool === 'ball') spawnBall(yard, pointer.x, pointer.y);
    else if (tool === 'wheel') spawnWheel(yard, pointer.x, pointer.y);
    else if (tool === 'crate') spawnCrate(yard, pointer.x, pointer.y);
    else if (tool === 'beam' || tool === 'plank' || tool === 'rope') {
      drag = { active: true, tool, x1: pointer.x, y1: pointer.y };
    } else if (tool === 'grab') {
      grabbed = nearestParticle(yard.physics, pointer.x, pointer.y, 60);
    } else if (tool === 'eraser') {
      const part = partAt(yard, pointer.x, pointer.y);
      if (part && part.kind !== 'target' && part.kind !== 'testball') {
        addDust(yard, pointer.x, pointer.y, 8, 80);
        removePart(yard, part);
        sound.click();
      }
    } else if (tool === 'blast') {
      applyBlast(yard.physics, pointer.x, pointer.y, 200, 15);
      yard.blasts.push({ x: pointer.x, y: pointer.y, radius: 200, age: 0, life: 0.5 });
      addDust(yard, pointer.x, pointer.y, 20, 160);
      sound.blast();
    } else if (tool === 'wind') {
      windAnchor = { x: pointer.x, y: pointer.y };
    }
  }

  function placeOnRelease(tool, pointer) {
    if (!drag) return;
    const { tool: dragTool, x1, y1 } = drag;
    drag = null;
    if (dragTool === 'beam') spawnBeam(yard, x1, y1, pointer.x, pointer.y);
    else if (dragTool === 'plank') spawnPlank(yard, x1, y1, pointer.x, pointer.y);
    else if (dragTool === 'rope') {
      const len = Math.hypot(pointer.x - x1, pointer.y - y1);
      if (len > 30) spawnRope(yard, x1, y1, len);
    }
    void tool;
  }

  function handlePointer(pointer) {
    if (pointer.pressed) {
      sound.unlock();
      const picked = toolAt(pointer.x, pointer.y);
      if (picked) {
        input.setTool(picked);
        sound.click();
        return;
      }
      if (screen === SCREEN_TITLE) {
        startGame();
        return;
      }
      if (screen === SCREEN_PLAY) placeOnPress(input.tool(), pointer);
    }
    if (pointer.released) {
      if (drag) placeOnRelease(input.tool(), pointer);
      grabbed = null;
      windAnchor = null;
      yard.physics.wind = 0;
    }
    if (pointer.down && screen === SCREEN_PLAY) {
      if (grabbed) pullParticle(grabbed, pointer.x, pointer.y, 0.35);
      if (windAnchor) {
        yard.physics.wind = Math.max(-600, Math.min(600, (pointer.x - windAnchor.x) * 6));
      }
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (actions & ACTION_CLEAR && screen === SCREEN_PLAY) {
      clearPlayerParts(yard);
      announce('Cleared your parts.');
    }
    if (actions & ACTION_RESET && screen !== SCREEN_TITLE) {
      resetYard(yard);
      screen = SCREEN_PLAY;
      announce('Yard reset.');
    }
    if (actions & ACTION_TESTBALL && screen === SCREEN_PLAY) {
      if (launchTestBall(yard)) announce('Test ball rolling. Build it a bridge!');
      else announce('The test ball is already rolling.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    const pointer = input.pointer();
    handlePointer(pointer);
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        finishStep(STEP);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw({
      yard, screen, best, tool: input.tool(), pointer, drag,
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Timberfall Yard. Click or press Space to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
