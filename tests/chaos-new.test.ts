import { beforeAll, describe } from 'vitest';
import { initPhysics } from '../src/sim/physics';
import { buildClimb } from '../src/world/levels/climb';
import { buildDaily } from '../src/world/levels/daily';
import { buildStorm } from '../src/world/levels/storm';
import { mash } from './mash';

beforeAll(initPhysics);
describe('mashing the controls', () => {
  mash('climb', buildClimb);
  mash('storm', buildStorm);
  mash('daily A', () => buildDaily('2027-01-05'));
  mash('daily B', () => buildDaily('2027-03-18'));
});
