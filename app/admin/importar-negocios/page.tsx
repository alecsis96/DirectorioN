import type { Metadata } from 'next';
import DenueImportPreview from './DenueImportPreview';

export const metadata: Metadata = {
  title: 'Importar negocios | YajaGon',
  robots: { index: false, follow: false },
};

export default function ImportBusinessPage() {
  return <DenueImportPreview />;
}
