import { describe, expect, it } from 'vitest';
import { blockMatchesClass, calculateSchedule, normalizeSchedule, validateSchedule } from './scheduling';
const entry = (id, klasse = 'WE2') => ({ id, type: 'entry', klasse, ruiter: `Ruiter ${id}`, paard: `Paard ${id}`, startnummer: id });
const walk = (id, extra = {}) => ({ id, type: 'walk', duration: 10, classes: ['WE2'], components: ['trail'], ...extra });
const config = { scheduleVersion: 2, dressuurStart: '09:00', trailStart: '10:00', speedStart: '11:00', dressuurInterval: 7, trailInterval: 6, speedInterval: 3 };
const times = (rows, extra = {}) => calculateSchedule(rows, { ...config, ...extra }).times;

describe('independent scheduling', () => {
  it('uses 7, 6 and 3 minute intervals independently, including longer trail intervals', () => {
    expect(times([entry('a'), entry('b')]).b).toMatchObject({ dressuur: '09:07', trail: '10:06', speed: '11:03' });
    expect(times([entry('a'), entry('b')], { trailInterval: 12 }).b.trail).toBe('10:12');
  });
  it('excludes missing components at competition and class level without consuming slots', () => {
    const rows = [entry('a', 'WE0'), entry('b', 'WE1'), entry('c'), entry('d')];
    expect(times(rows).a.speed).toBe('');
    expect(times(rows).b.speed).toBe('');
    expect(times(rows).c.speed).toBe('11:00');
    expect(times(rows).d.speed).toBe('11:03');
    expect(times(rows, { enabledComponents: ['dressuur', 'trail'] }).c.speed).toBe('');
    const t = times(rows, { classComponents: { WE0: ['trail'] } });
    expect(t.a.dressuur).toBe(''); expect(t.b.dressuur).toBe('09:00');
  });
  it('supports multiple walks and multi-class labels while dressage continues', () => {
    const rows = [entry('a'), walk('x'), entry('b'), walk('y', { duration: 5, classes: ['WE2', 'WE3'], components: ['trail', 'speed'] }), entry('c', 'WE3')];
    const t = times(rows);
    expect(t.x).toMatchObject({ dressuur: '', trail: '10:06', trailEnd: '10:16', speed: '' });
    expect(t.y).toMatchObject({ dressuur: '', trail: '10:22', trailEnd: '10:27', speed: '11:06', speedEnd: '11:11' });
    expect(t.c).toMatchObject({ dressuur: '09:14', trail: '10:27', speed: '11:11' });
    expect(rows.filter(r => r.type === 'entry').map(r => r.startnummer)).toEqual(['a', 'b', 'c']);
    expect(blockMatchesClass(rows[3], 'we3')).toBe(true);
    expect(blockMatchesClass(rows[1], 'WE0')).toBe(false);
  });
  it('preserves all-component legacy pauses and supports a single-component pause', () => {
    const rows = [entry('a'), { id: 'p', type: 'break', duration: 15 }, entry('b')];
    expect(times(rows).b).toMatchObject({ dressuur: '09:22', trail: '10:21', speed: '11:18' });
    rows[1].components = ['dressuur'];
    expect(times(rows).b).toMatchObject({ dressuur: '09:22', trail: '10:06', speed: '11:03' });
  });
  it('recalculates after moving, editing, removing blocks and adding/removing participants', () => {
    const a = entry('a'), b = entry('b'), x = walk('x');
    expect(times([a, x, b]).b.trail).toBe('10:16');
    expect(times([x, a, b]).a.trail).toBe('10:10');
    expect(times([a, { ...x, duration: 20 }, b]).b.trail).toBe('10:26');
    expect(times([a, b]).b.trail).toBe('10:06');
    expect(times([x, b]).b.trail).toBe('10:10');
    expect(times([a, x, entry('c'), b]).b.trail).toBe('10:22');
  });
  it('applies class overrides independently, only once when a class returns after sorting', () => {
    const rows = [entry('a'), entry('b', 'WE3'), entry('c')];
    const t = times(rows, { klasseStartTimes: { WE3: { dressuur: '12:00', trail: '13:00', speed: '14:00' } } });
    expect(t.b).toMatchObject({ dressuur: '12:00', trail: '13:00', speed: '14:00' });
    expect(t.c).toMatchObject({ dressuur: '12:07', trail: '13:06', speed: '14:03' });
  });
  it('normalizes old intervals, offsets, blank starts and aliases without mutating config', () => {
    const old = { interval: 7, trailOmbouwtijd: 4, dressuurStart: '09:00', trailStart: '13:00' };
    expect(normalizeSchedule(old)).toMatchObject({ dressuurInterval: 7, trailInterval: 11, speedInterval: 11, speedStart: '' });
    expect(old).not.toHaveProperty('trailInterval');
    expect(times([entry('a'), entry('b')], { ...old, dressuurInterval: undefined, trailInterval: undefined, speedStart: '' }).b).toMatchObject({ dressuur: '09:07', trail: '13:11', speed: '' });
    expect(normalizeSchedule({ dressuurStart: '09:00', trailOffset: 120 }).trailStart).toBe('11:00');
    expect(times([entry('a', '0')], { dressuurStart: '', klasseStartTimes: { WE0: { dressuur: '12:00' } } }).a.dressuur).toBe('12:00');
  });
  it('warns for overlapping components of the same combination and backward class starts', () => {
    const rows = [entry('a'), { ...entry('b', 'WE3'), ruiter: 'Ruiter a', paard: 'Paard a' }];
    const result = calculateSchedule(rows, { ...config, trailStart: '09:03', klasseStartTimes: { WE3: { dressuur: '09:00' } } });
    expect(result.warnings.some(w => w.includes('Overlap voor Ruiter a / Paard a'))).toBe(true);
    expect(result.warnings.some(w => w.includes('begint vóór'))).toBe(true);
    expect(calculateSchedule([entry('a')], config).warnings).toEqual([]);
  });
  it('rejects invalid intervals, durations and empty components, but allows all classes', () => {
    expect(() => validateSchedule([], { ...config, speedInterval: 0 })).toThrow('Speedtrail');
    expect(() => validateSchedule([walk('x', { duration: -1 })], config)).toThrow('duur');
    expect(() => validateSchedule([walk('x', { components: [] })], config)).toThrow('wedstrijdonderdeel');
    expect(() => validateSchedule([walk('x', { classes: [] })], config)).not.toThrow();
  });
});

