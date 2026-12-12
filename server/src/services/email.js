import { env } from '../config/env.js';

function escapeHtml(str) {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export async function sendVerificationEmail({ toEmail, toName, otp }) {
  const safeName = escapeHtml(toName);
  const safeOtp = escapeHtml(otp);

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'api-key': env.brevoApiKey,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sender: {
        name: env.brevoSenderName,
        email: env.brevoSenderEmail,
      },
      to: [
        {
          email: toEmail,
          name: toName,
        },
      ],
      subject: `${otp} is your Budget Tracker verification code`,
      htmlContent: `
        <div style="font-family: Inter, system-ui, sans-serif; background: #0F1115; color: #F5F7FA; padding: 32px; border-radius: 16px;">
          <h2 style="margin: 0 0 12px; font-size: 20px;">Hi ${safeName},</h2>
          <p style="margin: 0 0 20px; color: #8A93A6; line-height: 1.5;">
            Copy and paste this 6-digit verification code into Budget Tracker to verify your email:
          </p>
          <div style="display: inline-block; background: #1A1D24; border: 1px solid rgba(255,255,255,0.12); color: #3DDC97; font-size: 32px; font-weight: 700; letter-spacing: 0.25em; padding: 14px 24px; border-radius: 12px; font-variant-numeric: tabular-nums;">
            ${safeOtp}
          </div>
          <p style="margin: 20px 0 0; font-size: 12px; color: #8A93A6;">
            This code expires in 30 minutes. If you did not sign up, you can ignore this email.
          </p>
        </div>
      `,
      textContent: `Hi ${toName},\n\nYour Budget Tracker verification code is: ${otp}\n\nPaste this code in the app to verify your email. It expires in 30 minutes.`,
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Brevo API error (${response.status}): ${body}`);
  }
}

export async function sendGroupInviteEmail({ toEmail, inviterName, groupName, token }) {
  const joinUrl = `${env.clientUrl}/join-group?token=${encodeURIComponent(token)}`;
  const safeInviter = escapeHtml(inviterName);
  const safeGroup = escapeHtml(groupName);

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'api-key': env.brevoApiKey,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sender: {
        name: env.brevoSenderName,
        email: env.brevoSenderEmail,
      },
      to: [{ email: toEmail }],
      subject: `${inviterName} invited you to "${groupName}" on Budget Tracker`,
      htmlContent: `
        <div style="font-family: Inter, system-ui, sans-serif; background: #0F1115; color: #F5F7FA; padding: 32px; border-radius: 16px;">
          <h2 style="margin: 0 0 12px; font-size: 20px;">Join "${safeGroup}"</h2>
          <p style="margin: 0 0 24px; color: #8A93A6; line-height: 1.5;">
            <strong style="color: #F5F7FA;">${safeInviter}</strong> invited you to split expenses and track shared balances together on Budget Tracker.
          </p>
          <a href="${joinUrl}" style="display: inline-block; background: #3DDC97; color: #0F1115; font-weight: 600; text-decoration: none; padding: 12px 24px; border-radius: 12px;">
            Join Group
          </a>
          <p style="margin: 24px 0 0; font-size: 12px; color: #8A93A6;">
            This invite link expires in 48 hours. You will need a verified Budget Tracker account to join.
          </p>
        </div>
      `,
      textContent: `${inviterName} invited you to join "${groupName}" on Budget Tracker.\n\nOpen this link to join:\n${joinUrl}\n\nThis invite expires in 48 hours.`,
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Brevo API error (${response.status}): ${body}`);
  }
}
