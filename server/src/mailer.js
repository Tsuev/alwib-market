import nodemailer from 'nodemailer'
import { config } from './config.js'

let transporter = null

if (config.smtpHost) {
  transporter = nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.smtpSecure,
    auth: config.smtpUser ? { user: config.smtpUser, pass: config.smtpPass } : undefined,
  })
}

function layout(title, body) {
  return `<!doctype html>
<html lang="ru"><body style="margin:0;background:#f8fafc;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#172033">
  <div style="max-width:520px;margin:32px auto;background:#fff;border:1px solid #eaecf0;border-radius:16px;padding:32px">
    <div style="font-size:13px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#2f855a">Онлайн витрина</div>
    <h1 style="font-size:22px;margin:16px 0 12px">${title}</h1>
    ${body}
    <p style="margin-top:28px;font-size:12px;color:#98a2b3">Если вы не запрашивали это письмо, просто проигнорируйте его.</p>
  </div>
</body></html>`
}

function button(href, label) {
  return `<a href="${href}" style="display:inline-block;background:#2f855a;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">${label}</a>`
}

async function send({ to, subject, html, text }) {
  if (!transporter) {
    console.warn('[mail] SMTP is not configured, email not sent:', { to, subject, text })
    return
  }

  await transporter.sendMail({
    from: config.mailFrom,
    to,
    subject,
    html,
    text,
  })
}

export async function sendConfirmationEmail(user, token) {
  const link = `${config.siteUrl}/auth?confirm=${encodeURIComponent(token)}`
  await send({
    to: user.email,
    subject: 'Подтвердите email — Онлайн Витрина',
    text: `Подтвердите email: ${link}`,
    html: layout(
      'Подтвердите email',
      `<p style="line-height:1.6;color:#667085">Остался один шаг: подтвердите адрес, чтобы завершить регистрацию.</p>
       <p style="margin:24px 0">${button(link, 'Подтвердить email')}</p>`,
    ),
  })
}

export async function sendPasswordResetEmail(user, token) {
  const link = `${config.siteUrl}/reset-password?token=${encodeURIComponent(token)}`
  await send({
    to: user.email,
    subject: 'Сброс пароля — Онлайн Витрина',
    text: `Сброс пароля: ${link}`,
    html: layout(
      'Сброс пароля',
      `<p style="line-height:1.6;color:#667085">Ссылка действует 1 час. Если вы не просили сбросить пароль — ничего делать не нужно.</p>
       <p style="margin:24px 0">${button(link, 'Придумать новый пароль')}</p>`,
    ),
  })
}

export function resetLink(token) {
  return `${config.siteUrl}/reset-password?token=${encodeURIComponent(token)}`
}
