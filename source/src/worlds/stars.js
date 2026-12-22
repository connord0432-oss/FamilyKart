import { wrapT } from './parts.js';

function forwardSpanContains(prevT, curT, threshold) {
  const p = wrapT(prevT);
  const c = wrapT(curT);
  const thr = wrapT(threshold);
  if (p <= c) return thr >= p && thr <= c;
  return thr >= p || thr <= c;
}

/**
 * Evaluate the three star gates sequence for one racer per physics tick.
 * - Low normal hops count (airY <= 2.4); high overhead bypass does not.
 * - No activation during cannon, fall, rescue, or reverse travel.
 * - Each gate is non-consuming; reward fires once per racer per lap (+14 u/s for 0.8s).
 * - First completion each lap adds one shared scenery layer on `track.lanternLayersLit`.
 */
export function stepLanternRun(racer, prevT, track, events, applyBoostFn) {
  const gates = track?.lanternGates;
  if (!Array.isArray(gates) || gates.length < 3) return;
  if (racer.cannon || racer.falling || racer.respawnTimer > 0 || racer.finished) return;
  if (racer.speed <= 0 || Math.abs(racer.heading || 0) > 1.25) return;

  // Reset attempt if lap advanced
  if (racer.lanternLap !== racer.lap) {
    racer.lanternLap = racer.lap;
    racer.lanternStep = 0;
    racer.lanternDoneThisLap = false;
  }
  if (racer.lanternDoneThisLap) return;

  const airY = racer.airY || 0;
  if (airY > 2.4 || airY < -0.5) return;

  for (let i = 0; i < gates.length; i++) {
    const g = gates[i];
    if (!g) continue;
    if (!forwardSpanContains(prevT, racer.t, g.t)) continue;

    // Swept linear check prevents missing gates at 200cc speed
    const halfW = g.halfW ?? 3.0;
    if (Math.abs(racer.lat - g.lat) <= halfW) {
      if (i === 0) {
        racer.lanternStep = 1;
        events?.push({ type: 'lantern_gate', racer, step: 1, gateIndex: 0 });
      } else if (i === 1 && racer.lanternStep === 1) {
        racer.lanternStep = 2;
        events?.push({ type: 'lantern_gate', racer, step: 2, gateIndex: 1 });
      } else if (i === 2 && racer.lanternStep === 2) {
        racer.lanternStep = 3;
        racer.lanternDoneThisLap = true;
        // Track shared landmark lighting layer (max 3 layers across the race!)
        const lapIdx = Math.max(1, Math.min(3, racer.lap || 1));
        let addedLayer = false;
        if (typeof track.lanternLapLayers === 'object' && track.lanternLapLayers) {
          if (!track.lanternLapLayers[lapIdx]) {
            track.lanternLapLayers[lapIdx] = true;
            track.lanternLayersLit = Math.min(3, (track.lanternLayersLit || 0) + 1);
            addedLayer = true;
          }
        }
        if (typeof track.setLanternVisuals === 'function') {
          track.setLanternVisuals(track.lanternLayersLit || 0);
        }
        applyBoostFn?.(racer, 0.8, 14.0, 2, false);
        events?.push({
          type: 'lantern_complete',
          racer,
          step: 3,
          lap: racer.lap,
          addedLayer,
          layersLit: track.lanternLayersLit || 1,
        });
      } else if (i > (racer.lanternStep || 0)) {
        // Missed a gate -> end current attempt quietly
        racer.lanternStep = 0;
      }
    }
  }
}
