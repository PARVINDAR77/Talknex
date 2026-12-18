import type { Metadata } from 'next';
import {
  Instrument_Serif,
  Plus_Jakarta_Sans,
  JetBrains_Mono,
  Passion_One,
  Barlow_Semi_Condensed,
  Baloo_Bhai_2,
  Inter
} from 'next/font/google';
import '../styles/globals.css';
import { ShellLayout } from '../components/layout/ShellLayout';

const instrumentSerif = Instrument_Serif({
  subsets: ['latin'],
  weight: ['400'],
  style: ['normal', 'italic'],
  variable: '--font-display',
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

const passionOne = Passion_One({
  subsets: ['latin'],
  weight: ['700', '900'],
  variable: '--font-passion-one',
  display: 'swap'
});

const barlowSemiCondensed = Barlow_Semi_Condensed({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-barlow-semi',
  display: 'swap'
});

const balooBhai2 = Baloo_Bhai_2({
  subsets: ['latin', 'gujarati'],
  weight: ['600', '800'],
  variable: '--font-baloo-bhai',
  display: 'swap'
});

const interFont = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter-ui',
  display: 'swap'
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://talknex.emperorsmartsolutions.com'),
  title: {
    default: 'Emperor Nexus — Every Lead Called in Seconds, in the Language They Trust',
    template: '%s | Emperor Nexus'
  },
  description:
    'Natural Hindi, Gujarati, and English voice agents that call every lead in seconds, qualify buyers, book appointments, and follow up on WhatsApp automatically.',
  keywords: [
    'AI Voice Agents India',
    'AI Calling Software',
    'Automated Outbound Calling',
    'WhatsApp Voice Agents',
    'Hindi Gujarati AI Receptionist',
    'AI Lead Qualification'
  ],
  authors: [{ name: 'Emperor Smart Solutions' }],
  creator: 'Emperor Smart Solutions',
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: 'https://talknex.emperorsmartsolutions.com',
    siteName: 'Emperor Nexus',
    title: 'Emperor Nexus — Phone & WhatsApp Voice Agents Built for India',
    description:
      'Natural Hindi, Gujarati, and English voice agents that qualify buyers, book visits, and follow up on WhatsApp automatically.'
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Emperor Nexus — Phone & WhatsApp Voice Agents Built for India',
    description: 'Autonomous phone and WhatsApp voice agents for lead qualification and customer care.',
    creator: '@talknex'
  },
  robots: {
    index: true,
    follow: true
  },
  icons: {
    icon: '/images/brand-icon.svg',
    shortcut: '/images/brand-icon.svg',
    apple: '/images/brand-icon.svg'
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
      className={`${instrumentSerif.variable} ${plusJakartaSans.variable} ${jetBrainsMono.variable} ${passionOne.variable} ${barlowSemiCondensed.variable} ${balooBhai2.variable} ${interFont.variable}`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#141311] font-sans antialiased selection:bg-[#FDF0EC] selection:text-[#BF3F1D]"
      >
        <ShellLayout>{children}</ShellLayout>
      </body>
    </html>
  );
}
