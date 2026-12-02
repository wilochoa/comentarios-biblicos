// Reglas de forma de las traducciones que se pueden revisar solas:
//
// 1. Citas del versículo («lemas»): cuando Tyndale cita el versículo que
//    comenta («51:2 Wash me . . . Purify me: The psalmist…»), la traducción usa
//    el texto de la Reina-Valera 1909, no una traducción del inglés. Si la RVA
//    dice algo distinto y la nota explica justamente esa palabra, la frase va en
//    cursiva (*gobernantes (o dioses)*:) y no se revisa.
// 2. Detalles mecánicos que unir.mjs corrige solo: «...» → «…», sin punto
//    después de la referencia inicial («Sal 51 Texto», no «Sal 51. Texto») y
//    sin comillas «» alrededor de la cita del versículo.
// 3. Comentarios con `"formato_citas": "sin-referencia"` en comentarios.json
//    (Abbott): la nota cita unas palabras del versículo sin número
//    («Rude in speech; unskilful in oratory.—Made manifest; made known»). La
//    traducción las escribe «Basto en la palabra: poco diestro… • Manifiestos:
//    dados a conocer» y se revisan igual contra la RVA; el versículo sale del
//    id de la sección (v6) y el capítulo, de la unidad.
// 4. Comentarios con `"formato_citas": "numerada"` (Calvino): la nota de cada
//    versículo empieza con su número y unas palabras del versículo cerradas
//    con punto o «etc.» («3. What indeed if some, etc. As before…»); los
//    párrafos siguientes pueden empezar con otra cita sin número. En la
//    traducción: «3. ¿Pues qué si algunos…? …». El versículo es el número del
//    párrafo o, si no tiene, el último visto (o el del id de la sección).
import { comentario as datosComentario, obtenerJson } from './lib.mjs';
import { modernizar } from './versiculo.mjs';

// ---------------------------------------------------------------------------
// Texto de la RVA 1909
// ---------------------------------------------------------------------------
async function versos(traduccion, usfm, capitulo) {
  const cap = await obtenerJson(`${traduccion}/${usfm}/${capitulo}.json`);
  const lista = (cap?.chapter?.content ?? []).filter((x) => x.type === 'verse');
  const plano = (v) => (v.content ?? []).map((c) => (typeof c === 'string' ? c : c?.text ?? '')).join(' ');
  return new Map(lista.map((v) => [v.number, plano(v)]));
}

export async function versosRva(usfm, capitulo) {
  const mapa = await versos('spa_r09', usfm, capitulo);
  return new Map([...mapa].map(([n, t]) => [n, modernizar(t)]));
}

/**
 * Texto en inglés del versículo (Berean Standard Bible y King James, dominio
 * público), para saber si una frase del original en inglés es una cita del
 * versículo o una oración del propio Tyndale que termina en «:».
 */
async function versosIngles(usfm, capitulo) {
  const [bsb, kjv] = await Promise.all([versos('BSB', usfm, capitulo), versos('eng_kjv', usfm, capitulo)]);
  const mapa = new Map();
  for (const [n, t] of bsb) mapa.set(n, `${t} ${kjv.get(n) ?? ''}`);
  return mapa;
}

// ---------------------------------------------------------------------------
// Correcciones mecánicas (las aplica unir.mjs)
// ---------------------------------------------------------------------------
const REF_INICIAL_CON_PUNTO = /^((?:[1-3]\s?)?[A-ZÁÉÍÓÚ][a-záéíóúñ]{0,4}\.?\s\d+(?:[–-]\d+)?)\.(\s)/gm;
const LEMA_ENTRE_COMILLAS = /^(\d+:\d+(?:[-–]\d+)?\s)«([^»\n]{1,120})»(?=:\s)/gm;
const VINETA_ENTRE_COMILLAS = /(•\s)«([^»\n]{1,120})»(?=:\s)/g;

export function normalizarForma(texto) {
  return texto
    .replace(/\.\s?\.\s?\./g, '…')
    .replace(REF_INICIAL_CON_PUNTO, '$1$2')
    .replace(LEMA_ENTRE_COMILLAS, '$1$2')
    .replace(VINETA_ENTRE_COMILLAS, '$1$2');
}

