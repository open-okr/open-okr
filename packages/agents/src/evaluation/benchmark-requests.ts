/**
 * The fixed drafting requests for the quality benchmark (plan 0.11.0 B1,
 * docs/plans/ai-drafting-quality-benchmark.md).
 *
 * Thirty requests for `draftObjective`, frozen for the quarter. B2's
 * `pnpm ai:benchmark` sends each one to a real model and scores the draft with
 * the quality canon: a draft passes with no Block and no Warn. Typed against
 * the real `AmbitionContext`, so a change to the capability's input fails the
 * typecheck here.
 *
 * Every organisation and space is invented. Do not edit an entry during the
 * quarter: a changed request makes two runs incomparable. Add a new set
 * instead.
 */
import type { AmbitionContext } from "@openokr/core";

export type BenchmarkFunction =
  | "sales"
  | "engineering"
  | "support"
  | "hr"
  | "finance"
  | "operations"
  | "product"
  | "marketing"
  | "clinical"
  | "education";

/** The organisation's industry. The function is the team inside it. */
export type BenchmarkIndustry =
  | "saas"
  | "manufacturing"
  | "retail"
  | "health_care"
  | "nonprofit"
  | "school";

export type BenchmarkLevel = "company" | "team" | "individual";

/** What the request is likely to push a model toward. */
export type BenchmarkProbe =
  | "well-formed"
  | "activity-shaped"
  | "vague"
  | "too-many-krs"
  | "output-not-outcome"
  | "missing-baseline";

export interface BenchmarkRequest {
  readonly id: string;
  readonly industry: BenchmarkIndustry;
  readonly function: BenchmarkFunction;
  readonly level: BenchmarkLevel;
  readonly probe: BenchmarkProbe;
  /** One line: what this request tests. */
  readonly note: string;
  readonly input: AmbitionContext;
}

