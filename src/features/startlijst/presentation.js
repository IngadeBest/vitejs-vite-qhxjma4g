import { COMPONENTS, blockTitle, blockLabel } from './scheduling';

// Presentation only: consume the complete schedule's times, never recalculate after filtering.
export function planningNotice(row, times = {}) {
  const groups = new Map();
  for (const {key, label} of COMPONENTS) {
    if (!times[key]) continue;
    const window = `${times[key]} – ${times[`${key}End`] || '—'}`;
    groups.set(window, [...(groups.get(window) || []), label]);
  }
  const windows = [...groups].map(([window, labels]) => groups.size > 1 ? `${labels.join(' / ')}: ${window}` : window).join(' · ') || 'tijd nog niet ingesteld';
  const classes = row.classes?.length ? row.classes.join(', ') : 'alle klassen';
  const description = blockLabel(row) ? ` — ${blockLabel(row)}` : '';
  return `${blockTitle(row)}: ${windows} (${classes})${description}`;
}
export function walkNotices(rows, times) {
  return rows.filter(row => row.type === 'walk').map(row => ({id:row.id,text:planningNotice(row,times[row.id])}));
}
export const VISUAL_COLUMNS = ['Startnummer','Klasse','Ruiter','Paard','Dressuur','Stijltrail','Speedtrail'];
export function wrapNotice(text, limit = 110) {
  const lines=[]; let line='';
  for(const word of text.split(/\s+/)) {
    if(line && (line+' '+word).length > limit){lines.push(line);line='';}
    line += (line?' ':'')+word;
  }
  if(line)lines.push(line);
  return lines;
}

export function dutchDate(value) {
  if (!value) return '';
  const iso = String(value).match(/^(\d{4})-(\d{2})-(\d{2})(?:T|$)/);
  if (iso) return `${iso[3]}-${iso[2]}-${iso[1]}`;
  // Preserve already formatted dates; do not guess ambiguous date strings.
  if (!(value instanceof Date)) return String(value);
  return value.toLocaleDateString('nl-NL', { timeZone: 'Europe/Amsterdam', day: '2-digit', month: '2-digit', year: 'numeric' });
}
export const dutchTimestamp = (value = new Date()) => value.toLocaleString('nl-NL', {
  timeZone: 'Europe/Amsterdam', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
});
