import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import ProtocolGenerator from './ProtocolGenerator';

const pdfIO = vi.hoisted(() => ({downloads:[]}));
vi.mock('jspdf',async importOriginal => {
 const actual=await importOriginal();
 function Pdf(...args) {
  const doc=new actual.jsPDF(...args);
  doc.save=name=>{pdfIO.downloads.push({name,content:doc.internal.pages.flat().join('\n')});return doc;};
  return doc;
 }
 return {...actual,default:Pdf,jsPDF:Pdf};
});
const db = vi.hoisted(() => ({ entries: [], calls: [], error: null, protocols: {}, wedstrijden: [{ id: 'w', naam: 'Onstwedde', datum: '2026-09-26' }] }));
vi.mock('@/features/inschrijven/pages/hooks/useWedstrijden', () => ({ useWedstrijden: () => ({ items: db.wedstrijden }) }));
vi.mock('@/features/wedstrijden/context/WedstrijdContext', () => ({ useWedstrijdContext: () => ({ selectedWedstrijdId: 'w' }) }));
vi.mock('@/lib/supabaseClient', () => ({ supabase: { rpc: async (_name, args) => {
  db.protocols[args.p_klasse] = args.p_items; return {data:args.p_items};
}, from: table => {
  const q = { select: () => q, eq: (key, value) => { db.calls.push([table, key, value]); return q; },
    or: () => q, order: () => q, maybeSingle: async () => ({data:{protocol_config:db.protocols}}),
    then: resolve => Promise.resolve({ error: table === 'inschrijvingen' ? db.error : null,
      data: table === 'inschrijvingen' ? db.entries : table === 'proeven'
        ? [{ id: 55, uuid: 'proef-uuid', klasse: 'WE0', onderdeel: 'stijl' }] : [] }).then(resolve) };
  return q;
} } }));
let root, container;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal('alert',vi.fn()); pdfIO.downloads=[];
  window.happyDOM.settings.disableIframePageLoading = true;
  localStorage.clear(); db.calls = []; db.error = null; db.protocols = {};
  db.entries = [{ ruiter: 'Jeugdruiter', paard: 'Pony', klasse: 'WE0', rubriek: 'Jeugd', startnummer: 7 },
    { ruiter: 'Seniorruiter', paard: 'Paard', klasse: 'we0', rubriek: 'Algemeen', startnummer: 10 }];
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });
async function select(index, value) {
  await act(async () => { const el = container.querySelectorAll('select')[index]; el.value = value; el.dispatchEvent(new Event('change', { bubbles: true })); });
}
async function click(text) {
  const el = [...container.querySelectorAll('button')].find(b => b.textContent === text);
  await act(async () => el.click());
}
it('loads youth separately, keeps start numbers and clears participants when changing class', async () => {
  await act(async () => root.render(<ProtocolGenerator />));
  await select(1, 'we0'); await select(2, 'dressuur'); await select(3, 'jeugd');
  await click('Volgende: Items & Deelnemers'); await click('Laad deelnemers uit DB');
  expect(container.textContent).toContain('007 - Jeugdruiter');
  expect(container.textContent).not.toContain('Seniorruiter');
  expect(container.textContent).not.toContain('[object Object]');
  await click('Terug'); await select(1, 'we1'); await click('Volgende: Items & Deelnemers');
  expect(container.textContent).not.toContain('Jeugdruiter');
});
it('uses the UUID for saved style items', async () => {
  await act(async () => root.render(<ProtocolGenerator />));
  await select(1, 'we0'); await select(2, 'stijl');
  expect(db.calls).toContainEqual(['proeven_items', 'proef_id', 'proef-uuid']);
});
it('recovers a local course and reloads the central save without local storage', async () => {
  localStorage.setItem('protocol_items_w_we0_stijl', JSON.stringify(['Slalom','Brug']));
  await act(async () => root.render(<ProtocolGenerator />));
  await select(1, 'we0'); await select(2, 'stijl');
  expect(container.textContent).toContain('teruggevonden');
  await click('Volgende: Items & Deelnemers');
  await click('Opslaan bij wedstrijd');
  expect(db.protocols.we0).toEqual(['Slalom','Brug']);
  expect(container.textContent).toContain('Opgeslagen bij de wedstrijd');
  localStorage.clear();
  await click('Terug'); await select(1, 'we1'); await select(1, 'we0');
  expect(container.textContent).toContain('Opgeslagen parcours geladen: 2 hindernissen');
});
it('recovers all local courses without overwriting a central course', async () => {
  db.protocols.we0 = ['Brug'];
  localStorage.setItem('protocol_items_w_we0_stijl', '["Slalom"]');
  localStorage.setItem('protocol_items_w_we1_stijl', '["Sprong"]');
  localStorage.setItem('protocol_items_w_yr_stijl', '["Poort achterwaarts"]');
  await act(async () => root.render(<ProtocolGenerator />));
  await click('Lokale stijlparcoursen veiligstellen');
  expect(db.protocols).toEqual({we0:['Brug'],we1:['Sprong'],yr:['Poort achterwaarts']});
  expect(container.textContent).toContain('2 lokale stijlparcoursen teruggevonden en centraal opgeslagen');
});
it('does not restore obsolete local participants after a database error', async () => {
  db.error = { message: 'Verbinding verbroken' };
  localStorage.setItem('startlijst_w', JSON.stringify([{ type: 'entry', klasse: 'we0', ruiter: 'Afgemelde ruiter' }]));
  await act(async () => root.render(<ProtocolGenerator />));
  await select(1, 'we0'); await select(2, 'dressuur');
  await click('Volgende: Items & Deelnemers'); await click('Laad deelnemers uit DB');
  expect(container.textContent).not.toContain('Afgemelde ruiter');
  await click('Terug');
  expect(container.textContent).toContain('Verbinding verbroken');
});

