import type { LevelSim } from './types';
import type { BuiltLevel } from './kit';
import { buildClimb } from './levels/climb';
import { buildCourse, buildReverse } from './levels/course';
import { buildDaily } from './levels/daily';
import { buildStorm } from './levels/storm';
import { buildTutorial, buildYard } from './levels/training';

export type LevelId = 'course' | 'climb' | 'storm' | 'reverse' | 'daily' | 'tutorial' | 'yard';
export interface Entry { id: LevelId; name: string; line: string; medals: NonNullable<LevelSim['medals']>; sections: string[] }

/** What the menu needs to know without building a single wall. Tests hold it to the real thing. */
export const COURSES: Entry[] = [
  { id: 'course', name: 'Coral Meridian', line: 'Arches, spindles and one enormous catch', medals: { gold: 38, silver: 52, bronze: 78 }, sections: ['The Cradle', 'The Spindles', 'The Plunge'] },
  { id: 'climb', name: 'Sunspire', line: 'Up and around one tower. Draw the line and fire yourself', medals: { gold: 36, silver: 52, bronze: 85 }, sections: ['The Foot', 'The Lift', 'The Flank', 'The Crown'] },
  { id: 'reverse', name: 'Meridian Reversed', line: 'The way home starts with the catch and dives off the tower', medals: { gold: 35, silver: 49, bronze: 78 }, sections: ['The Catch', 'The Dive', 'The Cradle'] },
  { id: 'storm', name: 'Stormreach', line: 'Crosswinds, wheels, and sockets that will not hold', medals: { gold: 36, silver: 52, bronze: 85 }, sections: ['The Breakwater', 'The Mill', 'The Eye', 'Landfall'] },
];
export const DAILY_SECTIONS = ['The Cast', 'The Reach', 'The Turn', 'The Last Throw'];
export const entry = (id: LevelId) => COURSES.find((c) => c.id === id);

export const BUILD: Record<LevelId, (day?: string) => BuiltLevel> = { course: buildCourse, climb: buildClimb, storm: buildStorm, reverse: buildReverse, daily: buildDaily, tutorial: buildTutorial, yard: buildYard };
