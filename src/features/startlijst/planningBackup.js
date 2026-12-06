import { isPlanningBlock, validateSchedule } from './scheduling';
const key = (wedstrijdId, scope) => `startlijst_planning_${wedstrijdId}_${scope}`;
export function writePlanningBackup(storage, wedstrijdId, scope, rows, config, timestampKey) {
  const backup={version:1,wedstrijdId,scope,rows,config};
  const text=JSON.stringify(backup);
  if(timestampKey)storage.setItem(`${timestampKey}_planning`,text);
  storage.setItem(key(wedstrijdId,scope),text);
}
export function readPlanningBackup(storage, wedstrijdId, scope, currentRows) {
  const text=storage.getItem(key(wedstrijdId,scope));
  if(!text)throw new Error('Geen lokale planning gevonden voor deze wedstrijd en selectie.');
  const backup=JSON.parse(text);
  if(backup.version!==1||backup.wedstrijdId!==wedstrijdId||backup.scope!==scope||!Array.isArray(backup.rows)||!backup.config)throw new Error('Ongeldige planningsbackup.');
  const current=new Map(currentRows.filter(r=>!isPlanningBlock(r)).map(r=>[String(r.id),r]));
  const saved=backup.rows.filter(r=>!isPlanningBlock(r));
  if(saved.length!==current.size||saved.some(r=>!current.has(String(r.id)))||new Set(saved.map(r=>String(r.id))).size!==saved.length)
    throw new Error('De deelnemers zijn gewijzigd sinds deze backup. Herstel de planning handmatig; deelnemers worden niet toegevoegd of verwijderd.');
  const rows=backup.rows.map(r=>isPlanningBlock(r)?r:current.get(String(r.id)));
  validateSchedule(rows,backup.config);
  return {rows,config:backup.config};
}
