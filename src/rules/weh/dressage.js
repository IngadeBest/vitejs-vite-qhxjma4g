import data from './dressageData.json';
import { requireClass } from './classes.js';
import { scoreMarks, weightedMaximum } from './scoring.js';
export const DRESSAGE_TESTS = data;
export function dressageTest(klasse, version) {
 const test = DRESSAGE_TESTS[requireClass(klasse).dressageTestId];
 if (version && version !== test.version) throw new Error(`Onbekende proefversie ${version}; gebruik het opgeslagen protocol of laat de beheerder de proef controleren.`);
 return test;
}
export function dressageMaximum(klasse, version) {
 const test = dressageTest(klasse, version), maximum = weightedMaximum(test.items);
 if (maximum !== test.maximum) throw new Error('Berekend dressuurmaximum wijkt af van het officiële protocol.');
 return maximum;
}
export function scoreDressage(klasse, marks, options) { return scoreMarks(dressageTest(klasse).items, marks, options); }
export function dressageRows(klasse) {
 return dressageTest(klasse).items.map(item => [item.letters, item.text, '', item.criteria, { number: item.number, kind: item.kind, coefficient: item.coefficient }]);
}

// Additional execution instructions printed on the official forms (checked 07-12-2026).
export function dressageExecutionNotes(klasse) {
 const code = requireClass(klasse).code;
 if (['we0','we1'].includes(code)) return 'Doorzitten of lichtrijden toegestaan; niet wisselen binnen een figuur.';
 if (['we2','we2p'].includes(code)) return 'Draf doorzitten.';
 if (code === 'junior') return 'Beide handen gebruiken om de teugels vast te houden (vier teugels volgens het officiële formulier).';
 if (['we4','yr'].includes(code)) return 'Gebruik de gehele rijbaan.';
 return '';
}
