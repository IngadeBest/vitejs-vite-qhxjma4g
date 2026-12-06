import { getClass, normalizeClass } from '../../rules/weh/classes';

export const COMPONENTS = [{ key: 'dressuur', label: 'Dressuur' }, { key: 'trail', label: 'Stijltrail' }, { key: 'speed', label: 'Speedtrail' }];
export const isPlanningBlock = row => ['break', 'walk'].includes(row.type);
export const blockTitle = row => row.type === 'walk' ? 'Traillopen' : 'Pauze';
export const blockClasses = row => row.classes?.length ? row.classes.join(', ') : 'Alle klassen';
export const blockDescription = row => `${blockTitle(row)}: ${row.label || blockTitle(row)} (${blockClasses(row)})`;
const classKey = value => normalizeClass(value) || String(value || '').trim().toLowerCase();
const classSettings = (settings, klasse) => Object.entries(settings || {}).find(([key]) => classKey(key) === classKey(klasse))?.[1] || {};
const minutes = value => /^([01]\d|2[0-3]):[0-5]\d$/.test(value || '') ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3)) : null;
const clock = value => value == null ? '' : `${String(Math.floor(value / 60) % 24).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;

// Read-through migration: never rewrite a published list merely by opening it.
const canonicalClasses = values => Object.fromEntries(Object.entries(values || {}).map(([key, value]) => {
  const klass = getClass(key);
  return [klass ? (klass.code === 'we0' ? 'WE0' : klass.naam) : key, value];
}));
export function normalizeSchedule(config = {}) {
  const interval = Number(config.interval ?? 6);
  const oldTrailInterval = interval + Number(config.trailOmbouwtijd ?? 0);
  let trailStart = config.trailStart ?? config.stijltrailStart ?? '';
  if (!trailStart && config.trailOffset != null && minutes(config.dressuurStart) != null) trailStart = clock(minutes(config.dressuurStart) + Number(config.trailOffset));
  return {
    ...config,
    dressuurStart: config.dressuurStart ?? '', trailStart,
    speedStart: config.speedStart ?? '',
    dressuurInterval: Number(config.dressuurInterval ?? interval),
    trailInterval: Number(config.trailInterval ?? oldTrailInterval),
    speedInterval: Number(config.speedInterval ?? oldTrailInterval),
    enabledComponents: config.enabledComponents ?? ['dressuur', 'trail', 'speed'],
    klasseStartTimes: canonicalClasses(config.klasseStartTimes),
    classComponents: canonicalClasses(config.classComponents),
  };
}
export function entryComponents(row, config) {
  const allowed = getClass(row.klasse)?.requiredComponents;
  const selected = classSettings(config.classComponents, row.klasse);
  return COMPONENTS.filter(({ key, label }) => config.enabledComponents.includes(key) &&
    (!allowed || allowed.includes(label)) && (!Array.isArray(selected) || selected.includes(key))).map(c => c.key);
}
export function blockMatchesClass(row, klasse) {
  return !klasse || !row.classes?.length || row.classes.some(c => classKey(c) === classKey(klasse));
}
export function calculateSchedule(rows, rawConfig) {
  const config = normalizeSchedule(rawConfig);
  const times = {}, warnings = [], slots = [];
  const current = Object.fromEntries(COMPONENTS.map(({ key }) => [key, minutes(config[`${key}Start`])]));
  const pending = Object.fromEntries(COMPONENTS.map(({ key }) => [key, 0]));
  const lastClass = {};
  const seen = Object.fromEntries(COMPONENTS.map(({ key }) => [key, new Set()]));
  const available = new Set(rows.filter(r => !isPlanningBlock(r)).flatMap(r => entryComponents(r, config)));
  rows.forEach((row, index) => {
    const result = { type: row.type };
    times[row.id ?? index] = result;
    for (const { key, label } of COMPONENTS) {
      result[key] = ''; result[`${key}End`] = '';
      if (!config.enabledComponents.includes(key)) continue;
      if (isPlanningBlock(row)) {
        const selected = row.components ?? (row.type === 'walk' ? ['trail', 'speed'] : COMPONENTS.map(c => c.key));
        if (!selected.includes(key) || !available.has(key) || (row.classes?.length && !row.classes.some(klasse => entryComponents({ klasse }, config).includes(key)))) continue;
        const duration = Number(row.duration ?? config.pauzeMinuten ?? 15);
        // A leading block can use the next applicable class start as its anchor.
        if (current[key] == null && (row.type === 'walk' || row.components)) {
          const next = rows.slice(index + 1).find(r => !isPlanningBlock(r) && entryComponents(r, config).includes(key));
          if (next) current[key] = minutes(classSettings(config.klasseStartTimes, next.klasse)[key]);
        }
        if (row.type === 'walk' || row.components) pending[key] += Math.max(0, duration);
        if (current[key] != null) {
          result[key] = clock(current[key]);
          current[key] += Math.max(0, duration);
          result[`${key}End`] = clock(current[key]);
        }
        continue;
      }
      if (!entryComponents(row, config).includes(key)) continue;
      const klass = classKey(row.klasse);
      if (!seen[key].has(klass) || (!config.scheduleVersion && lastClass[key] !== klass)) {
        const override = minutes(classSettings(config.klasseStartTimes, row.klasse)[key]);
        // Preserve the existing leading-pause behavior for legacy lists.
        const leadingLegacyPause = !seen[key].size && index > 0 && current[key] != null && !config.scheduleVersion && !pending[key];
        if (override != null && !leadingLegacyPause) {
          if (current[key] != null && seen[key].size && override + pending[key] < current[key]) warnings.push(`${label}: klasse ${row.klasse} begint vóór het einde van het vorige blok.`);
          current[key] = override + pending[key];
        }
        seen[key].add(klass);
      }
      lastClass[key] = klass;
      pending[key] = 0;
      if (current[key] == null) continue;
      result[key] = clock(current[key]);
      const end = current[key] + Number(config[`${key}Interval`]);
      slots.push({ row, key, label, start: current[key], end });
      current[key] = end;
    }
  });
  for (let i = 0; i < slots.length; i++) for (let j = i + 1; j < slots.length; j++) {
    const a = slots[i], b = slots[j];
    const same = a.row.id === b.row.id || (a.row.ruiter && a.row.paard && a.row.ruiter.trim().toLowerCase() === b.row.ruiter?.trim().toLowerCase() && a.row.paard.trim().toLowerCase() === b.row.paard?.trim().toLowerCase());
    if (same && a.start < b.end && b.start < a.end) warnings.push(`Overlap voor ${a.row.ruiter || 'deelnemer'} / ${a.row.paard || 'paard'}: ${a.label} ${clock(a.start)}–${clock(a.end)} en ${b.label} ${clock(b.start)}–${clock(b.end)}.`);
  }
  return { times, warnings: [...new Set(warnings)] };
}
export function validateSchedule(rows, rawConfig) {
  const config = normalizeSchedule(rawConfig);
  for (const { key, label } of COMPONENTS) {
    if (!Number.isInteger(config[`${key}Interval`]) || config[`${key}Interval`] < 1) throw new Error(`${label}: voer een positief interval in hele minuten in.`);
  }
  for (const row of rows.filter(isPlanningBlock)) {
    if (!Number.isInteger(Number(row.duration)) || Number(row.duration) < 1) throw new Error(`${blockTitle(row)}: voer een positieve duur in hele minuten in.`);
    if (row.components && !row.components.length) throw new Error(`${blockTitle(row)}: selecteer minimaal één wedstrijdonderdeel.`);
    if (row.type === 'walk' && !row.classes?.length) throw new Error('Traillopen: selecteer minimaal één klasse.');
  }
}
