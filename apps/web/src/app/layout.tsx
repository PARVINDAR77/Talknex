import type { Metadata } from 'next';
import { Instrument_Serif, Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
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

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://talknex.emperorsmartsolutions.com'),
  title: {
    default: 'TalkNex — Every Lead Called in Seconds, in the Language They Trust',
    template: '%s | TalkNex'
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
    siteName: 'TalkNex',
    title: 'TalkNex — Phone & WhatsApp Voice Agents Built for India',
    description:
      'Natural Hindi, Gujarati, and English voice agents that qualify buyers, book visits, and follow up on WhatsApp automatically.'
  },
  twitter: {
    card: 'summary_large_image',
    title: 'TalkNex — Phone & WhatsApp Voice Agents Built for India',
    description: 'Autonomous phone and WhatsApp voice agents for lead qualification and customer care.',
    creator: '@talknex'
  },
  robots: {
    index: true,
    follow: true
  },
  icons: {
    icon: '/favicon.ico',
    shortcut: '/favicon.svg',
    apple: '/favicon.svg'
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
        className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#141311] font-sans antialiased selection:bg-[#FDF0EC] selection:text-[#BF3F1D]"
      >
        <ShellLayout>{children}</ShellLayout>
      </body>
    </html>
  );
}
