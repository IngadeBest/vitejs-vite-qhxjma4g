import { afterEach, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import { calculateSchedule } from '../scheduling';
import { exportCSV, exportRows, exportToExcel, exportToImage, generateSimplePDF } from './Startlijst';

const rows = [
  { id: 'a', type: 'entry', klasse: 'WE2', ruiter: 'Ruiter A', paard: 'Paard A', startnummer: '007' },
  { id: 'x', type: 'walk', label: 'Parcours verkennen', duration: 10, classes: ['WE2', 'WE3'], components: ['trail'] },
  { id: 'p', type: 'break', label: 'Koffie', duration: 5 },
  { id: 'b', type: 'entry', klasse: 'WE3', ruiter: 'Ruiter B', paard: 'Paard B', startnummer: '008' },
];
const { times } = calculateSchedule(rows, { dressuurStart: '09:00', trailStart: '10:00', speedStart: '11:00', dressuurInterval: 7, trailInterval: 6, speedInterval: 3 });
afterEach(() => vi.restoreAllMocks());

it('exports class labels, distinguishable blocks, windows and independent start times to CSV', () => {
  const records = exportRows(rows, times);
  expect(records[1]).toMatchObject({ Volgorde: '', Startnummer: '', Klasse: 'WE2, WE3', Dressuur: '—', Stijltrail: '10:06–10:16', Speedtrail: '—', Ruiter: 'Traillopen: Parcours verkennen (WE2, WE3)' });
  expect(records[2].Ruiter).toContain('Pauze: Koffie');
  expect(records[3]).toMatchObject({ Volgorde: 2, Dressuur: '09:12', Stijltrail: '10:21', Speedtrail: '11:08', Startnummer: '008' });
  const csv = exportCSV(rows, times);
  expect(csv).toContain('"Dressuur","Stijltrail","Speedtrail"');
  expect(csv).toContain('"10:06–10:16"');
  expect(exportCSV([{ ...rows[0], ruiter: 'Naam "citaat", komma' }], times)).toContain('"Naam ""citaat"", komma"');
});

it('writes and reads an actual Excel workbook with all three timelines', async () => {
  let blob;
  vi.spyOn(URL, 'createObjectURL').mockImplementation(value => { blob = value; return 'blob:export'; });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  await exportToExcel(rows, { wedstrijdNaam: 'Exporttest' }, times);
  const workbook = XLSX.read(await blob.arrayBuffer());
  const records = XLSX.utils.sheet_to_json(workbook.Sheets.Startlijst);
  expect(records.find(r => r.Ruiter?.startsWith('Traillopen:'))).toMatchObject({ Klasse: 'WE2, WE3', Stijltrail: '10:06–10:16', Startnummer: '' });
  expect(records.find(r => r.Ruiter === 'Ruiter B')).toMatchObject({ Dressuur: '09:12', Stijltrail: '10:21', Speedtrail: '11:08' });
  expect(records.some(r => r.Klasse === 'KLASSE: WE3')).toBe(true);
});

it('generates a real PDF containing both block types, classes and Speedtrail', async () => {
  const blob = await generateSimplePDF('Exporttest', rows, times, { naam: 'Exporttest' });
  const data = new TextDecoder('latin1').decode(await blob.arrayBuffer());
  expect(data.startsWith('%PDF')).toBe(true);
  expect(data).toContain('Speedtrail');
  expect(data).toContain('Traillopen:');
  expect(data).toContain('WE2, WE3');
  expect(data).toContain('Koffie');
  expect(data).toContain('Pauze:');
  expect(data).not.toContain('Planningsblok');
  expect(data).not.toContain('informatie');
  expect(data).toContain('11:08');
});

it('renders independent times and labeled blocks in image export', async () => {
  const ctx = { scale: vi.fn(), fillRect: vi.fn(), fillText: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(), createLinearGradient: () => ({ addColorStop: vi.fn() }) };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(callback => callback(new Blob(['image'])));
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:image');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  await exportToImage(rows, {}, times);
  const labels = ctx.fillText.mock.calls.map(args => args[0]);
  expect(labels).toContain('Speedtrail');
  expect(labels).toContain('Traillopen: 10:06 – 10:16 (WE2, WE3) — Parcours verkennen');
  const headers=['Startnummer','Klasse','Ruiter','Paard','Dressuur','Stijltrail','Speedtrail'];
  expect(labels.filter(label=>headers.includes(label))).toEqual(headers);
  expect(labels).not.toContain('Traillopen — informatie');
  expect(labels.indexOf('Traillopen: 10:06 – 10:16 (WE2, WE3) — Parcours verkennen')).toBeGreaterThan(-1);
  expect(labels.indexOf('Traillopen: 10:06 – 10:16 (WE2, WE3) — Parcours verkennen')).toBeLessThan(labels.indexOf('Startnummer'));
  expect(labels).toContain('11:08');
});

it('uses fixed windows and consecutive pair times consistently in CSV, Excel, PDF and image exports after filtering',async()=>{
 const planned=[{id:'w',type:'walk',label:'Vooraf verkennen',duration:20,startMode:'fixed',fixedStart:'12:30',classes:['WE2'],components:['trail','speed']},
  {...rows[0]}, {...rows[3],klasse:'WE2'}];
 const full=calculateSchedule(planned,{dressuurStart:'09:00',trailStart:'13:00',dressuurInterval:7,trailInterval:6,speedInterval:3,trailMode:'combined'}).times;
 const filtered=[planned[0],planned[2]];
 expect(exportRows(filtered,full)[1]).toMatchObject({Stijltrail:'13:09',Speedtrail:'13:15',Startnummer:'008'});
 const csv=exportCSV(filtered,full);expect(csv).toContain('12:30–12:50');expect(csv.match(/Traillopen:/g)).toHaveLength(1);expect(csv).toContain('13:15');
 let blob;vi.spyOn(URL,'createObjectURL').mockImplementation(value=>{blob=value;return 'blob:fixed';});vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});
 await exportToExcel(filtered,{},full);const workbook=XLSX.read(await blob.arrayBuffer());const records=XLSX.utils.sheet_to_json(workbook.Sheets.Startlijst);
 expect(records.filter(r=>r.Ruiter?.startsWith('Traillopen:'))).toHaveLength(1);expect(records.find(r=>r.Ruiter==='Ruiter B')).toMatchObject({Stijltrail:'13:09',Speedtrail:'13:15'});
 const pdf=await generateSimplePDF('Vaste planning',filtered,full);const text=new TextDecoder('latin1').decode(await pdf.arrayBuffer());
 expect(text).toContain('12:30');expect(text).toContain('12:50');expect(text).toContain('13:09');expect(text).toContain('13:15');
 const ctx={scale:vi.fn(),fillRect:vi.fn(),fillText:vi.fn(),beginPath:vi.fn(),moveTo:vi.fn(),lineTo:vi.fn(),stroke:vi.fn(),createLinearGradient:()=>({addColorStop:vi.fn()})};
 vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx);vi.spyOn(HTMLCanvasElement.prototype,'toBlob').mockImplementation(cb=>cb(new Blob(['image'])));
 await exportToImage(filtered,{},full);const labels=ctx.fillText.mock.calls.map(args=>args[0]);
 expect(labels).toContain('Traillopen: 12:30 – 12:50 (WE2) — Vooraf verkennen');expect(labels).toContain('13:09');expect(labels).toContain('13:15');expect(labels.filter(t=>String(t).startsWith('Traillopen:'))).toHaveLength(1);
});

