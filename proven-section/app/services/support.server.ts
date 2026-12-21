/**
 * Support requests from the Help page.
 *
 * Every request is stored (table SupportRequest) and, when SMTP is configured,
 * emailed to the support inbox with the merchant's address as Reply-To, plus a
 * short confirmation to the merchant.
 *
 * Env:
 *   SUPPORT_EMAIL   inbox that receives requests (required to send)
 *   SMTP_HOST, SMTP_PORT (default 587), SMTP_USER, SMTP_PASS, SMTP_FROM (default SMTP_USER)
 *
 * Raw SQL is used for the table because the running dev server may hold a
 * Prisma client generated before the table existed.
 */
import nodemailer from "nodemailer";
import prisma from "../db.server";
import { SUPPORT_TOPICS } from "./support-topics";

export { SUPPORT_TOPICS };


export interface SupportInput {
  shop: string;
  shopId: string;
  topic: string;
  email: string;
  name: string;
  widgetCode: string | null;
  message: string;
}

export const supportInbox = () => process.env.SUPPORT_EMAIL?.trim() || null;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Returns a field → error map; empty when the input is fine. */
export function validateSupport(input: Partial<SupportInput>) {
  const errors: Record<string, string> = {};
  if (!input.topic || !SUPPORT_TOPICS.includes(input.topic as (typeof SUPPORT_TOPICS)[number]))
    errors.topic = "Pick what you need help with.";
  if (!input.email || !EMAIL_RE.test(input.email) || input.email.length > 200)
    errors.email = "Enter an email address we can reply to.";
  const message = (input.message ?? "").trim();
  if (message.length < 10) errors.message = "Tell us a little more (at least 10 characters).";
  if (message.length > 5000) errors.message = "Please keep it under 5,000 characters.";
  if ((input.name ?? "").length > 120) errors.name = "That name is too long.";
  return errors;
}

// Simple per-shop limit: 5 requests per hour per server process.
const recent = new Map<string, number[]>();
export function rateLimited(shop: string) {
  const now = Date.now();
  const list = (recent.get(shop) ?? []).filter((t) => now - t < 36e5);
  if (list.length >= 5) return true;
  list.push(now);
  recent.set(shop, list);
  return false;
}

function transport() {
  const host = process.env.SMTP_HOST;
  if (!host || !supportInbox()) return null;
  const port = Number(process.env.SMTP_PORT || 587);
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);

async function store(input: SupportInput, id: string) {
  try {
    await prisma.$executeRaw`
      INSERT INTO "SupportRequest" ("id", "shopId", "topic", "email", "name", "widgetCode", "message", "status", "createdAt")
      VALUES (${id}, ${input.shopId}, ${input.topic}, ${input.email}, ${input.name}, ${input.widgetCode}, ${input.message}, 'open', NOW())`;
    return true;
  } catch (error) {
    console.error("Support request not stored", error);
    return false;
  }
}

/** The shop's last few requests, newest first (for "Your messages" on the Help page). */
export async function recentSupport(shopId: string, limit = 5) {
  try {
    const rows = await prisma.$queryRaw<{ id: string; topic: string; widgetCode: string | null; createdAt: Date }[]>`
      SELECT "id", "topic", "widgetCode", "createdAt" FROM "SupportRequest"
      WHERE "shopId" = ${shopId} ORDER BY "createdAt" DESC LIMIT ${limit}`;
    return rows.map((r) => ({
      ref: r.id.slice(-6).toUpperCase(),
      topic: r.topic,
      widgetCode: r.widgetCode,
      createdAt: new Date(r.createdAt).toISOString(),
    }));
  } catch {
    return []; // Table missing: show nothing.
  }
}

async function mark(id: string, status: "sent" | "failed", error: string | null) {
  try {
    await prisma.$executeRaw`UPDATE "SupportRequest" SET "status" = ${status}, "error" = ${error} WHERE "id" = ${id}`;
  } catch {
    // Table missing: nothing to update.
  }
}

/**
 * Stores and emails a request. `ok` is true when it reached us in at least one
 * way (saved or emailed); `emailed` says whether the inbox got it.
 */
export async function submitSupport(input: SupportInput) {
  const id = `sup_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const ref = id.slice(-6).toUpperCase();
  const stored = await store(input, id);

  const mailer = transport();
  let emailed = false;
  if (mailer) {
    const from = process.env.SMTP_FROM || process.env.SMTP_USER || supportInbox()!;
    const rows: [string, string][] = [
      ["Store", input.shop],
      ["Name", input.name || "–"],
      ["Reply to", input.email],
      ["Topic", input.topic],
      ["Section ID", input.widgetCode || "–"],
      ["Reference", ref],
    ];
    try {
      await mailer.sendMail({
        from: `ELX - Proven Section <${from}>`,
        to: supportInbox()!,
        replyTo: input.email,
        subject: `[Proven Section] ${input.topic} · ${input.shop} · #${ref}`,
        text: `${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${input.message}`,
        html: `<table cellpadding="4">${rows
          .map(([k, v]) => `<tr><td><b>${escapeHtml(k)}</b></td><td>${escapeHtml(v)}</td></tr>`)
          .join("")}</table><hr><p style="white-space:pre-wrap">${escapeHtml(input.message)}</p>`,
      });
      emailed = true;
      // The merchant's copy; a failure here doesn't fail the request.
      mailer
        .sendMail({
          from: `ELX - Proven Section <${from}>`,
          to: input.email,
          replyTo: supportInbox()!,
          subject: `We got your message (#${ref})`,
          text: `Hi${input.name ? ` ${input.name}` : ""},\n\nThanks for reaching out. We got your message about "${input.topic}" and will reply to this address within one business day.\n\nYour message:\n${input.message}\n\nThe ELX - Proven Section team at Echologyx`,
        })
        .catch((error) => console.error("Support confirmation not sent", error));
      await mark(id, "sent", null);
    } catch (error) {
      console.error("Support email failed", error);
      await mark(id, "failed", String((error as Error).message ?? error).slice(0, 500));
    }
  }
  if (!mailer) console.warn(`Support request #${ref} from ${input.shop} saved, not emailed (SUPPORT_EMAIL / SMTP_HOST not set)`);
  return { ok: stored || emailed, emailed, ref };
}
