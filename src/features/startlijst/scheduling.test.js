import { describe, expect, it } from 'vitest';
import { blockMatchesClass, calculateSchedule, normalizeSchedule, validateSchedule } from './scheduling';
const entry = (id, klasse = 'WE2') => ({ id, type: 'entry', klasse, ruiter: `Ruiter ${id}`, paard: `Paard ${id}`, startnummer: id });
const walk = (id, extra = {}) => ({ id, type: 'walk', duration: 10, classes: ['WE2'], components: ['trail'], ...extra });
const config = { scheduleVersion: 2, dressuurStart: '09:00', trailStart: '10:00', speedStart: '11:00', dressuurInterval: 7, trailInterval: 6, speedInterval: 3 };
const times = (rows, extra = {}) => calculateSchedule(rows, { ...config, ...extra }).times;

describe('independent scheduling', () => {
  it('uses 7, 6 and 3 minute intervals independently, including longer trail intervals', () => {
    expect(times([entry('a'), entry('b')]).b).toMatchObject({ dressuur: '09:07', trail: '10:06', speed: '11:03' });
    expect(times([entry('a'), entry('b')], { trailInterval: 12 }).b.trail).toBe('10:12');
  });
  it('excludes missing components at competition and class level without consuming slots', () => {
    const rows = [entry('a', 'WE0'), entry('b', 'WE1'), entry('c'), entry('d')];
    expect(times(rows).a.speed).toBe('');
    expect(times(rows).b.speed).toBe('');
    expect(times(rows).c.speed).toBe('11:00');
    expect(times(rows).d.speed).toBe('11:03');
    expect(times(rows, { enabledComponents: ['dressuur', 'trail'] }).c.speed).toBe('');
    const t = times(rows, { classComponents: { WE0: ['trail'] } });
    expect(t.a.dressuur).toBe(''); expect(t.b.dressuur).toBe('09:00');
  });
  it('supports multiple walks and multi-class labels while dressage continues', () => {
    const rows = [entry('a'), walk('x'), entry('b'), walk('y', { duration: 5, classes: ['WE2', 'WE3'], components: ['trail', 'speed'] }), entry('c', 'WE3')];
    const t = times(rows);
    expect(t.x).toMatchObject({ dressuur: '', trail: '10:06', trailEnd: '10:16', speed: '' });
    expect(t.y).toMatchObject({ dressuur: '', trail: '10:22', trailEnd: '10:27', speed: '11:06', speedEnd: '11:11' });
    expect(t.c).toMatchObject({ dressuur: '09:14', trail: '10:27', speed: '11:11' });
    expect(rows.filter(r => r.type === 'entry').map(r => r.startnummer)).toEqual(['a', 'b', 'c']);
    expect(blockMatchesClass(rows[3], 'we3')).toBe(true);
    expect(blockMatchesClass(rows[1], 'WE0')).toBe(false);
  });
  it('preserves all-component legacy pauses and supports a single-component pause', () => {
    const rows = [entry('a'), { id: 'p', type: 'break', duration: 15 }, entry('b')];
    expect(times(rows).b).toMatchObject({ dressuur: '09:22', trail: '10:21', speed: '11:18' });
    rows[1].components = ['dressuur'];
    expect(times(rows).b).toMatchObject({ dressuur: '09:22', trail: '10:06', speed: '11:03' });
  });
  it('recalculates after moving, editing, removing blocks and adding/removing participants', () => {
    const a = entry('a'), b = entry('b'), x = walk('x');
    expect(times([a, x, b]).b.trail).toBe('10:16');
    expect(times([x, a, b]).a.trail).toBe('10:10');
    expect(times([a, { ...x, duration: 20 }, b]).b.trail).toBe('10:26');
    expect(times([a, b]).b.trail).toBe('10:06');
    expect(times([x, b]).b.trail).toBe('10:10');
    expect(times([a, x, entry('c'), b]).b.trail).toBe('10:22');
  });
  it('applies class overrides independently, only once when a class returns after sorting', () => {
    const rows = [entry('a'), entry('b', 'WE3'), entry('c')];
    const t = times(rows, { klasseStartTimes: { WE3: { dressuur: '12:00', trail: '13:00', speed: '14:00' } } });
    expect(t.b).toMatchObject({ dressuur: '12:00', trail: '13:00', speed: '14:00' });
    expect(t.c).toMatchObject({ dressuur: '12:07', trail: '13:06', speed: '14:03' });
  });
  it('normalizes old intervals, offsets, blank starts and aliases without mutating config', () => {
    const old = { interval: 7, trailOmbouwtijd: 4, dressuurStart: '09:00', trailStart: '13:00' };
    expect(normalizeSchedule(old)).toMatchObject({ dressuurInterval: 7, trailInterval: 11, speedInterval: 11, speedStart: '' });
    expect(old).not.toHaveProperty('trailInterval');
    expect(times([entry('a'), entry('b')], { ...old, dressuurInterval: undefined, trailInterval: undefined, speedStart: '' }).b).toMatchObject({ dressuur: '09:07', trail: '13:11', speed: '' });
    expect(normalizeSchedule({ dressuurStart: '09:00', trailOffset: 120 }).trailStart).toBe('11:00');
    expect(times([entry('a', '0')], { dressuurStart: '', klasseStartTimes: { WE0: { dressuur: '12:00' } } }).a.dressuur).toBe('12:00');
  });
  it('warns for overlapping components of the same combination and backward class starts', () => {
    const rows = [entry('a'), { ...entry('b', 'WE3'), ruiter: 'Ruiter a', paard: 'Paard a' }];
    const result = calculateSchedule(rows, { ...config, trailStart: '09:03', klasseStartTimes: { WE3: { dressuur: '09:00' } } });
    expect(result.warnings.some(w => w.includes('Overlap voor Ruiter a / Paard a'))).toBe(true);
    expect(result.warnings.some(w => w.includes('begint vóór'))).toBe(true);
    expect(calculateSchedule([entry('a')], config).warnings).toEqual([]);
  });
  it('rejects invalid intervals, durations, empty component and class selections', () => {
    expect(() => validateSchedule([], { ...config, speedInterval: 0 })).toThrow('Speedtrail');
    expect(() => validateSchedule([walk('x', { duration: -1 })], config)).toThrow('duur');
    expect(() => validateSchedule([walk('x', { components: [] })], config)).toThrow('wedstrijdonderdeel');
    expect(() => validateSchedule([walk('x', { classes: [] })], config)).toThrow('klasse');
  });
});

