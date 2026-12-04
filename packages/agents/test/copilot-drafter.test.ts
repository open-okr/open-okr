/**
 * The copilot on a real provider (AI-NATIVE-PLAN.md §2.4, P4-T14a-b).
 *
 * What this file is about is the sentinel line. A streamed answer has to tell the
 * caller which passages it used, and a JSON reply cannot be streamed to a reader
 * without them watching a string being escaped. So the model ends with a line the
 * product reads and the reader never sees, and **the reader never seeing it is
 * the part that needs a test**: a naive implementation emits every piece as it
 * arrives and the words "SOURCES: 1, 3" appear on screen and then vanish.
 *
 * The pieces here are split at deliberately awkward places, mid-word and mid
 * sentinel, because that is what a token stream does.
 */
import type {
  AIProvider,
  ChatRequest,
  ChatResponse,
  EmbedRequest,
  EmbedResponse,
  ModelCapabilities,
} from "@openokr/adapters";
import type {
  AgentDrafter,
  GroundedChunk,
  GroundedQuestionContext,
  ProposalRequestContext,
} from "@openokr/core";
import { describe, expect, it } from "vitest";
import { createProviderDrafter } from "../src/drafter.ts";

/** A provider that replays fixed pieces, and records what it was asked. */
class ScriptedProvider implements AIProvider {
  readonly requests: ChatRequest[] = [];
  #pieces: string[];
  #whole: string;

  constructor(pieces: readonly string[]) {
    this.#pieces = [...pieces];
    this.#whole = pieces.join("");
  }

  async chat(request: ChatRequest): Promise<ChatResponse> {
    this.requests.push(request);
    return {
      content: this.#whole,
      usage: { inputTokens: 400, outputTokens: 60 },
    };
  }

  async *stream(
    request: ChatRequest,
    onUsage?: (usage: { inputTokens: number; outputTokens: number }) => void,
  ): AsyncIterable<string> {
    this.requests.push(request);
    for (const piece of this.#pieces) {
      yield piece;
    }
    onUsage?.({ inputTokens: 400, outputTokens: 60 });
  }

  chatWithTools(): Promise<ChatResponse> {
    throw new Error("not used in this test");
  }
  embed(_request: EmbedRequest): Promise<EmbedResponse> {
    throw new Error("not used in this test");
  }
  extract(): Promise<ChatResponse> {
    throw new Error("not used in this test");
  }
  capabilities(): ModelCapabilities {
    throw new Error("not used in this test");
  }
  async stop(): Promise<void> {}
}

/** Answers `extract` with one fixed JSON body. Nothing else is used here. */
class ExtractingProvider implements AIProvider {
  readonly requests: ChatRequest[] = [];
  #body: string;

  constructor(body: string) {
    this.#body = body;
  }

  async extract(request: ChatRequest): Promise<ChatResponse> {
    this.requests.push(request);
    return {
      content: this.#body,
      usage: { inputTokens: 300, outputTokens: 40 },
    };
  }

  chat(): Promise<ChatResponse> {
    throw new Error("not used in this test");
  }
  stream(): AsyncIterable<string> {
    throw new Error("not used in this test");
  }
  chatWithTools(): Promise<ChatResponse> {
    throw new Error("not used in this test");
  }
  embed(_request: EmbedRequest): Promise<EmbedResponse> {
    throw new Error("not used in this test");
  }
  capabilities(): ModelCapabilities {
    throw new Error("not used in this test");
  }
  async stop(): Promise<void> {}
}

const drafterOver = (pieces: readonly string[], costCapUsd = 2) => {
  const provider = new ScriptedProvider(pieces);
  return {
    provider,
    drafter: createProviderDrafter({
      provider,
      model: "test-model",
      costCapUsd,
      costInPerMillion: 1,
      costOutPerMillion: 2,
    }),
  };
};

const question: GroundedQuestionContext = {
  question: "How is mid-market activation?",
  history: [],
  sources: [
    {
      label: "Raise mid-market activation",
      content: "Activation sits at 41%.",
    },
    { label: "Cut onboarding", content: "Onboarding takes four days." },
  ],
};

