import './globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { SITE } from '@/lib/site';

export const metadata: Metadata = { title: { default: SITE, template: `%s | ${SITE}` }, applicationName: SITE, description: 'Explore how companies, ideas, topics, people and news connect, with a source for every fact.' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

// set the saved theme and menu width before first paint
const theme = `try{var t=localStorage.getItem('nucleus.theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t;if(localStorage.getItem('nucleus.rail')==='slim')document.documentElement.dataset.rail='slim'}catch(e){}`;

export default function Root({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: theme }} />
        <link rel="preconnect" href="https://api.fontshare.com" />
        <link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=switzer@400,500,600&display=swap" />
      </head>
      <body>{children}</body>
    </html>
  );
}
