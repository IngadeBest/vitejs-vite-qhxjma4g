import { dressageTest, dressageMaximum, dressageExecutionNotes } from './dressage';
import { normalizeComponent, normalizeClass } from './classes';
import { styleMaximum, styleRules } from './styleTrail';
import { validateCourse, obstacleLabel } from './obstacles';
import { WEH_METADATA, SCORING_REVISION } from './metadata';

// Store a copy when the administrator creates a test. Never infer a new version
// or overwrite a historical maximum merely by opening a competition.
export function createTestDefinition({ klasse, onderdeel, customMaximum, reason, course }) {
 const component = normalizeComponent(onderdeel);
 const base = { schemaVersion: 1, rulesVersion: WEH_METADATA.rulebookVersion, scoringRevision: SCORING_REVISION, classCode: normalizeClass(klasse), component };
 if (component === 'Speedtrail') return { ...base, maximum: null };
 if (component === 'Dressuur') {
  const test = dressageTest(klasse), maximum = dressageMaximum(klasse);
  if (customMaximum != null) {
   if (!(Number(customMaximum) > 0) || !Number.isFinite(Number(customMaximum)) || !reason?.trim()) throw new Error('Vul een positief afwijkend maximum en een toelichting in.');
   return { ...base, testId: test.id, testVersion: test.version, maximum: Number(customMaximum), officialMaximum: maximum, custom: true, reason: reason.trim() };
  }
  return { ...base, testId: test.id, testVersion: test.version, maximum, source: test.source, sourceSha256: test.sourceSha256,
   items: test.items.map(item => ({ ...item })), execution: { lettersRequired: test.lettersRequired, handUse: test.handUse, readAloudAllowed: test.readAloudAllowed, timeLimitSeconds: test.timeLimitSeconds, suggestedTimeSeconds: test.suggestedTimeSeconds, notes: dressageExecutionNotes(klasse) } };
 }
 if (component === 'Stijltrail') {
  const check = validateCourse(klasse, component, course || []);
  if (!check.valid) throw new Error(check.errors.join(' '));
  const general = styleRules(klasse).generalPoints;
  return { ...base, maximum: styleMaximum(klasse, course.length), course: [...course],
   items: [...course.map((item, i) => ({ number: i + 1, label: obstacleLabel(item, klasse), coefficient: 1, kind: 'obstacle' })),
    ...general.map((label, i) => ({ number: course.length + i + 1, label, coefficient: 1, kind: 'general' }))] };
 }
 throw new Error('Onbekend wedstrijdonderdeel.');
}

export function storedTestMaximum(test) {
 const value = Number(test.max_score);
 if (!(value > 0) || !Number.isFinite(value)) throw new Error('Proefmaximum ontbreekt. Laat de beheerder de proefinstellingen vastleggen.');
 if (test.scoring_config && value !== test.scoring_config.maximum) throw new Error('Opgeslagen maximum en proefversie spreken elkaar tegen.');
 return value;
}

export function testDescription(test) {
 const definition = test.scoring_config;
 if (!definition) return 'Bestaande proef: opgeslagen maximum behouden; versie niet vastgelegd.';
 return definition.custom ? `Afwijkende proef: ${definition.reason} (officieel maximum ${definition.officialMaximum})` : `${definition.rulesVersion} · proef ${definition.testVersion || definition.component}`;
}
