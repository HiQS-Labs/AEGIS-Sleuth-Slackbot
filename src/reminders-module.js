// import required modules.
const fs = require('fs').promises;
const { NormalizeGitHubLinks } = require('./github-url-utils');
const path = require('path');
const crypto = require('crypto');
const SlackApp = require('./slack-app');
const WorkspaceAI = require('./workspace-ai');
const workspaces = require('./workspaces');
const DateUtils = require('./date-utils');
const RemindersChannelSettings = require('./reminders-channel-settings');
const RemindersDndSettings = require('./reminders-dnd-settings');
const RemindersAIPipeline = require('./reminders-ai-pipeline');
const RemindersReactionHandler = require('./reminders-reaction-handler');
const RemindersAppMentionHandler = require('./reminders-app-mention-handler');
const DecisionExplain = require('./decision-explain');
const ReminderSchedulingPlan = require('./reminder-scheduling-plan');
const ContextResolution = require('./reminder-context-resolution');
const TaskGrounding = require('./task-grounding');
const ReminderDisplaySelection = require('./reminder-display-selection');
const ReminderTextCompletion = require('./reminder-text-completion');
const ReminderJudgement = require('./reminder-judgement');
const {
  GetAlphabeticalLabel,
  BuildCompactTextForReminder,
  PostBucketedReminderSectionsAsync,
} = require('./reminders-display-utils');
const { ExtractGitHubUrls } = require('./github-url-utils');
const { LoadClientMappingsSync, ResolveClientIdentity, GetClientDefaults, ResolveClientNameForReminder, ApplyClientPrefix } = require('./client-mapping');
const { BuildWorkspaceSnapshot } = require('./workspace-snapshot');
const { WriteFileDurableAsync, AppendFileDurableAsync, SweepStaleTempsAsync } = require('./durable-write');
const { FindRelatedOpenReminders, BuildRelatedFootnote } = require('./connection-surfacing');
const GitHubCommentRelay = require('./github-comment-relay');
const SlackFormatUtils = require('./slack-format-utils');
const CompletionStore = require('./completion-store');
const { createEventStore, CURRENT_SCHEMA_VERSION } = require('./event-store');
const { createLedgerCoverage } = require('./ledger-coverage');
const { createDecisionCorpusStore } = require('./decision-corpus-store');
const { FoldReminderReadModels, ReadWithProjectionFallbackAsync } = require('./reminders-projection');
const { CollectDiagnosticsBaselineAsync, FormatDiagnosticsBaselineLines } = require('./diagnostics-report');

// add typedefs for OpenAI-defined types (just import them from workspace-ai.js to avoid duplication).
/**
 * @typedef {import('./workspace-ai').ResponseSchema} ResponseSchema
 */

/**
 * Information about a reminder extracted from a message by the GPT model.
 * @typedef {Object} GptReminderInfo
 * @property {string} actionable_language Verbatim quotation of the actionable language detected in the message.
 * @property {string} scheduling_trigger Verbatim quotation of the trigger associated with the actionable language.
 * @property {string} reminder_message Brief reminder of the actionable task that a user should perform.
 * @property {string} [context] GH-43 Phase 3: one short line of WHY this task matters, drawn from the
 * surrounding message. Rendered subordinately beneath the task bullet, never fused into it. Optional
 * because recorded responses and older captures predate the field.
 * @property {'speaker'|'mentioned'|'unclear'} [owner] GH-43 Phase 1B: who the analyzer judged is going
 * to DO this task, from the grammatical subject of the actionable language. Optional because recorded
 * responses and older captures predate the field.
 * @property {string[]} [owner_mentions] Slack user IDs the analyzer says were asked to do it.
 * Populated only when `owner` is `mentioned`, and always intersected with the mentions actually
 * present in the source before use — the model may narrow the set, never extend it.
 * @property {string} [object_ref] GH-250 phase 3: the concrete thing the task is about, in the
 * source's own words. Grounded before use.
 * @property {string[]} [subtasks] GH-250 phase 3: at most 3 named sub-items, validated before use.
 * @property {{from: string, by: 'model', reasons: string[]}} [title_repair] Set by
 * `#RepairRefusedTitlesAsync` when the repair decision replaced `reminder_message`.
 */

/**
 * Represents the response from the GPT model when analyzing a message for reminders.
 * @typedef {Object} GptReminderResponse
 * @property {'schedule' | 'ignore'} recommendation Indicates whether a reminder should be scheduled or ignored.
 * @property {string} rationale Explanation for the recommendation, used for debugging and informing users.
 * @property {GptReminderInfo[]} reminders Array of GptReminderInfo objects (empty if 'recommendation' is 'ignore').
 */

/**
 * Represents the components of a datetime and the rationale for how they were computed or extracted by the GPT.
 * @typedef {Object} GptDateExtractionResult
 * @property {number} year Extracted or computed year component of the date.
 * @property {number} month Extracted or computed month component of the date (1-based, i.e. January is 1).
 * @property {number} day Extracted or computed day component of the date.
 * @property {number} hour Extracted or computed hour component in 24-hour format.
 * @property {number} minute Extracted or computed minute component.
 * @property {number} second Extracted or computed second component.
 * @property {string} rationale Detailed explanation of how and why the extracted or computed values were arrived at.
 */

/**
 * Represents the result of extracting a date from a scheduling trigger using the GPT model.
 * @typedef {Object} DateExtractionResult
 * @property {boolean} success Was the date successfully extracted?
 * @property {Date|null} date Extracted date, or null if extraction failed.
 * @property {string} phrase Phrase that was used to extract the date.
 * @property {boolean} [wasAdjustedForward] True if the date was in the past and pushed forward.
 */

/**
 * Stores information about a reminder to be posted in the future.
 * @typedef  {Object}  ReminderInfo
 * @property {string}  ReminderID          UUID of the reminder.
 * @property {Date}    CreatedOn           Date and time the reminder was created.
 * @property {Date}    ShouldPostOn        Date and time when the reminder should be posted.
 * @property {string}  TargetChannelID     ID of the channel where the reminder will be posted.
 * @property {string}  OriginalChannelID   ID of the channel where the original message was posted.
 * @property {string|null} [OriginalChannelName] Name of the channel where the original message was posted (stored when accessible, backwards compatible).
 * @property {string} [ConfirmedTask] Normalized task identity for distinct reviewed tasks from one source.
 * @property {string}  OriginalMessageID   ID of the message that the reminder is for.
 * @property {string|null} [OriginalThreadTs] Root thread timestamp of the original message (null for top-level messages, backwards compatible).
 * @property {string}  OriginalSenderID    ID of the user who sent the original message.
 * @property {string}  ReminderMessageText Message to post when the reminder is due.
 * @property {boolean} IgnoreSnooze        Post on snoozed days when true.
 * @property {string|null} [AssigneeID]    Deprecated compatibility mirror of the first AssigneeIDs entry. Retained for older readers.
 * @property {string[]} [AssigneeIDs]      Authoritative ordered, de-duplicated human Slack user IDs assigned to this shared reminder.
 * @property {string[]} [NotifyIDs]        GH-43 Phase 3: people the message was ADDRESSED to who did not take the work — interested parties, never owners. Disjoint from AssigneeIDs by construction. Absent on records written before this phase, which is indistinguishable from "nobody to notify" and safe: nothing keys off it. Never used for assignment, completion, or any lifecycle decision (backwards compatible).
 * @property {{sourceTs: string|null, path: string, originalText: string|null}} [EnrichedFrom] GH-55: antecedent provenance for a reminder whose task text was resolved from an EARLIER message — the source message ts, the structural path that resolved it, and the author's own words before enrichment. Present only on enriched creations; absent is indistinguishable from "not enriched" and nothing keys off it (backwards compatible). Exists so a wrong stitch can be read back after the fact rather than being invisible.
 * @property {string[]|null} [GitHubUrls]  GitHub issue or PR URLs extracted from the original message (backwards compatible).
 * @property {boolean} [GitHubRelayStopped] When true, no further Slack thread messages will be relayed to linked GitHub issues (backwards compatible).
 * @property {boolean} [GitHubRelayStarted] When true, at least one message has already been relayed; the first relay includes the Slack thread permalink (backwards compatible).
 * @property {string|null} [clientId] Stable client slug (e.g. "client-a"), stamped at creation or resolved at read time. Null when unmatched (backwards compatible).
 * @property {string|null} [projectId] Project identifier — null in v1; reserved for a future phase (backwards compatible).
 * @property {boolean} [DndHeld] When true, this reminder was held by DND while due/overdue and remains eligible for delivery on the next check after DND is disabled, bypassing the 24-hour age threshold (backwards compatible).
 * @property {'scheduled'|'due'|'overdue'|'snoozed'|'posting'|'posted'|'rescheduled'|'failed'|'completed'|'canceled'|'dead-letter'} [State]
 * Reminder lifecycle state. Managed exclusively via #TransitionReminderState() — never set directly.
 * Optional because legacy reminders may lack it; backfilled to 'scheduled' on load.
 * Legacy 'due' state is promoted to 'overdue' on load (backward compat).
 * See RemindersModule.ReminderState for valid transitions and FSM contract.
 */

class RemindersModule {
  /**
   * Reminder lifecycle state constants.
   *
   * FSM STATUS: State is the primary controller of reminder lifecycle. #CheckRemindersAsync runs two passes each
   * cycle: a mark pass (scheduled/failed → overdue, no Slack I/O) and a post pass (overdue → posting, with
   * auto-post threshold). Reminders overdue by more than 24 hours accumulate in 'overdue' and appear in the
   * "show my reminders" past-due buckets without flooding Slack on app restart.
   *
   * VALID TRANSITIONS (enforce when adding new code paths):
   *   scheduled  →  overdue            (mark pass: time-reached or force-process-all)
   *   failed     →  overdue            (mark pass: retry — always post-eligible regardless of age)
   *   overdue    →  posting            (post pass: within auto-post threshold or retry-eligible)
   *   overdue    →  snoozed            (post pass: snooze-day suppression)
   *   snoozed    →  scheduled          (after advancing ShouldPostOn to next non-snooze day)
   *   posting    →  posted | failed
   *   posted     →  rescheduled
   *   rescheduled→  scheduled          (waiting for next mark pass)
   *   scheduled  →  completed          (terminal: white_check_mark reaction, or a text completion reply in the
   *                                     reminder thread — "done", "@Sleuth I did this" — not persisted, reminder deleted)
   *   scheduled  →  canceled           (terminal: wastebasket reaction — not persisted, reminder deleted)
   *   overdue    →  completed          (terminal: white_check_mark reaction or text completion reply while overdue)
   *   overdue    →  canceled           (terminal: wastebasket reaction while overdue)
   *   posting    →  dead-letter        (terminal: bot not a channel member — not persisted, reminder deleted)
   *
   * LEGACY: 'due' is kept for backward compatibility. Reminders persisted in 'due' state are promoted to
   * 'overdue' on load. New code should never write 'due' state.
   *
   * IMPORTANT FOR LLMs AND DEVELOPERS:
   * - Always call #TransitionReminderState() when a reminder changes lifecycle stage. Never set .State directly.
   * - Always use RemindersModule.ReminderState constants. Never use raw string literals for state values.
   * - Terminal transitions (completed, canceled, dead-letter) are log-only; the reminder is deleted immediately after.
   * - If you add a new code path that changes reminder behavior, add a corresponding transition or this FSM will drift.
   */
  static ReminderState = Object.freeze({
    Scheduled: 'scheduled',
    Due: 'due',       // legacy — kept for backward compat; promoted to Overdue on load.
    Overdue: 'overdue',
    Snoozed: 'snoozed',
    Posting: 'posting',
    Posted: 'posted',
    Rescheduled: 'rescheduled',
    Failed: 'failed',
    Completed: 'completed',
    Canceled: 'canceled',
    DeadLetter: 'dead-letter',
  });

  /**
   * Slack app instance.
   * @type {SlackApp}
   */
  #SlackApp;

  /**
   * Workspace AI instance.
   * @type {WorkspaceAI}
   */
  #WorkspaceAI;

  /**
   * Channel settings manager for enable/disable per-channel reminders.
   * @type {RemindersChannelSettings}
   */
  #ChannelSettings;

  /**
   * DND settings manager for channel-level and workspace-level reminder suppression.
   * @type {RemindersDndSettings}
   */
  #DndSettings;

  /**
   * AI pipeline for reminder analysis, date extraction, and deduplication.
   * @type {RemindersAIPipeline}
   */
  #AIPipeline;

  /**
   * Reaction handler for emoji-driven reminder lifecycle transitions.
   * @type {RemindersReactionHandler}
   */
  #ReactionHandler;

  /**
   * App mention handler for command execution and reminder queries.
   * @type {RemindersAppMentionHandler}
   */
  #AppMentionHandler;

  /**
   * GitHub comment relay for forwarding Slack thread replies to GitHub issues/PRs.
   * @type {GitHubCommentRelay}
   */
  #GitHubCommentRelay;

  /**
   * Path to the file where reminders are stored on disk.
   * @type {string}
   */
  #ReminderFilePath;

  /**
   * Sleuth-owned history of completed reminders, captured at the FSM chokepoint and read by the
   * weekly summary. Independent of Slack Lists. Created and loaded in StartAsync.
   * @type {CompletionStore|null}
   */
  #CompletionStore = null;

  /**
   * P3 Phase 1 (NON-authoritative): best-effort append-only lifecycle ledger. A side log that
   * mirrors FSM transitions AFTER the in-memory mutation — mutate-first still leads, the log may
   * lag or be lossy, and a log failure can NEVER block or fail a transition. Created in StartAsync;
   * null before then (and in unit tests that skip StartAsync), in which case emission is a no-op.
   * @type {ReturnType<typeof createEventStore>|null}
   */
  #EventStore = null;

  /**
   * Workspace key the event ledger appends under (the tenant's WORKSPACE_NAME). Captured in
   * StartAsync alongside #EventStore.
   * @type {string|null}
   */
  #EventWorkspace = null;

  /**
   * Generation-aware coverage gate for the ledger (P3 Phase C). Answers the one question a payload
   * check cannot: is there any reason to believe this workspace's log is MISSING an event? Created
   * in StartAsync; null before then, in which case every call below is an optional-chained no-op.
   * @type {ReturnType<typeof createLedgerCoverage>|null}
   */
  #LedgerCoverage = null;

  /**
   * Path to the file where the reminder counter info is stored on disk.
   * @type {string}
   */
  #ReminderCounterFilePath;

  /**
   * Path to the JSONL file where false-positive training examples are appended.
   * @type {string}
   */
  #TrashedExamplesFilePath;

  /**
   * Path to the cursor file that tracks how many JSONL lines were processed by the last weekly report.
   * @type {string}
   */
  #TrashedExamplesCursorFilePath;

  /**
   * Timer ID for the weekly false-positive report scheduler.
   * @type {NodeJS.Timeout|null}
   */
  #WeeklyReportTimerID = null;

  /**
   * Timer ID for daily task digest scheduling.
   * @type {NodeJS.Timeout|null}
   */
  #DailyDigestTimerID = null;

  /**
   * Date string (YYYY-MM-DD) of the last daily digest sent in workspace timezone.
   * Used to prevent duplicate digests on the same day.
   * @type {string|null}
   */
  #LastDailyDigestDate = null;

  /**
   * Interval in milliseconds at which to check for pending reminders.
   * @type {number}
   */
  #ReminderCheckInterval = 30000; // 30 seconds.

  /**
   * Set of lowercase day names when reminders should not be posted.
   * @type {Set<string>}
   */
  #SnoozeDays = new Set();

  /**
   * Queue of pending reminders. This is saved to disk and reloaded when the app restarts.
   * @type {ReminderInfo[]}
   */
  #PendingRemindersQueue = [];

  /**
   * Map of reminders keyed by the original sender for quick lookup.
   * @type {Map<string, ReminderInfo[]>}
   */
  #RemindersBySender = new Map();

  /**
   * Map of reminders keyed by AssigneeID for O(1) "show my reminders" lookups.
   * @type {Map<string, ReminderInfo[]>}
   */
  #RemindersByAssignee = new Map();

  /**
   * Counter used to generate reminder numbers to help identify them in a channel when they are posted simultaneously.
   *
   * This counter is incremented each time a reminder is posted and is reset so it begins anew each day. The idea behind
   * the number is to help users keep track of progress when triaging reminders in a channel. For example, a user can say
   * "I have reviewed reminders 1 to 3, and I will review the rest later".
   * @type {number}
   */
  #ReminderCounter;

  /**
   * Date and time when the reminder counter was last reset. This is used to reset the counter every day.
   * @type {Date}
   */
  #ReminderCounterLastReset;

  /**
   * Timer ID for the reminder check interval. This is used to clear the timer when the app is stopped.
   * @type {NodeJS.Timeout}
   */
  #ReminderTimerID;

  /**
   * Cached ID of the channel where reminders will be posted by default.
   * @type {string|null}
   */
  #ReminderChannelID = null;

