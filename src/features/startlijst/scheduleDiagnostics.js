import { normalizeClass } from '../../rules/weh/classes';

const clock = value => `${String(Math.floor(value / 60) % 24).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
const klass = row => normalizeClass(row.klasse) || row.klasse || 'Onbekende klasse';
const sameCombination = (a, b) => a === b || (a.id != null && a.id === b.id) ||
  (a.ruiter && a.paard && a.ruiter.trim().toLowerCase() === b.ruiter?.trim().toLowerCase() && a.paard.trim().toLowerCase() === b.paard?.trim().toLowerCase());
const slotText = slot => `${slot.row.ruiter || 'Deelnemer'} / ${slot.row.paard || 'paard'}${slot.row.startnummer != null && slot.row.startnummer !== '' ? ` (startnummer ${slot.row.startnummer})` : ''}: ${slot.label} ${clock(slot.start)}–${clock(slot.end)}`;

// Diagnostics consume the finished schedule; they never move a slot or change settings.
export function scheduleDiagnostics(slots, classStarts, warnings = [], information = [], reservations = []) {
  const groups = new Map();
  for (const event of classStarts) {
    const actual = slots.slice(event.before).find(s => (s.row === event.row || (event.row.id != null && s.row.id === event.row.id)) && s.key === event.key);
    if (!actual) continue;
    const prior = slots.slice(0, event.before).filter(s => s.key === event.key);
    let earliest = Math.max(event.earliest ?? 0, ...prior.map(s => s.end));
    if (actual.start >= earliest) continue; // An automatic correction already solved this conflict.
    // A suggested start must also leave room for fixed/automatic planning blocks.
    for (let n = 0; n <= reservations.length; n++) {
      const next = reservations.filter(b => b.key === event.key && earliest < b.end && b.start < earliest + actual.end - actual.start)
        .reduce((end, b) => Math.max(end, b.end), earliest);
      if (next === earliest) break;
      earliest = next;
    }
    const classes = [...new Set([event.row.klasse, ...prior.filter(s => s.end > actual.start).map(s => s.row.klasse)])];
    const key = klass(event.row);
    if (!groups.has(key)) groups.set(key, { id: `class-${key}`, type: 'class-start', klasse: event.row.klasse, details: [], classes: new Set(), corrections: [] });
    const group = groups.get(key);
    classes.forEach(c => group.classes.add(c));
    group.details.push({ ...event, earliest, actual, prior });
    const value = earliest - event.pending;
    if (value >= 0 && value < 1440) group.corrections.push({ klasse: event.row.klasse, component: event.key, value: clock(value) });
  }
  const conflicts = [...new Set(warnings)].map((message, i) => ({ id: `planning-${i}`, type: 'planning', message }));
  for (const group of groups.values()) {
    const details = [...new Set(group.details.map(d => `${d.actual.label}: ingesteld ${clock(d.requested)}, eerst mogelijke start ${clock(d.earliest)}`))];
    group.message = `Klasse ${group.klasse} begint vóór het einde van het vorige blok. ${details.join('; ')}. Betrokken klassen: ${[...group.classes].join(', ')}.`;
    // Multiple legacy resets of one class cannot safely be fixed with one shared time field.
    if (group.details.some(d => classStarts.filter(e => klass(e.row) === klass(d.row) && e.key === d.key).length > 1)) group.corrections = [];
    conflicts.push(group);
  }
  for (let i = 0; i < slots.length; i++) for (let j = i + 1; j < slots.length; j++) {
    const a = slots[i], b = slots[j];
    if (!(a.start < b.end && b.start < a.end) || !(sameCombination(a.row, b.row) || a.key === b.key)) continue;
    // The class warning already explains collisions on this component between these classes.
    const covered = a.key === b.key && [...groups.values()].some(g => g.details.some(d =>
      d.key === a.key && klass(b.row) === klass(d.row) && j >= d.before && d.prior.includes(a)));
    if (covered) continue;
    conflicts.push({ id: `overlap-${i}-${j}`, type: 'overlap', message: `Overlap voor ${slotText(a)} en ${slotText(b)}.`, slots: [a, b] });
  }
  return { conflicts, warnings: conflicts.map(c => c.message), information: [...new Set(information)] };
}
