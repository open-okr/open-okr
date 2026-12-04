import { ACCESS_LEVELS, callAction } from "@openokr/core";
import {
  Card,
  CardBody,
  CardHeader,
  Chip,
  EntityPicker,
  SubmitButton,
  TextArea,
  TextInput,
} from "@openokr/ui";
import Link from "next/link";
import { resolveAccessLevelFor } from "../../lib/access";
import { getPool } from "../../lib/auth";
import { memberOption } from "../../lib/entity-options.ts";
import { nameOf, SPACE_ROLE_NAME_KEYS } from "../../lib/identifier-names.ts";
import { searchAnyone } from "../../lib/member-search.ts";
import { pageTitle } from "../../lib/page-title.ts";
import { getTranslations } from "../../lib/translations";
import { requireWorkspace } from "../../lib/workspace";
import { createSpace } from "./actions.ts";
import { SpaceForm } from "./space-form.tsx";

export const generateMetadata = pageTitle("pageTitle.spaces");

/**
 * The space list (TECHNICAL-PLAN §4.2, P3-T01).
 *
 * The shell for team homes, not the home itself: S-01's Work Map and the goal
 * surfaces are what a space page eventually holds, and both are later tasks.
 * What this proves now is that the access model reaches spaces correctly, which
 * is what P3-T01 is actually for. Every space a member can see is here, with
 * their own role in it, or a join action when they have none.
 *
 * Everything shown comes from one registry action. The page runs no query.
 */
export default async function SpacesPage() {
  const { t } = await getTranslations();

  const { session, workspace } = await requireWorkspace();

  const context = {
    pool: getPool(),
    workspaceId: workspace.workspaceId,
    actor: { kind: "human" as const, userId: session.user.id },
  };
  const spaces = await callAction(context, "spaces.list", {});

  // Creating a space is a workspace administrator's call, the same level the
  // action declares. Below it the form is not drawn, and the action refuses
  // anyway: a hidden control is cosmetic.
  const level = await resolveAccessLevelFor(
    workspace.workspaceId,
    workspace.memberId,
  );
  const canCreate = level >= ACCESS_LEVELS.full;
  const members = canCreate
    ? await callAction(context, "people.directory", {})
    : [];

  return (
    <div className="stagger flex flex-col gap-4.5">
      <Card>
        <CardHeader>
          <h1 className="text-lg font-bold text-ink">{t("spaces.spaces")}</h1>
          <p className="text-sm text-ink-3">
            {t("spaces.teamHomesEverySpace")}
          </p>
        </CardHeader>
        <CardBody className="flex flex-col gap-3">
          {spaces.length === 0 ? (
            <p className="text-sm text-ink-3">
              {/* Below view on the workspace is a guest, or somebody whose
                  access was narrowed: they see only spaces they were invited
                  to, and "it was archived" was not true for them (UAT
                  BUG-018). */}
              {level < ACCESS_LEVELS.view
                ? t("spaces.noneInvitedYet")
                : t("spaces.noSpacesYetProvisioning")}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {spaces.map((space) => (
                <li key={space.id}>
                  <Link
                    href={`/spaces/${space.id}`}
                    className="flex items-center justify-between gap-3 rounded-md px-3 py-2 hover:bg-bg-2"
                  >
                    <span className="flex flex-col">
                      <span dir="auto" className="font-medium text-ink">
                        {space.name}
                      </span>
                      {space.mission ? (
                        <span className="text-sm text-ink-3">
                          {space.mission}
                        </span>
                      ) : null}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="tabular text-sm text-ink-3">
                        {t("common.count.member", {
                          count: space.memberCount,
                        })}
                      </span>
                      {space.ownRole ? (
                        <Chip tone="brand">
                          {nameOf(SPACE_ROLE_NAME_KEYS, space.ownRole, t)}
                        </Chip>
                      ) : (
                        <Chip tone="neutral">{t("spaces.notAMember")}</Chip>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      {canCreate ? (
        <Card>
          <CardHeader>
            <div className="flex min-w-0 flex-col">
              <h2 className="text-sm font-bold text-ink">
                {t("spaces.createASpace")}
              </h2>
              <p className="text-xs text-ink-3">{t("spaces.aTeamHomeIts")}</p>
            </div>
          </CardHeader>
          <CardBody>
            {/* One row from md up: name, mission, manager and the button
                (usability review TM1). Stacked on a phone. */}
            <SpaceForm
              action={createSpace}
              className="flex flex-col gap-2 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_15rem_auto] md:items-start md:gap-3"
            >
              <TextInput
                // The topbar's + New lands here (lib/new-menu.tsx).
                id="space-name"
                label={t("common.name")}
                name="name"
                required
                maxLength={80}
                placeholder={t("spaces.productSalesPlatform")}
              />
              <TextArea
                label={t("common.mission")}
                name="mission"
                maxLength={280}
                placeholder={t("common.whatThisTeamIs")}
                rows={2}
              />
              <EntityPicker
                label={t("common.manager")}
                name="managerMemberId"
                defaultValue={null}
                options={members.map((member) =>
                  memberOption(member, t("common.agent")),
                )}
                noneLabel={t("spaces.nobodyYet")}
                search={searchAnyone}
                className="w-60 md:w-full"
              />
              <SubmitButton
                bare
                className="self-start rounded-md bg-brand px-2.5 py-1.5 text-xs font-semibold text-on-brand md:mt-6"
              >
                {t("spaces.createTheSpace")}
              </SubmitButton>
            </SpaceForm>
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}