/**
 * The streaming method, called on its drafter.
 *
 * Two things at once, and both matter. `streamGrounded` is optional on the
 * interface, so a caller has to prove it is there; and it has to be called on the
 * drafter rather than pulled out of it, because a host's drafter is very often a
 * class instance and a detached method loses `this`.
 */
const streamOf = (
  drafter: AgentDrafter,
  context: GroundedQuestionContext,
  signal?: AbortSignal,
): AsyncIterable<GroundedChunk> => {
  if (!drafter.streamGrounded) {
    throw new Error("the provider drafter cannot stream");
  }
  return drafter.streamGrounded(context, signal);
};

const collect = async (chunks: AsyncIterable<GroundedChunk>) => {
  const text: string[] = [];
  let done: GroundedChunk | null = null;
  for await (const chunk of chunks) {
    if (chunk.kind === "text") {
      text.push(chunk.text);
    } else {
      done = chunk;
    }
  }
  return { text, joined: text.join(""), done };
};

describe("what the answer is told about the card (plan 0.8.1 A2)", () => {
  const lastSent = (provider: ScriptedProvider) =>
    provider.requests[0]?.messages.at(-1)?.content ?? "";

  it("names the card it may refer to, in the card's own words", async () => {
    const { drafter, provider } = drafterOver(["There is a card below."]);
    await collect(
      streamOf(drafter, {
        ...question,
        proposal: {
          made: true,
          label: "Add a task",
          preview: [
            { label: "Task", value: "Draft the handover note" },
            { label: "Key result", value: "Trial to paid from 18% to 30%" },
          ],
        },
      }),
    );
    const sent = lastSent(provider);
    expect(sent).toContain('It proposes "Add a task"');
    expect(sent).toContain("Task: Draft the handover note");
    expect(sent).toContain("Do not say you cannot make this change");
  });

  it("says no card was made, and where the person makes the change", async () => {
    const { drafter, provider } = drafterOver(["I cannot do that yet."]);
    await drafter.answerGrounded?.({ ...question, proposal: { made: false } });
    const sent = lastSent(provider);
    expect(sent).toContain("no change card was made");
    expect(sent).toContain("a check-in under Check in");
    expect(sent).toContain("Never describe or promise a card");
  });

  it("says nothing about cards where none can be shown", async () => {
    const { drafter, provider } = drafterOver(["Activation is at 41%."]);
    await drafter.answerGrounded?.(question);
    expect(lastSent(provider)).not.toContain("change card");
  });
});

it.each([
  ["en", "English"],
  ["ms", "Malay (Bahasa Melayu)"],
  // languages AC-25: a member with `id` gets a prompt that names Indonesian.
  ["id", "Indonesian (Bahasa Indonesia)"],
] as const)(
  "instructs both answer paths to write in the %s locale",
  async (locale, language) => {
    const { drafter, provider } = drafterOver(["The answer.\nSOURCES: none"]);
    const localQuestion = { ...question, locale };
    await drafter.answerGrounded?.(localQuestion);
    await collect(streamOf(drafter, localQuestion));
    expect(provider.requests).toHaveLength(2);
    for (const request of provider.requests) {
      expect(request.messages[0]?.content).toContain(
        `Write the answer in ${language}`,
      );
    }
  },
);

// languages AC-25, the last clause: "reply in English" switches the answer to
// English for a member whose interface is Indonesian.
it("switches both answer paths to English when an Indonesian member asks for it", async () => {
  const { drafter, provider } = drafterOver(["The answer.\nSOURCES: none"]);
  const asked = {
    ...question,
    locale: "id" as const,
    question: "Bagaimana aktivasi? Please reply in English.",
  };
  await drafter.answerGrounded?.(asked);
  await collect(streamOf(drafter, asked));
  expect(provider.requests).toHaveLength(2);
  for (const request of provider.requests) {
    expect(request.messages[0]?.content).toContain(
      "Write the answer in English",
    );
    expect(request.messages[0]?.content).not.toContain("Indonesian");
  }
});

