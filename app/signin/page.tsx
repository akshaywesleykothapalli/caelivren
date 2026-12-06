import {SiteNav} from '@/src/components/Landing';
import SiteFooter from '@/src/components/SiteFooter';
import WalletSession from '@/src/components/WalletSession';
export default function SignIn(){return <div className="editorial-site"><SiteNav/><main id="main-content" className="signin-layout"><div className="signin-illustration" role="img" aria-label="Illustrated quiet riverside landscape"/><section className="signin-card"><a className="editorial-brand" href="/">Cælivren</a><h1>Welcome back.</h1><p>Sign in with your Sepolia test wallet. No password or transaction is required.</p><WalletSession/><a className="editorial-secondary" href="/?workspace=live">Continue to workspace</a><p className="signin-note">Your private keys never leave your wallet.</p></section></main><SiteFooter/></div>}
