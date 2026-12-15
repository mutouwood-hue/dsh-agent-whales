/** Host adapter for project-scoped experiences. */
import { createExperienceStore } from './experiences.js';

export function createExperienceHost(options = {}) {
	const root = options.root || options.dataRoot;
	const readProjectStore = options.readProjectStore;
	if (typeof readProjectStore !== 'function') throw new Error('experience host.readProjectStore is required');
	const store = createExperienceStore({
		root,
		now: options.now,
		id: options.id,
		canAccessProject(projectId, sessionId) {
			const read = readProjectStore();
			const project = read && read.store && read.store.projects && read.store.projects[projectId];
			if (!project) return false;
			if (project.mainSessionId === sessionId) return project;
			return Array.isArray(project.members) && project.members.some((member) => member && member.sessionId === sessionId) ? project : false;
		},
		isProjectMain(projectId, sessionId) {
			const read = readProjectStore();
			const project = read && read.store && read.store.projects && read.store.projects[projectId];
			return Boolean(project && project.mainSessionId === sessionId);
		}
	});
	return store;
}
