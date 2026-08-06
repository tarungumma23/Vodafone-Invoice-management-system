/**
 * Lifecycle state machines for the I&B domain (spec section 7).
 * Pure functions — no I/O. The API layer enforces persona/permission
 * checks and persists transitions; this package is the single source
 * of truth for which transitions exist and what they require.
 */

export interface TransitionCheck {
  ok: boolean;
  reason?: string;
}

const check = (ok: boolean, reason?: string): TransitionCheck =>
  ok ? { ok: true } : { ok: false, reason };

/* ------------------------------------------------------------------ */
/* Exceptions                                                          */
/* ------------------------------------------------------------------ */

export const EXCEPTION_TRANSITIONS: Record<string, string[]> = {
  NEW: ["ASSIGNED", "IN_PROGRESS", "FALSE_POSITIVE", "ESCALATED"],
  ASSIGNED: ["IN_PROGRESS", "PENDING_INFO", "FALSE_POSITIVE", "ESCALATED"],
  IN_PROGRESS: [
    "PENDING_INFO",
    "PENDING_APPROVAL",
    "IN_DISPUTE",
    "RESOLVED",
    "FALSE_POSITIVE",
    "ESCALATED",
  ],
  PENDING_INFO: ["IN_PROGRESS", "ESCALATED"],
  PENDING_APPROVAL: ["RESOLVED", "IN_PROGRESS", "IN_DISPUTE"],
  IN_DISPUTE: ["RESOLVED", "ESCALATED"],
  ESCALATED: ["IN_PROGRESS", "IN_DISPUTE", "RESOLVED", "FALSE_POSITIVE"],
  RESOLVED: [],
  FALSE_POSITIVE: [],
};

/** Terminal or reason-sensitive targets that must carry a justification. */
export const EXCEPTION_REASON_REQUIRED = new Set([
  "FALSE_POSITIVE",
  "RESOLVED",
  "ESCALATED",
]);

export function allowedExceptionTransitions(status: string): string[] {
  return EXCEPTION_TRANSITIONS[status] ?? [];
}

export function validateExceptionTransition(
  from: string,
  to: string,
  opts: { reason?: string | null },
): TransitionCheck {
  if (!allowedExceptionTransitions(from).includes(to)) {
    return check(false, `Transition ${from} → ${to} is not allowed`);
  }
  if (EXCEPTION_REASON_REQUIRED.has(to) && !opts.reason?.trim()) {
    return check(false, `A reason is required when moving a case to ${to}`);
  }
  return check(true);
}

/* ------------------------------------------------------------------ */
/* Disputes                                                            */
/* ------------------------------------------------------------------ */

export const DISPUTE_ACTIONS: Record<string, string[]> = {
  DRAFT: ["SUBMIT_FOR_APPROVAL"],
  PENDING_APPROVAL: ["APPROVE", "REJECT"],
  APPROVED: ["SUBMIT_TO_SUPPLIER"],
  SUBMITTED: ["RECORD_RESPONSE", "CLOSE"],
  SUPPLIER_REVIEW: ["RECORD_RESPONSE", "CLOSE"],
  ACCEPTED: ["CLOSE"],
  PARTIALLY_ACCEPTED: ["CLOSE"],
  REJECTED: ["CLOSE"],
  CLOSED: [],
};

export function allowedDisputeActions(status: string): string[] {
  return DISPUTE_ACTIONS[status] ?? [];
}

export interface DisputeActionInput {
  actorName: string;
  createdBy: string;
  reason?: string | null;
  responseAmount?: number | null;
  amount: number;
}

export interface DisputeActionResult extends TransitionCheck {
  nextStatus?: string;
}

/** Four-eyes: the submitter of a pack can never approve it. */
export function applyDisputeAction(
  status: string,
  action: string,
  input: DisputeActionInput,
): DisputeActionResult {
  if (!allowedDisputeActions(status).includes(action)) {
    return { ok: false, reason: `Action ${action} is not available in status ${status}` };
  }
  switch (action) {
    case "SUBMIT_FOR_APPROVAL":
      return { ok: true, nextStatus: "PENDING_APPROVAL" };
    case "APPROVE":
      if (input.actorName === input.createdBy) {
        return {
          ok: false,
          reason: "Four-eyes conflict: the dispute was created by you and must be approved by a second person",
        };
      }
      return { ok: true, nextStatus: "APPROVED" };
    case "REJECT":
      if (!input.reason?.trim()) return { ok: false, reason: "A reason is required to reject" };
      return { ok: true, nextStatus: "DRAFT" };
    case "SUBMIT_TO_SUPPLIER":
      return { ok: true, nextStatus: "SUBMITTED" };
    case "RECORD_RESPONSE": {
      const amt = input.responseAmount;
      if (amt == null) {
        // Supplier acknowledged, still under review.
        return { ok: true, nextStatus: "SUPPLIER_REVIEW" };
      }
      if (amt <= 0) return { ok: true, nextStatus: "REJECTED" };
      if (amt >= input.amount) return { ok: true, nextStatus: "ACCEPTED" };
      return { ok: true, nextStatus: "PARTIALLY_ACCEPTED" };
    }
    case "CLOSE":
      return { ok: true, nextStatus: "CLOSED" };
    default:
      return { ok: false, reason: `Unknown action ${action}` };
  }
}

