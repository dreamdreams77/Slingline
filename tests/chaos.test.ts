import { beforeAll, describe } from 'vitest';
import { initPhysics } from '../src/sim/physics';
import { buildCourse, buildReverse } from '../src/world/levels/course';
import { buildTutorial, buildYard } from '../src/world/levels/training';
import { mash } from './mash';

beforeAll(initPhysics);
describe('mashing the controls', () => {
  mash('course', buildCourse);
  mash('reverse', buildReverse);
  mash('tutorial', buildTutorial);
  mash('yard', buildYard);
});
