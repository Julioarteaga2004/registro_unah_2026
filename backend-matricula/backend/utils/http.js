const { Types: { ObjectId } } = require('mongoose')

/* Error con código HTTP: los services lanzan esto y el middleware
   de errores lo convierte en respuesta (400, 401, 403, 404, 409...). */
class ErrorHttp extends Error {
  /* extra: datos opcionales que viajan en la respuesta (ej. { codigo: 'SIN_CUPO' }) */
  constructor(status, mensaje, extra) {
    super(mensaje)
    this.status = status
    this.extra = extra
  }
}

const REGEX_CORREO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const REGEX_HORA = /^([01]\d|2[0-3]):[0-5]\d$/

/* ---------- Validadores ---------- */

function aObjectId(valor, campo = 'id') {
  if (typeof valor === 'string' && /^[a-f\d]{24}$/i.test(valor)) return new ObjectId(valor)
  throw new ErrorHttp(400, `${campo} no es válido`)
}

function texto(valor, campo, { min = 1, max = 255, requerido = true } = {}) {
  if (valor === undefined || valor === null || valor === '') {
    if (requerido) throw new ErrorHttp(400, `${campo} es obligatorio`)
    return undefined
  }
  if (typeof valor !== 'string') throw new ErrorHttp(400, `${campo} debe ser texto`)
  const v = valor.trim()
  if (v.length < min || v.length > max)
    throw new ErrorHttp(400, `${campo} debe tener entre ${min} y ${max} caracteres`)
  return v
}

function numero(valor, campo, { min, max, entero = true, requerido = true } = {}) {
  if (valor === undefined || valor === null || valor === '') {
    if (requerido) throw new ErrorHttp(400, `${campo} es obligatorio`)
    return undefined
  }
  const n = typeof valor === 'number' ? valor : Number(valor)
  if (!Number.isFinite(n) || (entero && !Number.isInteger(n)))
    throw new ErrorHttp(400, `${campo} debe ser un número${entero ? ' entero' : ''}`)
  if ((min !== undefined && n < min) || (max !== undefined && n > max))
    throw new ErrorHttp(400, `${campo} debe estar entre ${min} y ${max}`)
  return n
}

function paginar(q) {
  const pagina = Math.max(parseInt(q.page, 10) || 1, 1)
  const limite = Math.min(Math.max(parseInt(q.limit, 10) || 50, 1), 100)
  return { pagina, limite, salto: (pagina - 1) * limite }
}

/* ---------- Horarios ---------- */

const aMinutos = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/* Valida y normaliza los bloques [{ dia, horaInicio, horaFin }] */
function validarHorarios(horarios) {
  if (!Array.isArray(horarios) || horarios.length === 0)
    throw new ErrorHttp(400, 'horarios debe ser un arreglo con al menos un bloque')
  return horarios.map((h, i) => {
    const dia = Number(h?.dia)
    if (!Number.isInteger(dia) || dia < 1 || dia > 7)
      throw new ErrorHttp(400, `horarios[${i}].dia debe ser de 1 (lunes) a 7 (domingo)`)
    if (!REGEX_HORA.test(h?.horaInicio) || !REGEX_HORA.test(h?.horaFin))
      throw new ErrorHttp(400, `horarios[${i}]: las horas deben tener formato HH:MM`)
    if (aMinutos(h.horaFin) <= aMinutos(h.horaInicio))
      throw new ErrorHttp(400, `horarios[${i}]: horaFin debe ser mayor que horaInicio`)
    return { dia, horaInicio: h.horaInicio, horaFin: h.horaFin }
  })
}

/* ¿Dos listas de bloques se solapan en algún día y hora? */
const chocan = (a, b) =>
  a.some((x) =>
    b.some(
      (y) =>
        x.dia === y.dia &&
        aMinutos(x.horaInicio) < aMinutos(y.horaFin) &&
        aMinutos(y.horaInicio) < aMinutos(x.horaFin)
    )
  )

module.exports = {
  ErrorHttp, REGEX_CORREO, REGEX_HORA,
  aObjectId, texto, numero, paginar, validarHorarios, chocan
}
