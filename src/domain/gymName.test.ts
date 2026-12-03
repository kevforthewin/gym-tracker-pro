import { describe, expect, it } from 'vitest';
import { shortGymName } from './gymName';

describe('shortGymName', () => {
  it('lässt kurze Namen, streicht die Stadt', () => {
    expect(shortGymName({ name: 'IRON & Soul' })).toBe('IRON & Soul');
    expect(shortGymName({ name: 'Iron&Soul Köln', city: 'Köln' })).toBe('Iron&Soul');
    expect(shortGymName({ name: 'McFit Köln-Ehrenfeld', city: 'Köln', chain: 'McFit' })).toBe('McFit Ehrenfeld');
  });
  it('kürzt lange Kettennamen', () => {
    expect(shortGymName({ name: 'all inclusive Fitness Köln Agnesviertel', chain: 'all inclusive Fitness', city: 'Köln' })).toBe('all inclusive Agnesviertel');
    expect(shortGymName({ name: 'EVO Fitness Belgisches Viertel', chain: 'EVO Fitness', city: 'Köln' })).toBe('EVO Belgisches Viertel');
  });
});
