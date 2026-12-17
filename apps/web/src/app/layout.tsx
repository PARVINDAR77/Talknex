import type { Metadata } from 'next';
import { Instrument_Serif, Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import '../styles/globals.css';
import { ShellLayout } from '../components/layout/ShellLayout';

const instrumentSerif = Instrument_Serif({
  subsets: ['latin'],
  weight: ['400'],
  style: ['normal', 'italic'],
  variable: '--font-editorial',
  display: 'swap'
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
  display: 'swap'
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap'
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://emperornexus.com';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'EmperorNexus — Unified AI Voice Calls, AI Chat & Website Script Platform',
    template: '%s | EmperorNexus'
  },
  description:
    'Turn any website or phone line into an autonomous revenue desk. Launch AI voice calls on Phone & WhatsApp, AI website & WhatsApp chat, and a 1-line embed script in minutes.',
  keywords: [
    'EmperorNexus',
    'AI Voice Calling Platform',
    'AI Website Chat Widget',
    'WhatsApp Business Voice Calls',
    'Website Embed Script AI',
    'Call Now WhatsApp Automation',
    'Hindi Gujarati English AI Agents'
  ],
  authors: [{ name: 'EmperorNexus' }],
  creator: 'EmperorNexus',
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: SITE_URL,
    siteName: 'EmperorNexus',
    title: 'EmperorNexus — AI Voice Calls, AI Chat & Website Script Platform',
    description:
      'Autonomous AI voice calls, website & WhatsApp chat, and copy-paste website script integration built for modern businesses.',
    images: [
      {
        url: '/brand/emperornexus-plan-brochure.png',
        width: 1200,
        height: 1600,
        alt: 'EmperorNexus Unified AI Voice & Chat Platform'
      },
      {
        url: '/logo.png',
        width: 1820,
        height: 520,
        alt: 'EmperorNexus Official Logo'
      }
    ]
  },
  twitter: {
    card: 'summary_large_image',
    title: 'EmperorNexus — AI Voice Calls, AI Chat & Website Script Platform',
    description:
      'Autonomous AI voice calls, AI website & WhatsApp chat, and copy-paste script integration.',
    creator: '@emperornexus',
    images: ['/brand/emperornexus-plan-brochure.png', '/logo.png']
  },
  robots: {
    index: true,
    follow: true
  },
  icons: {
    icon: '/logo.png',
    shortcut: '/logo.png',
    apple: '/logo.png'
  }
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'EmperorNexus',
  url: SITE_URL,
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'Web',
  description:
    'Unified AI Voice Calling, AI Website & WhatsApp Chat, and Copy-Paste Website Script & API platform.',
  offers: {
    '@type': 'Offer',
    priceCurrency: 'INR',
    price: '2999'
  }
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${instrumentSerif.variable} ${plusJakartaSans.variable} ${jetBrainsMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen flex flex-col bg-[#F5F4F0] text-[#141311] font-sans antialiased selection:bg-[#6D28D9]/15 selection:text-[#141311]"
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <ShellLayout>{children}</ShellLayout>
      </body>
    </html>
  );
}