  /**
   * Proactive digest settings — per-workspace kill switch and per-signal toggles.
   * Loaded from WorkspaceInfo at digest time (settings-module pattern: read from workspace JSON).
   * WorkspaceInfo keys:
   *   PROACTIVE_DIGEST_ENABLED        — 'false' to kill the whole section (default: on)
   *   PROACTIVE_DIGEST_GONE_QUIET     — 'false' to disable gone-quiet signal (default: on)
   *   PROACTIVE_DIGEST_DEADLINE       — 'false' to disable deadline-collision signal (default: on)
   *   PROACTIVE_DIGEST_AGING          — 'false' to disable aging-without-owner signal (default: on)
   * @returns {{ enabled: boolean, goneQuiet: boolean, deadlineCollision: boolean, agingWithoutOwner: boolean }}
   */
  #GetProactiveDigestSettings() {
    const W = this.#SlackApp.WorkspaceInfo;
    const IsFalse = (/** @type {string|undefined} */ ArgVal) =>
      typeof ArgVal === 'string' && ArgVal.trim().toLowerCase() === 'false';
    return {
      enabled: !IsFalse(W.PROACTIVE_DIGEST_ENABLED),
      goneQuiet: !IsFalse(W.PROACTIVE_DIGEST_GONE_QUIET),
      deadlineCollision: !IsFalse(W.PROACTIVE_DIGEST_DEADLINE),
      agingWithoutOwner: !IsFalse(W.PROACTIVE_DIGEST_AGING),
    };
  }

  /**
   * Indicates if reminders data was successfully loaded from disk.
   * @type {boolean}
   */
  #DataLoaded = false;

  /**
   * Error message when reminder data fails to load.
   * @type {string|null}
   */
  #DataLoadError = null;

  /**
   * Serializes reminder-queue writes so two concurrent saves cannot lose an update.
   *
   * Atomic rename (GH-12) makes each save all-or-nothing, but it does not ORDER saves. Without this
   * chain: writer A snapshots #PendingRemindersQueue, writer B snapshots it, B renames, then A
   * renames its now-stale snapshot on top — and B's change is silently gone, leaving a perfectly
   * valid JSON file. #SaveRemindersAsync serializes the whole snapshot-then-write pair, so a save
   * always serializes the queue as it stands after the previous save landed.
   *
   * This is reachable in normal operation, not just in theory: the save callback handed to
   * GitHubCommentRelay in the constructor is invoked without being awaited, so a relay-driven save
   * can overlap an in-flight one from any of the other call sites.
   *
   * Mirrors the #WriteChain idiom already proven in src/completion-store.js.
   * @type {Promise<void>}
   */
  #SaveChain = Promise.resolve();

  /**
   * Lists module instance for Slack Lists integration.
   * @type {import('./lists-module')|null}
   */
  #ListsModule = null;

  /**
   * GitHub sync module instance for debug/testing hooks.
   * @type {import('./github-sync-module')|null}
   */
  #GitHubSyncModule = null;

  /**
   * Cached per-workspace routing snapshot (GH-405). Null until first built; lazily built on the first
   * GetWorkspaceSnapshot() call and invalidated at the single lifecycle chokepoint
   * (#EmitLifecycleEvent), so routing never pays a per-mention recompute. Held on the (already
   * per-workspace) instance — NEVER a module global — so one tenant's snapshot cannot leak across
   * workspaces (#387 isolation guard).
   * @type {import('./workspace-snapshot').WorkspaceSnapshot|null}
   */
  #WorkspaceSnapshot = null;

  /**
   * Initialize a new instance of the RemindersModule with the given Slack app.
   * @param {SlackApp} ArgSlackApp Slack app instance.
   */
  constructor(ArgSlackApp) {
    // save the Slack app instance.
    this.#SlackApp = ArgSlackApp;
    if(this.#SlackApp) {
      this.#SlackApp.RemindersModule = this;
    }

    this.#AppMentionHandler = new RemindersAppMentionHandler({
      // the workspace pipeline is constructed later in StartAsync.
      GetAIPipeline: () => this.#AIPipeline,
      GetPendingReminders: () => this.#PendingRemindersQueue,
      GetRemindersTargetingUserID: (/** @type {string} */ ArgUserID) => this.#GetRemindersTargetingUserID(ArgUserID),
      GetRemindersInvolvingUserID: (/** @type {string} */ ArgUserID) => this.#GetRemindersInvolvingUserID(ArgUserID),
      GetGitHubSyncModule: () => this.#GitHubSyncModule,
      GetListsModule: () => this.#ListsModule,
      GetChannelSettings: () => this.#ChannelSettings,
      // Sleuth-owned completion history for the weekly summary — independent of Slack Lists.
      GetCompletedRemindersBetween: (/** @type {number} */ ArgStartMs, /** @type {number} */ ArgEndMs) =>
        this.GetCompletedRemindersBetween(ArgStartMs, ArgEndMs),
      // P3 Phase 2 (staged cutover, default OFF): expose the non-authoritative event ledger so the
      // weekly summary can optionally derive completions from the projection instead of the store.
      ReadAllEventsAsync: () => this.ReadAllEventsAsync(),
      // Text completion ("@Sleuth I did this" in a reminder thread) — the same terminal transition
      // + delete the :white_check_mark: reaction performs, owned here so the FSM stays in one place.
      TryCompleteRemindersFromReplyAsync: (/** @type {any} */ ArgSlackApp, /** @type {any} */ ArgEventInfo, /** @type {'mention'|'strict'} */ ArgMode) =>
        this.#TryCompleteRemindersFromReplyAsync(ArgSlackApp, ArgEventInfo, ArgMode),
      // FSM gateway — injected so RemindersAppMentionHandler can schedule without a circular import.
      // Do not replace this with a direct #QueueReminderAsync call; that bypasses AI analysis,
      // dedup, date extraction, channel resolution, and #MakeScheduledReminder invariants.
      TryScheduleRemindersAsync: (
        /** @type {any} */ ArgSlackApp,
        /** @type {any} */ ArgText,
        /** @type {any} */ ArgChannelID,
        /** @type {any} */ ArgMessageID,
        /** @type {any} */ ArgUserID,
        /** @type {any} */ ArgForceSchedule,
        /** @type {any} */ ArgThreadTS,
        /** @type {any} */ ArgLiveReplyText,
        /** @type {any} */ ArgUsedEnrichedThreadContext,
        /** @type {any} */ ArgEnrichment,
        /** @type {any} */ ArgExplicitSchedule,
        /** @type {any} */ ArgReviewedTask
      ) =>
        this.#TryScheduleRemindersAsync(
          ArgSlackApp,
          ArgText,
          ArgChannelID,
          ArgMessageID,
          ArgUserID,
          ArgForceSchedule,
          ArgThreadTS,
          ArgLiveReplyText,
          ArgUsedEnrichedThreadContext,
          ArgEnrichment,
          ArgExplicitSchedule,
          ArgReviewedTask
        ),
      CheckRemindersAsync: (/** @type {any} */ ArgIgnoreSnooze) => this.#CheckRemindersAsync(ArgIgnoreSnooze),
    });

    // instantiate the GitHub comment relay for forwarding thread replies to GitHub.
    // WorkspaceAI is passed as a getter, not an instance: it is created in StartAsync, which runs
    // after this constructor, so capturing it here would capture undefined.
    this.#GitHubCommentRelay = new GitHubCommentRelay(
      this.#SlackApp,
      () => this.#PendingRemindersQueue,
      () => this.#SaveRemindersAsync(),
      // Ledger hook. The relay owns the only path that mutates GitHubRelayStarted/Stopped, so this
      // is the one place a thread's relay state can change after creation.
      (ArgThreadKey, ArgState) => this.#EmitThreadRelayStateChanged(ArgThreadKey, ArgState),
      () => this.#WorkspaceAI ?? null
    );

    // add handlers for message and app mention events.
    // GitHub comment relay is registered first so thread replies are checked before reminder scheduling,
    // but it always returns false so the reminders handler still runs.
    this.#SlackApp.HandleMessage(this.#GitHubCommentRelay.OnMessageAsync.bind(this.#GitHubCommentRelay));
    this.#SlackApp.HandleMessage(this.#OnMessageAsync.bind(this));
    this.#SlackApp.HandleAppMention(this.#AppMentionHandler.OnAppMentionAsync.bind(this.#AppMentionHandler));

    // GH-37: clicking the :octocat: the relay already leaves on a relayed message stops the relay.
    // Returns false, so the reminders reaction handler still sees ✅/🗑/⏰ on the same message.
    this.#SlackApp.HandleReactionAdded(
      this.#GitHubCommentRelay.OnReactionAddedAsync.bind(this.#GitHubCommentRelay)
    );
  }

  /**
   * Transition reminder state with a trace log.
   *
   * This is the ONLY method that should set .State on a reminder. All state changes must go through here
   * so that transitions are logged consistently and the FSM audit trail is maintained. See ReminderState
   * for the valid transition graph. Prefix ArgReason with "terminal:" for states where the reminder is
   * about to be deleted (completed, canceled, dead-letter).
   *
   * @param {ReminderInfo} ArgReminder Reminder to transition.
   * @param {ReminderInfo['State']} ArgNextState Next reminder state.
   * @param {string} ArgReason Reason for transition (prefix with "terminal:" if reminder will be deleted after).
   */
  #TransitionReminderState(ArgReminder, ArgNextState, ArgReason) {
    const PreviousState = ArgReminder.State ?? RemindersModule.ReminderState.Scheduled;
    ArgReminder.State = ArgNextState;
    this.#SlackApp.Logger.info(
      `[reminder-state] ${ArgReminder.ReminderID} ${PreviousState} -> ${ArgNextState} (${ArgReason})`
    );

    // Every completion path (✅ reaction, list checkbox, chat command, github-sync) funnels through
    // this single transition, so capturing here records 100% of completions to Sleuth's own history.
    // Sample the completion instant ONCE and share it with BOTH the authoritative CompletionRecord
    // and the ledger event. Previously each sampled its own Date.now(), so the stored and projected
    // completedMs were two different clock reads and could never be byte-identical — which is why
    // COMPLETED_READ_SOURCE had to be blocked. Codex confirmed this does not breach the FSM
    // contract: validate-fsm-invariants governs state assignment and construction bypasses.
    let CompletedMs = null;
    if(ArgNextState === RemindersModule.ReminderState.Completed) {
      CompletedMs = Date.now();
      this.#RecordCompletion(ArgReminder, CompletedMs);
    }

    // P3 Phase 1 (NON-authoritative): mirror the lifecycle change into the append-only event
    // ledger. Emitted AFTER the in-memory mutation above (mutate-first leads). Best-effort and
    // fire-and-forget — append() is async, never rejects, and a log failure cannot block or fail
    // this transition. Keeps #TransitionReminderState synchronous, exactly like #RecordCompletion.
    this.#EmitTransitionEvent(ArgReminder, ArgNextState, ArgReason, CompletedMs, PreviousState);
  }

  /**
   * Translate an FSM transition into a Phase 1 lifecycle event and emit it (best-effort). Only the
   * subset of states present in the Phase 1 event enum is mapped; other states (due, overdue,
   * posting, posted, rescheduled, failed, dead-letter) are intentionally not emitted yet.
   * @param {ReminderInfo} ArgReminder
   * @param {string} ArgNextState
   * @param {string} ArgReason
   * @param {number|null} [ArgCompletedMs] Completion instant sampled once by the caller and shared
   *   with the authoritative CompletionRecord, so the stored and projected values are one number.
   * @param {string|null} [ArgPreviousState] State before the transition, for the generic
   *   ReminderStateChanged event.
   */
  #EmitTransitionEvent(ArgReminder, ArgNextState, ArgReason, ArgCompletedMs = null, ArgPreviousState = null) {
    const State = RemindersModule.ReminderState;
    const DueAtIso = ArgReminder.ShouldPostOn ? new Date(ArgReminder.ShouldPostOn).toISOString() : null;
    switch(ArgNextState) {
      case State.Scheduled:
        this.#EmitLifecycleEvent('ReminderScheduled', ArgReminder, {
          dueAt: DueAtIso,
          via: ArgReason || null,
          // v2 REQUIRES this, and omitting it here silently dropped every RESCHEDULE from the
          // ledger: append() rejected the shape, logged a non-fatal warning, and recorded a durable
          // coverage gap. The creation-time emitter carried it, so the birth case looked fine while
          // the transition case lost events — found on production, not in review.
          //
          // Read AFTER the in-memory mutation, which is what #TransitionReminderState guarantees:
          // the reschedule path sets `IgnoreSnooze = false` before transitioning, so this records
          // the post-reset value the live queue actually holds.
          ignoreSnooze: Boolean(ArgReminder.IgnoreSnooze),
        });
        break;
      case State.Completed: {
        // completedMs is sampled ONCE here and shared with the authoritative CompletionRecord, so
        // the projected and stored values are the same number rather than two clock reads that can
        // never be byte-identical. Codex confirmed in consult that this does not breach the FSM
        // contract: validate-fsm-invariants governs state assignment and construction bypasses, not
        // timestamp provenance.
        const CompletedMs = typeof ArgCompletedMs === 'number' ? ArgCompletedMs : Date.now();
        this.#EmitLifecycleEvent('ReminderCompleted', ArgReminder, {
          by: ArgReminder.AssigneeID || null,
          method: ArgReason || 'fsm',
          summary: ArgReminder.ReminderMessageText || null,
          completedAt: new Date(CompletedMs).toISOString(),
          completedMs: CompletedMs,
          sourceChannelId: ArgReminder.OriginalChannelID || ArgReminder.TargetChannelID || null,
          dueDate: DueAtIso,
          clientId: ArgReminder.clientId ?? null,
        });
        break;
      }
      case State.Snoozed:
        this.#EmitLifecycleEvent('ReminderSnoozed', ArgReminder, { until: DueAtIso, by: ArgReminder.AssigneeID || null });
        break;
      case State.Canceled:
        this.#EmitLifecycleEvent('ReminderCancelled', ArgReminder, { by: ArgReminder.AssigneeID || null, reason: ArgReason || null });
        break;
      default:
        break;
    }

    // v2: a GENERIC transition event for every state change, including the seven this switch
    // deliberately skipped (due, overdue, posting, posted, rescheduled, failed, dead-letter).
    // Without it a fold silently retained `scheduled` for a reminder that had actually gone
    // overdue — and production persists at least `overdue` when no posting occurs
    // (#CheckRemindersAsync), so this was never theoretical. Emitted IN ADDITION to the specific
    // events above so existing folds are unaffected.
    this.#EmitLifecycleEvent('ReminderStateChanged', ArgReminder, {
      fromState: ArgPreviousState,
      toState: ArgNextState,
      reason: ArgReason || null,
    });
  }

  /**
   * Best-effort append of one lifecycle event to the NON-authoritative ledger. No-op before the
   * store is initialized (unit tests that skip StartAsync). Fire-and-forget: the async append is
   * never awaited so the FSM hot path stays synchronous, and the call site can never throw —
   * append() resolves `{ ok:false }` on failure rather than rejecting, and a defensive try/catch +
   * rejection handler guarantee nothing surfaces onto the transition.
   * @param {string} ArgType One of the Phase 1 event enum types.
   * @param {ReminderInfo} ArgReminder
   * @param {object} ArgPayload Fully-formed payload for ArgType (all required keys present).
   */
  #EmitLifecycleEvent(ArgType, ArgReminder, ArgPayload) {
    // GH-405: every create/complete/schedule/snooze/cancel routes through here, so invalidating the
    // cached routing snapshot here covers them all with one hook. Done BEFORE the event-store guard
    // below so the cache is invalidated even in unit tests that skip StartAsync (no event store).
    // Lazy rebuild happens on the next GetWorkspaceSnapshot() call — no work on the FSM hot path.
    this.#WorkspaceSnapshot = null;

    this.#AppendLedgerEvent(ArgType, ArgReminder.ReminderID, ArgPayload);
  }

  /**
   * Append one thread-scoped relay-state event. Separate from #EmitLifecycleEvent because relay
   * state belongs to a THREAD, not a reminder: one Slack thread can carry several reminders, and a
   * new one can join a thread that is already relaying. The envelope still needs a `reminderId`, so
   * this carries the synthetic `thread:<key>` rather than naming an arbitrary member — see
   * src/event-store.js for why. Does NOT invalidate the routing snapshot: relay state is not an
   * input to mention routing.
   * @param {string} ArgThreadKey `OriginalThreadTs ?? OriginalMessageID` for the thread (GH-27).
   * @param {{ relayStarted: boolean, relayStopped: boolean }} ArgState Resulting thread state.
   */
  #EmitThreadRelayStateChanged(ArgThreadKey, ArgState) {
    if(typeof ArgThreadKey !== 'string' || ArgThreadKey.length === 0) return;
    this.#AppendLedgerEvent('ThreadRelayStateChanged', `thread:${ArgThreadKey}`, {
      threadKey: ArgThreadKey,
      relayStarted: Boolean(ArgState && ArgState.relayStarted),
      relayStopped: Boolean(ArgState && ArgState.relayStopped),
    });
  }

  /**
   * The low-level, best-effort ledger append shared by every emitter. No-op before the store is
   * initialized. Fire-and-forget and non-throwing, per the contract described on #EmitLifecycleEvent.
   * @param {string} ArgType One of the closed event-enum types.
   * @param {string} ArgReminderId Envelope id — a real ReminderID, or a synthetic scope key.
   * @param {object} ArgPayload Fully-formed payload for ArgType.
   */
  #AppendLedgerEvent(ArgType, ArgReminderId, ArgPayload) {
    if(!this.#EventStore || !this.#EventWorkspace) {
      return;
    }
    // Opened BEFORE the append is submitted and closed when it settles, so the window in which the
    // JSON store may lead the log is always covered. A failed append durably marks a gap: nothing
    // retries it, so the log is short from that moment until a parity run says otherwise.
    this.#LedgerCoverage?.BeginAppend(this.#EventWorkspace);
    try {
      this.#EventStore.append(this.#EventWorkspace, {
        // Stamp the current schema version so the append is validated against the WIDER v2
        // requirement set. Historical v1 events keep reading unchanged — the version gate lives in
        // NormalizeEvent, which treats a missing `v` as v1.
        v: CURRENT_SCHEMA_VERSION,
        type: ArgType,
        reminderId: ArgReminderId,
        payload: ArgPayload,
      }).then(
        (ArgResult) => {
          const Ok = !(ArgResult && ArgResult.ok === false);
          if(!Ok) {
            this.#SlackApp.Logger.warn(
              `[event-ledger] append failed (non-fatal): ${ArgType} ${ArgReminderId}`,
              ArgResult.error
            );
          }
          this.#LedgerCoverage?.SettleAppend(this.#EventWorkspace, Ok, ArgType);
        },
        (ArgError) => {
          this.#SlackApp.Logger.warn(`[event-ledger] append rejected (non-fatal): ${ArgType}`, ArgError);
          this.#LedgerCoverage?.SettleAppend(this.#EventWorkspace, false, ArgType);
        }
      );
    } catch(error) {
      this.#SlackApp.Logger.warn(`[event-ledger] emit threw (non-fatal): ${ArgType}`, error);
      // A throw means the append never reached the store, so the in-flight count opened above would
      // otherwise never close — and the gate would stay shut forever for the wrong reason.
      this.#LedgerCoverage?.SettleAppend(this.#EventWorkspace, false, ArgType);
    }
  }

  /**
   * Append the just-completed reminder to Sleuth's own completion history. Fire-and-forget: the
   * store updates in memory synchronously and persists asynchronously, so this stays off the FSM's
   * hot path and never makes #TransitionReminderState async. No-op before the store is initialized
   * (e.g. unit tests that exercise the FSM without StartAsync).
   * @param {ReminderInfo} ArgReminder
   */
  #RecordCompletion(ArgReminder, /** @type {number|undefined} */ ArgCompletedMs) {
    if(!this.#CompletionStore) {
      return;
    }
    this.#CompletionStore.Record({
      reminderId: ArgReminder.ReminderID,
      summary: ArgReminder.ReminderMessageText || null,
      assigneeID: ArgReminder.AssigneeID || null,
      sourceChannelID: ArgReminder.OriginalChannelID || ArgReminder.TargetChannelID || null,
      dueDate: ArgReminder.ShouldPostOn ? new Date(ArgReminder.ShouldPostOn).toISOString() : null,
      // Shared with the ledger event rather than re-sampled — see #TransitionReminderState.
      completedMs: typeof ArgCompletedMs === 'number' ? ArgCompletedMs : Date.now(),
      clientId: ArgReminder.clientId || null,
    });
  }

  /**
   * Single factory for all new ReminderInfo objects. Owns the FSM entry-point invariants so no
   * creation site can forget them: ReminderID, CreatedOn, the initial State (Scheduled), and
   * IgnoreSnooze (false = obey weekend snooze policy on first run). Caller supplies every other field.
   *
   * INVARIANT ORDER: ArgFields spreads FIRST so the four FSM invariants always win — a caller that
   * accidentally passes State or IgnoreSnooze in the fields object cannot override them.
   *
   * DO NOT call #QueueReminderAsync with a manually-constructed object. Always go through this factory.
   * DO NOT add a new reminder creation path that bypasses this method — the FSM audit trail depends on
   * every live reminder entering life as State=Scheduled with IgnoreSnooze=false.
   *
   * @param {Partial<ReminderInfo>} ArgFields Caller-specific fields to merge in.
   * @returns {ReminderInfo}
   */
  #MakeScheduledReminder(ArgFields) {
    const Reminder = /** @type {ReminderInfo} */({
      ...ArgFields,
      // Invariants last — these cannot be overridden by the caller.
      ReminderID: crypto.randomUUID(),
      CreatedOn: new Date(),
      IgnoreSnooze: false,
      DndHeld: false,
      State: RemindersModule.ReminderState.Scheduled,
    });

    // Keep newly-written records forward- and rollback-compatible: AssigneeIDs is authoritative,
    // while AssigneeID remains the first value for binaries that predate shared assignments.
    this.#NormalizeReminderAssignees(Reminder);

    // Phase A (identity stamping): resolve client identity at creation time and stamp it onto the
    // live reminder object. clientId: null when no client matches — callers rely on this being a
    // clean null rather than undefined.
    const { ClientID, ProjectID } = ResolveClientIdentity(Reminder);
    Reminder.clientId = ClientID;
    Reminder.projectId = ProjectID;

    // P3 Phase 1 (NON-authoritative): every new reminder is born through this single factory, so
    // emitting ReminderCreated here captures 100% of creations with no parallel path. Best-effort
    // and fire-and-forget (see #EmitLifecycleEvent); reconstruction-from-disk does NOT go through
    // this factory, so reloads don't re-emit.
    this.#EmitLifecycleEvent('ReminderCreated', Reminder, {
      text: Reminder.ReminderMessageText || null,
      assigneeId: Reminder.AssigneeID || null,
      assigneeIds: Reminder.AssigneeIDs,
      // GH-43 Phase 3. Additive and non-authoritative; an older reader ignoring the key sees exactly
      // the reminder it would have seen before this phase.
      //
      // EMITTED ONLY WHEN THE REMINDER ACTUALLY HAS IT, and that conditional is load bearing for
      // projection parity. The list-row creation path (#CreateReminderFromListRow) never sets
      // NotifyIDs, so its JSON record has no such key; emitting `notifyIds: []` there anyway would
      // make the fold rehydrate `NotifyIDs: []` and the projected reminder would carry a key the
      // authoritative store does not. Absent has to stay absent on both sides.
      ...(Array.isArray(Reminder.NotifyIDs) ? { notifyIds: Reminder.NotifyIDs } : {}),
      // GH-55. Same conditional discipline and the same reason as notifyIds above: emitted only when
      // the reminder actually carries it, so an unenriched creation stays byte-comparable across the
      // store and the fold. REQUIRED_PAYLOAD_KEYS validates a required MINIMUM, not an exact set, so
      // this is additive — no schema bump, and an older reader that ignores the key sees exactly the
      // reminder it would have seen before.
      ...(Reminder.EnrichedFrom ? { enrichedFrom: Reminder.EnrichedFrom } : {}),
      sourceChannelId: Reminder.OriginalChannelID || Reminder.TargetChannelID || null,
      targetChannelId: Reminder.TargetChannelID || null,
      source: 'fsm',
      githubUrls: Array.isArray(Reminder.GitHubUrls) ? Reminder.GitHubUrls : [],
      clientId: Reminder.clientId,
      projectId: Reminder.projectId,
      // Phase 5 read cutover: these legacy-shape fields make a native creation event
      // lossless. Older events lack them and deliberately make the projection fall
      // back to the authoritative JSON file.
      createdOn: new Date(Reminder.CreatedOn).toISOString(),
      originalSenderId: Reminder.OriginalSenderID || null,
      originalMessageId: Reminder.OriginalMessageID || null,
      originalThreadTs: Reminder.OriginalThreadTs || null,
      originalChannelName: Reminder.OriginalChannelName || null,
      ignoreSnooze: Boolean(Reminder.IgnoreSnooze),
      // Relay state's starting value. Always false for a native creation — a reminder that has
      // never existed cannot have relayed — but written as a fact rather than left to a default,
      // because `undefined` reads as "not stopped" and would resume a relay a user had stopped.
      // Every later change arrives as a thread-scoped ThreadRelayStateChanged.
      gitHubRelayStarted: Boolean(Reminder.GitHubRelayStarted),
      gitHubRelayStopped: Boolean(Reminder.GitHubRelayStopped),
    });

    // A reminder is BORN State=Scheduled (the factory sets it; there is no transition INTO Scheduled
    // to fire #EmitTransitionEvent). Without a paired ReminderScheduled, a projection that derives
    // shouldPostOn/scheduled-state from ReminderScheduled would replay a new reminder with no due
    // date until a later reschedule. So emit it here once ShouldPostOn is known (both creation call
    // sites pass it into the factory). via:'created' distinguishes the birth schedule from a later
    // FSM reschedule (via:<reason>).
    if(Reminder.ShouldPostOn) {
      this.#EmitLifecycleEvent('ReminderScheduled', Reminder, {
        dueAt: new Date(Reminder.ShouldPostOn).toISOString(),
        via: 'created',
        // v2: scheduling RESETS IgnoreSnooze in the live queue, so a fold that does not replay it
        // keeps a stale value — which the rebalance export then publishes to an external consumer.
        ignoreSnooze: Boolean(Reminder.IgnoreSnooze),
      });
    }

    return Reminder;
  }

  /**
   * Version of a reminder for optimistic concurrency (GH-301 Phase 2): the first 16 hex of a sha256 over
   * the fields a bot edit reads or overwrites. Computed, never stored, so no writer can forget to bump it.
   * Pure: never mutates its input (arrays are copied before sorting).
   * @param {any} ArgReminder Reminder record (live object or one read from disk).
   * @returns {string}
   */
  static GetReminderVersion(ArgReminder) {
    const ShouldPostOn = ArgReminder?.ShouldPostOn instanceof Date
      ? ArgReminder.ShouldPostOn.toISOString()
      : (typeof ArgReminder?.ShouldPostOn === 'string' && !isNaN(Date.parse(ArgReminder.ShouldPostOn))
        ? new Date(ArgReminder.ShouldPostOn).toISOString()
        : '');
    const Fields = [
      typeof ArgReminder?.ReminderMessageText === 'string' ? ArgReminder.ReminderMessageText : '',
      ShouldPostOn,
      RemindersModule.GetAssigneeIDs(ArgReminder),
      Array.isArray(ArgReminder?.GitHubUrls) ? [...ArgReminder.GitHubUrls].sort() : [],
      ArgReminder?.State || RemindersModule.ReminderState.Scheduled,
      ArgReminder?.IgnoreSnooze === true,
      ArgReminder?.DndHeld === true,
      ArgReminder?.GitHubRelayStopped === true,
    ];
    return crypto.createHash('sha256').update(JSON.stringify(Fields), 'utf8').digest('hex').slice(0, 16);
  }

  /**
   * Find the pending reminder a bot create stamped with this key (GH-301 Phase 2 durable create idempotency).
   * @param {string} ArgApiCreateKey Hex key.
   * @returns {ReminderInfo|null}
   */
  FindPendingReminderByApiCreateKey(ArgApiCreateKey) {
    return this.#PendingRemindersQueue.find(ArgReminder => /** @type {any} */ (ArgReminder).ApiCreateKey === ArgApiCreateKey) ?? null;
  }

  /**
   * Durably save the pending queue now, through the same serialized save chain every writer uses. Rejects when
   * the save fails. Used before a durable create replay reports success (GH-301), so an in-memory reminder
   * whose first save failed is never acknowledged unsaved.
   * Unlike FlushRemindersAsync (which only waits for queued saves), this performs a save and rejects on failure.
   * When a stamped API create is supplied, also resume its missing List fanout after saving.
   * @param {string|null} [ArgApiCreateKey]
   * @returns {Promise<void>}
   */
  async SaveRemindersNowAsync(ArgApiCreateKey = null) {
    await this.#SaveRemindersAsync();
    const Reminder = ArgApiCreateKey ? this.FindPendingReminderByApiCreateKey(ArgApiCreateKey) : null;
    if(Reminder && this.#ListsModule?.IsListsAvailable) {
      const ListsSaved = await this.#ListsModule.AddReminderToListAsync(Reminder);
      if(!ListsSaved) throw new Error('API create List recovery failed; retry.');
    }
  }

  /**
   * Return a reminder's canonical set of human assignees without mutating the record.
   * An AssigneeIDs array with at least one valid ID is authoritative. Otherwise (no array, an empty
   * one, or one holding only invalid/bot IDs) fall back to AssigneeID, then OriginalSenderID — an
   * empty array must not hand a reminder with a valid AssigneeID to its sender, because the load
   * path persists the result. Invalid values, duplicates, and the bot are excluded.
   * @param {Partial<ReminderInfo>|null|undefined} ArgReminder Reminder record to inspect.
   * @param {string|null|undefined} [ArgBotUserID] Workspace bot ID to exclude.
   * @returns {string[]}
   */
  static GetAssigneeIDs(ArgReminder, ArgBotUserID = null) {
    if(!ArgReminder || typeof ArgReminder !== 'object') return [];

    /**
     * @param {unknown[]} ArgCandidates
     * @returns {string[]}
     */
    const CollectValidIDs = (ArgCandidates) => {
      /** @type {string[]} */
      const AssigneeIDs = [];
      for(const Candidate of ArgCandidates) {
        if(typeof Candidate !== 'string') continue;
        const AssigneeID = Candidate.trim();
        if(!AssigneeID || AssigneeID === ArgBotUserID || AssigneeIDs.includes(AssigneeID)) continue;
        AssigneeIDs.push(AssigneeID);
      }
      return AssigneeIDs;
    };

    const FromArray = Array.isArray(ArgReminder.AssigneeIDs) ? CollectValidIDs(ArgReminder.AssigneeIDs) : [];
    if(FromArray.length > 0) return FromArray;

    const FromMirror = CollectValidIDs([ArgReminder.AssigneeID]);
    if(FromMirror.length > 0) return FromMirror;

    const SenderID = typeof ArgReminder.OriginalSenderID === 'string'
      ? ArgReminder.OriginalSenderID.trim()
      : '';
    return SenderID && SenderID !== ArgBotUserID ? [SenderID] : [];
  }

  /**
   * Check whether a user belongs to a reminder's canonical assignee set.
   * @param {Partial<ReminderInfo>|null|undefined} ArgReminder Reminder record to inspect.
   * @param {string} ArgUserID Slack user ID to look up.
   * @param {string|null|undefined} [ArgBotUserID] Workspace bot ID to exclude.
   * @returns {boolean}
   */
  static IsAssignedTo(ArgReminder, ArgUserID, ArgBotUserID = null) {
    return RemindersModule.GetAssigneeIDs(ArgReminder, ArgBotUserID).includes(ArgUserID);
  }

  /**
   * Normalize one persisted reminder in-place and report whether its serialized assignee fields
   * changed. This is the single compatibility boundary for legacy AssigneeID-only records.
   * @param {ReminderInfo} ArgReminder Reminder record to normalize.
   * @returns {boolean}
   */
  #NormalizeReminderAssignees(ArgReminder) {
    const AssigneeIDs = RemindersModule.GetAssigneeIDs(ArgReminder, this.#SlackApp.BotUserID);
    const ArrayChanged = !Array.isArray(ArgReminder.AssigneeIDs)
      || ArgReminder.AssigneeIDs.length !== AssigneeIDs.length
      || ArgReminder.AssigneeIDs.some((ArgID, ArgIndex) => ArgID !== AssigneeIDs[ArgIndex]);
    const AssigneeID = AssigneeIDs[0] ?? null;
    const MirrorChanged = ArgReminder.AssigneeID !== AssigneeID;
    if(ArrayChanged) ArgReminder.AssigneeIDs = AssigneeIDs;
    if(MirrorChanged) ArgReminder.AssigneeID = AssigneeID;
    return ArrayChanged || MirrorChanged;
  }

  /**
   * Was reminder data loaded successfully?
   * @returns {boolean}
   */
  get DataLoaded() { return this.#DataLoaded; }

  /**
   * If DataLoaded is false this contains a short reason.
   * @returns {string|null}
   */
  get DataLoadError() { return this.#DataLoadError; }

  /**
   * Get the WorkspaceAI instance for this module.
   * @returns {import('./workspace-ai')}
   */
  get WorkspaceAI() { return this.#WorkspaceAI; }

  /**
   * Get the Slack app instance.
   * @returns {SlackApp}
   */
  get SlackApp() { return this.#SlackApp; }

  /**
   * Get all pending reminders from the system.
   * @returns {ReminderInfo[]} Array of all reminders.
   */
  GetAllReminders() {
    const AllReminders = [];
    for(const Reminders of this.#RemindersBySender.values()) {
      AllReminders.push(...Reminders);
    }
    return AllReminders;
  }

  /**
   * Rebuild the cached routing snapshot (GH-405) from live authoritative reminders. Deterministic and
   * fully in-memory: no LLM, no Slack, no I/O beyond the already-cached base client map. Open-state
   * filtering is delegated to BuildWorkspaceSnapshot (which uses OPEN_REMINDER_STATES as the single
   * source of truth), so this just hands it GetAllReminders(). Client display names resolve slug→name
   * through the same base client map that stamped each reminder's clientId (see #MakeScheduledReminder /
   * ResolveClientIdentity), so a bucketed name always matches the stamped identity.
   * @returns {void}
   */
  #RebuildWorkspaceSnapshot() {
    const Clients = LoadClientMappingsSync();
    this.#WorkspaceSnapshot = BuildWorkspaceSnapshot({
      activeReminders: this.GetAllReminders(),
      resolveClientName: (/** @type {string} */ ArgClientId) => {
        const Match = Clients.find(
          (/** @type {any} */ ArgClient) => ArgClient.ClientID === ArgClientId
        );
        return Match && typeof Match.ClientName === 'string' && Match.ClientName.length > 0
          ? Match.ClientName
          : null;
      },
    });
  }

  /**
   * Public accessor for the cached per-workspace routing snapshot (GH-405). Lazily builds on first
   * access (or after a lifecycle-event invalidation) so a freshly-loaded module always returns a valid
   * snapshot without a per-mention recompute. Never null.
   * @returns {import('./workspace-snapshot').WorkspaceSnapshot}
   */
  GetWorkspaceSnapshot() {
    if(!this.#WorkspaceSnapshot) {
      this.#RebuildWorkspaceSnapshot();
    }
    return /** @type {import('./workspace-snapshot').WorkspaceSnapshot} */ (this.#WorkspaceSnapshot);
  }

  /**
   * Build the connection-surfacing footnote for a freshly-created set of reminders: related open
   * reminders (rule-based, in-memory) plus, when GOOGLE_API_KEY is configured, related remembered
   * threads (semantic). Returns '' when there is nothing to surface. Never throws meaningfully — the
   * caller treats it as best-effort.
   * @param {ReminderInfo[]} ArgNewReminders
   * @returns {Promise<string>}
   */
  async #BuildConnectionFootnoteAsync(ArgNewReminders) {
    const OpenStates = new Set(['scheduled', 'due', 'overdue', 'snoozed']);
    const OpenReminders = this.GetAllReminders().filter(ArgReminder => OpenStates.has(ArgReminder.State));
    const RelatedItems = FindRelatedOpenReminders(ArgNewReminders, OpenReminders, LoadClientMappingsSync());

    // semantic pass — related remembered threads, gated behind GOOGLE_API_KEY. Skipped silently when
    // unset. Lazy-required so the thread-memory store is only touched when the feature is in use.
    // TODO: also run cosine similarity against open reminders once embedding infra is proven.
    let MemoryCount = 0;
    if(process.env.GOOGLE_API_KEY) {
      try {
        const { GetThreadMemoryDb, FindRelatedMemories } = require('./thread-memory');
        /** @type {string[]} */
        const NewUrls = [];
        for(const Reminder of ArgNewReminders)
          for(const Url of Array.isArray(Reminder.GitHubUrls) ? Reminder.GitHubUrls : [])
            if(!NewUrls.includes(Url)) NewUrls.push(Url);
        if(NewUrls.length > 0) {
          const Memories = FindRelatedMemories(GetThreadMemoryDb(), this.#SlackApp.TeamId || 'unknown', NewUrls);
          MemoryCount = Memories.length;
        }
      } catch(error) {
        this.#SlackApp.Logger.warn('connection surfacing: related-memory lookup failed (non-fatal):', error);
      }
    }

    // Resolve the client label for the creation footnote. Use the first new reminder that matches
    // a client; if none match, the label is '' and BuildRelatedFootnote omits the "Client:" prefix.
    let ClientLabel = '';
    const AllClients = LoadClientMappingsSync();
    for(const NewReminder of ArgNewReminders) {
      const { ClientID } = ResolveClientIdentity(NewReminder);
      if(ClientID) {
        const MatchedClient = AllClients.find(
          (/** @type {any} */ ArgClient) => ArgClient.ClientID === ClientID
        );
        if(MatchedClient && typeof MatchedClient.ClientName === 'string')
          ClientLabel = MatchedClient.ClientName;
        break;
      }
    }

    return BuildRelatedFootnote(RelatedItems, MemoryCount, ClientLabel);
  }

  /**
   * Completed reminders from Sleuth's own history whose completion time falls in
   * [ArgStartMs, ArgEndMs), oldest-first. Powers the weekly summary and is independent of Slack
   * Lists. Reads in-memory state, so it reflects a completion synchronously after it is recorded.
   * @param {number} ArgStartMs Inclusive lower bound (epoch ms).
   * @param {number} ArgEndMs Exclusive upper bound (epoch ms).
   * @returns {Array<{reminderId: string, summary: string|null, assigneeID: string|null, sourceChannelID: string|null, dueDate: string|null, completedMs: number}>}
   */
  GetCompletedRemindersBetween(ArgStartMs, ArgEndMs) {
    return this.#CompletionStore ? this.#CompletionStore.GetCompletedBetween(ArgStartMs, ArgEndMs) : [];
  }

  /**
   * Read all NON-authoritative lifecycle events for this workspace from the append-only ledger.
   * Returns [] before the store is initialized or when the workspace has no events yet. Backs the
   * staged summarize-week projection cutover (default OFF) so the weekly summary can derive
   * completions from the event log for shadow comparison against the authoritative CompletionStore.
   * @returns {Promise<Array<object>>}
   */
  async ReadAllEventsAsync() {
    if(!this.#EventStore || !this.#EventWorkspace) return [];
    try {
      return await this.#EventStore.readAll(this.#EventWorkspace);
    } catch(error) {
      // `readAll` signals a genuine read failure now, rather than returning `[]` for everything.
      // That signal exists for the PROJECTION read path, which must fall back to the authoritative
      // store instead of serving an empty fold. This method backs a Slack-facing shadow comparison
      // whose documented contract is "[] when there is nothing to read", so it keeps absorbing the
      // failure — loudly, rather than by pretending the ledger was empty.
      this.#SlackApp.Logger?.warn?.('[reminders] event ledger unreadable; treating as empty for the shadow read', error);
      return [];
    }
  }

  /**
   * Complete a reminder by ID using the same path as the white check mark reaction.
   * @param {string} ArgReminderID Reminder ID to complete.
   * @param {string} ArgReason Reason for completion.
   * @param {{ ExpectedVersion?: string }} [ArgOptions] GH-301: return `'conflict'` instead of acting when the version differs.
   * @returns {Promise<boolean|'conflict'>}
   */
  async CompleteReminderByIdAsync(ArgReminderID, ArgReason, ArgOptions = {}) {
    const ReminderToComplete = this.#PendingRemindersQueue.find(ArgReminder => ArgReminder.ReminderID === ArgReminderID);
    if(!ReminderToComplete) {
      this.#SlackApp.Logger.warn(`[github-sync] reminder ${ArgReminderID} not found for completion`);
      return false;
    }
    // GH-301: a version-checked caller (bot principal) must not close a reminder that changed since it read it.
    // Checked here, right before the synchronous state change (nothing above awaits).
    if(ArgOptions.ExpectedVersion && RemindersModule.GetReminderVersion(ReminderToComplete) !== ArgOptions.ExpectedVersion)
      return 'conflict';

    this.#TransitionReminderState(ReminderToComplete, RemindersModule.ReminderState.Completed, ArgReason);
    // 'completed' routes through ListsModule.HandleReminderCompletedAsync, which marks the
    // row done in every list and keeps it on per-user lists as a history record.
    await this.#DeleteRemindersAsync([ArgReminderID], 'completed');
    this.#SlackApp.Logger.info(`[github-sync] completed reminder ${ArgReminderID} (${ArgReason})`);
    return true;
  }

  /**
   * Complete a reminder in response to a checkbox change in a synced per-user Slack List.
   * Mirrors {@link RemindersModule#CompleteReminderByIdAsync} but is labelled as list-originated.
   * @param {string} ArgReminderID Reminder ID to complete.
   * @param {string} ArgReason Reason for completion.
   * @returns {Promise<boolean>}
   */
  async CompleteReminderFromListAsync(ArgReminderID, ArgReason) {
    const Reminder = this.#PendingRemindersQueue.find(ArgReminder => ArgReminder.ReminderID === ArgReminderID);
    if(!Reminder) {
      this.#SlackApp.Logger.warn(`[lists-sync] reminder ${ArgReminderID} not found for completion`);
      return false;
    }

    this.#TransitionReminderState(Reminder, RemindersModule.ReminderState.Completed, ArgReason);
    await this.#DeleteRemindersAsync([ArgReminderID], 'completed');
    this.#SlackApp.Logger.info(`[lists-sync] completed reminder ${ArgReminderID} (${ArgReason})`);
    return true;
  }

  /**
   * Cancel a reminder in response to a row deletion in a synced per-user Slack List.
   * This is the first public cancel path in the module; the wastebasket reaction has its
   * own internal path.
   * @param {string} ArgReminderID Reminder ID to cancel.
   * @param {string} ArgReason Reason for cancellation.
   * @param {{ ExpectedVersion?: string }} [ArgOptions] GH-301: return `'conflict'` instead of acting when the version differs.
   * @returns {Promise<boolean|'conflict'>}
   */
  async CancelReminderFromListAsync(ArgReminderID, ArgReason, ArgOptions = {}) {
    const Reminder = this.#PendingRemindersQueue.find(ArgReminder => ArgReminder.ReminderID === ArgReminderID);
    if(!Reminder) {
      this.#SlackApp.Logger.warn(`[lists-sync] reminder ${ArgReminderID} not found for cancellation`);
      return false;
    }
    // GH-301: see CompleteReminderByIdAsync.
    if(ArgOptions.ExpectedVersion && RemindersModule.GetReminderVersion(Reminder) !== ArgOptions.ExpectedVersion)
      return 'conflict';

    this.#TransitionReminderState(Reminder, RemindersModule.ReminderState.Canceled, ArgReason);
    await this.#DeleteRemindersAsync([ArgReminderID], 'canceled');
    this.#SlackApp.Logger.info(`[lists-sync] canceled reminder ${ArgReminderID} (${ArgReason})`);
    return true;
  }

  /**
   * Replace a pending reminder's GitHub links without changing thread relay flags or identity.
   * @param {string} ArgReminderID Reminder to edit.
   * @param {string[]} ArgUrls Entire replacement set; [] survives startup as an explicit clear.
   * @param {string} ArgReason Bounded server-owned audit reason.
   * @param {{ExpectedVersion?: string, OnVersion?: (ArgVersion: string) => void}} [ArgOptions] Version contract.
   * @returns {Promise<'updated'|'unchanged'|'not-found'|'conflict'>}
   */
  async SetReminderGitHubLinksAsync(ArgReminderID, ArgUrls, ArgReason, ArgOptions = {}) {
    const Links = NormalizeGitHubLinks(ArgUrls);
    const Reminder = this.#PendingRemindersQueue.find(ArgR => ArgR.ReminderID === ArgReminderID);
    if(!Reminder) return 'not-found';
    if(ArgOptions.ExpectedVersion && RemindersModule.GetReminderVersion(Reminder) !== ArgOptions.ExpectedVersion) return 'conflict';
    if(Array.isArray(Reminder.GitHubUrls) && JSON.stringify([...Reminder.GitHubUrls].sort()) === JSON.stringify(Links)) {
      // a prior attempt may have mutated memory then failed its save; never acknowledge an unsaved retry.
      await this.#SaveRemindersAsync();
      return 'unchanged';
    }
    await this.#RecordLedgerGapAsync('github-links-edit');
    const Current = this.#PendingRemindersQueue.find(ArgR => ArgR.ReminderID === ArgReminderID);
    if(Current !== Reminder || (ArgOptions.ExpectedVersion && RemindersModule.GetReminderVersion(Reminder) !== ArgOptions.ExpectedVersion)) return 'conflict';
    Reminder.GitHubUrls = Links;
    ArgOptions.OnVersion?.(RemindersModule.GetReminderVersion(Reminder));
    await this.#SaveRemindersAsync();
    this.#SlackApp.Logger.info(`[github-links] updated reminder ${ArgReminderID} (${ArgReason})`);
    return 'updated';
  }

  /**
   * Update a reminder's editable task summary from a synced Slack List row — or, with
   * `SyncLists`, from the Web API (GH-290).
   * Preserves the original reminder envelope when possible, only rewriting the mutable
   * task-summary section that backs the Slack List title.
   * @param {string} ArgReminderID Reminder ID to update.
   * @param {string} ArgSummaryMrkdwn New summary in Slack mrkdwn format.
   * @param {string} ArgReason Reason for the edit.
   * @param {{ SyncLists?: boolean, ReturnStatus?: boolean, ExpectedVersion?: string, OnVersion?: (ArgVersion: string) => void }} [ArgOptions] `SyncLists` fans
   *   the new summary out to every list row (a list-originated edit already did its own row). `ReturnStatus`
   *   returns `'updated'|'unchanged'|'not-found'` instead of a boolean. `ExpectedVersion` (GH-301) returns
   *   `'conflict'` when the reminder changed or left the queue, including across the internal await.
   * @returns {Promise<boolean|'updated'|'unchanged'|'not-found'|'conflict'>}
   */
  async UpdateReminderSummaryFromListAsync(ArgReminderID, ArgSummaryMrkdwn, ArgReason, ArgOptions = {}) {
    const Reminder = this.#PendingRemindersQueue.find(ArgReminder => ArgReminder.ReminderID === ArgReminderID);
    if(!Reminder) {
      this.#SlackApp.Logger.warn(`[lists-sync] reminder ${ArgReminderID} not found for summary update`);
      return ArgOptions.ReturnStatus ? 'not-found' : false;
    }

    const NewSummary = typeof ArgSummaryMrkdwn === 'string' ? ArgSummaryMrkdwn.trim() : '';
    if(!NewSummary) {
      this.#SlackApp.Logger.warn(`[lists-sync] reminder ${ArgReminderID} summary update ignored because the new summary was empty`);
      return ArgOptions.ReturnStatus ? 'not-found' : false;
    }

    if(ArgOptions.ExpectedVersion && RemindersModule.GetReminderVersion(Reminder) !== ArgOptions.ExpectedVersion)
      return 'conflict';
    const CurrentSummary = SlackFormatUtils.ExtractKeyTasks(Reminder.ReminderMessageText);
    if(CurrentSummary === NewSummary) {
      return ArgOptions.ReturnStatus ? 'unchanged' : true;
    }

    // no ledger event carries a summary, so a verified projection would keep serving the old text.
    // Mark the gap BEFORE the change, so no projection read sees a verified marker with stale data.
    await this.#RecordLedgerGapAsync('summary-edit');
    // GH-301: the await above can interleave another edit or a completion. A version-checked caller re-finds
    // the reminder and re-checks immediately before the synchronous mutation.
    if(ArgOptions.ExpectedVersion) {
      const Current = this.#PendingRemindersQueue.find(ArgReminder => ArgReminder.ReminderID === ArgReminderID);
      if(Current !== Reminder || RemindersModule.GetReminderVersion(Reminder) !== ArgOptions.ExpectedVersion)
        return 'conflict';
    }
    Reminder.ReminderMessageText = SlackFormatUtils.ReplaceReminderSummary(
      Reminder.ReminderMessageText,
      NewSummary
    );
    // GH-301: the version this edit produced, captured before the awaits below can interleave other edits.
    ArgOptions.OnVersion?.(RemindersModule.GetReminderVersion(Reminder));
    await this.#SaveRemindersAsync();
    if(ArgOptions.SyncLists && this.#ListsModule && this.#ListsModule.IsListsAvailable)
      await this.#ListsModule.SyncReminderSummaryAcrossListsAsync(ArgReminderID, NewSummary, null);
    this.#SlackApp.Logger.info(`[lists-sync] updated reminder ${ArgReminderID} summary (${ArgReason})`);
    return ArgOptions.ReturnStatus ? 'updated' : true;
  }

  /**
   * Move a pending reminder to a new time (GH-290, Web API). Mirrors the proven retry reschedule in
   * the posting pass: set the date, clear the snooze/DND holds, and go Rescheduled → Scheduled
   * through the FSM, whose Scheduled transition emits ReminderScheduled{dueAt} for the ledger. An
   * overdue reminder moved forward is therefore scheduled again and the mark pass waits for it.
   * A reminder the posting pass has already claimed (`posting`) is refused as `busy`.
   * @param {string} ArgReminderID Reminder ID to move.
   * @param {Date} ArgShouldPostOn New time.
   * @param {string} ArgReason Reason for the change.
   * @param {{ ExpectedVersion?: string, OnVersion?: (ArgVersion: string) => void }} [ArgOptions] GH-301 version check;
   *   `OnVersion` receives the version this change produced, at the moment of mutation.
   * @returns {Promise<{status: 'updated'|'unchanged'|'not-found'|'busy'|'conflict', listFailures?: string[]}>}
   */
  async RescheduleReminderAsync(ArgReminderID, ArgShouldPostOn, ArgReason, ArgOptions = {}) {
    const Reminder = this.#PendingRemindersQueue.find(ArgReminder => ArgReminder.ReminderID === ArgReminderID);
    if(!Reminder) return { status: 'not-found' };
    // GH-301: checked right before the synchronous mutation below (nothing between awaits).
    if(ArgOptions.ExpectedVersion && RemindersModule.GetReminderVersion(Reminder) !== ArgOptions.ExpectedVersion)
      return { status: 'conflict' };
    const State = RemindersModule.ReminderState;
    /** @type {string[]} */
    const ReschedulableStates = [State.Scheduled, State.Overdue, State.Due, State.Failed, State.Snoozed, State.Posted];
    if(!ReschedulableStates.includes(Reminder.State ?? State.Scheduled))
      return { status: 'busy' };
    if(Reminder.ShouldPostOn instanceof Date && Reminder.ShouldPostOn.getTime() === ArgShouldPostOn.getTime())
      return { status: 'unchanged' };

    Reminder.ShouldPostOn = new Date(ArgShouldPostOn.getTime());
    Reminder.IgnoreSnooze = false;
    Reminder.DndHeld = false;
    this.#TransitionReminderState(Reminder, State.Rescheduled, ArgReason);
    this.#TransitionReminderState(Reminder, State.Scheduled, ArgReason);
    ArgOptions.OnVersion?.(RemindersModule.GetReminderVersion(Reminder));
    await this.#SaveRemindersAsync();
    const ListFailures = this.#ListsModule && this.#ListsModule.IsListsAvailable
      ? await this.#ListsModule.SyncReminderScheduleAcrossListsAsync(ArgReminderID, Reminder.ShouldPostOn)
      : [];
    this.#SlackApp.Logger.info(`[reminders] rescheduled reminder ${ArgReminderID} for ${Reminder.ShouldPostOn.toUTCString()} (${ArgReason})`);
    return { status: 'updated', listFailures: ListFailures };
  }

  /**
   * Replace a pending reminder's owners (GH-290, Web API). The lists follow through
   * ListsModule.MoveReminderBetweenUserListsAsync; when any list does not, the canonical owners have
   * still changed and the caller reports which lists lag.
   * @param {string} ArgReminderID Reminder ID to reassign.
   * @param {string[]} ArgAssigneeIDs New owners, primary first.
   * @param {string} ArgReason Reason for the change.
   * @returns {Promise<{status: 'updated'|'unchanged'|'not-found', listFailures?: string[]}>}
   */
  async ReassignReminderAsync(ArgReminderID, ArgAssigneeIDs, ArgReason) {
    const Reminder = this.#PendingRemindersQueue.find(ArgReminder => ArgReminder.ReminderID === ArgReminderID);
    if(!Reminder) return { status: 'not-found' };
    const NewIDs = RemindersModule.GetAssigneeIDs({ AssigneeIDs: ArgAssigneeIDs, AssigneeID: ArgAssigneeIDs[0] }, this.#SlackApp.BotUserID);
    const OldIDs = RemindersModule.GetAssigneeIDs(Reminder, this.#SlackApp.BotUserID);
    if(NewIDs.length === 0) return { status: 'not-found' };
    if(NewIDs.length === OldIDs.length && NewIDs.every((ArgID, ArgIndex) => ArgID === OldIDs[ArgIndex]))
      return { status: 'unchanged' };

    // no ledger event carries owners; mark the gap before the change (see the summary edit).
    await this.#RecordLedgerGapAsync('reassign');
    Reminder.AssigneeIDs = NewIDs;
    Reminder.AssigneeID = NewIDs[0];
    this.#NormalizeReminderAssignees(Reminder);
    this.#BuildReminderIndexes();
    await this.#SaveRemindersAsync();
    const ListFailures = this.#ListsModule && this.#ListsModule.IsListsAvailable
      ? await this.#ListsModule.MoveReminderBetweenUserListsAsync(
        Reminder,
        OldIDs.filter(ArgID => !NewIDs.includes(ArgID)),
        NewIDs.filter(ArgID => !OldIDs.includes(ArgID))
      )
      : [];
    this.#SlackApp.Logger.info(`[reminders] reassigned reminder ${ArgReminderID} to ${NewIDs.join(',')} (${ArgReason})`);
    return { status: 'updated', listFailures: ListFailures };
  }

  /**
   * Mark the event ledger's coverage as gapped for an edit no ledger event represents, so a
   * projection-backed read falls back to the authoritative store. Best-effort: a marker failure is
   * logged and never blocks the edit.
   * @param {string} ArgReason Short reason recorded on the marker.
   * @returns {Promise<void>}
   */
  async #RecordLedgerGapAsync(ArgReason) {
    if(!this.#LedgerCoverage || !this.#EventWorkspace) return;
    try {
      await this.#LedgerCoverage.RecordGapAsync(this.#EventWorkspace, ArgReason);
    } catch(error) {
      this.#SlackApp.Logger.warn(`[reminders] could not record ledger coverage gap (${ArgReason})`, error);
    }
  }

  /**
   * Create a new reminder from a row a user authored directly in a synced Slack List — or, with
   * options, from the Web API (GH-290).
   *
   * A list row carries no source-message context, so OriginalMessageID is left empty and
   * OriginalChannelID falls back to the target channel. By default the reminder is queued without
   * the usual Slack List fan-out — the list caller adopts the existing authored row instead.
   * @param {{summary: string, dueDate: string, assigneeID: string|null, assigneeIDs?: string[], targetChannelID: string, originalSenderID: string|null}} ArgRowData
   *   Minimum column contract extracted from the list row; `assigneeIDs` adds further owners.
   * @param {{ SkipListSync?: boolean, RequireOwner?: boolean, ApiCreateKey?: string, ApiCreateFingerprint?: string, OnVersion?: (ArgVersion: string) => void }} [ArgOptions] `SkipListSync`
   *   (default true) skips the list fan-out; `RequireOwner` refuses a row with no owner and no
   *   sender instead of falling back to the channel id.
   * @returns {Promise<{ok: boolean, reminder?: ReminderInfo, error?: string}>}
   */
  async CreateReminderFromListRowAsync(ArgRowData, ArgOptions = {}) {
    const Summary = typeof ArgRowData.summary === 'string' ? ArgRowData.summary.trim() : '';
    if(!Summary) {
      return { ok: false, error: 'missing summary' };
    }

    const ParsedDate = ArgRowData.dueDate ? new Date(ArgRowData.dueDate) : null;
    if(!ParsedDate || isNaN(ParsedDate.getTime())) {
      return { ok: false, error: 'missing or unparseable due date' };
    }

    if(typeof ArgRowData.targetChannelID !== 'string' || ArgRowData.targetChannelID.length === 0) {
      return { ok: false, error: 'missing target channel' };
    }

    const Owners = [...new Set([
      ...(Array.isArray(ArgRowData.assigneeIDs) ? ArgRowData.assigneeIDs : []),
      ArgRowData.assigneeID,
    ].filter(ArgID => typeof ArgID === 'string' && ArgID.length > 0))];
    if(ArgOptions.RequireOwner && Owners.length === 0 && !ArgRowData.originalSenderID) {
      return { ok: false, error: 'missing owner (assignee or sender)' };
    }

    // a list row has no authoring user when created_by is unavailable; fall back so the
    // sender/assignee indexes stay populated.
    const SenderID = ArgRowData.originalSenderID || Owners[0] || ArgRowData.targetChannelID;
    const AssigneeIDs = Owners.length > 0 ? Owners : [SenderID];

    const NewReminderInfo = this.#MakeScheduledReminder({
      ShouldPostOn: ParsedDate,
      TargetChannelID: ArgRowData.targetChannelID,
      OriginalChannelID: ArgRowData.targetChannelID,
      OriginalChannelName: null,
      OriginalMessageID: '',
      OriginalThreadTs: null,
      OriginalSenderID: SenderID,
      ReminderMessageText: Summary,
      AssigneeID: AssigneeIDs[0],
      AssigneeIDs: AssigneeIDs,
      GitHubUrls: null,
    });

    // SkipListSync (default): the list caller adopts the existing authored row rather than creating a duplicate.
    // GH-301: stamp the bot create key before the first save, so the first persisted copy carries it.
    if(typeof ArgOptions.ApiCreateKey === 'string' && ArgOptions.ApiCreateKey) {
      /** @type {any} */ (NewReminderInfo).ApiCreateKey = ArgOptions.ApiCreateKey;
      /** @type {any} */ (NewReminderInfo).ApiCreateFingerprint = ArgOptions.ApiCreateFingerprint ?? null;
    }
    ArgOptions.OnVersion?.(RemindersModule.GetReminderVersion(NewReminderInfo));
    await this.#QueueReminderAsync(NewReminderInfo, { SkipListSync: ArgOptions.SkipListSync !== false });
    this.#SlackApp.Logger.info(`[lists-sync] created reminder ${NewReminderInfo.ReminderID} from ${ArgOptions.SkipListSync === false ? 'the Web API' : 'a hand-authored list row'}`);
    return { ok: true, reminder: NewReminderInfo };
  }

  /**
   * Set the ListsModule instance for integration with Slack Lists.
   * @param {import('./lists-module')} ArgListsModule Lists module instance.
   */
  SetListsModule(ArgListsModule) {
    this.#ListsModule = ArgListsModule;
  }

  /**
   * Get the ListsModule instance.
   * @returns {import('./lists-module')|null}
   */
  get ListsModule() {
    return this.#ListsModule;
  }

  /**
   * Set the GitHub sync module instance for debug/testing integration.
   * @param {import('./github-sync-module')} ArgGitHubSyncModule GitHub sync module instance.
   */
  SetGitHubSyncModule(ArgGitHubSyncModule) {
    this.#GitHubSyncModule = ArgGitHubSyncModule;
  }

  /**
   * Start the reminders system.
   * @param {import('./stats-module').WorkspaceStats} ArgWorkspaceStats Stats for the workspace.
   * @returns {Promise<void>}
   */
  async StartAsync(ArgWorkspaceStats) {
    // initialize the WorkspaceAI instance.
    this.#WorkspaceAI = new WorkspaceAI(this.#SlackApp.WorkspaceInfo, ArgWorkspaceStats);
    if(this.#SlackApp && !this.#SlackApp.WorkspaceAI) {
      this.#SlackApp.WorkspaceAI = this.#WorkspaceAI;
    }

    // populate snooze days from workspace configuration.
    this.#SnoozeDays = new Set(
      (this.#SlackApp.WorkspaceInfo.SNOOZE_DAYS ?? []).map(d => d.toLowerCase())
    );

    // compute the reminders directory path and ensure it exists.
    const RemindersDirPath = workspaces.GetSubdirPath('reminders');
    await fs.mkdir(RemindersDirPath, { recursive: true });
    try {
      const TestPath = path.join(RemindersDirPath, `.tmp_${Date.now()}`);
      await fs.writeFile(TestPath, 'test');
      await fs.unlink(TestPath);
    } catch(error) {
      this.#SlackApp.Logger.warn('reminders directory is not writable:', error);
    }

    // compute the file paths for all reminder-related files.
    const WorkspaceName = this.#SlackApp.WorkspaceInfo.WORKSPACE_NAME;
    this.#ReminderFilePath = path.join(RemindersDirPath, `${WorkspaceName}_reminders.json`);
    this.#ReminderCounterFilePath = path.join(RemindersDirPath, `${WorkspaceName}_reminder_counter.json`);
    this.#TrashedExamplesFilePath = path.join(RemindersDirPath, `${WorkspaceName}_trashed_examples.jsonl`);
    this.#TrashedExamplesCursorFilePath = path.join(RemindersDirPath, `${WorkspaceName}_trashed_examples_cursor.json`);
    const EnabledChannelsFilePath = path.join(RemindersDirPath, `${WorkspaceName}_enabled_channels.json`);
    const DndSettingsFilePath = path.join(RemindersDirPath, `${WorkspaceName}_dnd.json`);

    // load Sleuth's own completion history (powers the weekly summary; independent of Slack Lists).
    this.#CompletionStore = new CompletionStore(
      this.#SlackApp,
      path.join(RemindersDirPath, `${WorkspaceName}_completed.json`)
    );
    await this.#CompletionStore.LoadAsync();

    // P3 Phase 1 (NON-authoritative): append-only lifecycle ledger. A side log under
    // data/runtime/events/<workspace>_events.jsonl; the store creates the dir on first append.
    // Best-effort — nothing reads it back yet (projections consume it out-of-band), so there is
    // no LoadAsync and no boot dependency on it.
    this.#EventStore = createEventStore({
      rootDir: workspaces.GetSubdirPath('events'),
    });
    this.#EventWorkspace = WorkspaceName;

    // The coverage gate lives beside the log it describes. A failed append records a DURABLE gap
    // here, because the shortfall is in the file, not merely in this process's memory — a restart
    // must not forget it.
    this.#LedgerCoverage = createLedgerCoverage({
      rootDir: workspaces.GetSubdirPath('events'),
      Logger: this.#SlackApp.Logger,
    });

    // instantiate the channel settings manager.
    this.#ChannelSettings = new RemindersChannelSettings(this.#SlackApp, EnabledChannelsFilePath);

    // instantiate the DND / silent mode settings manager.
    this.#DndSettings = new RemindersDndSettings(this.#SlackApp, DndSettingsFilePath);

    // instantiate the AI pipeline for reminder analysis, date extraction, and deduplication.
    this.#AIPipeline = new RemindersAIPipeline(this.#WorkspaceAI, this.#SlackApp, () => this.#PendingRemindersQueue);

    // GH-50: arm the decision corpus. GH-44 built the capture path end to end but never wired a
    // production caller, so `SetDecisionCapture` had no caller outside tests and NO records were
    // ever written in any deployed environment — the corpus was dead code. Wiring it here is the
    // whole fix; the store, the record shape, and the failure policy already existed.
    //
    // Off unless an operator arms it (see IsDecisionCaptureArmedFor). The store lives under
    // data/runtime/decisions/, deliberately OUTSIDE data/runtime/events/ — that directory is the
    // P3 authoritative ledger, and this corpus is disposable, non-authoritative, replayed offline.
    // Mirrors the GH-397 router-shadow wiring rather than inventing a second capture convention.
    if(RemindersAIPipeline.IsDecisionCaptureArmedFor(WorkspaceName)) {
      this.#AIPipeline.SetDecisionCapture({
        Store: createDecisionCorpusStore({
          rootDir: workspaces.GetSubdirPath('decisions'),
        }),
        // Workspace is passed explicitly and never resolved from module state: every workspace
        // shares this process, so a global here would cross-file one tenant's decisions into
        // another's corpus (AGENTS.md section 0.1).
        Workspace: WorkspaceName,
      });
      this.#SlackApp.Logger.info(
        `[decision-capture] armed for workspace ${WorkspaceName} — records under data/runtime/decisions/.`
      );
    }

    // instantiate the reaction handler for managing emoji-driven lifecycle transitions.
    this.#ReactionHandler = new RemindersReactionHandler(this.#SlackApp, {
      GetPendingReminders: () => this.#PendingRemindersQueue,
      DeleteRemindersAsync: (ArgReminderIDs, ArgReason) => this.#DeleteRemindersAsync(ArgReminderIDs, ArgReason),
      // GH-143 Phase 2: the reaction path may now resolve context like every other entry path, so
      // the enrichment arguments have to reach the scheduler from here too. Before this the
      // reaction could only ever schedule a bare message — which is how the reported production
      // case (an :alarm_clock: on "can do, I'll work on it today") reached the queue verbatim.
      TryScheduleRemindersAsync: (
        /** @type {string} */ ArgMessageText,
        /** @type {string} */ ArgChannelID,
        /** @type {string} */ ArgTimestamp,
        /** @type {string} */ ArgUserID,
        /** @type {boolean} */ ArgForceSchedule,
        /** @type {string|null} */ ArgThreadTS = null,
        /** @type {string|null} */ ArgLiveReplyText = null,
        /** @type {boolean} */ ArgUsedEnrichedThreadContext = false,
        /** @type {{SourceTs: string|null, Path: string}|null} */ ArgEnrichment = null
      ) =>
        this.#TryScheduleRemindersAsync(
          this.#SlackApp, ArgMessageText, ArgChannelID, ArgTimestamp, ArgUserID, ArgForceSchedule,
          ArgThreadTS, ArgLiveReplyText, ArgUsedEnrichedThreadContext, ArgEnrichment
        ),
      PostReminderTriageAsync: (ArgChannelID, ArgTimestamp, ArgReactingUserID) =>
        this.#PostReminderTriageAsync(ArgChannelID, ArgTimestamp, ArgReactingUserID),
      SaveTrashedExampleAsync: (ArgExample) => this.#SaveTrashedExampleAsync(ArgExample),
      /** @type {(ArgReminder: any, ArgNextState: 'scheduled'|'due'|'overdue'|'snoozed'|'posting'|'posted'|'rescheduled'|'failed'|'completed'|'canceled'|'dead-letter', ArgReason: string) => void} */
      TransitionReminderState: (ArgReminder, ArgNextState, ArgReason) =>
        this.#TransitionReminderState(ArgReminder, ArgNextState, ArgReason),
      ReminderState: RemindersModule.ReminderState,
    });

    // register the reaction handler with the Slack app.
    this.#SlackApp.HandleReactionAdded(this.#ReactionHandler.OnReactionAddedAsync.bind(this.#ReactionHandler));

    // load the reminder counter from disk. If this fails, we start with the default values.
    try {
      // load the reminder counter from disk.
      this.#SlackApp.Logger.info("loading reminder counter from file:", this.#ReminderCounterFilePath);
      const ReminderCounterData = await fs.readFile(this.#ReminderCounterFilePath, 'utf8');
      const ReminderCounterInfo = JSON.parse(ReminderCounterData);

      // set the reminder counter and last reset date from the loaded data.
      this.#ReminderCounter = ReminderCounterInfo.ReminderCounter;
      this.#ReminderCounterLastReset = new Date(ReminderCounterInfo.ReminderCounterLastReset);
      this.#LastDailyDigestDate = ReminderCounterInfo.LastDailyDigestDate || null;
      this.#SlackApp.Logger.info("loaded reminder counter from file:", this.#ReminderCounterFilePath);
    } catch(error) {
      // if the file does not exist or is corrupted or any other error occurs, just start the counter state
      // with the default values.
      // TODO: this is hardcoded to 15:00 UTC == 8:00 AM PST. It needs to respect the configured time zone.
      this.#ReminderCounter = 1;
      this.#ReminderCounterLastReset = new Date();
      this.#ReminderCounterLastReset.setUTCHours(15, 0, 0, 0);
      this.#SlackApp.Logger.error("starting with default reminder counter state due to error:", error);
    }

    // load enabled channels and DND settings from disk.
    await this.#ChannelSettings.LoadEnabledChannelsAsync();
    await this.#DndSettings.LoadAsync();

    // indicate that the reminders system is starting and where the reminders are being loaded from.
    this.#SlackApp.Logger.info("initializing reminders system from file:", this.#ReminderFilePath);

    // load the reminders from disk. If this fails, let the error bubble up so the caller can decide what
    // to do (trying to proceed with an empty list is tantamount to losing all reminders).
    await this.#LoadRemindersAsync();

    // GH-271: reminders that came from a channel (not a DM, whose IDs start with "D") but no channel
    // file means the channel list was LOST: channel auto-scheduling is silently off until someone
    // notices. A DM-only workspace legitimately has no file, so it only gets the settings warning.
    const ChannelReminderCount = this.GetAllReminders()
      .filter(ArgReminder => ArgReminder.OriginalChannelID && !String(ArgReminder.OriginalChannelID).startsWith('D')).length;
    if(this.#ChannelSettings.FileMissingAtLoad && ChannelReminderCount > 0) {
      this.#SlackApp.Logger.error(
        `enabled channels file missing but ${ChannelReminderCount} reminders came from channels: ` +
        'the channel list was probably lost, and auto-scheduling is OFF in every channel. Restore it from a backup.'
      );
    }

    // start the reminder timer. We use setTimeout instead of setInterval to avoid overlapping timer calls which can
    // happen since setInterval does not wait for the previous timer call to complete before starting the next one.
    // https://nodejs.org/en/learn/asynchronous-work/discover-javascript-timers#recursive-settimeout
    this.#ReminderTimerID = setTimeout(async function ProcessRemindersAsync() {
      // check for pending reminders and process them. Log errors but do not stop the timer so we can retry later.
      try {
        await this.#CheckRemindersAsync();
      } catch(error) {
        this.#SlackApp.Logger.error("error while processing reminders:", error);
      }

      // schedule the next reminder check.
      this.#ReminderTimerID = setTimeout(ProcessRemindersAsync.bind(this), this.#ReminderCheckInterval);
    }.bind(this), this.#ReminderCheckInterval);

    // schedule daily task digest.
    await this.#StartDailyDigestSchedulerAsync();

    // schedule weekly false-positive report.
    this.#StartWeeklyReportScheduler();
  }

  /**
   * Show reminders for a user using deterministic command routing.
   * @param {import('./slack-app').AppMentionEventInfo|import('./slack-app').MessageEventInfo} ArgEventInfo Event payload.
   * @param {string} ArgUserMention Slack user mention used to filter reminders.
   * @param {{ limitToCurrentChannel?: boolean }} [ArgOptions] Additional options for reminder filtering.
   * @returns {Promise<boolean>}
   */
  async ShowRemindersForUserDeterministicAsync(ArgEventInfo, ArgUserMention, ArgOptions) {
    try {
      return await this.#AppMentionHandler.ShowRemindersForUserDeterministicAsync(
        this.#SlackApp,
        ArgEventInfo,
        ArgUserMention,
        ArgOptions
      );
    } catch(error) {
      this.#SlackApp.Logger.error("error in ShowRemindersForUserDeterministicAsync:", error);
      return false;
    }
  }

  /**
   * Force-run the daily digest immediately, bypassing the duplicate-send guard.
   * Admin only — intended for debug and manual testing.
   * @returns {Promise<void>}
   */
  async RunDailyDigestNowAsync() {
    await this.#RunDailyTaskDigestAsync(true);
  }

  /**
   * Run the overdue reminders check immediately.
   * Intended for debug and manual testing.
   * @param {boolean} [ArgForceProcessAll=false]
   * @returns {Promise<void>}
   */
  async CheckRemindersNowAsync(ArgForceProcessAll = false) {
    await this.#CheckRemindersAsync(ArgForceProcessAll);
  }

  /**
   * Return a snapshot copy of the pending reminders queue.
   * @returns {ReminderInfo[]}
   */
  GetPendingReminders() {
    return [...this.#PendingRemindersQueue];
  }

  /**
   * Stop the reminders system.
   * @returns {Promise<void>}
   */
  async StopAsync() {
    // clear the reminder timer and save state to disk.
    clearTimeout(this.#ReminderTimerID);
    this.#StopDailyDigestScheduler();
    await this.#SaveRemindersAsync();

    // save the reminder counter state to disk.
    await this.#SaveReminderCounterAsync();

    // The queue save above awaits the chain as it stood then, but the calls after it can queue
    // another (and GitHubCommentRelay's callback saves without awaiting). Drain once more so a
    // save queued during shutdown is not lost.
    await this.FlushRemindersAsync();

    // completion history is written fire-and-forget from the FSM hook; flush any queued write so a
    // completion recorded just before this shutdown survives the restart/deploy.
    if(this.#CompletionStore) {
      await this.#CompletionStore.FlushAsync();
    }
  }

  /**
   * Check if auto-scheduling is enabled for a given channel.
   * @param {string} ArgChannelID Channel ID to check.
   * @returns {boolean}
   */
  AreRemindersEnabledForChannel(ArgChannelID) {
    return this.#ChannelSettings ? this.#ChannelSettings.AreRemindersEnabledForChannel(ArgChannelID) : false;
  }

  /**
   * Get DND settings manager.
   * @returns {RemindersDndSettings}
   */
  GetDndSettings() {
    return this.#DndSettings;
  }

  /**
   * Check if DND is active for a channel (either channel-level or workspace-level).
   * @param {string} ArgChannelID Channel ID to check.
   * @returns {boolean}
   */
  IsDndActiveForChannel(ArgChannelID) {
    return this.#DndSettings ? this.#DndSettings.IsDndActiveForChannel(ArgChannelID) : false;
  }

  /**
   * Check if any DND setting is active across workspace or channels.
   * @returns {boolean}
   */
  HasAnyDndActive() {
    return this.#DndSettings ? this.#DndSettings.HasAnyDndActive() : false;
  }

  /**
   * Handle Slack message event and return true on success.
   * @param {SlackApp} ArgSlackApp Slack app instance.
   * @param {import('./slack-app').MessageEventInfo} ArgEventInfo Event payload.
   * @returns {Promise<boolean>}
   */
  async #OnMessageAsync(ArgSlackApp, ArgEventInfo) {
    if(!this.#ChannelSettings) {
      this.#SlackApp.Logger.warn('ignoring reminder message before channel settings finished initializing.');
      return false;
    }

    if(!this.#AIPipeline) {
      this.#SlackApp.Logger.warn('ignoring reminder message before reminders startup finished initializing.');
      return false;
    }

    // Text completion: a plain (no @mention) thread reply like "done" / "I did this" in a reminder
    // thread completes that reminder, exactly as a :white_check_mark: reaction would. Checked BEFORE
    // the channel-enabled gate on purpose — the ✅ reaction is not gated on it either, and delivered
    // reminders often live in a channel that does not auto-schedule. Strict mode: the whole reply
    // must be a short completion phrase, because people also chat in reminder threads.
    if(ArgEventInfo.thread_ts && ArgEventInfo.thread_ts !== ArgEventInfo.ts) {
      if(await this.#TryCompleteRemindersFromReplyAsync(ArgSlackApp, ArgEventInfo, 'strict')) return true;
    }

    // check if reminders are enabled for this channel; if not, opportunistically add a :mag:
    // discovery hint so users notice Sleuth would have scheduled this had the channel been enabled.
    // a 1:1 DM has no multi-user "channel" to opt in, so scheduling triggers work by default there
    // (same as an explicit @Sleuth mention already does today) — GH-412.
    const IsDirectMessage = ArgEventInfo.channel_type === 'im';
    if(!IsDirectMessage && !this.#ChannelSettings.AreRemindersEnabledForChannel(ArgEventInfo.channel)) {
      await this.#TryAddDiscoveryHintReactionAsync(ArgSlackApp, ArgEventInfo);
      return false;
    }

    // Skip attachment-only messages (e.g. image shares with no caption): empty text gives the
    // LLM no real context and causes it to hallucinate task descriptions.
    if(!ArgEventInfo.text?.trim()) return false;

    // Intercept "do/handle/complete the above" shorthand in thread replies before general AI
    // analysis. These messages often lack an @Sleuth mention and arrive as message events rather
    // than app_mention events, so the CommandRouter in RemindersAppMentionHandler never sees them.
    if(ArgEventInfo.thread_ts) {
      const WasHandled = await this.#AppMentionHandler.TryHandleTaskAboveShorthandAsync(ArgSlackApp, ArgEventInfo);
      if(WasHandled) return true;
    }

    // When the message is a vague commitment ("will do it at 10pm") or an object-position pronoun
    // reference ("get it done by Monday") rather than an explicit "do above" command, enrich the
    // scheduler context with the preceding message so the AI derives a meaningful task title instead
    // of extracting the placeholder pronoun.
    //
    // GH-55: no longer inside the thread_ts branch. The reported failure was two TOP-LEVEL channel
    // posts 47 minutes apart, which this gate made structurally unreachable — the pronoun path could
    // never fire for them at all. Outside a thread the method is still inert unless
    // CHANNEL_ANTECEDENT_LOOKBACK_ENABLED is armed, so an unset flag preserves today's call volume
    // exactly. `TryHandleTaskAboveShorthandAsync` above stays thread-only: it walks thread replies.
    const WasEnriched = await this.#AppMentionHandler.TryEnrichVagueCompletionFromAboveAsync(ArgSlackApp, ArgEventInfo);
    if(WasEnriched) return true;

    // Skip messages with no temporal language — if there is no time reference the LLM must invent
    // both the scheduling trigger and the task title, which causes hallucination (see 1.4.142).
    if(!this.#AppMentionHandler.HasSchedulingTrigger(ArgEventInfo.text)) return false;

    const TriggerMatch = this.#AppMentionHandler.GetSchedulingTriggerMatch(ArgEventInfo.text);
    ArgSlackApp.Logger.info(
      `reminder path fired: path=message_event_auto_schedule enrichment=none temporal_trigger="${TriggerMatch}"`
    );

    // attempt to schedule reminders for the message.
    return await this.#TryScheduleRemindersAsync(
      ArgSlackApp, ArgEventInfo.text, ArgEventInfo.channel, ArgEventInfo.ts, ArgEventInfo.user,
      false, // don't force scheduling if no scheduling triggers are found in the message.
      ArgEventInfo.thread_ts ?? null
    );
  }

  /**
   * Complete the reminder(s) a thread reply refers to when the reply says the work is done.
   *
   * This is the text twin of the :white_check_mark: reaction (reminders-reaction-handler.js): same
   * terminal transition, same `'completed'` delete reason (so Slack Lists, the completion store and
   * the event ledger all see an ordinary completion). Detection is deterministic — see
   * reminder-text-completion.js for the two modes and the negation / future / question guards.
   *
   * Returns true only when the reply was consumed: reminders completed, or (mention mode) the thread
   * is a reminder thread whose reminders are already closed and we said so. A non-completion reply,
   * or a completion phrase in a thread with no reminder, returns false so it flows on unchanged to
   * scheduling / the chat assistant.
   * @param {SlackApp} ArgSlackApp Slack app instance.
   * @param {{channel: string, ts: string, thread_ts?: string, user?: string, text?: string}} ArgEventInfo Reply event.
   * @param {'mention'|'strict'} ArgMode Detection mode.
   * @returns {Promise<boolean>}
   */
  async #TryCompleteRemindersFromReplyAsync(ArgSlackApp, ArgEventInfo, ArgMode) {
    if(!ArgEventInfo.thread_ts || ArgEventInfo.thread_ts === ArgEventInfo.ts) return false;
    if(!ArgEventInfo.user || ArgEventInfo.user === ArgSlackApp.BotUserID) return false;

    const Judgement = await ReminderJudgement.JudgeReminderTextAsync(ArgEventInfo.text || '', { Mode: ArgMode });
    if(Judgement.Verdict !== 'complete') return false;
    const Detection = /** @type {{IsCompletion: boolean, Reason: string}} */ (Judgement.Completion);

    // Owner = an assignee (GetAssigneeIDs, which falls back to the sender for unassigned reminders)
    // or the person who asked for the reminder.
    const IsOwner = (/** @type {any} */ ArgReminder, /** @type {string} */ ArgUserID) =>
      RemindersModule.IsAssignedTo(ArgReminder, ArgUserID, ArgSlackApp.BotUserID) ||
      ArgReminder.OriginalSenderID === ArgUserID;
    const { ReminderIDs, Source, NotOwnedCount } = await ReminderTextCompletion.ResolveThreadReminderIDsAsync(
      ArgSlackApp, ArgEventInfo, this.#PendingRemindersQueue, IsOwner
    );

    if(ReminderIDs.length === 0) {
      // Silent without a mention: a plain "done" is not addressed to us. With a mention, answer
      // honestly instead of letting the chat assistant reply "Thanks for the update!" to a no-op —
      // either the reminders here belong to someone else, or (on a reminder message) they are
      // already gone (✅'d earlier, or completed by GitHub sync).
      if(ArgMode !== 'mention') return false;
      /** @type {string|null} */
      let Reply = null;
      if(NotOwnedCount > 0)
        Reply = ':information_source: That reminder isn\'t assigned to you, so I left it open. ' +
          'Its assignee can reply "done", or anyone can react with :white_check_mark: to close it.';
      else if(Source === 'reminder_message')
        Reply = ':white_check_mark: That reminder is already closed — nothing left to complete here.';
      if(!Reply) return false;
      try {
        await ArgSlackApp.PostMessageTextAsync(ArgEventInfo.channel, ArgEventInfo.thread_ts, Reply);
      } catch(error) {
        ArgSlackApp.Logger.warn('text completion: failed to post no-op reply (non-fatal):', error);
      }
      return true;
    }

    ArgSlackApp.Logger.info(
      `text completion: mode=${ArgMode} reason=${Detection.Reason} source=${Source} ` +
      `user=${ArgEventInfo.user} reminders=${JSON.stringify(ReminderIDs)}`
    );

    for(const ReminderID of ReminderIDs) {
      const ReminderToComplete = this.#PendingRemindersQueue.find(ArgReminder => ArgReminder.ReminderID === ReminderID);
      if(ReminderToComplete)
        this.#TransitionReminderState(ReminderToComplete, RemindersModule.ReminderState.Completed, `terminal: text_completion (${ArgMode})`);
    }
    await this.#DeleteRemindersAsync(ReminderIDs, 'completed');

    // acknowledge: ✅ on the person's reply mirrors the reaction path, plus one short line so the
    // thread shows the reminder is closed. Neither failure should undo a committed completion.
    try {
      await ArgSlackApp.AddReactionAsync(ArgEventInfo.channel, ArgEventInfo.ts, 'white_check_mark');
    } catch(error) {
      ArgSlackApp.Logger.warn('text completion: failed to add acknowledgement reaction (non-fatal):', error);
    }
    try {
      const Noun = ReminderIDs.length === 1 ? 'reminder' : `${ReminderIDs.length} reminders`;
      await ArgSlackApp.PostMessageTextAsync(
        ArgEventInfo.channel, ArgEventInfo.thread_ts,
        `:white_check_mark: Marked ${Noun} complete — thanks <@${ArgEventInfo.user}>!`
      );
    } catch(error) {
      ArgSlackApp.Logger.warn('text completion: failed to post acknowledgement (non-fatal):', error);
    }
    return true;
  }

  /**
   * Add a :mag: reaction to messages in disabled channels that look schedulable.
   * Uses the shared cheap regex heuristic — no AI calls. Silently no-ops on bot messages,
   * thread replies, or when the heuristic does not match.
   * @param {SlackApp} ArgSlackApp Slack app instance.
   * @param {import('./slack-app').MessageEventInfo} ArgEventInfo Event payload.
   * @returns {Promise<void>}
   */
  async #TryAddDiscoveryHintReactionAsync(ArgSlackApp, ArgEventInfo) {
    // skip bot messages and messages with no sender.
    if(!ArgEventInfo.user || ArgEventInfo.user === ArgSlackApp.BotUserID) return;

    // skip thread replies — top-level messages are the right surface for the hint.
    if(ArgEventInfo.thread_ts && ArgEventInfo.thread_ts !== ArgEventInfo.ts) return;

    // run the cheap heuristic; skip if it does not match.
    if(!ReminderJudgement.DetectDirectAskWithTimeTrigger(ArgEventInfo.text)) return;

    // add the :mag: reaction; AddReactionAsync swallows errors internally and returns false on failure.
    const Added = await ArgSlackApp.AddReactionAsync(ArgEventInfo.channel, ArgEventInfo.ts, 'mag');
    if(Added) {
      this.#SlackApp.Logger.info(
        `[discovery-hint] added :mag: to schedulable-looking message in disabled channel ${ArgEventInfo.channel}`
      );
    }
  }

  /**
   * Get reminders where the given user is the assignee (the intended recipient).
   * Uses the #RemindersByAssignee index for O(1) lookup — no queue scan required.
   * This is the correct function for "show my reminders" and per-user digest views.
   * @param {string} ArgUserID Assignee user ID.
   * @returns {ReminderInfo[]}
   */
  #GetRemindersTargetingUserID(ArgUserID) {
    return this.#RemindersByAssignee.get(ArgUserID) ?? [];
  }

  /**
   * Get reminders broadly involving the given user: reminders they created, are assigned to, or are text-mentioned in.
   * Intended for "search my reminders" and other broad-scope queries.
   * @param {string} ArgUserID User ID to search reminders for.
   * @returns {ReminderInfo[]}
   */
  #GetRemindersInvolvingUserID(ArgUserID) {
    const SeenReminderIds = new Set();
    const UserReminders = [];

    // start with reminders the user created (sender bucket).
    const CreatedReminders = this.#RemindersBySender.get(ArgUserID) ?? [];
    for(const reminder of CreatedReminders) {
      SeenReminderIds.add(reminder.ReminderID);
      UserReminders.push(reminder);
    }

    // add reminders assigned to the user that the sender bucket didn't already cover.
    const AssignedReminders = this.#RemindersByAssignee.get(ArgUserID) ?? [];
    for(const reminder of AssignedReminders) {
      if(!SeenReminderIds.has(reminder.ReminderID)) {
        SeenReminderIds.add(reminder.ReminderID);
        UserReminders.push(reminder);
      }
    }

    // add reminders where the user is text-mentioned but is neither sender nor assignee.
    const UserMentionPattern = `<@${ArgUserID}>`;
    for(const reminder of this.#PendingRemindersQueue) {
      if(SeenReminderIds.has(reminder.ReminderID)) continue;
      if(reminder.ReminderMessageText.includes(UserMentionPattern)) {
        SeenReminderIds.add(reminder.ReminderID);
        UserReminders.push(reminder);
      }
    }

    return UserReminders;
  }

  /**
   * AI-driven scheduling gateway and schedule-on-message entrypoint. Returns true on success.
   *
   * All event-driven reminder creation — auto-scheduling from #OnMessageAsync, alarm_clock
   * reactions, app-mention commands, task-above, vague-completion enrichment — funnels through
   * this method via the injected TryScheduleRemindersAsync callback.
   *
   * DO NOT add a parallel code path that constructs a ReminderInfo and calls #QueueReminderAsync
   * without going through this method or CreateReminderFromListRowAsync. Doing so bypasses:
   *   - LLM analysis and ForceSchedule override logic
   *   - Duplicate detection (#CheckForDuplicateReminderAsync)
   *   - Date extraction and past-date forward-adjustment
   *   - Target channel resolution (#GetReminderChannelIdAsync)
   *   - GitHub URL extraction
   *   - Feedback/confirmation message posted to Slack
   *   - #MakeScheduledReminder FSM entry invariants
   *
   * @param {SlackApp} ArgSlackApp Slack app instance.
   * @param {string} ArgMessageText Text of the message to analyze for reminders.
   * @param {string} ArgChannelID Channel where the message was posted.
   * @param {string} ArgMessageID ID/timestamp of the message.
   * @param {string} ArgUserID ID of user who sent the message.
   * @param {boolean} ArgForceSchedule If true and no scheduling triggers are found, simulate "tomorrow morning".
   * @param {string|null} [ArgThreadTs] Thread timestamp when the source message is a reply.
   * @param {string|null} [ArgLiveReplyText] Raw live reply text before any thread-context enrichment.
   * @param {boolean} [ArgUsedEnrichedThreadContext] True when ArgMessageText includes prepended thread context.
   * @param {{SourceTs: string|null, Path: string}|null} [ArgEnrichment] GH-55 antecedent provenance —
   * which earlier message supplied the context and which structural path resolved it. Recorded on the
   * reminder and in the ledger so a WRONG stitch is auditable after the fact instead of silent. Null
   * on every non-enriched path, and absent-stays-absent all the way to the event payload.
   * @param {{Due: Date, IsCurrent: () => boolean, VerifyAsync: () => Promise<boolean>}} [ArgReviewedTask] Frozen proposal values.
   * @param {boolean} [ArgExplicitSchedule] Confirmed proposal/task-above intent; keeps normal date/dedup semantics.
   * @returns {Promise<boolean>}
   */
  async #TryScheduleRemindersAsync(
    ArgSlackApp,
    ArgMessageText,
    ArgChannelID,
    ArgMessageID,
    ArgUserID,
    ArgForceSchedule,
    /** @type {string|null} */ ArgThreadTs = null,
    /** @type {string|null} */ ArgLiveReplyText = null,
    ArgUsedEnrichedThreadContext = false,
    /** @type {{SourceTs: string|null, Path: string}|null} */ ArgEnrichment = null,
    ArgExplicitSchedule = false,
    ArgReviewedTask = undefined
  ) {
    if(!this.#AIPipeline) {
      this.#SlackApp.Logger.warn('skipping reminder scheduling before reminders startup finished initializing.');
      return false;
    }

    const StructuralPath = ArgForceSchedule
      ? 'force_schedule'
      : (ArgUsedEnrichedThreadContext ? 'enriched_thread_reply' : 'message_event_auto_schedule');
    const TriggerSourceText = ArgUsedEnrichedThreadContext && ArgLiveReplyText
      ? ArgLiveReplyText
      : ArgMessageText;
    const TriggerMatch = this.#AppMentionHandler.GetSchedulingTriggerMatch(TriggerSourceText) || 'none';

    // analyze the message for reminders.
    // quoted text is ignored, except for force-schedule (:alarm_clock:), which is explicit intent.
    // GH-239: an enriched reply carries earlier thread messages; opt-outs are judged on the live reply.
    // a reviewed proposal has already passed thread analysis. Do not ask a second model to rewrite it.
    const TaskKey = ArgReviewedTask ? ArgMessageText.trim().toLowerCase().replace(/\s+/g, ' ') : '';
    let AnalysisResult = ArgReviewedTask ? {
      recommendation: 'schedule', rationale: 'Confirmed thread task',
      reminders: [{ actionable_language: ArgMessageText, scheduling_trigger: ArgReviewedTask.Due.toISOString(),
        reminder_message: ArgMessageText }]
    } : await this.#AIPipeline.AnalyzeMessageForRemindersAsync(
      ArgMessageText, {
        Mode: ArgForceSchedule ? 'force' : 'auto',
        ExplicitSchedule: ArgExplicitSchedule,
        LiveText: ArgUsedEnrichedThreadContext && ArgLiveReplyText ? ArgLiveReplyText : undefined,
      }
    );
    ArgSlackApp.Logger.info(`reminder analysis result:`, AnalysisResult.recommendation);

    let UsedSyntheticForceSchedule = false;

    // if force scheduling is enabled and no triggers are found, we simulate a reminder for "tomorrow morning".
    if(ArgForceSchedule && (AnalysisResult.recommendation === 'ignore' || AnalysisResult.reminders.length === 0)) {
      UsedSyntheticForceSchedule = true;
      let ForceScheduledReminderMessage = ArgMessageText;
      // only spend an LLM call to synthesize a concise task title when synthesis is enabled for THIS
      // message's length segment; when it is off the original message text is the displayed task
      // (selected verbatim by #SelectReminderTaskText), so the call would be wasted. Fall back to the
      // safe bounded source reference for long messages if synthesis fails.
      // GH-43 Phase 2: route on the RAW message, not the display-normalized one. Normalization
      // collapses newlines to spaces, and the sentence counter now treats a newline as a thought
      // boundary — normalizing first would make that rule inert at the exact call site that decides
      // whether to spend the LLM call. There are no analyzer candidates here by construction (this
      // branch only runs when the analyzer returned `ignore` or nothing), so the ratio gate cannot
      // apply and routing falls to the sentence count.
      if(RemindersAIPipeline.IsTaskSynthesisEnabledForText(ArgMessageText)) {
        try {
          ForceScheduledReminderMessage = await this.#AIPipeline.ExtractManualReminderTaskAsync(ArgMessageText);
        } catch(error) {
          ArgSlackApp.Logger.error('failed to infer manual reminder task text, using safe display fallback:', error);
        }
      }

      AnalysisResult = {
        recommendation: 'schedule',
        rationale: 'Simulated reminder for "tomorrow morning" since no scheduling triggers were found.',
        reminders: [{
          actionable_language: ArgMessageText, // treat entire message as actionable when force-scheduling.
          scheduling_trigger: ReminderJudgement.FORCE_FALLBACK_TRIGGER,
          reminder_message: ForceScheduledReminderMessage,
        }]
      };
    }

    const ShouldSuppressWeakReply =
      ArgUsedEnrichedThreadContext &&
      !ArgForceSchedule &&
      AnalysisResult.recommendation === 'schedule' &&
      this.#ShouldSuppressWeakEnrichedReply(ArgLiveReplyText);

    if(ArgUsedEnrichedThreadContext) {
      this.#SlackApp.Logger.info(
        `reminder enriched-reply safety check: path=${StructuralPath} temporal_trigger="${TriggerMatch}" weak_live_reply=${ShouldSuppressWeakReply ? 'yes' : 'no'}`
      );
    }

    if(
      ShouldSuppressWeakReply
    ) {
      this.#SlackApp.Logger.info(
        'suppressing enriched reminder scheduling because the live reply is weak acknowledgment / hypothetical language.'
      );
      return true;
    }

    // the RAW display source keeps its newlines for routing; the normalized one is what gets shown.
    // GH-43 Phase 2: these must stay distinct — routing on the normalized string silently disables
    // the newline-as-sentence-boundary rule, which is what let the reported message count 3.
    const RawDisplaySourceText = ArgUsedEnrichedThreadContext && ArgLiveReplyText
      ? ArgLiveReplyText
      : ArgMessageText;
    const DisplaySourceMessageText = RemindersAIPipeline.NormalizeOriginalReminderText(RawDisplaySourceText);
    const DisplayQuoteSource = ArgUsedEnrichedThreadContext && ArgLiveReplyText
      ? 'live_reply'
      : 'message_text';
    // synthesis routing is length- and ratio-aware (GH-337 Phase 2, GH-43 Phase 2). This is the ONE
    // place the decision is made for this message: the boolean below is threaded into every
    // #SelectReminderTaskText call rather than each of them re-deriving it, so the dedupe pass, the
    // scheduled digest, and the log line cannot disagree even in principle.
    const SynthesisRouting = RemindersAIPipeline.DescribeSynthesisRouting(
      RawDisplaySourceText, AnalysisResult.reminders,
      // the force-schedule branch above sets actionable_language to the whole message, pinning the
      // ratio at 1.0. Reported, never routed on.
      // GH-143: an enriched thread reply routes on the SHORT live reply ("can do I'll work on it
      // today"), which lands in the normal segment where synthesis defaults off — displaying
      // verbatim the one text that needed thread context to make sense. Enrichment firing is
      // itself the evidence the raw reply is not self-describing, so it forces synthesis on
      // (master override still wins inside DescribeSynthesisRouting).
      {
        SyntheticActionableSpan: UsedSyntheticForceSchedule,
        EnrichedContext: ArgUsedEnrichedThreadContext,
      }
    );
    const SynthesisOn = SynthesisRouting.synthesisOn;
    const DisplayTaskSource = SynthesisRouting.synthesisOn
      ? 'ai_synthesized_task_title'
      : DisplayQuoteSource === 'live_reply'
        ? 'live_reply_verbatim'
        : 'message_text_verbatim';
    // Phase 4 telemetry: one structured line per scheduled message. No raw message text is logged —
    // only a character length, sentence count, derived actionable-span ratio, and the routing decision,
    // so the 4-sentence threshold can be confirmed against real data before defaults are locked.
    ArgSlackApp.Logger.info(
      `reminder display source: path=${StructuralPath} temporal_trigger="${TriggerMatch}"` +
      ` quote_source=${DisplayQuoteSource} task_source=${DisplayTaskSource}` +
      ` msg_len=${SynthesisRouting.messageLength} sentences=${SynthesisRouting.sentenceCount}` +
      ` segment=${SynthesisRouting.segment} synthesis=${SynthesisRouting.synthesisOn ? 'on' : 'off'}` +
      ` enrichment=${SynthesisRouting.enrichedContext ? 'on' : 'off'}` +
      // GH-143 Phase 2: which enrichment provenance path produced that flag. Without it the log
      // says context was used but not which of the (now single) resolver's outcomes produced it,
      // which is the first question asked when a stitch looks wrong.
      ` enrichment_path=${ArgEnrichment?.Path || 'none'}` +
      ` actionable_span_ratio=${SynthesisRouting.actionableSpanRatio}` +
      ` ratio_usable=${SynthesisRouting.spanRatioUsable ? 'yes' : 'no'} routed_by=${SynthesisRouting.routedBy}`
    );

    // NOTE: the displayed task text (verbatim vs. synthesized analyzer brief) is now selected lazily by
    // #SelectReminderTaskText, which both the scheduling and triage paths funnel through. There is no
    // longer a mutating override of `reminder_message` here — keeping the analyzer's candidates intact
    // is what lets the auto-scheduled digest and the :wrench: triage view agree by construction.
    //
    // GH-250 phase 3 is the ONE exception, and it is the same on both paths: a candidate whose every
    // text the title contract refused gets one constrained re-synthesis, and the repaired title is
    // written onto the candidate (with `title_repair` recording what it replaced) so every later
    // selection — dedupe, pointer filter, stored task, confirmation, triage — reads the same title.
    if(!ArgReviewedTask) AnalysisResult.reminders = await this.#RepairRefusedTitlesAsync(
      AnalysisResult.reminders, DisplaySourceMessageText, SynthesisOn, ArgMessageText, StructuralPath,
    );

    // prepare once, using the same pure candidate policy as triage. Effects remain below.
    const Plan = ReminderSchedulingPlan.PrepareReminderCandidates({
      Candidates: AnalysisResult.reminders, OriginalText: DisplaySourceMessageText,
      AnalyzedText: ArgMessageText, SynthesisOn, Enriched: ArgUsedEnrichedThreadContext,
      LiveReplyText: ArgLiveReplyText || '',
    });
    for(const View of Plan.Views.values()) {
      if(ArgReviewedTask) View.Text = ArgMessageText;
      else this.#ReportTaskSelection(View.Selection);
    }
    AnalysisResult.reminders = Plan.Candidates;
    if(Plan.DroppedReferenceCount > 0) {
      ArgSlackApp.Logger.warn(
        `reminder unresolved reference: path=${StructuralPath} enrichment=${ArgUsedEnrichedThreadContext ? 'on' : 'off'}` +
        ` enrichment_path=${ArgEnrichment?.Path || 'none'} candidates=${Plan.BeforeReferenceCount}` +
        ` dropped=${Plan.DroppedReferenceCount} action=dropped_alongside_resolved_siblings`
      );
    }
    if(AnalysisResult.recommendation === 'ignore' || AnalysisResult.reminders.length === 0) return false;

    // retain the legacy object's enumeration order at the effect boundary, including numeric keys.
    const RemindersByTrigger = /** @type {Record<string, GptReminderInfo[]>} */ ({});
    for(const Group of Plan.Groups) RemindersByTrigger[Group.trigger] = Group.candidates;

    // track successfully scheduled reminders for display in the feedback message.
    const SuccessfullyScheduledReminders = /** @type {Map<ReminderInfo, GptReminderInfo[]>} */ (new Map());
    
    // track which reminders had their dates adjusted from past to future.
    const AdjustedReminders = /** @type {Set<ReminderInfo>} */ (new Set());

    // schedule reminders for each group of reminders with the same scheduling trigger.
    for(const [CurrentTrigger, CurrentReminders] of Object.entries(RemindersByTrigger)) {
      // log details of reminders to be scheduled.
      ArgSlackApp.Logger.info(`\nscheduling ${CurrentReminders.length} reminders for trigger: "${CurrentTrigger}"`);

      // extract the date from the trigger.
      let ExtractionResult = ArgReviewedTask
        ? { success: true, date: ArgReviewedTask.Due, phrase: CurrentTrigger, wasAdjustedForward: false }
        : await this.#AIPipeline.ExtractDateWithGptAsync(CurrentTrigger);

      // GH-114: force-schedule (the :alarm_clock: reaction) is meant to create a reminder
      // unconditionally, but the whole-message "tomorrow morning" fallback above only fires when
      // the analyzer found ZERO candidates. When it finds real candidates with no explicit time
      // (empty trigger), this per-group extraction fails and the group was silently dropped —
      // no reminder, no error, no reply. Retry this group with the same literal fallback trigger
      // instead of giving up, so force-schedule still produces something when the analyzer had
      // real content to work with.
      let UsedFallbackTriggerForGroup = false;
      if(ArgForceSchedule && (!ExtractionResult.success || !ExtractionResult.date)) {
        UsedFallbackTriggerForGroup = true;
        ExtractionResult = await this.#AIPipeline.ExtractDateWithGptAsync(ReminderJudgement.FORCE_FALLBACK_TRIGGER);
      }

      // skip this trigger if no date was extracted.
      if(!ExtractionResult.success || !ExtractionResult.date) {
        ArgSlackApp.Logger.info("failed to extract date from trigger:", CurrentTrigger);
        continue;
      }

      if(UsedFallbackTriggerForGroup) {
        ArgSlackApp.Logger.info(
          `force-schedule: no time found in trigger "${CurrentTrigger}", falling back to "tomorrow morning"`
        );
      }

      // log the extraction result to help with debugging.
      ArgSlackApp.Logger.info("successfully extracted date:", ExtractionResult.date.toUTCString());
      if(ExtractionResult.wasAdjustedForward) {
        ArgSlackApp.Logger.info(`note: date was in the past and adjusted forward by 24 hours`);
      }

      // extract GitHub issue and PR URLs before reminder text sanitization strips them.
      const GitHubUrls = this.#ExtractGitHubUrls(ArgMessageText);

      // compose the reminder message text.
      let NewReminderMessageText = await this.#ComposeReminderMessageAsync(
        ArgUserID, ArgChannelID, ArgMessageID, DisplaySourceMessageText, ArgMessageText
      );

      // append bulleted list of key tasks to the reminder message. NOTE: the reminder messages shown here were
      // extracted by the GPT model and are not the same as the message text sent by the user.
      NewReminderMessageText = CurrentReminders.reduce((ArgAccumulatedText, ArgCurrentReminder) => {
        const TaskLine = `\n• ${Plan.Views.get(ArgCurrentReminder).Text}`;
        // GH-43 Phase 3: context renders SUBORDINATELY on its own indented italic line, never inline
        // in the bullet. Fusing the two is the second defect from the report — the root-cause
        // paragraph and the commitment sharing one string. Long originals remain at the source link;
        // short originals can still be quoted above.
        return ArgAccumulatedText + TaskLine
          + this.#SelectReminderContextLine(ArgCurrentReminder, DisplaySourceMessageText, SynthesisOn, ArgMessageText);
      }, NewReminderMessageText + "\n\nKey task(s):");

      // get the channel ID where we will post the reminder, falling back to the original channel if lookup fails.
      const TargetChannelID = await this.#GetReminderChannelIdAsync(ArgChannelID);

      // GH-43 Phase 1A: ownership is resolved from the GRAMMATICAL SUBJECT of the commitment, not
      // from mention-scraping alone. Previously any `<@…>` in the source became an assignee and the
      // sender was used only when that set was empty, so a status report addressed to two colleagues
      // and ending "i am going to deploy the changes tomorrow morning" assigned the deploy to its
      // audience and left its author off entirely. Mentions still win for a second-person ask, which
      // is what keeps GH-22 shared assignment ("can you both test this") intact.
      // ownership reads the source, independently of whether its long quote is omitted.
      const ExtractedAssigneeIDs = DecisionExplain.ExtractMentionIDs(DisplaySourceMessageText, this.#SlackApp.BotUserID);
      const GroupPlan = ReminderSchedulingPlan.PlanTriggerOwnership(CurrentReminders, {
        MessageText: DisplaySourceMessageText,
        LiveReplyText: ArgUsedEnrichedThreadContext ? (ArgLiveReplyText || '') : '',
        MentionedIDs: ExtractedAssigneeIDs, SenderID: ArgUserID,
      });
      const GroupOwner = GroupPlan.Owner;
      const Ownership = GroupPlan.Resolution;
      const OwnerDisagreement = GroupPlan.Disagreement;
      if(OwnerDisagreement.length > 0) {
        ArgSlackApp.Logger.warn(
          `reminder ownership: trigger "${CurrentTrigger}" has ${OwnerDisagreement.length} different ` +
          `candidate owners (${OwnerDisagreement.join(', ')}) collapsed into one assignee set ` +
          `(known GH-43 limitation: one trigger group = one reminder). ` +
          `Candidates=${CurrentReminders.length}.`
        );
      }
      const AssigneeIDs = !ArgReviewedTask && Ownership.assigneeIDs.length > 0 ? Ownership.assigneeIDs : [ArgUserID];
      ArgSlackApp.Logger.info(
        `reminder ownership: resolved_by=${Ownership.resolvedBy} assignees=${AssigneeIDs.length}` +
        ` mentions=${ExtractedAssigneeIDs.length} notify=${Ownership.notifyIDs.length}` +
        ` analyzer_owner=${GroupOwner.owner || 'none'}`
      );

      // get channel name while we have access (bot received the message, so it should have access)
      const OriginalChannelName = await this.#SlackApp.GetChannelNameAsync(ArgChannelID);

      // create the reminder object via the FSM factory (owns ReminderID, CreatedOn, State, IgnoreSnooze).
      const NewReminderInfo = this.#MakeScheduledReminder({
        ShouldPostOn: ExtractionResult.date,
        ...(ArgReviewedTask ? { ConfirmedTask: TaskKey } : {}),
        TargetChannelID: TargetChannelID,
        OriginalChannelID: ArgChannelID,
        OriginalChannelName: OriginalChannelName,
        OriginalMessageID: ArgMessageID,
        OriginalThreadTs: ArgThreadTs ?? null,
        OriginalSenderID: ArgUserID,
        ReminderMessageText: NewReminderMessageText,
        AssigneeID: AssigneeIDs[0],
        AssigneeIDs: AssigneeIDs,
        // GH-43 Phase 3: the addressees of a first-person commitment. Before this they were computed
        // and thrown away, so "@a @b … i'll deploy tomorrow" lost every trace that @a and @b were
        // told. Persisted as a record of intent only — see the ReminderInfo typedef.
        NotifyIDs: ArgReviewedTask ? [] : Ownership.notifyIDs.filter(ArgID => !AssigneeIDs.includes(ArgID)),
        GitHubUrls: GitHubUrls.length > 0 ? GitHubUrls : null,
        // GH-55 antecedent provenance. Spread conditionally so a non-enriched reminder carries no
        // such key at all — the same absent-stays-absent discipline the NotifyIDs emission documents,
        // and what keeps the ledger fold and the JSON store byte-comparable on unenriched paths.
        // `ArgLiveReplyText` is the user's own words before enrichment: with this pair, a wrong
        // stitch can be read back afterwards instead of being invisible.
        ...(ArgEnrichment ? {
          EnrichedFrom: {
            sourceTs: ArgEnrichment.SourceTs || null,
            path: ArgEnrichment.Path,
            originalText: ArgLiveReplyText || null,
          },
        } : {}),
      });

      // check for duplicate reminders before queueing, unless force scheduling is enabled (this serves as an escape
      // hatch for the user to force a reminder even if it is considered a duplicate).
      if(!ArgForceSchedule) {
        ArgSlackApp.Logger.info(`checking for duplicate reminder ${NewReminderInfo.ReminderID}...`);
        const DedupResult = await this.#AIPipeline.CheckForDuplicateReminderAsync(NewReminderInfo);
        if(DedupResult.recommendation === 'ignore') {
          // log the duplicate detection and rationale.
          ArgSlackApp.Logger.info(
            `skipping duplicate reminder ${NewReminderInfo.ReminderID}:`, DedupResult.rationale
          );

          // add gemini reaction to original message to indicate it was detected as a duplicate.
          try {
            const ReactionAdded = await ArgSlackApp.AddReactionAsync(ArgChannelID, ArgMessageID, 'gemini');
            if(ReactionAdded) {
              ArgSlackApp.Logger.info('added gemini reaction to duplicate reminder message.');
            } else {
              ArgSlackApp.Logger.error('failed to add gemini reaction to duplicate reminder message.');
            }
          } catch(error) {
            ArgSlackApp.Logger.error(`error adding gemini reaction:`, error);
          }

          continue; // skip to next reminder in the loop.
        }
      } else {
        const DedupResult = await this.#AIPipeline.CheckForDuplicateReminderAsync(NewReminderInfo);
        if(DedupResult.recommendation === 'ignore' && DedupResult.matched_by === 'message_id') {
          ArgSlackApp.Logger.info('Force-scheduled reminder has the same OriginalMessageID. Skipping scheduling.');
          continue; // skip to next reminder in the loop.
        }
        if(DedupResult.recommendation === 'ignore') {
          ArgSlackApp.Logger.info(
            `bypassing semantic duplicate check for force-scheduled reminder ${NewReminderInfo.ReminderID}:`,
            DedupResult.rationale
          );
        } else {
          ArgSlackApp.Logger.info(`no duplicate found for force-scheduled reminder ${NewReminderInfo.ReminderID}`);
        }
      }

      // dedup may have awaited a model. Fence superseded scans and concurrent retries at queue insertion.
      if(ArgReviewedTask && (!await ArgReviewedTask.VerifyAsync() || !ArgReviewedTask.IsCurrent()
        || ArgReviewedTask.Due.getTime() <= Date.now()
        || this.#PendingRemindersQueue.some(ArgR => RemindersAIPipeline.MatchesSourceTask(ArgR, NewReminderInfo)))) return false;

      // queue the reminder to be posted at the appropriate time.
      try {
        await this.#QueueReminderAsync(NewReminderInfo);
        SuccessfullyScheduledReminders.set(NewReminderInfo, CurrentReminders);

        // GH-250 telemetry: one line per candidate of a QUEUED reminder, no text. Logged here rather
        // than at render time so an ignored message, a dropped pointer, a dedup or a failed queue
        // never counts toward the verbatim/fallback share or the title-length distribution.
        for(const Candidate of CurrentReminders) {
          const Selection = Plan.Views.get(Candidate)?.Selection;
          if(!Selection) continue;
          ArgSlackApp.Logger.info(RemindersModule.DescribeTitleContract(Selection, StructuralPath));
        }

        if(Array.isArray(NewReminderInfo.GitHubUrls) && NewReminderInfo.GitHubUrls.length > 0) {
          ArgSlackApp.Logger.info(
            `[github-sync] tagged reminder ${NewReminderInfo.ReminderID} with ${NewReminderInfo.GitHubUrls.length} GitHub URL(s): ${NewReminderInfo.GitHubUrls.join(', ')}`
          );
        }
        
        // track if this reminder had its date adjusted.
        if(ExtractionResult.wasAdjustedForward && !UsedSyntheticForceSchedule) {
          AdjustedReminders.add(NewReminderInfo);
        }
      } catch(error) {
        ArgSlackApp.Logger.error("failed to queue reminder:", error);
        if(ArgReviewedTask) throw error;
      }
    }

    // compose and post feedback message if any reminders were scheduled.
    if(SuccessfullyScheduledReminders.size > 0) {
      // build the feedback message.
      // GH-68 r2: the CONFIRMATION message is the surface the user reads immediately, and it was
      // the last renderer still deriving its own routing and grounding against the bare reply.
      // reminders-module.js:1695 requires the one routing decision be threaded into EVERY
      // #SelectReminderTaskText call; this one was not, so the confirmation showed the verbatim
      // sentence while the scheduled digest showed the synthesized title.
      let FeedbackMessage = this.#ComposeFeedbackMessageText(
        ArgUserID, SuccessfullyScheduledReminders, AdjustedReminders, DisplaySourceMessageText,
        SynthesisOn, ArgMessageText, Plan.Views,
      );

      // connection surfacing — append a footnote of related open work. Purely additive and fully
      // defensive: any failure here must never block reminder creation (the FSM is already committed).
      try {
        const RelatedFootnote = await this.#BuildConnectionFootnoteAsync(
          Array.from(SuccessfullyScheduledReminders.keys())
        );
        if(RelatedFootnote) FeedbackMessage += `\n${RelatedFootnote}`;
      } catch(error) {
        ArgSlackApp.Logger.warn('connection surfacing failed (non-fatal):', error);
      }

      // collect reminder IDs to store in metadata.
      const ReminderIDs = Array.from(SuccessfullyScheduledReminders.keys()).map(r => r.ReminderID);

      // create metadata for the feedback message.
      const MessageMetadata = /** @type {import('./slack-app').MessageMetadata} */({
        event_type: 'sleuth-ai-reminder-ids',
        event_payload: {
          ReminderIDs: JSON.stringify(ReminderIDs)
        }
      });

      // post the feedback message as a reply to the original message.
      await ArgSlackApp.PostMessageTextAsync(ArgChannelID, ArgMessageID, FeedbackMessage, MessageMetadata, { Tag: 'reminders-feedback' });

      // return true to indicate that the event was handled.
      return true;
    }

    // if we get here, no reminders were scheduled so return false to indicate the event wasn't handled.
    return false;
  }

  /**
   * Return true when an enriched thread reply should be suppressed because the live reply text is
   * weak acknowledgment / hypothetical language rather than a strong commitment or direct ask.
   * This is a narrow deterministic backstop for the enriched-context path only.
   * @param {string|null} ArgLiveReplyText Raw live reply text prior to prepending thread context.
   * @returns {boolean}
   */
  #ShouldSuppressWeakEnrichedReply(ArgLiveReplyText) {
    const LiveReplyText = (ArgLiveReplyText || '').replace(/\s+/g, ' ').trim();
    if(!LiveReplyText) return false;

    const HasWeakAcknowledgment = [
      /\bkeep\s+(?:that|this|it)\s+in\s+mind\b/i,
      /\b(?:i\s+am|i'm)\s+assuming\s+the\s+goal\s+is\b/i,
      /\bthe\s+goal\s+is\s+to\s+be\s+able\s+to\b/i,
      /\b(?:sounds\s+good|i\s+understand|understood)\b/i,
      /\b(?:when|if)\s+i\s+get\s+to\s+(?:the\s+)?(?:it|this|that|[a-z0-9_-]+)\b/i,
    ].some((ArgPattern) => ArgPattern.test(LiveReplyText));

    if(!HasWeakAcknowledgment) return false;

    const HasStrongCommitment = [
      /\b(?:can\s+you|could\s+you|would\s+you|please)\b/i,
      /\bi(?:'ll|\s+will|\s+am\s+going\s+to|'m\s+going\s+to)\s+(?:do|handle|take\s+care\s+of|finish|complete|tackle|work\s+on|follow\s+up\s+on|review|send|deploy|fix|ship|address|talk\s+to|discuss|check|update)\b/i,
      /\b(?:gonna|going\s+to)\s+(?:do|handle|take\s+care\s+of|finish|complete|tackle|work\s+on|follow\s+up\s+on|review|send|deploy|fix|ship|address|talk\s+to|discuss|check|update)\b/i,
    ].some((ArgPattern) => ArgPattern.test(LiveReplyText));

    return !HasStrongCommitment;
  }

  /**
   * Post a reminder triage diagnostic message in a child thread for a specific message.
   * @param {string} ArgChannelID Channel ID where the target message exists.
   * @param {string} ArgMessageID Target message timestamp.
   * @param {string} ArgReactingUserID User who requested diagnostics via :wrench:.
   * @returns {Promise<boolean>}
   */
  async #PostReminderTriageAsync(ArgChannelID, ArgMessageID, ArgReactingUserID) {
    if(!this.#AIPipeline) {
      this.#SlackApp.Logger.warn('reminder triage requested before reminders startup finished initializing.');
      return false;
    }

    const ThreadMessages = await this.#SlackApp.GetConversationMessagesAsync(ArgChannelID, ArgMessageID);
    const OriginalMessage = ThreadMessages[0];
    if(!OriginalMessage) {
      this.#SlackApp.Logger.error('could not find original message for wrench reminder triage.');
      return false;
    }

    // guard against empty/missing text (file shares, message_changed, block-kit-only messages).
    const OriginalText = typeof OriginalMessage.text === 'string' ? OriginalMessage.text : '';
    if(!OriginalText.trim()) {
      await this.#SlackApp.PostMessageTextAsync(
        ArgChannelID,
        ArgMessageID,
        `:wrench: Reminder triage requested by <@${ArgReactingUserID}>, but this message has no text to triage (file share, edit, or block-kit message).`,
        undefined,
        { Tag: 'reminder-triage' }
      );
      return true;
    }

    // GH-143 Phase 2: triage must ask the SAME context question scheduling asks, or it explains a
    // decision the pipeline never made. Before this, an enriched thread reply scheduled with a
    // synthesized title and live-reply ownership while triage reported normal-segment/verbatim
    // routing and a different ownership rule — its "run the REAL resolver" contract, broken.
    // The ADMISSION rule here must be the one the MESSAGE paths use, not "always". Enriching every
    // in-thread message made triage report a synthesized, enriched decision for reminders the
    // plain auto-schedule path had scheduled bare and unenriched — the same "explains a decision
    // the pipeline never made" defect, with the sign flipped.
    /** @type {import('./reminder-context-resolution').ResolvedContext} */
    let TriageContext = {
      enriched: false, text: OriginalText, liveReplyText: OriginalText,
      enrichment: null, prependedCount: 0, decidedBy: 'no_reference',
    };
    if(ContextResolution.NeedsEarlierContext(OriginalText)) {
      TriageContext = await ContextResolution.ResolveContextAsync(
        this.#SlackApp,
        {
          channel: ArgChannelID,
          ts: ArgMessageID,
          thread_ts: OriginalMessage.thread_ts ?? null,
          user: OriginalMessage.user,
          text: OriginalText,
        },
        { PathPrefix: 'wrench_triage' }
      );
    }
    // GH-239: same opt-out input as scheduling, so :wrench: explains the decision the scheduler made.
    const TriageResult = await this.#AIPipeline.GetReminderTriageAsync(TriageContext.text, {
      LiveText: TriageContext.enriched && TriageContext.liveReplyText ? TriageContext.liveReplyText : undefined,
    });
    const BaselineFacts = await CollectDiagnosticsBaselineAsync(this.#SlackApp, ArgChannelID, {
      RemindersModule: this,
    });
    const FeedbackLines = [
      `:wrench: Reminder triage requested by <@${ArgReactingUserID}>.`,
      '*Diagnostics:*',
      ...FormatDiagnosticsBaselineLines(BaselineFacts),
    ];

    if(!BaselineFacts.AutoSchedulingEnabled) {
      FeedbackLines.push('• :information_source: Auto-scheduling is disabled here — messages in this channel will not be analyzed. Channel creator can enable with `@Sleuth AI enable reminders`.');
    }

    FeedbackLines.push(
      '*AI analysis:*',
      `• Recommendation: *${SlackFormatUtils.SanitizeForInlineSlack(TriageResult.analysis.recommendation)}*`,
      `• Rationale: ${SlackFormatUtils.SanitizeForInlineSlack(TriageResult.analysis.rationale, 400)}`,
      `• Reminder candidates: ${TriageResult.analysis.reminders.length}`,
    );

    // GH-44 Phase 5: why the displayed task text looks the way it does. These routing facts decide
    // verbatim-vs-synthesized and previously existed only in a server log line — the one place a
    // person debugging a wrong reminder from inside Slack could never see them. Additive: renders
    // nothing at all when the decision carries no facts.
    FeedbackLines.push(...DecisionExplain.RenderDecisionFactsSection(
      'Why this task text', TriageResult.debugFacts,
    ));

    // GH-44 Phase 5 / GH-43 Phase 1A: how ownership resolves for this message. This now runs the
    // REAL resolver rather than re-implementing the old mention-scraping rule, so the triage view and
    // the scheduling path cannot drift apart — a triage that explains a rule the pipeline no longer
    // follows is worse than no triage at all.
    // RESOLVED PER TRIGGER GROUP, exactly as scheduling does it (GH-43, Codex branch relay r9).
    // This used to concatenate every trigger's actionable span into ONE resolver call, so a message
    // with `tomorrow`/"I will deploy" and `friday`/"@alpha please review" scheduled correctly as two
    // reminders — U_SENDER, then U_ALPHA — while the triage explained the whole thing as U_ALPHA /
    // second-person-ask. Patching the mixed-owner warning treated the symptom; grouping here is the
    // cause, and it removes the divergence rather than annotating it.
    const TriageSenderID = OriginalMessage.user || '';
    const TriageMentionedIDs = this.#ExtractAssigneeIDsFromReminderText(OriginalText);
    const TriageNormalizedText = RemindersAIPipeline.NormalizeOriginalReminderText(OriginalText);
    // The SAME render-identity dedupe scheduling applies before grouping. Without it, two same-trigger
    // candidates that display identically survive here but not in production, so triage resolves a
    // different candidate set — and blames a collapse that had already happened upstream.
    // (Codex, branch relay round 10.)
    const TriageRoutingForOwnership = RemindersAIPipeline.DescribeSynthesisRouting(
      OriginalText, TriageResult.analysis.reminders,
      { EnrichedContext: TriageContext.enriched },
    );
    // GH-250 phase 3: the same repair step scheduling runs, so triage shows the title production
    // would store rather than the template a refused candidate falls to without it.
    TriageResult.analysis.reminders = await this.#RepairRefusedTitlesAsync(
      TriageResult.analysis.reminders, TriageNormalizedText, TriageRoutingForOwnership.synthesisOn,
      TriageContext.text, 'wrench_triage',
    );
    const TriagePlan = ReminderSchedulingPlan.PrepareReminderCandidates({
      Candidates: TriageResult.analysis.reminders, OriginalText: TriageNormalizedText,
      AnalyzedText: TriageContext.text, SynthesisOn: TriageRoutingForOwnership.synthesisOn,
      Enriched: TriageContext.enriched, LiveReplyText: TriageContext.liveReplyText,
    });
    for(const View of TriagePlan.Views.values()) this.#ReportTaskSelection(View.Selection);
    TriageResult.analysis.reminders = TriagePlan.Candidates;
    const TriageGroups = TriagePlan.Groups;

    for(const Group of TriageGroups) {
      const GroupPlan = ReminderSchedulingPlan.PlanTriggerOwnership(Group.candidates, {
        MessageText: TriageNormalizedText,
        LiveReplyText: TriageContext.enriched ? TriageContext.liveReplyText : '',
        MentionedIDs: TriageMentionedIDs, SenderID: TriageSenderID,
      });
      const GroupOwnership = GroupPlan.Resolution;
      const GroupAssigneeIDs = GroupOwnership.assigneeIDs.length > 0
        ? GroupOwnership.assigneeIDs
        : [TriageSenderID].filter(Boolean);

      // labelled by trigger only when there is more than one, so the common single-trigger case
      // reads exactly as it did before.
      const SectionTitle = TriageGroups.length > 1
        ? `How ownership resolved — "${SlackFormatUtils.SanitizeForInlineSlack(Group.trigger)}"`
        : 'How ownership resolved';
      FeedbackLines.push(...DecisionExplain.RenderDecisionFactsSection(
        SectionTitle,
        DecisionExplain.DescribeAssigneeResolution(
          TriageMentionedIDs, GroupAssigneeIDs, TriageSenderID,
          { ResolvedBy: GroupOwnership.resolvedBy, NotifyIDs: GroupOwnership.notifyIDs },
        ),
      ));

      // The one shape grouping genuinely cannot fix: candidates that disagree about the owner WITHIN
      // a single trigger. One trigger is one reminder with one assignee set, so they get collapsed.
      // Surfaced here rather than only in the server log, so somebody debugging a wrong assignee sees
      // the limitation instead of a confident single `resolvedBy`. (Codex r7; scoped per-trigger r8.)
      const GroupDisagreement = GroupPlan.Disagreement;
      if(GroupDisagreement.length > 0) {
        FeedbackLines.push(
          `• :warning: This trigger mixes ${GroupDisagreement.length} different owners ` +
          `(${SlackFormatUtils.SanitizeForInlineSlack(GroupDisagreement.join(', '))}). One trigger ` +
          'produces one reminder with one assignee set, so they were collapsed — a known limitation, ' +
          'not a misread. Split the asks into separate messages, or use whole-thread extraction, ' +
          'which assigns each task independently.'
        );
      }
    }

    if(TriageResult.analysis.reminders.length === 0) {
      FeedbackLines.push('• No reminder candidates were extracted from this message.');
    } else {
      // GH-43 Phase 2: one routing decision for the whole message, from the RAW text and the full
      // candidate set — the same inputs the scheduling path uses. Deriving it per candidate from
      // normalized text is what let triage and the digest disagree about the same message.
      const TriageRouting = RemindersAIPipeline.DescribeSynthesisRouting(
        OriginalText, TriageResult.analysis.reminders,
        { EnrichedContext: TriageContext.enriched },
      );
      const TriageNormalizedOriginal = RemindersAIPipeline.NormalizeOriginalReminderText(OriginalText);

      for(let ReminderIndex = 0; ReminderIndex < TriageResult.analysis.reminders.length; ReminderIndex++) {
        const Reminder = TriageResult.analysis.reminders[ReminderIndex];
        const DateResult = TriageResult.dateExtractions[ReminderIndex];

        const SanitizedTrigger = SlackFormatUtils.SanitizeForInlineSlack(Reminder.scheduling_trigger);
        const SanitizedTask = SlackFormatUtils.SanitizeForInlineSlack(
          // GH-68: ground triage against the SAME analyzed text the scheduling path uses.
          // Omitting it is precisely how "triage and the digest disagree about the same message"
          // (see the routing comment above) comes back.
          this.#SelectReminderTaskText(Reminder, TriageNormalizedOriginal, TriageRouting.synthesisOn, TriageContext.text)
        );
        FeedbackLines.push(
          `• Candidate ${ReminderIndex + 1}: trigger="${SanitizedTrigger}", task="${SanitizedTask}"`
        );
        // GH-250: why the task text looks the way it does — which path it came from, and what the
        // output contract refused before it. The same facts the scheduling path logs.
        const TitleSelection = ReminderDisplaySelection.SelectTaskText(
          Reminder, TriageNormalizedOriginal, TriageRouting.synthesisOn, TriageContext.text,
        );
        const Structure = ReminderDisplaySelection.ValidateReminderCandidate(
          Reminder, `${TriageNormalizedOriginal} ${Reminder.actionable_language || ''} ${TriageContext.text || ''}`,
        );
        FeedbackLines.push(
          `  ↳ title: source=${TitleSelection.source} words=${TitleSelection.contract.words}` +
          ` chars=${TitleSelection.contract.chars}${TitleSelection.contract.shortened ? ' (shortened at a boundary)' : ''}` +
          (TitleSelection.contract.rejected.length > 0
            ? ` refused=${TitleSelection.contract.rejected.map(ArgEntry => `${ArgEntry.source}:${ArgEntry.reasons.join('+')}`).join(', ')}`
            : '') +
          (TitleSelection.contract.repair ? ` repaired_by=${TitleSelection.contract.repair.by}` : '') +
          (Structure.objectRef ? ` object="${SlackFormatUtils.SanitizeForInlineSlack(Structure.objectRef)}"` : '') +
          (Structure.subtasks.length > 0 ? ` subtasks=${Structure.subtasks.length}` : '')
        );

        if(!DateResult.success) {
          FeedbackLines.push('  ↳ date parse: failed');
          continue;
        }

        const ParsedDate = DateResult.date ? DateResult.date.toUTCString() : 'unknown';
        const AdjustmentTag = DateResult.wasAdjustedForward ? ' (adjusted forward from past time)' : '';
        FeedbackLines.push(`  ↳ date parse: ${ParsedDate}${AdjustmentTag}`);
      }
    }

    await this.#SlackApp.PostMessageTextAsync(ArgChannelID, ArgMessageID, FeedbackLines.join('\n'), undefined, { Tag: 'reminder-triage' });
    return true;
  }

  /**
   * Select the displayed reminder task text — the single chokepoint both the auto-scheduled digest
   * and the :wrench: triage view funnel through, so the same message always renders the same bullet
   * (GH-337 Phase 1). The choice is length-aware (Phase 2): when synthesis is disabled for this
   * message's segment, the normalized original message is shown verbatim; when enabled, the analyzer's
   * brief is used, falling back to the quoted actionable span when that brief is over-compressed.
   * GH-43 Phase 2 makes the routing decision an **argument** rather than something this function
   * re-derives. It used to call `IsTaskSynthesisEnabledForText` on the normalized text it was handed,
   * which meant every call site independently recomputed the gate from a string that had already had
   * its newlines stripped. Callers now compute {@link RemindersAIPipeline.DescribeSynthesisRouting}
   * once per message, from the raw text and the full candidate set, and pass the result down.
   * @param {GptReminderInfo} ArgReminderInfo Reminder candidate from the AI analyzer.
   * @param {string} [ArgNormalizedOriginalText] Normalized original message text (verbatim source).
   * @param {boolean} [ArgSynthesisOn] The already-decided routing for this message. Omit only when no
   * routing was computed; the legacy sentence-count-on-normalized-text fallback then applies.
   * @returns {string}
   */
  #SelectReminderTaskText(ArgReminderInfo, ArgNormalizedOriginalText = '', ArgSynthesisOn = undefined, ArgAnalyzedSourceText = '') {
    const NormalizedOriginal = (ArgNormalizedOriginalText || '').trim();
    const SynthesisOn = typeof ArgSynthesisOn === 'boolean'
      ? ArgSynthesisOn
      : RemindersAIPipeline.IsTaskSynthesisEnabledForText(NormalizedOriginal);

    // The decision itself lives in reminder-display-selection.js so the replay harness can run the
    // REAL rule instead of a copy of it (agy branch relay r1). This method keeps only what is
    // genuinely Slack-specific: the warn line and the mrkdwn mention normalization.
    const Selection = ReminderDisplaySelection.SelectTaskText(
      ArgReminderInfo, NormalizedOriginal, SynthesisOn, ArgAnalyzedSourceText,
    );
    this.#ReportTaskSelection(Selection);
    return SlackFormatUtils.NormalizeUserMentionsToMrkdwn(Selection.text);
  }

  /** @param {ReturnType<typeof ReminderDisplaySelection.SelectTaskText>} ArgSelection */
  #ReportTaskSelection(ArgSelection) {
    if(ArgSelection.ungroundedTerms.length > 0) {
      this.#SlackApp.Logger.warn(
        `discarding an ungrounded reminder title: it names ${ArgSelection.ungroundedTerms.length} term(s) ` +
        `absent from the source message. Falling back to the quoted actionable span.`
      );
    }
  }

  /**
   * The subordinate context line rendered beneath a task bullet, or `''` when there is none
   * (GH-43 Phase 3).
   *
   * Returns a leading `\n` so callers can concatenate unconditionally — the empty string is the
   * common case and must add nothing at all, not a blank line.
   *
   * Three things suppress it, each for its own reason:
   *  - **synthesis off** — the bullet is already the whole verbatim message, so a context line would
   *    restate text the reader is looking at.
   *  - **ungrounded** — the same constraint that governs the title. Context is prose *about* the
   *    message and is exactly where an invented detail would be most plausible and least checkable.
   *  - **redundant with the task** — a model that echoes the title as context adds noise.
   * @param {GptReminderInfo} ArgReminderInfo Reminder candidate from the AI analyzer.
   * @param {string} [ArgNormalizedOriginalText] Normalized original message text.
   * @param {boolean} [ArgSynthesisOn] The already-decided routing for this message.
   * @returns {string} `'\n  _<context>_'`, or `''`.
   */
  #SelectReminderContextLine(ArgReminderInfo, ArgNormalizedOriginalText = '', ArgSynthesisOn = undefined, ArgAnalyzedSourceText = '') {
    const NormalizedOriginal = (ArgNormalizedOriginalText || '').trim();
    const SynthesisOn = typeof ArgSynthesisOn === 'boolean'
      ? ArgSynthesisOn
      : RemindersAIPipeline.IsTaskSynthesisEnabledForText(NormalizedOriginal);

    // as with the task text, the rule lives in reminder-display-selection.js so the harness runs it
    // rather than a copy of it.
    const Selection = ReminderDisplaySelection.SelectContextLine(
      ArgReminderInfo, NormalizedOriginal, SynthesisOn, ArgAnalyzedSourceText,
    );
    if(Selection.suppressedBy === 'ungrounded')
      this.#SlackApp.Logger.warn('discarding an ungrounded reminder context line.');
    if(!Selection.text) return '';

    return `\n  _${SlackFormatUtils.NormalizeUserMentionsToMrkdwn(Selection.text)}_`;
  }

  /**
   * Compose feedback message for scheduled reminders.
   * @param {string} ArgUserID User who sent the original message.
   * @param {Map<ReminderInfo, GptReminderInfo[]>} ArgScheduledReminders Map of scheduled reminders.
   * @param {Set<ReminderInfo>} [ArgAdjustedReminders] Set of reminders that had dates adjusted from past to future.
   * @param {string} [ArgNormalizedOriginalText] Normalized original message text, for verbatim task selection.
   * @param {boolean} [ArgSynthesisOn] The message's ONE routing decision. Previously omitted, which
   * made this renderer re-derive routing from normalized text — the confirmation could then disagree
   * with the scheduled digest about the same reminder (GH-68 r2).
   * @param {string} [ArgAnalyzedSourceText] Full text the analyzer saw, for the grounding check.
   * @param {Map<any, {Text: string}>|null} [ArgPlannedTasks] Internal prepared views; legacy calls remain valid.
   * @returns {string}
   */
  #ComposeFeedbackMessageText(ArgUserID, ArgScheduledReminders, ArgAdjustedReminders, ArgNormalizedOriginalText = '', ArgSynthesisOn = undefined, ArgAnalyzedSourceText = '', ArgPlannedTasks = null) {
    // start with basic confirmation message.
    const ReminderCount = ArgScheduledReminders.size;
    const ReminderCountText = ReminderCount === 1 ?
      `${ReminderCount} Slack reminder has` : `${ReminderCount} Slack reminders have`;

    // Render the exact normalized assignee set that was persisted, rather than re-parsing message
    // text (which could include incidental mentions that were not assigned).
    const FirstReminder = ArgScheduledReminders.keys().next().value;
    const TargetUsers = RemindersModule.GetAssigneeIDs(FirstReminder, this.#SlackApp.BotUserID);
    const TargetUsersText = TargetUsers.length > 0
      ? TargetUsers.map(ArgID => `<@${ArgID}>`).join(', ')
      : `<@${ArgUserID}>`;

    // "as shared work" is MULTI-ASSIGNEE COPY ONLY. GH-22 adds shared assignment; it does not reword
    // the single-assignee case, where that phrasing reads wrong for one person and breaks the
    // existing confirmation contract asserted in tests/reminders-integration.test.js. One assignee
    // (or none, falling back to the sender) must stay byte-identical to the pre-GH-22 wording.
    const SharedWorkText = TargetUsers.length > 1 ? ' as shared work' : '';
    let FeedbackMessage = `${ReminderCountText} been scheduled${SharedWorkText} for ${TargetUsersText}.`;

    // GH-43 Phase 3: people the message was addressed to who did not take the work. Before this they
    // were either assigned the task outright (the reported defect) or dropped without trace. Naming
    // them here — as recipients, not owners — is what makes "@a @b … i'll deploy tomorrow" render
    // honestly: assigned to the author, and @a and @b were told.
    const NotifyUsers = (Array.isArray(FirstReminder?.NotifyIDs) ? FirstReminder.NotifyIDs : [])
      .filter((/** @type {string} */ ArgID) => ArgID && ArgID !== this.#SlackApp.BotUserID && !TargetUsers.includes(ArgID));
    if(NotifyUsers.length > 0)
      FeedbackMessage += ` ${NotifyUsers.map((/** @type {string} */ ArgID) => `<@${ArgID}>`).join(', ')} ${NotifyUsers.length === 1 ? 'was' : 'were'} also mentioned and will be kept in the loop.`;
    const GitHubMonitoringFeedback = RemindersModule.BuildGitHubMonitoringFeedback(ArgScheduledReminders);
    if(GitHubMonitoringFeedback)
      FeedbackMessage += `\n${GitHubMonitoringFeedback}`;

    // add details for each scheduled reminder.
    for(const [CurrentReminder, CurrentGptReminders] of ArgScheduledReminders.entries()) {
      // format date in Slack's date format for localized display.
      const ShouldPostOnUnixTime = Math.floor(CurrentReminder.ShouldPostOn.getTime() / 1000);
      const ShouldPostOnUtcString = CurrentReminder.ShouldPostOn.toUTCString();
      const SlackDateFormat = `<!date^${ShouldPostOnUnixTime}^{date_long_pretty} at {time}|${ShouldPostOnUtcString}>`;

      const SourceLink = SlackFormatUtils.ParseLegacyReminderContent(CurrentReminder.ReminderMessageText).SourceUrl;
      const SourceReference = SourceLink ? `<${SourceLink}|Original message>` : `<#${CurrentReminder.OriginalChannelID}>`;

      // add task summary for the current group of reminders which share the same scheduling trigger.
      FeedbackMessage += `\n\nTasks for ${SlackDateFormat}:\n${SourceReference}`;

      // add note if this reminder's date was adjusted from past to future.
      if(ArgAdjustedReminders && ArgAdjustedReminders.has(CurrentReminder)) {
        FeedbackMessage += `\n⚠️ _Note: The requested time was in the past, so the reminder has been scheduled for the next occurrence._`;
      }

      // infer the client for this reminder once (from channel/repo signals) and prefix each task
      // bullet with its name (GH-395). No confident match → bullets are left unprefixed.
      const ClientName = ResolveClientNameForReminder(CurrentReminder, this.#SlackApp.WorkspaceInfo?.WORKSPACE_NAME);

      // GH-106: the context line renders here too. This confirmation card and the delivered reminder
      // body (#1799-1805) are two views of ONE extraction, and only the delivered body showed the
      // subordinate context. So a correctly synthesized reminder — one that captured the precondition
      // the requester asked for — read as lossy in the only view posted at schedule time, and the
      // model got blamed for a renderer gap. Same helper, same shape as the delivered body: the
      // client prefix belongs to the bullet only, and the context stays on its own indented line.
      for(const CurrentGptReminder of CurrentGptReminders)
        FeedbackMessage += `\n• ${ApplyClientPrefix(ArgPlannedTasks?.get(CurrentGptReminder)?.Text ?? this.#SelectReminderTaskText(CurrentGptReminder, ArgNormalizedOriginalText, ArgSynthesisOn, ArgAnalyzedSourceText), ClientName)}`
          + this.#SelectReminderContextLine(CurrentGptReminder, ArgNormalizedOriginalText, ArgSynthesisOn, ArgAnalyzedSourceText);
    }

    // return the composed feedback message.
    return FeedbackMessage;
  }

  /**
   * GH-250 phase 3 — RepairOrFallback. For each candidate the title contract refuses on every text
   * (so the selector would show the templated fallback), ask the repair decision for one grounded
   * title and accept it ONLY if the same selector then shows it as the title. The accepted title is
   * written onto the candidate so every later read agrees. Off with `REMINDER_TITLE_REPAIR=off`;
   * never throws into the scheduling path.
   * @param {GptReminderInfo[]} ArgCandidates Analyzer candidates (mutated in place when repaired).
   * @param {string} ArgNormalizedOriginalText Normalized display source.
   * @param {boolean} ArgSynthesisOn The message's one routing decision.
   * @param {string} ArgAnalyzedSourceText Everything the analyzer saw.
   * @param {string} ArgPath Structural path label for the log line.
   * @returns {Promise<GptReminderInfo[]>} the same array.
   */
  async #RepairRefusedTitlesAsync(ArgCandidates, ArgNormalizedOriginalText, ArgSynthesisOn, ArgAnalyzedSourceText, ArgPath) {
    const Candidates = Array.isArray(ArgCandidates) ? ArgCandidates : [];
    if(!this.#AIPipeline || !RemindersAIPipeline.IsTitleRepairEnabled()) return Candidates;

    for(const Candidate of Candidates) {
      const Before = ReminderDisplaySelection.SelectTaskText(Candidate, ArgNormalizedOriginalText, ArgSynthesisOn, ArgAnalyzedSourceText);
      if(Before.source !== 'fallback') continue;
      const RefusedFor = Before.contract.rejected.map(ArgEntry => `${ArgEntry.source}:${ArgEntry.reasons.join('+')}`);

      let Outcome = 'error';
      try {
        const Repair = await this.#AIPipeline.RepairReminderTitleAsync({
          SourceText: ArgAnalyzedSourceText || ArgNormalizedOriginalText,
          Candidate,
          RefusedFor,
        });
        const RepairObjectRef = typeof Repair?.object_ref === 'string' ? Repair.object_ref.replace(/\s+/g, ' ').trim() : '';
        if(!Repair || !Repair.reminder_message) {
          Outcome = Repair ? 'declined' : 'unavailable';
        } else if(!ReminderDisplaySelection.IsObjectRefGrounded(RepairObjectRef, ArgAnalyzedSourceText || ArgNormalizedOriginalText)) {
          // the title's names are re-grounded by the selector below, but its ordinary words are not:
          // the object is the one phrase the repair must copy from the source, so it is checked whole.
          Outcome = 'refused:object-ref-ungrounded';
        } else if(!ReminderDisplaySelection.TitleNamesObjectRef(Repair.reminder_message, RepairObjectRef)) {
          Outcome = 'refused:object-ref-not-in-title';
        } else {
          // the model's answer is a candidate like any other: contract, grounding and budget decide.
          const Trial = { ...Candidate, reminder_message: Repair.reminder_message, object_ref: RepairObjectRef };
          const After = ReminderDisplaySelection.SelectTaskText(Trial, ArgNormalizedOriginalText, ArgSynthesisOn, ArgAnalyzedSourceText);
          if(After.source === 'title') {
            Candidate.title_repair = { from: Candidate.reminder_message || '', by: 'model', reasons: RefusedFor };
            Candidate.reminder_message = Repair.reminder_message;
            Candidate.object_ref = RepairObjectRef;
            Outcome = 'accepted';
          } else {
            Outcome = `refused:${After.contract.rejected.filter(ArgEntry => ArgEntry.source === 'title').map(ArgEntry => ArgEntry.reasons.join('+')).join('+') || After.source}`;
          }
        }
      } catch(error) {
        this.#SlackApp.Logger.warn('reminder title repair failed (non-fatal); keeping the templated fallback:', error);
      }
      this.#SlackApp.Logger.info(
        `reminder title repair: path=${ArgPath} refused_for=${RefusedFor.join(',') || 'none'} outcome=${Outcome}`
      );
    }
    return Candidates;
  }

  /**
   * One structured log line describing how a reminder title was chosen (GH-250). No message text
   * is logged — only the path, the counts, and the rule slugs — so this is safe at info level.
   * @param {ReturnType<typeof ReminderDisplaySelection.SelectTaskText>} ArgSelection
   * @param {string} ArgPath Structural path label for the message, as the other display log lines use.
   * @returns {string}
   */
  static DescribeTitleContract(ArgSelection, ArgPath) {
    const Facts = ArgSelection.contract;
    const Rejected = Facts.rejected.length > 0
      ? Facts.rejected.map(ArgEntry => `${ArgEntry.source}:${ArgEntry.reasons.join('+')}`).join(',')
      : 'none';
    return `reminder title contract: path=${ArgPath} source=${ArgSelection.source}` +
      ` words=${Facts.words} chars=${Facts.chars} shortened=${Facts.shortened ? 'yes' : 'no'}` +
      ` normalized=${Facts.normalized.length > 0 ? Facts.normalized.join(',') : 'none'} rejected=${Rejected}` +
      ` repair=${Facts.repair ? Facts.repair.by : 'none'}`;
  }

  /**
   * Build an optional feedback line when scheduled reminders include GitHub URLs.
   * @param {Map<ReminderInfo, GptReminderInfo[]>} ArgScheduledReminders Scheduled reminders map.
   * @returns {string}
   */
  static BuildGitHubMonitoringFeedback(ArgScheduledReminders) {
    let MonitoredGitHubUrlCount = 0;

    for(const CurrentReminder of ArgScheduledReminders.keys()) {
      if(Array.isArray(CurrentReminder.GitHubUrls))
        MonitoredGitHubUrlCount += CurrentReminder.GitHubUrls.length;
    }

    if(MonitoredGitHubUrlCount === 0) return '';
    if(MonitoredGitHubUrlCount === 1) return 'GitHub link now monitored.';
    return `${MonitoredGitHubUrlCount} GitHub links now monitored.`;
  }


  /**
   * Extract human assignee IDs from the quoted original-message section of reminder text.
   * @param {string} ArgReminderMessageText Full reminder message text.
   * @returns {string[]} Ordered, de-duplicated human user IDs.
   */
  #ExtractAssigneeIDsFromReminderText(ArgReminderMessageText) {
    if(!ArgReminderMessageText || typeof ArgReminderMessageText !== 'string') {
      return [];
    }

    // Extract the quoted original message section (after ":\n>")
    const QuoteStartIndex = ArgReminderMessageText.indexOf(':\n>');
    let TextToSearch = ArgReminderMessageText;
    
    if(QuoteStartIndex !== -1) {
      // Extract everything after ":\n>"
      const QuotedSection = ArgReminderMessageText.substring(QuoteStartIndex + 3);
      // The quoted section ends before "Key task(s):" if present
      const KeyTasksIndex = QuotedSection.indexOf('\n\nKey task(s):');
      if(KeyTasksIndex !== -1) {
        TextToSearch = QuotedSection.substring(0, KeyTasksIndex);
      } else {
        TextToSearch = QuotedSection;
      }
    }

    // GH-44: mention extraction now comes from the ONE shared rule in decision-explain.js, so the
    // triage view and the replay harness read ownership exactly the way this write path does rather
    // than from three copies of the same regex that can drift. Behavior is unchanged: same pattern,
    // same first-appearance de-duplication, same bot exclusion.
    return DecisionExplain.ExtractMentionIDs(TextToSearch, this.#SlackApp.BotUserID);
  }

  /**
   * Backwards-compatible singular extraction used only while loading legacy records. New scheduling
   * always calls #ExtractAssigneeIDsFromReminderText so one reminder can be shared by every target.
   * @param {string} ArgReminderMessageText Full reminder message text.
   * @param {string} ArgOriginalSenderID Original sender ID (kept for legacy call compatibility).
   * @returns {string|null} First human assignee or null.
   */
  #ExtractAssigneeFromReminderText(ArgReminderMessageText, ArgOriginalSenderID) {
    void ArgOriginalSenderID;
    return this.#ExtractAssigneeIDsFromReminderText(ArgReminderMessageText)[0] ?? null;
  }

  /**
   * Extract GitHub issue and pull request URLs from raw Slack message text.
   * @param {string} ArgMessageText Raw message text from Slack.
   * @returns {string[]}
   */
  #ExtractGitHubUrls(ArgMessageText) {
    return ExtractGitHubUrls(ArgMessageText);
  }

  /**
   * Compose a reminder message that links to the original message and optionally quotes message text.
   * @param {string} ArgSenderID ID of user who sent original message.
   * @param {string} ArgChannelID ID of channel where original message was posted.
   * @param {string} ArgMessageID ID of original message.
   * @param {string} ArgQuotedMessageText Message text to quote in the reminder body.
   * @param {string} [ArgMentionSourceText] Message text to scan for user mentions.
   * @returns {Promise<string>}
   */
  async #ComposeReminderMessageAsync(
    ArgSenderID,
    ArgChannelID,
    ArgMessageID,
    ArgQuotedMessageText,
    ArgMentionSourceText = ArgQuotedMessageText
  ) {
    // remove embedded URLs from the message text to avoid malformed Slack quote blocks. This
    // handles both Slack's <https://example.com|link> style and plain URLs.
    const SanitizedMessageText = ArgQuotedMessageText
      // If the message contains a Slack-formatted link like
      // <https://example.com|anchor text> we want to keep the anchor text
      // and discard the URL portion to avoid malformed quote blocks.
      .replace(/<https?:\/\/[^>\s]+\|([^>]+)>/gi, '$1')
      // Remove any remaining angle-bracketed links with no anchor text.
      .replace(/<https?:\/\/[^>]+>/gi, '')
      // Strip out bare URLs that may have been pasted in the message.
      .replace(/https?:\/\/\S+/gi, '')
      .trim();

    // split the sanitized message text into lines then prepend each line with a '>' character to
    // create a blockquote so the original message text is easier to read in the reminder message.
    const QuotedMessageLines = ReminderJudgement.IsLongReminderMessage(ArgMentionSourceText) ? '' : SanitizedMessageText.split("\n")
      .map((ArgMessageLine) => `>${ArgMessageLine}`)
      .join("\n");

    // get a permalink to the original message so we can link to it in the reminder message.
    const MessagePermaLink = await this.#SlackApp.GetPermaLinkAsync(ArgChannelID, ArgMessageID);

    // we need to build a list of users to tag in the reminder message. This should include the user who sent the original
    // message and any users mentioned in the message text. Duplicate mentions should be removed to avoid cluttering the
    // reminder message with redundant mentions. The regex pattern used to match user mentions looks for all strings which
    // start with '<@' and end with '>' (e.g: '<@U12345678>') and the Set object is used to remove duplicate matches. We
    // use the Set object again to remove duplicates from the final list of mentions (e.g. if the sender is also mentioned
    // in the message they sent, we don't want to mention them twice). The comma-separated list of users to tag is built
    // from the final list of unique mentions.
    const MentionedUserList = [`<@${ArgSenderID}>`, ...new Set(ArgMentionSourceText.match(/<@[^>]+>/g) || [])];
    const UsersToTag = [...new Set(MentionedUserList)].join(", ");

    // if we couldn't get a permalink, the best we can do is quote the original message text and mention the channel.
    if(!MessagePermaLink)
      return `${UsersToTag} - please follow up on this message posted in <#${ArgChannelID}>:\n${QuotedMessageLines}`;

    // if we get here, we have a permalink to the original message so we can link to it in the reminder message.
    let ReminderMessageText = `${UsersToTag} - please follow up on <${MessagePermaLink}|this>`;
    return `${ReminderMessageText}:\n${QuotedMessageLines}`;
  }

  /**
   * Get the channel ID where reminders should be posted.
   * @param {string} ArgFallbackChannelID Channel ID to use if configured channel is not found.
   * @returns {Promise<string>}
   */
  async #GetReminderChannelIdAsync(ArgFallbackChannelID) {
    // return cached ID if available.
    if(this.#ReminderChannelID) return this.#ReminderChannelID;

    // get configured channel name from workspace info.
    const ReminderChannelName = this.#SlackApp.WorkspaceInfo.REMINDER_CHANNEL_NAME;

    // look up channel ID using name.
    this.#ReminderChannelID = await this.#SlackApp.GetChannelIdAsync(ReminderChannelName);

    // log the resolved channel ID.
    this.#SlackApp.Logger.info("caching channel ID for reminders:", this.#ReminderChannelID);

    // return the channel ID or fallback if lookup failed. NOTE: the fallback channel ID isn't cached
    // so that we can retry the lookup if the configured channel is created later.
    return this.#ReminderChannelID || ArgFallbackChannelID;
  }

  /**
   * Parse configured daily digest time or fall back to default 08:00.
   * @returns {{ hour: number, minute: number }} Parsed hour and minute.
   */
  #GetDailyDigestTimeParts() {
    const ConfiguredTime = this.#SlackApp.WorkspaceInfo.DAILY_TASK_DIGEST_TIME || '08:00';
    const TimeMatch = ConfiguredTime.match(/^(\d{1,2}):(\d{2})$/);

    if(!TimeMatch)
      return { hour: 8, minute: 0 };

    const HourValue = Math.min(Math.max(parseInt(TimeMatch[1], 10), 0), 23);
    const MinuteValue = Math.min(Math.max(parseInt(TimeMatch[2], 10), 0), 59);

    return { hour: HourValue, minute: MinuteValue };
  }

  /**
   * Calculate the next UTC time to post the daily digest.
   * @returns {Date} Date representing next run time.
   */
  #CalculateNextDailyDigestTime() {
    const CurrentDate = DateUtils.GetCurrentDateInTimeZone(
      this.#SlackApp.WorkspaceInfo.MAIN_TIMEZONE
    );
    const { hour, minute } = this.#GetDailyDigestTimeParts();

    // Log current state for debugging
    this.#SlackApp.Logger.info(`[DIGEST CALC] Current date in timezone: ${CurrentDate.toUTCString()}`);
    this.#SlackApp.Logger.info(`[DIGEST CALC] Configured time: ${hour}:${minute}`);
    this.#SlackApp.Logger.info(`[DIGEST CALC] Workspace timezone: ${this.#SlackApp.WorkspaceInfo.MAIN_TIMEZONE}`);

    // extract date components (these represent the date in the workspace timezone).
    const Year = CurrentDate.getUTCFullYear();
    const Month = CurrentDate.getUTCMonth();
    const Day = CurrentDate.getUTCDate();

    // create a UTC date with the desired hour/minute (treating them as workspace timezone values).
    const TempDate = new Date(Date.UTC(Year, Month, Day, hour, minute, 0, 0));
    this.#SlackApp.Logger.info(`[DIGEST CALC] TempDate: ${TempDate.toUTCString()}`);

    // adjust by timezone offset to convert from workspace timezone to actual UTC timestamp.
    const OffsetMinutes = DateUtils.GetTimeZoneOffsetInMinutes(
      this.#SlackApp.WorkspaceInfo.MAIN_TIMEZONE
    );
    this.#SlackApp.Logger.info(`[DIGEST CALC] Offset minutes: ${OffsetMinutes}`);

    const TargetDate = new Date(TempDate.getTime() - (OffsetMinutes * 60 * 1000));
    this.#SlackApp.Logger.info(`[DIGEST CALC] TargetDate (UTC): ${TargetDate.toUTCString()}`);
    this.#SlackApp.Logger.info(`[DIGEST CALC] TargetDate in LA time: ${TargetDate.toLocaleString('en-US', { timeZone: this.#SlackApp.WorkspaceInfo.MAIN_TIMEZONE })}`);

    // if the target time has already passed today, schedule for tomorrow.
    if(TargetDate.getTime() <= Date.now()) {
      this.#SlackApp.Logger.info('[DIGEST CALC] Target time already passed, scheduling for tomorrow');
      TargetDate.setUTCDate(TargetDate.getUTCDate() + 1);
      this.#SlackApp.Logger.info(`[DIGEST CALC] Tomorrow\'s TargetDate: ${TargetDate.toUTCString()}`);
      this.#SlackApp.Logger.info(`[DIGEST CALC] Tomorrow\'s TargetDate in LA time: ${TargetDate.toLocaleString('en-US', { timeZone: this.#SlackApp.WorkspaceInfo.MAIN_TIMEZONE })}`);
    }

    return TargetDate;
  }

  /**
   * Stop and clear the daily digest scheduler timer.
   */
  #StopDailyDigestScheduler() {
    if(this.#DailyDigestTimerID) {
      clearTimeout(this.#DailyDigestTimerID);
      this.#DailyDigestTimerID = null;
    }
  }

  /**
   * Start the daily digest scheduler using configured time.
   * @returns {Promise<void>}
   */
  async #StartDailyDigestSchedulerAsync() {
    this.#StopDailyDigestScheduler();

    const NextRunTime = this.#CalculateNextDailyDigestTime();
    const DelayMs = Math.max(NextRunTime.getTime() - Date.now(), 1000);
    this.#SlackApp.Logger.info(
      `daily task digest scheduled for ${NextRunTime.toUTCString()} (${DelayMs}ms delay)`
    );

    this.#DailyDigestTimerID = setTimeout(async () => {
      try {
        await this.#RunDailyTaskDigestAsync();
      } catch(error) {
        this.#SlackApp.Logger.error('error running daily task digest:', error);
      } finally {
        await this.#StartDailyDigestSchedulerAsync();
      }
    }, DelayMs);
  }

  /**
   * Compute the UTC timestamp of the next Monday at 08:00 in the workspace timezone.
   * If today is already Monday and 08:00 has not yet passed, returns today's 08:00.
   * @returns {Date}
   */
  #CalculateNextWeeklyReportTime() {
    const CurrentDate = DateUtils.GetCurrentDateInTimeZone(this.#SlackApp.WorkspaceInfo.MAIN_TIMEZONE);
    const OffsetMinutes = DateUtils.GetTimeZoneOffsetInMinutes(this.#SlackApp.WorkspaceInfo.MAIN_TIMEZONE);

    const Year = CurrentDate.getUTCFullYear();
    const Month = CurrentDate.getUTCMonth();
    const Day = CurrentDate.getUTCDate();
    const DayOfWeek = CurrentDate.getUTCDay(); // 0=Sunday … 6=Saturday (already in workspace TZ via DateUtils)

    // Days to advance to reach Monday (0 if today IS Monday).
    const DaysUntilMonday = DayOfWeek === 1 ? 0 : (8 - DayOfWeek) % 7;

    // Build 08:00 workspace-local time as a UTC offset-adjusted timestamp.
    const TempDate = new Date(Date.UTC(Year, Month, Day + DaysUntilMonday, 8, 0, 0, 0));
    const TargetDate = new Date(TempDate.getTime() - (OffsetMinutes * 60 * 1000));

    // If that moment is already in the past, advance a full week.
    if(TargetDate.getTime() <= Date.now())
      TargetDate.setUTCDate(TargetDate.getUTCDate() + 7);

    return TargetDate;
  }

  /**
   * Schedule the weekly false-positive report, replacing any existing timer.
   */
  #StartWeeklyReportScheduler() {
    if(this.#WeeklyReportTimerID) {
      clearTimeout(this.#WeeklyReportTimerID);
      this.#WeeklyReportTimerID = null;
    }

    const NextRunTime = this.#CalculateNextWeeklyReportTime();
    const DelayMs = Math.max(NextRunTime.getTime() - Date.now(), 1000);
    this.#SlackApp.Logger.info(`weekly false-positive report scheduled for ${NextRunTime.toUTCString()} (${DelayMs}ms delay)`);

    this.#WeeklyReportTimerID = setTimeout(async () => {
      try {
        await this.#RunWeeklyTrashedExamplesReportAsync();
      } catch(error) {
        this.#SlackApp.Logger.error('error running weekly false-positive report:', error);
      } finally {
        this.#StartWeeklyReportScheduler();
      }
    }, DelayMs);
  }

  /**
   * Read new trashed-example entries since the last run, call the AI pipeline to analyze them,
   * and post the Slack-formatted pattern summary to REMINDER_CHANNEL_NAME.
   * Skips silently when there are no new entries.
   * @returns {Promise<void>}
   */
  async #RunWeeklyTrashedExamplesReportAsync() {
    // Read the cursor (number of JSONL lines already processed by a previous run).
    let ProcessedLineCount = 0;
    try {
      const CursorData = await fs.readFile(this.#TrashedExamplesCursorFilePath, 'utf8');
      ProcessedLineCount = JSON.parse(CursorData).lineCount || 0;
    } catch { /* first run or missing cursor — start from line 0 */ }

    // Read the JSONL file and split into individual lines.
    let AllLines = /** @type {string[]} */ ([]);
    try {
      const RawContent = await fs.readFile(this.#TrashedExamplesFilePath, 'utf8');
      AllLines = RawContent.split('\n').filter(l => l.trim());
    } catch { /* JSONL file doesn't exist yet — nothing to report */ }

    const NewLines = AllLines.slice(ProcessedLineCount);
    if(NewLines.length === 0) {
      this.#SlackApp.Logger.info('weekly-false-positive-report: no new examples since last run, skipping.');
      return;
    }

    // Parse new entries; silently drop malformed lines.
    const NewEntries = NewLines
      .map(line => { try { return JSON.parse(line); } catch { return null; } })
      .filter(Boolean);

    if(NewEntries.length === 0) return;

    // Resolve the reminder channel before doing any expensive work.
    const ChannelID = await this.#GetReminderChannelIdAsync('');
    if(!ChannelID) {
      this.#SlackApp.Logger.warn('weekly-false-positive-report: REMINDER_CHANNEL_NAME not configured — skipping post.');
      return;
    }

    // Ask the AI pipeline to identify patterns and suggest new prompt rules.
    const LlmReport = await this.#AIPipeline.AnalyzeTrashedExamplesAsync(NewEntries);

    // Post the report to Slack.
    const Count = NewEntries.length;
    const Header = `*Weekly false-positive reminder report* — ${Count} trashed reminder${Count === 1 ? '' : 's'} since last week`;
    await this.#SlackApp.PostMessageTextAsync(ChannelID, null, `${Header}\n\n${LlmReport}`, undefined, { Tag: 'weekly-false-positive-report' });
    this.#SlackApp.Logger.info(`weekly-false-positive-report: posted summary of ${Count} example(s).`);

    // Advance the cursor only after a successful post so a failed run retries next week.
    // Crash-atomic (GH-12): a truncated cursor would fail to parse and reset lineCount to 0,
    // re-reporting every historical example in next week's digest.
    await WriteFileDurableAsync(
      this.#TrashedExamplesCursorFilePath,
      JSON.stringify({ lineCount: AllLines.length }),
      { Logger: this.#SlackApp.Logger }
    );
  }

  /**
   * Build map of reminders grouped by user.
   * Returned reminder objects are original ReminderInfo records from queue, including IgnoreSnooze.
   * @returns {Map<string, ReminderInfo[]>}
   */
  #BuildReminderMapByUser() {
    const CandidateUsers = new Set();
    const BotUserID = this.#SlackApp.BotUserID;

    for(const reminder of this.#PendingRemindersQueue) {
      const AssigneeIDs = RemindersModule.GetAssigneeIDs(reminder, BotUserID);
      if(AssigneeIDs.length > 0) {
        for(const AssigneeID of AssigneeIDs) CandidateUsers.add(AssigneeID);
        continue;
      }

      const MentionMatches = reminder.ReminderMessageText.match(/<@([^>]+)>/g) || [];
      for(const mention of MentionMatches) {
        const MentionMatch = mention.match(/^<@([^>]+)>$/);
        if(MentionMatch && MentionMatch[1] && MentionMatch[1] !== BotUserID)
          CandidateUsers.add(MentionMatch[1]);
      }
    }

    const RemindersByUser = new Map();
    for(const userId of CandidateUsers) {
      const UserReminders = this.#GetRemindersTargetingUserID(userId);
      if(UserReminders.length > 0)
        RemindersByUser.set(userId, UserReminders);
    }

    return RemindersByUser;
  }

  /**
   * Format date string for daily digest header.
   * @param {Date} ArgDate Date to format.
   * @returns {string} Date string in MM-DD-YY format.
   */
  #FormatDailyDigestDate(ArgDate) {
    const Month = `${ArgDate.getUTCMonth() + 1}`.padStart(2, '0');
    const Day = `${ArgDate.getUTCDate()}`.padStart(2, '0');
    const Year = `${ArgDate.getUTCFullYear()}`.slice(-2);
    return `${Month}-${Day}-${Year}`;
  }

  /**
   * Get today's date string in workspace timezone (YYYY-MM-DD format).
   * Used for duplicate digest prevention tracking.
   * @returns {string}
   */
  #GetTodayDateString() {
    const CurrentDate = DateUtils.GetCurrentDateInTimeZone(
      this.#SlackApp.WorkspaceInfo.MAIN_TIMEZONE
    );
    const Year = CurrentDate.getUTCFullYear();
    const Month = String(CurrentDate.getUTCMonth() + 1).padStart(2, '0');
    const Day = String(CurrentDate.getUTCDate()).padStart(2, '0');
    return `${Year}-${Month}-${Day}`;
  }

  /**
   * Post a daily digest thread for a specific user.
   * @param {string} ArgChannelID Channel ID where the thread should be created.
   * @param {string} ArgUserID User ID for the thread owner.
   * @param {ReminderInfo[]} ArgReminders Reminders to include in the thread.
   * @param {string} ArgDateText Formatted date text for header.
   * @returns {Promise<string|null>} The thread ts of the top-level digest message, or null on failure.
   */
  async #PostDailyTaskThreadAsync(ArgChannelID, ArgUserID, ArgReminders, ArgDateText) {
    try {
      const ParentMessage = `Daily tasks for ${ArgDateText} for <@${ArgUserID}>`;
      const ThreadTs = await this.#SlackApp.PostMessageTextAsync(ArgChannelID, null, ParentMessage, undefined, { Tag: 'daily-digest' });

      if(!ThreadTs) {
        this.#SlackApp.Logger.warn(`unable to create daily task thread for user ${ArgUserID}`);
        return null;
      }

      const SyntheticEventInfo = {
        channel: ArgChannelID,
        ts: ThreadTs,
        user: ArgUserID,
        text: `<@${ArgUserID}>`
      };

      // GH-337 Phase 3: compact digest excerpting lives in the shared display helper so the
      // daily digest, show-reminders surfaces, and rebalance export all render the same text.
      const Timezone = this.#SlackApp.WorkspaceInfo.MAIN_TIMEZONE;
      const EmptyMessage = `No pending reminders found for <@${ArgUserID}>.`;
      await PostBucketedReminderSectionsAsync(
        this.#SlackApp,
        SyntheticEventInfo,
        ArgReminders,
        EmptyMessage,
        '',
        Timezone,
        { auditTag: 'daily-digest' }
      );
      return ThreadTs;
    } catch(error) {
      this.#SlackApp.Logger.error(`error posting daily task thread for user ${ArgUserID}:`, error);
      return null;
    }
  }

  // ---------------------------------------------------------------------------
  // Proactive digest signals (#362 Phase 1)
  // ---------------------------------------------------------------------------

  /**
   * Default number of quiet days before a client is flagged as "gone quiet".
   * @type {number}
   */
  static #PROACTIVE_QUIET_DAYS_DEFAULT = 14;

  /**
   * Deadline-collision look-ahead window in milliseconds (48 h).
   * @type {number}
   */
  static #PROACTIVE_DEADLINE_WINDOW_MS = 48 * 60 * 60 * 1000;

  /**
   * Default aging threshold (days) before an unowned item is surfaced.
   * @type {number}
   */
  static #PROACTIVE_AGING_DAYS_DEFAULT = 30;

  /**
   * Maximum number of proactive signals surfaced per digest.
   * @type {number}
   */
  static #PROACTIVE_CAP = 3;

  /**
   * Severity ranks used to sort signals before capping.  Lower number = higher severity.
   * deadlineCollision (1) > agingWithoutOwner (2) > goneQuiet (3)
   * @type {Object<string, number>}
   */
  static #PROACTIVE_SEVERITY = Object.freeze({
    deadlineCollision: 1,
    agingWithoutOwner: 2,
    goneQuiet: 3,
  });

  /**
   * Compute deterministic proactive digest signals from the live queue + completion store.
   * Returns an array of signal objects sorted by severity, ready for capping and rendering.
   *
   * Each signal has the shape:
   *   { type: string, clientId: string|null, label: string, taskIds: string[], details: string }
   *
   * No model call is made; every predicate is purely data-driven.
   *
   * @param {number} [ArgNowMs] Current epoch-ms (injectable for tests; defaults to Date.now()).
   * @returns {{ type: string, clientId: string|null, label: string, taskIds: string[], details: string }[]}
   */
  #ComputeProactiveDigestSignals(ArgNowMs = Date.now()) {
    return RemindersModule.ComputeProactiveSignalsFromData({
      queue: this.#PendingRemindersQueue,
      store: this.#CompletionStore,
      settings: this.#GetProactiveDigestSettings(),
      workspaceInfo: this.#SlackApp.WorkspaceInfo,
      getClientDefaults: (/** @type {string} */ ArgClientId) => GetClientDefaults(ArgClientId),
      nowMs: ArgNowMs,
    });
  }

  /**
   * Render the proactive digest section as a Slack-formatted string.
   * Returns an empty string when there are no signals (noise budget rule: render nothing).
   * Caps at PROACTIVE_CAP signals; overflow reported as "and N more".
   *
   * @param {Array<{ type: string, clientId: string|null, label: string, taskIds: string[], details: string }>} ArgSignals
   * @returns {string}
   */
  #RenderProactiveDigestSection(ArgSignals) {
    if(!ArgSignals || ArgSignals.length === 0) return '';

    const Cap = RemindersModule.#PROACTIVE_CAP;
    const Shown = ArgSignals.slice(0, Cap);
    const Overflow = ArgSignals.length - Shown.length;

    const Lines = ['*Proactive signals:*'];
    for(const Signal of Shown) {
      Lines.push(`• ${Signal.label} — ${Signal.details}`);
    }
    if(Overflow > 0) {
      Lines.push(`_…and ${Overflow} more signal${Overflow === 1 ? '' : 's'}_`);
    }
    return Lines.join('\n');
  }

  /**
   * Compute and post the proactive signals section to an existing thread (if any signals fire).
   * Silently no-ops when the kill switch is off or zero signals computed.
   *
   * @param {string} ArgChannelID Channel to post into.
   * @param {string} ArgThreadTs Thread timestamp to reply into.
   * @param {number} [ArgNowMs] Injectable epoch-ms for tests.
   * @returns {Promise<void>}
   */
  async #PostProactiveDigestSectionAsync(ArgChannelID, ArgThreadTs, ArgNowMs = Date.now()) {
    if(!this.#GetProactiveDigestSettings().enabled) return;
    const Signals = this.#ComputeProactiveDigestSignals(ArgNowMs);
    const Section = this.#RenderProactiveDigestSection(Signals);
    if(!Section) return;
    await this.#SlackApp.PostMessageTextAsync(ArgChannelID, ArgThreadTs, Section, undefined, { Tag: 'proactive-digest' });
  }

  /**
   * Parse a DeadlineConvention string (e.g. "Sunday 21:00 America/Los_Angeles deploy") and
   * return the epoch-ms of the next occurrence of that day+time at or after ArgNowMs.
   * Returns null when the string is missing or cannot be parsed.
   *
   * Format: "<DayOfWeek> <HH:MM> [<Timezone>] [<label>...]"
   * Only DayOfWeek and HH:MM are required; everything else is ignored here.
   *
   * @param {string|null|undefined} ArgConvention
   * @param {number} ArgNowMs
   * @returns {number|null}
   */
  static ParseDeadlineConventionNextMs(ArgConvention, ArgNowMs) {
    if(!ArgConvention) return null;
    const Parts = ArgConvention.trim().split(/\s+/);
    if(Parts.length < 2) return null;

    const DayNames = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
    const TargetDow = DayNames.indexOf(Parts[0].toLowerCase());
    if(TargetDow === -1) return null;

    const TimeParts = Parts[1].split(':');
    if(TimeParts.length < 2) return null;
    const TargetHour = Number(TimeParts[0]);
    const TargetMin  = Number(TimeParts[1]);
    if(isNaN(TargetHour) || isNaN(TargetMin)) return null;

    // Extract optional IANA timezone from Part[2] (e.g. "America/Los_Angeles").
    // A valid IANA zone contains a '/' and is not a plain label word.
    let Timezone = null;
    if(Parts.length >= 3 && Parts[2].includes('/')) {
      try {
        // Validate by constructing a formatter; throws RangeError for invalid zones.
        Intl.DateTimeFormat('en-US', { timeZone: Parts[2] });
        Timezone = Parts[2];
      } catch(_) {
        // Not a valid IANA timezone — fall through and use process timezone.
      }
    }

    // Walk forward from ArgNowMs up to 7 days to find the next occurrence of (TargetDow, TargetHour:TargetMin).
    // When Timezone is set, day-of-week and local time are resolved in that zone; otherwise process timezone.
    for(let Offset = 0; Offset <= 7; Offset++) {
      const ProbeMs = ArgNowMs + Offset * 24 * 60 * 60 * 1000;
      let CandidateMs;

      if(Timezone) {
        // Find what local wall-clock date it is in the target timezone at ProbeMs,
        // then build a Date whose wall-clock time in that zone is TargetHour:TargetMin:00.
        const Parts = new Intl.DateTimeFormat('en-US', {
          timeZone: Timezone,
          year: 'numeric', month: '2-digit', day: '2-digit',
        }).formatToParts(new Date(ProbeMs));
        const PartMap = Object.fromEntries(Parts.map(p => [p.type, p.value]));
        // Build a date string in ISO-like form and use Intl to convert it back.
        // We construct the wall-clock instant in the target timezone by formatting an ISO string
        // that Temporal-style APIs would parse, but since we only have Intl we do the following:
        // Create a UTC date at 00:00 of the probed local date, then add hours+min.
        const Year  = Number(PartMap.year);
        const Month = Number(PartMap.month) - 1;
        const Day   = Number(PartMap.day);
        // Construct the wall-clock instant: YYYY-MM-DDTHH:MM:00 in the target zone.
        // Use a reference UTC epoch for that local midnight by subtracting the zone offset.
        // The zone offset at midnight: compute it by checking what UTC time corresponds to local midnight.
        const ApproxMidnightMs = Date.UTC(Year, Month, Day);
        // Fine-tune: Intl tells us what local time corresponds to ApproxMidnightMs.
        const LocalParts = new Intl.DateTimeFormat('en-US', {
          timeZone: Timezone,
          year: 'numeric', month: '2-digit', day: '2-digit',
          hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
        }).formatToParts(new Date(ApproxMidnightMs));
        const LP = Object.fromEntries(LocalParts.map(p => [p.type, p.value]));
        const LocalHour   = Number(LP.hour === '24' ? '0' : LP.hour);
        const LocalMinute = Number(LP.minute);
        const LocalSecond = Number(LP.second);
        const OffsetMs = LocalHour * 3600000 + LocalMinute * 60000 + LocalSecond * 1000;
        const MidnightUtcMs = ApproxMidnightMs - OffsetMs;
        CandidateMs = MidnightUtcMs + TargetHour * 3600000 + TargetMin * 60000;

        // Verify the candidate's day-of-week in the target timezone.
        const CandidateParts = new Intl.DateTimeFormat('en-US', {
          timeZone: Timezone,
          weekday: 'long',
        }).formatToParts(new Date(CandidateMs));
        const CandidateWeekday = (CandidateParts.find(p => p.type === 'weekday')?.value || '').toLowerCase();
        const CandidateDow = DayNames.indexOf(CandidateWeekday);
        if(CandidateDow === TargetDow && CandidateMs >= ArgNowMs) {
          return CandidateMs;
        }
      } else {
        // No timezone — use process local time (original behavior).
        const Base = new Date(ArgNowMs);
        const Candidate = new Date(Base);
        Candidate.setDate(Base.getDate() + Offset);
        Candidate.setHours(TargetHour, TargetMin, 0, 0);
        if(Candidate.getDay() === TargetDow && Candidate.getTime() >= ArgNowMs) {
          return Candidate.getTime();
        }
      }
    }
    return null;
  }

  /**
   * Pure-function test hook: compute proactive digest signals from plain data.
   * Accepts the same inputs as #ComputeProactiveDigestSignals but as plain arguments so tests
   * can call it without constructing a full RemindersModule instance.
   *
   * @param {object} ArgParams
   * @param {any[]} ArgParams.queue Open-queue items (ReminderInfo-shaped plain objects).
   * @param {{ GetLastCompletionMsForClientId?: (clientId: string, windowStartMs: number) => number|null }|null} ArgParams.store CompletionStore instance (or null).
   * @param {{ enabled: boolean, goneQuiet: boolean, deadlineCollision: boolean, agingWithoutOwner: boolean }} ArgParams.settings Proactive settings.
   * @param {{ PROACTIVE_QUIET_DAYS?: string, PROACTIVE_AGING_DAYS?: string }} [ArgParams.workspaceInfo] WorkspaceInfo overrides (PROACTIVE_QUIET_DAYS etc.).
   * @param {((clientId: string) => { PROACTIVE_QUIET_DAYS?: string, DeadlineConvention?: string })|null} [ArgParams.getClientDefaults]
   *   Function returning the Defaults block for a client (used for per-client quiet-window overrides
   *   and DeadlineConvention lookups). Defaults to returning {} for every client when not provided.
   * @param {number} [ArgParams.nowMs] Injectable epoch-ms (defaults to Date.now()).
   * @returns {{ type: string, clientId: string|null, label: string, taskIds: string[], details: string }[]}
   */
  static ComputeProactiveSignalsFromData({ queue, store, settings, workspaceInfo = {}, getClientDefaults = null, nowMs = Date.now() }) {
    if(!settings.enabled) return [];

    const GetDefaults = typeof getClientDefaults === 'function'
      ? getClientDefaults
      : () => ({});

    const OpenStates = new Set([
      RemindersModule.ReminderState.Scheduled,
      RemindersModule.ReminderState.Overdue,
      RemindersModule.ReminderState.Snoozed,
      RemindersModule.ReminderState.Posting,
      RemindersModule.ReminderState.Posted,
      RemindersModule.ReminderState.Rescheduled,
      RemindersModule.ReminderState.Failed,
    ]);

    const OpenItems = queue.filter(ArgR => OpenStates.has(ArgR.State));
    if(OpenItems.length === 0) return [];

    const ByClient = new Map();
    for(const Item of OpenItems) {
      if(!Item.clientId) continue;
      if(!ByClient.has(Item.clientId)) ByClient.set(Item.clientId, []);
      ByClient.get(Item.clientId).push(Item);
    }

    const Signals = [];

    // 1. Gone quiet — default 14 days; per-client Defaults.PROACTIVE_QUIET_DAYS overrides;
    //    workspace-level PROACTIVE_QUIET_DAYS is the fallback between per-client and default.
    if(settings.goneQuiet) {
      const WorkspaceQuietDays = workspaceInfo.PROACTIVE_QUIET_DAYS != null
        ? Number(workspaceInfo.PROACTIVE_QUIET_DAYS)
        : RemindersModule.#PROACTIVE_QUIET_DAYS_DEFAULT;
      for(const [ClientId, Items] of ByClient.entries()) {
        // Per-client override takes precedence over workspace-level.
        const ClientDefaults = /** @type {{ PROACTIVE_QUIET_DAYS?: string, DeadlineConvention?: string }} */ (GetDefaults(ClientId));
        const QuietDays = ClientDefaults.PROACTIVE_QUIET_DAYS != null
          ? Number(ClientDefaults.PROACTIVE_QUIET_DAYS)
          : WorkspaceQuietDays;
        const WindowStartMs = nowMs - QuietDays * 24 * 60 * 60 * 1000;
        const AnyRecentCreation = Items.some(
          (/** @type {any} */ ArgR) => ArgR.CreatedOn instanceof Date && ArgR.CreatedOn.getTime() >= WindowStartMs
        );
        if(AnyRecentCreation) continue;
        const AnyRecentCompletion = store
          ? store.GetLastCompletionMsForClientId(ClientId, WindowStartMs) !== null
          : false;
        if(AnyRecentCompletion) continue;
        const TaskIds = Items.map((/** @type {any} */ ArgR) => ArgR.ReminderID);
        Signals.push({
          type: 'goneQuiet',
          clientId: ClientId,
          label: `*${ClientId}* has gone quiet`,
          taskIds: TaskIds,
          details: `${Items.length} open item${Items.length === 1 ? '' : 's'}, no activity in ${QuietDays}d (task IDs: ${TaskIds.slice(0, 5).join(', ')}${TaskIds.length > 5 ? ` +${TaskIds.length - 5} more` : ''})`,
        });
      }
    }

    // 2. Deadline-window collision — fires when a client has open items AND the client's
    //    DeadlineConvention next occurrence falls within the next 48 h.
    //    Keyed off the client Defaults block, not individual reminder due dates.
    if(settings.deadlineCollision) {
      const WindowEndMs = nowMs + RemindersModule.#PROACTIVE_DEADLINE_WINDOW_MS;
      for(const [ClientId, Items] of ByClient.entries()) {
        const ClientDefaults = /** @type {{ PROACTIVE_QUIET_DAYS?: string, DeadlineConvention?: string }} */ (GetDefaults(ClientId));
        const Convention = ClientDefaults.DeadlineConvention || null;
        if(!Convention) continue;
        const NextMs = RemindersModule.ParseDeadlineConventionNextMs(Convention, nowMs);
        if(NextMs === null || NextMs < nowMs || NextMs >= WindowEndMs) continue;
        const TaskIds = Items.map((/** @type {any} */ ArgR) => ArgR.ReminderID);
        Signals.push({
          type: 'deadlineCollision',
          clientId: ClientId,
          label: `*${ClientId}* deadline convention window opens within 48 h`,
          taskIds: TaskIds,
          details: `DeadlineConvention "${Convention}" next occurrence within 48 h; ${Items.length} open item${Items.length === 1 ? '' : 's'} (task IDs: ${TaskIds.slice(0, 5).join(', ')}${TaskIds.length > 5 ? ` +${TaskIds.length - 5} more` : ''})`,
        });
      }
    }

    // 3. Aging without owner
    if(settings.agingWithoutOwner) {
      const AgingDays = workspaceInfo.PROACTIVE_AGING_DAYS != null
        ? Number(workspaceInfo.PROACTIVE_AGING_DAYS)
        : RemindersModule.#PROACTIVE_AGING_DAYS_DEFAULT;
      const AgingCutoffMs = nowMs - AgingDays * 24 * 60 * 60 * 1000;
      const UnownedAging = OpenItems.filter((/** @type {any} */ ArgR) =>
        !ArgR.AssigneeID &&
        ArgR.CreatedOn instanceof Date &&
        ArgR.CreatedOn.getTime() < AgingCutoffMs
      );
      if(UnownedAging.length > 0) {
        const TaskIds = UnownedAging.map((/** @type {any} */ ArgR) => ArgR.ReminderID);
        Signals.push({
          type: 'agingWithoutOwner',
          clientId: null,
          label: `${UnownedAging.length} unowned item${UnownedAging.length === 1 ? '' : 's'} aging beyond ${AgingDays}d`,
          taskIds: TaskIds,
          details: `No assignee; oldest items: ${TaskIds.slice(0, 5).join(', ')}${TaskIds.length > 5 ? ` +${TaskIds.length - 5} more` : ''}`,
        });
      }
    }

    Signals.sort((ArgA, ArgB) => {
      const RankA = RemindersModule.#PROACTIVE_SEVERITY[ArgA.type] ?? 99;
      const RankB = RemindersModule.#PROACTIVE_SEVERITY[ArgB.type] ?? 99;
      return RankA - RankB;
    });

    return Signals;
  }

  /**
   * Pure-function test hook: render a proactive digest section string from a pre-computed signals array.
   * Returns empty string when signals is empty (noise-budget rule: render nothing when zero signals).
   * Caps at PROACTIVE_CAP; overflow reported as "and N more".
   *
   * @param {{ type: string, clientId: string|null, label: string, taskIds: string[], details: string }[]} ArgSignals
   * @returns {string}
   */
  static RenderProactiveSection(ArgSignals) {
    if(!ArgSignals || ArgSignals.length === 0) return '';
    const Cap = RemindersModule.#PROACTIVE_CAP;
    const Shown = ArgSignals.slice(0, Cap);
    const Overflow = ArgSignals.length - Shown.length;
    const Lines = ['*Proactive signals:*'];
    for(const Signal of Shown) {
      Lines.push(`• ${Signal.label} — ${Signal.details}`);
    }
    if(Overflow > 0) {
      Lines.push(`_…and ${Overflow} more signal${Overflow === 1 ? '' : 's'}_`);
    }
    return Lines.join('\n');
  }

  // ---------------------------------------------------------------------------

  /**
   * Run the daily digest once for all users with tasks.
   * @returns {Promise<void>}
   */
  async #RunDailyTaskDigestAsync(ArgForce = false) {
    // GUARD: Prevent duplicate digests on the same calendar day.
    // Bypassed when ArgForce is true (e.g. admin "run daily digest" command).
    const TodayDateString = this.#GetTodayDateString();
    if(!ArgForce && this.#LastDailyDigestDate === TodayDateString) {
      this.#SlackApp.Logger.info(`daily digest already sent today (${TodayDateString}), skipping`);
      return;
    }

    if(ArgForce)
      this.#SlackApp.Logger.info(`daily digest force-run requested, bypassing duplicate-send guard`);


    const ReminderChannelID = await this.#GetReminderChannelIdAsync('');
    if(!ReminderChannelID) {
      this.#SlackApp.Logger.error('could not determine reminder channel for daily digest');
      return;
    }

    // DND GUARD: If DND is enabled on workspace or any channels, post a status notice on the main
    // defined reminder channel in lieu of the morning reminders and suppress all digest threads.
    // Checked before snooze-guard so DND notices post even on snooze days.
    if(this.#DndSettings && this.#DndSettings.HasAnyDndActive()) {
      const IsWorkspaceDnd = this.#DndSettings.IsWorkspaceDnd();
      const DndChannelIDs = this.#DndSettings.GetDndChannelIds();

      const ScopeDescriptions = [];
      if(IsWorkspaceDnd) ScopeDescriptions.push('this workspace');
      if(DndChannelIDs.length > 0) {
        const FormattedChannels = DndChannelIDs.map(ArgID => `<#${ArgID}>`).join(', ');
        ScopeDescriptions.push(`the following channel(s): ${FormattedChannels}`);
      }

      const TurnOnCommands = [];
      if(IsWorkspaceDnd) {
        TurnOnCommands.push('`@Sleuth AI dnd workspace off`');
      }
      for(const ChannelID of DndChannelIDs) {
        if(ChannelID === ReminderChannelID) {
          TurnOnCommands.push('`@Sleuth AI dnd off`');
        } else {
          TurnOnCommands.push(`\`@Sleuth AI dnd off <#${ChannelID}>\` (or \`@Sleuth AI dnd off\` in <#${ChannelID}>)`);
        }
      }
      const TurnOnCommand = TurnOnCommands.join(' or ') || '`@Sleuth AI dnd off`';

      const DndNoticeText = `Note: AEGIS Sleuth Reminders are DND on ${ScopeDescriptions.join(' and ')}. Use ${TurnOnCommand} to turn them on.`;

      try {
        await this.#SlackApp.PostMessageTextAsync(
          ReminderChannelID,
          undefined,
          DndNoticeText,
          undefined,
          { Tag: 'daily-digest-dnd-notice' }
        );
        this.#SlackApp.Logger.info(
          `[dnd-guard] daily digest suppressed due to active DND (${ScopeDescriptions.join(', ')}); posted DND notice to ${ReminderChannelID}`
        );
      } catch(error) {
        this.#SlackApp.Logger.error(`[dnd-guard] failed to post DND status notice to ${ReminderChannelID}:`, error);
      }

      this.#LastDailyDigestDate = TodayDateString;
      await this.#SaveReminderCounterAsync();
      return;
    }

    const CurrentDayName = this.#GetCurrentDayName();
    const SnoozedToday = this.#IsSnoozedToday();

    // fast path: if today is snoozed and no reminder opts out, skip early without building user map.
    if(SnoozedToday) {
      const HasIgnoreSnoozeReminder = this.#PendingRemindersQueue.some(ArgReminder => ArgReminder.IgnoreSnooze === true);
      if(!HasIgnoreSnoozeReminder) {
        this.#SlackApp.Logger.info(
          `[snooze-guard] daily digest suppressed on ${CurrentDayName}; no IgnoreSnooze reminders available`
        );
        this.#LastDailyDigestDate = TodayDateString;
        await this.#SaveReminderCounterAsync();
        return;
      }
    }

    let RemindersByUser = this.#BuildReminderMapByUser();
    if(RemindersByUser.size === 0) {
      this.#SlackApp.Logger.info('no reminders found for daily digest');
      // Mark as sent to prevent repeated "no reminders" checks throughout the day.
      this.#LastDailyDigestDate = TodayDateString;
      await this.#SaveReminderCounterAsync(); // IMMEDIATE PERSISTENCE
      return;
    }

    if(SnoozedToday) {
      let SuppressedReminderCount = 0;
      let AllowedReminderCount = 0;
      const FilteredRemindersByUser = new Map();

      for(const [CurrentUserID, CurrentReminders] of RemindersByUser.entries()) {
        const AllowedReminders = CurrentReminders.filter(ArgReminder => {
          const Suppressed = this.#ShouldSuppressForSnooze(ArgReminder);
          if(Suppressed) SuppressedReminderCount++;
          return !Suppressed;
        });

        if(AllowedReminders.length > 0) {
          AllowedReminderCount += AllowedReminders.length;
          FilteredRemindersByUser.set(CurrentUserID, AllowedReminders);
        }
      }

      if(FilteredRemindersByUser.size === 0) {
        this.#SlackApp.Logger.info(
          `[snooze-guard] daily digest suppressed on ${CurrentDayName}; filtered ${SuppressedReminderCount} reminders (0 allowed)`
        );
        this.#LastDailyDigestDate = TodayDateString;
        await this.#SaveReminderCounterAsync();
        return;
      }

      this.#SlackApp.Logger.info(
        `[snooze-guard] daily digest filtered on ${CurrentDayName}; filtered ${SuppressedReminderCount} reminders, posting ${AllowedReminderCount}`
      );
      RemindersByUser = FilteredRemindersByUser;
    }

    const CurrentDate = DateUtils.GetCurrentDateInTimeZone(
      this.#SlackApp.WorkspaceInfo.MAIN_TIMEZONE
    );
    const DateText = this.#FormatDailyDigestDate(CurrentDate);

    for(const [CurrentUserID, CurrentReminders] of RemindersByUser.entries()) {
      await this.#PostDailyTaskThreadAsync(ReminderChannelID, CurrentUserID, CurrentReminders, DateText);
    }

    // Post proactive signals as a standalone top-level message in the digest channel so that
    // workspace-level signals (goneQuiet / deadlineCollision / agingWithoutOwner) are not
    // buried inside one arbitrary user's personal thread.  Null thread ts = top-level post.
    // No-op when zero signals or the kill switch is off.
    await this.#PostProactiveDigestSectionAsync(ReminderChannelID, null);

    // Mark digest as sent for today and persist immediately.
    this.#LastDailyDigestDate = TodayDateString;
    this.#SlackApp.Logger.info(`daily digest sent for ${TodayDateString}`);
    await this.#SaveReminderCounterAsync(); // IMMEDIATE PERSISTENCE
  }

  /**
   * Load the reminders from disk asynchronously.
   * @returns {Promise<void>}
   */
  async #LoadRemindersAsync() {
    try {
      // assume success until proven otherwise
      this.#DataLoadError = null;

      // Clear temp files stranded beside the store by an earlier hard kill. SIGKILL cannot run
      // cleanup, so without this they would accumulate for the life of the deployment.
      await SweepStaleTempsAsync(this.#ReminderFilePath, { Logger: this.#SlackApp.Logger });

      let Parsed;
      let UsedAuthoritativeSource = true;
      try {
        const Result = await ReadWithProjectionFallbackAsync({
          flagName: 'REMINDERS_READ_SOURCE',
          Logger: this.#SlackApp.Logger,
          // The gate is default-deny, so omitting this is not a soft option — it would serve the
          // authoritative store forever. A missing coverage object means the ledger was never
          // initialized, which is itself a reason not to project.
          IsCoverageCleanAsync: async () => {
            if(!this.#LedgerCoverage || !this.#EventWorkspace) return false;
            return this.#LedgerCoverage.IsCleanAsync(this.#EventWorkspace);
          },
          ReadAuthoritativeAsync: async () => {
            const RemindersJSON = await fs.readFile(this.#ReminderFilePath, 'utf8');
            // Date revival preserves the in-memory contract used by the reminder scheduler.
            return JSON.parse(RemindersJSON, (ArgKey, ArgValue) => {
              return (ArgKey === 'CreatedOn' || ArgKey === 'ShouldPostOn') ? new Date(ArgValue) : ArgValue;
            });
          },
          ReadProjectionAsync: async () => {
            if(!this.#EventStore || !this.#EventWorkspace)
              throw new Error('event ledger is not initialized');
            const Events = await this.#EventStore.readAll(this.#EventWorkspace);
            if(Events.length === 0)
              throw new Error('event ledger is empty');
            const Folded = FoldReminderReadModels(Events, { strict: true });
            return Folded.reminders.map(ArgReminder => ({
              ...ArgReminder,
              CreatedOn: ArgReminder.CreatedOn ? new Date(ArgReminder.CreatedOn) : ArgReminder.CreatedOn,
              ShouldPostOn: ArgReminder.ShouldPostOn ? new Date(ArgReminder.ShouldPostOn) : ArgReminder.ShouldPostOn,
            }));
          },
        });
        Parsed = Result.value;
        UsedAuthoritativeSource = Result.source === 'authoritative';
      } catch(parseError) {
        if(parseError && parseError.code === 'ENOENT') {
          this.#SlackApp.Logger.warn('no reminders file found, starting with an empty list.');
          this.#DataLoadError = 'file not found';
          this.#PendingRemindersQueue = [];
          this.#DataLoaded = false;
          this.#BuildReminderIndexes();
          return;
        }
        // Unparseable bytes on disk. Historically this fell through to "start with an empty list",
        // and because nothing gates saves on #DataLoaded the next ordinary save then wrote []
        // straight over the survivor data — silent, permanent loss (GH-12).
        //
        // Quarantine instead: move the bytes aside so they remain recoverable, and let the module
        // continue with an empty queue. Refusing to save at all would brick the workspace; deleting
        // would destroy the only copy. Renaming does neither.
        if(UsedAuthoritativeSource) await this.#QuarantineRemindersFileAsync(parseError);
        this.#PendingRemindersQueue = [];
        this.#DataLoaded = false;
        this.#DataLoadError = `corrupt reminders file quarantined: ${parseError.message}`;
        this.#BuildReminderIndexes();
        return;
      }

      if(Parsed !== null && !Array.isArray(Parsed)) {
        // Parsed cleanly but is not the array shape this store persists. Same reasoning as above.
        const ShapeError = new Error(`reminders file contained ${typeof Parsed}, expected an array`);
        if(UsedAuthoritativeSource) await this.#QuarantineRemindersFileAsync(ShapeError);
        this.#PendingRemindersQueue = [];
        this.#DataLoaded = false;
        this.#DataLoadError = `corrupt reminders file quarantined: ${ShapeError.message}`;
        this.#BuildReminderIndexes();
        return;
      }

      if(Array.isArray(Parsed) && Parsed.length > 0) {
        // backwards compatibility: self-update reminders missing AssigneeID or OriginalChannelName
        let UpdatedCount = 0;
        for(const reminder of Parsed) {
          let Updated = false;
          
          // Backfill assignment from legacy reminder text only when neither persisted assignment
          // field is present. Current AssigneeIDs records are authoritative and are normalized below.
          if(!reminder.AssigneeID && !Array.isArray(reminder.AssigneeIDs)
            && reminder.ReminderMessageText && reminder.OriginalSenderID) {
            const ExtractedAssigneeIDs = this.#ExtractAssigneeIDsFromReminderText(reminder.ReminderMessageText);
            if(ExtractedAssigneeIDs.length > 0) {
              reminder.AssigneeIDs = ExtractedAssigneeIDs;
              reminder.AssigneeID = ExtractedAssigneeIDs[0];
            }
            Updated = true;
          }

          // Additive disk-format migration: legacy AssigneeID-only records become a one-element
          // authoritative array; when both values exist, the valid ordered array wins and repairs
          // the compatibility mirror. The ordinary save chain persists only actual changes.
          if(this.#NormalizeReminderAssignees(reminder)) Updated = true;
          
          // Update missing OriginalChannelName (try to get it if we have access)
          if(!reminder.OriginalChannelName && reminder.OriginalChannelID) {
            const ChannelName = await this.#SlackApp.GetChannelNameAsync(reminder.OriginalChannelID);
            if(ChannelName) {
              reminder.OriginalChannelName = ChannelName;
              Updated = true;
            }
          }
          
          // FSM backfill: legacy reminders created before the State field was introduced will not have it.
          // Default to 'scheduled' since persisted reminders are always waiting for their next check cycle.
          if(!reminder.State) {
            reminder.State = RemindersModule.ReminderState.Scheduled; // FSM-BACKFILL-OK
            Updated = true;
          }

          // FSM backfill: promote legacy 'due' state to 'overdue'. 'due' was a transient in-loop marker
          // that was occasionally flushed to disk if the app shut down mid-cycle. 'overdue' is the
          // canonical persistent state as of v1.4.58.
          if(reminder.State === RemindersModule.ReminderState.Due) {
            reminder.State = RemindersModule.ReminderState.Overdue; // FSM-BACKFILL-OK
            Updated = true;
          }

          // GitHubUrls backfill: reminders created before Phase 1 of P3 (github-sync) lack the field.
          // Extract from ReminderMessageText so existing reminders benefit from auto-completion.
          if(!Array.isArray(reminder.GitHubUrls) && reminder.ReminderMessageText) {
            reminder.GitHubUrls = this.#ExtractGitHubUrls(reminder.ReminderMessageText);
            Updated = true;
          }

          // Phase A (identity stamping): resolve clientId/projectId at read time for historical
          // reminders that were created before stamping was introduced. Only resolves when the
          // field is truly absent (undefined); a stored null means "no client matched at creation"
          // and is kept as-is to avoid re-checking every load.
          if(reminder.clientId === undefined) {
            const { ClientID, ProjectID } = ResolveClientIdentity(reminder);
            reminder.clientId = ClientID;
            reminder.projectId = ProjectID;
            Updated = true;
          }

          if(Updated) UpdatedCount++;
        }

        this.#PendingRemindersQueue = Parsed;
        this.#DataLoaded = true;
        this.#DataLoadError = null;
        this.#SlackApp.Logger.info('loaded', this.#PendingRemindersQueue.length, 'reminders from file.');

        if(UpdatedCount > 0) {
          this.#SlackApp.Logger.info(`self-updated ${UpdatedCount} reminders with normalized assignees, legacy fields, State (due→overdue), or GitHubUrls`);
          // save the updated reminders back to disk
          await this.#SaveRemindersAsync();
        }
      } else {
        this.#PendingRemindersQueue = [];
        this.#DataLoaded = false;
        this.#DataLoadError = 'empty or invalid data';
        this.#SlackApp.Logger.warn('reminders file is empty or invalid, starting with empty list.');
      }

      this.#BuildReminderIndexes();
    } catch(error) {
      if(error.code === 'ENOENT') {
        this.#SlackApp.Logger.warn('no reminders file found, starting with an empty list.');
        this.#DataLoadError = 'file not found';
      } else {
        this.#SlackApp.Logger.warn('failed to read reminders file:', error);
        this.#DataLoadError = error.message;
      }
      this.#PendingRemindersQueue = [];
      this.#DataLoaded = false;
      this.#BuildReminderIndexes();
    }
  }

  /**
   * Wait for every save queued so far to reach disk.
   *
   * A durable write is roughly eight syscalls (open, write, fsync, close, rename, then the parent
   * directory) where the old `fs.writeFile` was one, so "the save has probably landed by now" is no
   * longer a safe assumption for any caller that needs to observe the file. Mirrors
   * `CompletionStore.FlushAsync`, which exists for the same reason.
   *
   * Used on shutdown so a save queued just before a restart is not dropped, and by tests that
   * assert on persisted state.
   * @returns {Promise<void>}
   */
  async FlushRemindersAsync() {
    await this.#SaveChain.catch(() => {});
  }

  /**
   * Move a corrupt reminders file aside so its bytes stay recoverable.
   *
   * Deliberately NOT called for a missing file: ENOENT is the ordinary first-run case, and a fresh
   * install must still be able to save. Only bytes that exist but cannot be trusted are quarantined.
   *
   * Never throws. If the rename fails the caller still continues with an empty queue — but the
   * error is logged loudly, because in that case the next save WILL overwrite the corrupt file and
   * the original bytes are genuinely lost.
   * @param {Error} ArgCause Parse or shape error that triggered the quarantine.
   * @returns {Promise<string|null>} Quarantine path, or null when the rename failed.
   */
  async #QuarantineRemindersFileAsync(ArgCause) {
    const Stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const QuarantinePath = `${this.#ReminderFilePath}.corrupt-${Stamp}`;
    try {
      await fs.rename(this.#ReminderFilePath, QuarantinePath);
      this.#SlackApp.Logger.error(
        `reminders file was unreadable (${ArgCause.message}) and has been quarantined to ${QuarantinePath}. ` +
        'Starting with an empty queue; the original bytes are preserved for recovery.'
      );
      return QuarantinePath;
    } catch(renameError) {
      this.#SlackApp.Logger.error(
        `reminders file was unreadable (${ArgCause.message}) and could NOT be quarantined:`, renameError,
        '— the next save will overwrite it and the original bytes will be lost.'
      );
      return null;
    }
  }

  /**
   * Save the reminders to disk asynchronously.
   *
   * Queues the save behind any in-flight one (#SaveChain) so concurrent callers cannot lose an
   * update. Both the snapshot and the write happen inside the chain: snapshotting outside it would
   * reintroduce the very race the chain exists to close, since a caller could serialize the queue,
   * wait its turn, and then persist a view of the world that a save in between has already
   * superseded.
   *
   * Callers keep the existing contract — the returned promise rejects on write failure — so the
   * awaiting call sites still surface errors exactly as before.
   * @returns {Promise<void>}
   */
  #SaveRemindersAsync() {
    this.#SaveChain = this.#SaveChain
      .catch(() => {})            // a failed save must not poison later ones
      .then(() => this.#PersistRemindersAsync());
    return this.#SaveChain;
  }

  /**
   * Serialize and durably persist the reminder queue. Only ever called from inside #SaveChain.
   * @returns {Promise<void>}
   */
  async #PersistRemindersAsync() {
    try {
      if(!this.#ReminderFilePath) {
        this.#SlackApp.Logger.warn("skipping reminder save because reminder file path is not initialized.");
        return;
      }

      // convert the reminders queue to a JSON string.
      const RemindersJSON = JSON.stringify(this.#PendingRemindersQueue, null, 2);

      // Crash-atomic write (GH-12): temp -> fsync -> rename -> fsync dir. A hard kill mid-write can
      // no longer truncate this file, which previously degraded to an empty queue on the next boot
      // and was then made permanent by the next ordinary save.
      await WriteFileDurableAsync(this.#ReminderFilePath, RemindersJSON, { Logger: this.#SlackApp.Logger });
      this.#SlackApp.Logger.info("saved", this.#PendingRemindersQueue.length, "reminders to file.");
    } catch(error) {
      // TODO: should we just log the error without rethrowing since reminders are saved frequently?
      this.#SlackApp.Logger.error("failed to save reminders file:", error);
      throw error;
    }
  }

  /**
   * Append one false-positive training example to the workspace JSONL file.
   *
   * Appending confines any torn write to the final record instead of damaging earlier entries, and
   * the fsync (GH-12) means an acknowledged example is on disk before this resolves. Both matter
   * here: an example is unreconstructable user feedback (someone explicitly trashed a reminder),
   * and `#RunWeeklyTrashedExamplesReportAsync` advances a durable cursor past it — so a lost or
   * torn line is skipped forever rather than retried. The ~5.7 ms fsync is irrelevant at this
   * call rate (a handful of trash reactions per day).
   * @param {Object} ArgExample Structured example object from RemindersReactionHandler.
   * @returns {Promise<void>}
   */
  async #SaveTrashedExampleAsync(ArgExample) {
    if(!this.#TrashedExamplesFilePath) return;
    try {
      await AppendFileDurableAsync(this.#TrashedExamplesFilePath, JSON.stringify(ArgExample) + '\n');
    } catch(error) {
      this.#SlackApp.Logger.warn('trashed-example: failed to append to examples file (non-fatal):', error);
    }
  }

  /**
   * Advance a reminder's due date to the next day that is not a snooze day (workspace timezone).
   * Mutates ArgShouldPostOn in place. Used when today is a snooze day so reminders skip to the next posting day
   * (e.g. Saturday -> Monday when SNOOZE_DAYS is Saturday and Sunday).
   * @param {Date} ArgShouldPostOn Reminder due date (localized to workspace timezone).
   */
  #AdvanceToNextNonSnoozeDay(ArgShouldPostOn) {
    if(this.#SnoozeDays.size === 0) {
      ArgShouldPostOn.setUTCDate(ArgShouldPostOn.getUTCDate() + 1);
      return;
    }
    const DayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    for(let i = 0; i < 7; i++) {
      ArgShouldPostOn.setUTCDate(ArgShouldPostOn.getUTCDate() + 1);
      const Localized = DateUtils.GetLocalizedUtcDate(
        this.#SlackApp.WorkspaceInfo.MAIN_TIMEZONE,
        ArgShouldPostOn
      );
      const DayName = DayNames[Localized.getUTCDay()];
      if(!this.#SnoozeDays.has(DayName)) return;
    }
  }

  /**
   * Get current day name in workspace timezone.
   * @returns {string}
   */
  #GetCurrentDayName() {
    const CurrentDate = DateUtils.GetCurrentDateInTimeZone(
      this.#SlackApp.WorkspaceInfo.MAIN_TIMEZONE
    );

    // NOTE: CurrentDate's UTC values already represent local workspace time.
    // Do NOT apply timezone conversion again here.
    const DayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    return DayNames[CurrentDate.getUTCDay()];
  }

  /**
   * Determine whether any destination for an overdue reminder is suppressed by DND.
   * If any required destination is in DND, the entire reminder is held so it is not
   * partially delivered and rescheduled before all destinations can receive it.
   * DND suppression is unconditional — it cannot be bypassed by force mode.
   * @param {ReminderInfo} ArgReminder Reminder being evaluated.
   * @returns {boolean}
   */
  #ShouldSuppressReminderForDnd(ArgReminder) {
    if(!this.#DndSettings) return false;
    if(this.#DndSettings.IsWorkspaceDnd()) return true;

    if(this.#DndSettings.IsChannelDnd(ArgReminder.TargetChannelID)) return true;

    const HasSeparateOrigin = ArgReminder.OriginalChannelID && ArgReminder.OriginalChannelID !== ArgReminder.TargetChannelID;
    if(HasSeparateOrigin && this.#DndSettings.IsChannelDnd(ArgReminder.OriginalChannelID)) return true;

    return false;
  }

  /**
   * Determine whether today is a configured snooze day.
   * @returns {boolean}
   */
  #IsSnoozedToday() {
    if(this.#SnoozeDays.size === 0) return false;
    return this.#SnoozeDays.has(this.#GetCurrentDayName());
  }

  /**
   * Determine whether a reminder should be suppressed by snooze policy.
   * @param {ReminderInfo} ArgReminder Reminder being evaluated.
   * @param {boolean} [ArgForceOverride] Ignore snooze rules when true.
   * @returns {boolean}
   */
  #ShouldSuppressForSnooze(ArgReminder, ArgForceOverride = false) {
    if(ArgForceOverride) return false;
    return this.#IsSnoozedToday() && ArgReminder.IgnoreSnooze !== true;
  }

  /**
   * Check for pending reminders that are due and post them to Slack.
   *
   * Runs two sequential passes every cycle:
   *   Pass 1 (Mark): scheduled/failed reminders past their due time → overdue. No Slack I/O.
   *   Pass 2 (Post): overdue reminders meeting the auto-post threshold → posting.
   *     Reminders overdue by more than 24h accumulate in 'overdue' for display in "show my
   *     reminders" past-due buckets without flooding Slack on app restart.
   * @returns {Promise<void>}
   */
  async #CheckRemindersAsync(ArgForceProcessAll = false) {
    // get the current date and time used to check for reminders that need to be posted.
    const CurrentDateTime = new Date();

    // determine if reminders should be skipped today.
    const CurrentDayName = this.#GetCurrentDayName();
    const SnoozedToday = this.#IsSnoozedToday();
    this.#SlackApp.Logger.info(`[snooze-check] today=${CurrentDayName} snoozed=${SnoozedToday}`);

    // ── PASS 1: MARK ─────────────────────────────────────────────────────────────────────────────
    // Transition scheduled/failed reminders that are past-due to 'overdue'. No Slack I/O in this pass.
    // Retry-eligible reminder IDs (those transitioning from 'failed') are tracked so the post pass
    // always includes them regardless of the auto-post age threshold.
    const RetryEligibleIDs = /** @type {Set<string>} */(new Set());
    let MarkPassChanged = false;

    for(const Reminder of this.#PendingRemindersQueue) {
      const IsDue = ArgForceProcessAll || CurrentDateTime >= Reminder.ShouldPostOn;

      if(Reminder.State === RemindersModule.ReminderState.Failed && IsDue) {
        RetryEligibleIDs.add(Reminder.ReminderID);
        this.#TransitionReminderState(Reminder, RemindersModule.ReminderState.Overdue, 'retry');
        MarkPassChanged = true;
      } else if(Reminder.State === RemindersModule.ReminderState.Scheduled && IsDue) {
        this.#TransitionReminderState(
          Reminder,
          RemindersModule.ReminderState.Overdue,
          ArgForceProcessAll ? 'force-process-all' : 'time-reached'
        );
        MarkPassChanged = true;
      }
    }

    // ── PASS 2: POST ─────────────────────────────────────────────────────────────────────────────
    // Collect overdue reminders that meet the posting criteria.
    // Auto-post threshold: 24 hours. Reminders overdue by more than 24h accumulate in 'overdue'
    // (visible in "show my reminders" past-due buckets) without flooding Slack on restart.
    const AutoPostThresholdMs = 24 * 60 * 60 * 1000; // 24 hours in milliseconds.
    let StateOrDataChanged = MarkPassChanged;

    const RemindersToPost = this.#PendingRemindersQueue.filter(ArgReminder => {
      if(ArgReminder.State !== RemindersModule.ReminderState.Overdue) return false;
      const OverdueByMs = CurrentDateTime.getTime() - ArgReminder.ShouldPostOn.getTime();
      const IsWithinThreshold = OverdueByMs <= AutoPostThresholdMs;

      if(this.#ShouldSuppressReminderForDnd(ArgReminder)) {
        if(!ArgReminder.DndHeld) {
          ArgReminder.DndHeld = true;
          StateOrDataChanged = true;
        }
        return false;
      }
      if(RetryEligibleIDs.has(ArgReminder.ReminderID)) return true; // retry-eligible: always post.
      if(ArgForceProcessAll) return true;                            // force mode: bypass age threshold.
      if(ArgReminder.DndHeld) return true;                           // held by DND: eligible for delivery once DND cleared.
      return IsWithinThreshold;
    });

    // exit early if nothing to post (persist mark-pass or DND-held state changes if any occurred).
    if(RemindersToPost.length === 0) {
      if(StateOrDataChanged) await this.#SaveRemindersAsync();
      return;
    }

    // reset the reminder counter every day.
    {
      // TODO: this is hardcoded to 15:00 UTC == 8:00 AM PST. It needs to respect the configured time zone.
      // compute the date and time when the counter should be reset today.
      const TargetCounterResetDate = new Date();
      TargetCounterResetDate.setUTCHours(15, 0, 0, 0);

      // determine if the last reset was yesterday.
      const MillisecsSinceLastReset = CurrentDateTime.getTime() - this.#ReminderCounterLastReset.getTime();
      const LastResetWasYesterday = MillisecsSinceLastReset >= (24 * 60 * 60 * 1000); // 24 hours in milliseconds.

      // determine if we should reset the counter using the following conditions:
      // - the current date and time is ON OR AFTER the reset date (i.e. it is time to reset the counter).
      // - the last reset was yesterday (this avoids resetting the counter multiple times in the same day).
      // if both conditions are met, reset the counter to 1 and update the last reset date. NOTE: we don't
      // use the current date and time as the last reset date since it may be much later in the day if the
      // app was restarted later in the day; using such a delayed reset date would cause the counter to
      // reset at the wrong time the next day.
      if(CurrentDateTime >= TargetCounterResetDate && LastResetWasYesterday) {
        this.#ReminderCounter = 1;
        this.#ReminderCounterLastReset = TargetCounterResetDate;
        this.#SlackApp.Logger.info("reset reminder counter to 1. Next reset date:", this.#ReminderCounterLastReset);
      }
    }

    // track reminders that failed to post due to bot not being a channel member. NOTE: we saw this happen
    // when the bot was removed from a channel while one or more reminders were pending; without deleting the
    // reminders, the bot would keep trying to post them in the channel and failing indefinitely.
    const RemindersToDeleteByID = /** @type {Set<string>} */(new Set());

    // post the reminders and update the queue.
    // FSM: every reminder entering this loop must exit with a transition. The expected paths are:
    //   snoozed today  →  overdue → snoozed → scheduled (continue)
    //   post success   →  overdue → posting → posted → rescheduled → scheduled
    //   post failure   →  overdue → posting → failed (will retry next cycle)
    //   bot not member →  overdue → posting → dead-letter (terminal, deleted)
    // If you add a new exit path from this loop, add a corresponding #TransitionReminderState call.
    for(const ReminderToPost of RemindersToPost) {
      // RemindersToPost is a snapshot and the loop awaits Slack between entries, so a later entry can
      // be edited (rescheduled to the future via the Web API, GH-290) after it was selected. Claim
      // only entries that are still overdue; this check and the →posting transition below run
      // synchronously, so once an entry is claimed an edit sees `posting` and is refused.
      if(ReminderToPost.State !== RemindersModule.ReminderState.Overdue) continue;
      if(this.#ShouldSuppressForSnooze(ReminderToPost, ArgForceProcessAll)) {
        this.#TransitionReminderState(ReminderToPost, RemindersModule.ReminderState.Snoozed, 'snooze-day');
        this.#AdvanceToNextNonSnoozeDay(ReminderToPost.ShouldPostOn);
        this.#TransitionReminderState(ReminderToPost, RemindersModule.ReminderState.Scheduled, 'snooze-advanced');
        this.#SlackApp.Logger.info(
          `[snooze-guard] reminder ${ReminderToPost.ReminderID} snoozed on ${CurrentDayName} to ${ReminderToPost.ShouldPostOn}`
        );
        continue;
      }
      this.#TransitionReminderState(ReminderToPost, RemindersModule.ReminderState.Posting, 'overdue-for-posting');

      // we need a counter to track the number of times the reminder was posted successfully in different channels. This
      // will ultimately help us mark the reminder as posted successfully; it is necessary because the logic that posts
      // the reminder in different channels may fail in one channel but succeed in another.
      let ReminderPostedCounter = 0;

      // save these for easier access when writing logs below.
      const ReminderID = ReminderToPost.ReminderID;
      const TargetChannelID = ReminderToPost.TargetChannelID;
      const OriginalChannelID = ReminderToPost.OriginalChannelID;

      // Build the compact text using the shared helper function.
      // IncludeAllKeyTasks: a trigger group is ONE record that can hold N tasks (see the "Key task(s):"
      // reduce above), and the schedule-time confirmation promises all N. Delivery used to render only
      // the first bullet, so tasks 2..N were confirmed and then never fired — the user's only signal
      // that work was queued disagreed with the work that arrived. Delivery is the one surface that
      // must be complete; the list surfaces stay one-line-per-reminder.
      const CompactText = await BuildCompactTextForReminder(
        this.#SlackApp,
        ReminderToPost,
        GetAlphabeticalLabel(this.#ReminderCounter),
        undefined,
        { IncludeAllKeyTasks: true }
      );

      // Create metadata for the reminder message. NOTE: we use an array of reminder IDs even though we are only posting
      // one reminder at a time. This is done for consistency with the feedback message which uses metadata with multiple
      // reminder IDs and allows us to use the same code for deleting reminders that are either completed or canceled.
      const MessageMetadata = /** @type {import('./slack-app').MessageMetadata} */({
        event_type: 'sleuth-ai-reminder-ids',
        event_payload: {
          ReminderIDs: JSON.stringify([ReminderToPost.ReminderID])
        }
      });

      // determine if the original channel is a test channel (i.e. contains the word "test" in the name). To reduce noise
      // if a message is posted in a test channel, we do not post reminders for it in the target channel later below.
      let OriginalChannelIsTest = false;
      {
        // get the channel name for the original channel.
        const OriginalChannelName = await this.#SlackApp.GetChannelNameAsync(OriginalChannelID);

        // check if the channel name contains the word "test". If the channel name could not be retrieved, we assume
        // it is NOT a test channel and the reminder will be posted in the target channel like normal.
        OriginalChannelIsTest = OriginalChannelName && OriginalChannelName.toLowerCase().includes("test");

        // if the original channel is a test channel, log a message to indicate that the reminder will not be posted
        // in the target channel to avoid duplicate messages in the test channel.
        if(OriginalChannelIsTest)
          this.#SlackApp.Logger.info(`test reminder ${ReminderID} will NOT be posted in target channel.`);
      }

      // if the original channel is not a test channel (or does not exist, which may be the case for very old reminders
      // where the original channel was not stored) and not in DND, post the reminder in the target channel as usual.
      const TargetChannelIsDnd = Boolean(this.#DndSettings?.IsDndActiveForChannel(TargetChannelID));
      if(!OriginalChannelIsTest && !TargetChannelIsDnd) {
        try {
          // post the compact reminder message to the target channel.
          await this.#SlackApp.PostMessageTextAsync(
            TargetChannelID,
            undefined,
            CompactText,
            MessageMetadata,
            { Tag: 'reminder-delivery-target' }
          );

          // update the reminder status.
          ReminderPostedCounter++;
          this.#SlackApp.Logger.info(`posted reminder ${ReminderID} in target channel ${TargetChannelID}`);
        } catch {
          // log the error message to indicate that the reminder could not be posted in the target channel.
          this.#SlackApp.Logger.error(`failed to post reminder ${ReminderID} in target channel ${TargetChannelID}`);

          // mark the reminder for deletion if posting failed due to the bot not being a member of the target channel.
          if(await this.#SlackApp.IsChannelMemberAsync(TargetChannelID) === false) {
            this.#SlackApp.Logger.info(
              `bot is not a member of target channel ${TargetChannelID}, marking reminder ${ReminderID} for deletion`
            );
            RemindersToDeleteByID.add(ReminderID);
          }
        }
      }

      // post the reminder message to the original channel if different from the target channel and not in DND.
      const OriginalChannelIsDnd = Boolean(this.#DndSettings?.IsDndActiveForChannel(OriginalChannelID));
      if(OriginalChannelID !== TargetChannelID && !OriginalChannelIsDnd) {
        try {
          // post the compact reminder message to the original channel.
          await this.#SlackApp.PostMessageTextAsync(
            OriginalChannelID,
            undefined,
            CompactText,
            MessageMetadata,
            { Tag: 'reminder-delivery-origin' }
          );

          // update the reminder status.
          ReminderPostedCounter++;
          this.#SlackApp.Logger.info(`posted reminder ${ReminderID} in original channel ${OriginalChannelID}`);
        } catch {
          // log the error message to indicate that the reminder could not be posted in the original channel.
          this.#SlackApp.Logger.error(`failed to post reminder ${ReminderID} in original channel ${OriginalChannelID}`);

          // mark the reminder for deletion if posting failed due to the bot not being a member of the original channel.
          if(await this.#SlackApp.IsChannelMemberAsync(OriginalChannelID) === false) {
            this.#SlackApp.Logger.info(
              `bot is not a member of original channel ${OriginalChannelID}, marking reminder ${ReminderID} for deletion`
            );
            RemindersToDeleteByID.add(ReminderID);
          }
        }
      }

      // if reminder was posted successfully in at least one channel and isn't marked for deletion, then reschedule it
      // for the next day. NOTE: if the bot was not a member of one of the channels, we don't want to reschedule the
      // reminder since attempting to post it again will fail for that channel and end up polluting the logs with errors.
      if(ReminderPostedCounter > 0 && !RemindersToDeleteByID.has(ReminderID)) {
        this.#TransitionReminderState(ReminderToPost, RemindersModule.ReminderState.Posted, 'posted-to-channel');

        if(this.#ListsModule && this.#ListsModule.IsListsAvailable) {
          try {
            await this.#ListsModule.MarkReminderPostedAsync(ReminderID);
          } catch(error) {
            this.#SlackApp.Logger.warn(`failed to update Slack List status for posted reminder ${ReminderID}: ${error.message}`);
          }
        }

        // increment reminder counter. This is only done if the reminder was posted successfully in at least
        // one channel to avoid incrementing the counter for failed reminders.
        this.#ReminderCounter++;

        // push the due date out to tomorrow (relative to now), preserving the original posting time (HH:MM).
        // advancing by just +1 day from the stored date caused a cascade loop: if the reminder was many days
        // overdue, each 30-second check cycle would fire it again (new date still in the past) until every
        // missed day had been cycled through, flooding Slack with duplicate posts.
        // by jumping directly to tomorrow we guarantee the rescheduled date is always in the future regardless
        // of how stale the original due date was.
        const NextPostDate = new Date();
        NextPostDate.setUTCDate(NextPostDate.getUTCDate() + 1);
        NextPostDate.setUTCHours(
          ReminderToPost.ShouldPostOn.getUTCHours(),
          ReminderToPost.ShouldPostOn.getUTCMinutes(),
          0, 0
        );
        ReminderToPost.ShouldPostOn = NextPostDate;
        ReminderToPost.IgnoreSnooze = false;
        ReminderToPost.DndHeld = false;
        this.#TransitionReminderState(ReminderToPost, RemindersModule.ReminderState.Rescheduled, 'next-day');
        this.#TransitionReminderState(ReminderToPost, RemindersModule.ReminderState.Scheduled, 'waiting-next-cycle');

        // indicate that the reminder was rescheduled (helpful for debugging without having to wait for the next day).
        this.#SlackApp.Logger.info(`rescheduled reminder ${ReminderID} for ${ReminderToPost.ShouldPostOn}`);
      } else if(ReminderPostedCounter === 0 && !RemindersToDeleteByID.has(ReminderID)) {
        // both channel posts failed but the bot is still a member — mark as failed so persisted state
        // isn't stuck at 'posting'. The reminder will be retried on the next check cycle.
        this.#TransitionReminderState(ReminderToPost, RemindersModule.ReminderState.Failed, 'all-posts-failed-will-retry');
      }
    }

    // delete reminders targeting channels where the bot is not a member. NOTE: the call to #DeleteRemindersAsync()
    // below will also save the updated reminders to disk which is why we only call #SaveRemindersAsync() if there are
    // no reminders to delete; without this check, we would end up saving the reminders to disk twice which is harmless
    // but inefficient.
    if(RemindersToDeleteByID.size > 0) {
      for(const ReminderID of RemindersToDeleteByID) {
        const ReminderToDelete = this.#PendingRemindersQueue.find(ArgReminder => ArgReminder.ReminderID === ReminderID);
        if(ReminderToDelete)
          this.#TransitionReminderState(ReminderToDelete, RemindersModule.ReminderState.DeadLetter, 'terminal: bot-not-channel-member');
      }

      this.#SlackApp.Logger.info(
        `deleting ${RemindersToDeleteByID.size} reminders due to bot not being channel member`
      );
      await this.#DeleteRemindersAsync([...RemindersToDeleteByID], 'dead-letter');
    } else {
      // save the updated reminders to disk.
      await this.#SaveRemindersAsync();
    }
  }

  /**
   * Persist a new reminder into the in-memory queue and all lookup indexes — the FSM write gate.
   *
   * Do not call this method directly with a manually-constructed object. All callers must build
   * ArgReminderInfo through #MakeScheduledReminder(), which enforces the FSM entry invariants
   * (State=Scheduled, IgnoreSnooze=false, fresh ReminderID/CreatedOn). After creation, state
   * changes must go through #TransitionReminderState() — never by assigning reminder.State
   * directly.
   *
   * Approved callers:
   *   #TryScheduleRemindersAsync — AI-driven auto-scheduling and manual/forced scheduling
   *   CreateReminderFromListRowAsync — list-sync path (skips AI, uses authored row data)
   *
   * @param {ReminderInfo} ArgReminderInfo Reminder to queue.
   * @param {{ SkipListSync?: boolean }} [ArgOptions] When SkipListSync is true, the reminder is
   *   not fanned out to Slack Lists here — used when the reminder originated from a list row,
   *   so the caller can adopt the existing row instead of creating a duplicate.
   */
  async #QueueReminderAsync(ArgReminderInfo, ArgOptions = {}) {
    this.#NormalizeReminderAssignees(ArgReminderInfo);

    // add the reminder to the queue.
    this.#PendingRemindersQueue.push(ArgReminderInfo);

    // update sender index with the new reminder.
    const SenderList = this.#RemindersBySender.get(ArgReminderInfo.OriginalSenderID) ?? [];
    SenderList.push(ArgReminderInfo);
    this.#RemindersBySender.set(ArgReminderInfo.OriginalSenderID, SenderList);

    // Index the one shared record once for every assignee. The normalized helper excludes bot IDs
    // and preserves the sender fallback for malformed legacy records.
    for(const AssigneeID of RemindersModule.GetAssigneeIDs(ArgReminderInfo, this.#SlackApp.BotUserID)) {
      const AssigneeList = this.#RemindersByAssignee.get(AssigneeID) ?? [];
      AssigneeList.push(ArgReminderInfo);
      this.#RemindersByAssignee.set(AssigneeID, AssigneeList);
    }

    // save the updated reminders to disk.
    await this.#SaveRemindersAsync();

    // add reminder to Slack List if available (unless the caller is adopting an existing row).
    if(!ArgOptions.SkipListSync && this.#ListsModule && this.#ListsModule.IsListsAvailable) {
      const ListsSaved = await this.#ListsModule.AddReminderToListAsync(ArgReminderInfo);
      // bot creates must remain retryable if a required List row was refused.
      if(/** @type {any} */ (ArgReminderInfo).ApiCreateKey && !ListsSaved)
        throw new Error('API create List sync failed; retry.');
    }

    // log the reminder details.
    this.#SlackApp.Logger.info(
      `queued reminder ${ArgReminderInfo.ReminderID} for ${ArgReminderInfo.ShouldPostOn.toUTCString()}`
    );
  }

  /**
   * Delete reminders from queue by ID and fan the lifecycle change out to Slack Lists.
   * @param {string[]} ArgReminderIDs Array of reminder IDs to delete.
   * @param {'completed'|'canceled'|'dead-letter'|string} [ArgReason] Why the reminders are
   *   being removed. 'completed' keeps the per-user list row as a history record; any other
   *   reason deletes the row.
   * @returns {Promise<void>}
   */
  async #DeleteRemindersAsync(ArgReminderIDs, ArgReason = 'canceled') {
    // convert reminder IDs array to a Set for faster lookups.
    const ReminderIDSet = new Set(ArgReminderIDs);

    // P3 schema v2: this is the ONE choke point through which a reminder leaves the queue, so
    // emitting here covers every caller — including the wastebasket reaction and the dead-letter
    // sweep, which reach this without any preceding terminal transition. Emitted BEFORE the filter,
    // while the reminders are still in hand.
    //
    // Real-data parity (neochrome, 2026-08-08) found 11 reminders folding to a live `scheduled`
    // state that the JSON store had already dropped. Under a read flag those would have come back
    // and resumed posting to Slack. A terminal transition is NOT a substitute: several paths here
    // never make one.
    for(const RemovedReminder of this.#PendingRemindersQueue) {
      if(!ReminderIDSet.has(RemovedReminder.ReminderID)) continue;
      this.#EmitLifecycleEvent('ReminderRemoved', RemovedReminder, { reason: ArgReason || 'removed' });
    }

    // keep only the reminders that are NOT in the set of reminder IDs to delete.
    this.#PendingRemindersQueue = this.#PendingRemindersQueue.filter(
      ArgReminder => !ReminderIDSet.has(ArgReminder.ReminderID)
    );

    // rebuild indexes to reflect the deleted reminders.
    this.#BuildReminderIndexes();

    // save the updated reminders to disk.
    await this.#SaveRemindersAsync();

    // fan the lifecycle change out to Slack Lists if available.
    if(this.#ListsModule && this.#ListsModule.IsListsAvailable) {
      for(const ReminderID of ArgReminderIDs) {
        if(ArgReason === 'completed') {
          await this.#ListsModule.HandleReminderCompletedAsync(ReminderID);
        } else {
          await this.#ListsModule.HandleReminderRemovedAsync(ReminderID, ArgReason);
        }
      }
    }
  }

  /**
   * Build in-memory indexes for quick reminder lookups.
   */
  #BuildReminderIndexes() {
    // reset both indexes and repopulate from queue.
    this.#RemindersBySender = new Map();
    this.#RemindersByAssignee = new Map();

    for (const reminder of this.#PendingRemindersQueue) {
      const SenderList = this.#RemindersBySender.get(reminder.OriginalSenderID) ?? [];
      SenderList.push(reminder);
      this.#RemindersBySender.set(reminder.OriginalSenderID, SenderList);

      for(const AssigneeID of RemindersModule.GetAssigneeIDs(reminder, this.#SlackApp.BotUserID)) {
        const AssigneeList = this.#RemindersByAssignee.get(AssigneeID) ?? [];
        AssigneeList.push(reminder);
        this.#RemindersByAssignee.set(AssigneeID, AssigneeList);
      }
    }
  }


  /**
   * Save the reminder counter state to disk asynchronously.
   * Persists ReminderCounter, ReminderCounterLastReset, and LastDailyDigestDate.
   * Called immediately after operations to ensure durability.
   * @returns {Promise<void>}
   */
  async #SaveReminderCounterAsync() {
    try {
      if(!this.#ReminderCounterFilePath || !this.#ReminderCounterLastReset) {
        this.#SlackApp.Logger.warn("skipping reminder counter save because counter state is not initialized.");
        return;
      }

      const ReminderCounterData = JSON.stringify({
        ReminderCounter: this.#ReminderCounter,
        ReminderCounterLastReset: this.#ReminderCounterLastReset.toISOString(),
        LastDailyDigestDate: this.#LastDailyDigestDate,
      });

      // Crash-atomic (GH-12): a truncated counter file would fail to parse on the next boot and
      // reset the daily-digest cursor, re-sending a digest that already went out.
      await WriteFileDurableAsync(this.#ReminderCounterFilePath, ReminderCounterData, { Logger: this.#SlackApp.Logger });
      this.#SlackApp.Logger.info("saved reminder counter to file:", this.#ReminderCounterFilePath);
    } catch(error) {
      this.#SlackApp.Logger.error("failed to save reminder counter to file:", error);
      // Don't throw - allow operation to continue even if save fails
    }
  }



}

// export the class.
module.exports = RemindersModule;
