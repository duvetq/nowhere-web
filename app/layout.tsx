import './globals.css';
export const metadata = { title: 'NOWHERE', description: 'Find what is available now.' };
export const viewport = { width: 'device-width', initialScale: 1 };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><header>NOWHERE<a href="/privacy">Privacy</a></header><div className="wrap">{children}</div></body></html>;
}
