import nodemailer from 'nodemailer';
import fs from 'fs';
import path from 'path';

export interface MailConfig {
  service: 'gmail' | 'smtp';
  user: string;
  pass: string;
  senderName: string;
  host?: string;
  port?: number;
  secure?: boolean;
}

const CONFIG_PATH = path.join(process.cwd(), 'data', 'mail_config.json');

// Ensure data directory exists
const dataDir = path.join(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

export function getMailConfig(): MailConfig {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const data = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
      if (data && data.user && data.pass) {
        return data;
      }
    }
  } catch (e) {
    console.warn('[MailService] Could not read mail_config.json:', e);
  }

  // Fallback to environment variables
  return {
    service: 'gmail',
    user: process.env.GMAIL_USER || 'manindersinghjudge@gmail.com',
    pass: process.env.GMAIL_APP_PASSWORD || '',
    senderName: process.env.MAIL_SENDER_NAME || 'ShareInAir File Transfer',
  };
}

export function saveMailConfig(config: Partial<MailConfig>): MailConfig {
  const current = getMailConfig();
  const updated: MailConfig = {
    ...current,
    ...config,
    user: (config.user !== undefined ? config.user : current.user).trim(),
    pass: (config.pass !== undefined ? config.pass : current.pass).trim(),
  };

  fs.writeFileSync(CONFIG_PATH, JSON.stringify(updated, null, 2), 'utf-8');
  return updated;
}

export function createTransporter() {
  const config = getMailConfig();
  if (!config.user || !config.pass) {
    return null;
  }

  if (config.service === 'gmail') {
    return nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: config.user,
        pass: config.pass.replace(/\s+/g, ''), // Strip spaces from App Passwords like "abcd efgh ijkl mnop"
      },
    });
  }

  return nodemailer.createTransport({
    host: config.host || 'smtp.gmail.com',
    port: config.port || 465,
    secure: config.secure !== false,
    auth: {
      user: config.user,
      pass: config.pass.replace(/\s+/g, ''),
    },
  });
}

/**
 * Send real email to recipient
 */
export async function sendRealEmail(params: {
  to: string;
  subject: string;
  html: string;
  text?: string;
}): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const config = getMailConfig();
  const transporter = createTransporter();

  if (!transporter || !config.pass) {
    console.warn(`[MailService] No Gmail App Password configured yet for ${config.user}.`);
    return {
      success: false,
      error: `Gmail App Password not configured yet for ${config.user}. Please configure it in Admin Settings or .env file.`,
    };
  }

  try {
    const info = await transporter.sendMail({
      from: `"${config.senderName || 'ShareInAir'}" <${config.user}>`,
      to: params.to,
      subject: params.subject,
      html: params.html,
      text: params.text || params.subject,
    });

    console.log(`[MailService] Email sent successfully to ${params.to}! MessageID: ${info.messageId}`);
    return {
      success: true,
      messageId: info.messageId,
    };
  } catch (error: any) {
    console.error(`[MailService] Error sending email to ${params.to}:`, error);
    return {
      success: false,
      error: error.message || 'SMTP delivery failed. Check Gmail App Password.',
    };
  }
}

/**
 * Send Password Reset / Verification OTP via real Gmail SMTP
 */
export async function sendRealOtpEmail(
  toEmail: string,
  otpCode: string,
  title: string = 'Your Password Reset OTP'
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const config = getMailConfig();
  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #0f172a; color: #f8fafc; margin: 0; padding: 24px; }
          .card { max-width: 520px; margin: 0 auto; background: linear-gradient(135deg, #1e293b 0%, #0f172a 100%); border: 1px solid #334155; border-radius: 16px; padding: 32px; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5); }
          .logo { font-size: 24px; font-weight: 800; color: #38bdf8; text-align: center; margin-bottom: 24px; letter-spacing: -0.5px; }
          .otp-box { background: rgba(56, 189, 248, 0.1); border: 2px dashed #38bdf8; border-radius: 12px; padding: 20px; text-align: center; margin: 28px 0; }
          .otp-code { font-size: 38px; font-weight: 900; letter-spacing: 8px; color: #38bdf8; font-family: monospace; }
          .footer { margin-top: 32px; font-size: 12px; color: #94a3b8; text-align: center; border-top: 1px solid #334155; padding-top: 16px; }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="logo">⚡ ShareInAir Account Security</div>
          <h2 style="margin: 0 0 12px 0; color: #ffffff; text-align: center; font-size: 20px;">${title}</h2>
          <p style="color: #cbd5e1; font-size: 15px; line-height: 1.5; text-align: center;">
            Use the 6-digit verification code below to reset your password or verify your account:
          </p>
          <div class="otp-box">
            <div style="font-size: 12px; text-transform: uppercase; color: #94a3b8; margin-bottom: 6px; letter-spacing: 1px;">One-Time Security OTP</div>
            <div class="otp-code">${otpCode}</div>
          </div>
          <p style="color: #94a3b8; font-size: 13px; text-align: center; margin-bottom: 0;">
            ⏳ This OTP code expires in 10 minutes. If you did not request this, please ignore this email.
          </p>
          <div class="footer">
            ShareInAir CloudDrive • Sent securely from ${config.user || 'System'}
          </div>
        </div>
      </body>
    </html>
  `;

  return sendRealEmail({
    to: toEmail,
    subject: `🔐 ShareInAir OTP: ${otpCode}`,
    html,
  });
}
