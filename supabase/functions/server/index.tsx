import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import { createClient } from "jsr:@supabase/supabase-js@2.49.8";
import * as kv from "./kv_store.tsx";

const app = new Hono();

app.use("*", logger(console.log));
app.use(
  "/*",
  cors({
    origin: "*",
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 600,
  })
);

// --- Helpers ---

const supabaseAdmin = () =>
  createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

async function getUserId(c: any): Promise<string | null> {
  const token = c.req.header("Authorization")?.split(" ")[1];
  if (!token) return null;
  try {
    const { data, error } = await supabaseAdmin().auth.getUser(token);
    if (error || !data?.user?.id) return null;
    return data.user.id;
  } catch {
    return null;
  }
}

// --- Health ---
app.get("/make-server-5ad39949/health", (c) => c.json({ status: "ok" }));

// --- Auth: Signup ---
app.post("/make-server-5ad39949/auth/signup", async (c) => {
  try {
    const { email, password, name } = await c.req.json();
    if (!email || !password) {
      return c.json({ error: "Email and password are required" }, 400);
    }
    const sb = supabaseAdmin();
    const { data, error } = await sb.auth.admin.createUser({
      email,
      password,
      user_metadata: { name: name || "" },
      // Automatically confirm the user's email since an email server hasn't been configured.
      email_confirm: true,
    });
    if (error) {
      console.log(`Signup error for ${email}: ${error.message}`);
      return c.json({ error: error.message }, 400);
    }
    // Initialize default user data
    const userId = data.user.id;
    await kv.mset(
      [
        `user:${userId}:stats`,
        `user:${userId}:settings`,
        `user:${userId}:frequency`,
        `user:${userId}:campaigns`,
        `user:${userId}:scheduled`,
      ],
      [
        { totalSent: 0, totalOpened: 0, totalReplies: 0, contactsLoaded: 0, emailsQueued: 0, lastSentAt: null, dailyLog: [] },
        { scriptUrl: "", senderName: name || "Hermes", connectedAt: null, sheetUrl: "", claudeApiKey: "" },
        { steps: [{ value: 3 }, { value: 4 }, { value: 5 }], dailyLimit: 100 },
        [],
        [],
      ]
    );
    return c.json({ success: true, userId });
  } catch (err: any) {
    console.log(`Signup exception: ${err.message}`);
    return c.json({ error: `Signup failed: ${err.message}` }, 500);
  }
});

// --- Data: Get all user data ---
app.get("/make-server-5ad39949/data", async (c) => {
  const userId = await getUserId(c);
  if (!userId) return c.json({ error: "Unauthorized" }, 401);
  try {
    const keys = [
      `user:${userId}:stats`,
      `user:${userId}:settings`,
      `user:${userId}:frequency`,
      `user:${userId}:campaigns`,
      `user:${userId}:scheduled`,
    ];
    const [stats, settings, frequency, campaigns, scheduled] = await kv.mget(keys);
    return c.json({ stats, settings, frequency, campaigns, scheduled });
  } catch (err: any) {
    console.log(`Data fetch error for user ${userId}: ${err.message}`);
    return c.json({ error: `Failed to load data: ${err.message}` }, 500);
  }
});

// --- Data: Save a specific slice ---
app.put("/make-server-5ad39949/data/:slice", async (c) => {
  const userId = await getUserId(c);
  if (!userId) return c.json({ error: "Unauthorized" }, 401);
  const slice = c.req.param("slice");
  const validSlices = ["stats", "settings", "frequency", "campaigns", "scheduled"];
  if (!validSlices.includes(slice)) {
    return c.json({ error: `Invalid data slice: ${slice}` }, 400);
  }
  try {
    const body = await c.req.json();
    await kv.set(`user:${userId}:${slice}`, body);
    return c.json({ success: true });
  } catch (err: any) {
    console.log(`Data save error for user ${userId}/${slice}: ${err.message}`);
    return c.json({ error: `Failed to save ${slice}: ${err.message}` }, 500);
  }
});

