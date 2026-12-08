import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import '@fontsource-variable/libre-franklin/wght.css';
import './globals.css';

export const metadata = { title: 'YES Mission Board · 임원단', robots: { index: false, follow: false }, referrer: 'no-referrer' };
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#ffffff' };

export default function RootLayout({ children }) {
  return <html lang="ko"><body>{children}</body></html>;
}