/* ------------------------------------------------------------------ */
/* Recoveries                                                          */
/* ------------------------------------------------------------------ */

export const RECOVERY_ACTIONS: Record<string, string[]> = {
  PENDING: ["CONFIRM", "ADJUST"],
  CONFIRMED: ["RECONCILE", "ADJUST"],
  RECONCILED: [],
};

export function allowedRecoveryActions(status: string): string[] {
  return RECOVERY_ACTIONS[status] ?? [];
}

export function applyRecoveryAction(
  status: string,
  action: string,
  input: { amount?: number | null; reason?: string | null },
): { ok: boolean; reason?: string; nextStatus?: string; amount?: number } {
  if (!allowedRecoveryActions(status).includes(action)) {
    return { ok: false, reason: `Action ${action} is not available in status ${status}` };
  }
  switch (action) {
    case "CONFIRM":
      return { ok: true, nextStatus: "CONFIRMED" };
    case "RECONCILE":
      return { ok: true, nextStatus: "RECONCILED" };
    case "ADJUST":
      if (input.amount == null || input.amount < 0) {
        return { ok: false, reason: "An adjusted amount is required" };
      }
      if (!input.reason?.trim()) {
        return { ok: false, reason: "A reason is required to adjust a recovery" };
      }
      return { ok: true, nextStatus: status, amount: input.amount };
    default:
      return { ok: false, reason: `Unknown action ${action}` };
  }
}

/* ------------------------------------------------------------------ */
/* Rules                                                               */
/* ------------------------------------------------------------------ */

export function allowedRuleActions(
  status: string,
  opts: { hasPriorVersion?: boolean } = {},
): string[] {
  switch (status) {
    case "DRAFT":
      return ["SUBMIT_FOR_REVIEW", "RUN_TESTS"];
    case "IN_REVIEW":
      return ["APPROVE", "REJECT", "RUN_TESTS"];
    case "APPROVED":
      return ["ACTIVATE", "RUN_TESTS"];
    case "ACTIVE":
      return opts.hasPriorVersion
        ? ["SUPERSEDE", "ROLLBACK", "RUN_TESTS"]
        : ["SUPERSEDE", "RUN_TESTS"];
    default:
      return [];
  }
}

export function applyRuleTransition(
  status: string,
  action: string,
  input: { actorName: string; ownerName: string; reason?: string | null; hasPriorVersion?: boolean },
): { ok: boolean; reason?: string; nextStatus?: string; bumpVersion?: boolean } {
  if (!allowedRuleActions(status, { hasPriorVersion: input.hasPriorVersion }).includes(action)) {
    return { ok: false, reason: `Action ${action} is not available in status ${status}` };
  }
  switch (action) {
    case "SUBMIT_FOR_REVIEW":
      return { ok: true, nextStatus: "IN_REVIEW" };
    case "APPROVE":
      if (input.actorName === input.ownerName) {
        return {
          ok: false,
          reason: "Four-eyes conflict: a rule cannot be approved by its owner",
        };
      }
      return { ok: true, nextStatus: "APPROVED" };
    case "REJECT":
      if (!input.reason?.trim()) return { ok: false, reason: "A reason is required to reject" };
      return { ok: true, nextStatus: "DRAFT" };
    case "ACTIVATE":
      return { ok: true, nextStatus: "ACTIVE" };
    case "SUPERSEDE":
      return { ok: true, nextStatus: "DRAFT", bumpVersion: true };
    case "ROLLBACK":
      if (!input.reason?.trim()) return { ok: false, reason: "A reason is required to roll back" };
      return { ok: true, nextStatus: "ACTIVE" };
    case "RUN_TESTS":
      return { ok: true, nextStatus: status };
    default:
      return { ok: false, reason: `Unknown action ${action}` };
  }
}

/* ------------------------------------------------------------------ */
/* SLA                                                                 */
/* ------------------------------------------------------------------ */

export const SLA_DAYS_BY_SEVERITY: Record<string, number> = {
  CRITICAL: 3,
  HIGH: 5,
  MEDIUM: 10,
  LOW: 15,
};

export const OPEN_EXCEPTION_STATUSES = new Set([
  "NEW",
  "ASSIGNED",
  "IN_PROGRESS",
  "PENDING_INFO",
  "PENDING_APPROVAL",
  "IN_DISPUTE",
  "ESCALATED",
]);

export function slaStatusFor(
  status: string,
  slaDueAt: string | Date | null | undefined,
  now: Date,
): "ON_TRACK" | "AT_RISK" | "OVERDUE" | "NONE" {
  if (!OPEN_EXCEPTION_STATUSES.has(status) || !slaDueAt) return "NONE";
  const due = typeof slaDueAt === "string" ? new Date(slaDueAt) : slaDueAt;
  const msLeft = due.getTime() - now.getTime();
  if (msLeft < 0) return "OVERDUE";
  if (msLeft < 48 * 3600 * 1000) return "AT_RISK";
  return "ON_TRACK";
}

export function ageDaysFrom(createdAt: string | Date, now: Date): number {
  const created = typeof createdAt === "string" ? new Date(createdAt) : createdAt;
  return Math.max(0, Math.floor((now.getTime() - created.getTime()) / 86400000));
}
