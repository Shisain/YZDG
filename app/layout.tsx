import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '衍中点歌',
  description: '内部点歌投票软件',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen text-slate-100 antialiased">{children}</body>
    </html>
  );
}