// --- Campaigns: Record a send event ---
app.post("/make-server-5ad39949/campaigns/record", async (c) => {
  const userId = await getUserId(c);
  if (!userId) return c.json({ error: "Unauthorized" }, 401);
  try {
    const { contacts } = await c.req.json(); // array of { name, email, company, subject, sentAt, status }
    const existing = (await kv.get(`user:${userId}:campaigns`)) || [];
    const updated = [
      ...existing,
      ...contacts.map((ct: any) => ({
        ...ct,
        id: crypto.randomUUID(),
        sentAt: ct.sentAt || new Date().toISOString(),
        status: ct.status || "sent",
        respondedAt: null,
        responseSpeed: null,
        enthusiasm: null,
      })),
    ];
    await kv.set(`user:${userId}:campaigns`, updated);
    return c.json({ success: true, total: updated.length });
  } catch (err: any) {
    console.log(`Campaign record error for user ${userId}: ${err.message}`);
    return c.json({ error: `Failed to record campaign: ${err.message}` }, 500);
  }
});

// --- Campaigns: Update contact response ---
app.put("/make-server-5ad39949/campaigns/respond", async (c) => {
  const userId = await getUserId(c);
  if (!userId) return c.json({ error: "Unauthorized" }, 401);
  try {
    const { contactId, respondedAt, enthusiasm } = await c.req.json();
    const campaigns = (await kv.get(`user:${userId}:campaigns`)) || [];
    const idx = campaigns.findIndex((ct: any) => ct.id === contactId);
    if (idx === -1) return c.json({ error: "Contact not found" }, 404);

    const sentTime = new Date(campaigns[idx].sentAt).getTime();
    const respondTime = new Date(respondedAt || Date.now()).getTime();
    const diffHours = Math.round((respondTime - sentTime) / (1000 * 60 * 60) * 10) / 10;

    campaigns[idx] = {
      ...campaigns[idx],
      status: "replied",
      respondedAt: respondedAt || new Date().toISOString(),
      responseSpeed: diffHours,
      enthusiasm: enthusiasm || "neutral",
    };
    await kv.set(`user:${userId}:campaigns`, campaigns);
    return c.json({ success: true });
  } catch (err: any) {
    console.log(`Campaign respond error for user ${userId}: ${err.message}`);
    return c.json({ error: `Failed to update response: ${err.message}` }, 500);
  }
});

// --- Campaigns: Analyze reply enthusiasm with Claude ---
app.post("/make-server-5ad39949/campaigns/analyze", async (c) => {
  const userId = await getUserId(c);
  if (!userId) return c.json({ error: "Unauthorized" }, 401);
  try {
    const { replyText } = await c.req.json();
    if (!replyText?.trim()) {
      return c.json({ error: "Reply text is required" }, 400);
    }

    // Get user's Claude API key from settings
    const settings = await kv.get(`user:${userId}:settings`);
    const apiKey = settings?.claudeApiKey;
    if (!apiKey) {
      return c.json({ error: "Claude API key not configured. Add it in Settings." }, 400);
    }

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 1024,
        messages: [
          {
            role: "user",
            content: `You are analyzing a reply to a cold outreach/sales email. Classify the enthusiasm level of this reply as exactly one of: hot, warm, neutral, cold.

Definitions:
- hot: Clearly interested, asks for a meeting/call, wants to learn more, expresses excitement
- warm: Positive tone, open to discussion but not committing, says "maybe" or "send more info"
- neutral: Acknowledges the email but noncommittal, generic "thanks", forwarding to someone else
- cold: Not interested, asks to be removed, negative tone, "not a fit", no response substance

Reply text:
"""
${replyText}
"""

Respond with ONLY a JSON object: {"enthusiasm":"hot|warm|neutral|cold","reason":"one sentence explanation"}`,
          },
        ],
      }),
    });

    if (!response.ok) {
      const errBody = await response.text();
      console.log(`Claude API error: ${response.status} ${errBody}`);
      return c.json({ error: `Claude API error: ${response.status}` }, 502);
    }

    const result = await response.json();
    const text = result.content?.[0]?.text || "";
    
    // Parse JSON from Claude's response
    const jsonMatch = text.match(/\{[\s\S]*?\}/);
    if (!jsonMatch) {
      return c.json({ error: "Could not parse Claude response" }, 500);
    }
    const parsed = JSON.parse(jsonMatch[0]);
    const validLevels = ["hot", "warm", "neutral", "cold"];
    if (!validLevels.includes(parsed.enthusiasm)) {
      parsed.enthusiasm = "neutral";
    }

    return c.json({ enthusiasm: parsed.enthusiasm, reason: parsed.reason || "" });
  } catch (err: any) {
    console.log(`Analyze error for user ${userId}: ${err.message}`);
    return c.json({ error: `Analysis failed: ${err.message}` }, 500);
  }
});