it('retains assigned numbers in every data/image/PDF export and uses Dutch dates and single planning labels',async()=>{
 const entries=[{...rows[0],startnummer:72},{...rows[3],startnummer:'0105'}];
 const planned=[{id:'walk',type:'walk',label:'Traillopen: Traillopen',classes:[],duration:20},{id:'pause',type:'break',label:'Pauze: Pauze',duration:10},...entries];
 const times={walk:{trail:'12:30',trailEnd:'12:50'},pause:{trail:'14:45',trailEnd:'14:55'}};
 const before=JSON.stringify(planned);
 expect(exportRows(planned,times).map(r=>r.Startnummer)).toEqual(['','','072','0105']);
 const csv=exportCSV(planned,times);expect(csv).toContain('"072"');expect(csv).toContain('"0105"');expect(csv).not.toContain('Pauze: Pauze');
 let blob;vi.spyOn(URL,'createObjectURL').mockImplementation(value=>{blob=value;return 'blob:numbers';});vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});
 await exportToExcel(planned,{},times);
 const workbook=XLSX.read(await blob.arrayBuffer());const records=XLSX.utils.sheet_to_json(workbook.Sheets.Startlijst);
 expect(records.find(r=>r.Ruiter==='Ruiter A').Startnummer).toBe('072');expect(records.find(r=>r.Ruiter==='Ruiter B').Startnummer).toBe('0105');
 const pdf=await generateSimplePDF('Nummers',planned,times,{datum:'2027-01-09'});const text=new TextDecoder('latin1').decode(await pdf.arrayBuffer());
 expect(text).toContain('(072)');expect(text).toContain('(0105)');expect(text).toContain('09-01-2027');expect(text).not.toContain('2027-01-09');
 expect(text.match(/Traillopen:/g)).toHaveLength(1);expect(text.match(/Pauze:/g)).toHaveLength(1);expect(text).not.toContain('Planningsblok');expect(text).not.toContain('informatie');
 const ctx={scale:vi.fn(),fillRect:vi.fn(),fillText:vi.fn(),beginPath:vi.fn(),moveTo:vi.fn(),lineTo:vi.fn(),stroke:vi.fn(),createLinearGradient:()=>({addColorStop:vi.fn()})};
 vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx);vi.spyOn(HTMLCanvasElement.prototype,'toBlob').mockImplementation(cb=>cb(new Blob(['image'])));
 await exportToImage(planned,{datum:'2027-01-09'},times);
 const labels=ctx.fillText.mock.calls.map(args=>args[0]);
 expect(labels).toContain('072');expect(labels).toContain('0105');expect(labels).toContain('Wedstrijd | 09-01-2027');
 expect(labels.filter(x=>x.startsWith('Traillopen'))).toEqual(['Traillopen: 12:30 – 12:50 (alle klassen)']);
 expect(labels.filter(x=>x.startsWith('Pauze'))).toEqual(['Pauze: 14:45 – 14:55 (alle klassen)']);
 expect(JSON.stringify(planned)).toBe(before);
});
