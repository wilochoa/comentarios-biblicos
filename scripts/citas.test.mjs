import { test } from 'node:test';
import assert from 'node:assert/strict';
import { citasDe, cobertura, erroresDeForma, normalizarForma } from './citas.mjs';

test('corrige lo mecánico: puntos suspensivos, punto tras la referencia y comillas en la cita', () => {
  const antes = 'Sal 51–65. Estos salmos…\n\nSal 51. Esta oración.\n\n51:2 «Lávame... Purifícame»: El salmista ora. • «me has quebrantado»: Todo su ser.\n\n50:17 el castigo . . . mis palabras: Los impíos.';
  const despues = normalizarForma(antes);
  assert.equal(
    despues,
    'Sal 51–65 Estos salmos…\n\nSal 51 Esta oración.\n\n51:2 Lávame… Purifícame: El salmista ora. • me has quebrantado: Todo su ser.\n\n50:17 el castigo … mis palabras: Los impíos.',
  );
  assert.deepEqual(erroresDeForma(despues), []);
  assert.equal(erroresDeForma(antes).length, 3);
});

test('encuentra las citas del versículo, no las oraciones largas', () => {
  const citas = citasDe('51:2 Lávame… límpiame: El salmista ora (51:7).\n\n18:20-21 El Dios omnisciente fue cauteloso en su juicio y en todo lo que hizo con ellos: Él sabía.\n\n51:8 Recuperar el gozo es un regalo. • me has quebrantado: Todo su ser.');
  assert.deepEqual(citas.map((c) => [c.ref, c.frase]), [['51:2', 'Lávame… límpiame'], ['51:8', 'me has quebrantado']]);
});

test('mide qué tanto de la cita sale de la RVA (sin acentos, «h» ni flexión fina)', () => {
  const rva = 'Lávame más y más de mi maldad, y límpiame de mi pecado.';
  assert.equal(cobertura('Lávame… límpiame', rva), 1);
  assert.ok(cobertura('Lávame… Purifícame', rva) < 0.6);
  assert.equal(cobertura('tomó Taré', 'Y tomó Thare a Abram su hijo'), 1);
  assert.equal(cobertura('lo vendieron en Egipto a Potifar', 'lo vendieron en Egipto a Potiphar'), 1);
  assert.equal(cobertura('Rabí', 'no queráis ser llamados Rabbí'), 1);
  assert.equal(cobertura('gobernantes (o dioses)', 'gobernantes'), 1);
});

test('acepta los nombres propios en su forma actual frente a la de la RVA', () => {
  const rva = 'Y COMO fue nacido Jesús en Bethlehem de Judea en días del rey Herodes, he aquí unos magos vinieron del oriente a Jerusalem,';
  assert.equal(cobertura('Belén', rva), 1);
  assert.equal(cobertura('a Jerusalén', rva), 1);
  // Solo los nombres: una palabra común distinta sigue sin pasar.
  assert.ok(cobertura('Sabios', rva) < 0.6);
  assert.ok(cobertura('belén', 'nacido en bethlehem') < 0.6);
  // Un nombre distinto con la misma inicial tampoco pasa.
  assert.ok(cobertura('Betania', rva) < 0.6);
});

test('encuentra las citas sin referencia (Abbott) en el original y en la traducción', async () => {
  const { citasSinReferenciaOriginal, citasSinReferenciaTraduccion } = await import('./citas.mjs');
  const original = 'Rude in speech; unskilful in oratory.—Made manifest; made known; that is, they had opportunities.\n\nIn Damascus, &c. The apostle here mentions a case.—Kept the city—with a garrison; guarded the gates.\n\nThis language is obscure; no satisfactory explanation of it has been given.';
  assert.deepEqual(citasSinReferenciaOriginal(original).map((c) => [c.clave, c.frase]), [
    ['0#0', 'Rude in speech'], ['0#1', 'Made manifest'], ['1#0', 'In Damascus'], ['1#1', 'Kept the city—with a garrison'], ['2#0', 'This language is obscure'],
  ]);
  const traduccion = 'Basto en la palabra: poco diestro en la oratoria. • Manifiestos: dados a conocer.\n\nEn Damasco...: El apóstol menciona un caso. • Guardaba la ciudad: custodiaba las puertas.\n\nEste lenguaje es oscuro; no se ha dado ninguna explicación.';
  assert.deepEqual(citasSinReferenciaTraduccion(traduccion).map((c) => [c.clave, c.frase]), [
    ['0#0', 'Basto en la palabra'], ['0#1', 'Manifiestos'], ['1#0', 'En Damasco…'], ['1#1', 'Guardaba la ciudad'],
  ]);
});

