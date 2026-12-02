const nodemailer = require('nodemailer');
const env = require('./env');

/**
 * Transporte de Nodemailer.
 *  - smtp:    SMTP clásico (Gmail, Mailtrap, etc.) — ideal en local.
 *  - brevo:   transporte personalizado que envía por la API HTTPS de Brevo.
 *             Railway bloquea SMTP en los planes Free/Hobby, por eso existe esta opción.
 *  - console: no envía; imprime el correo (y sus enlaces) en la terminal.
 */
function brevoTransport() {
  return {
    name: 'brevo-api',
    version: '1.0.0',
    send(mail, callback) {
      const d = mail.data;
      const parse = (addr) => {
        const m = String(addr).match(/^\s*(.*?)\s*<(.+)>\s*$/);
        return m ? { name: m[1].replace(/"/g, ''), email: m[2] } : { email: String(addr).trim() };
      };
      const to = (Array.isArray(d.to) ? d.to : String(d.to).split(',')).map(parse);
      fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ sender: parse(d.from || env.MAIL_FROM), to, subject: d.subject, htmlContent: d.html, textContent: d.text }),
      })
        .then(async (r) => {
          const body = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(`Brevo ${r.status}: ${body.message || JSON.stringify(body)}`);
          callback(null, { messageId: body.messageId, envelope: { from: d.from, to: to.map((t) => t.email) } });
        })
        .catch(callback);
    },
  };
}

function createTransport() {
  switch (env.MAIL_PROVIDER) {
    case 'smtp':
      return nodemailer.createTransport({
        host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_SECURE,
        auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
      });
    case 'brevo':
      return nodemailer.createTransport(brevoTransport());
    default:
      return nodemailer.createTransport({ jsonTransport: true });
  }
}

const transporter = createTransport();

async function sendMail({ to, subject, html, text }) {
  try {
    const info = await transporter.sendMail({ from: env.MAIL_FROM, to, subject, html, text });
    if (env.MAIL_PROVIDER === 'console') {
      console.log(`\n[mail:console] Para: ${to}\nAsunto: ${subject}\n${text || ''}\n`);
    }
    return info;
  } catch (err) {
    // El fallo del correo no debe tumbar el registro; se informa en logs
    console.error(`[mail] Error enviando a ${to}: ${err.message}`);
    if (text) console.log(`[mail] Contenido no entregado:\n${text}`);
    return null;
  }
}

module.exports = { sendMail, transporter };