// --- Campaigns: Get today's sent count ---
app.get("/make-server-5ad39949/campaigns/daily-count", async (c) => {
  const userId = await getUserId(c);
  if (!userId) return c.json({ error: "Unauthorized" }, 401);
  try {
    const campaigns: any[] = (await kv.get(`user:${userId}:campaigns`)) || [];
    const today = new Date().toISOString().slice(0, 10);
    const sentToday = campaigns.filter(
      (ct: any) => ct.sentAt && ct.sentAt.slice(0, 10) === today
    ).length;
    const frequency = (await kv.get(`user:${userId}:frequency`)) || { dailyLimit: 100 };
    return c.json({ sentToday, dailyLimit: frequency.dailyLimit || 100 });
  } catch (err: any) {
    console.log(`Daily count error for user ${userId}: ${err.message}`);
    return c.json({ error: `Failed to get daily count: ${err.message}` }, 500);
  }
});

// --- Campaigns: Schedule follow-up emails ---
app.post("/make-server-5ad39949/campaigns/schedule", async (c) => {
  const userId = await getUserId(c);
  if (!userId) return c.json({ error: "Unauthorized" }, 401);
  try {
    const { emails } = await c.req.json();
    // emails: array of { name, email, company, subject, body, scheduledFor, stepNumber }
    const existing: any[] = (await kv.get(`user:${userId}:scheduled`)) || [];
    const newEntries = emails.map((e: any) => ({
      ...e,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      status: "pending", // pending | sent | failed | cancelled
    }));
    await kv.set(`user:${userId}:scheduled`, [...existing, ...newEntries]);
    return c.json({ success: true, scheduled: newEntries.length });
  } catch (err: any) {
    console.log(`Schedule error for user ${userId}: ${err.message}`);
    return c.json({ error: `Failed to schedule emails: ${err.message}` }, 500);
  }
});

