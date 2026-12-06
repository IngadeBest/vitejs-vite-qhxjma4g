import { expect, it } from 'vitest';
import { calculateSchedule } from './scheduling';
import { scheduleDiagnostics } from './scheduleDiagnostics';
const entry = (id, klasse = 'WE2') => ({ id, type: 'entry', klasse, ruiter: `Ruiter ${id}`, paard: `Paard ${id}`, startnummer: id });
const config = { scheduleVersion: 2, enabledComponents: ['dressuur'], dressuurStart: '09:00', dressuurInterval: 7 };
const fixed = { id: 'walk', type: 'walk', startMode: 'fixed', fixedStart: '09:07', duration: 10, components: ['dressuur'] };

it('summarizes a whole early class once with both classes, requested time and earliest start, without mutating settings', () => {
  const rows = [entry('a'), entry('b'), entry('c','WE3'), entry('d','WE3')];
  const settings = { ...config, klasseStartTimes: { WE3: { dressuur: '09:00' } } };
  const before = JSON.stringify({rows,settings});
  const result = calculateSchedule(rows, settings);
  expect(result.times.c.dressuur).toBe('09:00');
  expect(result.conflicts).toHaveLength(1);
  expect(result.warnings[0]).toContain('ingesteld 09:00, eerst mogelijke start 09:14');
  expect(result.warnings[0]).toContain('Betrokken klassen: WE3, WE2');
  expect(result.conflicts[0].corrections).toEqual([{klasse:'WE3',component:'dressuur',value:'09:14'}]);
  expect(JSON.stringify({rows,settings})).toBe(before);
  expect(calculateSchedule(rows, {...settings, klasseStartTimes:{WE3:{dressuur:'09:14'}}}).warnings).toEqual([]);
});

it('groups several affected components of a class and keeps unrelated cross-component overlaps', () => {
  const result = calculateSchedule([entry('a'),entry('b','WE3')], {...config,enabledComponents:['dressuur','trail'],trailStart:'09:00',trailInterval:6,klasseStartTimes:{WE3:{dressuur:'09:00',trail:'09:00'}}});
  expect(result.conflicts.filter(c=>c.type==='class-start')).toHaveLength(1);
  expect(result.conflicts.find(c=>c.type==='class-start').corrections).toHaveLength(2);
  expect(result.conflicts.filter(c=>c.type==='overlap')).toHaveLength(2);
});

it('describes both combinations, component names, numbers and windows for an individual collision', () => {
  const a={row:entry('17'),key:'trail',label:'Stijltrail',start:600,end:606};
  const b={row:entry('42'),key:'trail',label:'Stijltrail',start:603,end:609};
  const result=scheduleDiagnostics([a,b],[]);
  expect(result.warnings).toEqual(['Overlap voor Ruiter 17 / Paard 17 (startnummer 17): Stijltrail 10:00–10:06 en Ruiter 42 / Paard 42 (startnummer 42): Stijltrail 10:03–10:09.']);
  expect(scheduleDiagnostics([a,{...b,start:606}],[]).warnings).toEqual([]);
});

it('reports fixed-window corrections only as information and preserves the manual time', () => {
  const settings={...config,klasseStartTimes:{WE3:{dressuur:'09:03'}}};
  const result=calculateSchedule([entry('a'),entry('b','WE3'),fixed],settings);
  expect(result.times.b.dressuur).toBe('09:17');
  expect(result.warnings).toEqual([]);
  expect(result.information).toHaveLength(1);
  expect(result.information[0]).toContain('09:03 verschoven naar 09:17');
  expect(settings.klasseStartTimes.WE3.dressuur).toBe('09:03');
});

it('suggests a class correction that also respects a fixed reservation', () => {
  const settings={...config,klasseStartTimes:{WE3:{dressuur:'08:59'}}};
  const rows=[entry('a'),entry('b','WE3'),fixed];
  const result=calculateSchedule(rows,settings);
  expect(result.conflicts[0].corrections[0].value).toBe('09:17');
  expect(calculateSchedule(rows,{...settings,klasseStartTimes:{WE3:{dressuur:'09:17'}}}).warnings).toEqual([]);
});

it('subtracts the existing automatic pause offset from the suggested setting without double counting it', () => {
  const rows=[entry('a'),{id:'p',type:'break',duration:10,components:['dressuur']},entry('b','WE3')];
  const settings={...config,klasseStartTimes:{WE3:{dressuur:'08:59'}}};
  const result=calculateSchedule(rows,settings);
  expect(result.conflicts[0].corrections[0].value).toBe('09:07');
  const corrected=calculateSchedule(rows,{...settings,klasseStartTimes:{WE3:{dressuur:'09:07'}}});
  expect(corrected.times.b.dressuur).toBe('09:17');expect(corrected.warnings).toEqual([]);
});

it('reports a resolved combined-class conflict as information while retaining actual rider overlaps', () => {
  const settings={...config,enabledComponents:['dressuur','trail','speed'],trailStart:'13:00',trailInterval:6,speedInterval:3,trailMode:'combined',klasseStartTimes:{WE3:{trail:'13:00'}}};
  const rows=[entry('a'),entry('b','WE3')];
  const result=calculateSchedule(rows,settings);
  expect(result.times.b.trail).toBe('13:09');expect(result.warnings).toEqual([]);
  expect(result.information.join(' ')).toContain('verschoven naar 13:09');
  const overlapping=calculateSchedule(rows,{...settings,dressuurStart:'13:00'});
  expect(overlapping.conflicts.some(c=>c.type==='overlap')).toBe(true);
  expect(overlapping.information).toEqual(result.information);
});

it('does not offer an unsafe correction when a legacy class start is reused after another class',()=>{
 const result=calculateSchedule([entry('a'),entry('b','WE3'),entry('c')],{...config,scheduleVersion:undefined,klasseStartTimes:{WE2:{dressuur:'09:00'},WE3:{dressuur:'10:00'}}});
 expect(result.conflicts.find(c=>c.type==='class-start').corrections).toEqual([]);
 expect(result.times.c.dressuur).toBe('09:00');
});

it('keeps information about an automatic pause-floor correction out of the warnings',()=>{
 const result=calculateSchedule([entry('a'),{id:'p',type:'break',components:['dressuur'],duration:10},entry('b','WE3'),{...fixed,fixedStart:'15:00'}],{...config,klasseStartTimes:{WE3:{dressuur:'08:00'}}});
 expect(result.times.b.dressuur).toBe('09:17');expect(result.warnings).toEqual([]);expect(result.information.join(' ')).toContain('verschoven naar 09:17');
});