it('keeps walks before explicit class starts visible and shifts those starts', () => {
  const rows = [walk('x'), entry('a')];
  const t = times(rows, { trailStart: '', klasseStartTimes: { WE2: { trail: '13:00' } } });
  expect(t.x).toMatchObject({ trail: '13:00', trailEnd: '13:10' });
  expect(t.a.trail).toBe('13:10');
});

it('leaves legacy class resets and untimed leading pauses unchanged', () => {
  const raw = { interval: 7, klasseStartTimes: { WE2: { dressuur: '09:00' }, WE3: { dressuur: '11:00' } } };
  const result = calculateSchedule([{ id: 'p', type: 'break', duration: 10 }, entry('a'), entry('b', 'WE3'), entry('c')], raw).times;
  expect(result.p.dressuur).toBe('');
  expect(result.a.dressuur).toBe('09:00');
  expect(result.b.dressuur).toBe('11:00');
  expect(result.c.dressuur).toBe('09:00');
});

it('does not reserve Speedtrail for a walk aimed only at WE0', () => {
  const result = times([entry('a', 'WE0'), walk('x', { classes: ['WE0'], components: ['trail', 'speed'] }), entry('b')]);
  expect(result.x.speed).toBe('');
  expect(result.b.speed).toBe('11:00');
});

