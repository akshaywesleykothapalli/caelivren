import type { Metadata } from 'next';
import './globals.css';
import WalletSession from '@/src/components/WalletSession';
export const metadata:Metadata={title:'Caelivren — precise authority, better outcomes',description:'Compare settlement alternatives and authorize only one exact plan.'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body><a className="skip-link" href="#main-content">Skip to content</a><WalletSession/>{children}</body></html>;}
