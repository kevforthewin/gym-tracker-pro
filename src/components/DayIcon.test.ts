import { describe, expect, it } from 'vitest';
import { dayKind } from './DayIcon';

describe('dayKind', () => {
  it.each([
    ['Push', 'push'],
    ['Push A', 'push'],
    ['Pull', 'pull'],
    ['Rücken', 'pull'],
    ['Legs', 'lower'],
    ['Beine', 'lower'],
    ['Upper A', 'upper'],
    ['Lower B', 'lower'],
    ['Oberkörper', 'upper'],
    ['Ganzkörper A', 'full'],
    ['Full Body', 'full'],
    ['Arme', 'arms'],
    ['Brust', 'push'],
    [undefined, 'free'],
    ['Montag', 'free'],
  ])('%s → %s', (n, k) => expect(dayKind(n)).toBe(k));
});
