'use server';

import { createHash } from 'node:crypto';
import { requireAdminPage } from '../../../lib/server/adminPageAuthorization';
import { getAdminFirestore } from '../../../lib/server/firebaseAdmin';
import { parsePreparedDenue, type Row } from './preparedDenue';

const ROUTE = '/admin/importar-negocios';
const COLLECTION = 'denueImportBatches';

export async function saveDenueBatch(csv: string): Promise<
  { ok: true; existing: boolean } | { ok: false; message: string }
> {
  const actor = await requireAdminPage(ROUTE);
  if (typeof csv !== 'string' || Buffer.byteLength(csv, 'utf8') > 128 * 1024) {
    return { ok: false, message: 'El lote guardado debe pesar menos de 128 KB.' };
  }
  let rows: Row[];
  try {
    rows = parsePreparedDenue(csv);
  } catch {
    return { ok: false, message: 'El lote contiene filas o identificadores inválidos.' };
  }
  if (rows.length > 50) return { ok: false, message: 'El lote admite hasta 50 registros.' };

  const ordered = [...rows].sort((left, right) => left.id.localeCompare(right.id));
  const id = createHash('sha256').update(JSON.stringify(ordered)).digest('hex');
  const db = getAdminFirestore();
  const ref = db.collection(COLLECTION).doc(id);

  const existing = await db.runTransaction(async (transaction) => {
    if ((await transaction.get(ref)).exists) return true;
    transaction.create(ref, {
      rows,
      count: rows.length,
      createdBy: actor.uid,
      createdAt: new Date(),
    });
    return false;
  });

  return { ok: true, existing };
}

export async function listDenueBatches() {
  await requireAdminPage(ROUTE);
  const snapshot = await getAdminFirestore().collection(COLLECTION)
    .orderBy('createdAt', 'desc').select('createdAt', 'count').limit(10).get();
  return snapshot.docs.map((document) => ({
    id: document.id,
    count: document.get('count') as number,
    date: document.get('createdAt').toDate().toISOString().slice(0, 10) as string,
  }));
}

export async function openDenueBatch(id: string): Promise<Row[]> {
  await requireAdminPage(ROUTE);
  if (typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id)) throw new Error('Lote inválido.');
  const document = await getAdminFirestore().collection(COLLECTION).doc(id).get();
  if (!document.exists) throw new Error('El lote no existe.');
  return document.get('rows') as Row[];
}