describe("who the answer is told is asking (plan 0.9.0 L7b)", () => {
  const systemNotes = (provider: ScriptedProvider) =>
    (provider.requests[0]?.messages ?? [])
      .filter((message) => message.role === "system")
      .map((message) => message.content);

  it("Given an asker, When the answer is written, Then a system message names them", async () => {
    const { drafter, provider } = drafterOver(["It is yours."]);
    await drafter.answerGrounded?.({ ...question, asker: "Priya Raman" });
    const named = systemNotes(provider).filter((note) =>
      note.includes("The person asking is Priya Raman."),
    );
    expect(named).toHaveLength(1);
    expect(named[0]).toContain("champion, reviewer, owner, assignee or author");
  });

  it("Given no asker, When the answer is written, Then no such message is sent", async () => {
    const { drafter, provider } = drafterOver(["Activation is at 41%."]);
    await drafter.answerGrounded?.(question);
    expect(systemNotes(provider)).toHaveLength(1);
    expect(systemNotes(provider).join("")).not.toContain(
      "The person asking is",
    );
  });

  it("tells the answer to pick between same-titled records by cycle", async () => {
    const { drafter, provider } = drafterOver(["Fine."]);
    await drafter.answerGrounded?.({
      ...question,
      reading: { reads: 1, limited: false },
    });
    expect(provider.requests[0]?.messages.at(-1)?.content).toContain(
      "this quarter is the one whose cycle is a quarter",
    );
  });
});

describe("which feature asked", () => {
  it("is said on every call, for the usage row", async () => {
    const { drafter, provider } = drafterOver(["An answer."]);
    await collect(streamOf(drafter, question));
    expect(provider.requests.map((request) => request.feature)).toEqual([
      "streamGrounded",
    ]);
  });
});

describe("the drafter's spend cap", () => {
  it("counts a streamed answer, so the next one is refused past the cap", async () => {
    // 400 in and 60 out at these rates is $0.00052, well past a $0.0001 cap.
    const { drafter, provider } = drafterOver(["An answer."], 0.0001);

    const first = await collect(streamOf(drafter, question));
    expect(first.joined).toContain("An answer.");

    const second = await collect(streamOf(drafter, question));
    expect(second.joined).toBe("");
    expect(provider.requests).toHaveLength(1);
  });
});

describe("the sentinel line", () => {
  it("is never sent to the reader, even split across pieces", async () => {
    const { drafter } = drafterOver([
      "Activation is at 41 per c",
      "ent [1], behind the target.\nSOU",
      "RCES: 1, 2",
    ]);

    const { text, joined, done } = await collect(streamOf(drafter, question));
    // Every piece the reader saw, checked individually as well as joined: a
    // buffer bug can hide in the join.
    for (const piece of text) {
      expect(piece).not.toContain("SOURCES");
    }
    expect(joined).not.toContain("SOURCES");
    expect(joined.trim()).toBe(
      "Activation is at 41 per cent [1], behind the target.",
    );
    expect(done).toMatchObject({
      kind: "done",
      answer: {
        text: "Activation is at 41 per cent [1], behind the target.",
        // One-based on the wire, zero-based to the caller.
        usedSourceIndexes: [0, 1],
        model: "test-model",
      },
    });
  });

  it("carries what the provider counted at the end, and its cost (plan 0.8.1 W1)", async () => {
    const { drafter } = drafterOver(["Behind.\nSOURCES: 1"]);
    const { done } = await collect(streamOf(drafter, question));
    if (done?.kind !== "done") {
      throw new Error("no done chunk");
    }
    expect(done.answer.tokensIn).toBe(400);
    expect(done.answer.tokensOut).toBe(60);
    expect(done.answer.costUsd).toBeGreaterThan(0);
    expect(done.answer.costUsd).toBe(drafter.spentUsd());
  });

  it("carries no count when the provider never reported one", async () => {
    class Silent extends ScriptedProvider {
      override async *stream(request: ChatRequest): AsyncIterable<string> {
        yield* super.stream(request);
      }
    }
    const drafter = createProviderDrafter({
      provider: new Silent(["Behind.\nSOURCES: 1"]),
      model: "test-model",
      costCapUsd: 2,
      costInPerMillion: 1,
      costOutPerMillion: 2,
    });
    const { done } = await collect(streamOf(drafter, question));
    if (done?.kind !== "done") {
      throw new Error("no done chunk");
    }
    expect(done.answer.tokensIn).toBeUndefined();
    expect(done.answer.costUsd).toBeUndefined();
  });

  it("arriving whole in one piece is still held back", async () => {
    const { drafter } = drafterOver(["Activation is behind.\nSOURCES: 2\n"]);
    const { joined, done } = await collect(streamOf(drafter, question));
    expect(joined).not.toContain("SOURCES");
    expect(done).toMatchObject({
      answer: { text: "Activation is behind.", usedSourceIndexes: [1] },
    });
  });

  it("cites nothing when the model forgets the line", async () => {
    const { drafter } = drafterOver(["I do not know.", " Nothing says."]);
    const { joined, done } = await collect(streamOf(drafter, question));
    expect(joined).toBe("I do not know. Nothing says.");
    // No claim about sources is not an empty claim: it is no claim, and the
    // honest record is no citation.
    expect(done).toMatchObject({ answer: { usedSourceIndexes: [] } });
  });

  it("ignores what is not a number on the line", async () => {
    const { drafter } = drafterOver([
      "Behind.\nSOURCES: 1, the second one, none",
    ]);
    const { done } = await collect(streamOf(drafter, question));
    expect(done).toMatchObject({ answer: { usedSourceIndexes: [0] } });
  });
});

