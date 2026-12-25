import type { Metadata, Viewport } from 'next';
import EnsureShareCode from '@/components/EnsureShareCode';
import './globals.css';

export const metadata: Metadata = {
  title: '衍中点歌',
  description: '内部点歌投票软件',
  appleWebApp: {
    capable: true,
    title: '衍中点歌',
    statusBarStyle: 'default',
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen text-slate-900 antialiased">
        <EnsureShareCode />
        {children}
      </body>
    </html>
  );
}