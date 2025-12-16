import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'BITF Token | Bitcoin Internet Fungible',
  description: 'Bitcoin-native DeFi ecosystem with staking, vaults, and tipping',
  openGraph: {
    title: 'BITF Token',
    description: 'Bitcoin-native DeFi ecosystem',
    images: ['/og-image.png'],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-gray-900 text-white">{children}</body>
    </html>
  );
}
