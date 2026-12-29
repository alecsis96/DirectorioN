import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { cache } from 'react';

import BusinessDetailView from '../../../components/BusinessDetailView';
import { getAdminFirestore } from '../../../lib/server/firebaseAdmin';
import { isVisible } from '../../../lib/businessHelpers';
import { getPublicBusiness } from '../../../lib/server/publicBusinessData';

export const revalidate = 60; // Cache for 60 seconds

type PageProps = {
  params: Promise<{
    id: string;
  }>;
};

const fetchBusinessById = cache(getPublicBusiness);

export async function generateStaticParams() {
  const db = getAdminFirestore();
  const snapshot = await db.collection('businesses').where('businessStatus', '==', 'published').get();
  return snapshot.docs.filter((doc) => isVisible(doc.data())).map((doc) => ({ id: doc.id }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const business = await fetchBusinessById(id);
  if (!business) {
    return {
      title: 'Negocio no encontrado',
      description: 'Este negocio no está disponible.',
    };
  }
  const images =
    business.images?.map((item) => item?.url).filter((url): url is string => Boolean(url)) || [];

  return {
    title: `${business.name} | Directorio Yajalon`,
    description:
      business.description ||
      `Información de ${business.name}. Conoce su galería, contacto, reseñas y ubicación en Yajalón.`,
    openGraph: {
      title: `${business.name} | Directorio Yajalon`,
      description:
        business.description ||
        `Información de ${business.name}. Conoce su galería, contacto, reseñas y ubicación en Yajalón.`,
      ...(images.length ? { images } : {}),
    },
  };
}

export default async function BusinessDetailAppPage({ params }: PageProps) {
  const { id } = await params;
  const business = await fetchBusinessById(id);
  if (!business) {
    notFound();
  }

  return (
    <main className="directory-palette min-h-[calc(100dvh-5rem)] bg-slate-50 text-slate-800 md:min-h-screen">
      <section className="max-w-5xl mx-auto">
        <BusinessDetailView business={business} directoryPage />
      </section>
    </main>
  );
}
