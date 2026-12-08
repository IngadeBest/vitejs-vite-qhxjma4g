import {it,expect,beforeEach} from 'vitest';
import {writePlanningBackup,readPlanningBackup} from './planningBackup';
const config={trailStart:'13:00',trailMode:'combined',classTrailModes:{WE3:'separate'},classIntervals:{WE4:{trail:10,speed:5}}};
const rows=[{id:'p',type:'walk',duration:20,startMode:'fixed',fixedStart:'12:30',classes:[],components:['trail','speed']},{id:'a',type:'entry',ruiter:'Ruiter',paard:'Paard',klasse:'WE2',startnummer:'007'}];
beforeEach(()=>localStorage.clear());
it('restores fixed timing, modes and order while retaining current participant records',()=>{
 writePlanningBackup(localStorage,'sat','all',rows,config,'backup1');
 const current=[{...rows[1],ruiter:'Verbeterde naam'}];
 const restored=readPlanningBackup(localStorage,'sat','all',current);
 expect(restored.config).toEqual(config);expect(restored.rows[0]).toEqual(rows[0]);expect(restored.rows[1]).toBe(current[0]);
 expect(JSON.parse(localStorage.getItem('backup1_planning')).rows[1].ruiter).toBe('Ruiter');
 expect(()=>readPlanningBackup(localStorage,'sun','all',current)).toThrow('Geen lokale');
 expect(()=>readPlanningBackup(localStorage,'sat','WE2',current)).toThrow('Geen lokale');
});
it('does not resurrect removed participants or discard new ones during recovery',()=>{
 writePlanningBackup(localStorage,'sat','all',rows,config);
 expect(()=>readPlanningBackup(localStorage,'sat','all',[])).toThrow('deelnemers zijn gewijzigd');
 expect(()=>readPlanningBackup(localStorage,'sat','all',[rows[1],{...rows[1],id:'b'}])).toThrow('deelnemers zijn gewijzigd');
});
