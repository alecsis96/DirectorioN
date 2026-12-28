import type { NextApiRequest, NextApiResponse } from 'next';

export default function handler(_request: NextApiRequest, response: NextApiResponse) {
  response.setHeader('Cache-Control', 'no-store');
  return response.status(410).json({ error: 'Actualiza el panel para gestionar las imágenes.' });
}
