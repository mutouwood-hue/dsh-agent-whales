/** Host adapter: project Source config -> read-only connectors -> candidate events. */
import {
	createSourceManager,
	createSourceState,
	createGithubSource,
	createWorkspaceSource,
	createMspSource,
	createLarkSource
} from './sources/index.js';

const SOURCE_KINDS = ['github', 'workspace', 'msp', 'feishu'];
const SENSITIVE_CONFIG_KEY = /(?:token|secret|password|passwd|authorization|credential|api[-_]?key|cookie)/i;

export function sanitizeSourceConfig(value) {
	if (Array.isArray(value)) return value.map(sanitizeSourceConfig);
	if (!isObject(value)) return value;
	const output = {};
	for (const [key, item] of Object.entries(value)) {
		if (SENSITIVE_CONFIG_KEY.test(key)) continue;
		output[key] = sanitizeSourceConfig(item);
	}
	return output;
}

function isObject(value) {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function configKey(projectId, kind) {
	return `${projectId}:${kind}`;
}

export function createSourceHost(options = {}) {
	const {
		ctx,
		get,
		readProjectStore,
		ingestEvent,
		env = process.env,
		settings,
		now = Date.now,
		intervalMs = 30000
	} = options;
	if (typeof readProjectStore !== 'function' || typeof ingestEvent !== 'function') {
		throw new Error('source host requires readProjectStore and ingestEvent');
	}
	let manager = createSourceManager({ now, onEvent: forwardEvent });
	let registered = new Map();
	let timer = null;
	let started = false;
	let polling = false;

	function forwardEvent(event) {
		return ingestEvent(ctx, {
			source: event.sourceId.includes(':') ? event.sourceId.slice(event.sourceId.lastIndexOf(':') + 1) : event.sourceId,
			kind: 'source.candidate',
			text: event.recommendation && event.recommendation.description
				? event.recommendation.description
				: (event.summary || event.title),
			evidence: event.url || (event.resource && event.resource.url) || event.id,
			projectId: event.projectId || null,
			sourceId: event.sourceId,
			sourceEventId: event.id,
			actor: event.actor && (event.actor.displayName || event.actor.id) || '',
			threadKey: event.resource && event.resource.id || '',
			channel: event.sourceId,
			dedupeKey: `${event.sourceId}:${event.id}`,
			meta: {
				title: event.title,
				summary: event.summary,
				resource: event.resource,
				recommendation: event.recommendation,
				occurredAt: event.occurredAt,
				metadata: event.metadata
			},
			policy: {
				recommendation: 'review',
				reason: event.recommendation && event.recommendation.reason || 'external source candidate requires human confirmation',
				autoCreate: false,
				requiresConfirmation: true
			}
		});
	}

	function sourceConfigs() {
		const read = readProjectStore();
		const store = read && read.store ? read.store : {};
		const projects = store.projects && typeof store.projects === 'object' ? store.projects : {};
		const configs = new Map();
		for (const [projectId, project] of Object.entries(projects)) {
			const sources = project && project.sources && typeof project.sources === 'object' ? project.sources : {};
			for (const kind of SOURCE_KINDS) {
				const config = sources[kind];
				if (!isObject(config) || config.enabled !== true) continue;
				configs.set(configKey(projectId, kind), { projectId, kind, config });
			}
		}
		return configs;
	}

	function buildSource(projectId, kind, rawConfig) {
		const config = sanitizeSourceConfig(rawConfig);
		const id = configKey(projectId, kind);
		if (kind === 'github') {
			return createGithubSource({
				id,
				projectId,
				owner: config.owner,
				repo: config.repo,
				apiBaseUrl: config.apiBaseUrl,
				perPage: config.perPage,
				maxPages: config.maxPages,
				maxCommentPages: config.maxCommentPages,
				maxCiPullRequests: config.maxCiPullRequests,
				include: config.include
			}, { env, settings, now });
		}
		if (kind === 'workspace') {
			return createWorkspaceSource({
				id,
				projectId,
				roots: config.roots,
				stateDir: config.stateDir,
				ignore: config.ignore,
				debounceMs: config.debounceMs
			}, { env, settings, now });
		}
		if (kind === 'msp') {
			return createMspSource({
				id,
				projectId,
				baseUrl: config.baseUrl,
				path: config.path,
				pageSize: config.pageSize,
				maxPages: config.maxPages,
				authStyle: config.authStyle,
				apiKeyHeader: config.apiKeyHeader
			}, { env, settings, now });
		}
		return createLarkSource({
			id,
			projectId,
			apiBaseUrl: config.apiBaseUrl,
			chatIds: config.chatIds,
			pageSize: config.pageSize,
			maxPages: config.maxPages
		}, { env, settings, now });
	}

	async function sync() {
		const next = sourceConfigs();
		const nextKey = JSON.stringify(Array.from(next.entries()).map(([key, value]) => [key, value.config]));
		const previousKey = JSON.stringify(Array.from(registered.entries()).map(([key, value]) => [key, value.config]));
		if (nextKey === previousKey) return { changed: false, sources: manager.ids() };
		const previousSnapshot = manager.snapshot();
		try { await manager.stop(); } catch { /* keep replacing the manager */ }
		const initial = { cursors: {}, dedupe: [] };
		for (const state of Object.values(previousSnapshot || {})) {
			if (state && state.cursors && typeof state.cursors === 'object') Object.assign(initial.cursors, state.cursors);
			if (state && Array.isArray(state.dedupe)) initial.dedupe.push(...state.dedupe);
		}
		manager = createSourceManager({
			now,
			state: createSourceState({ initial, now }),
			onEvent: forwardEvent
		});
		registered = new Map();
		for (const [key, item] of next.entries()) {
			const safeConfig = sanitizeSourceConfig(item.config);
			try {
				const source = buildSource(item.projectId, item.kind, safeConfig);
				manager.register(source);
				registered.set(key, { projectId: item.projectId, kind: item.kind, config: safeConfig, source });
			} catch (error) {
				registered.set(key, { projectId: item.projectId, kind: item.kind, config: safeConfig, error: error instanceof Error ? error.message : String(error) });
			}
		}
		if (started) await manager.startAll();
		return { changed: true, sources: manager.ids() };
	}

	async function start() {
		if (started) return;
		started = true;
		await sync();
		await manager.startAll();
		if (timer === null) {
			timer = setInterval(() => { void poll(); }, Math.max(1000, intervalMs));
			if (timer && typeof timer.unref === 'function') timer.unref();
		}
	}

	async function poll() {
		if (polling) return [];
		polling = true;
		try {
			await sync();
			return await manager.pollAll();
		} finally {
			polling = false;
		}
	}

	async function stop() {
		started = false;
		if (timer !== null) clearInterval(timer);
		timer = null;
		await manager.stop();
	}

	return {
		start,
		poll,
		stop,
		sync,
		ids: () => manager.ids(),
		health(projectId) {
			const snapshot = manager.snapshot();
			const rows = {};
			for (const [id, state] of Object.entries(snapshot || {})) {
				const item = registered.get(id);
				if (projectId && (!item || item.projectId !== projectId)) continue;
				rows[id] = { ...(item || {}), state };
			}
			return rows;
		}
	};
}
