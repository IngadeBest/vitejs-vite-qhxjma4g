import { normalizeClass } from '../../rules/weh/classes';
export const startlijstScope = (klasse, rubriek) => JSON.stringify([klasse || '', rubriek || '']);

export function configForScope(config, scope) {
  const scoped = config?.startlijstScopes?.[scope];
  if (!scoped) return config || {};
  const merged = { ...config, ...scoped };
  // Old filter-specific intervals take precedence over newer global settings.
  if (scoped.interval != null && scoped.dressuurInterval == null) merged.dressuurInterval = Number(scoped.interval);
  if ((scoped.interval != null || scoped.trailOmbouwtijd != null) && scoped.trailInterval == null) {
    merged.trailInterval = Number(scoped.interval ?? config.interval ?? 6) + Number(scoped.trailOmbouwtijd ?? config.trailOmbouwtijd ?? 0);
  }
  if (scoped.trailStart == null && scoped.stijltrailStart != null) merged.trailStart = scoped.stijltrailStart;
  return merged;
}

export function sortStartlijst(entries, config = {}) {
  const order = new Map((config.rowOrder || []).map((row, index) => [String(row.id), index]));
  return [...entries].sort((a, b) => {
    const rank = (row) => order.has(String(row.id)) ? order.get(String(row.id)) : (row.volgorde ?? Infinity);
    return rank(a) - rank(b) || String(a.klasse || '').localeCompare(String(b.klasse || '')) ||
      String(a.created_at || '').localeCompare(String(b.created_at || '')) || String(a.id).localeCompare(String(b.id));
  });
}

export async function saveStartlijst(client, wedstrijdId, rows, config, scope) {
  const { data, error } = await client.rpc('save_startlijst', {
    p_wedstrijd_id: wedstrijdId,
    p_rows: rows,
    p_config: config,
    p_scope: scope,
  });
  if (error) throw error;
  if (!Array.isArray(data) || data.length !== rows.length) {
    throw new Error('Opslaan kon niet worden bevestigd. Laad de startlijst opnieuw.');
  }
  if (config.dressuurInterval !== undefined) {
    // Older RPCs silently discard unknown configuration fields. Read back before
    // reporting success, also catching a missing scheduling migration.
    const { data: competition, error: readError } = await client.from('wedstrijden')
      .select('startlijst_config').eq('id', wedstrijdId).maybeSingle();
    if (readError) throw readError;
    const stored = configForScope(competition?.startlijst_config, scope);
    const stable = value => JSON.stringify(value, function (_key, item) {
      return item && typeof item === 'object' && !Array.isArray(item)
        ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item;
    });
    const settingsMatch = Object.keys(config).every(key => stable(stored[key]) === stable(config[key]));
    const requestedBlocks = rows.filter(row => row.type !== 'entry');
    const blocksMatch = Array.isArray(stored.pauses) && stored.pauses.length === requestedBlocks.length && requestedBlocks.every(row => {
      const block = Array.isArray(stored.pauses) && stored.pauses.find(pause => pause.id === row.id);
      return block && block.position === rows.indexOf(row) && ['type', 'label', 'duration', 'components', 'classes', 'startMode', 'fixedStart'].every(key =>
        row[key] === undefined || (key === 'duration' ? Number(block[key]) === Number(row[key])
          : stable(block[key] ?? (key === 'type' ? 'break' : undefined)) === stable(row[key])));
    });
    const orderMatches = stable(stored.rowOrder) === stable(data.map(row => ({id: String(row.id), type: row.type})));
    if (!settingsMatch || !blocksMatch || !orderMatches) {
      throw new Error('De nieuwe planning is niet volledig opgeslagen. Controleer of de startlijstmigratie is uitgevoerd en laad de lijst opnieuw.');
    }
  }
  return data.map(row => row.type === 'entry'
    ? { ...row, startnummer: formatStartnummer(row.startnummer) } : row);
}
export function formatStartnummer(value) {
  if (value == null || value === '') return '';
  const text = String(value).trim();
  return /^\d+$/.test(text) ? text.padStart(3, '0') : text;
}

export function matchesStartlijstClass(entry, klasse) {
  if (!klasse) return true;
  const selected = normalizeClass(klasse);
  return selected ? normalizeClass(entry.klasse) === selected
    : String(entry.klasse || '').trim().toLowerCase() === String(klasse).trim().toLowerCase();
}