/** Errores de forma (para archivos editados a mano; unir.mjs ya los corrige). */
export function erroresDeForma(texto) {
  const errores = [];
  if (/\.\s?\.\s?\./.test(texto)) errores.push('usa «...»: escribe «…»');
  if (new RegExp(REF_INICIAL_CON_PUNTO.source, 'm').test(texto)) {
    errores.push('la referencia inicial lleva punto: escribe «Sal 51 Texto», no «Sal 51. Texto»');
  }
  if (new RegExp(LEMA_ENTRE_COMILLAS.source, 'm').test(texto) || new RegExp(VINETA_ENTRE_COMILLAS.source).test(texto)) {
    errores.push('la cita del versículo va sin comillas: «51:2 Lávame más y más…:», no «51:2 «Lávame»:»');
  }
  return errores;
}

// ---------------------------------------------------------------------------
// Citas del versículo
// ---------------------------------------------------------------------------
const parrafos = (texto) => texto.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
// «51:2 Frase: texto» al inicio del párrafo, o «• Frase: texto» dentro de él.
const REF_INICIO = /^(\d+):(\d+)(?:\s*[-–]\s*(\d+))?\s/;
const LEMA_INICIO = /^(\d+):(\d+)(?:\s*[-–]\s*(\d+))?\s+([^:•\n]{2,110}?):\s/;
const LEMA_VINETA = /•\s+([^:•\n]{2,110}?):\s/g;

// Una cita del versículo es una frase corta; una oración larga terminada en «:» no lo es.
const esFrase = (frase) => !/\d/.test(frase) && frase.split(/\s+/).length <= 8 && !/[.;!?]\s/.test(frase);

/** Citas del versículo en un texto: [{ clave, capitulo, desde, hasta, frase }]. */
export function citasDe(texto) {
  const citas = [];
  for (const p of parrafos(texto.replace(/\.\s?\.\s?\./g, '…'))) {
    const r = REF_INICIO.exec(p);
    if (!r) continue;
    const capitulo = Number(r[1]);
    const desde = Number(r[2]);
    const hasta = r[3] ? Number(r[3]) : desde;
    const ref = `${capitulo}:${desde}${r[3] ? `-${hasta}` : ''}`;
    const m = LEMA_INICIO.exec(p);
    if (m && esFrase(m[4])) citas.push({ clave: `${ref}#0`, ref, capitulo, desde, hasta, frase: m[4].trim() });
    let n = 0;
    for (const v of p.matchAll(LEMA_VINETA)) {
      n++;
      if (esFrase(v[1])) citas.push({ clave: `${ref}#${n}`, ref, capitulo, desde, hasta, frase: v[1].trim() });
    }
  }
  return citas;
}

const VACIAS_EN = new Set(['the', 'and', 'that', 'his', 'her', 'their', 'you', 'your', 'for', 'with', 'from', 'this', 'was', 'were', 'are', 'not', 'him', 'them', 'they', 'will', 'shall', 'have', 'had', 'has', 'who', 'what', 'all', 'but', 'into', 'upon', 'unto']);
const palabrasEn = (s) => s.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 3 && !VACIAS_EN.has(w));
const raizEn = (w) => w.replace(/(ing|ed|es|s)$/, '').slice(0, 5);

const VACIAS = new Set(['los', 'las', 'del', 'que', 'por', 'con', 'una', 'uno', 'unos', 'mis', 'sus', 'tus', 'nos', 'les', 'para', 'como', 'pero', 'más', 'mas', 'este', 'esta', 'ese', 'esa', 'son', 'fue', 'ser', 'hay', 'muy', 'sin', 'entre', 'sobre', 'cuando', 'donde', 'todo', 'toda', 'todos', 'todas']);
// Sin acentos, «ph» = «f», sin «h» ni letras dobles: la RVA de 1909 escribe
// «Thare», «Potiphar», «Ephraim», «Rabbí»; la traducción usa la forma actual.
const palabras = (s) =>
  s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-zñ\s]/g, ' ').replace(/ph/g, 'f').replace(/h/g, '')
    .replace(/([a-z])\1/g, '$1')
    .split(/\s+/).filter((w) => w.length >= 3 && !VACIAS.has(w));
