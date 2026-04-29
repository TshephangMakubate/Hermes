// Google Apps Script API client for Project Hermes

export interface SheetContact {
  name: string;
  email: string;
  company: string;
  [key: string]: string;
}

export interface ReadSheetResponse {
  success?: boolean;
  error?: string;
  headers: string[];
  rows: Record<string, string>[];
  sheetName: string;
  totalRows: number;
}

export interface SendEmailPayload {
  to: string;
  subject: string;
  body: string;
  contactName: string;
}

export interface SendResult {
  email: string;
  status: "sent" | "failed";
  error?: string;
}

export interface SendEmailsResponse {
  success?: boolean;
  error?: string;
  sent: number;
  failed: number;
  results: SendResult[];
}

function guessColumn(headers: string[], keywords: string[]): string | undefined {
  const lower = headers.map((h) => h.toLowerCase().trim());
  for (const kw of keywords) {
    const idx = lower.findIndex((h) => h === kw);
    if (idx !== -1) return headers[idx];
  }
  for (const kw of keywords) {
    const idx = lower.findIndex((h) => h.includes(kw));
    if (idx !== -1) return headers[idx];
  }
  return undefined;
}

export async function pingScript(scriptUrl: string): Promise<boolean> {
  try {
    const res = await fetch(`${scriptUrl}?action=ping`);
    const data = await res.json();
    return data.status === "ok";
  } catch {
    return false;
  }
}

export async function readSheet(
  scriptUrl: string,
  sheetUrl: string
): Promise<{ contacts: SheetContact[]; headers: string[]; sheetName: string; raw: ReadSheetResponse }> {
  const res = await fetch(`${scriptUrl}?action=readSheet&sheetUrl=${encodeURIComponent(sheetUrl)}`);
  const data: ReadSheetResponse = await res.json();

  if (data.error) throw new Error(data.error);

  const nameCol = guessColumn(data.headers, ["name", "full name", "first name", "contact", "first_name"]);
  const emailCol = guessColumn(data.headers, ["email", "email address", "e-mail", "email_address"]);
  const companyCol = guessColumn(data.headers, ["company", "organization", "org"]);

  if (!emailCol) throw new Error("No email column found in the sheet.");

  const contacts: SheetContact[] = data.rows
    .filter((r) => r[emailCol] && r[emailCol].includes("@"))
    .map((r) => ({
      name: nameCol ? r[nameCol] || "" : "",
      email: r[emailCol],
      company: companyCol ? r[companyCol] || "" : "",
    }));

  return { contacts, headers: data.headers, sheetName: data.sheetName, raw: data };
}

export async function sendEmails(
  scriptUrl: string,
  emails: SendEmailPayload[],
  senderName: string,
  sheetUrl?: string
): Promise<SendEmailsResponse> {
  const res = await fetch(scriptUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "sendEmails",
      emails,
      senderName,
      sheetUrl,
    }),
  });
  const data: SendEmailsResponse = await res.json();
  if (data.error) throw new Error(data.error);
  return data;
}

// --- MOCK / DEMO MODE ---
// Used when no Apps Script URL is configured

const DEMO_CONTACTS: SheetContact[] = [
  { name: "Sarah Chen", email: "sarah.chen@acmecorp.com", company: "Acme Corp" },
  { name: "Marcus Johnson", email: "m.johnson@techflow.io", company: "TechFlow" },
  { name: "Elena Rodriguez", email: "elena@brightpath.co", company: "BrightPath" },
  { name: "James Park", email: "james.park@novahq.com", company: "Nova HQ" },
  { name: "Priya Patel", email: "priya@scaleup.dev", company: "ScaleUp" },
  { name: "Tom Williams", email: "info@genericbiz.com", company: "Generic Biz" },
  { name: "Lisa Wang", email: "lisa.w@gmail.com", company: "Freelance" },
  { name: "", email: "contact@unknownco.com", company: "Unknown Co" },
  { name: "David Kim", email: "david@cloudnine.ai", company: "CloudNine AI" },
  { name: "Anna Foster", email: "anna.foster@relayhq.com", company: "Relay HQ" },
  { name: "Mike Chen", email: "sarah.chen@acmecorp.com", company: "Acme Corp" }, // duplicate
  { name: "Support Team", email: "support@helpdesk.io", company: "HelpDesk" },
];

export function getDemoContacts(): SheetContact[] {
  return DEMO_CONTACTS;
}

export function simulateSendEmails(
  emails: SendEmailPayload[]
): Promise<SendEmailsResponse> {
  return new Promise((resolve) => {
    setTimeout(() => {
      const results: SendResult[] = emails.map((e) => ({
        email: e.to,
        status: Math.random() > 0.1 ? ("sent" as const) : ("failed" as const),
        error: Math.random() > 0.1 ? undefined : "Quota exceeded",
      }));
      resolve({
        success: true,
        sent: results.filter((r) => r.status === "sent").length,
        failed: results.filter((r) => r.status === "failed").length,
        results,
      });
    }, 2000);
  });
}
