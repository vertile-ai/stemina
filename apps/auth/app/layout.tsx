import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import './theme-vertile.css';
import './theme-macey-patient.css';
import './theme-macey-clinic.css';
import './theme-stemina.css';
import './theme-stemina-classes.css';

export const metadata: Metadata = { title: 'Sign in', robots: { index: false } };

// Each page wraps its content in <Shell> (app/shell.tsx), which draws the chrome for the page's client.
// suppressHydrationWarning: the clinic shell's inline script adds is-desktop / is-mac to <html> before hydration.
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
