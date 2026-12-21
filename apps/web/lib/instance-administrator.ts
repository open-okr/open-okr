import {
  type InstanceAdministrator,
  resolveInstanceAdministrator,
} from "@openokr/core";
import { notFound } from "next/navigation";
import { getPool } from "./pool";
import { requireSession } from "./session";

/**
 * The guard for every action that changes an instance-wide setting
 * (docs/design/agent-sign-up.md §0, §19 Q4 "a").
 *
 * A live member at `full` of the instance's first workspace, on a self-hosted
 * instance. Anybody else, including the owner of any other workspace, gets
 * not-found, the answer `requireAccessLevel` and `requireOperator` give: a
 * server action is reachable whatever the page rendered, and a refusal must
 * not say which condition failed. On a cloud the operator's own actions
 * decide, through `requireOperator`.
 */
export async function requireInstanceAdministrator(): Promise<InstanceAdministrator> {
  const session = await requireSession();
  const administrator = await resolveInstanceAdministrator(
    getPool(),
    session.user.id,
  );
  if (administrator === null) {
    notFound();
  }
  return administrator;
}
