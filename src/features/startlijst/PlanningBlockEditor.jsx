import React, { useId, useState } from 'react';
import { COMPONENTS, blockTitle, walkEndTime } from './scheduling';

export default function PlanningBlockEditor({ row, classes, position, total, onChange, onMove, times = {} }) {
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const selected = row.components ?? (row.type === 'walk' ? ['trail', 'speed'] : COMPONENTS.map(c => c.key));
  const toggle = (values, value, checked) => checked ? [...values, value] : values.filter(v => v !== value);
  const summary = [
    COMPONENTS.some(c => !selected.includes(c.key))
      ? `Onderdelen: ${COMPONENTS.filter(c => selected.includes(c.key)).map(c => c.label).join(', ') || 'geen geselecteerd'}` : '',
    row.classes?.length ? `Klassen: ${row.classes.join(', ')}` : '',
  ].filter(Boolean).join(' · ');
  return <div className="sl-block-settings">
    {row.type === 'walk' && <div className="sl-walk-timing">
      <label>Begintijd
        <select aria-label="Traillopen begintijdmodus" value={row.startMode || 'automatic'} onChange={e => onChange({startMode:e.target.value})}>
          <option value="automatic">Automatisch volgens positie</option>
          <option value="fixed">Vaste begintijd</option>
        </select>
      </label>
      {row.startMode === 'fixed' && <label>Vaste begintijd
        <input aria-label="Traillopen vaste begintijd" type="time" value={row.fixedStart || ''} onChange={e => onChange({fixedStart:e.target.value})}/>
      </label>}
      <div aria-label="Traillopen eindtijd">Eindtijd: {row.startMode === 'fixed' ? (walkEndTime(row) || '—') :
        COMPONENTS.filter(c=>times[`${c.key}End`]).map(c=>`${c.label} ${times[`${c.key}End`]}`).join(' · ') || '—'}</div>
      {row.startMode === 'fixed' && <small>Deze tijd blijft vast bij verslepen. Deelnemers wijken alleen uit bij overlap.</small>}
    </div>}
    <button type="button" className="text-sm font-medium text-blue-700 hover:text-blue-800"
      aria-expanded={expanded} aria-controls={panelId} onClick={() => setExpanded(value => !value)}>
      {expanded ? 'Verberg geavanceerde instellingen' : 'Toon geavanceerde instellingen'}
    </button>
    {summary && <p className="text-xs text-gray-500 sl-block-summary">{summary}</p>}
    <div id={panelId} hidden={!expanded}>
    <fieldset className="sl-block-options" aria-label={`${blockTitle(row)} instellingen`}>
    <legend>{blockTitle(row)}</legend>
    <div>{COMPONENTS.map(c => <label key={c.key}>
      <input type="checkbox" checked={selected.includes(c.key)} onChange={e => onChange({ components: toggle(selected, c.key, e.target.checked) })} /> {c.label}
    </label>)}</div>
    <div>Klassen <small>(geen selectie = alle)</small>
      {classes.map(klasse => <label key={klasse}>
        <input type="checkbox" checked={(row.classes || []).includes(klasse)} onChange={e => onChange({ classes: toggle(row.classes || [], klasse, e.target.checked) })} /> {klasse}
      </label>)}
    </div>
    <label>Positie <input aria-label={`${blockTitle(row)} positie`} type="number" min="1" max={total} value={position + 1} onChange={e => onMove(Math.max(0, Math.min(total - 1, Number(e.target.value) - 1)))} /></label>
  </fieldset>
    </div>
  </div>;
}
