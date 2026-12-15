/**
 * Source 统一入口。
 *
 * 边界约定：
 *   - 所有连接器只读外部系统，唯一产出是 candidate 事件；本模块没有建任务 / 写项目 API。
 *   - 凭据只从 env 或调用方注入的 DSH settings 读取，不读 projects.json，也不持久化凭据。
 *   - 游标与去重默认驻留内存；调用方可用 snapshot() 决定是否落到独立存储。
 */
export { SourceError, SOURCE_ERROR_CODES, sanitizeSourceText, assertReadOnlyMethod } from "./errors.js";
export { createCredentialResolver, requireCredential } from "./credentials.js";
export { requestJson, requestReadOnlyJson, authorizationHeaders } from "./http.js";
export { CANDIDATE_INTENT, SOURCE_EVENT_SCHEMA_VERSION, createCandidateEvent, normalizeSourceEvent, candidateEventId } from "./events.js";
export { EventDeduplicator, CursorStore, HealthTracker, createSourceState } from "./state.js";
export { createSourceRuntime, createSourceManager, assertSource } from "./source.js";
export { createGithubSource, normalizeGithubConfig } from "./github.js";
export {
	createWorkspaceSource,
	resolveWorkspaceRoots,
	createWorkspacePolicy,
	isExcludedWorkspacePath,
	normalizeWorkspacePath,
	workspacePathsEqual,
	isWorkspacePathInside
} from "./workspace.js";
export { createMspSource, normalizeMspConfig } from "./msp.js";
export { createLarkSource, normalizeLarkConfig } from "./lark.js";
