import type { Metadata, Viewport } from 'next';
import { Geist, Instrument_Serif } from 'next/font/google';
import './globals.css';

const sans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] });
const serif = Instrument_Serif({ variable: '--font-serif-display', weight: '400', subsets: ['latin'] });

const description = 'Full-Stack Product Engineer. Walk an explorable 3D city of Chirag Gour\'s projects, or read the plain CV at /cv.';
export const metadata: Metadata = {
  metadataBase: new URL('https://chirag-world.vercel.app'),
  title: 'Chirag Gour — The City',
  description,
  openGraph: { title: 'Chirag Gour — a portfolio you can walk through', description, url: '/', siteName: 'Chirag Gour', type: 'website' },
  twitter: { card: 'summary_large_image', title: 'Chirag Gour — a portfolio you can walk through', description },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, maximumScale: 1, themeColor: '#d9d3c7' };

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable} h-full antialiased`}>
      <body className="h-full">{children}</body>
    </html>
  );
}
