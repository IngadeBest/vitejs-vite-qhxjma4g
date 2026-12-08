import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Startlijst from './Startlijst';

const db = vi.hoisted(() => ({ entries: [], config: {}, rpc: vi.fn() }));
vi.mock('@/features/inschrijven/pages/hooks/useWedstrijden', () => ({ useWedstrijden: () => ({ items: [{ id: 'w', naam: 'Testwedstrijd', datum: '2027-01-09' }], loading: false }) }));
vi.mock('@/features/wedstrijden/context/WedstrijdContext', () => ({ useWedstrijdContext: () => ({ selectedWedstrijdId: 'w' }) }));
vi.mock('@/lib/supabaseClient', () => ({ supabase: {
  rpc: (...args) => db.rpc(...args),
  from: table => {
    const filters = [];
    const query = {
      select: () => query, eq: (key, value) => { filters.push([key, value]); return query; }, or: () => query,
      maybeSingle: async () => ({ data: { startlijst_config: db.config } }),
      then: resolve => Promise.resolve({ data: table === 'inschrijvingen'
        ? db.entries.filter(row => filters.every(([key, value]) => row[key] === value)) : [] }).then(resolve),
    };
    return query;
  },
} }));

let container, root;
async function mount() {
  root = createRoot(container);
  await act(async () => { root.render(<MemoryRouter><Startlijst /></MemoryRouter>); });
}
beforeEach(async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  window.history.replaceState({}, '', '/?wedstrijd_id=w');
  db.config = {};
  db.entries = [
    { id: 'a', ruiter: 'Ruiter A', paard: 'Paard A', klasse: 'WE0', startnummer: 1, wedstrijd_id: 'w', volgorde: 0 },
    { id: 'b', ruiter: 'Ruiter B', paard: 'Paard B', klasse: 'WE4', startnummer: 2, wedstrijd_id: 'w', volgorde: 1 },
  ];
  db.rpc.mockReset();
  db.rpc.mockImplementation(async (_name, { p_rows, p_config, p_scope }) => {
    db.entries = p_rows.filter(r => r.type === 'entry').map((r, i) => ({ ...r, wedstrijd_id: 'w', startnummer: Number(r.startnummer), volgorde: i }));
    const saved = { ...p_config, rowOrder: p_rows.map(r => ({ id: r.id, type: r.type })), pauses: [] };
    db.config = { ...saved, startlijstScopes: { [p_scope]: saved } };
    return { data: p_rows };
  });
  container = document.createElement('div'); document.body.append(container);
});
afterEach(async () => { await act(async () => root?.unmount()); container.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const visibleOrder = () => [...container.querySelectorAll('tbody tr[draggable]')].map(row => row.textContent.includes('Ruiter A') ? 'a' : 'b');

it('opens the list, changes cross-class order, saves and reloads the same order', async () => {
  await mount();
  expect(visibleOrder()).toEqual(['a', 'b']);
  await act(async () => container.querySelector('button[title="Verplaats klasse naar beneden"]').click());
  expect(visibleOrder()).toEqual(['b', 'a']);
  const save = [...container.querySelectorAll('button')].find(button => button.textContent.trim() === 'Opslaan');
  await act(async () => save.click());
  expect(db.rpc).toHaveBeenCalledWith('save_startlijst', expect.objectContaining({ p_wedstrijd_id: 'w' }));
  expect(container.textContent).toContain('deelnemers en instellingen opgeslagen');
  await act(async () => root.unmount());
  await mount();
  expect(visibleOrder()).toEqual(['b', 'a']);
});

it('does not bring cancelled participants back from localStorage on an empty list', async () => {
  db.entries = [];
  localStorage.setItem('startlijst_w', JSON.stringify([{ id: 'a', type: 'entry', ruiter: 'Afgemelde ruiter' }]));
  await mount();
  expect(container.textContent).not.toContain('Afgemelde ruiter');
  expect(visibleOrder()).toEqual([]);
});

it('continues the WE0 row number and times after a pause', async () => {
  db.entries = Array.from({ length: 12 }, (_, i) => ({ id: `r${i}`, ruiter: `Deelnemer ${i + 1}`, klasse: 'WE0', startnummer: i + 1, wedstrijd_id: 'w', volgorde: i }));
  db.config = { interval: 7, klasseStartTimes: { WE0: { dressuur: '13:00', trail: '16:30' } }, pauses: [{ id: 'pause', position: 11, duration: 15 }] };
  await mount();
  const rows = [...container.querySelectorAll('tbody tr[draggable]')];
  const last = rows.find(row => row.textContent.includes('Deelnemer 12'));
  expect(last.querySelector('td').textContent.replace(/⋮/g, '').trim()).toBe('12');
  expect(last.textContent).toContain('14:32');
  expect(last.textContent).toContain('18:02');
  expect(last.textContent).toContain('012');
});

it('loads WE0 aliases and preserves padded numbers after save and reload', async () => {
  db.entries.push({ id: 'c', ruiter: 'Jeugdruiter', paard: 'Pony', klasse: '0', rubriek: 'Jeugd', startnummer: 7, wedstrijd_id: 'w', volgorde: 2 });
  await mount();
  const select = [...container.querySelectorAll('select')].find(el =>
    [...el.options].some(option => option.textContent === 'Alle klassen'));
  await act(async () => { select.value = 'WE0'; select.dispatchEvent(new Event('change', { bubbles: true })); });
  expect(container.textContent).toContain('Ruiter A');
  expect(container.textContent).toContain('Jeugdruiter');
  expect(container.textContent).not.toContain('Ruiter B');
  expect(container.textContent).toContain('001');
  expect(container.textContent).toContain('007');
  const save = [...container.querySelectorAll('button')].find(button => button.textContent.trim() === 'Opslaan');
  await act(async () => save.click());
  await act(async () => root.unmount());
  await mount();
  expect(container.textContent).toContain('001');
  expect(container.textContent).toContain('007');
});

it('shows a failed save without a success notification', async () => {
  await mount();
  db.rpc.mockResolvedValue({ error: { message: 'Geen beheerrechten' } });
  vi.stubGlobal('alert', vi.fn());
  const save = [...container.querySelectorAll('button')].find(button => button.textContent.trim() === 'Opslaan');
  await act(async () => save.click());
  expect(container.textContent).toContain('Geen beheerrechten');
  expect(container.textContent).not.toContain('deelnemers en instellingen opgeslagen');
});

const button = label => [...container.querySelectorAll('button')].find(el => el.textContent.trim() === label);
async function change(input, value) {
  await act(async () => {
    const proto = input.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(input, value);
    input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
}

it('keeps absolute times while searching and filtering classes', async () => {
  db.config = { dressuurStart: '09:00', trailStart: '10:00', speedStart: '11:00', dressuurInterval: 7, trailInterval: 6, speedInterval: 3 };
  await mount();
  const search = [...container.querySelectorAll('input')].find(el => el.placeholder?.includes('ruiter/paard'));
  await change(search, 'Ruiter B');
  const row = container.querySelector('tbody tr[draggable]');
  expect(row.textContent).toContain('09:07');
  expect(row.textContent).toContain('10:06');
  await change(search, '');
  const select = [...container.querySelectorAll('select')].find(el => [...el.options].some(o => o.textContent === 'Alle klassen'));
  await change(select, 'WE4');
  expect(container.querySelector('tbody tr[draggable]').textContent).toContain('09:07');
});

it('creates, moves, edits, saves and reloads walks and independent intervals', async () => {
  db.config = { dressuurStart: '09:00', trailStart: '10:00', speedStart: '11:00' };
  db.rpc.mockImplementation(async (_name, { p_rows, p_config, p_scope }) => {
    const saved = { ...p_config, rowOrder: p_rows.map(r => ({ id: r.id, type: r.type })),
      pauses: p_rows.flatMap((r, position) => r.type !== 'entry' ? [{ ...r, position }] : []) };
    db.config = { ...saved, startlijstScopes: { [p_scope]: saved } };
    return { data: p_rows };
  });
  await mount();
  await change(container.querySelector('[aria-label="Dressuur interval"]'), '7');
  await change(container.querySelector('[aria-label="Stijltrail interval"]'), '6');
  await change(container.querySelector('[aria-label="Speedtrail interval"]'), '3');
  await act(async () => button('Traillopen toevoegen').click());
  const newBlock = [...container.querySelectorAll('tbody tr[draggable]')].at(-1);
  expect(newBlock.querySelector('button[aria-expanded]').getAttribute('aria-expanded')).toBe('false');
  await act(async () => newBlock.querySelector('button[aria-expanded]').click());
  const componentInputs = newBlock.querySelectorAll('fieldset input[type=checkbox]');
  expect([...componentInputs].slice(0, 3).every(input => input.checked)).toBe(true);
  expect([...componentInputs].slice(3).every(input => !input.checked)).toBe(true);
  // Retain this scenario's trail-only pause while testing the new all-component default.
  await act(async () => componentInputs[0].click());
  await change(container.querySelector('tbody [aria-label="Traillopen positie"]'), '2');
  let rows = [...container.querySelectorAll('tbody tr[draggable]')];
  expect(rows[1].textContent).toContain('Traillopen');
  expect(rows[1].textContent).toContain('10:06–10:21');
  expect(rows[2].textContent).toContain('09:07');
  expect(rows[2].textContent).toContain('10:21');
  await act(async () => button('Opslaan').click());
  expect(db.rpc.mock.calls[0][1].p_config).toMatchObject({ dressuurInterval: 7, trailInterval: 6, speedInterval: 3 });
  await act(async () => root.unmount()); await mount();
  rows = [...container.querySelectorAll('tbody tr[draggable]')];
  expect(rows[1].textContent).toContain('Traillopen');
  expect(rows[2].textContent).toContain('10:21');
  expect(container.querySelector('[aria-label="Speedtrail interval"]').value).toBe('3');
  await act(async () => rows[1].querySelector('button[title="Verwijderen"]').click());
  expect([...container.querySelectorAll('tbody tr[draggable]')][1].textContent).toContain('10:06');
});

it('drags a block, changes its components and preserves numbering', async () => {
  db.config = { dressuurStart: '09:00', trailStart: '10:00', interval: 7, pauses: [{ id: 'p', type: 'walk', label: 'Traillopen', duration: 10, classes: ['WE0'], components: ['trail'], position: 0 }] };
  await mount();
  let rows = [...container.querySelectorAll('tbody tr[draggable]')];
  const transfer = { setData: vi.fn() };
  await act(async () => {
    const start = new Event('dragstart', { bubbles: true }); Object.defineProperty(start, 'dataTransfer', { value: transfer }); rows[0].dispatchEvent(start);
    const drop = new Event('drop', { bubbles: true }); Object.defineProperty(drop, 'dataTransfer', { value: transfer }); rows[1].dispatchEvent(drop);
  });
  rows = [...container.querySelectorAll('tbody tr[draggable]')];
  expect(rows[0].textContent).toContain('Ruiter A');
  expect(rows[0].textContent).toContain('10:00');
  expect(rows[1].textContent).toContain('10:07–10:17');
  await act(async () => rows[1].querySelector('button[aria-expanded]').click());
  const dressage = rows[1].querySelector('fieldset input[type=checkbox]');
  await act(async () => dressage.click());
  expect([...container.querySelectorAll('tbody tr[draggable]')][2].textContent).toContain('09:17');
  expect([...container.querySelectorAll('tbody tr[draggable]')][2].textContent).toContain('002');
});

it('prints distinguishable blocks, all three times and continuous participant numbering', async () => {
  db.config = { dressuurStart: '09:00', trailStart: '10:00', speedStart: '11:00', interval: 7,
    pauses: [{ id: 'p', type: 'walk', label: 'Verkennen', duration: 10, classes: ['WE0', 'WE4'], components: ['trail'], position: 1 }] };
  const write = vi.fn();
  vi.spyOn(window, 'open').mockReturnValue({ document: { write, close: vi.fn() } });
  await mount();
  const printButton = [...container.querySelectorAll('button')].find(el => /Volledig overzicht/i.test(el.textContent));
  await act(async () => printButton.click());
  const html = write.mock.calls[0][0];
  expect(html).toContain('<th>Speedtrail</th>');
  expect(html).toContain('Traillopen: 10:07 – 10:17 (WE0, WE4) — Verkennen');
  expect(html.indexOf('walk-notice\">')).toBeLessThan(html.indexOf('<table>'));
  expect(html).toContain('<td>002</td><td>WE4</td><td>Ruiter B</td><td>Paard B</td>');
});

it('saves fixed walks, combined mode and class exceptions, reloads without local storage, and retains times when filtering',async()=>{
 db.entries=db.entries.map(r=>({...r,klasse:'WE2'}));
 db.config={dressuurStart:'09:00',trailStart:'13:00',speedStart:'15:00',dressuurInterval:7,trailInterval:6,speedInterval:3};
 db.rpc.mockImplementation(async(_name,{p_rows,p_config,p_scope})=>{
  const saved={...p_config,rowOrder:p_rows.map(r=>({id:r.id,type:r.type})),pauses:p_rows.flatMap((r,position)=>r.type==='entry'?[]:[{...r,position}])};
  db.config={...saved,startlijstScopes:{[p_scope]:saved}};return {data:p_rows};
 });
 await mount();await act(async()=>button('Traillopen toevoegen').click());
 await change(container.querySelector('tbody [aria-label="Traillopen begintijdmodus"]'),'fixed');
 await change(container.querySelector('tbody [aria-label="Traillopen vaste begintijd"]'),'12:30');
 const walkRow=[...container.querySelectorAll('tbody tr[draggable]')].at(-1);
 await change([...walkRow.querySelectorAll('input[type="number"]')].find(el=>!el.getAttribute('aria-label')),'20');
 expect(walkRow.textContent).toContain('12:50');
 await act(async()=>button('Toon geavanceerde timing').click());
 await change(container.querySelector('[aria-label="Algemene trailplanning"]'),'combined');
 expect(container.querySelector('[aria-label="Speedtrail starttijd"]').disabled).toBe(true);
 expect(container.querySelector('[aria-label="WE2 Speedtrail starttijd"]').disabled).toBe(true);
 let list=container.querySelectorAll('tbody tr[draggable]');
 expect(list[0].textContent).toContain('13:00');expect(list[0].textContent).toContain('13:06');expect(list[1].textContent).toContain('13:09');expect(list[1].textContent).toContain('13:15');
 await act(async()=>button('Opslaan').click());
 expect(container.textContent).toContain('deelnemers en instellingen opgeslagen');
 expect(db.config).toMatchObject({trailMode:'combined',speedStart:'15:00',pauses:[expect.objectContaining({startMode:'fixed',fixedStart:'12:30',duration:20})]});
 localStorage.clear();await act(async()=>root.unmount());await mount();
 expect(container.querySelector('tbody [aria-label="Traillopen vaste begintijd"]').value).toBe('12:30');
 const search=[...container.querySelectorAll('input')].find(el=>el.placeholder?.includes('ruiter/paard'));await change(search,'Ruiter B');
 const rider=[...container.querySelectorAll('tbody tr[draggable]')].find(r=>r.textContent.includes('Ruiter B'));expect(rider.textContent).toContain('13:09');expect(rider.textContent).toContain('13:15');
 await change(search,'');await act(async()=>button('Toon geavanceerde timing').click());
 await change(container.querySelector('[aria-label="WE2 trailplanning"]'),'separate');expect(container.querySelector('[aria-label="Speedtrail starttijd"]').value).toBe('15:00');
 await act(async()=>button('Opslaan').click());expect(db.config.classTrailModes).toEqual({WE2:'separate'});
 await change(container.querySelector('[aria-label="Algemene trailplanning"]'),'separate');await change(container.querySelector('[aria-label="Algemene trailplanning"]'),'combined');
 expect(container.querySelector('[aria-label="WE2 trailplanning"]').value).toBe('separate');
 await act(async()=>button('Herstel lokale planning').click());expect(container.textContent).toContain('Lokale planning hersteld');
});
it('prints the fixed window once as a block and individual times for consecutive trails',async()=>{
 db.entries=db.entries.map(r=>({...r,klasse:'WE2'}));db.config={trailStart:'13:00',trailInterval:6,speedInterval:3,trailMode:'combined',pauses:[{id:'w',type:'walk',duration:20,startMode:'fixed',fixedStart:'12:30',components:['trail','speed'],position:0}]};
 const write=vi.fn();vi.spyOn(window,'open').mockReturnValue({document:{write,close:vi.fn()}});
 await mount();await act(async()=>[...container.querySelectorAll('button')].find(el=>/Volledig overzicht/i.test(el.textContent)).click());
 const html=write.mock.calls[0][0];expect(html.match(/Traillopen:/g)).toHaveLength(1);expect(html).toContain('Traillopen: 12:30 – 12:50 (alle klassen)');expect(html).toContain('13:09');expect(html).toContain('13:15');
});

it('changes an early class start only after clicking its correction button and saves through the normal workflow',async()=>{
 db.config={scheduleVersion:2,enabledComponents:['dressuur'],dressuurStart:'09:00',dressuurInterval:7,klasseStartTimes:{WE4:{dressuur:'09:00'}}};
 await mount();
 const alert=container.querySelector('[role="alert"]');
 expect(alert.textContent).toContain('ingesteld 09:00, eerst mogelijke start 09:07');
 expect(alert.querySelectorAll('li')).toHaveLength(1);
 expect(db.config.klasseStartTimes.WE4.dressuur).toBe('09:00');expect(db.rpc).not.toHaveBeenCalled();
 await act(async()=>alert.querySelector('button').click());
 expect(container.querySelector('[role="alert"]')).toBeNull();
 expect(container.querySelector('tbody').textContent).toContain('09:07');
 expect(db.config.klasseStartTimes.WE4.dressuur).toBe('09:00');expect(db.rpc).not.toHaveBeenCalled();
 await act(async()=>button('Opslaan').click());
 expect(db.rpc).toHaveBeenCalledWith('save_startlijst',expect.objectContaining({p_config:expect.objectContaining({klasseStartTimes:{WE4:{dressuur:'09:07'}}})}));
 await act(async()=>root.unmount());localStorage.clear();await mount();
 expect(container.querySelector('[role="alert"]')).toBeNull();expect(container.querySelector('tbody').textContent).toContain('09:07');
});

it('shows automatically resolved planning shifts as information rather than an overlap alert',async()=>{
 db.config={enabledComponents:['trail'],trailStart:'13:00',trailInterval:6,pauses:[{id:'fixed',type:'walk',startMode:'fixed',fixedStart:'13:03',duration:10,components:['trail'],position:0}]};
 await mount();
 expect(container.querySelector('[role="alert"]')).toBeNull();
 expect(container.querySelector('.sl-planning-information').textContent).toContain('13:00 verschoven naar 13:13');
});

it('prints Dutch dates and assigned numbers without duplicate block labels or headings',async()=>{
 db.entries[0].startnummer=72;db.entries[1].startnummer=105;
 db.config={trailStart:'13:00',pauses:[{id:'walk',type:'walk',label:'Traillopen',startMode:'fixed',fixedStart:'12:30',duration:20,components:['trail'],position:0},{id:'pause',type:'break',label:'Pauze',duration:10,components:['trail'],position:1}]};
 const write=vi.fn();vi.spyOn(window,'open').mockReturnValue({document:{write,close:vi.fn()}});
 await mount();await act(async()=>button('Volledig overzicht').click());
 const html=write.mock.calls[0][0];
 expect(html).toContain('Datum: 09-01-2027');expect(html).not.toContain('2027-01-09');
 expect(html).toContain('<td>072</td>');expect(html).toContain('<td>105</td>');
 expect(html.match(/Traillopen:/g)).toHaveLength(1);expect(html).not.toContain('Traillopen — informatie');expect(html).not.toContain('Planningsblok');expect(html).not.toContain('Pauze: Pauze');
 expect(html).toContain('Traillopen: 12:30 – 12:50 (alle klassen)');
});

it('edits class intervals, verifies central persistence, reloads and resets to general timing',async()=>{
 db.config={dressuurStart:'09:00',trailStart:'10:00',dressuurInterval:7,trailInterval:6,speedInterval:3,trailMode:'combined'};
 await mount();await act(async()=>button('Toon geavanceerde timing').click());
 expect(container.querySelector('[aria-label="WE0 Speedtrail interval"]')).toBeNull();
 const input=container.querySelector('[aria-label="WE4 Stijltrail interval"]');
 expect(input.placeholder).toBe('6');expect(input.value).toBe('');
 await change(input,'10');await change(container.querySelector('[aria-label="WE4 Speedtrail interval"]'),'5');
 await act(async()=>button('Opslaan').click());expect(db.config.classIntervals).toEqual({WE4:{trail:10,speed:5}});
 await act(async()=>root.unmount());await mount();await act(async()=>button('Toon geavanceerde timing').click());
 expect(container.querySelector('[aria-label="WE4 Stijltrail interval"]').value).toBe('10');
 await change(container.querySelector('[aria-label="WE4 Stijltrail interval"]'),'');
 await change(container.querySelector('[aria-label="WE4 Speedtrail interval"]'),'');
 await act(async()=>button('Opslaan').click());expect(db.config.classIntervals).toEqual({});
});

it('loads new active registrations even when they are absent from saved rowOrder',async()=>{
 db.config={rowOrder:[{id:'a',type:'entry'}]};
 await mount();expect(visibleOrder()).toEqual(['a','b']);
});
