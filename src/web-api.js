
// import required modules.
const express = require('express');
const fs = require('fs').promises;
const path = require('path');
const workspaces = require('./workspaces');
const SettingsModule = require('./settings-module');
const AdminAuth = require('./admin-auth');
const AdminMailer = require('./admin-mailer');
const DateUtils = require('./date-utils');
const RemindersDisplayUtils = require('./reminders-display-utils');
const SlackFormatUtils = require('./slack-format-utils');
const { ResolveClientIdentity } = require('./client-mapping');
const { createEventStore } = require('./event-store');
const { createLedgerCoverage } = require('./ledger-coverage');
const { FoldReminderReadModels, ReadWithProjectionFallbackAsync } = require('./reminders-projection');
const { NormalizeReminderTitle, ValidateReminderTitle } = require('./reminder-title-contract');
const Principals = require('./web-api-principals');
const { GetReminderVersion } = require('./reminders-module');
const crypto = require('crypto');
const { NormalizeGitHubLinks } = require('./github-url-utils');

// add typedefs for our own types.
/**
 * @typedef {import('./stats-module').WorkspaceStats} WorkspaceStats
 */

/**
 * @typedef {Object} RateLimitEntry
 * @property {number} AttemptCount Number of attempts in the active window.
 * @property {number} WindowStartTimestamp Window start in milliseconds since epoch.
 */

const ValidReminderStates = new Set([
  'scheduled',
  'overdue',
  'snoozed',
  'posting',
  'posted',
  'rescheduled',
  'failed',
  'completed',
  'canceled',
  'dead-letter',
]);

const ActiveReminderStates = new Set([
  'scheduled',
  'overdue',
  'snoozed',
  'posting',
  'posted',
  'rescheduled',
  'failed',
]);

// cap on actions per POST /workspace/:name/reminders/bulk request (GH-279).
const MaxBulkReminderActions = 100;
const BulkReminderActionNames = ['complete', 'cancel', 'retitle', 'reschedule', 'reassign', 'create', 'set-links'];
const SlackUserIdPattern = /^[UW][A-Z0-9]{2,}$/;

// GH-301 Phase 1: what a bot principal may send to the bulk route.
const PrincipalBulkEnvelopeKeys = ['actions'];
// GH-301 Phase 2: the actions a bot may send, and the fields each may carry (`reason` is accepted and ignored).
/** @type {Record<string, string[]>} */
const PrincipalBulkActionKeys = {
  complete: ['action', 'reminderId', 'ifMatch', 'reason'],
  cancel: ['action', 'reminderId', 'ifMatch', 'reason'],
  'set-links': ['action', 'reminderId', 'ifMatch', 'githubUrls', 'reason'],
  retitle: ['action', 'reminderId', 'ifMatch', 'title', 'reason'],
  reschedule: ['action', 'reminderId', 'ifMatch', 'dueDate', 'reason'],
  create: ['action', 'title', 'dueDate', 'channelId', 'assigneeIds', 'reason'],
};
const VersionPattern = /^[0-9a-f]{16}$/;
const MaxPrincipalCreateAssignees = 10;
const ReminderIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const IdempotencyKeyPattern = /^[A-Za-z0-9._:-]{1,128}$/;
const MaxPrincipalPageSize = 500;

/**
 * Error carrying a stable `code` for principal responses (GH-301).
 * @param {string} ArgCode
 * @param {string} ArgMessage
 * @returns {Error & {code: string}}
 */
function CodedError(ArgCode, ArgMessage) {
  return Object.assign(new Error(ArgMessage), { code: ArgCode });
}

/**
 * Implements the Web API used by the Sleuth website.
 */
class WebAPI {
  /**
   * Port number to listen on for requests.
   * @type {number}
   */
  #PortNumber;

  /**
   * Bearer token that all requests should include in the Authorization header.
   * @type {string}
   */
  #BearerToken;

  /**
   * In-memory idempotency store for bot principal writes (GH-301).
   * @type {Principals.IdempotencyStore}
   */
  #PrincipalIdempotency = new Principals.IdempotencyStore();

  /**
   * Server instance for the express app.
   * @type {import('http').Server}
   */
  #ExpressServer;

  /**
   * Express app instance.
   * @type {import('express').Express}
   */
  #ExpressApp;

  /**
  * Map of workspace names to their stats.
  * @type {Map<string, WorkspaceStats>}
  */
  #WorkspaceStatsMap;

  /**
   * Settings module instance.
   * @type {SettingsModule}
   */
  #SettingsModule;

  /**
   * Admin auth module instance.
   * @type {AdminAuth}
   */
  #AdminAuth;

  /**
   * Admin mailer instance.
   * @type {AdminMailer}
   */
  #AdminMailer;

  /**
   * Rate limiter state keyed by route + ip address.
   * @type {Map<string, RateLimitEntry>}
   */
  #RateLimitEntriesByKey = new Map();

  /**
   * Map of workspace names to their live SlackApp instances. Optional — used by the rebalance
   * export to resolve user display names and real permalinks; export falls back to raw IDs and
   * constructed archive URLs for workspaces without a running SlackApp (e.g. in tests).
   * @type {Map<string, import('./slack-app')>}
   */
  #SlackAppsByWorkspace = new Map();

  /**
   * Initialize a new instance of the WebAPI with the given port number and bearer token.
   * @param {number} ArgPortNumber Port number to listen on for requests.
   * @param {string} ArgBearerToken Bearer token that all requests should include in the Authorization header.
   * @param {Map<string, WorkspaceStats>} ArgWorkspaceStatsMap Map of workspace names to their stats.
   * @param {SettingsModule} ArgSettingsModule
   * @param {AdminAuth} ArgAdminAuth
   * @param {AdminMailer} ArgAdminMailer
   * @param {Map<string, import('./slack-app')>} [ArgSlackAppsByWorkspace] Live SlackApp per workspace.
   */
  constructor(ArgPortNumber, ArgBearerToken, ArgWorkspaceStatsMap, ArgSettingsModule, ArgAdminAuth, ArgAdminMailer, ArgSlackAppsByWorkspace) {
    // save the port number, bearer token, stats map and settings module.
    this.#PortNumber = ArgPortNumber;
    this.#BearerToken = ArgBearerToken;
    this.#WorkspaceStatsMap = ArgWorkspaceStatsMap;
    this.#SettingsModule = ArgSettingsModule;
    this.#AdminAuth = ArgAdminAuth;
    this.#AdminMailer = ArgAdminMailer;
    this.#SlackAppsByWorkspace = ArgSlackAppsByWorkspace ?? new Map();

    // create the express app and configure the middleware.
    this.#ExpressApp = express();
    this.#ExpressApp.use(express.json());
    this.#ExpressApp.use('/admin', express.static(path.join(__dirname, '..', 'public', 'admin')));
    this.#ExpressApp.use(this.#AuthorizationMiddleware.bind(this));

    // define the API endpoints and map them to the respective handlers. NOTE: we would normally use arrow
    // functions which properly bind the 'this' context, but we are using stand-alone functions here to
    // keep the code more readable so we must bind the 'this' context manually.
    this.#ExpressApp.get('/admin/auth-status', this.#HandleGetAdminAuthStatusAsync.bind(this));
    this.#ExpressApp.post('/admin/login', this.#HandlePostAdminLoginAsync.bind(this));
    this.#ExpressApp.post('/admin/logout', this.#HandlePostAdminLogoutAsync.bind(this));
    this.#ExpressApp.post('/admin/forgot-password', this.#HandlePostAdminForgotPasswordAsync.bind(this));
    this.#ExpressApp.post('/admin/reset-password', this.#HandlePostAdminResetPasswordAsync.bind(this));
    this.#ExpressApp.post('/workspace', this.#HandlePostWorkspaceAsync.bind(this));
    this.#ExpressApp.get('/workspaces', this.#HandleGetWorkspacesAsync.bind(this));
    this.#ExpressApp.get('/workspace/:name/exists', this.#HandleGetWorkspaceExistsAsync.bind(this));
    this.#ExpressApp.get('/workspace/:name', this.#HandleGetWorkspaceAsync.bind(this));
    this.#ExpressApp.get('/workspace/:name/stats', this.#HandleGetWorkspaceStatsAsync.bind(this));
    this.#ExpressApp.get('/workspace/:name/reminders', this.#HandleGetWorkspaceRemindersAsync.bind(this));
    this.#ExpressApp.post('/workspace/:name/reminders/bulk', this.#HandlePostWorkspaceRemindersBulkAsync.bind(this));
    this.#ExpressApp.get('/admin/dashboard/workspaces', this.#HandleGetDashboardWorkspacesAsync.bind(this));
    this.#ExpressApp.get('/admin/dashboard/reminders', this.#HandleGetDashboardRemindersAsync.bind(this));
    this.#ExpressApp.delete('/workspace/:name', this.#HandleDeleteWorkspaceAsync.bind(this));
    this.#ExpressApp.post('/settings/last-file-path', this.#HandlePostLastFilePathAsync.bind(this));
    this.#ExpressApp.get('/settings/last-file-path', this.#HandleGetLastFilePathAsync.bind(this));
  }

  /**
   * Middleware to validate the Authorization header for all requests.
   * @param {import('express').Request} ArgReq Request object.
   * @param {import('express').Response} ArgRes Response object.
   * @param {import('express').NextFunction} ArgNext Next function.
   */
  #AuthorizationMiddleware(ArgReq, ArgRes, ArgNext) {
    const RequestPath = ArgReq.path;

    // check session auth for admin api routes.
    if(RequestPath.startsWith('/admin/')) {
      if(this.#IsAdminAuthExemptRoute(RequestPath)) {
        ArgNext();
        return;
      }

      const SessionToken = this.#ExtractBearerToken(ArgReq.headers['authorization']);
      if(SessionToken && this.#AdminAuth.ValidateSessionToken(SessionToken)) {
        ArgNext();
        return;
      }

      ArgRes.status(200).json({ success: false, data: 'Forbidden.' });
      return;
    }

    // check legacy bearer token for non-admin routes.
    const AuthHeader = ArgReq.headers['authorization'];
    if(AuthHeader && AuthHeader === `Bearer ${this.#BearerToken}`) {
      ArgNext();
      return;
    }

    // bot principals (GH-301), only when the operator turned the feature on.
    const Token = this.#ExtractBearerToken(AuthHeader);
    if(process.env.WEB_API_BOT_PRINCIPALS === '1' && Token && Token.startsWith('slp_')) {
      this.#AuthorizePrincipalAsync(ArgReq, ArgRes, ArgNext, Token);
      return;
    }

