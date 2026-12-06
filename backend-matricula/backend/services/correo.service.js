
const nodemailer = require('nodemailer')

const transporte = process.env.SMTP_HOST
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 465,
      secure: (Number(process.env.SMTP_PORT) || 465) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
    })
  : null

async function enviarCodigo(correo, codigo, proposito) {
  if (!transporte) {
    // Sin SMTP configurado: solo se permite en desarrollo y el código sale por consola.
    if (process.env.NODE_ENV === 'production') throw new Error('SMTP no configurado')
    console.log(`[DEV] Código ${proposito} para ${correo}: ${codigo}`)
    return
  }
  const asunto = proposito === 'REGISTRO' ? 'Confirma tu correo' : 'Tu código para iniciar sesión'
  await transporte.sendMail({
    from: `"Matrícula Universitaria" <${process.env.SMTP_USER}>`,
    to: correo,
    subject: asunto,
    html: `<p>Tu código de verificación es:</p>
           <h2 style="letter-spacing:6px">${codigo}</h2>
           <p>Vence en 10 minutos. Si no lo solicitaste, ignora este mensaje.</p>`
  })
}

module.exports = { enviarCodigo }