test('reconoce la cita larga que Gill corta con «,....»', async () => {
  const { citasSinReferenciaOriginal, citasSinReferenciaTraduccion } = await import('./citas.mjs');
  const original = 'I say the truth in Christ, I lie not,.... The apostle being about to discourse.\n\nmy conscience bearing me witness. The apostle calls his conscience.';
  assert.deepEqual(citasSinReferenciaOriginal(original).map((c) => c.frase), ['I say the truth in Christ, I lie not', 'my conscience bearing me witness']);
  const traduccion = 'Verdad digo en Cristo, no miento…: Estando el apóstol a punto de tratar.\n\ndándome testimonio mi conciencia: El apóstol llama a su conciencia.';
  assert.deepEqual(citasSinReferenciaTraduccion(traduccion).map((c) => c.frase), ['Verdad digo en Cristo, no miento…', 'dándome testimonio mi conciencia']);
});

test('busca en el capítulo vecino cuando la RVA numera distinto (Nm 12:16 = 13:1)', async () => {
  const { textoRva } = await import('./citas.mjs');
  const caps = {
    11: new Map([[1, 'once uno'], [35, 'once final']]),
    12: new Map([[14, 'doce catorce'], [15, 'doce quince'], [16, '']]),
    13: new Map([[1, 'Y después movió el pueblo de Haseroth'], [2, 'trece dos']]),
  };
  const obtener = async (_libro, cap) => caps[cap] ?? new Map();
  // 12:16 vacío en la RVA: con el margen de uno (15–17) entra 13:1 y 13:2.
  assert.deepEqual(await textoRva('NUM', 12, 15, 17, obtener), ['doce quince', 'Y después movió el pueblo de Haseroth', 'trece dos']);
  // Solo 12:16: sale 13:1, no un texto vacío.
  assert.deepEqual(await textoRva('NUM', 12, 16, 16, obtener), ['Y después movió el pueblo de Haseroth']);
  // Dentro del capítulo no cambia nada.
  assert.deepEqual(await textoRva('NUM', 12, 14, 15, obtener), ['doce catorce', 'doce quince']);
  // Antes del primer versículo con texto: entra el final del capítulo anterior.
  assert.deepEqual(await textoRva('NUM', 12, 13, 14, obtener), ['once final', 'doce catorce']);
});

test('una ventana corrida cae entera en el capítulo vecino (Job 39–40: la RVA corre hasta 5 versículos)', async () => {
  const { textoRva } = await import('./citas.mjs');
  const caps = {
    39: new Map(Array.from({ length: 35 }, (_, i) => [i + 1, `39:${i + 1}`])),
    40: new Map(Array.from({ length: 24 }, (_, i) => [i + 1, `40:${i + 1}`])),
    41: new Map(Array.from({ length: 25 }, (_, i) => [i + 1, `41:${i + 1}`])),
  };
  const obtener = async (_libro, cap) => caps[cap] ?? new Map();
  // KJV 40:1-5 = RVA 39:31-35: la ventana corrida 5 hacia atrás queda toda en el capítulo anterior.
  assert.deepEqual(await textoRva('JOB', 40, -4, 0, obtener), ['39:31', '39:32', '39:33', '39:34', '39:35']);
  // Y hacia adelante, toda en el siguiente, sin empezar desde el versículo 1.
  assert.deepEqual(await textoRva('JOB', 40, 27, 28, obtener), ['41:3', '41:4']);
});

test('reconoce las citas numeradas de Calvino', async () => {
  const { citasNumeradas } = await import('./citas.mjs');
  const original = '3. What indeed if some, etc. As before, while regarding the Jews.\n\nShall their unbelief, etc. Katargein is properly to render void.\n\n1. Though Paul has clearly proved that bare circumcision brought nothing to the Jews, yet since.';
  assert.deepEqual(citasNumeradas(original, { ingles: true, primerVerso: 3 }).map((c) => [c.clave, c.verso, c.frase]), [['0', 3, 'What indeed if some'], ['1', 3, 'Shall their unbelief']]);
  const traduccion = '3. ¿Pues qué si algunos…? Como antes, al considerar a los judíos.\n\n¿La incredulidad de ellos…? *Katargein* significa propiamente anular.';
  assert.deepEqual(citasNumeradas(traduccion, { primerVerso: 3 }).map((c) => [c.clave, c.frase]), [['0', '¿Pues qué si algunos…'], ['1', '¿La incredulidad de ellos…']]);
});