// --- Campaigns: Process due scheduled emails ---
app.post("/make-server-5ad39949/campaigns/process-scheduled", async (c) => {
  const userId = await getUserId(c);
  if (!userId) return c.json({ error: "Unauthorized" }, 401);
  try {
    const scheduled: any[] = (await kv.get(`user:${userId}:scheduled`)) || [];
    const campaigns: any[] = (await kv.get(`user:${userId}:campaigns`)) || [];
    const frequency = (await kv.get(`user:${userId}:frequency`)) || { dailyLimit: 100 };
    const settings = (await kv.get(`user:${userId}:settings`)) || {};

    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const dailyLimit = frequency.dailyLimit || 100;
    const sentToday = campaigns.filter((ct: any) => ct.sentAt && ct.sentAt.slice(0, 10) === today).length;
    const remaining = Math.max(0, dailyLimit - sentToday);

    if (remaining === 0) {
      return c.json({ success: true, processed: 0, message: "Daily limit reached" });
    }

    // Find due emails (scheduledFor <= now) that are still pending
    const due = scheduled.filter(
      (e: any) => e.status === "pending" && new Date(e.scheduledFor) <= now
    );
    const toProcess = due.slice(0, remaining);

    if (toProcess.length === 0) {
      return c.json({ success: true, processed: 0, message: "No emails due" });
    }

    // Check if contact already replied — skip follow-ups for those
    const repliedEmails = new Set(
      campaigns.filter((ct: any) => ct.status === "replied").map((ct: any) => ct.email)
    );

    const processedIds: string[] = [];
    const newCampaignEntries: any[] = [];
    const scriptUrl = settings.scriptUrl || "";

    for (const entry of toProcess) {
      // Skip if contact already replied
      if (repliedEmails.has(entry.email)) {
        // Mark as cancelled
        const idx = scheduled.findIndex((s: any) => s.id === entry.id);
        if (idx !== -1) scheduled[idx].status = "cancelled";
        processedIds.push(entry.id);
        continue;
      }

      let sendStatus = "sent";

      if (scriptUrl.trim()) {
        try {
          const res = await fetch(scriptUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "sendEmails",
              emails: [{ to: entry.email, subject: entry.subject, body: entry.body, contactName: entry.name }],
              senderName: settings.senderName || "Hermes",
            }),
          });
          const data = await res.json();
          if (data.results?.[0]?.status === "failed") sendStatus = "failed";
        } catch (err: any) {
          console.log(`Failed to send scheduled email to ${entry.email}: ${err.message}`);
          sendStatus = "failed";
        }
      }
      // If no scriptUrl, mark as sent (demo mode)

      const idx = scheduled.findIndex((s: any) => s.id === entry.id);
      if (idx !== -1) scheduled[idx].status = sendStatus;
      processedIds.push(entry.id);

      if (sendStatus === "sent") {
        newCampaignEntries.push({
          id: crypto.randomUUID(),
          name: entry.name,
          email: entry.email,
          company: entry.company || "",
          subject: entry.subject,
          sentAt: new Date().toISOString(),
          status: "sent",
          respondedAt: null,
          responseSpeed: null,
          enthusiasm: null,
          stepNumber: entry.stepNumber || 1,
        });
      }
    }

    // Save updated scheduled list and new campaign entries
    await kv.set(`user:${userId}:scheduled`, scheduled);
    if (newCampaignEntries.length > 0) {
      await kv.set(`user:${userId}:campaigns`, [...campaigns, ...newCampaignEntries]);
    }

    return c.json({
      success: true,
      processed: processedIds.length,
      sent: newCampaignEntries.length,
      cancelled: processedIds.length - newCampaignEntries.length,
    });
  } catch (err: any) {
    console.log(`Process scheduled error for user ${userId}: ${err.message}`);
    return c.json({ error: `Failed to process scheduled emails: ${err.message}` }, 500);
  }
});

