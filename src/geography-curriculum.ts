import type { CourseStage } from './curriculum';

/** Planned reading curricula; deliberately separate from interactive GIS mastery. */
export type GeographySubjectId = string;
export type GeographyUnit = { title: string; outcome: string; hours: number };
export type GeographyCourse = {
  id: string;
  subject: GeographySubjectId;
  title: string;
  stage: CourseStage;
  question: string;
  goals: readonly string[];
  prerequisites: readonly string[];
  units: readonly GeographyUnit[];
  materials: string;
  deliverable: string;
};
export type GeographySubject = {
  id: GeographySubjectId;
  title: string;
  summary: string;
  approach: string;
  criteria: readonly string[];
};

export type Outline = GeographySubject & { topics: readonly GeographyCourse[] };

export const unit = (title: string, outcome: string): GeographyUnit => ({ title, outcome, hours: 2 });

export function geographyCourseHours(course: GeographyCourse) {
  return course.units.reduce((sum, item) => sum + item.hours, 0);
}

export function geographySubjectHref(subject: GeographySubjectId) {
  return `#/curriculum/${subject}`;
}

export function geographyCourseHref(course: GeographyCourse) {
  return `#/geography/${course.subject}/${course.id}`;
}
