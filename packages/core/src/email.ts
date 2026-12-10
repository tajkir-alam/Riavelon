import nodemailer, { type Transporter } from "nodemailer";
import { env } from "./env";
import { logger } from "./logger";

let transporter: Transporter | null | undefined;

function getTransport(): Transporter | null {
  if (transporter !== undefined) return transporter;
  const e = env();
  transporter = e.SMTP_HOST
    ? nodemailer.createTransport({
        host: e.SMTP_HOST,
        port: e.SMTP_PORT,
        secure: e.SMTP_PORT === 465,
        auth: e.SMTP_USER ? { user: e.SMTP_USER, pass: e.SMTP_PASSWORD } : undefined,
      })
    : null;
  return transporter;
}

export type EmailMessage = { to: string; subject: string; text: string; html?: string };

export async function sendEmail(message: EmailMessage) {
  const transport = getTransport();
  if (!transport) {
    logger.info({ to: message.to, subject: message.subject }, `[email:console]\n${message.text}`);
    return;
  }
  await transport.sendMail({ from: env().EMAIL_FROM, ...message });
}

export function emailLayout(title: string, paragraphs: string[], action?: { label: string; url: string }) {
  const body = paragraphs.map((p) => `<p style="margin:0 0 14px;color:#c9cbe0;font-size:15px;line-height:1.6">${p}</p>`).join("");
  const button = action
    ? `<a href="${action.url}" style="display:inline-block;margin-top:8px;padding:12px 22px;border-radius:12px;background:linear-gradient(135deg,#8b7cff,#f472d0 55%,#22d3ee);color:#fff;font-weight:600;text-decoration:none">${action.label}</a>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#05060b;font-family:Inter,Segoe UI,Arial,sans-serif"><div style="max-width:560px;margin:0 auto;padding:40px 24px"><div style="font-weight:700;font-size:18px;color:#fff;margin-bottom:28px">Riavelon</div><div style="background:#0e1020;border:1px solid #23253a;border-radius:20px;padding:32px"><h1 style="margin:0 0 16px;color:#fff;font-size:22px">${title}</h1>${body}${button}</div></div></body></html>`;
}
