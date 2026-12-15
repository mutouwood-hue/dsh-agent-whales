/** Host adapter for task Git integration: permissions, CAS and durable store writes. */
import { integrateTask } from './git-worktree.js';

function isMain(project, sessionId) {
	return Boolean(project && sessionId && project.mainSessionId === sessionId);
}

function isMember(project, sessionId) {
	if (!project || !sessionId) return false;
	if (project.mainSessionId === sessionId) return true;
	return Array.isArray(project.members) && project.members.some((member) => member && member.sessionId === sessionId);
}

function failure(code, message, details) {
	const error = new Error(message);
	error.integrationCode = code;
	if (details !== undefined) error.integrationDetails = details;
	return error;
}

export function createIntegrationHost(options = {}) {
	const {
		withStoreLock,
		readProjectStore,
		writeStoreFile,
		projectsStoreFile,
		now = Date.now
	} = options;
	for (const [name, value] of Object.entries({ withStoreLock, readProjectStore, writeStoreFile, projectsStoreFile })) {
		if (typeof value !== 'function') throw new Error(`integration host.${name} is required`);
	}

	async function run(input) {
		const projectId = typeof input.projectId === 'string' ? input.projectId.trim() : '';
		const taskId = typeof input.taskId === 'string' ? input.taskId.trim() : '';
		const callerId = typeof input.callerId === 'string' ? input.callerId.trim() : '';
		const action = typeof input.action === 'string' ? input.action : '';
		if (!projectId || !taskId || !callerId) throw failure('INVALID_INPUT', 'projectId, taskId and callerId are required');
		if (!['prepare', 'status', 'review', 'merge', 'rebase', 'teardown'].includes(action)) {
			throw failure('INVALID_ACTION', 'action must be prepare, status, review, merge, rebase or teardown');
		}
		const snapshot = await withStoreLock(() => {
			const read = readProjectStore();
			if (read.readonly) {
				const error = new Error('project store is read-only');
				error.code = 'STORE_READONLY';
				throw error;
			}
			const store = read.store;
			const project = store.projects && store.projects[projectId];
			if (!project) throw failure('PROJECT_NOT_FOUND', 'project not found');
			if (!isMember(project, callerId)) throw failure('FORBIDDEN', 'caller is not a project member');
			const task = store.tasks && store.tasks[taskId];
			if (!task || task.projectId !== projectId || task.status === 'deleted') throw failure('TASK_NOT_FOUND', 'task not found');
			if (action !== 'status') {
				if (!Number.isInteger(input.expectedRevision) || input.expectedRevision < 1) {
					throw failure('INVALID_REVISION', 'expectedRevision must be a positive integer');
				}
				if (task.revision !== input.expectedRevision) {
					throw failure('REVISION_CONFLICT', 'task revision conflict', { latestRevision: task.revision });
				}
			}
			const main = isMain(project, callerId);
			const owner = task.ownerSessionId === callerId;
			if (['merge', 'rebase', 'teardown'].includes(action) && !main) {
				throw failure('FORBIDDEN', 'only the project main session can merge, rebase or tear down a task');
			}
			if (action === 'prepare' && !main && !owner) {
				throw failure('FORBIDDEN', 'only the task owner or project main session can prepare a worktree');
			}
			if (action === 'review') {
				if (task.kind === 'artifact' && !main) {
					throw failure('FORBIDDEN', 'artifact acceptance must be recorded by the project main session');
				}
				if (callerId === task.ownerSessionId) {
					throw failure('FORBIDDEN', 'a task owner cannot submit the independent review for their own task');
				}
			}
			return { task: JSON.parse(JSON.stringify(task)), expectedRevision: task.revision };
		});

		// Git 命令可能耗时数秒：锁外执行，避免阻塞项目内其它短写操作。
		const result = await integrateTask(snapshot.task, action, {
			...(input.options && typeof input.options === 'object' ? input.options : {}),
			taskId,
			now: typeof input.now === 'number' && Number.isFinite(input.now) ? input.now : now(),
			workers: Array.isArray(input.workers) ? input.workers : undefined
		});
		if (result.ok && result.task) {
			await withStoreLock(async () => {
				const read = readProjectStore();
				if (read.readonly) {
					const error = new Error('project store is read-only');
					error.code = 'STORE_READONLY';
					throw error;
				}
				const store = read.store;
				const latest = store.tasks && store.tasks[taskId];
				if (!latest || latest.projectId !== projectId) throw failure('TASK_NOT_FOUND', 'task not found');
				if (latest.revision !== snapshot.expectedRevision) {
					throw failure('REVISION_CONFLICT', 'task changed while Git integration was running', { latestRevision: latest.revision });
				}
				store.tasks[taskId] = result.task;
				const project = store.projects[projectId];
				if (project) project.updatedAt = result.task.updatedAt || now();
				await writeStoreFile(projectsStoreFile(), store);
			});
		}
		return result;
	}

	return { run };
}