// --- Campaigns: Recalculate scheduled dates when frequency changes ---
app.post("/make-server-5ad39949/campaigns/recalculate-schedule", async (c) => {
  const userId = await getUserId(c);
  if (!userId) return c.json({ error: "Unauthorized" }, 401);
  try {
    const { steps } = await c.req.json(); // steps: [{ value: N }, ...] — the 3 cadence delays
    const scheduled: any[] = (await kv.get(`user:${userId}:scheduled`)) || [];
    const campaigns: any[] = (await kv.get(`user:${userId}:campaigns`)) || [];

    const stepValues = (steps || []).map((s: any) => s.value ?? s);
    if (stepValues.length < 3) {
      return c.json({ error: "Need 3 step values" }, 400);
    }

    // Group pending scheduled emails by contact email to find their original send time
    const pendingByEmail: Record<string, any[]> = {};
    for (const entry of scheduled) {
      if (entry.status !== "pending") continue;
      if (!pendingByEmail[entry.email]) pendingByEmail[entry.email] = [];
      pendingByEmail[entry.email].push(entry);
    }

    let updated = 0;

    for (const [email, entries] of Object.entries(pendingByEmail)) {
      // Find the original send time from campaigns (step 1)
      const original = campaigns
        .filter((ct: any) => ct.email === email && ct.status === "sent")
        .sort((a: any, b: any) => new Date(a.sentAt).getTime() - new Date(b.sentAt).getTime())[0];

      if (!original) continue;
      const baseTime = new Date(original.sentAt).getTime();

      // Sort entries by step number
      entries.sort((a: any, b: any) => (a.stepNumber || 2) - (b.stepNumber || 2));

      for (const entry of entries) {
        const step = (entry.stepNumber || 2) as number;
        // Calculate cumulative days: step 2 = delay[0], step 3 = delay[0]+delay[1], step 4 = delay[0]+delay[1]+delay[2]
        let cumulativeDays = 0;
        for (let i = 0; i < step - 1 && i < stepValues.length; i++) {
          cumulativeDays += stepValues[i];
        }
        const newDate = new Date(baseTime + cumulativeDays * 86400000).toISOString();
        // Update in the main scheduled array
        const idx = scheduled.findIndex((s: any) => s.id === entry.id);
        if (idx !== -1) {
          scheduled[idx].scheduledFor = newDate;
          updated++;
        }
      }
    }

    await kv.set(`user:${userId}:scheduled`, scheduled);
    return c.json({ success: true, updated });
  } catch (err: any) {
    console.log(`Recalculate schedule error for user ${userId}: ${err.message}`);
    return c.json({ error: `Failed to recalculate schedule: ${err.message}` }, 500);
  }
});

// --- Delete account data ---
app.delete("/make-server-5ad39949/data", async (c) => {
  const userId = await getUserId(c);
  if (!userId) return c.json({ error: "Unauthorized" }, 401);
  try {
    await kv.mdel([
      `user:${userId}:stats`,
      `user:${userId}:settings`,
      `user:${userId}:frequency`,
      `user:${userId}:campaigns`,
      `user:${userId}:scheduled`,
    ]);
    return c.json({ success: true });
  } catch (err: any) {
    console.log(`Data delete error for user ${userId}: ${err.message}`);
    return c.json({ error: `Failed to delete data: ${err.message}` }, 500);
  }
});

