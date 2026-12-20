/**
 * The JodyOS module map: one list drives the Others page and the "coming in
 * Phase N" pages, so a module goes live by flipping its `phase` once its
 * real page replaces the placeholder. The sidebar itself has a fixed set of
 * main places (see src/components/shell/app-shell.tsx).
 */
export type ModuleGroup = "Core" | "Business" | "Operations" | "System";

export type ModuleDef = {
  id: string;
  label: string;
  href: string;
  group: ModuleGroup;
  /** The phase that delivers the module; 1 = available now. */
  phase: 1 | 2 | 3 | 4 | 5 | 6;
  summary: string;
  planned: string[];
};

export const PHASES: Record<ModuleDef["phase"], string> = {
  1: "Foundation",
  2: "Jody Core",
  3: "Integrations",
  4: "Automation",
  5: "Agents",
  6: "Advanced",
};

export const MODULES: ModuleDef[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    href: "/",
    group: "Core",
    phase: 1,
    summary: "Every business at a glance, and what needs attention.",
    planned: [],
  },
  {
    id: "command",
    label: "AI Command",
    href: "/command",
    group: "Core",
    phase: 1,
    summary: "Talk to Jody Core. Phase 1 is chat; tools, planning and permissions arrive in Phase 2.",
    planned: [
      "Understand, plan, pick a tool, check permissions, execute, verify, log, respond",
      "Confirmation prompts for write and destructive actions",
    ],
  },
  {
    id: "businesses",
    label: "Businesses",
    href: "/businesses",
    group: "Business",
    phase: 1,
    summary: "Every business: details, websites and renewals, links, common questions and subscriptions. Optional live numbers from OS Analytics.",
    planned: [],
  },
  {
    id: "websites",
    label: "Websites",
    href: "/websites",
    group: "Business",
    phase: 1,
    summary: "The websites you work on, with links to visit them and to where they're edited. Deploy and health status arrive in Phase 3.",
    planned: [
      "Status and last deploy pulled live from GitHub and Vercel (Phase 3)",
      "Site health, uptime and SEO per site (Phase 3)",
    ],
  },
  {
    id: "social",
    label: "Social Media",
    href: "/social",
    group: "Business",
    phase: 1,
    summary: "Each brand's social accounts, calendar, posts, videos and numbers, from Blotato. Creating and scheduling posts from JodyOS comes later.",
    planned: [
      "Create, schedule and reschedule posts from JodyOS (Phase 3)",
      "Comments and direct messages in one place (Phase 3)",
    ],
  },
  {
    id: "scorecards",
    label: "Scorecards",
    href: "/scorecards",
    group: "Business",
    phase: 1,
    summary: "The Investor Agent webinar week by week: registrations, attendance and sales against the goal, live from WebinarJam and Kajabi.",
    planned: [
      "Opt-ins from each Live, member onboarding and retention",
      "Ad spend to lead to sale, by business",
      "Partners and affiliates, and one timeline per client",
    ],
  },
  {
    id: "spending",
    label: "Spendings",
    href: "/spending",
    group: "Business",
    phase: 1,
    summary: "What is paid to Claude: the Chat & Code subscription and the Console API, from their invoices.",
    planned: [],
  },
  {
    id: "analytics",
    label: "AI & Analytics",
    href: "/analytics",
    group: "Core",
    phase: 1,
    summary: "Jody Core, each business's website AI agent (what it says, knows and won't do), and leads per business when OS Analytics is connected.",
    planned: [
      "Website traffic from Google Analytics 4: users, sessions, sources, top pages, conversions (Phase 3)",
      "Trends and period comparisons (Phase 3)",
    ],
  },
  {
    id: "tasks",
    label: "Tasks",
    href: "/tasks",
    group: "Operations",
    phase: 2,
    summary: "Work items Jody Core creates, runs and reports on.",
    planned: [
      "Title, description, business, project, priority, dates, tools, history",
      "Pending, Running, Waiting, Completed, Failed, Cancelled",
    ],
  },
  {
    id: "automations",
    label: "Automations",
    href: "/automations",
    group: "Operations",
    phase: 4,
    summary: "Scheduled, recurring and conditional jobs with monitoring and notifications.",
    planned: ["Scheduler and recurring tasks", "Conditions and monitors", "Notifications and run history"],
  },
  {
    id: "agents",
    label: "Agents",
    href: "/agents",
    group: "Operations",
    phase: 5,
    summary: "Specialist agents coordinated by Jody Core, sharing the same tools, permissions and logs.",
    planned: ["SEO, Website, Social, Analytics, Content and Reporting agents", "One permission model and audit trail"],
  },
  {
    id: "memory",
    label: "Memory",
    href: "/memory",
    group: "Operations",
    phase: 2,
    summary: "What Jody Core remembers about you, each business, project and task.",
    planned: ["User, business, project and task memory", "Review and edit what is remembered", "No complex RAG in v1"],
  },
  {
    id: "activity",
    label: "Activity",
    href: "/activity",
    group: "System",
    phase: 1,
    summary: "The audit trail: every request, decision, tool call, result and error.",
    planned: [],
  },
  {
    id: "integrations",
    label: "Integrations",
    href: "/integrations",
    group: "System",
    phase: 1,
    summary: "Connected services and what each one is allowed to do.",
    planned: [],
  },
  {
    id: "settings",
    label: "Settings",
    href: "/settings",
    group: "System",
    phase: 1,
    summary: "Profile, AI behaviour, password and super admin access.",
    planned: [],
  },
];


export function getModule(id: string): ModuleDef {
  const m = MODULES.find((x) => x.id === id);
  if (!m) throw new Error(`Unknown module: ${id}`);
  return m;
}
