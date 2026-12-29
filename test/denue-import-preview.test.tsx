import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import DenueImportPreview from '../app/admin/importar-negocios/DenueImportPreview';

vi.mock('../app/admin/importar-negocios/actions', () => ({
  listDenueBatches: vi.fn(),
  openDenueBatch: vi.fn(),
  saveDenueBatch: vi.fn(),
}));

const headers = 'denue_id,nombre_comercial,actividad_inegi,direccion,estado_revision,coincidencia_yajagon';

function upload(text: string) {
  fireEvent.change(screen.getByLabelText('Archivo CSV del DENUE'), {
    target: { files: [{ size: text.length, text: async () => text }] },
  });
}

it('previews prepared rows and filters name matches without publishing', async () => {
  render(<DenueImportPreview />);
  upload(`${headers}\r\n1,"Tienda, Centro",Comercio,Centro,candidato,\r\n2,Palapa Magon,Comida,Centro,coincidencia_por_nombre,Palapa Magon`);
  expect(await screen.findByText('Tienda, Centro')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'coincidencia_por_nombre' } });
  expect(screen.getByText('Palapa Magon', { exact: true })).toBeInTheDocument();
  expect(screen.queryByText('Tienda, Centro')).not.toBeInTheDocument();
});

it('rejects duplicate source ids', async () => {
  render(<DenueImportPreview />);
  upload(`${headers}\n1,Tienda,Comercio,Centro,candidato,\n1,Otro,Comercio,Centro,candidato,`);
  expect(await screen.findByRole('alert')).toHaveTextContent('el identificador se repite');
});