// --- Analyze contacts with Claude for personalized outreach ---
app.post("/make-server-5ad39949/analyze-contacts", async (c) => {
  try {
    const { contacts, claudeApiKey, senderName, companyDescription, emailTone, companyName } = await c.req.json();
    console.log(`analyze-contacts called: ${contacts?.length} contacts, sender=${senderName}, tone=${emailTone}, hasKey=${!!claudeApiKey}`);
    if (!contacts?.length) {
      return c.json({ error: "No contacts provided" }, 400);
    }

    const apiKey = claudeApiKey;
    if (!apiKey) {
      return c.json({ error: "Claude API key not provided." }, 400);
    }

    const sender = senderName || "Hermes";
    const senderSignoff = companyName ? `Best,\n${sender}\n${companyName}` : `Best,\n${sender}`;
    const toneInstruction = emailTone ? `Use a ${emailTone} tone throughout.` : "";
    const companyCtx = companyDescription ? `\nAbout the sender's company: ${companyDescription}` : "";

    // Process contacts in batches of 10 to handle large lists
    const BATCH_SIZE = 10;
    const allSuggestions: any[] = [];

    // Helper to process a single batch
    const processBatch = async (batch: any[], batchIndex: number) => {
      const contactList = batch.map((c: any, i: number) => 
        `${i + 1}. Name: ${c.name || "(unknown)"}, Email: ${c.email}, Company: ${c.company || "(unknown)"}${c.investmentFocus ? `, Focus: ${c.investmentFocus}` : ""}${c.knownPortfolio ? `, Portfolio: ${c.knownPortfolio}` : ""}${c.whyGoodFit ? `, Why Good Fit: ${c.whyGoodFit}` : ""}`
      ).join("\n");

      console.log(`Processing batch ${batchIndex + 1} (${batch.length} contacts)`);

      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: "claude-sonnet-4-6",
          max_tokens: 8192,
          messages: [
            {
              role: "user",
              content: `You are an expert cold outreach strategist. Generate personalized email outreach for each contact below. Each email should feel genuinely personal — reference the contact's company, role context, industry, portfolio companies, or investment focus where available. Vary the tone and angle across contacts. ${toneInstruction}${companyCtx}

CRITICAL REQUIREMENTS:
- Always greet the contact by their FIRST NAME (e.g. "Hi Sarah," not "Hi Sarah Chen,")
- Ensure perfect grammar, punctuation, and professional spelling throughout
- Sign off every email as "${senderSignoff}" (this is the sender's actual name and company — use it exactly)
- Do NOT use placeholder text like "[Your Name]" or "[Company]"
- Each email must be unique, well-structured, and read naturally
- Keep subject lines under 60 characters
- You MUST generate an email for EVERY contact listed below — do not skip any

Contacts:
${contactList}

For EACH contact, return a JSON object with these fields:
- contactName: string (full name as provided)
- company: string  
- email: string
- hook: string (1-2 sentence personalized opening that references something specific about their company or investment focus)
- tone: string (e.g. "Warm & consultative", "Direct & value-focused", "Casual & peer-to-peer")
- subjectLine: string (short, compelling, personalized — no generic clickbait)
- emailBody: string (plain text email body using newlines for paragraph breaks — NO HTML tags. Include greeting with first name, the hook, a clear value prop, a soft CTA for a brief chat, and sign off as "${senderSignoff}")

IMPORTANT: Return ONLY a valid JSON array of these objects. Do NOT wrap it in markdown code fences. No backticks, no \`\`\`json, just the raw JSON array starting with [ and ending with ].`,
            },
          ],
        }),
      });

      if (!response.ok) {
        const errBody = await response.text();
        console.log(`Claude API error batch ${batchIndex + 1}: ${response.status} ${errBody}`);
        throw new Error(`Claude API error ${response.status}: ${errBody.slice(0, 300)}`);
      }

      const result = await response.json();
      const text = (result.content?.[0]?.text || "").trim();

      // Robust JSON extraction: strip markdown fences, then find JSON array
      let cleaned = text;
      // Remove markdown code fences like ```json ... ``` or ``` ... ```
      const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (fenceMatch) {
        cleaned = fenceMatch[1].trim();
      }
      
      // Helper: fix unescaped newlines inside JSON string values
      // Claude often puts real newlines in emailBody which breaks JSON.parse
      const sanitizeJson = (str: string): string => {
        // Replace actual newlines inside JSON strings with \\n
        // Walk through chars tracking if we're inside a string
        let result = "";
        let inString = false;
        let escaped = false;
        for (let i = 0; i < str.length; i++) {
          const ch = str[i];
          if (escaped) {
            result += ch;
            escaped = false;
            continue;
          }
          if (ch === "\\") {
            result += ch;
            escaped = true;
            continue;
          }
          if (ch === '"') {
            inString = !inString;
            result += ch;
            continue;
          }
          if (inString && (ch === "\n" || ch === "\r")) {
            if (ch === "\r" && str[i + 1] === "\n") {
              result += "\\n";
              i++; // skip the \n after \r
            } else {
              result += "\\n";
            }
            continue;
          }
          result += ch;
        }
        return result;
      };

      // Try direct parse first
      try {
        const parsed = JSON.parse(cleaned);
        if (Array.isArray(parsed)) return parsed;
      } catch {}

      // Try with sanitized JSON (fix unescaped newlines in strings)
      try {
        const parsed = JSON.parse(sanitizeJson(cleaned));
        if (Array.isArray(parsed)) {
          console.log(`Batch ${batchIndex + 1}: parsed after sanitizing newlines`);
          return parsed;
        }
      } catch {}

      // Fallback: extract JSON array with regex
      const jsonMatch = cleaned.match(/\[[\s\S]*\]/);
      if (!jsonMatch) {
        console.log(`Could not parse Claude response for batch ${batchIndex + 1}. Raw text (first 800 chars): ${text.slice(0, 800)}`);
        throw new Error(`Could not parse Claude response for batch ${batchIndex + 1}`);
      }

      // Try raw extracted array, then sanitized version
      try {
        return JSON.parse(jsonMatch[0]);
      } catch {}

      try {
        const sanitized = sanitizeJson(jsonMatch[0]);
        const parsed = JSON.parse(sanitized);
        console.log(`Batch ${batchIndex + 1}: parsed extracted array after sanitizing`);
        return parsed;
      } catch (parseErr: any) {
        console.log(`JSON parse error batch ${batchIndex + 1}: ${parseErr.message}. Extracted (first 500): ${jsonMatch[0].slice(0, 500)}`);
        throw new Error(`Invalid JSON in Claude response for batch ${batchIndex + 1}`);
      }
    };

    // Build batches
    const batches: any[][] = [];
    for (let i = 0; i < contacts.length; i += BATCH_SIZE) {
      batches.push(contacts.slice(i, i + BATCH_SIZE));
    }

    // Process batches in parallel (max 3 concurrent to respect rate limits)
    const CONCURRENCY = 3;
    for (let i = 0; i < batches.length; i += CONCURRENCY) {
      const chunk = batches.slice(i, i + CONCURRENCY);
      const results = await Promise.all(
        chunk.map((batch, idx) => processBatch(batch, i + idx))
      );
      for (const r of results) {
        allSuggestions.push(...r);
      }
    }

    return c.json({ success: true, suggestions: allSuggestions });
  } catch (err: any) {
    console.log(`Analyze contacts error: ${err.message}`);
    return c.json({ error: `Contact analysis failed: ${err.message}` }, 500);
  }
});

