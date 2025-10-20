import sgMail from "@sendgrid/mail";
import Twilio from "twilio";
import { logger } from "./logger";

const SENDGRID_API_KEY = process.env.SENDGRID_API_KEY;
const TWILIO_SID = process.env.TWILIO_ACCOUNT_SID;
const TWILIO_TOKEN = process.env.TWILIO_AUTH_TOKEN;
const TWILIO_FROM = process.env.TWILIO_FROM_NUMBER;

if (SENDGRID_API_KEY) sgMail.setApiKey(SENDGRID_API_KEY);

export async function sendEmail(to: string, subject: string, text: string) {
  if (!SENDGRID_API_KEY) {
    logger.warn({ to, subject }, "SendGrid API key not configured, skipping email");
    return { skipped: true };
  }
  await sgMail.send({ to, from: process.env.SENDGRID_FROM_EMAIL || "no-reply@example.com", subject, text });
  return { ok: true };
}

export async function sendSMS(to: string, body: string) {
  if (!TWILIO_SID || !TWILIO_TOKEN || !TWILIO_FROM) {
    logger.warn({ to }, "Twilio not configured, skipping SMS");
    return { skipped: true };
  }
  const client = Twilio(TWILIO_SID, TWILIO_TOKEN);
  await client.messages.create({ to, from: TWILIO_FROM, body });
  return { ok: true };
}