describe('fixed walk reservations and consecutive trail pairs',()=>{
 const fixed=(id,start='12:30',duration=20,extra={})=>walk(id,{startMode:'fixed',fixedStart:start,duration,...extra});
 const paired={...config,trailStart:'13:00',trailMode:'combined'};
 it('keeps 12:30–12:50 fixed and starts participants at 13:00 without a gap block',()=>{
  const rows=[fixed('w'),entry('a'),entry('b')];
  const r=calculateSchedule(rows,{...config,trailStart:'13:00'});
  expect(r.times.w).toMatchObject({trail:'12:30',trailEnd:'12:50'});expect(r.times.a.trail).toBe('13:00');expect(r.warnings).toEqual([]);
  expect(calculateSchedule(rows,{...config,trailStart:'14:00'}).times.w).toEqual(r.times.w);
  expect(calculateSchedule([entry('a'),entry('b'),fixed('w')],{...config,trailStart:'13:00'}).times).toEqual(r.times);
 });
 it('moves an overlapping slot once, including a fixed walk positioned after it',()=>{
  const rows=[entry('a'),fixed('w','13:03',20),entry('b')];
  const r=calculateSchedule(rows,{...config,trailStart:'13:00'});
  expect(r.times.a.trail).toBe('13:23');expect(r.times.b.trail).toBe('13:29');expect(r.times.w.trail).toBe('13:03');
  expect(r.times.a.dressuur).toBe('09:00');expect(r.information.join(' ')).toContain('verschoven');expect(r.warnings).toEqual([]);
  expect(calculateSchedule(rows.filter(r=>r.id!=='w'),{...config,trailStart:'13:00'}).times.a.trail).toBe('13:00');
 });
 it('handles multiple independent windows, edits and conflicting fixed blocks',()=>{
  const rows=[fixed('w','12:30',20),entry('a'),fixed('x','13:05',10),entry('b')];
  expect(calculateSchedule(rows,{...config,trailStart:'13:00'}).times.a.trail).toBe('13:15');
  rows[0]={...rows[0],duration:45};
  const r=calculateSchedule(rows,{...config,trailStart:'13:00'});
  expect(r.times.w.trailEnd).toBe('13:15');expect(r.times.a.trail).toBe('13:15');expect(r.warnings.join(' ')).toContain('Conflict tussen vaste');
 });
 it('produces the requested five 6+3 minute pairs while dressage stays independent',()=>{
  const r=calculateSchedule([1,2,3,4,5].map(n=>entry(String(n))),paired);
  expect(Object.values(r.times).map(t=>[t.trail,t.speed])).toEqual([['13:00','13:06'],['13:09','13:15'],['13:18','13:24'],['13:27','13:33'],['13:36','13:42']]);
  expect(r.times['5'].dressuur).toBe('09:28');expect(r.warnings).toEqual([]);
 });
 it('does not reserve a speed interval for WE0/WE1 or excluded components',()=>{
  const r=calculateSchedule([entry('a','WE0'),entry('b','WE1'),entry('c'),entry('d','WE3')],{...paired,classComponents:{WE3:['dressuur','trail']}});
  expect(r.times.a).toMatchObject({trail:'13:00',speed:''});expect(r.times.b).toMatchObject({trail:'13:06',speed:''});
  expect(r.times.c).toMatchObject({trail:'13:12',speed:'13:18'});expect(r.times.d).toMatchObject({trail:'13:21',speed:''});
 });
 it('retains per-class overrides and correctly crosses between planning modes',()=>{
  const rows=[entry('a'),entry('b','WE3'),entry('c','WE4'),entry('d','WE4')];
  const r=calculateSchedule(rows,{...paired,classTrailModes:{WE3:'separate'},klasseStartTimes:{WE3:{trail:'14:00',speed:'14:30'},WE4:{trail:'15:00',speed:'16:00'}}});
  expect(r.times.a).toMatchObject({trail:'13:00',speed:'13:06'});expect(r.times.b).toMatchObject({trail:'14:00',speed:'14:30'});
  expect(r.times.c).toMatchObject({trail:'15:00',speed:'15:06'});expect(r.times.d).toMatchObject({trail:'15:09',speed:'15:15'});
  expect(r.information.join(' ')).toContain('handmatige Speedtrailstart');expect(r.warnings).toEqual([]);
  expect(calculateSchedule([entry('a')],{...paired,klasseStartTimes:{WE2:{trail:'10:00'}}}).times.a.trail).toBe('10:00');
 });
 it('reserves a shared pause once and keeps selected block times aligned',()=>{
  for(const block of [{id:'p',type:'break',duration:10},walk('p',{components:['trail','speed']})]){
   const r=calculateSchedule([entry('a'),block,entry('b')],paired);
   expect(r.times.p).toMatchObject({trail:'13:09',trailEnd:'13:19',speed:'13:09',speedEnd:'13:19'});
   expect(r.times.b).toMatchObject({trail:'13:19',speed:'13:25'});
  }
  const r=calculateSchedule([walk('p',{components:['trail']}),walk('q',{components:['speed'],duration:5}),entry('a')],{...paired,klasseStartTimes:{WE2:{trail:'13:00'}}});
  expect(r.times.a).toMatchObject({trail:'13:15',speed:'13:21'});expect(r.times.p.speed).toBe('');
 });
 it('respects fixed windows in either phase without inserting a gap inside a pair',()=>{
  const before=calculateSchedule([fixed('w'),entry('a')],paired);expect(before.times.a.trail).toBe('13:00');
  const r=calculateSchedule([entry('a'),fixed('w','13:08',12,{components:['speed']}),entry('b')],paired);
  expect(r.times.a).toMatchObject({trail:'13:14',speed:'13:20'});expect(r.times.b).toMatchObject({trail:'13:23',speed:'13:29'});
  expect(r.times.w).toMatchObject({trail:'',speed:'13:08',speedEnd:'13:20'});
  expect(r.warnings.some(w=>w.startsWith('Overlap'))).toBe(false);
 });
 it('does not double count a fixed reservation followed by an automatic pause and class anchor',()=>{
  const r=calculateSchedule([fixed('w','13:00',20,{components:['trail','speed']}),walk('p',{components:['trail','speed']}),entry('a')],{...paired,klasseStartTimes:{WE2:{trail:'13:00'}}});
  expect(r.times.p).toMatchObject({trail:'13:20',trailEnd:'13:30'});expect(r.times.a).toMatchObject({trail:'13:30',speed:'13:36'});
 });
 it('still warns about real rider conflicts but accepts exactly adjacent components',()=>{
  const r=calculateSchedule([entry('a')],{...paired,dressuurStart:'13:01'});
  expect(r.warnings.join(' ')).toContain('Overlap voor');expect(calculateSchedule([entry('a')],paired).warnings).toEqual([]);
 });
 it('validates new fields and keeps normalized defaults backwards compatible',()=>{
  expect(normalizeSchedule({})).toMatchObject({trailMode:'separate',classTrailModes:{}});
  expect(()=>validateSchedule([fixed('w','25:00')],config)).toThrow('begintijd');
  expect(()=>validateSchedule([],{...config,classTrailModes:{WE2:'other'}})).toThrow('planningswijze');
  expect(()=>validateSchedule([fixed('w')],paired)).not.toThrow();
 });
});