// --- Proxy: Google Apps Script (bypass CORS) ---
app.post("/make-server-5ad39949/proxy/apps-script", async (c) => {
  try {
    const { scriptUrl, action, sheetUrl, payload } = await c.req.json();
    if (!scriptUrl?.trim()) {
      return c.json({ error: "No Apps Script URL provided" }, 400);
    }

    let res: Response;
    if (action === "readSheet") {
      const url = `${scriptUrl}?action=readSheet&sheetUrl=${encodeURIComponent(sheetUrl || "")}`;
      console.log(`Proxying GET to Apps Script: ${url}`);
      res = await fetch(url, { method: "GET", redirect: "follow" });
    } else if (action === "sendEmails") {
      console.log(`Proxying POST to Apps Script for sendEmails`);
      res = await fetch(scriptUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        redirect: "follow",
      });
    } else if (action === "ping") {
      const url = `${scriptUrl}?action=ping`;
      console.log(`Proxying GET to Apps Script for ping`);
      res = await fetch(url, { method: "GET", redirect: "follow" });
    } else {
      return c.json({ error: `Unknown action: ${action}` }, 400);
    }

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.log(`Apps Script returned ${res.status}: ${text}`);
      return c.json({ error: `Apps Script returned ${res.status}: ${text}` }, 502);
    }

    const data = await res.json();
    return c.json(data);
  } catch (err: any) {
    console.log(`Apps Script proxy error: ${err.message}`);
    return c.json({ error: `Could not reach Apps Script: ${err.message}` }, 502);
  }
});

// --- Validate Claude API Key ---
app.post("/make-server-5ad39949/validate-claude-key", async (c) => {
  try {
    const { claudeApiKey } = await c.req.json();
    if (!claudeApiKey?.trim()) {
      return c.json({ valid: false, error: "No API key provided" }, 400);
    }

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": claudeApiKey.trim(),
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 1,
        messages: [{ role: "user", content: "hi" }],
      }),
    });

    if (response.ok) {
      return c.json({ valid: true });
    } else if (response.status === 401) {
      return c.json({ valid: false, error: "Invalid API key" });
    } else {
      // Rate limit or other non-auth errors mean the key itself is valid
      return c.json({ valid: true });
    }
  } catch (err: any) {
    console.log(`Claude key validation error: ${err.message}`);
    return c.json({ valid: false, error: err.message }, 500);
  }
});

