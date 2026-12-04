import { describe, expect, it } from 'vitest';
import { isFront, joints, LEN, lerpPose } from './movement';
import { frontJoints, lerpFront } from './movementFront';
import { ALL_MOVEMENTS, movementViewsFor, NO_ANIMATION_YET } from './exerciseLibrary';
import { CATALOG_EXERCISES } from '../catalog/catalog';

const dist = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe('Animationen', () => {
  it('Gliedmaßen behalten ihre Länge über die ganze Bewegung (auch mit berechneten Gelenken)', () => {
    for (const m of ALL_MOVEMENTS)
      for (const k of [0, 0.25, 0.5, 0.75, 1]) {
        if (isFront(m)) {
          const j = frontJoints(lerpFront(m.start, m.end, k), m.seated);
          expect(dist(j.shoulder, j.elbow), m.id).toBeCloseTo(30, 0);
          continue;
        }
        const j = joints(lerpPose(m.start, m.end, k));
        expect(dist(j.shoulder, j.elbow), m.id).toBeCloseTo(LEN.upperArm, 0);
        expect(dist(j.pelvis, j.knee), m.id).toBeCloseTo(LEN.thigh, 0);
        expect(dist(j.knee, j.ankle), m.id).toBeCloseTo(LEN.shin, 0);
      }
  });
  it('Latzug: Hand bewegt sich gerade nach unten, Ellenbogen bleibt unter der Hand', () => {
    const m = ALL_MOVEMENTS.find((x) => x.id === 'pulldown')!;
    if (isFront(m)) throw new Error('erwartet Seitenansicht');
    const mid = joints(lerpPose(m.start, m.end, 0.5));
    expect(mid.elbow[1]).toBeGreaterThan(mid.hand[1]);
  });
  it('ordnet Übungen zu – auch eigene über den Namen', () => {
    expect(movementViewsFor({ id: 'lat-pulldown', name: 'Latzug' }).map((m) => m.id)).toEqual(['pulldown-back', 'pulldown']);
    expect(movementViewsFor({ id: 'chest-press', name: 'Brustpresse' }).map((m) => m.id)).toEqual(['press']);
    expect(movementViewsFor({ id: 'x', name: 'Kabel-Seitheben (links)' })[0]?.id).toBe('cable-lateral-raise');
    expect(movementViewsFor({ id: 'x', name: 'Beinbeuger kniend (rechts)' })[0]?.id).toBe('leg-curl-lying');
    expect(movementViewsFor({ id: 'x', name: 'SZ-Curls' })[0]?.id).toBe('ez-curl'); // SZ-Stange statt Kurzhanteln;
    expect(movementViewsFor({ id: 'rotary-torso', name: 'Rotationsmaschine' }).map((m) => m.id)).toEqual(['rotary-torso']);
  });
  it('alle Übungen im Katalog haben eine Animation (auch Cardio)', () => {
    const without = CATALOG_EXERCISES.filter((e) => movementViewsFor(e).length === 0).map((e) => e.id);
    expect(without.filter((id) => !NO_ANIMATION_YET.has(id))).toEqual([]);
    // Liste aktuell halten: wer eine Animation bekommt, fliegt raus
    expect([...NO_ANIMATION_YET].filter((id) => !without.includes(id))).toEqual([]);
  });
  it('Hände bleiben an festen Griffen (Klimmzug, Dips, Beinheben) an derselben Stelle', () => {
    for (const id of ['pullup', 'dips', 'leg-raise']) {
      const m = ALL_MOVEMENTS.find((x) => x.id === id)!;
      if (isFront(m)) throw new Error('erwartet Seitenansicht');
      const a = joints(lerpPose(m.start, m.end, 0)).hand;
      const b = joints(lerpPose(m.start, m.end, 1)).hand;
      expect(Math.hypot(a[0] - b[0], a[1] - b[1]), id).toBeLessThan(1.5);
    }
  });
  it('Kreuzheben: Start mit Hüfte über den Knien, Stange über dem Mittelfuß', () => {
    const m = ALL_MOVEMENTS.find((x) => x.id === 'deadlift')!;
    if (isFront(m)) throw new Error('erwartet Seitenansicht');
    const j = joints(m.start);
    expect(j.pelvis[1]).toBeLessThan(j.knee[1]);
    expect(Math.abs(j.hand[0] - j.ankle[0])).toBeLessThan(14);
  });
});
