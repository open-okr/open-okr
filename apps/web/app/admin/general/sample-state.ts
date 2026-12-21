/**
 * What the sample company card shows (docs/design/sample-data-removal.md S12,
 * S13). The server answers with one of these, never with a sentence, so every
 * word on the card comes from the message catalogue.
 */
export interface SampleCounts {
  readonly members: number;
  readonly spaces: number;
  readonly cycles: number;
  readonly goals: number;
  readonly keyResults: number;
  readonly checkIns: number;
  readonly comments: number;
  readonly kpiCategories: number;
  readonly kpiTrees: number;
  readonly kpis: number;
  readonly kpiReadings: number;
  readonly sessions: number;
  readonly workflowItems: number;
}

export interface SampleRealCounts {
  readonly keyResults: number;
  readonly checkIns: number;
  readonly comments: number;
  readonly kpiReadings: number;
}

export interface SamplePreview {
  readonly removed: SampleCounts;
  readonly realRowsRemoved: SampleRealCounts;
  readonly pointersCleared: {
    readonly parentLinks: number;
    readonly owners: number;
    readonly reviewers: number;
    readonly managers: number;
    readonly facilitators: number;
  };
  readonly keptContainers: readonly {
    readonly type: "space" | "cycle" | "kpi_category" | "kpi_tree";
    readonly id: string;
    readonly name: string;
  }[];
  readonly blockedBy: readonly { readonly id: string; readonly name: string }[];
  readonly frameKept: boolean;
}

export type SamplePreviewState =
  | { readonly kind: "ready"; readonly preview: SamplePreview }
  | { readonly kind: "empty" }
  | { readonly kind: "forbidden" }
  | { readonly kind: "failed" };

export type SampleRemoveState =
  | { readonly kind: "removed"; readonly preview: SamplePreview }
  | { readonly kind: "changed" }
  | { readonly kind: "blocked"; readonly names: readonly string[] }
  | { readonly kind: "empty" }
  | { readonly kind: "forbidden" }
  | { readonly kind: "failed" };