    ArgRes.status(200).json({ success: false, data: 'Forbidden.' });
  }

  /**
   * Admit a bot principal to one of its two allowed routes (GH-301), or refuse with a stable code.
   * Order: transport (socket TLS or loopback peer; X-Forwarded-* is never read), token, route, scope,
   * workspace. On success sets `ArgReq.Principal = { Id, Scopes, Workspace }`.
   * @param {import('express').Request} ArgReq Request object.
   * @param {import('express').Response} ArgRes Response object.
   * @param {import('express').NextFunction} ArgNext Next function.
   * @param {string} ArgToken Bearer token (`slp_…`).
   * @returns {Promise<void>}
   */
  async #AuthorizePrincipalAsync(ArgReq, ArgRes, ArgNext, ArgToken) {
    const RouteMatch = Principals.MatchPrincipalRoute(ArgReq.method, ArgReq.path);
    const RouteLabel = RouteMatch?.Route ?? 'other';
    // `encrypted` is set on a TLSSocket; this server is plain HTTP today, so in practice only loopback passes.
    if(!/** @type {any} */ (ArgReq.socket)?.encrypted && !Principals.IsLoopbackAddress(ArgReq.socket?.remoteAddress)) {
      WebAPI.#DenyPrincipal(ArgRes, 'insecure-transport', null, ArgReq.method, RouteLabel);
      return;
    }
    const Auth = /** @type {any} */ (await Principals.AuthenticatePrincipalAsync(ArgToken));
    if(!Auth.ok) {
      WebAPI.#DenyPrincipal(ArgRes, Auth.code, Auth.id, ArgReq.method, RouteLabel);
      return;
    }
    /** @type {{Id: string, Workspaces: string[], Scopes: string[], GitHubRepositories: string[]}} */
    const Principal = Auth.principal;
    if(!RouteMatch || !Principal.Scopes.includes(RouteMatch.Scope)) {
      WebAPI.#DenyPrincipal(ArgRes, 'forbidden', Principal.Id, ArgReq.method, RouteLabel);
      return;
    }
    if(!Principal.Workspaces.includes(RouteMatch.Workspace)) {
      WebAPI.#DenyPrincipal(ArgRes, 'forbidden-workspace', Principal.Id, ArgReq.method, RouteLabel);
      return;
    }
    /** @type {any} */ (ArgReq).Principal = { Id: Principal.Id, Scopes: Principal.Scopes, GitHubRepositories: Principal.GitHubRepositories, Workspace: RouteMatch.Workspace };
    ArgNext();
  }

  /**
   * The bot principal admitted for this request (GH-301), or null for legacy/admin requests.
   * @param {import('express').Request} ArgReq Request object.
   * @returns {{Id: string, Scopes: string[], Workspace: string, GitHubRepositories: string[]}|null}
   */
  static #PrincipalOf(ArgReq) {
    return /** @type {any} */ (ArgReq).Principal ?? null;
  }

  /**
   * Refuse a principal request: one structured audit line (never the token or raw path) and the existing
   * Forbidden envelope plus a stable `code`.
   * @param {import('express').Response} ArgRes Response object.
   * @param {string} ArgCode Stable denial code.
   * @param {string|null} ArgId Principal id when known.
   * @param {string} ArgMethod HTTP method.
   * @param {string} ArgRoute `reminders` | `bulk` | `other`.
   */
  static #DenyPrincipal(ArgRes, ArgCode, ArgId, ArgMethod, ArgRoute) {
    WebAPI.#LogPrincipalDenied(ArgCode, ArgId, ArgMethod, ArgRoute);
    ArgRes.status(200).json({ success: false, data: 'Forbidden.', code: ArgCode });
  }

  /**
   * One structured denial record for a refused principal request. Fixed fields only: never the token, key,
   * body, reason or response text.
   * @param {string} ArgCode Stable code.
   * @param {string|null} ArgId Principal id when known (already grammar-checked).
   * @param {string} ArgMethod HTTP method.
   * @param {string} ArgRoute `reminders` | `bulk` | `other`.
   */
  static #LogPrincipalDenied(ArgCode, ArgId, ArgMethod, ArgRoute) {
    console.warn(`[web-api] principal-denied ${JSON.stringify({ code: ArgCode, id: ArgId, method: ArgMethod, route: ArgRoute })}`);
  }

  /**
   * Return true when path is exempt from admin session auth.
   * @param {string} ArgRequestPath Request path.
   * @returns {boolean}
   */
  #IsAdminAuthExemptRoute(ArgRequestPath) {
    return (
      ArgRequestPath === '/admin/login' ||
      ArgRequestPath === '/admin/auth-status' ||
      ArgRequestPath === '/admin/forgot-password' ||
      ArgRequestPath === '/admin/reset-password'
    );
  }

  /**
   * Extract a bearer token from auth header.
   * @param {string|string[]|undefined} ArgAuthHeader Authorization header value.
   * @returns {string|null}
   */
  #ExtractBearerToken(ArgAuthHeader) {
    if(typeof ArgAuthHeader !== 'string') return null;
    if(!ArgAuthHeader.startsWith('Bearer ')) return null;

    const TokenValue = ArgAuthHeader.slice('Bearer '.length).trim();
    if(TokenValue.length === 0) return null;
    return TokenValue;
  }

  /**
   * Parse a boolean query-string value.
   * @param {any} ArgValue Raw query-string value.
   * @param {boolean} ArgDefaultValue Value used when the query is not present.
   * @param {string} ArgFieldName Query-string field name for error messages.
   * @returns {boolean}
   */
  #ParseBooleanQueryValue(ArgValue, ArgDefaultValue, ArgFieldName) {
    if(typeof ArgValue === 'undefined')
      return ArgDefaultValue;

    const RawValue = Array.isArray(ArgValue) ? ArgValue[0] : ArgValue;
    if(typeof RawValue !== 'string')
      throw new Error(`Invalid ${ArgFieldName} query value.`);

    const NormalizedValue = RawValue.trim().toLowerCase();
    if(NormalizedValue === 'true' || NormalizedValue === '1' || NormalizedValue === 'yes')
      return true;
    if(NormalizedValue === 'false' || NormalizedValue === '0' || NormalizedValue === 'no')
      return false;

    throw new Error(`Invalid ${ArgFieldName} query value. Use true or false.`);
  }

  /**
   * Parse the optional reminders response format.
   * @param {any} ArgValue Raw query-string value.
   * @returns {'raw'|'rebalance'}
   */
  #ParseReminderFormatQueryValue(ArgValue) {
    if(typeof ArgValue === 'undefined')
      return 'raw';

    const RawValue = Array.isArray(ArgValue) ? ArgValue[0] : ArgValue;
    if(typeof RawValue !== 'string')
      throw new Error('Invalid format query value.');

    const NormalizedValue = RawValue.trim().toLowerCase();
    if(NormalizedValue === 'raw' || NormalizedValue === 'rebalance')
      return NormalizedValue;

    throw new Error('Invalid format query value. Use raw or rebalance.');
  }

  /**
   * Parse the optional reminder state filter.
   * @param {any} ArgValue Raw query-string value.
   * @returns {string[]|null}
   */
  #ParseReminderStateQueryValue(ArgValue) {
    if(typeof ArgValue === 'undefined')
      return null;

    const RawParts = Array.isArray(ArgValue)
      ? ArgValue.flatMap(ArgCurrentValue => typeof ArgCurrentValue === 'string' ? ArgCurrentValue.split(',') : [])
      : typeof ArgValue === 'string'
        ? ArgValue.split(',')
        : [];
    const ParsedStates = /** @type {string[]} */ ([]);

    for(const CurrentPart of RawParts) {
      const NormalizedValue = CurrentPart.trim().toLowerCase();
      if(NormalizedValue.length === 0)
        continue;

      const EffectiveState = NormalizedValue === 'due' ? 'overdue' : NormalizedValue;
      if(!ValidReminderStates.has(EffectiveState))
        throw new Error(`Invalid reminder state filter: ${CurrentPart}.`);

      if(!ParsedStates.includes(EffectiveState))
        ParsedStates.push(EffectiveState);
    }

    return ParsedStates;
  }

  /**
   * Return normalized reminder state.
   * @param {any} ArgReminder Raw reminder object from disk.
   * @returns {string}
   */
  #GetReminderState(ArgReminder) {
    if(typeof ArgReminder?.State !== 'string')
      return 'scheduled';

    const RawState = ArgReminder.State.trim().toLowerCase();
    if(RawState === 'due')
      return 'overdue';
    if(ValidReminderStates.has(RawState))
      return RawState;

    return 'scheduled';
  }

  /**
   * Return true when reminder state is still active.
   * @param {string} ArgState Normalized reminder state.
   * @returns {boolean}
   */
  #IsReminderStateActive(ArgState) {
    return ActiveReminderStates.has(ArgState);
  }

  /**
   * Normalize a persisted reminder timestamp for external responses.
   * @param {any} ArgValue Persisted reminder date value.
   * @returns {string|null}
   */
  #NormalizeReminderDateValue(ArgValue) {
    if(ArgValue instanceof Date)
      return ArgValue.toISOString();

    if(typeof ArgValue === 'string') {
      const ParsedDate = new Date(ArgValue);
      if(Number.isNaN(ParsedDate.getTime()))
        return ArgValue;

      return ParsedDate.toISOString();
    }

    return null;
  }

  /**
   * Read a workspace reminders file from disk.
   * @param {string} ArgWorkspaceName Workspace name.
   * @param {'REMINDERS_READ_SOURCE'|'REBALANCE_EXPORT_SOURCE'} [ArgFlagName] Independent source flag.
   * @returns {Promise<{ Reminders: any[], RemindersFilePath: string }>}
   */
  async #ReadWorkspaceRemindersAsync(ArgWorkspaceName, ArgFlagName = 'REMINDERS_READ_SOURCE') {
    const RemindersFilePath = workspaces.GetSubdirPath('reminders', `${ArgWorkspaceName}_reminders.json`);
    const ReadAuthoritativeAsync = async () => {
      try {
        const RawJSON = await fs.readFile(RemindersFilePath, 'utf8');
        const ParsedJSON = JSON.parse(RawJSON);
        if(!Array.isArray(ParsedJSON))
          throw new Error('Reminders file is malformed. Expected a JSON array.');
        return ParsedJSON;
      } catch(error) {
        if(error.code === 'ENOENT') return [];
        throw error;
      }
    };
    const Result = await ReadWithProjectionFallbackAsync({
      flagName: ArgFlagName,
      Logger: console,
      IsCoverageCleanAsync: () => this.#IsLedgerCoverageCleanAsync(ArgWorkspaceName),
      ReadAuthoritativeAsync,
      ReadProjectionAsync: async () => (await this.#ReadWorkspaceProjectionAsync(ArgWorkspaceName)).reminders,
    });
    return { Reminders: Result.value, RemindersFilePath };
  }

  /**
   * Fold a workspace's event ledger for the Phase 5 read flags.  An absent or
   * incomplete log is an error on purpose: ReadWithProjectionFallbackAsync then
   * serves the JSON store instead of an unsafe empty projection.
   * @param {string} ArgWorkspaceName Workspace name.
   * @returns {Promise<{ reminders: any[], completed: any[] }>}
   */
  /**
   * The coverage gate for a workspace's ledger.
   *
   * `createLedgerCoverage` returns the SAME instance for a given directory within a process, so
   * this shares state with the one `reminders-module` holds rather than starting a second, blank
   * view — an append in flight there is visible here, which is the whole point of the in-flight
   * counter. Any failure answers `false`: a gate that cannot report is not a gate that passed.
   * @param {string} ArgWorkspaceName
   * @returns {Promise<boolean>}
   */
  async #IsLedgerCoverageCleanAsync(ArgWorkspaceName) {
    try {
      const Coverage = createLedgerCoverage({
        rootDir: workspaces.GetSubdirPath('events'),
        Logger: console,
      });
      return await Coverage.IsCleanAsync(ArgWorkspaceName);
    } catch(error) {
      console.warn('[web-api] ledger coverage gate could not be evaluated; treating as unclean.', error);
      return false;
    }
  }

  /**
   * Fold a workspace's event ledger for the Phase 5 read flags.  An absent or
   * incomplete log is an error on purpose: ReadWithProjectionFallbackAsync then
   * serves the JSON store instead of an unsafe empty projection.
   * @param {string} ArgWorkspaceName Workspace name.
   * @returns {Promise<{ reminders: any[], completed: any[] }>}
   */
  async #ReadWorkspaceProjectionAsync(ArgWorkspaceName) {
    const EventsRootPath = workspaces.GetSubdirPath('events');
    const SafeWorkspaceName = String(ArgWorkspaceName).replace(/[^A-Za-z0-9._-]/g, '_');
    const EventsFilePath = path.join(EventsRootPath, `${SafeWorkspaceName}_events.jsonl`);
    await fs.access(EventsFilePath);
    const EventStore = createEventStore({ rootDir: EventsRootPath });
    const Events = await EventStore.readAll(ArgWorkspaceName);
    if(Events.length === 0) throw new Error('event ledger is empty');
    return FoldReminderReadModels(Events, { strict: true });
  }

  /**
   * Read a workspace completed-reminders history file from disk. Mirrors
   * #ReadWorkspaceRemindersAsync: a missing file (the normal case for a workspace with no
   * completions yet) degrades to an empty array rather than throwing.
   * @param {string} ArgWorkspaceName Workspace name.
   * @returns {Promise<any[]>}
   */
  async #ReadWorkspaceCompletedAsync(ArgWorkspaceName) {
    const CompletedFilePath = workspaces.GetSubdirPath('reminders', `${ArgWorkspaceName}_completed.json`);

    const Result = await ReadWithProjectionFallbackAsync({
      flagName: 'COMPLETED_READ_SOURCE',
      Logger: console,
      IsCoverageCleanAsync: () => this.#IsLedgerCoverageCleanAsync(ArgWorkspaceName),
      ReadAuthoritativeAsync: async () => {
        try {
          const RawJSON = await fs.readFile(CompletedFilePath, 'utf8');
          const ParsedJSON = JSON.parse(RawJSON);
          return Array.isArray(ParsedJSON) ? ParsedJSON : [];
        } catch(error) {
          if(error.code === 'ENOENT') return [];
          throw error;
        }
      },
      ReadProjectionAsync: async () => (await this.#ReadWorkspaceProjectionAsync(ArgWorkspaceName)).completed,
    });
    return Result.value;
  }

  /**
   * Filter reminder records using request query options.
   * @param {any[]} ArgReminders Raw reminder records.
   * @param {boolean} ArgActiveOnly Restrict response to active reminder states.
   * @param {string[]|null} ArgStateFilter Optional normalized state filter.
   * @returns {any[]}
   */
  #FilterReminderRecords(ArgReminders, ArgActiveOnly, ArgStateFilter) {
    return ArgReminders.filter(ArgReminder => {
      const ReminderState = this.#GetReminderState(ArgReminder);

      if(ArgActiveOnly && !this.#IsReminderStateActive(ReminderState))
        return false;

      if(Array.isArray(ArgStateFilter) && !ArgStateFilter.includes(ReminderState))
        return false;

      return true;
    });
  }

  /**
   * Build a rebalance-friendly reminder record.
   * @param {any} ArgReminder Raw reminder object from disk.
   * @returns {object}
   */
  #BuildRebalanceReminderRecord(ArgReminder) {
    const ReminderState = this.#GetReminderState(ArgReminder);
    const GitHubUrls = Array.isArray(ArgReminder?.GitHubUrls)
      ? ArgReminder.GitHubUrls.filter((/** @type {any} */ ArgUrl) => typeof ArgUrl === 'string')
      : [];

    return {
      reminderId: typeof ArgReminder?.ReminderID === 'string' ? ArgReminder.ReminderID : null,
      state: ReminderState,
      isActive: this.#IsReminderStateActive(ReminderState),
      createdOn: this.#NormalizeReminderDateValue(ArgReminder?.CreatedOn),
      shouldPostOn: this.#NormalizeReminderDateValue(ArgReminder?.ShouldPostOn),
      reminderMessageText: typeof ArgReminder?.ReminderMessageText === 'string' ? ArgReminder.ReminderMessageText : '',
      ignoreSnooze: Boolean(ArgReminder?.IgnoreSnooze),
      assigneeId: typeof ArgReminder?.AssigneeID === 'string' && ArgReminder.AssigneeID.length > 0 ? ArgReminder.AssigneeID : null,
      // GH-22 follow-through. AssigneeIDs is the authoritative record; assigneeId above is only its
      // deprecated first-entry mirror (src/reminders-module.js:84-85). Exporting the scalar alone
      // told every external consumer that a shared reminder had exactly one owner — the ledger was
      // taught this in schema v2 while this path, the one an outside system actually reads, was not.
      // Falls back to the scalar so a record written before shared assignments still exports a
      // truthful single-element array rather than an empty one.
      assigneeIds: Array.isArray(ArgReminder?.AssigneeIDs) && ArgReminder.AssigneeIDs.length > 0
        ? ArgReminder.AssigneeIDs.filter((/** @type {any} */ ArgId) => typeof ArgId === 'string' && ArgId.length > 0)
        : (typeof ArgReminder?.AssigneeID === 'string' && ArgReminder.AssigneeID.length > 0 ? [ArgReminder.AssigneeID] : []),
      originalSenderId: typeof ArgReminder?.OriginalSenderID === 'string' ? ArgReminder.OriginalSenderID : null,
      targetChannelId: typeof ArgReminder?.TargetChannelID === 'string' ? ArgReminder.TargetChannelID : null,
      originalChannelId: typeof ArgReminder?.OriginalChannelID === 'string' ? ArgReminder.OriginalChannelID : null,
      originalChannelName: typeof ArgReminder?.OriginalChannelName === 'string' ? ArgReminder.OriginalChannelName : null,
      originalMessageId: typeof ArgReminder?.OriginalMessageID === 'string' ? ArgReminder.OriginalMessageID : null,
      originalThreadTs: typeof ArgReminder?.OriginalThreadTs === 'string' ? ArgReminder.OriginalThreadTs : null,
      githubUrls: GitHubUrls,
      clientId: this.#ResolveExportClientId(ArgReminder),
    };
  }

  /**
   * Client slug for an export record. Prefers the value stamped on the reminder at creation
   * (GH-361); falls back to resolving it from the channel/repo mapping so reminders created
   * before stamping still carry a client — the same read-time resolution reminders-module does,
   * so the export matches what Slack Q&A sees. Null when no client matches.
   * @param {any} ArgReminder Raw reminder object from disk.
   * @returns {string|null}
   */
  #ResolveExportClientId(ArgReminder) {
    if(typeof ArgReminder?.clientId === 'string' && ArgReminder.clientId.length > 0)
      return ArgReminder.clientId;
    try {
      return ResolveClientIdentity(ArgReminder).ClientID;
    } catch {
      return null; // malformed mapping file → no client, never throw the export
    }
  }

  /**
   * Resolve a user display name through the workspace's live SlackApp, memoizing per export
   * build. Returns null when no SlackApp is available or the lookup fails.
   * @param {import('./slack-app')|null} ArgSlackApp Live SlackApp for the workspace, if any.
   * @param {Map<string, string|null>} ArgNameCache Per-build memo of userId → display name.
   * @param {string|null} ArgUserId User ID to resolve.
   * @returns {Promise<string|null>}
   */
  async #ResolveUserDisplayNameAsync(ArgSlackApp, ArgNameCache, ArgUserId) {
    if(!ArgUserId || !ArgSlackApp) return null;
    if(ArgNameCache.has(ArgUserId)) return ArgNameCache.get(ArgUserId) ?? null;
    let Name = null;
    try { Name = await ArgSlackApp.GetUserDisplayNameAsync(ArgUserId); } catch { /* fall back to raw ID */ }
    ArgNameCache.set(ArgUserId, Name);
    return Name;
  }

  /**
   * Build a rebalance-friendly reminder export payload. Reminders are returned in the SAME
   * presentation order as the Slack `show reminders` digest — bucketed by due date (Due Today /
   * Due after today / Due within last 7 days / Due older than 7 days, in the workspace time
   * zone), chronological within each bucket — and each record carries a pre-rendered `display`
   * block (section, global A/B/C label, extracted summary, permalink, assignee name, age) so
   * consumers like the rebalance-OS dashboard can render exactly what Slack users see without
   * duplicating the wording/sorting rules.
   * @param {string} ArgWorkspaceName Workspace name.
   * @param {any[]} ArgFilteredReminders Filtered reminder records.
   * @param {number} ArgTotalReminderCount Total reminder count before filters.
   * @param {boolean} ArgActiveOnly Restrict response to active reminder states.
   * @param {string[]|null} ArgStateFilter Optional normalized state filter.
   * @param {string} ArgRemindersFilePath Absolute reminders file path.
   * @param {string} ArgTimeZone Workspace IANA time zone for bucketing and ages.
   * @param {import('./slack-app')|null} ArgSlackApp Live SlackApp (names/permalinks) or null.
   * @returns {Promise<object>}
   */
  async #BuildRebalanceReminderExportAsync(ArgWorkspaceName, ArgFilteredReminders, ArgTotalReminderCount, ArgActiveOnly, ArgStateFilter, ArgRemindersFilePath, ArgTimeZone, ArgSlackApp) {
    const RelativeSourcePath = path.join('data', 'runtime', 'reminders', path.basename(ArgRemindersFilePath)).replace(/\\/g, '/');

    // bucket exactly like the Slack digest: BucketRemindersByDueDate works on Date-valued
    // ShouldPostOn, so wrap each record with a parsed due date (undated → epoch 0 → oldest bucket).
    const Bucketable = ArgFilteredReminders.map(ArgReminder => {
      const Record = /** @type {any} */ (this.#BuildRebalanceReminderRecord(ArgReminder));
      const DueMs = Date.parse(Record.shouldPostOn ?? '');
      return { Record, ShouldPostOn: new Date(Number.isFinite(DueMs) ? DueMs : 0) };
    });
    const Buckets = RemindersDisplayUtils.BucketRemindersByDueDate(Bucketable, ArgTimeZone);

    const Now = new Date();
    const NameCache = new Map();
    const OrderedReminders = [];
    let Counter = 1;

    for(const Section of RemindersDisplayUtils.REMINDER_DUE_SECTIONS) {
      const InSection = [...Buckets[Section.key]].sort(
        (ArgLeft, ArgRight) => ArgLeft.ShouldPostOn.getTime() - ArgRight.ShouldPostOn.getTime()
      );

      for(const Item of InSection) {
        const Record = Item.Record;
        const SlackSummary = RemindersDisplayUtils.ExtractCompactSummary(Record.reminderMessageText);

        // resolve display names for the tagged user and any user mentions inside the summary.
        // GH-429: use the canonical mention-extraction grammar (SlackFormatUtils.ExtractUserMentions)
        // instead of a locally re-derived regex, so this stays in sync with the other extraction/
        // substitution call sites (slack-message-pipeline.js) rather than drifting independently.
        const TaggedUserId = Record.assigneeId || Record.originalSenderId || null;
        const MentionedIds = SlackFormatUtils.ExtractUserMentions(SlackSummary);
        /** @type {Record<string, string>} */
        const NamesById = {};
        for(const UserId of new Set([TaggedUserId, ...MentionedIds].filter(Boolean))) {
          const Name = await this.#ResolveUserDisplayNameAsync(ArgSlackApp, NameCache, UserId);
          if(Name) NamesById[UserId] = Name;
        }

        // real permalink when a live SlackApp is available; deterministic archive URL otherwise
        // (same construction as the memories export's threadUrl).
        let Permalink = null;
        if(ArgSlackApp && Record.originalChannelId && Record.originalMessageId)
          Permalink = await ArgSlackApp.GetPermaLinkAsync(Record.originalChannelId, Record.originalMessageId);
        if(!Permalink && Record.originalChannelId && Record.originalMessageId)
          Permalink = `https://${ArgWorkspaceName}.slack.com/archives/${Record.originalChannelId}/p${Record.originalMessageId.replace('.', '')}`;

        const CreatedMs = Date.parse(Record.createdOn ?? '');
        const AgeDays = Number.isFinite(CreatedMs)
          ? DateUtils.GetCalendarDaysBetween(ArgTimeZone, new Date(CreatedMs), Now) // GH-297
          : 0;

        OrderedReminders.push({
          ...Record,
          display: {
            label: RemindersDisplayUtils.GetAlphabeticalLabel(Counter),
            sectionKey: Section.key,
            sectionLabel: Section.label.replace(/\*/g, ''),
            summary: RemindersDisplayUtils.ToWebSafeSummary(SlackSummary, NamesById),
            slackSummary: SlackSummary,
            permalink: Permalink,
            taggedUserId: TaggedUserId,
            assigneeName: (TaggedUserId && NamesById[TaggedUserId]) || null,
            ageDays: AgeDays,
          },
        });
        Counter++;
      }
    }

    return {
      workspaceName: ArgWorkspaceName,
      fetchedAt: new Date().toISOString(),
      totalReminderCount: ArgTotalReminderCount,
      returnedReminderCount: OrderedReminders.length,
      filters: {
        activeOnly: ArgActiveOnly,
        states: ArgStateFilter ?? [],
      },
      source: {
        type: 'sleuth-reminders-file',
        relativePath: RelativeSourcePath,
      },
      display: {
        timeZone: ArgTimeZone,
        sectionOrder: RemindersDisplayUtils.REMINDER_DUE_SECTIONS.map(
          Section => ({ key: Section.key, label: Section.label.replace(/\*/g, '') })
        ),
      },
      reminders: OrderedReminders
    };
  }

  /**
   * Check route-specific rate limit for an ip address.
   * @param {import('express').Request} ArgReq Request object.
   * @param {string} ArgRouteKey Route key name.
   * @param {number} ArgMaxAttempts Max attempts per window.
   * @param {number} ArgWindowMs Window duration in milliseconds.
   * @returns {boolean}
   */
  #IsRouteRateLimited(ArgReq, ArgRouteKey, ArgMaxAttempts, ArgWindowMs) {
    const IpAddress = ArgReq.ip || ArgReq.socket?.remoteAddress || 'unknown';
    const RateLimitKey = `${ArgRouteKey}:${IpAddress}`;
    const CurrentTimestamp = Date.now();

    const ExistingEntry = this.#RateLimitEntriesByKey.get(RateLimitKey);
    if(!ExistingEntry || CurrentTimestamp - ExistingEntry.WindowStartTimestamp >= ArgWindowMs) {
      this.#RateLimitEntriesByKey.set(RateLimitKey, {
        AttemptCount: 1,
        WindowStartTimestamp: CurrentTimestamp
      });
      return false;
    }

    if(ExistingEntry.AttemptCount >= ArgMaxAttempts)
      return true;

    ExistingEntry.AttemptCount += 1;
    return false;
  }

  /**
   * Build an absolute reset-password link.
   * @param {import('express').Request} ArgReq Request object.
   * @param {string} ArgResetToken Password-reset token.
   * @returns {Promise<string>}
   */
  async #BuildPasswordResetLinkAsync(ArgReq, ArgResetToken) {
    const ConfiguredBaseUrl = await this.#AdminAuth.GetAdminBaseUrlAsync();
    let BaseUrl = ConfiguredBaseUrl;
    if(BaseUrl.length === 0)
      BaseUrl = `${ArgReq.protocol}://${ArgReq.get('host')}`;

    BaseUrl = BaseUrl.replace(/\/+$/, '');
    const EncodedToken = encodeURIComponent(ArgResetToken);
    return `${BaseUrl}/admin/reset-password.html?token=${EncodedToken}`;
  }

  /**
   * Build password-reset email html.
   * @param {string} ArgResetLink Reset link URL.
   * @returns {string}
   */
  #BuildPasswordResetEmailHtml(ArgResetLink) {
    return [
      '<p>You requested a password reset for the Sleuth admin panel.</p>',
      `<p><a href="${ArgResetLink}">Reset your password</a></p>`,
      '<p>This link expires in 15 minutes and can only be used once.</p>'
    ].join('\n');
  }

  /**
   * Handle GET /admin/auth-status request.
   * @param {import('express').Request} _ArgReq Request object.
   * @param {import('express').Response} ArgRes Response object.
   */
  async #HandleGetAdminAuthStatusAsync(_ArgReq, ArgRes) {
    try {
      const IsConfigured = await this.#AdminAuth.IsConfiguredAsync();
      ArgRes.status(200).json({ success: true, data: { configured: IsConfigured } });
    } catch(error) {
      ArgRes.status(200).json({ success: false, data: `Error: ${error.message}` });
    }
  }

  /**
   * Handle POST /admin/login request.
   * @param {import('express').Request} ArgReq Request object.
   * @param {import('express').Response} ArgRes Response object.
   */
  async #HandlePostAdminLoginAsync(ArgReq, ArgRes) {
    try {
      const IsRateLimited = this.#IsRouteRateLimited(ArgReq, 'admin-login', 5, 15 * 60 * 1000);
      if(IsRateLimited) {
        ArgRes.status(200).json({ success: false, data: 'Too many attempts. Try again later.' });
        return;
      }

      const EmailValue = ArgReq.body?.email;
      const PasswordValue = ArgReq.body?.password;
      if(typeof EmailValue !== 'string' || typeof PasswordValue !== 'string') {
        ArgRes.status(200).json({ success: false, data: 'Invalid credentials.' });
        return;
      }

      const IsConfigured = await this.#AdminAuth.IsConfiguredAsync();
      if(!IsConfigured) {
        ArgRes.status(200).json({ success: false, data: 'Admin auth not configured. Run npm run admin:setup.' });
        return;
      }

      const IsValid = await this.#AdminAuth.ValidateCredentialsAsync(EmailValue, PasswordValue);
      if(!IsValid) {
        ArgRes.status(200).json({ success: false, data: 'Invalid credentials.' });
        return;
      }

      const SessionToken = this.#AdminAuth.CreateSessionToken();
      ArgRes.status(200).json({
        success: true,
        data: {
          token: SessionToken,
          expiresInSeconds: 8 * 60 * 60
        }
      });
    } catch(error) {
      ArgRes.status(200).json({ success: false, data: `Error: ${error.message}` });
    }
  }

  /**
   * Handle POST /admin/logout request.
   * @param {import('express').Request} ArgReq Request object.
   * @param {import('express').Response} ArgRes Response object.
   */
  async #HandlePostAdminLogoutAsync(ArgReq, ArgRes) {
    try {
      const SessionToken = this.#ExtractBearerToken(ArgReq.headers['authorization']);
      if(SessionToken)
        this.#AdminAuth.InvalidateSessionToken(SessionToken);

      ArgRes.status(200).json({ success: true, data: 'Logged out.' });
    } catch(error) {
      ArgRes.status(200).json({ success: false, data: `Error: ${error.message}` });
    }
  }

  /**
   * Handle POST /admin/forgot-password request.
   * @param {import('express').Request} ArgReq Request object.
   * @param {import('express').Response} ArgRes Response object.
   */
  async #HandlePostAdminForgotPasswordAsync(ArgReq, ArgRes) {
    const GenericMessage = 'If the account exists, a reset email has been sent.';

    try {
      const IsRateLimited = this.#IsRouteRateLimited(ArgReq, 'admin-forgot-password', 3, 15 * 60 * 1000);
      if(IsRateLimited) {
        ArgRes.status(200).json({ success: false, data: 'Too many attempts. Try again later.' });
        return;
      }

      const EmailValue = typeof ArgReq.body?.email === 'string' ? ArgReq.body.email : '';
      const IsConfigured = await this.#AdminAuth.IsConfiguredAsync();
      if(!IsConfigured) {
        ArgRes.status(200).json({ success: true, data: GenericMessage });
        return;
      }

      const IsAdminEmail = await this.#AdminAuth.DoesEmailMatchConfiguredAdminAsync(EmailValue);
      if(!IsAdminEmail) {
        ArgRes.status(200).json({ success: true, data: GenericMessage });
        return;
      }

      const ResetToken = this.#AdminAuth.CreatePasswordResetToken();
      const ResetLink = await this.#BuildPasswordResetLinkAsync(ArgReq, ResetToken);
      const AdminEmail = await this.#AdminAuth.GetAdminEmailAsync();
      const EmailHtmlBody = this.#BuildPasswordResetEmailHtml(ResetLink);
      await this.#AdminMailer.SendEmailAsync(AdminEmail, 'Sleuth admin password reset', EmailHtmlBody);

      ArgRes.status(200).json({ success: true, data: GenericMessage });
    } catch(error) {
      console.error('Error in admin forgot-password handler:', error.message);
      ArgRes.status(200).json({ success: true, data: GenericMessage });
    }
  }

  /**
   * Handle POST /admin/reset-password request.
   * @param {import('express').Request} ArgReq Request object.
   * @param {import('express').Response} ArgRes Response object.
   */
  async #HandlePostAdminResetPasswordAsync(ArgReq, ArgRes) {
    try {
      const TokenValue = typeof ArgReq.body?.token === 'string' ? ArgReq.body.token.trim() : '';
      const NewPasswordValue = typeof ArgReq.body?.newPassword === 'string' ? ArgReq.body.newPassword : '';
      if(TokenValue.length === 0 || NewPasswordValue.length < 8) {
        ArgRes.status(200).json({ success: false, data: 'Invalid token or password.' });
        return;
      }

      const IsValidResetToken = this.#AdminAuth.ConsumePasswordResetToken(TokenValue);
      if(!IsValidResetToken) {
        ArgRes.status(200).json({ success: false, data: 'Invalid or expired reset token.' });
        return;
      }

      await this.#AdminAuth.SetPasswordAsync(NewPasswordValue);
      ArgRes.status(200).json({ success: true, data: 'Password reset successful.' });
    } catch(error) {
      ArgRes.status(200).json({ success: false, data: `Error: ${error.message}` });
    }
  }

  /**
   * Handle POST /workspace request.
   * @param {import('express').Request} ArgReq Request object.
   * @param {import('express').Response} ArgRes Response object.
   */
  async #HandlePostWorkspaceAsync(ArgReq, ArgRes) {
    // save the workspace info and return a success or failure response. NOTE: if the workspace already exists
    // then it will be overwritten with the new information. The request body should contain the workspace
    // information in JSON format and the save function will validate the data before saving it.
    try {
      await workspaces.SaveWorkspaceInfoAsync(ArgReq.body);
      ArgRes.status(200).json({ success: true, data: 'Workspace saved.' });
    } catch(error) {
      ArgRes.status(200).json({ success: false, data: `Error: ${error.message}` });
    }
  }

  /**
   * Handle GET /workspaces request.
   * @param {import('express').Request} _ArgReq Request object.
   * @param {import('express').Response} ArgRes Response object.
   */
  async #HandleGetWorkspacesAsync(_ArgReq, ArgRes) {
    // retrieve the list of workspace names and return a success or failure response.
    try {
      const WorkspaceNames = await workspaces.EnumerateWorkspaceNamesAsync();
      ArgRes.status(200).json({ success: true, data: WorkspaceNames });
    } catch(error) {
      ArgRes.status(200).json({ success: false, data: `Error: ${error.message}` });
    }
  }

  /**
   * Handle GET /workspace/:name/exists request.
   * @param {import('express').Request} ArgReq Request object.
   * @param {import('express').Response} ArgRes Response object.
   */
  async #HandleGetWorkspaceExistsAsync(ArgReq, ArgRes) {
    // check if the given workspace exists and return a success or failure response.
    try {
      const WorkspaceExists = await workspaces.WorkspaceExistsAsync(ArgReq.params.name);
      ArgRes.status(200).json({ success: true, data: WorkspaceExists });
    } catch(error) {
      ArgRes.status(200).json({ success: false, data: `Error: ${error.message}` });
    }
  }

  /**
   * Handle GET /workspace/:name request.
   * @param {import('express').Request} ArgReq Request object.
   * @param {import('express').Response} ArgRes Response object.
   */
  async #HandleGetWorkspaceAsync(ArgReq, ArgRes) {
    // retrieve the workspace information and return a success or failure response.
    try {
      const TargetWorkspaceInfo = await workspaces.LoadWorkspaceInfoByNameAsync(ArgReq.params.name);
      ArgRes.status(200).json({ success: true, data: TargetWorkspaceInfo });
    } catch(error) {
      ArgRes.status(200).json({ success: false, data: `Error: ${error.message}` });
    }
  }

  /**
   * Handle GET /workspace/:name/stats request.
   * @param {import('express').Request} ArgReq Request object.
   * @param {import('express').Response} ArgRes Response object.
   */
  async #HandleGetWorkspaceStatsAsync(ArgReq, ArgRes) {
    try {
      // verify the workspace exists first. NOTE: this is necessary because the stats are stored in a separate
      // map and it is not dynamically updated when workspaces are added or removed.
      const WorkspaceExists = await workspaces.WorkspaceExistsAsync(ArgReq.params.name);
      if (!WorkspaceExists) throw new Error('Workspace not found.');

      // get stats for the workspace.
      const TargetStats = this.#WorkspaceStatsMap.get(ArgReq.params.name);
      if (!TargetStats) throw new Error('Stats not found for workspace.');

      // return the workspace stats.
      ArgRes.status(200).json({ success: true, data: TargetStats });
    } catch(error) {
      ArgRes.status(200).json({ success: false, data: `Error: ${error.message}` });
    }
  }

  /**
   * Handle GET /workspace/:name/reminders request. Reads reminders from disk.
   * @param {import('express').Request} ArgReq Request object.
   * @param {import('express').Response} ArgRes Response object.
   */
  async #HandleGetWorkspaceRemindersAsync(ArgReq, ArgRes) {
    try {
      const WorkspaceName = ArgReq.params.name;
      const Principal = WebAPI.#PrincipalOf(ArgReq);
      if(Principal && WorkspaceName !== Principal.Workspace) {
        WebAPI.#DenyPrincipal(ArgRes, 'forbidden-workspace', Principal.Id, ArgReq.method, 'reminders');
        return;
      }
      const ResponseFormat = this.#ParseReminderFormatQueryValue(ArgReq.query.format);
      const ActiveOnly = this.#ParseBooleanQueryValue(ArgReq.query.activeOnly, false, 'activeOnly');
      const StateFilter = this.#ParseReminderStateQueryValue(ArgReq.query.state);
      // GH-301: principals may page the reminder list; legacy requests ignore these parameters.
      const Page = Principal ? WebAPI.#ParsePrincipalPage(ArgReq.query) : null;
      if(Page && ResponseFormat === 'rebalance')
        throw CodedError('pagination-unsupported', 'limit/offset are not supported with format=rebalance.');

      // verify the workspace exists before attempting to read reminders.
      const WorkspaceExists = await workspaces.WorkspaceExistsAsync(WorkspaceName);
      if(!WorkspaceExists) throw new Error('Workspace not found.');

      const SourceFlag = ResponseFormat === 'rebalance' ? 'REBALANCE_EXPORT_SOURCE' : 'REMINDERS_READ_SOURCE';
      const { Reminders, RemindersFilePath } = await this.#ReadWorkspaceRemindersAsync(WorkspaceName, SourceFlag);
      const FilteredReminders = this.#FilterReminderRecords(Reminders, ActiveOnly, StateFilter);
      if(ResponseFormat === 'rebalance') {
        let WorkspaceTimeZone = 'UTC';
        try {
          const TargetWorkspaceInfo = await workspaces.LoadWorkspaceInfoByNameAsync(WorkspaceName);
          WorkspaceTimeZone = TargetWorkspaceInfo?.MAIN_TIMEZONE || 'UTC';
        } catch { /* keep UTC for workspaces with unreadable config */ }

        const ExportData = await this.#BuildRebalanceReminderExportAsync(
          WorkspaceName,
          FilteredReminders,
          Reminders.length,
          ActiveOnly,
          StateFilter,
          RemindersFilePath,
          WorkspaceTimeZone,
          this.#SlackAppsByWorkspace.get(WorkspaceName) ?? null
        );
        ArgRes.status(200).json({ success: true, data: ExportData });
        return;
      }

      // GH-301 Phase 2: principals get each record's `version` (for ifMatch); legacy output is unchanged.
      const Versioned = Principal ? FilteredReminders.map((/** @type {any} */ ArgR) => ({ ...ArgR, version: GetReminderVersion(ArgR) })) : FilteredReminders;
      if(Page) {
        ArgRes.set('X-Total-Count', String(Versioned.length));
        ArgRes.status(200).json({ success: true, data: Versioned.slice(Page.Offset, Page.Offset + Page.Limit) });
        return;
      }
      ArgRes.status(200).json({ success: true, data: Versioned });
    } catch(error) {
      const Principal = WebAPI.#PrincipalOf(ArgReq);
      if(Principal) WebAPI.#LogPrincipalDenied(error.code || 'invalid-request', Principal.Id, ArgReq.method, 'reminders');
      ArgRes.status(200).json({ success: false, data: `Error: ${error.message}`, ...(Principal && error.code ? { code: error.code } : {}) });
    }
  }

  /**
   * Parse principal paging (GH-301). Returns null when neither `limit` nor `offset` is given.
   * @param {Record<string, any>} ArgQuery Request query.
   * @returns {{Limit: number, Offset: number}|null}
   */
  static #ParsePrincipalPage(ArgQuery) {
    if(ArgQuery.limit === undefined && ArgQuery.offset === undefined) return null;
    const Limit = ArgQuery.limit === undefined ? MaxPrincipalPageSize : Number(ArgQuery.limit);
    const Offset = ArgQuery.offset === undefined ? 0 : Number(ArgQuery.offset);
    if(!Number.isInteger(Limit) || Limit < 1 || Limit > MaxPrincipalPageSize || !Number.isInteger(Offset) || Offset < 0)
      throw CodedError('invalid-pagination', `limit must be 1-${MaxPrincipalPageSize} and offset a non-negative integer.`);
    return { Limit, Offset };
  }

  /**
   * Handle POST /workspace/:name/reminders/bulk request (GH-279, GH-290). Applies a batch of edits to
   * live reminders through the RemindersModule's existing writers, so the FSM, completion history,
   * ledger coverage and Slack List fan-out all apply:
   *   complete / cancel — the ✅ reaction and Slack List row-delete paths;
   *   retitle    — the Slack List summary-edit path, fanned out to every list, title normalized and
   *                checked against the reminder title contract (`force` skips the check);
   *   reschedule — FSM reschedule to `dueDate`;
   *   reassign   — replace the owners with `assigneeIds`;
   *   create     — the Slack List row-create path, with list sync on.
   * The whole request is validated before any write, and a shape or title error refuses it all.
   * Items then run serially in request order and each reports its own outcome.
   * Body: { actions: [{ action, reminderId?, reason?, title?, force?, dueDate?, assigneeIds?, channelId?, senderId? }] }
   * @param {import('express').Request} ArgReq Request object.
   * @param {import('express').Response} ArgRes Response object.
   */
  async #HandlePostWorkspaceRemindersBulkAsync(ArgReq, ArgRes) {
    if(WebAPI.#PrincipalOf(ArgReq)) {
      await this.#HandlePrincipalBulkAsync(ArgReq, ArgRes);
      return;
    }
    let Prepared;
    try {
      // use a distinct envelope so an older API refuses the request instead of ignoring the guard.
      if(ArgReq.body?.reviewedActions !== undefined || ArgReq.body?.expected !== undefined) {
        const { reviewedActions: Actions, expected: Expected } = ArgReq.body;
        if(ArgReq.body.actions !== undefined || !Array.isArray(Expected) || !Expected.length)
          throw new Error('reviewed edits require a snapshot and reviewedActions only.');
        Prepared = WebAPI.#PrepareBulkRequest({ actions: Actions });
        const Ids = new Set(Expected.map(ArgRow => ArgRow.ReminderID));
        if(Ids.size !== Expected.length || Expected.some(ArgRow => !ArgRow.ReminderID || typeof ArgRow.ReminderMessageText !== 'string'))
          throw new Error('invalid reminder review snapshot.');
        for(const Item of Prepared) {
          if(!['retitle', 'complete', 'cancel'].includes(Item.action) || !Ids.delete(Item.reminderId))
            throw new Error('each reviewed target must appear once and match the snapshot.');
          Item.Review = Expected;
        }
      } else Prepared = WebAPI.#PrepareBulkRequest(ArgReq.body);
    } catch(error) {
      ArgRes.status(200).json({ success: false, data: `Error: ${error.message}` });
      return;
    }
    ArgRes.status(200).json(await this.#RunBulkAsync(ArgReq.params.name, Prepared, ArgItem => `api-bulk: ${ArgItem.reason || ArgItem.action}`));
  }

  /**
   * Bulk request from a bot principal (GH-301 Phase 1): stricter validation, server-owned reasons, a
   * required Idempotency-Key reserved before any await, and one structured audit line per outcome.
   * @param {import('express').Request} ArgReq Request object (carries `Principal`).
   * @param {import('express').Response} ArgRes Response object.
   * @returns {Promise<void>}
   */
  async #HandlePrincipalBulkAsync(ArgReq, ArgRes) {
    const Principal = /** @type {{Id: string, Scopes: string[], Workspace: string, GitHubRepositories: string[]}} */ (WebAPI.#PrincipalOf(ArgReq));
    const WorkspaceName = ArgReq.params.name;
    if(WorkspaceName !== Principal.Workspace) {
      WebAPI.#DenyPrincipal(ArgRes, 'forbidden-workspace', Principal.Id, ArgReq.method, 'bulk');
      return;
    }
    let Prepared;
    const Key = ArgReq.get('Idempotency-Key');
    try {
      if(typeof Key !== 'string' || !IdempotencyKeyPattern.test(Key))
        throw CodedError('idempotency-key-required', 'Idempotency-Key header required (1-128 of A-Z a-z 0-9 . _ : -).');
      WebAPI.#CheckPrincipalBulkShape(ArgReq.body);
      Prepared = WebAPI.#PrepareBulkRequest(ArgReq.body);
      Prepared.forEach((ArgItem, ArgIndex) => {
        if(ArgItem.action === 'set-links' && ArgItem.githubUrls.some((/** @type {string} */ ArgUrl) => !Principal.GitHubRepositories.includes(ArgUrl.split('/').slice(3, 5).join('/'))))
          throw CodedError('forbidden-repository', 'one or more target repositories are not granted to this principal.');
        if(ArgItem.action === 'create') {
          // the shared path only normalizes a create title; bots get the full title contract, as for retitle.
          const Check = ValidateReminderTitle(ArgItem.title);
          if(!Check.ok) throw CodedError('title-refused', `actions[${ArgIndex}]: title "${ArgItem.title}" refused (${Check.reasons.join(', ')}).`);
        } else {
          ArgItem.ExpectedVersion = ArgReq.body.actions[ArgIndex].ifMatch;
        }
      });
    } catch(error) {
      WebAPI.#LogPrincipalDenied(error.code || 'invalid-request', Principal.Id, ArgReq.method, 'bulk');
      ArgRes.status(200).json({ success: false, data: `Error: ${error.message}`, ...(error.code ? { code: error.code } : {}) });
      return;
    }

    // reserve synchronously: nothing above awaited, so an overlapping same-key request sees this entry.
    const Fingerprint = crypto.createHash('sha256').update(JSON.stringify(ArgReq.body), 'utf8').digest('hex');
    const Reservation = /** @type {any} */ (this.#PrincipalIdempotency.Reserve(
      JSON.stringify([Principal.Id, WorkspaceName, Key]),
      Fingerprint,
      () => this.#RunPrincipalBulkAsync(Principal, WorkspaceName, Key, Fingerprint, Prepared),
      // keep only successful outcomes; a create whose item failed must stay retryable (a failure after its
      // stamp is still found by the durable lookup, so a retry cannot duplicate it).
      ArgPayload => ArgPayload?.success === true
        && !ArgPayload.data.results.some((/** @type {any} */ ArgResult) => ArgResult.action === 'create' && ArgResult.status !== 'created')
    ));
    if(Reservation.conflict) {
      WebAPI.#LogPrincipalDenied('idempotency-key-reused', Principal.Id, ArgReq.method, 'bulk');
      ArgRes.status(200).json({ success: false, data: 'Error: Idempotency-Key was already used with a different request body.', code: 'idempotency-key-reused' });
      return;
    }
    const Payload = await Reservation.promise;
    if(Payload?.success === false) {
      WebAPI.#LogPrincipalDenied(Payload.code || 'invalid-request', Principal.Id, ArgReq.method, 'bulk');
      ArgRes.status(200).json(Payload);
      return;
    }
    /** @type {Record<string, number>} */
    const ActionCounts = {};
    for(const Item of Prepared) ActionCounts[Item.action] = (ActionCounts[Item.action] || 0) + 1;
    console.log(`[web-api] principal-write ${JSON.stringify({
      id: Principal.Id,
      workspace: WorkspaceName,
      keySha256: crypto.createHash('sha256').update(Key, 'utf8').digest('hex').slice(0, 16),
      replayed: Reservation.replayed,
      actions: ActionCounts,
      ids: Prepared.map(ArgItem => ArgItem.reminderId),
      counts: Payload?.success === true ? Payload.data.counts : null,
    })}`);
    ArgRes.status(200).json(Payload);
  }

  /**
   * The work a principal bulk request runs inside its idempotency reservation (GH-301 Phase 2): durable create
   * replay, the enabled-channel rule, a version check of every item before any write, then the shared serial
   * apply with each writer re-checking the version at the moment of mutation.
   * @param {{Id: string}} ArgPrincipal Principal.
   * @param {string} ArgWorkspaceName Workspace.
   * @param {string} ArgKey Idempotency-Key.
   * @param {string} ArgFingerprint Request-body hash.
   * @param {Record<string, any>[]} ArgPrepared Prepared actions.
   * @returns {Promise<Record<string, any>>} Response payload.
   */
  async #RunPrincipalBulkAsync(ArgPrincipal, ArgWorkspaceName, ArgKey, ArgFingerprint, ArgPrepared) {
    const WorkspaceExists = await workspaces.WorkspaceExistsAsync(ArgWorkspaceName);
    if(!WorkspaceExists) return { success: false, data: 'Error: Workspace not found.' };
    const RemindersModule = this.#SlackAppsByWorkspace.get(ArgWorkspaceName)?.RemindersModule;
    if(!RemindersModule) return { success: false, data: 'Error: Workspace is not running.' };

    const Create = ArgPrepared.find(ArgItem => ArgItem.action === 'create');
    if(Create) {
      const ApiCreateKey = crypto.createHash('sha256').update(`${ArgPrincipal.Id}\n${ArgWorkspaceName}\n${ArgKey}`, 'utf8').digest('hex');
      const Existing = /** @type {any} */ (RemindersModule.FindPendingReminderByApiCreateKey(ApiCreateKey));
      if(Existing) {
        if(Existing.ApiCreateFingerprint !== ArgFingerprint)
          return { success: false, data: 'Error: Idempotency-Key was already used with a different request body.', code: 'idempotency-key-reused' };
        // the first attempt may have failed after queueing; persist and resume List fanout before acknowledging.
        try {
          await RemindersModule.SaveRemindersNowAsync(ApiCreateKey);
        } catch {
          return { success: false, data: 'Error: the earlier create has unfinished save or Lists work; retry.', code: 'save-failed' };
        }
        return { success: true, data: { results: [{ action: 'create', status: 'created', reminderId: Existing.ReminderID, replayed: true, version: GetReminderVersion(Existing) }], counts: { created: 1 } } };
      }
      if(!RemindersModule.AreRemindersEnabledForChannel(Create.channelId))
        return { success: false, data: 'Error: create is only allowed in a channel with auto-scheduling enabled.', code: 'channel-not-enabled' };
      Create.ApiCreateKey = ApiCreateKey;
      Create.ApiCreateFingerprint = ArgFingerprint;
    } else {
      /** @type {{reminderId: string, version: string}[]} */
      const Conflicts = [];
      for(const Item of ArgPrepared) {
        const Current = RemindersModule.GetAllReminders().find((/** @type {any} */ ArgR) => ArgR.ReminderID === Item.reminderId);
        if(Current && GetReminderVersion(Current) !== Item.ExpectedVersion) Conflicts.push({ reminderId: Item.reminderId, version: GetReminderVersion(Current) });
      }
      if(Conflicts.length > 0)
        return { success: false, data: 'Error: some reminders changed since you read them; re-read and retry.', code: 'version-conflict', conflicts: Conflicts };
    }

    // each writer reports the version its change produced at the moment of mutation (OnVersion), so a bot never
    // receives a version that silently includes someone else's later edit.
    ArgPrepared.forEach(ArgItem => { ArgItem.OnVersion = (/** @type {string} */ ArgVersion) => { ArgItem.ProducedVersion = ArgVersion; }; });
    const Payload = await this.#RunBulkAsync(ArgWorkspaceName, ArgPrepared, ArgItem => `api-bot:${ArgPrincipal.Id}:${ArgItem.action}`);
    if(Payload.success === true) {
      Payload.data.results.forEach((/** @type {any} */ ArgResult, /** @type {number} */ ArgIndex) => {
        const Item = ArgPrepared[ArgIndex];
        if(['created', 'updated', 'partial'].includes(ArgResult.status) && Item.ProducedVersion) ArgResult.version = Item.ProducedVersion;
        else if(ArgResult.status === 'unchanged') ArgResult.version = Item.ExpectedVersion; // nothing changed: the version the bot sent still stands
      });
    }
    return Payload;
  }

  /**
   * Principal-only request shape (GH-301): only `actions` on the body, only `action`/`reminderId`/`reason` on
   * each action, only complete/cancel, and reminder ids in UUID form. Throws a coded error; the whole batch
   * is refused before any write.
   * @param {any} ArgBody Request body.
   */
  static #CheckPrincipalBulkShape(ArgBody) {
    if(!ArgBody || typeof ArgBody !== 'object' || Array.isArray(ArgBody))
      throw CodedError('invalid-request', 'body must be a JSON object.');
    for(const Key of Object.keys(ArgBody)) {
      if(!PrincipalBulkEnvelopeKeys.includes(Key)) throw CodedError('unknown-field', `unknown field "${Key}".`);
    }
    if(!Array.isArray(ArgBody.actions)) return; // the shared check reports the missing array
    const HasCreate = ArgBody.actions.some((/** @type {any} */ ArgItem) => ArgItem?.action === 'create');
    if(HasCreate && ArgBody.actions.length > 1)
      throw CodedError('create-must-be-alone', 'a bot create must be the only action in its request.');
    /** @type {Set<string>} */
    const Seen = new Set();
    ArgBody.actions.forEach((/** @type {any} */ ArgItem, /** @type {number} */ ArgIndex) => {
      const At = `actions[${ArgIndex}]`;
      if(!ArgItem || typeof ArgItem !== 'object' || Array.isArray(ArgItem)) throw CodedError('invalid-request', `${At}: must be an object.`);
      const AllowedKeys = Object.prototype.hasOwnProperty.call(PrincipalBulkActionKeys, ArgItem.action) ? PrincipalBulkActionKeys[ArgItem.action] : null;
      if(!AllowedKeys)
        throw CodedError('action-not-allowed', `${At}: bots may create, retitle, reschedule, complete or cancel.`);
      for(const Key of Object.keys(ArgItem)) {
        if(!AllowedKeys.includes(Key)) throw CodedError('unknown-field', `${At}: unknown field "${Key}".`);
      }
      if(ArgItem.action === 'create') {
        const Ids = ArgItem.assigneeIds;
        if(!Array.isArray(Ids) || Ids.length === 0 || Ids.length > MaxPrincipalCreateAssignees)
          throw CodedError('invalid-request', `${At}: create needs assigneeIds (1-${MaxPrincipalCreateAssignees} Slack user ids).`);
        return;
      }
      if(typeof ArgItem.reminderId !== 'string' || !ReminderIdPattern.test(ArgItem.reminderId))
        throw CodedError('invalid-reminder-id', `${At}: reminderId must be a reminder UUID.`);
      if(typeof ArgItem.ifMatch !== 'string' || !VersionPattern.test(ArgItem.ifMatch))
        throw CodedError('if-match-required', `${At}: ifMatch must be the reminder's current version (16 hex characters).`);
      if(Seen.has(ArgItem.reminderId))
        throw CodedError('duplicate-reminder', `${At}: a bot request may touch each reminder only once.`);
      Seen.add(ArgItem.reminderId);
    });
  }

  /**
   * Shared request validation for the bulk route: the actions array and every item. Throws on any error.
   * @param {any} ArgBody Request body.
   * @returns {Record<string, any>[]} Prepared actions.
   */
  static #PrepareBulkRequest(ArgBody) {
    const Actions = ArgBody?.actions;
    if(!Array.isArray(Actions) || Actions.length === 0)
      throw new Error('actions must be a non-empty array.');
    if(Actions.length > MaxBulkReminderActions)
      throw new Error(`actions must contain at most ${MaxBulkReminderActions} items.`);
    return Actions.map((ArgItem, ArgIndex) => WebAPI.#PrepareBulkReminderAction(ArgItem, ArgIndex));
  }

  /**
   * Apply validated bulk actions serially through the workspace's writers and build the response payload.
   * @param {string} ArgWorkspaceName Workspace name.
   * @param {Record<string, any>[]} ArgPrepared Prepared actions.
   * @param {(ArgItem: Record<string, any>) => string} ArgReasonFor Reason recorded for each item.
   * @returns {Promise<{success: boolean, data: any}>}
   */
  async #RunBulkAsync(ArgWorkspaceName, ArgPrepared, ArgReasonFor) {
    try {
      const WorkspaceExists = await workspaces.WorkspaceExistsAsync(ArgWorkspaceName);
      if(!WorkspaceExists) throw new Error('Workspace not found.');
      const RemindersModule = this.#SlackAppsByWorkspace.get(ArgWorkspaceName)?.RemindersModule;
      if(!RemindersModule) throw new Error('Workspace is not running.');

      // serial on purpose: each writer persists the queue, and per-item order keeps results readable.
      const Results = [];
      for(const Item of ArgPrepared) {
        const Reason = ArgReasonFor(Item);
        /** @type {Record<string, any>} */
        // reminderId first keeps GH-279 complete/cancel responses byte-identical.
        const Result = { ...(Item.reminderId ? { reminderId: Item.reminderId } : {}), action: Item.action };
        try {
          if(Item.Review) {
            const Pending = RemindersModule.GetAllReminders();
            for(const Expected of Item.Review) {
              const Current = Pending.find((/** @type {any} */ ArgRow) => ArgRow.ReminderID === Expected.ReminderID);
              if(!Current || ['completed', 'canceled', 'dead-letter'].includes(Current.State)
                || Object.keys(Expected).some(ArgField => JSON.stringify(Reflect.get(Current, ArgField) ?? null) !== JSON.stringify(Expected[ArgField] ?? null)))
                throw new Error('Review is stale. Check the remaining reminders again.');
              if(Expected.ReminderID === Item.reminderId) Item.ExpectedVersion = GetReminderVersion(Current);
            }
          }
          Object.assign(Result, await WebAPI.#ApplyBulkReminderActionAsync(RemindersModule, Item, Reason));
          // already applied targets are no longer prerequisites. Retained copies remain guarded on every cancel.
          if(Item.Review) Item.Review.splice(Item.Review.findIndex((/** @type {any} */ ArgRow) => ArgRow.ReminderID === Item.reminderId), 1);
        } catch(error) {
          Result.status = 'error';
          Result.error = error.message;
        }
        Results.push(Result);
      }

      /** @type {Record<string, number>} */
      const Counts = {};
      for(const Result of Results) Counts[Result.status] = (Counts[Result.status] || 0) + 1;
      return { success: true, data: { results: Results, counts: Counts } };
    } catch(error) {
      return { success: false, data: `Error: ${error.message}` };
    }
  }

  /**
   * Validate one bulk action and return it in the shape the apply step uses. Throws on any error, so
   * the caller refuses the whole batch before any write.
   * @param {any} ArgItem Raw action from the request body.
   * @param {number} ArgIndex Its position, for error messages.
   * @returns {Record<string, any>}
   */
  static #PrepareBulkReminderAction(ArgItem, ArgIndex) {
    const At = `actions[${ArgIndex}]`;
    const Action = ArgItem?.action;
    if(!BulkReminderActionNames.includes(Action))
      throw new Error(`${At}: invalid action "${Action}" (expected ${BulkReminderActionNames.join(', ')}).`);
    if(ArgItem.reason !== undefined && typeof ArgItem.reason !== 'string')
      throw new Error(`${At}: reason must be a string when given.`);
    if(Action !== 'create' && (typeof ArgItem.reminderId !== 'string' || ArgItem.reminderId.length === 0))
      throw new Error(`${At}: each action needs a reminderId string.`);

    /** @type {Record<string, any>} */
    const Prepared = { action: Action, reason: ArgItem.reason, reminderId: Action === 'create' ? undefined : ArgItem.reminderId };
    if(Action === 'set-links') {
      try { Prepared.githubUrls = NormalizeGitHubLinks(ArgItem.githubUrls); }
      catch { throw CodedError('invalid-github-links', `${At}: githubUrls must be at most 20 exact HTTPS GitHub issue/PR URLs.`); }
    }
    if(Action === 'retitle' || Action === 'create') {
      if(typeof ArgItem.title !== 'string') throw new Error(`${At}: title must be a string.`);
      const Title = NormalizeReminderTitle(ArgItem.title).text;
      if(!Title) throw new Error(`${At}: title is empty after normalization.`);
      if(Action === 'retitle' && ArgItem.force !== true) {
        const Check = ValidateReminderTitle(Title);
        if(!Check.ok) throw new Error(`${At}: title "${Title}" refused (${Check.reasons.join(', ')}); pass force: true to keep it.`);
      }
      Prepared.title = Title;
    }
    if(Action === 'reschedule' || Action === 'create') {
      const DueDate = typeof ArgItem.dueDate === 'string' ? new Date(ArgItem.dueDate) : null;
      if(!DueDate || isNaN(DueDate.getTime())) throw new Error(`${At}: dueDate must be an ISO date string.`);
      Prepared.dueDate = DueDate;
    }
    if(Action === 'reassign' || (Action === 'create' && ArgItem.assigneeIds !== undefined)) {
      const Ids = ArgItem.assigneeIds;
      if(!Array.isArray(Ids) || Ids.length === 0 || !Ids.every(ArgId => typeof ArgId === 'string' && SlackUserIdPattern.test(ArgId)))
        throw new Error(`${At}: assigneeIds must be a non-empty array of Slack user ids.`);
      Prepared.assigneeIds = Ids;
    }
    if(Action === 'create') {
      if(typeof ArgItem.channelId !== 'string' || ArgItem.channelId.length === 0)
        throw new Error(`${At}: create needs a channelId.`);
      if(ArgItem.senderId !== undefined && (typeof ArgItem.senderId !== 'string' || !SlackUserIdPattern.test(ArgItem.senderId)))
        throw new Error(`${At}: senderId must be a Slack user id.`);
      if(!Prepared.assigneeIds && !ArgItem.senderId)
        throw new Error(`${At}: create needs an owner (assigneeIds or senderId).`);
      Prepared.channelId = ArgItem.channelId;
      Prepared.senderId = ArgItem.senderId ?? null;
    }
    return Prepared;
  }

  /**
   * Apply one validated bulk action through the module's writer.
   * @param {import('./reminders-module')} ArgModule Live RemindersModule of the workspace.
   * @param {Record<string, any>} ArgItem Prepared action.
   * @param {string} ArgReason Reason recorded with the change.
   * @returns {Promise<Record<string, any>>} `status` plus any detail.
   */
  static async #ApplyBulkReminderActionAsync(ArgModule, ArgItem, ArgReason) {
    switch(ArgItem.action) {
      case 'complete': {
        // GH-301: a version-checked (bot) call keeps `conflict` distinct; legacy calls pass no options.
        const Closed = ArgItem.ExpectedVersion
          ? await ArgModule.CompleteReminderByIdAsync(ArgItem.reminderId, ArgReason, { ExpectedVersion: ArgItem.ExpectedVersion })
          : await ArgModule.CompleteReminderByIdAsync(ArgItem.reminderId, ArgReason);
        return { status: Closed === 'conflict' ? 'conflict' : Closed ? 'completed' : 'not-found' };
      }
      case 'cancel': {
        const Closed = ArgItem.ExpectedVersion
          ? await ArgModule.CancelReminderFromListAsync(ArgItem.reminderId, ArgReason, { ExpectedVersion: ArgItem.ExpectedVersion })
          : await ArgModule.CancelReminderFromListAsync(ArgItem.reminderId, ArgReason);
        return { status: Closed === 'conflict' ? 'conflict' : Closed ? 'canceled' : 'not-found' };
      }
      case 'set-links':
        return { status: await ArgModule.SetReminderGitHubLinksAsync(ArgItem.reminderId, ArgItem.githubUrls, ArgReason, { ExpectedVersion: ArgItem.ExpectedVersion, OnVersion: ArgItem.OnVersion }) };
      case 'retitle':
        return { status: await ArgModule.UpdateReminderSummaryFromListAsync(ArgItem.reminderId, ArgItem.title, ArgReason, {
          SyncLists: true, ReturnStatus: true, ...(ArgItem.ExpectedVersion ? { ExpectedVersion: ArgItem.ExpectedVersion, OnVersion: ArgItem.OnVersion } : {}),
        }) };
      case 'reschedule':
        return WebAPI.#WithListFailures(ArgItem.ExpectedVersion
          ? await ArgModule.RescheduleReminderAsync(ArgItem.reminderId, ArgItem.dueDate, ArgReason, { ExpectedVersion: ArgItem.ExpectedVersion, OnVersion: ArgItem.OnVersion })
          : await ArgModule.RescheduleReminderAsync(ArgItem.reminderId, ArgItem.dueDate, ArgReason));
      case 'reassign':
        return WebAPI.#WithListFailures(await ArgModule.ReassignReminderAsync(ArgItem.reminderId, ArgItem.assigneeIds, ArgReason));
      case 'create': {
        const Created = await ArgModule.CreateReminderFromListRowAsync({
          summary: ArgItem.title,
          dueDate: ArgItem.dueDate.toISOString(),
          assigneeID: null,
          assigneeIDs: ArgItem.assigneeIds ?? [],
          targetChannelID: ArgItem.channelId,
          originalSenderID: ArgItem.senderId,
        }, { SkipListSync: false, RequireOwner: true, ...(ArgItem.ApiCreateKey ? { ApiCreateKey: ArgItem.ApiCreateKey, ApiCreateFingerprint: ArgItem.ApiCreateFingerprint, OnVersion: ArgItem.OnVersion } : {}) });
        return Created.ok
          ? { status: 'created', reminderId: Created.reminder?.ReminderID }
          : { status: 'error', error: Created.error };
      }
      default:
        throw new Error(`unhandled action ${ArgItem.action}`);
    }
  }

  /**
   * Turn a writer result that lists lagging Slack Lists into a `partial` item: the reminder itself
   * changed, but those lists did not follow.
   * @param {{status: string, listFailures?: string[]}} ArgResult Writer result.
   * @returns {Record<string, any>}
   */
  static #WithListFailures(ArgResult) {
    if(ArgResult.status === 'updated' && Array.isArray(ArgResult.listFailures) && ArgResult.listFailures.length > 0) {
      return {
        status: 'partial',
        error: `reminder updated, but these Slack Lists did not follow: ${ArgResult.listFailures.join('; ')}. Sending the same change again reports unchanged; fix the lists by hand.`,
      };
    }
    return { status: ArgResult.status };
  }

  /**
   * Handle GET /admin/dashboard/workspaces request. Returns the list of workspace names so the
   * read-only reminders dashboard can populate its workspace selector. Admin-session protected
   * (non-exempt /admin/* route).
   * @param {import('express').Request} _ArgReq Request object.
   * @param {import('express').Response} ArgRes Response object.
   */
  async #HandleGetDashboardWorkspacesAsync(_ArgReq, ArgRes) {
    try {
      const WorkspaceNames = await workspaces.EnumerateWorkspaceNamesAsync();
      ArgRes.status(200).json({ success: true, data: WorkspaceNames });
    } catch(error) {
      ArgRes.status(200).json({ success: false, data: `Error: ${error.message}` });
    }
  }

  /**
   * Handle GET /admin/dashboard/reminders?workspace=NAME request. Builds a flat, display-ready
   * payload for the read-only reminders dashboard: task name, assignee, assignor, due date and
   * completed date per reminder. Admin-session protected (non-exempt /admin/* route).
   * @param {import('express').Request} ArgReq Request object.
   * @param {import('express').Response} ArgRes Response object.
   */
  async #HandleGetDashboardRemindersAsync(ArgReq, ArgRes) {
    try {
      const WorkspaceName = typeof ArgReq.query.workspace === 'string' ? ArgReq.query.workspace : '';
      if(!WorkspaceName)
        throw new Error('A workspace query parameter is required.');

      const WorkspaceExists = await workspaces.WorkspaceExistsAsync(WorkspaceName);
      if(!WorkspaceExists)
        throw new Error('Workspace not found.');

      const { Reminders } = await this.#ReadWorkspaceRemindersAsync(WorkspaceName);
      const CompletedRecords = await this.#ReadWorkspaceCompletedAsync(WorkspaceName);

      const ExportData = await this.#BuildDashboardReminderExportAsync(
        WorkspaceName,
        Reminders,
        CompletedRecords,
        this.#SlackAppsByWorkspace.get(WorkspaceName) ?? null
      );
      ArgRes.status(200).json({ success: true, data: ExportData });
    } catch(error) {
      ArgRes.status(200).json({ success: false, data: `Error: ${error.message}` });
    }
  }

  /**
   * Build the read-only dashboard payload. Each reminder becomes a flat record with a
   * human-readable task name (extracted the same way the Slack digest does), resolved assignee
   * and assignor display names, its due date (ShouldPostOn) and — when the reminder has been
   * completed — its completed date pulled from the workspace completion history. Reminders that
   * exist only in the completion history (already removed from the active file) are folded in so
   * finished tasks still appear. A single NameCache is shared across the whole build so each
   * Slack user is resolved at most once.
   * @param {string} ArgWorkspaceName Workspace name.
   * @param {any[]} ArgReminders Raw active reminder records from disk.
   * @param {any[]} ArgCompletedRecords Raw completion history records from disk.
   * @param {import('./slack-app')|null} ArgSlackApp Live SlackApp (names/permalinks) or null.
   * @returns {Promise<object>}
   */
  async #BuildDashboardReminderExportAsync(ArgWorkspaceName, ArgReminders, ArgCompletedRecords, ArgSlackApp) {
    // index completion history by reminder id; a reminder may have multiple completion rows over
    // time, so keep the most recent completion timestamp.
    const CompletedMsById = new Map();
    for(const Record of ArgCompletedRecords) {
      const ReminderId = typeof Record?.reminderId === 'string' ? Record.reminderId : null;
      const CompletedMs = typeof Record?.completedMs === 'number' ? Record.completedMs : null;
      if(!ReminderId || CompletedMs === null)
        continue;
      const Existing = CompletedMsById.get(ReminderId);
      if(Existing === undefined || CompletedMs > Existing)
        CompletedMsById.set(ReminderId, CompletedMs);
    }

    const NameCache = new Map();
    const SeenReminderIds = new Set();
    const Rows = [];

    for(const RawReminder of ArgReminders) {
      const Record = /** @type {any} */ (this.#BuildRebalanceReminderRecord(RawReminder));
      if(Record.reminderId)
        SeenReminderIds.add(Record.reminderId);

      const Summary = RemindersDisplayUtils.ExtractCompactSummary(Record.reminderMessageText);
      const AssigneeId = Record.assigneeId || Record.originalSenderId || null;
      const AssignorId = Record.originalSenderId || null;

      // resolve display names for the assignee, assignor and any users @-mentioned in the summary.
      // GH-432: canonical mention-extraction grammar (SlackFormatUtils.ExtractUserMentions) instead
      // of a locally re-derived regex.
      const MentionedIds = SlackFormatUtils.ExtractUserMentions(Summary);
      /** @type {Record<string, string>} */
      const NamesById = {};
      for(const UserId of new Set([AssigneeId, AssignorId, ...MentionedIds].filter(Boolean))) {
        const Name = await this.#ResolveUserDisplayNameAsync(ArgSlackApp, NameCache, UserId);
        if(Name) NamesById[UserId] = Name;
      }

      const CompletedMs = Record.reminderId ? CompletedMsById.get(Record.reminderId) : undefined;

      Rows.push({
        reminderId: Record.reminderId,
        taskName: RemindersDisplayUtils.ToWebSafeSummary(Summary, NamesById),
        assigneeId: AssigneeId,
        assigneeName: AssigneeId ? (NamesById[AssigneeId] || AssigneeId) : null,
        assignorId: AssignorId,
        assignorName: AssignorId ? (NamesById[AssignorId] || AssignorId) : null,
        createdOn: Record.createdOn,
        dueDate: Record.shouldPostOn,
        completedDate: CompletedMs !== undefined ? new Date(CompletedMs).toISOString() : null,
        state: CompletedMs !== undefined ? 'completed' : Record.state,
        permalink: this.#BuildReminderArchivePermalink(ArgWorkspaceName, Record.originalChannelId, Record.originalMessageId),
      });
    }

    // fold in completion-history rows for reminders no longer present in the active file so
    // finished tasks still show up on the dashboard.
    for(const Record of ArgCompletedRecords) {
      const ReminderId = typeof Record?.reminderId === 'string' ? Record.reminderId : null;
      if(!ReminderId || SeenReminderIds.has(ReminderId))
        continue;
      SeenReminderIds.add(ReminderId);

      const AssigneeId = typeof Record?.assigneeID === 'string' && Record.assigneeID.length > 0 ? Record.assigneeID : null;
      /** @type {Record<string, string>} */
      const NamesById = {};
      if(AssigneeId) {
        const Name = await this.#ResolveUserDisplayNameAsync(ArgSlackApp, NameCache, AssigneeId);
        if(Name) NamesById[AssigneeId] = Name;
      }
      const CompletedMs = typeof Record?.completedMs === 'number' ? Record.completedMs : null;

      Rows.push({
        reminderId: ReminderId,
        taskName: RemindersDisplayUtils.ToWebSafeSummary(
          RemindersDisplayUtils.ExtractCompactSummary(Record?.summary ?? ''),
          NamesById
        ),
        assigneeId: AssigneeId,
        assigneeName: AssigneeId ? (NamesById[AssigneeId] || AssigneeId) : null,
        assignorId: null,
        assignorName: null,
        createdOn: null,
        dueDate: this.#NormalizeReminderDateValue(Record?.dueDate),
        completedDate: CompletedMs !== null ? new Date(CompletedMs).toISOString() : null,
        state: 'completed',
        permalink: this.#BuildReminderArchivePermalink(ArgWorkspaceName, Record?.sourceChannelID ?? null, null),
      });
    }

    return {
      workspaceName: ArgWorkspaceName,
      fetchedAt: new Date().toISOString(),
      reminderCount: Rows.length,
      reminders: Rows,
    };
  }

  /**
   * Build a best-effort Slack archive permalink for a reminder's originating message. Returns
   * null when the channel or message id is unavailable. Same URL construction as the rebalance
   * export's fallback permalink.
   * @param {string} ArgWorkspaceName Workspace name (Slack subdomain).
   * @param {string|null} ArgChannelId Originating channel id.
   * @param {string|null} ArgMessageId Originating message ts.
   * @returns {string|null}
   */
  #BuildReminderArchivePermalink(ArgWorkspaceName, ArgChannelId, ArgMessageId) {
    if(!ArgChannelId || !ArgMessageId)
      return null;
    return `https://${ArgWorkspaceName}.slack.com/archives/${ArgChannelId}/p${ArgMessageId.replace('.', '')}`;
  }

  /**
   * Handle DELETE /workspace/:name request.
   * @param {import('express').Request} ArgReq Request object.
   * @param {import('express').Response} ArgRes Response object.
   */
  async #HandleDeleteWorkspaceAsync(ArgReq, ArgRes) {
    // delete the given workspace and return a success or failure response. NOTE: if the workspace
    // does not exist, an error will be thrown and a failure response will be returned.
    try {
      await workspaces.DeleteWorkspaceAsync(ArgReq.params.name);
      ArgRes.status(200).json({ success: true, data: 'Workspace deleted.' });
    } catch(error) {
      ArgRes.status(200).json({ success: false, data: `Error: ${error.message}` });
    }
  }

  /**
   * Handle POST /settings/last-file-path request.
   * @param {import('express').Request} ArgReq Request object.
   * @param {import('express').Response} ArgRes Response object.
   */
  async #HandlePostLastFilePathAsync(ArgReq, ArgRes) {
    try {
      const PathValue = ArgReq.body.path;
      if(typeof PathValue !== 'string' || PathValue.length === 0)
        throw new Error('Invalid path.');

      await this.#SettingsModule.SetLastManualFilePathAsync(PathValue);
      ArgRes.status(200).json({ success: true, data: 'Path saved.' });
    } catch(error) {
      ArgRes.status(200).json({ success: false, data: `Error: ${error.message}` });
    }
  }

  /**
   * Handle GET /settings/last-file-path request.
   * @param {import('express').Request} _ArgReq Request object.
   * @param {import('express').Response} ArgRes Response object.
   */
  async #HandleGetLastFilePathAsync(_ArgReq, ArgRes) {
    try {
      const Value = this.#SettingsModule.GetLastManualFilePath();
      ArgRes.status(200).json({ success: true, data: Value });
    } catch(error) {
      ArgRes.status(200).json({ success: false, data: `Error: ${error.message}` });
    }
  }

  /**
   * Start the Web API server.
   * @returns {Promise<void>}
   */
  async StartAsync() {
    // start the express server and return a promise that resolves when the server is listening.
    return new Promise((ArgResolve, ArgReject) => {
      this.#ExpressServer = this.#ExpressApp.listen(this.#PortNumber, ArgError => {
        if(ArgError) {
          ArgReject(ArgError);
          return;
        }

        const BoundAddress = this.#ExpressServer.address();
        if(BoundAddress && typeof BoundAddress !== 'string')
          this.#PortNumber = BoundAddress.port;

        ArgResolve();
      });
    });
  }

  /**
   * Stop the Web API server.
   * @returns {Promise<void>}
   */
  async StopAsync() {
    // stop the express server and return a promise that resolves when the server is closed.
    return new Promise((ArgResolve) => {
      // if the server hasn't been started, then resolve and exit early.
      if(!this.#ExpressServer) {
        ArgResolve();
        return;
      }

      // try to close the server gracefully, but ignore errors if it's already closed.
      try {
        this.#ExpressServer.close((/** @type {NodeJS.ErrnoException | undefined} */ ArgError) => {
          // ignore ERR_SERVER_NOT_RUNNING error as it means the server is already stopped.
          if(ArgError && ArgError.code !== 'ERR_SERVER_NOT_RUNNING') {
            console.error('Error stopping web API server:', ArgError);
          }
          // always resolve to allow shutdown to continue.
          ArgResolve();
        });
      } catch(error) {
        // if close() throws synchronously (e.g., server already closed), just resolve.
        if(error.code !== 'ERR_SERVER_NOT_RUNNING') {
          console.error('Error stopping web API server:', error);
        }
        ArgResolve();
      }
      
      // clear the server reference.
      this.#ExpressServer = null;
    });
  }

  /**
   * Get the port number.
   * @returns {number}
   */
  get PortNumber() {
    return this.#PortNumber;
  }
}

// export the class.
module.exports = WebAPI;