describe("a stopped stream", () => {
  it("ends with no done chunk, so the caller knows it was cut short", async () => {
    const controller = new AbortController();
    const { drafter } = drafterOver([
      "Activation is",
      " at 41 per cent",
      " and the trend",
    ]);

    const text: string[] = [];
    let done = false;
    for await (const chunk of streamOf(drafter, question, controller.signal)) {
      if (chunk.kind === "done") {
        done = true;
        continue;
      }
      text.push(chunk.text);
      controller.abort();
    }

    // Something arrived and it is a real partial answer, and there is no `done`
    // chunk: that absence is what tells `streamAnswer` to record it as stopped.
    expect(text.length).toBeGreaterThan(0);
    expect(done).toBe(false);
  });
});

describe("the passages a model is shown", () => {
  it("are numbered from one and carry no identifier", async () => {
    const { provider, drafter } = drafterOver(["Fine.\nSOURCES: none"]);
    await collect(streamOf(drafter, question));

    const sent = provider.requests[0]?.messages.at(-1)?.content ?? "";
    expect(sent).toContain("[1] Raise mid-market activation");
    expect(sent).toContain("[2] Cut onboarding");
    expect(sent).toContain("Question: How is mid-market activation?");
  });

  it("say plainly when there are none", async () => {
    const { provider, drafter } = drafterOver(["Nothing here.\nSOURCES: none"]);
    await collect(streamOf(drafter, { ...question, sources: [] }));
    expect(provider.requests[0]?.messages.at(-1)?.content).toContain(
      "There are no passages",
    );
  });

  it("carry the earlier turns as their own messages", async () => {
    const { provider, drafter } = drafterOver(["Yes.\nSOURCES: none"]);
    await collect(
      streamOf(drafter, {
        ...question,
        history: [
          { role: "member", content: "How is activation?" },
          { role: "assistant", content: "At 41 per cent." },
        ],
      }),
    );
    const roles = provider.requests[0]?.messages.map((m) => m.role);
    expect(roles).toEqual(["system", "user", "assistant", "user"]);
  });
});

describe("the whole answer, not streamed", () => {
  it("reports the tokens and the cost the streamed path cannot", async () => {
    const { drafter } = drafterOver(["Activation is behind.\nSOURCES: 1"]);
    const answer = await drafter.answerGrounded?.(question);
    expect(answer).toMatchObject({
      text: "Activation is behind.",
      usedSourceIndexes: [0],
      model: "test-model",
      tokensIn: 400,
      tokensOut: 60,
    });
    // 400 in at $1/M plus 60 out at $2/M.
    expect(answer?.costUsd).toBeCloseTo((400 * 1 + 60 * 2) / 1_000_000, 10);
  });

  it("answers nothing at all when the cap is spent", async () => {
    const { provider, drafter } = drafterOver(["Fine.\nSOURCES: none"], 0);
    expect(await drafter.answerGrounded?.(question)).toBeNull();
    const { text, done } = await collect(streamOf(drafter, question));
    expect(text).toEqual([]);
    expect(done).toBeNull();
    // Refused at the door: the provider was never called, so nothing was spent
    // discovering there was nothing to spend.
    expect(provider.requests).toEqual([]);
  });
});

