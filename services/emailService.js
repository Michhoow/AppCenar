const { sendMail } = require('../config/mailer');
const env = require('../config/env');

const layout = (title, body, cta) => `
<div style="font-family:Segoe UI,Arial,sans-serif;background:#f6f3ef;padding:32px 12px">
  <div style="max-width:520px;margin:auto;background:#fff;border-radius:14px;overflow:hidden;border:1px solid #eee">
    <div style="background:#e8553d;color:#fff;padding:18px 24px;font-size:20px;font-weight:700">${env.APP_NAME}</div>
    <div style="padding:24px;color:#2b2b2b;font-size:15px;line-height:1.55">
      <h2 style="margin:0 0 12px;font-size:19px">${title}</h2>
      ${body}
      ${cta ? `<p style="margin:26px 0"><a href="${cta.url}" style="background:#e8553d;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600">${cta.label}</a></p>
      <p style="font-size:12px;color:#888">Si el botón no funciona, copia este enlace:<br>${cta.url}</p>` : ''}
    </div>
  </div>
</div>`;

function sendActivation(user, baseUrl) {
  const url = `${baseUrl}/activate/${user.activationToken}`;
  const name = user.firstName || user.userName;
  return sendMail({
    to: user.email,
    subject: `Activa tu cuenta de ${env.APP_NAME}`,
    html: layout(`¡Hola, ${name}!`, '<p>Tu cuenta fue creada. Para poder iniciar sesión, actívala con el siguiente botón.</p>', { url, label: 'Activar mi cuenta' }),
    text: `Activa tu cuenta de ${env.APP_NAME}: ${url}`,
  });
}

function sendPasswordReset(user, baseUrl) {
  const url = `${baseUrl}/reset-password/${user.resetToken}`;
  return sendMail({
    to: user.email,
    subject: `Restablece tu contraseña de ${env.APP_NAME}`,
    html: layout('Restablecer contraseña', '<p>Recibimos una solicitud para cambiar tu contraseña. El enlace vence en 1 hora y solo puede usarse una vez.</p><p>Si no fuiste tú, ignora este correo.</p>', { url, label: 'Cambiar contraseña' }),
    text: `Restablece tu contraseña: ${url}`,
  });
}

module.exports = { sendActivation, sendPasswordReset };