// Raíz simple para tolerar flexión («quebrantado» / «quebrantaste»).
const raiz = (w) => w.slice(0, Math.max(4, Math.ceil(w.length * 0.7)));

// Nombres propios (palabras con mayúscula), ya normalizados como en `palabras`.
const nombres = (s) => (s.match(/\p{Lu}\p{L}+/gu) ?? []).flatMap((w) => palabras(w));

function distancia(a, b) {
  let previa = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const fila = [i];
    for (let j = 1; j <= b.length; j++) {
      fila[j] = Math.min(previa[j] + 1, fila[j - 1] + 1, previa[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previa = fila;
  }
  return previa[b.length];
}

// La traducción escribe los nombres en su forma actual (nombres.md) y la RVA
// de 1909 en la antigua: «Belén» / «Bethlehem», «Jerusalén» / «Jerusalem».
// Un nombre cuenta si se parece a un nombre de la RVA: misma inicial y una o
// dos letras de diferencia, según el largo.
const nombreParecido = (w, nombresRva) =>
  w.length >= 4 &&
  nombresRva.some((n) => n[0] === w[0] && distancia(w, n) <= (Math.min(w.length, n.length) >= 5 ? 2 : 1));

/** Qué tanto de la frase está en el texto de la RVA (0 a 1). */
export function cobertura(frase, rva) {
  const limpia = frase.replace(/\([^)]*\)/g, ' ');
  const objetivo = palabras(limpia);
  if (!objetivo.length) return 1;
  const raices = new Set(palabras(rva).map(raiz));
  const nombresFrase = new Set(nombres(limpia));
  const nombresRva = nombres(rva);
  const esta = (w) => raices.has(raiz(w)) || (nombresFrase.has(w) && nombreParecido(w, nombresRva));
  return objetivo.filter(esta).length / objetivo.length;
}

const enRango = (mapa, c, margen) => {
  const out = [];
  for (let v = c.desde - margen; v <= c.hasta + margen; v++) if (mapa.has(v)) out.push(mapa.get(v));
  return out.join(' ');
};

/** ¿La frase en inglés sale del versículo? (si no, es una oración de Tyndale, no una cita). */
async function esCitaDelVersiculo(libro, c) {
  const ingles = enRango(await versosIngles(libro, c.capitulo), c, 1);
  if (!ingles) return false;
  const objetivo = palabrasEn(c.frase.replace(/\([^)]*\)/g, ' '));
  if (!objetivo.length) return false;
  const raices = new Set(palabrasEn(ingles).map(raizEn));
  return objetivo.filter((w) => raices.has(raizEn(w))).length / objetivo.length >= 0.5;
}

/**
 * Revisa las citas del versículo de una sección contra la RVA 1909. Solo
 * revisa las frases que en el original en inglés son de verdad una cita del
 * versículo (están en el texto bíblico en inglés), no las oraciones de Tyndale
 * que terminan en «:».
 */
const MENSAJE_RVA =
  'Usa las palabras de la RVA (solo la parte que la nota cita; «…» si saltas texto). Si la RVA dice algo distinto ' +
  'y la nota explica justamente esa palabra, escribe la frase en cursiva: *frase*:';

/**
 * Versículos desde..hasta de la RVA. Si el rango pasa del último versículo con
 * texto del capítulo (o empieza antes del primero), agrega el comienzo del
 * capítulo siguiente (o el final del anterior): en algunos capítulos la RVA
 * numera distinto que la KJV que comenta el autor (Nm 12:16 de la KJV es Nm 13:1
 * en la RVA, que deja 12:16 vacío). `obtener(libro, capitulo)` devuelve un Map
 * número → texto.
 */
