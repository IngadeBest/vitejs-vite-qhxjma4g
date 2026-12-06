import React from 'react';
import { COMPONENTS, blockTitle } from './scheduling';

export default function PlanningBlockEditor({ row, classes, position, total, onChange, onMove }) {
  const selected = row.components ?? (row.type === 'walk' ? ['trail', 'speed'] : COMPONENTS.map(c => c.key));
  const toggle = (values, value, checked) => checked ? [...values, value] : values.filter(v => v !== value);
  return <fieldset className="sl-block-options" aria-label={`${blockTitle(row)} instellingen`}>
    <legend>{blockTitle(row)}</legend>
    <div>{COMPONENTS.map(c => <label key={c.key}>
      <input type="checkbox" checked={selected.includes(c.key)} onChange={e => onChange({ components: toggle(selected, c.key, e.target.checked) })} /> {c.label}
    </label>)}</div>
    <div>Klassen {row.type === 'break' && <small>(geen selectie = alle)</small>}
      {classes.map(klasse => <label key={klasse}>
        <input type="checkbox" checked={(row.classes || []).includes(klasse)} onChange={e => onChange({ classes: toggle(row.classes || [], klasse, e.target.checked) })} /> {klasse}
      </label>)}
    </div>
    <label>Positie <input aria-label={`${blockTitle(row)} positie`} type="number" min="1" max={total} value={position + 1} onChange={e => onMove(Math.max(0, Math.min(total - 1, Number(e.target.value) - 1)))} /></label>
  </fieldset>;
}
