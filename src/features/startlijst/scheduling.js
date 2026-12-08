import { scheduleDiagnostics } from './scheduleDiagnostics';
import { getClass, normalizeClass } from '../../rules/weh/classes';

export const COMPONENTS = [{ key: 'dressuur', label: 'Dressuur' }, { key: 'trail', label: 'Stijltrail' }, { key: 'speed', label: 'Speedtrail' }];
export const isPlanningBlock = row => ['break', 'walk'].includes(row.type);
export const blockTitle = row => row.type === 'walk' ? 'Traillopen' : 'Pauze';
export const blockClasses = row => row.classes?.length ? row.classes.join(', ') : 'Alle klassen';
export function blockLabel(row) {
  const title = blockTitle(row);
  let label = String(row.label || '').trim();
  while (label.toLowerCase().startsWith(`${title.toLowerCase()}:`)) label = label.slice(title.length + 1).trim();
  return label.toLowerCase() === title.toLowerCase() ? '' : label;
}
export const blockDescription = row => `${blockTitle(row)}${blockLabel(row) ? `: ${blockLabel(row)}` : ''} (${blockClasses(row)})`;
const classKey = value => normalizeClass(value) || String(value || '').trim().toLowerCase();
const classSettings = (settings, klasse) => Object.entries(settings || {}).find(([key]) => classKey(key) === classKey(klasse))?.[1] || {};
const minutes = value => /^([01]\d|2[0-3]):[0-5]\d$/.test(value || '') ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3)) : null;
const clock = value => value == null ? '' : `${String(Math.floor(value / 60) % 24).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;

// Read-through migration: never rewrite a published list merely by opening it.
const canonicalClasses = values => Object.fromEntries(Object.entries(values || {}).map(([key, value]) => {
  const klass = getClass(key);
  return [klass ? (klass.code === 'we0' ? 'WE0' : klass.naam) : key, value];
}));
export function normalizeSchedule(config = {}) {
  const interval = Number(config.interval ?? 6);
  const oldTrailInterval = interval + Number(config.trailOmbouwtijd ?? 0);
  let trailStart = config.trailStart ?? config.stijltrailStart ?? '';
  if (!trailStart && config.trailOffset != null && minutes(config.dressuurStart) != null) trailStart = clock(minutes(config.dressuurStart) + Number(config.trailOffset));
  return {
    ...config,
    dressuurStart: config.dressuurStart ?? '', trailStart,
    speedStart: config.speedStart ?? '',
    dressuurInterval: Number(config.dressuurInterval ?? interval),
    trailInterval: Number(config.trailInterval ?? oldTrailInterval),
    speedInterval: Number(config.speedInterval ?? oldTrailInterval),
    enabledComponents: config.enabledComponents ?? ['dressuur', 'trail', 'speed'],
    klasseStartTimes: canonicalClasses(config.klasseStartTimes),
    classComponents: canonicalClasses(config.classComponents),
    trailMode: config.trailMode ?? 'separate',
    classTrailModes: canonicalClasses(config.classTrailModes),
    classIntervals: canonicalClasses(config.classIntervals),
  };
}
export function intervalFor(config, klasse, key) {
  const value = classSettings(config.classIntervals, klasse)[key];
  return value == null || value === '' ? Number(config[`${key}Interval`]) : Number(value);
}
export function entryComponents(row, config) {
  const allowed = getClass(row.klasse)?.requiredComponents;
  const selected = classSettings(config.classComponents, row.klasse);
  return COMPONENTS.filter(({ key, label }) => config.enabledComponents.includes(key) &&
    (!allowed || allowed.includes(label)) && (!Array.isArray(selected) || selected.includes(key))).map(c => c.key);
}
export function blockMatchesClass(row, klasse) {
  return !klasse || !row.classes?.length || row.classes.some(c => classKey(c) === classKey(klasse));
}
function calculateLegacySchedule(rows, rawConfig) {
  const config = normalizeSchedule(rawConfig);
  const times = {}, warnings = [], information = [], classStarts = [], slots = [];
  const current = Object.fromEntries(COMPONENTS.map(({ key }) => [key, minutes(config[`${key}Start`])]));
  const pending = Object.fromEntries(COMPONENTS.map(({ key }) => [key, 0]));
  const lastClass = {};
  const seen = Object.fromEntries(COMPONENTS.map(({ key }) => [key, new Set()]));
  const available = new Set(rows.filter(r => !isPlanningBlock(r)).flatMap(r => entryComponents(r, config)));
  rows.forEach((row, index) => {
    const result = { type: row.type };
    times[row.id ?? index] = result;
    for (const { key, label } of COMPONENTS) {
      result[key] = ''; result[`${key}End`] = '';
      if (!config.enabledComponents.includes(key)) continue;
      if (isPlanningBlock(row)) {
        const selected = row.components ?? (row.type === 'walk' ? ['trail', 'speed'] : COMPONENTS.map(c => c.key));
        if (!selected.includes(key) || !available.has(key) || (row.classes?.length && !row.classes.some(klasse => entryComponents({ klasse }, config).includes(key)))) continue;
        const duration = Number(row.duration ?? config.pauzeMinuten ?? 15);
        // A leading block can use the next applicable class start as its anchor.
        if (current[key] == null && (row.type === 'walk' || row.components)) {
          const next = rows.slice(index + 1).find(r => !isPlanningBlock(r) && entryComponents(r, config).includes(key));
          if (next) current[key] = minutes(classSettings(config.klasseStartTimes, next.klasse)[key]);
        }
        if (row.type === 'walk' || row.components) pending[key] += Math.max(0, duration);
        if (current[key] != null) {
          result[key] = clock(current[key]);
          current[key] += Math.max(0, duration);
          result[`${key}End`] = clock(current[key]);
        }
        continue;
      }
      if (!entryComponents(row, config).includes(key)) continue;
      const klass = classKey(row.klasse);
      if (!seen[key].has(klass) || (!config.scheduleVersion && lastClass[key] !== klass)) {
        const override = minutes(classSettings(config.klasseStartTimes, row.klasse)[key]);
        // Preserve the existing leading-pause behavior for legacy lists.
        const leadingLegacyPause = !seen[key].size && index > 0 && current[key] != null && !config.scheduleVersion && !pending[key];
        if (override != null && !leadingLegacyPause) {
          classStarts.push({ row, key, requested: override, pending: pending[key], earliest: seen[key].size ? current[key] : null, before: slots.length });
          current[key] = override + pending[key];
        }
        seen[key].add(klass);
      }
      lastClass[key] = klass;
      pending[key] = 0;
      if (current[key] == null) continue;
      result[key] = clock(current[key]);
      const end = current[key] + intervalFor(config, row.klasse, key);
      slots.push({ row, key, label, start: current[key], end });
      current[key] = end;
    }
  });
  return { times, ...scheduleDiagnostics(slots, classStarts, warnings, information) };
}
export function validateSchedule(rows, rawConfig) {
  const config = normalizeSchedule(rawConfig);
  for (const { key, label } of COMPONENTS) {
    if (!Number.isInteger(config[`${key}Interval`]) || config[`${key}Interval`] < 1) throw new Error(`${label}: voer een positief interval in hele minuten in.`);
  }
  for (const [klasse, overrides] of Object.entries(config.classIntervals)) {
    if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) throw new Error('Ongeldige intervallen per klasse.');
    for (const [key, value] of Object.entries(overrides)) {
      if (!COMPONENTS.some(c => c.key === key) || !Number.isInteger(Number(value)) || Number(value) < 1)
        throw new Error(`${klasse}: voer een positief interval in hele minuten in of verwijder de afwijking.`);
    }
  }
  if (!TRAIL_MODES.includes(config.trailMode) || Object.values(config.classTrailModes).some(mode => !TRAIL_MODES.includes(mode))) throw new Error('Kies een geldige planningswijze voor de trailonderdelen.');
  for (const row of rows.filter(isPlanningBlock)) {
    if (row.startMode != null && !['automatic', 'fixed'].includes(row.startMode)) throw new Error('Kies een geldige begintijdmodus voor Traillopen.');
    if (row.startMode === 'fixed' && (row.type !== 'walk' || minutes(row.fixedStart) == null)) throw new Error('Traillopen: voer een geldige vaste begintijd in.');
    if (!Number.isInteger(Number(row.duration)) || Number(row.duration) < 1) throw new Error(`${blockTitle(row)}: voer een positieve duur in hele minuten in.`);
    if (row.components && !row.components.length) throw new Error(`${blockTitle(row)}: selecteer minimaal één wedstrijdonderdeel.`);
  }
}

export const TRAIL_MODES = ['separate', 'combined'];
export const trailModeFor = (config, klasse) => {
  const override = Object.entries(config.classTrailModes || {}).find(([key]) => classKey(key) === classKey(klasse))?.[1];
  return override || config.trailMode || 'separate';
};
export const fixedWalk = row => row.type === 'walk' && row.startMode === 'fixed';
export function walkEndTime(row) {
  const start = minutes(row.fixedStart);
  return start == null || !Number.isFinite(Number(row.duration)) ? '' : clock(start + Number(row.duration));
}

// Existing lists continue through the original engine unless a new feature is explicitly enabled.
// Every view/export still calls this one public function with the complete, unfiltered list.
export function calculateSchedule(rows, rawConfig) {
  const config = normalizeSchedule(rawConfig);
  if (!rows.some(fixedWalk) && config.trailMode !== 'combined' && !Object.values(config.classTrailModes).includes('combined')) {
    return calculateLegacySchedule(rows, rawConfig);
  }
  return calculateAdvancedSchedule(rows, config);
}
function calculateAdvancedSchedule(rows, config) {
  const times = {}, warnings = [], information = [], classStarts = [], slots = [], reservations = [];
  const current = Object.fromEntries(COMPONENTS.map(({key}) => [key, minutes(config[`${key}Start`])]));
  const pending = {dressuur:0,trail:0,speed:0}, floor = {dressuur:null,trail:null,speed:null};
  const seen = Object.fromEntries(COMPONENTS.map(({key}) => [key,new Set()]));
  const used = new Set();
  let jointPending = 0, previousCombined = false;
  const components = row => entryComponents(row, config);
  const combined = row => trailModeFor(config,row.klasse)==='combined' && ['trail','speed'].every(key=>components(row).includes(key));
  const available = new Set(rows.filter(r=>!isPlanningBlock(r)).flatMap(components));
  const blockComponents = row => (row.components ?? (row.type==='walk'?['trail','speed']:COMPONENTS.map(c=>c.key)))
    .filter(key=>config.enabledComponents.includes(key) && available.has(key) && (!row.classes?.length || row.classes.some(klasse=>components({klasse}).includes(key))));
  rows.forEach((row,index)=>{
    times[row.id??index] = {type:row.type,...Object.fromEntries(COMPONENTS.flatMap(({key})=>[[key,''],[`${key}End`,'']]))};
    if (!fixedWalk(row)) return;
    const start=minutes(row.fixedStart), end=start+Number(row.duration);
    if(start==null){warnings.push(`${blockDescription(row)}: vul een geldige vaste begintijd in.`);return;}
    for(const key of blockComponents(row)) {
      times[row.id??index][key]=clock(start); times[row.id??index][`${key}End`]=clock(end);
      reservations.push({row,key,start,end,fixed:true});
    }
  });
  // Fixed windows are reservations even if the display row is moved below participants.
  for(let i=0;i<reservations.length;i++)for(let j=i+1;j<reservations.length;j++){
    const a=reservations[i],b=reservations[j];
    if(a.row!==b.row&&a.key===b.key&&a.start<b.end&&b.start<a.end)
      warnings.push(`Conflict tussen vaste planningsblokken: ${a.row.label||blockTitle(a.row)} en ${b.row.label||blockTitle(b.row)} (${COMPONENTS.find(c=>c.key===a.key).label}).`);
  }
  const reserve=(start,phases,row)=>{
    if(start==null)return null;
    let candidate=start;
    // Each move passes a reservation endpoint. Iterating handles consecutive/overlapping windows.
    for(let n=0;n<=reservations.length;n++){
      let next=candidate;
      for(const phase of phases)for(const block of reservations){
        if(block.row===row||block.key!==phase.key)continue;
        if(candidate+phase.offset<block.end && block.start<candidate+phase.offset+phase.duration)
          next=Math.max(next,block.end-phase.offset);
      }
      if(next===candidate)break;
      candidate=next;
    }
    if(candidate!==start)information.push(`${isPlanningBlock(row)?blockDescription(row):`${row.ruiter||'Deelnemer'} / ${row.paard||''}`}: geplande start ${clock(start)} verschoven naar ${clock(candidate)} vanwege een planningsblok.`);
    return candidate;
  };
  const nextEntry=index=>rows.slice(index+1).find(r=>!isPlanningBlock(r)&&components(r).some(key=>key==='trail'||key==='speed'));
  const anchor=(key,row)=>{
    const klass=classKey(row.klasse);
    if(!seen[key].has(klass)){
      const override=minutes(classSettings(config.klasseStartTimes,row.klasse)[key]);
      if(override!=null){
        const planned=override+pending[key];
        classStarts.push({ row, key, requested: override, pending: pending[key], earliest: used.has(key) ? current[key] : null, before: slots.length });
        current[key]=Math.max(planned,floor[key]??planned);
        if (current[key] > planned) information.push(`${COMPONENTS.find(c => c.key === key).label}: klasse ${row.klasse}, geplande start ${clock(planned)} verschoven naar ${clock(current[key])} vanwege een planningsblok.`);
      }
      seen[key].add(klass);
    }
    pending[key]=0;floor[key]=null;
    return current[key];
  };
  const slot=(row,key,start)=>{
    if(start==null)return;
    times[row.id][key]=clock(start);
    const end=start+intervalFor(config,row.klasse,key);
    slots.push({row,key,label:COMPONENTS.find(c=>c.key===key).label,start,end});
    current[key]=end;used.add(key);
  };
  rows.forEach((original,index)=>{
    const row=original.id==null?{...original,id:index}:original;
    const result=times[row.id];
    if(fixedWalk(row))return;
    if(isPlanningBlock(row)){
      const keys=blockComponents(row),duration=Math.max(0,Number(row.duration??config.pauzeMinuten??15));
      const next=nextEntry(index),joint=keys.some(k=>k==='trail'||k==='speed')&&(next?combined(next):previousCombined);
      if(joint){
        const trailKeys=keys.filter(k=>k==='trail'||k==='speed');
        let start=current.trail??(next?minutes(classSettings(config.klasseStartTimes,next.klasse).trail):null);
        if(start!=null)start=Math.max(start,used.has('speed')?current.speed??start:start,floor.speed??start);
        start=reserve(start,trailKeys.map(key=>({key,offset:0,duration})),row);
        if(start!=null){
          for(const key of trailKeys){result[key]=clock(start);result[`${key}End`]=clock(start+duration);reservations.push({row,key,start,end:start+duration});}
          current.trail=current.speed=start+duration;
          floor.trail=floor.speed=start+duration;
        }
        pending.trail+=duration;pending.speed+=duration;jointPending+=duration;
      }
      for(const key of keys.filter(key=>!joint||key==='dressuur')){
        if(current[key]==null){
          const nextForKey=rows.slice(index+1).find(r=>!isPlanningBlock(r)&&components(r).includes(key));
          if(nextForKey)current[key]=minutes(classSettings(config.klasseStartTimes,nextForKey.klasse)[key]);
        }
        const start=reserve(current[key],[{key,offset:0,duration}],row);
        pending[key]+=duration;
        if(start!=null){result[key]=clock(start);result[`${key}End`]=clock(start+duration);current[key]=floor[key]=start+duration;reservations.push({row,key,start,end:start+duration});}
      }
      return;
    }
    const active=components(row);
    if(active.includes('dressuur'))slot(row,'dressuur',reserve(anchor('dressuur',row),[{key:'dressuur',offset:0,duration:intervalFor(config,row.klasse,'dressuur')}],row));
    if(combined(row)){
      const klass=classKey(row.klasse),override=!seen.trail.has(klass)?minutes(classSettings(config.klasseStartTimes,row.klasse).trail):null;
      let start=override==null?current.trail:override+jointPending;
      const earliest=Math.max(used.has('trail')?current.trail??0:0,used.has('speed')?current.speed??0:0,floor.trail??0,floor.speed??0);
      if(start!=null&&start<earliest){information.push(`Gecombineerde trail: start van klasse ${row.klasse} verschoven naar ${clock(earliest)} om het vorige blok af te ronden.`);start=earliest;}
      if(!seen.speed.has(klass)&&minutes(classSettings(config.klasseStartTimes,row.klasse).speed)!=null)
        information.push(`${row.klasse}: de opgeslagen handmatige Speedtrailstart wordt niet gebruikt; Speedtrail volgt automatisch op Stijltrail.`);
      start=reserve(start,[{key:'trail',offset:0,duration:intervalFor(config,row.klasse,'trail')},{key:'speed',offset:intervalFor(config,row.klasse,'trail'),duration:intervalFor(config,row.klasse,'speed')}],row);
      if(start!=null){slot(row,'trail',start);slot(row,'speed',start+intervalFor(config,row.klasse,'trail'));current.trail=current.speed;}
      for(const key of ['trail','speed']){seen[key].add(klass);pending[key]=0;floor[key]=null;}
      jointPending=0;previousCombined=true;
    }else{
      for(const key of active.filter(key=>key!=='dressuur'))slot(row,key,reserve(anchor(key,row),[{key,offset:0,duration:intervalFor(config,row.klasse,key)}],row));
      jointPending=0;previousCombined=false;
    }
  });
  return { times, ...scheduleDiagnostics(slots, classStarts, warnings, information, reservations) };
}
