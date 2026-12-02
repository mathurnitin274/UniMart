const nodemailer = require('nodemailer');

/**
 * Email is only considered configured when real credentials exist.
 * The `.env` placeholders (`your-email@gmail.com`, empty strings) must not
 * count as configured, otherwise OTP-gated flows become undeliverable.
 */
const PLACEHOLDER_VALUES = ['your-email@gmail.com', 'your-app-password', 'change-me', ''];

const isReal = (value) => {
  if (!value) return false;
  const trimmed = String(value).trim();
  return trimmed !== '' && !PLACEHOLDER_VALUES.includes(trimmed);
};

const isEmailConfigured = () => {
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;
  const hasTransport =
    (isReal(process.env.EMAIL_HOST) || isReal(process.env.EMAIL_SERVICE)) &&
    isReal(user) &&
    isReal(pass);

  return hasTransport;
};

let cachedTransporter = null;

const getTransporter = () => {
  if (cachedTransporter) return cachedTransporter;

  const host = process.env.EMAIL_HOST;
  const port = process.env.EMAIL_PORT;
  const service = process.env.EMAIL_SERVICE;

  const config = isReal(host)
    ? {
        host: String(host).trim(),
        port: parseInt(port, 10) || 587,
        secure: String(port) === '465',
        auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
      }
    : {
        service: String(service).trim(),
        auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
      };

  cachedTransporter = nodemailer.createTransport(config);
  return cachedTransporter;
};

const sendEmail = async ({ to, subject, text, html }) => {
  if (!isEmailConfigured()) {
    console.log('\n==========================================');
    console.log(`[EMAIL] Not configured — would have sent to ${to}`);
    console.log(`Subject: ${subject}`);
    console.log(`Body:\n${text}`);
    console.log('==========================================\n');
    return { simulated: true };
  }

  const transporter = getTransporter();

  const info = await transporter.sendMail({
    from: process.env.EMAIL_FROM || `"UniMart" <${process.env.EMAIL_USER}>`,
    to,
    subject,
    text,
    html: html || text.replace(/\n/g, '<br>'),
  });

  console.log(`[EMAIL] Sent to ${to}: ${info.messageId}`);
  return info;
};

const sendOtpEmail = async (email, otp) => {
  return sendEmail({
    to: email,
    subject: 'UniMart verification code',
    text: `Your UniMart verification code is ${otp}. It expires in 5 minutes.`,
    html: `
      <div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;max-width:560px;margin:0 auto;padding:28px;border:1px solid #e3e6ef;border-radius:14px;">
        <h2 style="margin:0 0 18px;font-size:20px;color:#111827;">Verify your UniMart sign-in</h2>
        <p style="font-size:15px;color:#374151;line-height:1.6;margin:0 0 22px;">
          Use the code below to finish signing in. It expires in 5 minutes.
        </p>
        <div style="text-align:center;margin:26px 0;">
          <span style="display:inline-block;font-size:30px;font-weight:700;letter-spacing:6px;color:#111827;background:#f3f4f6;border:1px solid #e5e7eb;border-radius:10px;padding:14px 26px;">${otp}</span>
        </div>
        <p style="font-size:13px;color:#6b7280;border-top:1px solid #e5e7eb;padding-top:16px;margin:0;">
          If you didn't request this code, you can ignore this email.
        </p>
      </div>
    `,
  });
};

module.exports = { sendEmail, sendOtpEmail, isEmailConfigured };