/**
 * Proposals (P4-T14b-a).
 *
 * The refusals are the point. A model that declines, names an action it was not
 * offered, or gives no reason produces no proposal, because a proposal a reviewer
 * cannot judge is worse than none.
 */
describe("proposing an action", () => {
  // The two shapes core offers (packages/core/src/copilot/proposals.ts): a
  // required set, an optional field, an enum and a number pointing into a list.
  const OPTIONS: ProposalRequestContext["options"] = [
    {
      action: "goals.create",
      label: "Create an objective",
      whatItDoes: "Adds a new objective to the current quarterly cycle.",
      fields: {
        type: "object",
        additionalProperties: false,
        required: ["title", "level", "spaceNumber"],
        properties: {
          title: { type: "string", maxLength: 500 },
          description: { type: "string", maxLength: 2000 },
          level: {
            type: "string",
            enum: ["company", "department", "team", "individual"],
          },
          spaceNumber: { type: "integer", minimum: 1 },
        },
      },
      choices: { spaces: ["Product", "Sales"] },
    },
    {
      action: "tasks.create",
      label: "Add a task",
      whatItDoes: "Adds a task behind one key result.",
      fields: {
        type: "object",
        additionalProperties: false,
        required: ["title", "keyResultNumber"],
        properties: {
          title: { type: "string", maxLength: 500 },
          keyResultNumber: { type: "integer", minimum: 1 },
        },
      },
      choices: { keyResults: ["Raise activation from 41% to 60%"] },
    },
  ];

  /** Every object in a JSON Schema that strict structured output would refuse. */
  const notStrict = (schema: unknown, path = "$"): string[] => {
    if (typeof schema !== "object" || schema === null) {
      return [];
    }
    const node = schema as Record<string, unknown>;
    const problems: string[] = [];
    const types = ([] as unknown[]).concat(node.type ?? []);
    if (types.includes("object")) {
      const properties = (node.properties ?? {}) as Record<string, unknown>;
      const keys = Object.keys(properties);
      if (keys.length === 0) {
        problems.push(`${path} declares no properties`);
      }
      if (node.additionalProperties !== false) {
        problems.push(`${path} is open to other properties`);
      }
      const required = (node.required ?? []) as string[];
      for (const key of keys) {
        if (!required.includes(key)) {
          problems.push(`${path}.${key} is not required`);
        }
        problems.push(...notStrict(properties[key], `${path}.${key}`));
      }
    }
    for (const branch of (node.anyOf ?? []) as unknown[]) {
      problems.push(...notStrict(branch, path));
    }
    return problems;
  };

  const request = (
    reply: unknown,
  ): { provider: ExtractingProvider; drafter: AgentDrafter } => {
    const provider = new ExtractingProvider(JSON.stringify(reply));
    return {
      provider,
      drafter: createProviderDrafter({
        provider,
        model: "test-model",
        costCapUsd: 2,
        costInPerMillion: 1,
        costOutPerMillion: 2,
      }),
    };
  };

  const ask = (drafter: AgentDrafter) =>
    drafter.proposeAction?.({
      request: "Create an objective for mid-market activation",
      options: OPTIONS,
      sources: [],
    }) ?? Promise.resolve(null);

  it("passes through what the model authored", async () => {
    const { provider, drafter } = request({
      propose: true,
      action: "goals.create",
      fields: { title: "Raise activation", level: "team", spaceNumber: 2 },
      why: "You asked for one and the cycle has none.",
    });

    expect(await ask(drafter)).toEqual({
      action: "goals.create",
      fields: { title: "Raise activation", level: "team", spaceNumber: 2 },
      why: "You asked for one and the cycle has none.",
    });
    // The choices reach the model as a numbered list of labels, which is the
    // only form in which it can pick one.
    const sent = provider.requests[0]?.messages.at(-1)?.content ?? "";
    expect(sent).toContain("1. Product");
    expect(sent).toContain("2. Sales");
  });

  it("asks for a reply strict structured output can fill, naming every field the offered actions take", async () => {
    // Found live on 11 November 2026: `fields` was a bare `{type: object}`,
    // and under OpenRouter's strict JSON schema an object with no properties
    // comes back empty. Every proposal then failed core's own check and the
    // copilot proposed nothing, silently, for every request.
    const { provider, drafter } = request({
      propose: false,
      action: "none",
      fields: {},
      why: "",
    });
    await ask(drafter);
    const schema = (provider.requests[0] as unknown as { schema: unknown })
      .schema as {
      properties: {
        action: { enum: string[] };
        fields: {
          properties: Record<
            string,
            { type?: unknown; anyOf?: Record<string, unknown>[] }
          >;
        };
      };
    };

    expect(notStrict(schema)).toEqual([]);
    expect(schema.properties.action.enum).toEqual([
      "goals.create",
      "tasks.create",
      "none",
    ]);
    const fields = schema.properties.fields.properties;
    expect(Object.keys(fields).sort()).toEqual([
      "description",
      "keyResultNumber",
      "level",
      "spaceNumber",
      "title",
    ]);
    // Any field may be null, because each one belongs to only some actions,
    // and said as a null branch rather than a type list: Anthropic's strict
    // output refuses `type: ["string", "null"]` beside an enum, which made
    // every Claude request through OpenRouter a 400 (found live).
    for (const field of Object.values(fields)) {
      expect(field.type).toBeUndefined();
      expect(field.anyOf).toContainEqual({ type: "null" });
    }
    expect(fields.level?.anyOf).toContainEqual({
      type: "string",
      enum: ["company", "department", "team", "individual"],
    });
  });

  it("keeps only the chosen action's fields, without the nulls", async () => {
    const { drafter } = request({
      propose: true,
      action: "tasks.create",
      fields: {
        title: "Draft the setup checklist copy",
        keyResultNumber: 1,
        description: null,
        level: null,
        spaceNumber: null,
      },
      why: "You asked for this task on the activation key result.",
    });
    expect(await ask(drafter)).toEqual({
      action: "tasks.create",
      fields: { title: "Draft the setup checklist copy", keyResultNumber: 1 },
      why: "You asked for this task on the activation key result.",
    });
  });

  it("proposes nothing when a field the action requires came back empty", async () => {
    // What the strict schema bug looked like from here: a proposal with a
    // reason and an action and nothing in it.
    const { drafter } = request({
      propose: true,
      action: "goals.create",
      fields: {
        title: null,
        level: null,
        spaceNumber: null,
        description: null,
        keyResultNumber: null,
      },
      why: "You asked for an objective.",
    });
    expect(await ask(drafter)).toBeNull();
  });

  it("proposes nothing when the model declines", async () => {
    const { drafter } = request({
      propose: false,
      action: "",
      fields: {},
      why: "",
    });
    expect(await ask(drafter)).toBeNull();
  });

  it("proposes nothing for an action it was not offered", async () => {
    const { drafter } = request({
      propose: true,
      action: "people.erase",
      fields: { memberId: "someone" },
      why: "Tidying up.",
    });
    expect(await ask(drafter)).toBeNull();
  });

  it("proposes nothing without a reason", async () => {
    const { drafter } = request({
      propose: true,
      action: "goals.create",
      fields: { title: "Raise activation", level: "team", spaceNumber: 1 },
      why: "   ",
    });
    expect(await ask(drafter)).toBeNull();
  });

  it("proposes nothing when the cap is spent", async () => {
    const provider = new ExtractingProvider("{}");
    const drafter = createProviderDrafter({
      provider,
      model: "test-model",
      costCapUsd: 0,
      costInPerMillion: 1,
      costOutPerMillion: 2,
    });
    expect(await ask(drafter)).toBeNull();
    expect(provider.requests).toEqual([]);
  });

  describe("says why it proposed nothing (plan 0.8.1 A3)", () => {
    const askNoting = async (drafter: AgentDrafter) => {
      const drops: unknown[] = [];
      const result = await drafter.proposeAction?.({
        request: "Create an objective for mid-market activation",
        options: OPTIONS,
        sources: [],
        onDropped: (drop) => drops.push(drop),
      });
      return { result, drops };
    };

    it.each([
      [
        "a decline",
        { propose: false, action: "none", fields: {}, why: "" },
        { reason: "declined", action: null },
      ],
      [
        "an action it was not offered",
        {
          propose: true,
          action: "people.erase",
          fields: { memberId: "someone" },
          why: "Tidying up.",
        },
        { reason: "not_offered", action: "people.erase" },
      ],
      [
        "an empty reason",
        {
          propose: true,
          action: "goals.create",
          fields: { title: "Raise activation", level: "team", spaceNumber: 1 },
          why: "  ",
        },
        { reason: "no_reason", action: "goals.create" },
      ],
      [
        "fields the action cannot use",
        {
          propose: true,
          action: "goals.create",
          fields: { title: null, level: null, spaceNumber: null },
          why: "You asked for an objective.",
        },
        { reason: "fields_refused", action: "goals.create" },
      ],
    ])("names %s", async (_name, reply, expected) => {
      const { drafter } = request(reply);
      const { result, drops } = await askNoting(drafter);
      expect(result).toBeNull();
      expect(drops).toEqual([expected]);
    });

    it("names a provider that failed, by its error's class and nothing else", async () => {
      class Refusing extends ExtractingProvider {
        override async extract(): Promise<ChatResponse> {
          throw new TypeError("Create an objective for mid-market activation");
        }
      }
      const drafter = createProviderDrafter({
        provider: new Refusing("{}"),
        model: "test-model",
        costCapUsd: 2,
        costInPerMillion: 1,
        costOutPerMillion: 2,
      });
      const { result, drops } = await askNoting(drafter);
      expect(result).toBeNull();
      expect(drops).toEqual([
        { reason: "provider_error", action: null, errorName: "TypeError" },
      ]);
    });

    it("reports nothing when it proposes something", async () => {
      const { drafter } = request({
        propose: true,
        action: "goals.create",
        fields: { title: "Raise activation", level: "team", spaceNumber: 2 },
        why: "You asked for one and the cycle has none.",
      });
      const { result, drops } = await askNoting(drafter);
      expect(result).not.toBeNull();
      expect(drops).toEqual([]);
    });

    it("says which provider and model it calls, for the log line", () => {
      const drafter = createProviderDrafter({
        provider: new ExtractingProvider("{}"),
        providerName: "openrouter",
        model: "openai/gpt-6-luna",
        costCapUsd: 2,
        costInPerMillion: 1,
        costOutPerMillion: 2,
      });
      expect(drafter.identity).toEqual({
        provider: "openrouter",
        model: "openai/gpt-6-luna",
      });
    });
  });
});

