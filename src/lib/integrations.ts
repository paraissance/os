import "server-only";
import { envStatus } from "@/lib/env";

export type IntegrationStatus = "connected" | "not_configured" | "planned";

export type Integration = {
  id: string;
  name: string;
  category: "AI" | "Code & hosting" | "Websites" | "Social" | "Analytics" | "Messaging" | "Tools";
  phase: number;
  description: string;
  status: IntegrationStatus;
  /** Environment variables the integration reads. Names only, never values. */
  envVars: string[];
  setup: string;
};

/**
 * Status comes from real configuration, never from sample data. Phase 1 has
 * one live integration (Anthropic); the rest are listed so the plan is
 * visible, and each is marked planned until its phase ships.
 */
export function listIntegrations(): Integration[] {
  const env = envStatus();
  return [
    {
      id: "anthropic",
      name: "Anthropic Claude",
      category: "AI",
      phase: 1,
      description: "Powers Jody Core in AI Command.",
      status: env.anthropic ? "connected" : "not_configured",
      envVars: ["ANTHROPIC_API_KEY", "AI_MODEL (optional)"],
      setup: "Create an API key at console.anthropic.com, add it as ANTHROPIC_API_KEY, then restart or redeploy.",
    },
    {
      id: "os-analytics",
      name: "OS Analytics",
      category: "Analytics",
      phase: 1,
      description:
        "Optional. Adds live numbers from the WordPress plugin to each business: leads, pipeline, marketing spend, social, campaigns and tasks. Read-only. Business details work without it.",
      status: env.osAnalytics ? "connected" : "not_configured",
      envVars: ["OS_ANALYTICS_URL", "OS_ANALYTICS_KEY"],
      setup:
        "Install OS Analytics 1.3.0+ on the WordPress site, then Settings → JodyOS connection → Generate key. Add the endpoint and key in Vercel and redeploy.",
    },
    {
      id: "openai",
      name: "OpenAI",
      category: "AI",
      phase: 2,
      description: "Second AI provider behind the same provider interface.",
      status: "planned",
      envVars: ["OPENAI_API_KEY"],
      setup: "Arrives with the provider abstraction in Phase 2.",
    },
    {
      id: "github",
      name: "GitHub",
      category: "Code & hosting",
      phase: 3,
      description: "Repositories, commits and pull requests for your sites.",
      status: "planned",
      envVars: ["GITHUB_TOKEN"],
      setup: "Phase 3, first integration: a fine-grained token limited to the repos JodyOS should see.",
    },
    {
      id: "vercel",
      name: "Vercel",
      category: "Code & hosting",
      phase: 3,
      description: "Deployments and their status, e.g. McNamer's latest deploy.",
      status: "planned",
      envVars: ["VERCEL_TOKEN"],
      setup: "Phase 3, after GitHub: a scoped Vercel access token.",
    },
    {
      id: "wordpress",
      name: "WordPress",
      category: "Websites",
      phase: 3,
      description: "Site health, posts and updates on WordPress sites.",
      status: "planned",
      envVars: [],
      setup: "Phase 3: an Application Password per site, stored encrypted per website rather than in env.",
    },
    {
      id: "blotato",
      name: "Blotato",
      category: "Social",
      phase: 1,
      description: "Social Media page: each brand's accounts, scheduled and published posts and videos, and their numbers. Read-only; posting from JodyOS comes later.",
      status: env.blotato ? "connected" : "not_configured",
      envVars: ["BLOTATO_API_KEY"],
      setup: "In Blotato: Settings → API → copy the key. In Vercel add it as BLOTATO_API_KEY and redeploy.",
    },
    {
      id: "site-routine",
      name: "Claude Code (website edits)",
      category: "Websites",
      phase: 1,
      description: "Websites page: type a change, and a Claude Code routine makes it in that site's code on your Claude plan, then opens a pull request with a preview.",
      status: env.siteRoutine ? "connected" : "not_configured",
      envVars: ["SITE_ROUTINE_ID", "SITE_ROUTINE_TOKEN"],
      setup:
        "On claude.ai/code create a routine with the website repositories, add an API trigger and generate its token. In Vercel add the routine's id (trig_…) as SITE_ROUTINE_ID and the token as SITE_ROUTINE_TOKEN, and redeploy.",
    },
    {
      id: "campaign-routine",
      name: "Claude Code (Blotato campaigns)",
      category: "Social",
      phase: 1,
      description:
        "Social Media page: \"Run a campaign week\" starts a Claude Code routine that runs the weekly campaign program (paraissance/Blotato-Compain): fresh posts, photo cards and videos, scheduled into Blotato.",
      status: env.campaignRoutine ? "connected" : "not_configured",
      envVars: ["CAMPAIGN_ROUTINE_ID", "CAMPAIGN_ROUTINE_TOKEN"],
      setup:
        "On claude.ai/code create a routine on paraissance/Blotato-Compain, with BLOTATO_API_KEY, PEXELS_API_KEY and ANTHROPIC_API_KEY in its environment. Add an API trigger and generate its token. In Vercel add the routine's id (trig_…) as CAMPAIGN_ROUTINE_ID and the token as CAMPAIGN_ROUTINE_TOKEN, and redeploy.",
    },
    {
      id: "meta-ads",
      name: "Facebook ads",
      category: "Analytics",
      phase: 1,
      description: "Each business's dashboard page: its campaigns over the last 7 or 30 days, from spend to link clicks, site visits and conversions. Read-only.",
      status: env.metaAds ? "connected" : "not_configured",
      envVars: ["META_ADS_TOKEN", "META_AD_ACCOUNTS"],
      setup:
        "In Meta Business Settings → Users → System users: add one, give it the ad accounts (View performance), and generate a token with ads_read. In Vercel add it as META_ADS_TOKEN, and META_AD_ACCOUNTS as business-short-name=ad-account-id pairs separated by commas. Redeploy.",
    },
    {
      id: "webinarjam",
      name: "WebinarJam",
      category: "Analytics",
      phase: 1,
      description: "Scorecards page: how many registered for the webinar and how many came, week by week. Read-only.",
      status: env.webinarJam ? "connected" : "not_configured",
      envVars: ["WEBINARJAM_API_KEY"],
      setup: "Ask WebinarJam for API access (their help page has the request form). When they send the key, add it in Vercel as WEBINARJAM_API_KEY and redeploy.",
    },
    {
      id: "kajabi",
      name: "Kajabi",
      category: "Analytics",
      phase: 1,
      description: "Scorecards page: paid sales of the offers you choose, week by week. Read-only.",
      status: env.kajabi ? "connected" : "not_configured",
      envVars: ["KAJABI_CLIENT_ID", "KAJABI_CLIENT_SECRET"],
      setup:
        "In the Kajabi Admin Portal → User API Keys, create a key that can only view offers, purchases and transactions. In Vercel add its client id as KAJABI_CLIENT_ID and its secret as KAJABI_CLIENT_SECRET, and redeploy.",
    },
    {
      id: "ga4",
      name: "Google Analytics 4",
      category: "Analytics",
      phase: 3,
      description: "Users, sessions, sources, top pages and conversions per site.",
      status: "planned",
      envVars: ["GOOGLE_SERVICE_ACCOUNT_JSON"],
      setup: "Phase 3: a service account with Viewer access to each GA4 property.",
    },
    {
      id: "email",
      name: "Email (Resend)",
      category: "Messaging",
      phase: 1,
      description: "Sends the 6-digit sign-in codes. Notifications and reports by email come later, in Phase 4.",
      status: env.email ? "connected" : "not_configured",
      envVars: ["RESEND_API_KEY", "EMAIL_FROM"],
      setup:
        'Create an account at resend.com, add your domain and the DNS records it shows, then create an API key. In Vercel add RESEND_API_KEY and EMAIL_FROM (like "JodyOS <login@yourdomain.com>", on that domain) and redeploy.',
    },
    {
      id: "mcp",
      name: "MCP servers",
      category: "Tools",
      phase: 6,
      description: "Plug external tool servers into the tool registry.",
      status: "planned",
      envVars: [],
      setup: "Phase 6.",
    },
  ];
}