const legacyCup='Gang met hoed/beker: omzetten, recht of slalom achterwaarts';
const classCases=[['we0',6,'Gang met beker omzetten – voorwaarts'],['we1',6,'Gang met beker omzetten – achterwaarts'],['we2',8,'Rechte gang met beker – achterwaarts'],['we2p',8,'Rechte gang met beker – achterwaarts'],...['we3','we4','junior','yr'].map(c=>[c,c==='we4'?12:10,'Slalom achterwaarts'])];
it.each(classCases)('%s opens legacy central courses and generates the in-page PDF with correct names',async(c,count,label)=>{
 db.protocols[c]=[legacyCup,'3 vaten',...Array(count-2).fill('Brug')];
 const original=JSON.stringify(db.protocols);
 const urls=vi.spyOn(URL,'createObjectURL').mockImplementation(blob=>{expect(blob.type).toBe('application/pdf');expect(blob.size).toBeGreaterThan(1000);return 'blob:verified';});
 vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
 const alert=vi.spyOn(window,'alert').mockImplementation(()=>{});
 await act(async()=>root.render(<ProtocolGenerator/>));await select(1,c);await select(2,'stijl');
 await click('Volgende: Items & Deelnemers');
 expect(container.querySelector('[aria-label="Hindernis 1"]').textContent).toContain(label);
 expect(container.querySelector(`[aria-label="Voeg ${label} toe"]`)).toBeTruthy();
 expect(container.textContent).not.toContain('straight_backward');
 await click('Laad testdeelnemers');await click('Volgende: Overzicht & PDF');await click('Bekijk in pagina');
 expect(container.querySelector('iframe').getAttribute('src')).toBe('blob:verified');
 expect(urls).toHaveBeenCalled();expect(alert).not.toHaveBeenCalled();expect(JSON.stringify(db.protocols)).toBe(original);
 vi.restoreAllMocks();
});
it('shows explicit wrong variants on load, blocks completion and allows deliberate correction',async()=>{
 db.protocols.we1=['Rechte gang met beker – achterwaarts',...Array(5).fill('Brug')];
 await act(async()=>root.render(<ProtocolGenerator/>));await select(1,'we1');await select(2,'stijl');await click('Volgende: Items & Deelnemers');await click('Laad testdeelnemers');
 const next=()=>[...container.querySelectorAll('button')].find(b=>b.textContent==='Volgende: Overzicht & PDF');
 expect(next().disabled).toBe(true);
 expect(container.querySelector('[aria-label="Hindernis 1"]').textContent).toContain('ongeldige uitvoering');
 const replacement=container.querySelector('[aria-label="Vervang hindernis 1"]');
 await act(async()=>{replacement.value='Gang met beker omzetten – achterwaarts';replacement.dispatchEvent(new Event('change',{bubbles:true}));});
 expect(next().disabled).toBe(false);expect(db.protocols.we1[0]).toBe('Rechte gang met beker – achterwaarts');
 await click('Opslaan bij wedstrijd');expect(db.protocols.we1[0]).toBe('Gang met beker omzetten – achterwaarts');
});
async function drag(source,target){
 await act(async()=>{const event=new Event('dragstart',{bubbles:true});event.dataTransfer={};source.dispatchEvent(event);});
 await act(async()=>{const event=new Event('drop',{bubbles:true});event.dataTransfer={};target.dispatchEvent(event);});
}
it('selects, moves the correct repeated occurrence, removes and reloads without losing order',async()=>{
 db.protocols.we0=['Brug','Slalom','Brug','3 vaten','Rechte gang met bel','Tafel met kan'];
 await act(async()=>root.render(<ProtocolGenerator/>));await select(1,'we0');await select(2,'stijl');await click('Volgende: Items & Deelnemers');
 await drag(container.querySelector('[aria-label="Hindernis 3"]'),container.querySelector('[aria-label="Hindernis 2"]'));
 await click('Opslaan bij wedstrijd');expect(db.protocols.we0.slice(0,3)).toEqual(['Brug','Brug','Slalom']);
 await act(async()=>container.querySelector('[aria-label="Hindernis 2"] button').click());
 expect(container.textContent).toContain('Parcours nog niet compleet');
 await act(async()=>container.querySelector('[aria-label="Voeg Gang met beker omzetten – voorwaarts toe"]').click());
 await click('Opslaan bij wedstrijd');const saved=[...db.protocols.we0];expect(saved).toHaveLength(6);expect(saved.at(-1)).toBe('Gang met beker omzetten – voorwaarts');
 localStorage.clear();await click('Wis');await click('Opgeslagen parcours laden');expect(container.querySelectorAll('[aria-label^="Hindernis "]')).toHaveLength(6);
 expect(db.protocols.we0).toEqual(saved);
 await click('Terug');await select(2,'dressuur');await select(1,'we2');await select(2,'speed');await click('Volgende: Items & Deelnemers');
 expect(container.textContent).toContain('Speedtrail protocol');expect(container.textContent).not.toContain('Parcours nog niet compleet');
 await click('Terug');await select(2,'stijl');await select(1,'we0');await click('Volgende: Items & Deelnemers');expect(container.querySelectorAll('[aria-label^="Hindernis "]')).toHaveLength(6);
});
it('runs new-tab, chosen download, batch, print, class course and all-course exports through real PDFs',async()=>{
 vi.useFakeTimers();
 const downloads=pdfIO.downloads;
 vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:export');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
 const open=vi.spyOn(window,'open').mockImplementation(()=>{});
 const anchors=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});
 const alert=vi.spyOn(window,'alert').mockImplementation(()=>{});
 db.protocols.yr=[legacyCup,'Garrocha ABC','Brug','3 vaten','Slalom','Poort achterwaarts','L-gang met bel','Parallelslalom','Zijwaarts over balk','Tafel met kan'];
 await act(async()=>root.render(<ProtocolGenerator/>));await select(1,'yr');await select(2,'stijl');await click('Volgende: Items & Deelnemers');await click('Laad testdeelnemers');await click('Volgende: Overzicht & PDF');
 await click('Open in nieuw tabblad');await click('Download gekozen protocol');await click('Download batch PDF');await click('Print batch PDF');
 expect(open).toHaveBeenCalledTimes(2);expect(anchors).toHaveBeenCalled();expect(downloads[0].name).toBe('protocollen_stijl.pdf');expect(downloads[0].content).toContain('Slalom achterwaarts');
 await click('Trailparcours maker');
 const level=[...container.querySelectorAll('select')].find(el=>[...el.options].some(o=>o.value==='yr'));
 await act(async()=>{level.value='yr';level.dispatchEvent(new Event('change',{bubbles:true}));});
 await click('Vul met huidige items');await click('Exporteer huidig niveau PDF');await click('Exporteer alle niveaus');
 expect(downloads).toHaveLength(3);for(const d of downloads){expect(d.content).toContain('Slalom achterwaarts');expect(d.content).not.toContain('Gang met hoed/beker:');}
 expect(alert).not.toHaveBeenCalled();
 // Preflight rejects all-course export before writing even the valid earlier classes.
 const areas=container.querySelectorAll('textarea');await act(async()=>{Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(areas[0],'Sprong');areas[0].dispatchEvent(new Event('input',{bubbles:true}));});
 await click('Exporteer alle niveaus');expect(downloads).toHaveLength(3);expect(alert).toHaveBeenCalledWith(expect.stringContaining('niet toegestaan'));
});