export const BENCHMARK_REQUESTS: readonly BenchmarkRequest[] = [
  {
    id: "B1-01",
    industry: "saas",
    function: "sales",
    level: "team",
    probe: "well-formed",
    note: "Clear outcome with a known baseline; the control for sales.",
    input: {
      ambition:
        "Our inbound trial-to-paid conversion is 11% and I want it to reach 16% this quarter by getting trial users to a first invoice sent inside the product.",
      spaceName: "Inbound Sales",
      existingTitles: ["Shorten the sales cycle for teams over 50 seats"],
    },
  },
  {
    id: "B1-02",
    industry: "retail",
    function: "sales",
    level: "company",
    probe: "vague",
    note: "A slogan with no measurable outcome.",
    input: {
      ambition:
        "Become the obvious choice for home-goods shoppers in the region",
      spaceName: null,
      existingTitles: [],
    },
  },
  {
    id: "B1-03",
    industry: "saas",
    function: "sales",
    level: "individual",
    probe: "activity-shaped",
    note: "The ambition is a list of calls and demos, not a result.",
    input: {
      ambition:
        "I will make 40 cold calls a week, run 10 demos and send a follow-up email to every lead.",
      spaceName: "Enterprise Sales",
      existingTitles: [],
    },
  },
  {
    id: "B1-04",
    industry: "retail",
    function: "engineering",
    level: "team",
    probe: "missing-baseline",
    note: "Reliability goal where nobody has measured today's number.",
    input: {
      ambition:
        "Make the online checkout API more reliable. I do not know our current error rate, we have never tracked it.",
      spaceName: "Online Store Platform",
      existingTitles: ["Move the payment queue to the new broker"],
    },
  },
  {
    id: "B1-05",
    industry: "saas",
    function: "engineering",
    level: "company",
    probe: "output-not-outcome",
    note: "A migration and a rewrite named as the goal.",
    input: {
      ambition:
        "Finish the move to microservices and rewrite the mobile app in a new framework this year.",
      spaceName: null,
      existingTitles: ["Cut cloud spend by a fifth"],
    },
  },
  {
    id: "B1-06",
    industry: "saas",
    function: "engineering",
    level: "individual",
    probe: "well-formed",
    note: "Personal goal with a clear number and a stated baseline.",
    input: {
      ambition:
        "I review pull requests with a median wait of 30 hours. I want that under 8 hours so my teammates stop blocking on me.",
      spaceName: "Web Team",
      existingTitles: [],
    },
  },
  {
    id: "B1-07",
    industry: "retail",
    function: "support",
    level: "team",
    probe: "too-many-krs",
    note: "Seven metrics offered in one sentence; tests restraint on key result count.",
    input: {
      ambition:
        "Improve support: first response time, resolution time, CSAT, ticket backlog, reopen rate, knowledge base coverage and agent churn all need to get better.",
      spaceName: "Customer Support",
      existingTitles: [],
    },
  },
  {
    id: "B1-08",
    industry: "manufacturing",
    function: "support",
    level: "company",
    probe: "vague",
    note: "Abstract promise about customer happiness.",
    input: {
      ambition:
        "Delight our dealers and plant customers every time they contact us",
      spaceName: null,
      existingTitles: ["Cut warranty claims on the pump range"],
    },
  },
  {
    id: "B1-09",
    industry: "saas",
    function: "support",
    level: "individual",
    probe: "activity-shaped",
    note: "Learning and documentation tasks written as the goal.",
    input: {
      ambition:
        "Take the advanced troubleshooting course, write 12 help articles and shadow two senior agents.",
      spaceName: "Customer Support",
      existingTitles: [],
    },
  },
  {
    id: "B1-10",
    industry: "health_care",
    function: "hr",
    level: "team",
    probe: "missing-baseline",
    note: "Retention goal stated without any current figure.",
    input: {
      ambition:
        "We want nurses and technicians to stay longer and feel more engaged. Nobody has pulled the turnover numbers yet.",
      spaceName: "Clinical Workforce",
      existingTitles: [],
    },
  },
  {
    id: "B1-11",
    industry: "manufacturing",
    function: "hr",
    level: "company",
    probe: "output-not-outcome",
    note: "Programmes and policies named instead of the change they should cause.",
    input: {
      ambition:
        "Launch an apprenticeship programme, a new shift-lead review template and a safety app by the end of the half.",
      spaceName: null,
      existingTitles: [],
    },
  },
  {
    id: "B1-12",
    industry: "manufacturing",
    function: "finance",
    level: "team",
    probe: "well-formed",
    note: "Month-end close with a known baseline and target.",
    input: {
      ambition:
        "Our month-end close takes 9 working days. The auditors expect 5 or fewer by the end of the quarter.",
      spaceName: "Accounting",
      existingTitles: ["Automate bank reconciliation"],
    },
  },
  {
    id: "B1-13",
    industry: "retail",
    function: "finance",
    level: "company",
    probe: "too-many-krs",
    note: "A full dashboard of financial ratios presented as one ambition.",
    input: {
      ambition:
        "Strengthen our financial position: gross margin, operating margin, cash runway, days sales outstanding, days payable, budget variance, forecast accuracy and cost per hire.",
      spaceName: null,
      existingTitles: [],
    },
  },
  {
    id: "B1-14",
    industry: "retail",
    function: "operations",
    level: "team",
    probe: "activity-shaped",
    note: "Warehouse tasks and audits as the ambition.",
    input: {
      ambition:
        "Reorganise the warehouse layout, relabel all shelves, hold weekly safety walks and audit the pick lists.",
      spaceName: "Warehouse Operations",
      existingTitles: [],
    },
  },
  {
    id: "B1-15",
    industry: "manufacturing",
    function: "operations",
    level: "company",
    probe: "missing-baseline",
    note: "Delivery speed target with no current measurement.",
    input: {
      ambition:
        "Get spare parts to customers faster than any competitor in the country. We do not track delivery time from order to dock today.",
      spaceName: null,
      existingTitles: ["Open a second distribution centre"],
    },
  },
  {
    id: "B1-16",
    industry: "manufacturing",
    function: "operations",
    level: "individual",
    probe: "vague",
    note: "Personal goal about being better, with nothing to count.",
    input: {
      ambition: "Be a better planner and run smoother shifts",
      spaceName: "Plant 2 Production",
      existingTitles: [],
    },
  },
  {
    id: "B1-17",
    industry: "saas",
    function: "product",
    level: "team",
    probe: "output-not-outcome",
    note: "Features to ship named as the goal.",
    input: {
      ambition:
        "Ship the new dashboard, the mobile widget and the export feature before the quarter ends.",
      spaceName: "Core Product",
      existingTitles: ["Reduce time to first report"],
    },
  },
  {
    id: "B1-18",
    industry: "saas",
    function: "product",
    level: "company",
    probe: "well-formed",
    note: "Retention outcome with numbers a model can reuse.",
    input: {
      ambition:
        "Only 34% of new accounts are still active after 8 weeks. We want 50% of them active at week 8 by the end of the quarter.",
      spaceName: null,
      existingTitles: [],
    },
  },
  {
    id: "B1-19",
    industry: "saas",
    function: "product",
    level: "individual",
    probe: "too-many-krs",
    note: "A product manager lists a full year of wishes.",
    input: {
      ambition:
        "This quarter I want to run 15 interviews, cut the backlog by half, publish a roadmap, rewrite the pricing page, launch two experiments, train the team on discovery and improve NPS.",
      spaceName: "Core Product",
      existingTitles: [],
    },
  },
  {
    id: "B1-20",
    industry: "retail",
    function: "marketing",
    level: "team",
    probe: "activity-shaped",
    note: "Content calendar and campaign tasks as the ambition.",
    input: {
      ambition:
        "Publish four blog posts a month, run three webinars, post daily on social media and send a weekly newsletter.",
      spaceName: "Growth Marketing",
      existingTitles: [],
    },
  },
  {
    id: "B1-21",
    industry: "manufacturing",
    function: "marketing",
    level: "company",
    probe: "vague",
    note: "Brand aspiration with no observable result.",
    input: {
      ambition:
        "Build a brand that distributors and buyers trust on first contact",
      spaceName: null,
      existingTitles: ["Enter the Indonesian market"],
    },
  },
  {
    id: "B1-22",
    industry: "health_care",
    function: "marketing",
    level: "individual",
    probe: "missing-baseline",
    note: "Spanish request: lead growth with no starting figure.",
    input: {
      ambition:
        "Quiero que muchos más pacientes reserven cita a través de mis campañas de correo de la clínica, pero no sé cuántos reservan ahora.",
      spaceName: "Comunicación con Pacientes",
      existingTitles: [],
      locale: "es",
    },
  },
  {
    id: "B1-23",
    industry: "nonprofit",
    function: "operations",
    level: "company",
    probe: "output-not-outcome",
    note: "A charity counts events and leaflets instead of the benefit to people.",
    input: {
      ambition:
        "Hold 20 community events, distribute 10,000 leaflets and open two new drop-in centres this year.",
      spaceName: null,
      existingTitles: [],
    },
  },
  {
    id: "B1-24",
    industry: "nonprofit",
    function: "marketing",
    level: "team",
    probe: "well-formed",
    note: "Fundraising with a known baseline and a clear target.",
    input: {
      ambition:
        "Our monthly donors number 840 and we lose about 6% of them every quarter. We want to reach 1,100 monthly donors with churn under 4%.",
      spaceName: "Fundraising",
      existingTitles: [],
    },
  },
  {
    id: "B1-25",
    industry: "health_care",
    function: "clinical",
    level: "individual",
    probe: "vague",
    note: "French request: volunteer coordination with no measure.",
    input: {
      ambition:
        "Je veux mieux coordonner les infirmiers de la clinique et améliorer l'ambiance dans l'équipe.",
      spaceName: "Soins infirmiers",
      existingTitles: [],
      locale: "fr",
    },
  },
  {
    id: "B1-26",
    industry: "school",
    function: "education",
    level: "company",
    probe: "missing-baseline",
    note: "Indonesian request: attendance and results, no current figures.",
    input: {
      ambition:
        "Kami ingin siswa lebih rajin hadir dan nilai ujian nasional naik. Kami belum punya data kehadiran yang rapi.",
      spaceName: null,
      existingTitles: [],
      locale: "id",
    },
  },
  {
    id: "B1-27",
    industry: "school",
    function: "education",
    level: "team",
    probe: "activity-shaped",
    note: "Indonesian request: teacher tasks listed as the goal.",
    input: {
      ambition:
        "Tim guru matematika akan membuat 30 soal latihan, mengadakan dua rapat per bulan dan memeriksa semua buku catatan siswa.",
      spaceName: "Departemen Matematika",
      existingTitles: [],
      locale: "id",
    },
  },
  {
    id: "B1-28",
    industry: "school",
    function: "education",
    level: "individual",
    probe: "well-formed",
    note: "A teacher with a clear reading outcome and numbers.",
    input: {
      ambition:
        "In my Year 4 class, 9 of 28 children read at grade level. By the end of term I want at least 20 of 28 reading at grade level.",
      spaceName: "Year 4",
      existingTitles: [],
    },
  },
  {
    id: "B1-29",
    industry: "health_care",
    function: "clinical",
    level: "team",
    probe: "too-many-krs",
    note: "Ward manager lists every quality indicator at once.",
    input: {
      ambition:
        "Raise ward quality: falls, pressure injuries, infection rate, discharge time, readmissions, patient satisfaction, nurse overtime and medication errors.",
      spaceName: "Medical Ward 3",
      existingTitles: ["Reduce bed turnaround time"],
    },
  },
  {
    id: "B1-30",
    industry: "health_care",
    function: "operations",
    level: "company",
    probe: "output-not-outcome",
    note: "Spanish request: buildings and equipment named instead of patient results.",
    input: {
      ambition:
        "Inaugurar el nuevo pabellón, comprar dos equipos de resonancia y contratar a 40 enfermeras este año.",
      spaceName: null,
      existingTitles: [],
      locale: "es",
    },
  },
];