/**
 * What each call says it carries (completeness review M-10).
 *
 * The egress guard lets an assist through on a workspace that keeps
 * retrieval here, and withholds the copilot's passages. That only works if
 * every call names itself correctly: an assist marked as retrieval would
 * vanish on the `assists` level for no reason anybody could see, and the
 * copilot marked as an assist would send the passages the level exists to
 * keep.
 */
describe("what each call carries", () => {
  it("marks the copilot's passages as retrieval, streamed or not", async () => {
    const { drafter, provider } = drafterOver(["Behind.\nSOURCES: 1"]);
    await drafter.answerGrounded?.(question);
    await collect(streamOf(drafter, question));
    expect(provider.requests.map((request) => request.purpose)).toEqual([
      "retrieval",
      "retrieval",
    ]);
  });

  it("marks an assist as an assist", async () => {
    const provider = new ExtractingProvider(
      JSON.stringify({ rewritten: "Raise activation from 41% to 55%" }),
    );
    const drafter = createProviderDrafter({
      provider,
      model: "test-model",
      costCapUsd: 2,
      costInPerMillion: 1,
      costOutPerMillion: 2,
    });
    await drafter.rewriteForRule?.({
      text: "Improve activation",
      ruleId: "KR-1",
      rulePrompt: "Is there a number?",
      goalTitle: "Raise mid-market activation",
    });
    expect(provider.requests.map((request) => request.purpose)).toEqual([
      "assist",
    ]);
  });
});
