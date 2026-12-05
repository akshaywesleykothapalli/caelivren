import type { Metadata } from 'next';
import './globals.css';
export const metadata:Metadata={title:'ConsentFrontier — precise authority, better outcomes',description:'Compare settlement alternatives and authorize only one exact plan.'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>;}
