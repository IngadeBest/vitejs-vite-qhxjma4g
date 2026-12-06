// Compatibility artifact only. The runtime catalog lives in rules/weh/obstacles.js.
import { writeFileSync } from 'node:fs';
import { CLASSES } from '../src/rules/weh/classes.js';
import { obstacleOptions } from '../src/rules/weh/obstacles.js';
writeFileSync(new URL('../src/data/obstakels.json', import.meta.url), JSON.stringify(Object.fromEntries(CLASSES.map(c=>[c.labelKey,obstacleOptions(c.code)])),null,2)+'\n');