describe('class interval overrides',()=>{
 const overrides={WE4:{dressuur:9,trail:10,speed:5},WE2:{dressuur:8,trail:8,speed:4},WE1:{trail:6}};
 const rows=[entry('a','WE4'),entry('b','WE4'),entry('c','WE2'),entry('d','WE2'),entry('e','WE1'),entry('f','WE1')];
 it('uses the duration of each combination at class transitions in combined planning',()=>{
  const t=times(rows,{trailMode:'combined',classIntervals:overrides});
  expect(rows.map(r=>[t[r.id].trail,t[r.id].speed])).toEqual([['10:00','10:10'],['10:15','10:25'],['10:30','10:38'],['10:42','10:50'],['10:54',''],['11:00','']]);
  expect(t.c.dressuur).toBe('09:18');expect(t.e.dressuur).toBe('09:34');
 });
 it('uses overrides in separate planning and falls back when removed',()=>{
  expect(times(rows,{classIntervals:overrides}).c).toMatchObject({trail:'10:20',speed:'11:10'});
  expect(times(rows,{classIntervals:{}}).b).toMatchObject({dressuur:'09:07',trail:'10:06',speed:'11:03'});
  expect(times([entry('a','WE2 - Jeugd'),entry('b','WE2')],{classIntervals:{we2:{trail:8}}}).b.trail).toBe('10:08');
 });
 it('keeps fixed walks, breaks and manual starts with the actual class durations',()=>{
  const t=times([entry('a','WE4'),{id:'p',type:'break',duration:5,components:['trail','speed']},entry('b','WE2'),{id:'w',type:'walk',duration:20,startMode:'fixed',fixedStart:'10:25',components:['trail','speed']},entry('c','WE2')],{trailMode:'combined',classIntervals:overrides});
  expect(t.a.speed).toBe('10:10');expect(t.p.trail).toBe('10:15');expect(t.b.trail).toBe('10:45');expect(t.b.speed).toBe('10:53');expect(t.c.trail).toBe('10:57');
  const result=calculateSchedule([entry('a','WE4'),entry('b','WE2')],{...config,classIntervals:overrides,klasseStartTimes:{WE2:{trail:'10:05'}}});
  expect(result.warnings.join(' ')).toContain('10:10');
 });
 it('rejects invalid overrides without changing existing settings',()=>{
  for(const trail of [0,-1,1.5,'x']) expect(()=>validateSchedule(rows,{...config,classIntervals:{WE2:{trail}}})).toThrow('interval');
  expect(()=>validateSchedule(rows,{...config,classIntervals:{WE2:{}}})).not.toThrow();
 });
});
