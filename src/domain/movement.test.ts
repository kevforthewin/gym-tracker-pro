import { describe, expect, it } from 'vitest';
import { joints, LEN, lerpPose, MOVEMENTS, movementFor } from './movement';

const dist = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe('movement', () => {
  it('Armlängen bleiben über die ganze Bewegung gleich (auch mit berechnetem Ellenbogen)', () => {
    for (const m of MOVEMENTS)
      for (const k of [0, 0.25, 0.5, 0.75, 1]) {
        const j = joints(lerpPose(m.start, m.end, k));
        expect(dist(j.shoulder, j.elbow)).toBeCloseTo(LEN.upperArm, 0);
        expect(dist(j.knee, j.ankle)).toBeCloseTo(LEN.shin, 5);
      }
  });
  it('Latzug: Hand bewegt sich gerade nach unten, Ellenbogen bleibt unter der Hand', () => {
    const m = MOVEMENTS.find((x) => x.id === 'pulldown')!;
    const mid = joints(lerpPose(m.start, m.end, 0.5));
    expect(mid.elbow[1]).toBeGreaterThan(mid.hand[1]);
  });
  it('ordnet Übungen zu', () => {
    expect(movementFor({ id: 'lat-pulldown', name: 'Latzug' })?.id).toBe('pulldown-back');
    expect(movementFor({ id: 'cable-lateral-raise', name: 'Kabel-Seitheben (links)' })?.id).toBe('lateral-raise');
    expect(movementFor({ id: 'db-shoulder-press', name: 'Schulterdrücken (Kurzhantel)' })?.id).toBe('shoulder-press');
    expect(movementFor({ id: 'chest-press', name: 'Brustpresse' })?.id).toBe('press');
    expect(movementFor({ id: 'incline-chest-press', name: 'Schrägbankpresse (Maschine)' })).toBeUndefined();
    expect(movementFor({ id: 'leg-curl-seated', name: 'Beinbeuger sitzend' })).toBeUndefined();
    expect(movementFor({ id: 'x', name: 'SZ-Curls' })?.id).toBe('curl');
  });
});

describe('Ansichten', () => {
  it('Latzug gibt es von hinten und von der Seite', async () => {
    const { movementViewsFor } = await import('./movement');
    expect(movementViewsFor({ id: 'lat-pulldown', name: 'Latzug' }).map((m) => m.id)).toEqual(['pulldown-back', 'pulldown']);
    expect(movementViewsFor({ id: 'chest-press', name: 'Brustpresse' })).toHaveLength(1);
  });
});