// --- Read public Google Sheet as CSV (no Apps Script needed) ---
app.post("/make-server-5ad39949/read-public-sheet", async (c) => {
  try {
    const { sheetUrl } = await c.req.json();
    if (!sheetUrl?.trim()) {
      return c.json({ error: "No sheet URL provided" }, 400);
    }

    // Extract spreadsheet ID from various Google Sheets URL formats
    const match = sheetUrl.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
    if (!match) {
      return c.json({ error: "Could not extract spreadsheet ID from URL. Make sure it's a valid Google Sheets URL." }, 400);
    }
    const sheetId = match[1];

    // Extract optional gid (sheet tab ID) from URL
    const gidMatch = sheetUrl.match(/[#&?]gid=(\d+)/);
    const gid = gidMatch ? gidMatch[1] : "0";

    // Try multiple Google endpoints — xlsx files on Drive need different URLs than native Sheets
    const urls = [
      `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`,
      `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&gid=${gid}`,
      `https://docs.google.com/spreadsheets/d/${sheetId}/pub?output=csv&gid=${gid}`,
    ];

    let csvText = "";
    let lastError = "";

    for (const csvUrl of urls) {
      console.log(`Trying: ${csvUrl}`);
      try {
        const res = await fetch(csvUrl, { redirect: "follow" });
        if (!res.ok) {
          const text = await res.text().catch(() => "");
          lastError = `HTTP ${res.status} from ${csvUrl}: ${text.slice(0, 150)}`;
          console.log(lastError);
          continue;
        }
        const text = await res.text();
        // Check if we got HTML instead of CSV (auth redirect or error page)
        if (text.trim().startsWith("<!") || text.trim().startsWith("<html") || text.trim().startsWith("<HTML")) {
          lastError = `Got HTML instead of CSV from ${csvUrl}`;
          console.log(lastError);
          continue;
        }
        // Check it looks like valid CSV (has commas or quotes)
        if (text.trim().length > 0) {
          csvText = text;
          console.log(`Success with: ${csvUrl}`);
          break;
        }
      } catch (err: any) {
        lastError = `Fetch error for ${csvUrl}: ${err.message}`;
        console.log(lastError);
      }
    }

    if (!csvText) {
      console.log(`All CSV fetch attempts failed. Last error: ${lastError}`);
      return c.json({
        error: "Could not read the sheet. If this is an uploaded .xlsx file, please convert it first: File → Save as Google Sheets, then share that new file and use its URL instead."
      }, 400);
    }

    // Parse CSV properly handling quoted fields
    function parseCsvLine(line: string): string[] {
      const result: string[] = [];
      let current = "";
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            current += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === ',' && !inQuotes) {
          result.push(current.trim());
          current = "";
        } else {
          current += ch;
        }
      }
      result.push(current.trim());
      return result;
    }

    // Parse CSV
    const lines = csvText.split("\n").filter(l => l.trim());
    if (lines.length < 2) {
      return c.json({ error: "Sheet appears to be empty or has no data rows." }, 400);
    }

    const headers = parseCsvLine(lines[0]).map(h => h.replace(/^"|"$/g, "").trim());
    const rows = lines.slice(1).map(line => {
      const cells = parseCsvLine(line);
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => {
        obj[h] = (cells[i] || "").replace(/^"|"$/g, "").trim();
      });
      return obj;
    }).filter(row => Object.values(row).some(v => v)); // filter empty rows

    console.log(`Parsed ${rows.length} rows with headers: ${headers.join(", ")}`);
    return c.json({ success: true, headers, rows });
  } catch (err: any) {
    console.log(`Read public sheet error: ${err.message}`);
    return c.json({ error: `Failed to read sheet: ${err.message}` }, 500);
  }
});

Deno.serve(app.fetch);