/** DSH session/workspace adapter for the per-task executor core. */
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createWorkerExecutor } from './executor.js';

function taskMessage(text) {
	return {
		id: randomUUID(),
		role: 'user',
		content: [{ type: 'text', text }],
		source: { kind: 'user' }
	};
}

export function createExecutorHost(options = {}) {
	const {
		ctx,
		get,
		readProjectStore,
		resumeSessionById,
		now = Date.now,
		onEvent
	} = options;
	if (typeof get !== 'function' || typeof readProjectStore !== 'function') {
		throw new Error('executor host requires get and readProjectStore');
	}
	const pendingStart = new Set();
	const started = new Set();
	const sessionTasks = new Map();

	function findTask(taskId) {
		const read = readProjectStore();
		const tasks = read && read.store && read.store.tasks;
		return tasks && tasks[taskId];
	}

	function findTaskBySession(sessionId) {
		const taskId = sessionTasks.get(sessionId);
		return taskId ? findTask(taskId) : undefined;
	}

	function liveAgent(sessionId) {
		const agents = get('agents');
		return agents && typeof agents.get === 'function' ? agents.get(sessionId) : undefined;
	}

	function terminalJobState(status) {
		if (['idle', 'completed', 'complete', 'done', 'succeeded', 'success'].includes(status)) return 'completed';
		if (['failed', 'failure', 'error'].includes(status)) return 'failed';
		if (['cancelled', 'canceled', 'stopped', 'aborted'].includes(status)) return 'cancelled';
		return 'running';
	}

	async function ensureWorkspace(task, workspaceId) {
		if (workspaceId) return workspaceId;
		const registry = get('workspaceRegistry');
		if (!registry || typeof registry.create !== 'function') return undefined;
		const cwd = task && (task.worktree || task.execRoot || task.integration && task.integration.worktreePath);
		if (!cwd) return undefined;
		await mkdir(resolve(cwd), { recursive: true });
		const workspace = await registry.create(resolve(cwd), task && task.subject ? String(task.subject).slice(0, 80) : undefined);
		return workspace && workspace.id !== undefined ? String(workspace.id) : undefined;
	}

	const host = {
		async create({ taskId, agentPreset, workspaceId }) {
			const task = findTask(taskId);
			const resolvedWorkspaceId = await ensureWorkspace(task, workspaceId);
			const controller = get('sessionController');
			if (!controller || typeof controller.create !== 'function') throw new Error('sessionController.create is unavailable');
			const request = {
				...(resolvedWorkspaceId ? { workspaceId: resolvedWorkspaceId } : {}),
				agentPreset: agentPreset || 'dsh-agent-whales-worker-v2'
			};
			const created = await controller.create(request);
			const sessionId = created && typeof created.sessionId === 'string' ? created.sessionId : '';
			if (!sessionId) throw new Error('sessionController.create returned no sessionId');
			sessionTasks.set(sessionId, taskId);
			return { sessionId, workspaceId: resolvedWorkspaceId };
		},
		async resume(sessionId) {
			const result = await resumeSessionById(get, sessionId);
			return { sessionId, live: result.live, resumed: result.resumed };
		},
		async stop(sessionId) {
			pendingStart.delete(sessionId);
			started.delete(sessionId);
			const agent = liveAgent(sessionId);
			if (!agent) return { sessionId, stopped: false };
			if (typeof agent.cancel === 'function') agent.cancel({ kind: 'user' }, { keepInbox: true });
			if (typeof agent.whenIdle === 'function') await agent.whenIdle();
			return { sessionId, stopped: true };
		},
		async interrupt(sessionId, reason) {
			void reason;
			pendingStart.delete(sessionId);
			started.delete(sessionId);
			const agent = liveAgent(sessionId);
			if (!agent) return { sessionId, interrupted: false };
			if (typeof agent.cancel === 'function') agent.cancel({ kind: 'user' }, { keepInbox: true });
			return { sessionId, interrupted: true };
		},
		async sendTask(sessionId, payload) {
			const agent = liveAgent(sessionId);
			if (!agent) throw new Error('worker session is not live: ' + sessionId);
			const text = typeof payload.text === 'string' ? payload.text : '';
			if (!text.trim()) throw new Error('task text is required');
			const taskId = payload.taskId || sessionTasks.get(sessionId) || '';
			sessionTasks.set(sessionId, taskId);
			if (agent.status === 'running') started.add(sessionId);
			else pendingStart.add(sessionId);
			if (typeof agent.followup === 'function') agent.followup(taskMessage(text));
			else if (typeof agent.send === 'function') agent.send(taskMessage(text), 'next-turn', true);
			else throw new Error('worker agent cannot receive a task');
			return { sessionId, jobId: 'agent:' + sessionId };
		},
		async getStatus(sessionId) {
			const agent = liveAgent(sessionId);
			const task = findTaskBySession(sessionId);
			if (!agent) return { sessionId, state: 'stopped', status: 'stopped', progress: task && task.progress, job: { jobId: 'agent:' + sessionId, state: 'cancelled' } };
			if (agent.status === 'running') {
				started.add(sessionId);
				pendingStart.delete(sessionId);
			}
			const waitingForStart = pendingStart.has(sessionId) && !started.has(sessionId);
			const state = waitingForStart ? 'running' : agent.status;
			const jobState = waitingForStart ? 'running' : terminalJobState(agent.status);
			if (jobState !== 'running') {
				pendingStart.delete(sessionId);
				started.delete(sessionId);
			}
			return {
				sessionId,
				state,
				status: agent.status,
				progress: task && task.progress,
				job: { jobId: 'agent:' + sessionId, state: jobState }
			};
		},
		async listJobs() {
			const jobs = get('jobs');
			if (jobs && typeof jobs.list === 'function') {
				try { return await jobs.list(); } catch { return []; }
			}
			return [];
		},
		async cleanupJobs() { return 0; }
	};

	const executor = createWorkerExecutor({ host, now, onEvent });
	function runInput(task, input = {}) {
		const taskId = task && task.taskId;
		if (!taskId) throw new Error('taskId is required');
		const text = typeof input.text === 'string' ? input.text : [
			'开始任务：' + String(task.subject || taskId),
			'任务：' + taskId + ' · revision ' + String(task.revision || 1) + ' · 项目 ' + String(task.projectId || ''),
			task.description ? '\n' + task.description : '',
			task.expectedOutput ? '\n验收产出：' + task.expectedOutput : '',
			Array.isArray(task.writeScopes) && task.writeScopes.length ? '\n写入范围：' + task.writeScopes.join(', ') : '',
			'\n完成后用 whales_task_report 上报；不要等待或轮询。'
		].filter(Boolean).join('\n');
		return {
			taskId,
			projectId: task.projectId,
			sessionId: task.execution && task.execution.sessionId,
			agentPreset: input.agentPreset || 'dsh-agent-whales-worker-v2',
			workspaceId: task.execution && task.execution.workspaceId,
			text,
			requestId: input.requestId || randomUUID(),
			autoConfig: input.autoConfig,
			depth: input.depth,
			signal: input.signal
		};
	}

	return {
		executor,
		dispatch(task, input = {}) {
			const payload = runInput(task, input);
			void executor.runTask(payload).catch(() => {});
			return { started: true, requestId: payload.requestId };
		},
		dispatchAndWait(task, input = {}) {
			return executor.runTask(runInput(task, input));
		}
	};
}
