import type { Project } from './projects';

/**
 * Whether a project's details may be shown. `private` projects are still
 * named on /work, but they get no detail page, no repository link, and no
 * Prompt knowledge; only the author-written title and summary are public.
 */
export function isPublic(project: Project): boolean {
  return project.data.visibility === 'public';
}

/** The projects safe to link, feature, or feed to the Prompt bar. */
export function publicProjects(projects: Project[]): Project[] {
  return projects.filter(isPublic);
}
