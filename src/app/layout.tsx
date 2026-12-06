import type { Metadata, Viewport } from 'next';
import { Archivo_Black, Space_Mono, Syne } from 'next/font/google';
import './globals.css';

const archivoBlack = Archivo_Black({ weight: '400', subsets: ['latin'], variable: '--font-display' });
const syne = Syne({ weight: ['700', '800'], subsets: ['latin'], variable: '--font-syne' });
const spaceMono = Space_Mono({ weight: ['400', '700'], subsets: ['latin'], variable: '--font-mono' });

const googleSiteVerification = (process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || '').trim();

export const metadata: Metadata = {
  title: 'anime realm // tech team',
  description: 'Scroll-driven 3D manga Sakura Street recruitment landing page for the Anime Realm Tech Team.',
  ...(googleSiteVerification
    ? { verification: { google: googleSiteVerification } }
    : {}),
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${archivoBlack.variable} ${syne.variable} ${spaceMono.variable}`}>
      <body data-theme="day">{children}</body>
    </html>
  );
}
