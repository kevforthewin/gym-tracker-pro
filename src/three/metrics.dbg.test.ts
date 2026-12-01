import { readFileSync } from 'node:fs';
import { it } from 'vitest';
import { loadHuman } from './human3d';
import { spec3D } from './library3d';
import { measure } from './metrics';
import { applyP3, sampleP3 } from './rig';
const buf = (f: string) => { const b = readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
it.skipIf(!process.env.IDS)('metrics', async () => {
  const b = await loadHuman(buf('src/assets/human.bin'), buf('src/assets/muscles.bin'));
  const out: string[] = [];
  for (const id of (process.env.IDS ?? '').split(',')) {
    for (const k of [0, 0.5, 1]) {
      applyP3(b, sampleP3(spec3D(id)!.frames, k));
      const m = measure(b);
      out.push(`${id.padEnd(20)} k=${k}  ellb ${m.elbowFlex}  arm↔rumpf ${m.armToTorso}  vorn ${m.armForward}  höhe ${m.armElevation}  UA⟂ ${m.forearmFromVertical}  griff×sch ${m.gripWidthRatio}  hand[s,o,v] ${m.handRel.join(',')}  rumpf ${m.torsoFromVertical}  knie ${m.kneeFlex}  hüfte ${m.hipFlex}`);
    }
  }
  console.log('METRICS\n' + out.join('\n'));
});
