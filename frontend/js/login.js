
let correoActual = ''


if (sesion.token()) {
  const rol = sesion.usuario()?.rol
  if (rol === 'ESTUDIANTE') location.replace('index.html')
  else if (rol === 'ADMINISTRADOR') location.replace('admin.html')
}

if (new URLSearchParams(location.search).has('expirada')) {
  const a = $('#avisoSesion')
  a.textContent = 'Tu sesión venció. Inicia sesión de nuevo.'
  a.hidden = false
  setTimeout(() => (a.hidden = true), 6000)
}


function ir(id) {
  $$('.paso').forEach((p) => p.classList.toggle('on', p.id === id))
  $$('.msg').forEach((m) => { m.textContent = ''; m.className = 'msg' })
  $(`#${id} input, #${id} select`)?.focus()
}


window.abrirAcceso = (rol) => {
  const estudiante = rol.id === 'estudiantes'
  const administrador = rol.id === 'administradores'
  $('#dt').textContent = estudiante ? 'Acceso estudiantes' : administrador ? 'Acceso administrativo' : 'Acceso docentes'
  $('#ds').textContent = estudiante || administrador ? 'Entra con tu correo, sin contraseña' : 'Próximamente'
  ir(estudiante || administrador ? 'p-login' : 'p-docente')
}
window.enfocarAcceso = () => $('.paso.on input, .paso.on select')?.focus()

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-ir]')
  if (b) ir(b.dataset.ir)
})

function mensaje(form, texto, tipo = 'error') {
  const m = $('.msg', form)
  m.textContent = texto
  m.className = 'msg ' + tipo
}

async function enviando(form, tarea) {
  const boton = $('.go', form)
  boton.disabled = true
  try { await tarea() } catch (err) { mensaje(form, err.message) } finally { boton.disabled = false }
}

/* ---------- Carreras (GET /careers) ---------- */
;(async function cargarCarreras() {
  const sel = $('#rCarrera')
  try {
    const carreras = await llamar('/careers', { auth: false })
    sel.innerHTML = '<option value="">Elige tu carrera</option>'
    carreras.forEach((c) => {
      const o = document.createElement('option')
      o.value = c._id
      o.textContent = c.nombre
      sel.appendChild(o)
    })
  } catch {
    sel.innerHTML = '<option value="">No se pudieron cargar las carreras</option>'
  }
})()

/* ---------- Registro ---------- */
$('[data-form="registro"]').addEventListener('submit', (e) => {
  e.preventDefault()
  const f = e.currentTarget
  enviando(f, async () => {
    correoActual = $('#rCorreo').value.trim()
    const r = await llamar('/auth/register', {
      metodo: 'POST', auth: false,
      cuerpo: {
        nombres: $('#rNombres').value.trim(),
        apellidos: $('#rApellidos').value.trim(),
        correo: correoActual,
        telefono: $('#rTelefono').value.trim() || undefined,
        fechaNacimiento: $('#rFecha').value || undefined,
        carreraId: $('#rCarrera').value
      }
    })
    $('#numeroFinal').textContent = r.numeroCuenta       // lo generó el servidor
    $$('.correoDestino').forEach((s) => (s.textContent = correoActual))
    ir('p-reg-codigo')
  })
})

$('[data-form="registro-verificar"]').addEventListener('submit', (e) => {
  e.preventDefault()
  const f = e.currentTarget
  enviando(f, async () => {
    await llamar('/auth/verify-register', {
      metodo: 'POST', auth: false, cuerpo: { correo: correoActual, codigo: $('#rCodigo').value }
    })
    $('#lCorreo').value = correoActual
    ir('p-listo')
  })
})

/* ---------- Login ---------- */
$('[data-form="login"]').addEventListener('submit', (e) => {
  e.preventDefault()
  const f = e.currentTarget
  enviando(f, async () => {
    correoActual = $('#lCorreo').value.trim()
    await llamar('/auth/login', { metodo: 'POST', auth: false, cuerpo: { correo: correoActual } })
    $$('.correoDestino').forEach((s) => (s.textContent = correoActual))
    ir('p-codigo')
  })
})

$('[data-form="login-verificar"]').addEventListener('submit', (e) => {
  e.preventDefault()
  const f = e.currentTarget
  enviando(f, async () => {
    const r = await llamar('/auth/verify-login', {
      metodo: 'POST', auth: false, cuerpo: { correo: correoActual, codigo: $('#lCodigo').value }
    })
    if (!['ESTUDIANTE', 'ADMINISTRADOR'].includes(r.usuario.rol))
      throw new Error('El portal para docentes estará disponible próximamente.')
    sesion.guardar(r.token, r.usuario)
    if (r.usuario.rol === 'ESTUDIANTE') location.href = 'index.html'
    else if (r.usuario.rol === 'ADMINISTRADOR') location.href = 'admin.html'
  })
})

/* ---------- Reenviar código (login o registro, según el paso) ---------- */
$$('[data-accion="reenviar"]').forEach((b) =>
  b.addEventListener('click', async () => {
    const f = b.closest('form')
    try {
      await llamar('/auth/resend-code', { metodo: 'POST', auth: false, cuerpo: { correo: correoActual } })
      mensaje(f, 'Si el correo está registrado, te enviamos un nuevo código (máximo uno por minuto).', 'ok')
    } catch (err) { mensaje(f, err.message) }
  }))
