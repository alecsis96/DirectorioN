// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireAdminPage: vi.fn(),
  getAdminFirestore: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('../lib/server/adminPageAuthorization', () => ({ requireAdminPage: mocks.requireAdminPage }));
vi.mock('../lib/server/firebaseAdmin', () => ({ getAdminFirestore: mocks.getAdminFirestore }));

import { saveDenueBatch } from '../app/admin/importar-negocios/actions';

const header = 'denue_id,nombre_comercial,actividad_inegi,direccion,estado_revision,coincidencia_yajagon';
const rows = ['1,Tienda,Comercio,Centro,candidato,', '2,Fonda,Comida,Centro,candidato,'];

beforeEach(() => {
  vi.resetAllMocks();
  mocks.requireAdminPage.mockResolvedValue({ uid: 'admin-1' });
});

it('authorizes before accessing Firestore', async () => {
  mocks.requireAdminPage.mockRejectedValue(new Error('denied'));
  await expect(saveDenueBatch([header, ...rows].join('\n'))).rejects.toThrow('denied');
  expect(mocks.getAdminFirestore).not.toHaveBeenCalled();
});

it('uses the same private batch for reordered retries', async () => {
  const documents = new Map<string, unknown>();
  const collection = vi.fn(() => ({ doc: (id: string) => id }));
  const create = vi.fn((id: string, data: unknown) => documents.set(id, data));
  mocks.getAdminFirestore.mockReturnValue({
    collection,
    runTransaction: async (work: (transaction: unknown) => Promise<boolean>) => work({
      get: async (id: string) => ({ exists: documents.has(id) }),
      create,
    }),
  });
  await expect(saveDenueBatch([header, ...rows].join('\n'))).resolves.toEqual({ ok: true, existing: false });
  await expect(saveDenueBatch([header, ...[...rows].reverse()].join('\n'))).resolves.toEqual({ ok: true, existing: true });
  expect(create).toHaveBeenCalledTimes(1);
  expect(collection).toHaveBeenCalledWith('denueImportBatches');
  expect(create.mock.calls[0][1]).toMatchObject({ count: 2, createdBy: 'admin-1' });
});
