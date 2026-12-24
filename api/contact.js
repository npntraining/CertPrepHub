import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { z } from 'zod';
import { getAdminServices } from './_lib/firebaseAdmin.js';

const SUPPORT_EMAIL = 'abhilashbadiger0000@gmail.com';

const contactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  subject: z.string().trim().min(4).max(200),
  message: z.string().trim().min(10).max(5000),
});

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatISTTimestamp(date = new Date()) {
  const formatted = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
  return `${formatted} (IST)`;
}

function buildEmailHtml({ name, email, subject, message, submittedAtIST }) {
  const safeMessage = escapeHtml(message).replaceAll('\n', '<br />');
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a;">
      <div style="background: #4f46e5; color: #ffffff; padding: 16px 24px; border-radius: 12px 12px 0 0;">
        <h2 style="margin: 0; font-size: 18px;">CertiPro — New Contact Inquiry</h2>
      </div>
      <div style="border: 1px solid #e2e8f0; border-top: 0; border-radius: 0 0 12px 12px; padding: 20px 24px; background: #ffffff;">
        <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
          <tr>
            <td style="padding: 8px 0; color: #64748b; width: 130px; vertical-align: top;"><strong>Name</strong></td>
            <td style="padding: 8px 0;">${escapeHtml(name)}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #64748b; vertical-align: top;"><strong>Email</strong></td>
            <td style="padding: 8px 0;"><a href="mailto:${escapeHtml(email)}" style="color: #4f46e5;">${escapeHtml(email)}</a></td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #64748b; vertical-align: top;"><strong>Subject</strong></td>
            <td style="padding: 8px 0;">${escapeHtml(subject)}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #64748b; vertical-align: top;"><strong>Submitted At</strong></td>
            <td style="padding: 8px 0;">${escapeHtml(submittedAtIST)}</td>
          </tr>
        </table>
        <div style="margin-top: 16px; padding-top: 16px; border-top: 1px solid #e2e8f0;">
          <p style="margin: 0 0 8px; font-size: 13px; color: #64748b;"><strong>Message</strong></p>
          <p style="margin: 0; font-size: 14px; line-height: 1.6; color: #1e293b;">${safeMessage}</p>
        </div>
      </div>
    </div>
  `;
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);

  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

function readDotEnvFallback(keys) {
  const result = {};
  try {
    const envPath = path.join(process.cwd(), '.env');
    if (!fs.existsSync(envPath)) return result;
    const content = fs.readFileSync(envPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIndex = line.indexOf('=');
      if (eqIndex <= 0) continue;
      const key = line.slice(0, eqIndex).trim();
      if (!keys.includes(key)) continue;
      let value = line.slice(eqIndex + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
        (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
      ) {
        value = value.slice(1, -1);
      }
      result[key] = value;
    }
  } catch {
    // Ignore .env fallback errors in serverless environments.
  }
  return result;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  let rawBody;
  try {
    rawBody = await readJsonBody(req);
  } catch {
    return res.status(400).json({ ok: false, error: 'Invalid JSON request body.' });
  }

  const parsed = contactSchema.safeParse(rawBody);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: parsed.error.issues?.[0]?.message || 'Invalid contact form submission.',
    });
  }

  const { name, email, subject, message } = parsed.data;
  const submittedAtIST = formatISTTimestamp();
  let saved = false;
  let emailed = false;

  try {
    const adminServices = await getAdminServices();
    if (adminServices?.db) {
      await adminServices.db.collection('contactMessages').add({
        name,
        email,
        subject,
        message,
        recipient: SUPPORT_EMAIL,
        status: 'new',
        createdAt: new Date().toISOString(),
        createdAtIST: submittedAtIST,
      });
      saved = true;
    }
  } catch (err) {
    console.error('Failed to store contact message in Firestore:', err);
  }

  const envFallback =
    !process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD
      ? readDotEnvFallback(['GMAIL_USER', 'GMAIL_APP_PASSWORD'])
      : {};
  const gmailUser = (process.env.GMAIL_USER || envFallback.GMAIL_USER || '').trim();
  const gmailAppPassword = (process.env.GMAIL_APP_PASSWORD || envFallback.GMAIL_APP_PASSWORD || '').replace(
    /\s+/g,
    ''
  );

  if (gmailUser && gmailAppPassword) {
    try {
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: gmailUser,
          pass: gmailAppPassword,
        },
      });

      await transporter.sendMail({
        from: `"CertiPro Support" <${gmailUser}>`,
        to: SUPPORT_EMAIL,
        replyTo: email,
        subject: `[CertiPro Contact] ${subject}`,
        text: `Name: ${name}\nEmail: ${email}\nSubmitted At: ${submittedAtIST}\n\n${message}`,
        html: buildEmailHtml({ name, email, subject, message, submittedAtIST }),
      });
      emailed = true;
    } catch (err) {
      console.error('Failed to send contact email via Gmail SMTP:', err);
    }
  }

  return res.status(200).json({
    ok: true,
    saved,
    emailed,
    recipient: SUPPORT_EMAIL,
  });
}
