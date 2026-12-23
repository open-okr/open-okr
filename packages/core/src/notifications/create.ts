/**
 * Creating notification rows (TECHNICAL-PLAN §4.11, P2-T06).
 *
 * A mention delivers immediately when the recipient's settings say so: it
 * gets a batch of its own, already claimed, and the digest's outbox row in
 * the same transaction. Every other reason batches, coalescing bursts through
 * `ensurePendingBatch`. A notification's own `sentAt` stays null either way:
 * nothing in this package calls a mailer (CLAUDE.md: vendor SDKs and their
 * ports live only in `packages/adapters`), and the batch says when it was
 * handed over. A batch whose own `send_at` has arrived is claimed by
 * `drainNotificationBatches` in `drain.ts` (P6-G01b), which the scheduler
 * runs, and handed to the outbox, whose relay delivers it.
 */
import {
  activeOnly,
  enqueueOutbox,
  notifications,
  type WorkspaceTx,
  workspaceMembers,
} from "@openokr/db";
import { eq } from "drizzle-orm";
import { createClaimedBatch, ensurePendingBatch } from "./batching.ts";
import { digestMessage } from "./drain.ts";
import { inboxAddedEvent } from "./live.ts";
import type { Recipient } from "./recipients.ts";
import {
  DEFAULT_BATCH_WINDOW_MINUTES,
  getOrCreateNotificationSettings,
} from "./settings.ts";

type AnyTx<TSchema extends Record<string, unknown> = Record<string, never>> =
  WorkspaceTx<TSchema>;

/** The channel a member picks to get no message outside the product. */
const IN_PRODUCT_ONLY = "app";

async function primaryChannelFor<
  TSchema extends Record<string, unknown> = Record<string, never>,
>(tx: AnyTx<TSchema>, workspaceId: string, memberId: string): Promise<string> {
  const [member] = await tx
    .select({ primaryChannel: workspaceMembers.primaryChannel })
    .from(workspaceMembers)
    .where(
      activeOnly(
        workspaceMembers,
        eq(workspaceMembers.id, memberId),
        eq(workspaceMembers.workspaceId, workspaceId),
      ),
    )
    .limit(1);
  return member?.primaryChannel ?? "email";
}

/**
 * Tells one member's open inbox that a row landed (P6-G07c).
 *
 * **Here rather than at each call site.** Three writes call
 * `notifyRecipients` and one of them is the Operation pipeline's own
 * activity fan-out, which is every notifying write in the product. A publish
 * each of them had to remember is a publish the fourth would forget, and the
 * recipient list is only known here.
 *
 * **An outbox row, not a publish.** CLAUDE.md: side effects are enqueued only
 * by inserting an outbox row in the write's own transaction, so nothing
 * announces a row that rolls back. `channels/log.ts` enqueues from inside a
 * helper for the same reason.
 *
 * Both branches announce. A batched row is in the inbox the moment it is
 * written: batching decides when the member is *messaged* on their channel,
 * not when the screen may show the row.
 */
async function announce<
  TSchema extends Record<string, unknown> = Record<string, never>,
>(
  tx: AnyTx<TSchema>,
  input: NotifyRecipientsInput,
  recipient: Recipient,
  notificationId: string | undefined,
): Promise<void> {
  if (!notificationId) {
    return;
  }
  // openokr:allow-side-effect: an outbox row inside the caller's transaction,
  // which is the one way this repository allows a side effect to be raised.
  await enqueueOutbox(
    tx,
    inboxAddedEvent({
      workspaceId: input.workspaceId,
      recipientMemberId: recipient.memberId,
      notificationId,
      subjectType: input.subjectType,
      subjectId: input.subjectId,
      reason: recipient.reason,
    }),
  );
}

export interface NotifyRecipientsInput {
  readonly workspaceId: string;
  readonly subjectType: string;
  readonly subjectId: string;
  readonly activityId?: string;
  readonly recipients: readonly Recipient[];
  /**
   * The bulk-suppression flag TECHNICAL-PLAN §7.1 asks for: set by an
   * import run (through the Operation pipeline, dispatch suppressed) so a
   * thousand imported rows do not each notify their new watchers.
   */
  readonly suppress?: boolean;
}

export interface NotifyRecipientsResult {
  readonly created: number;
  readonly immediate: number;
  readonly batched: number;
}

export async function notifyRecipients<
  TSchema extends Record<string, unknown> = Record<string, never>,
>(
  tx: AnyTx<TSchema>,
  input: NotifyRecipientsInput,
): Promise<NotifyRecipientsResult> {
  if (input.suppress) {
    return { created: 0, immediate: 0, batched: 0 };
  }

  let immediate = 0;
  let batched = 0;

  for (const recipient of input.recipients) {
    const settings = await getOrCreateNotificationSettings(
      tx,
      input.workspaceId,
      recipient.memberId,
    );
    const channel =
      settings.routing[recipient.reason] ??
      (await primaryChannelFor(tx, input.workspaceId, recipient.memberId));
    const sendImmediately =
      recipient.reason === "mentioned" && settings.mentionImmediate;

    if (sendImmediately) {
      // "In the product only" is a choice to get no message, so there is no
      // batch to send. The daily summary still counts the unread row.
      const batchId =
        channel === IN_PRODUCT_ONLY
          ? null
          : await createClaimedBatch(tx, {
              workspaceId: input.workspaceId,
              memberId: recipient.memberId,
              channel,
            });
      // openokr:allow-mutation: this helper is called only from inside an
      // Operation's execute, on the transaction that Operation opened.
      const [inserted] = await tx
        .insert(notifications)
        .values({
          workspaceId: input.workspaceId,
          recipientMemberId: recipient.memberId,
          activityId: input.activityId ?? null,
          batchId,
          // Stored rather than only used to find the recipients (migration
          // 0074). Without it a row from a producer that has no activity id has
          // no subject at all, which is two of the three (P6-G07a).
          subjectType: input.subjectType,
          subjectId: input.subjectId,
          reason: recipient.reason,
          channel,
        })
        .returning({ id: notifications.id });
      await announce(tx, input, recipient, inserted?.id);
      if (batchId) {
        // openokr:allow-side-effect: an outbox row inside the caller's
        // transaction, as `announce` above.
        await enqueueOutbox(
          tx,
          digestMessage({
            workspaceId: input.workspaceId,
            batchId,
            memberId: recipient.memberId,
            channel,
          }),
        );
      }
      immediate++;
    } else {
      const batchId = await ensurePendingBatch(tx, {
        workspaceId: input.workspaceId,
        memberId: recipient.memberId,
        channel,
        windowMinutes:
          settings.batchWindowMinutes ?? DEFAULT_BATCH_WINDOW_MINUTES,
      });
      // openokr:allow-mutation: same reason as the branch above.
      const [inserted] = await tx
        .insert(notifications)
        .values({
          workspaceId: input.workspaceId,
          recipientMemberId: recipient.memberId,
          activityId: input.activityId ?? null,
          batchId,
          // Same as the immediate branch above.
          subjectType: input.subjectType,
          subjectId: input.subjectId,
          reason: recipient.reason,
          channel,
        })
        .returning({ id: notifications.id });
      await announce(tx, input, recipient, inserted?.id);
      batched++;
    }
  }

  return { created: immediate + batched, immediate, batched };
}
