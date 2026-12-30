// Each subject's own motion scenes: what a pull uncovers and what plays while its page loads.
import { AREA_COURSES, type SubjectArea } from '@app/shared';
import { loaders, pulls } from '@app/ui/motion';

export const AREA_PULL: Record<SubjectArea, pulls.PullLook> = { maths: pulls.sine, physics: pulls.prism, chemistry: pulls.titrate, biology: pulls.mitosis };
export const AREA_LOADER: Record<SubjectArea, loaders.LoaderLook> = { maths: loaders.ruler, physics: loaders.springs, chemistry: loaders.tubes, biology: loaders.pod };

/** The subject of a course id, or of a concept or lesson id: their first segment is the course ('chemistry/…'). */
export const areaOf = (id?: string | null) => AREA_COURSES.find((x) => x.id === id?.split('/')[0])?.area;

let turn = Math.floor(Math.random() * AREA_COURSES.length);
/** Pages that belong to no one subject take the four in turn. */
export const nextArea = () => AREA_COURSES[turn++ % AREA_COURSES.length].area;
