import {it,expect} from 'vitest';
import {planningNotice,walkNotices,wrapNotice,dutchDate,dutchTimestamp} from './presentation';
it('shows all classes explicitly and groups identical component windows without duplicating them',()=>{
 const row={id:'w',type:'walk',label:'Traillopen',classes:[]};
 expect(planningNotice(row,{trail:'12:30',trailEnd:'12:50',speed:'12:30',speedEnd:'12:50'})).toBe('Traillopen: 12:30 – 12:50 (alle klassen)');
});
it('keeps distinct windows, descriptions and multiple classes without inventing a time',()=>{
 const row={id:'w',type:'walk',label:'Verkennen',classes:['WE2','WE3']};
 expect(planningNotice(row,{trail:'12:30',trailEnd:'12:50',speed:'14:00',speedEnd:'14:20'})).toBe('Traillopen: Stijltrail: 12:30 – 12:50 · Speedtrail: 14:00 – 14:20 (WE2, WE3) — Verkennen');
 expect(planningNotice(row)).toContain('tijd nog niet ingesteld');
 expect(planningNotice({...row,type:'break'})).toMatch(/^Pauze:/);
});
it('uses only supplied visible blocks and the unchanged full-list times',()=>{
 const rows=[{id:'a',type:'entry'},{id:'w',type:'walk',classes:['WE2']},{id:'p',type:'break'}];
 const times={w:{trail:'13:10',trailEnd:'13:20'}};const before=JSON.stringify({rows,times});
 expect(walkNotices(rows,times)).toEqual([{id:'w',text:'Traillopen: 13:10 – 13:20 (WE2)'}]);
 expect(walkNotices([rows[0]],times)).toEqual([]);expect(JSON.stringify({rows,times})).toBe(before);
 expect(wrapNotice('Een lange omschrijving voor het traillopen',15).join(' ')).toBe('Een lange omschrijving voor het traillopen');
});

it('removes repeated default block descriptions while retaining meaningful custom descriptions',()=>{
 for(const label of ['Pauze','pauze',' Pauze: Pauze ','Pauze: Pauze: Pauze']) {
  expect(planningNotice({type:'break',label},{trail:'14:45',trailEnd:'14:55'})).toBe('Pauze: 14:45 – 14:55 (alle klassen)');
 }
 expect(planningNotice({type:'walk',label:'Traillopen: Traillopen'},{trail:'12:30',trailEnd:'12:50'})).toBe('Traillopen: 12:30 – 12:50 (alle klassen)');
 expect(planningNotice({type:'walk',label:'Traillopen: Verkennen'},{trail:'12:30',trailEnd:'12:50'})).toContain(' — Verkennen');
});

it('formats Dutch dates without UTC shifts and uses Amsterdam time for generation timestamps',()=>{
 expect(dutchDate('2027-01-09')).toBe('09-01-2027');
 expect(dutchDate('2027-01-09T00:00:00Z')).toBe('09-01-2027');
 expect(dutchDate(new Date('2026-12-06T23:30:00Z'))).toBe('07-12-2026');
 expect(dutchDate('09-01-2027')).toBe('09-01-2027');
 expect(dutchTimestamp(new Date('2026-12-06T23:30:00Z'))).toContain('07-12-2026');
 expect(dutchTimestamp(new Date('2026-12-06T23:30:00Z'))).toContain('00:30');
});