it('keeps walks before explicit class starts visible and shifts those starts', () => {
  const rows = [walk('x'), entry('a')];
  const t = times(rows, { trailStart: '', klasseStartTimes: { WE2: { trail: '13:00' } } });
  expect(t.x).toMatchObject({ trail: '13:00', trailEnd: '13:10' });
  expect(t.a.trail).toBe('13:10');
});

it('leaves legacy class resets and untimed leading pauses unchanged', () => {
  const raw = { interval: 7, klasseStartTimes: { WE2: { dressuur: '09:00' }, WE3: { dressuur: '11:00' } } };
  const result = calculateSchedule([{ id: 'p', type: 'break', duration: 10 }, entry('a'), entry('b', 'WE3'), entry('c')], raw).times;
  expect(result.p.dressuur).toBe('');
  expect(result.a.dressuur).toBe('09:00');
  expect(result.b.dressuur).toBe('11:00');
  expect(result.c.dressuur).toBe('09:00');
});

it('does not reserve Speedtrail for a walk aimed only at WE0', () => {
  const result = times([entry('a', 'WE0'), walk('x', { classes: ['WE0'], components: ['trail', 'speed'] }), entry('b')]);
  expect(result.x.speed).toBe('');
  expect(result.b.speed).toBe('11:00');
});