export async function textoRva(libro, capitulo, desde, hasta, obtener = versosRva) {
  const conTexto = async (cap) => {
    if (cap < 1) return new Map();
    const mapa = await obtener(libro, cap);
    return new Map([...mapa].filter(([, t]) => t?.trim()));
  };
  const versos = await conTexto(capitulo);
  if (!versos.size) return [];
  const numeros = [...versos.keys()];
  const primero = Math.min(...numeros);
  const ultimo = Math.max(...numeros);
  const anterior = desde < primero ? await conTexto(capitulo - 1) : new Map();
  const fin = Math.max(0, ...anterior.keys());
  const siguiente = hasta > ultimo ? await conTexto(capitulo + 1) : new Map();
  const textos = [];
  for (let v = desde; v <= hasta; v++) {
    const [mapa, n] = v < primero ? [anterior, fin - (primero - v) + 1] : v > ultimo ? [siguiente, v - ultimo] : [versos, v];
    if (mapa.has(n)) textos.push(mapa.get(n));
  }
  return textos;
}

// Desfase máximo (en versículos) entre la numeración de la KJV que comenta el
// autor y la de la RVA. En Job 38–41 la RVA corre hasta 5 versículos.
const DESFASE_MAXIMO = 8;

/** Revisa una cita traducida (c) contra la RVA, si su par en inglés (enIngles) es de verdad una cita del versículo. */
async function revisarUna(libro, c, enIngles) {
  if (!enIngles || /^\*.*\*$/.test(c.frase)) return null;
  if (!(await esCitaDelVersiculo(libro, enIngles))) return null;
  // Un versículo de margen: la numeración de la RVA a veces difiere en uno.
  const rva = await textoRva(libro, c.capitulo, c.desde - 1, c.hasta + 1);
  if (!rva.length || cobertura(c.frase, rva.join(' ')) >= 0.6) return null;
  // Si no aparece, busca la misma ventana corrida hasta DESFASE_MAXIMO versículos
  // (también en el capítulo vecino): en algunos libros la RVA numera distinto.
  for (let d = 1; d <= DESFASE_MAXIMO; d++) {
    for (const s of [-d, d]) {
      const corrido = await textoRva(libro, c.capitulo, c.desde + s - 1, c.hasta + s + 1);
      if (corrido.length && cobertura(c.frase, corrido.join(' ')) >= 0.6) return null;
    }
  }
  const exacto = await textoRva(libro, c.capitulo, c.desde, c.hasta);
  return `la cita «${c.frase}» (${c.ref}) no sale de la RVA 1909, que dice: «${(exacto.length ? exacto : rva).join(' ')}». ${MENSAJE_RVA}`;
}

