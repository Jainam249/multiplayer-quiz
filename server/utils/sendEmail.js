const dns = require('dns');
const nodemailer = require('nodemailer');

dns.setDefaultResultOrder('ipv4first');

const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 465,
  secure: true,
  lookup: (hostname, options, callback) => {
    dns.lookup(hostname, { ...options, family: 4 }, callback);
  },
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

const sendOTPEmail = async (email, name, otp) => {
  if (process.env.NODE_ENV !== 'production') {
    console.log(`[Email Dispatch] Verification email initiated for ${email}`);
  }

  try {
    const mailOptions = {
      from: `"QuizParty" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: 'Your QuizParty Verification Code ⚡',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 500px; margin: 0 auto; padding: 24px; border-radius: 16px; background-color: #1e293b; color: #ffffff;">
          <h2 style="color: #c084fc; text-align: center; margin-bottom: 8px;">Welcome to QuizParty! 🎉</h2>
          <p style="font-size: 15px; color: #cbd5e1; text-align: center;">Hi <strong>${name}</strong>,</p>
          <p style="font-size: 15px; color: #cbd5e1; text-align: center;">Your email verification code is:</p>
          <div style="text-align: center; margin: 24px 0;">
            <span style="font-size: 38px; font-weight: 900; letter-spacing: 10px; color: #a855f7; background-color: #0f172a; padding: 14px 28px; border-radius: 12px; border: 2px solid #a855f7; display: inline-block;">
              ${otp}
            </span>
          </div>
          <p style="font-size: 14px; color: #94a3b8; text-align: center;">This code expires in <strong>10 minutes</strong>.</p>
          <hr style="border: 0; border-top: 1px solid #334155; margin: 20px 0;" />
          <p style="font-size: 12px; color: #64748b; text-align: center;">If you didn't request this email, please ignore it.</p>
        </div>
      `,
    };

    if (process.env.BREVO_API_KEY) {
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'api-key': process.env.BREVO_API_KEY,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          sender: { name: 'QuizParty', email: process.env.EMAIL_USER },
          to: [{ email, name }],
          subject: mailOptions.subject,
          htmlContent: mailOptions.html,
        }),
      });

      if (!response.ok) {
        const errBody = await response.text();
        throw new Error(`Brevo API error (${response.status}): ${errBody}`);
      }

      const data = await response.json();
      console.log('✅ Email sent via Brevo:', data.messageId);
      return data;
    }

    const info = await transporter.sendMail(mailOptions);
    console.log('✅ Email sent successfully:', info.messageId);
    return info;
  } catch (error) {
    console.error('❌ Error sending email via Nodemailer:', error);
    throw error;
  }
};

sendOTPEmail.transporter = transporter;
module.exports = sendOTPEmail;
