/**
 * Gmail Service for AirShare / ShareInAir
 * Uses Google Workspace Gmail REST API (https://gmail.googleapis.com/gmail/v1/users/me/messages/send)
 * Scope: https://www.googleapis.com/auth/gmail.send
 */

let cachedAccessToken: string | null = null;

export const setGmailAccessToken = (token: string | null) => {
  cachedAccessToken = token;
};

export const getGmailAccessToken = (): string | null => {
  return cachedAccessToken;
};

/**
 * Base64 URL Safe Encoder
 */
function base64UrlEncode(str: string): string {
  return btoa(
    encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, function toSolidBytes(_match, p1) {
      return String.fromCharCode(parseInt(p1, 16));
    })
  )
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export interface SendEmailParams {
  to: string;
  subject: string;
  bodyHtml: string;
  bodyText?: string;
  fromName?: string;
}

/**
 * Send an email via Google Workspace Gmail API
 */
export async function sendEmailViaGmail(params: SendEmailParams): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const token = getGmailAccessToken();
  if (!token) {
    return {
      success: false,
      error: 'Gmail access token not available. Please sign in with Google to grant email sending permission.',
    };
  }

  const senderName = params.fromName || 'ShareInAir File Transfer';
  const utf8Subject = `=?utf-8?B?${btoa(unescape(encodeURIComponent(params.subject)))}?=`;

  const messageParts = [
    `From: ${senderName}`,
    `To: ${params.to}`,
    `Subject: ${utf8Subject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=utf-8',
    'Content-Transfer-Encoding: 7bit',
    '',
    params.bodyHtml,
  ];

  const rawMessage = messageParts.join('\r\n');
  const encodedMessage = base64UrlEncode(rawMessage);

  try {
    const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        raw: encodedMessage,
      }),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      const msg = errData?.error?.message || `Gmail API error (status ${response.status})`;
      return { success: false, error: msg };
    }

    const data = await response.json();
    return { success: true, messageId: data.id };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to send email via Gmail' };
  }
}

/**
 * Send OTP Verification Email
 */
export async function sendOtpEmail(toEmail: string, otpCode: string, roomName?: string): Promise<{ success: boolean; error?: string }> {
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
          <div class="logo">⚡ ShareInAir Secure Transfer</div>
          <h2 style="margin: 0 0 12px 0; color: #ffffff; text-align: center; font-size: 20px;">Your File Access Security OTP</h2>
          <p style="color: #cbd5e1; font-size: 15px; line-height: 1.5; text-align: center;">
            ${roomName ? `You are attempting to access shared files in <strong>${roomName}</strong>.` : 'Use the one-time verification code below to verify your session and unlock your file transfer:'}
          </p>
          <div class="otp-box">
            <div style="font-size: 12px; text-transform: uppercase; color: #94a3b8; margin-bottom: 6px; letter-spacing: 1px;">One-Time Password (OTP)</div>
            <div class="otp-code">${otpCode}</div>
          </div>
          <p style="color: #94a3b8; font-size: 13px; text-align: center; margin-bottom: 0;">
            ⏳ This code expires in 10 minutes. If you did not request this OTP, you can safely ignore this email.
          </p>
          <div class="footer">
            ShareInAir CloudDrive Online • End-to-End Encrypted File Transfer
          </div>
        </div>
      </body>
    </html>
  `;

  return sendEmailViaGmail({
    to: toEmail,
    subject: `Your ShareInAir OTP: ${otpCode}`,
    bodyHtml: html,
  });
}

/**
 * Send Room Transfer Link Email to Recipient
 */
export async function sendRoomTransferEmail(
  toEmail: string,
  roomCode: string,
  roomName: string,
  shareUrl: string,
  senderName: string,
  fileCount: number,
  expiryHours: number
): Promise<{ success: boolean; error?: string }> {
  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #0f172a; color: #f8fafc; margin: 0; padding: 24px; }
          .card { max-width: 560px; margin: 0 auto; background: linear-gradient(135deg, #1e293b 0%, #0f172a 100%); border: 1px solid #334155; border-radius: 16px; padding: 32px; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5); }
          .logo { font-size: 24px; font-weight: 800; color: #38bdf8; text-align: center; margin-bottom: 24px; }
          .btn { display: inline-block; background: linear-gradient(135deg, #0284c7 0%, #2563eb 100%); color: #ffffff !important; text-decoration: none; padding: 14px 32px; border-radius: 10px; font-weight: 700; font-size: 16px; text-align: center; box-shadow: 0 4px 14px rgba(37, 99, 235, 0.4); margin: 20px 0; }
          .room-badge { display: inline-block; background: rgba(56, 189, 248, 0.15); color: #38bdf8; padding: 4px 12px; border-radius: 6px; font-family: monospace; font-size: 16px; font-weight: 700; }
          .footer { margin-top: 32px; font-size: 12px; color: #94a3b8; text-align: center; border-top: 1px solid #334155; padding-top: 16px; }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="logo">⚡ ShareInAir Instant File Transfer</div>
          <h2 style="margin: 0 0 12px 0; color: #ffffff; text-align: center; font-size: 20px;">
            ${senderName} sent you files!
          </h2>
          <p style="color: #cbd5e1; font-size: 15px; line-height: 1.5; text-align: center;">
            You have received <strong>${fileCount} file(s)</strong> in room <span class="room-badge">${roomName || '#' + roomCode}</span>.
          </p>

          <div style="text-align: center; margin: 28px 0;">
            <a href="${shareUrl}" class="btn" target="_blank">📥 Download Files Now</a>
          </div>

          <div style="background: rgba(15, 23, 42, 0.6); border: 1px solid #334155; border-radius: 8px; padding: 16px; font-size: 13px; color: #94a3b8;">
            <div><strong>Room Code:</strong> <span style="color: #38bdf8; font-family: monospace;">${roomCode}</span></div>
            <div style="margin-top: 6px;"><strong>Direct Link:</strong> <a href="${shareUrl}" style="color: #38bdf8; word-break: break-all;">${shareUrl}</a></div>
            <div style="margin-top: 6px;"><strong>Expires in:</strong> ${expiryHours} hours</div>
          </div>

          <div class="footer">
            ShareInAir • Fast, Secure & Peer-to-Peer Cloud File Transfer
          </div>
        </div>
      </body>
    </html>
  `;

  return sendEmailViaGmail({
    to: toEmail,
    subject: `📥 ${senderName} shared files with you on ShareInAir (${roomCode})`,
    bodyHtml: html,
  });
}