// --- Citas sin referencia (Abbott) -----------------------------------------
// Original: las citas de una nota se separan con raya y terminan en «;», «.» o «, &c.».
const RAYA_ENTRE_CITAS = /\.?\s*—\s*(?=[A-Z"“‘])/;
/** Citas de un original sin referencia: [{ clave, frase }] (clave = párrafo#posición). */
// Gill cierra con «,....» la cita que sigue en los párrafos siguientes; esas
// citas pueden ser más largas que las de Abbott (hasta 20 palabras).
const CITA_CORTADA = /^(.{2,160}?),?\.\.\.\.(?:\s|$)/;
const esCitaLarga = (frase) => !/\d/.test(frase) && frase.split(/\s+/).length <= 20 && !/[.;!?]\s/.test(frase);

export function citasSinReferenciaOriginal(texto) {
  const citas = [];
  parrafos(texto).forEach((p, i) => {
    p.split(RAYA_ENTRE_CITAS).forEach((trozo, n) => {
      const cortada = CITA_CORTADA.exec(trozo);
      if (cortada && esCitaLarga(cortada[1].trim())) {
        citas.push({ clave: `${i}#${n}`, frase: cortada[1].trim() });
        return;
      }
      const frase = trozo.split(/[;.:]|,?\s*&c/)[0].trim();
      if (frase.length >= 2 && frase !== trozo.trim() && esFrase(frase)) citas.push({ clave: `${i}#${n}`, frase });
    });
  });
  return citas;
}
/** Citas de una traducción sin referencia: «Frase: texto • Otra frase: texto». */
export function citasSinReferenciaTraduccion(texto) {
  const citas = [];
  parrafos(texto.replace(/\.\s?\.\s?\./g, '…')).forEach((p, i) => {
    p.split(/\s•\s/).forEach((trozo, n) => {
      const m = /^([^:•\n]{2,160}?):\s/.exec(trozo);
      if (m && (esFrase(m[1]) || (/…$/.test(m[1].trim()) && esCitaLarga(m[1].replace(/…$/, ''))))) {
        citas.push({ clave: `${i}#${n}`, frase: m[1].trim() });
      }
    });
  });
  return citas;
}


// --- Citas numeradas (Calvino) -----------------------------------------------
const CITA_NUMERADA_EN = /^(?:(\d+)\.\s+)?([^.\n]{2,120}?)(?:,?\s*etc\.|\.)(?=\s|$)/;
const CITA_NUMERADA_ES = /^(?:(\d+)\.\s+)?([^.\n…]{2,140}?…?)(?:\.|(?<=…))(?=[\s;,:?!]|$)/;
const esCitaCorta = (frase) => !/\d/.test(frase) && frase.split(/\s+/).length <= 12 && !/[;!?]\s/.test(frase);

/** Citas numeradas de un texto: [{ clave, verso, frase }] (clave = índice del párrafo). */
export function citasNumeradas(texto, { ingles = false, primerVerso = 1 } = {}) {
  const citas = [];
  let verso = primerVerso;
  parrafos(texto.replace(/\.\s?\.\s?\./g, '…')).forEach((p, i) => {
    const m = (ingles ? CITA_NUMERADA_EN : CITA_NUMERADA_ES).exec(p);
    if (m?.[1]) verso = Number(m[1]);
    if (m && esCitaCorta(m[2].trim())) citas.push({ clave: String(i), verso, frase: m[2].trim() });
  });
  return citas;
}

const formatoCitas = (id) => {
  try {
    return (id && datosComentario(id)?.formato_citas) || 'con-referencia';
  } catch {
    return 'con-referencia';
  }
};

/**
 * Revisa las citas del versículo de una sección contra la RVA 1909. Solo
 * revisa las frases que en el original en inglés son de verdad una cita del
 * versículo (están en el texto bíblico en inglés), no las oraciones del autor
 * que terminan en «:». Con `comentario`, `unidad` y `seccion` reconoce también
 * los comentarios que citan sin referencia (formato_citas: "sin-referencia").
 */
export async function revisarCitas({ libro, original, traduccion, comentario, unidad, seccion }) {
  const errores = [];
  if (formatoCitas(comentario) === 'numerada') {
    const capitulo = Number(unidad);
    const primerVerso = Number(/^v(\d+)/.exec(seccion ?? '')?.[1] ?? 1);
    if (!Number.isInteger(capitulo)) return errores;
    const donde = (verso) => ({ capitulo, desde: verso, hasta: verso, ref: `${capitulo}:${verso}` });
    const citasOriginal = new Map(citasNumeradas(original, { ingles: true, primerVerso }).map((c) => [c.clave, { ...donde(c.verso), ...c }]));
    for (const c of citasNumeradas(traduccion, { primerVerso })) {
      const enIngles = citasOriginal.get(c.clave);
      const e = await revisarUna(libro, { ...donde(enIngles?.verso ?? c.verso), ...c }, enIngles);
      if (e) errores.push(e);
    }
    return errores;
  }
  if (formatoCitas(comentario) === 'sin-referencia') {
    const verso = /^v(\d+)/.exec(seccion ?? '');
    const capitulo = Number(unidad);
    if (!verso || !Number.isInteger(capitulo)) return errores; // introducciones: no citan un versículo
    const donde = { capitulo, desde: Number(verso[1]), hasta: Number(verso[1]), ref: `${capitulo}:${verso[1]}` };
    const citasOriginal = new Map(citasSinReferenciaOriginal(original).map((c) => [c.clave, { ...donde, ...c }]));
    for (const c of citasSinReferenciaTraduccion(traduccion)) {
      const e = await revisarUna(libro, { ...donde, ...c }, citasOriginal.get(c.clave));
      if (e) errores.push(e);
    }
    return errores;
  }
  const citasOriginal = new Map(citasDe(original).map((c) => [c.clave, c]));
  for (const c of citasDe(traduccion)) {
    const e = await revisarUna(libro, c, citasOriginal.get(c.clave));
    if (e) errores.push(e);
  }
  return errores;
}
