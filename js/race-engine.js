import {
  XorWowRandom,
  snapRaceLength,
  raceMeters,
  cupsFor,
  RACE_LENGTH_DEFAULT,
  STRIDE_K,
} from "./logic.js";

export const RUN_STYLES = {
  turtle: { scale: 0.74, cadence: 1.3, bob: 0.03, squash: 0.045, nose: 0.95, shadow: 0.62 },
  rabbit: { scale: 1.0, cadence: 1.15, bob: 0.05, squash: 0.06, nose: 0.88, shadow: 0.55 },
  horse: { scale: 1.02, cadence: 0.82, bob: 0.04, squash: 0.045, nose: 0.92, shadow: 0.7 },
  dog: { scale: 0.86, cadence: 1.0, bob: 0.045, squash: 0.055, nose: 0.95, shadow: 0.66 },
  pig: { scale: 0.84, cadence: 1.15, bob: 0.045, squash: 0.065, nose: 0.95, shadow: 0.62 },
  chicken: { scale: 0.94, cadence: 1.3, bob: 0.045, squash: 0.06, nose: 0.88, shadow: 0.52 },
  giraffe: { scale: 1.3, cadence: 0.78, bob: 0.035, squash: 0.04, nose: 0.9, shadow: 0.62 },
  crocodile: { scale: 0.72, cadence: 1.1, bob: 0.03, squash: 0.04, nose: 0.97, shadow: 0.74 },
  elephant: { scale: 1.06, cadence: 0.9, bob: 0.035, squash: 0.06, nose: 0.92, shadow: 0.6 },
  penguin: { scale: 0.96, cadence: 1.4, bob: 0.035, squash: 0.07, nose: 0.9, shadow: 0.5 },
  panda: { scale: 0.92, cadence: 1.0, bob: 0.04, squash: 0.06, nose: 0.95, shadow: 0.66 },
  parrot: { scale: 0.94, cadence: 1.25, bob: 0.045, squash: 0.055, nose: 0.9, shadow: 0.52 },
};

export function runStyle(artKey) {
  return RUN_STYLES[artKey] || RUN_STYLES.rabbit;
}

export class PauseAwareClock {
  constructor() {
    this.lastNs = 0;
  }
  reset() {
    this.lastNs = 0;
  }
  tick(nowNs, paused) {
    if (paused) {
      this.lastNs = 0;
      return 0;
    }
    const dt = this.lastNs === 0 ? 0 : (nowNs - this.lastNs) / 1e9;
    this.lastNs = nowNs;
    return dt;
  }
}

export class RaceEngine {
  constructor(animals, seed, lengthScale = RACE_LENGTH_DEFAULT) {
    this.lengthScale = snapRaceLength(lengthScale);
    this.meters = raceMeters(this.lengthScale);
    this.rng = new XorWowRandom(seed);
    this.racers = animals.map((animal, i) => {
      const baseSpeed = 0.118 + this.rng.nextFloat() * 0.046;
      const bob0 = this.rng.nextFloat() * 6.28;
      return {
        animal,
        pickNumber: i + 1,
        baseSpeed,
        progress: 0,
        speed: baseSpeed,
        burstRemain: 0,
        stumbleRemain: 0,
        bobPhase: bob0,
        finishedAt: null,
        finishOrder: Number.POSITIVE_INFINITY,
        stride: bob0 / 6.28,
        rest: 0,
        cadence: 0,
      };
    });
    this.elapsed = 0;
    this.finishedCount = 0;
    this.nextOrder = 0;
  }

  get allFinished() {
    return this.finishedCount >= this.racers.length;
  }

  step(dt) {
    if (this.allFinished) return;
    const clampedDt = Math.min(0.05, Math.max(0.008, dt));
    this.elapsed += clampedDt;
    const t = this.elapsed;
    const rng = this.rng;
    const lengthScale = this.lengthScale;

    for (const r of this.racers) {
      if (r.finishedAt != null) {
        r.bobPhase += clampedDt * 3;
        const since = t - r.finishedAt;
        const k = Math.min(1, Math.max(0, 1 - since / 0.7));
        r.stride += r.cadence * k * clampedDt;
        r.rest = Math.min(1, Math.max(0, since / 0.7));
        continue;
      }
      r.burstRemain = Math.max(0, r.burstRemain - clampedDt);
      r.stumbleRemain = Math.max(0, r.stumbleRemain - clampedDt);

      if (r.burstRemain <= 0 && r.stumbleRemain <= 0) {
        const roll = rng.nextFloat();
        if (roll < 0.55 * clampedDt) r.burstRemain = 0.28 + rng.nextFloat() * 0.5;
        else if (roll < 0.95 * clampedDt) r.stumbleRemain = 0.16 + rng.nextFloat() * 0.28;
      }

      let target;
      if (r.stumbleRemain > 0) target = r.baseSpeed * (0.08 + rng.nextFloat() * 0.1);
      else if (r.burstRemain > 0) target = r.baseSpeed * (1.75 + rng.nextFloat() * 0.55);
      else target = r.baseSpeed * (0.82 + rng.nextFloat() * 0.32);

      const follow = 1 - Math.exp(-clampedDt * 7.5);
      r.speed += (target - r.speed) * follow;

      const earlyT = 5.0 * lengthScale;
      const rushT = 8.4 * lengthScale;
      const endT = 10.0 * lengthScale;
      const delta = (r.speed * clampedDt) / lengthScale;
      if (t < earlyT) {
        const cap = 0.9 * (t / earlyT);
        r.progress = Math.min(cap, r.progress + delta);
      } else {
        r.progress += delta;
      }
      if (t > rushT && r.progress < 1) {
        const remain = Math.max(0.2 * lengthScale, endT - t);
        const need = (1 - r.progress) / remain;
        if (need * lengthScale > r.speed) r.speed = need * lengthScale;
        r.progress += (r.speed * clampedDt) / lengthScale;
      }

      r.bobPhase += clampedDt * (7 + r.speed * 22);
      const style = runStyle(r.animal.artKey);
      let cad = (r.speed / RACE_LENGTH_DEFAULT) * STRIDE_K * style.cadence;
      if (r.stumbleRemain > 0) cad = Math.max(cad, 1.2) * 0.7;
      r.cadence = Math.min(5.6, Math.max(0.9, cad));
      r.stride += r.cadence * clampedDt;

      if (r.progress >= 1) {
        r.progress = 1;
        r.speed = 0;
        r.finishedAt = t;
        r.finishOrder = this.nextOrder++;
        this.finishedCount++;
      }
    }
  }

  ranking(rules, maxCups) {
    const ordered = this.racers.slice().sort((a, b) => {
      const fa = a.finishedAt == null ? Number.POSITIVE_INFINITY : a.finishedAt;
      const fb = b.finishedAt == null ? Number.POSITIVE_INFINITY : b.finishedAt;
      if (fa !== fb) return fa - fb;
      return a.finishOrder - b.finishOrder;
    });
    const total = ordered.length;
    return ordered.map((r, i) => {
      const rank = i + 1;
      return {
        animal: r.animal,
        rank,
        finishSeconds: r.finishedAt == null ? this.elapsed : r.finishedAt,
        cups: cupsFor(rank, total, rules, maxCups),
        pickNumber: r.pickNumber,
      };
    });
  }
}

export function raceDistanceLabel(engine) {
  const lead = engine.racers.reduce((m, r) => Math.max(m, r.progress), 0);
  const left = Math.trunc(Math.min(1, Math.max(0, 1 - lead)) * engine.meters);
  return `領先 剩 ${left}m／${engine.meters}m`;
}
