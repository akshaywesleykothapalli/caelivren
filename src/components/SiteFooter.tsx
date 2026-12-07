import FooterWaterMotion from './FooterWaterMotion';
export default function SiteFooter({animate=false}:{animate?:boolean}){
  return <footer className="landscape-footer">
    <img className="landscape-art" src="/images/river-bridge.png" alt="A peaceful illustrated river and stone bridge" width={2048} height={682}/>
    {animate&&<FooterWaterMotion/>}
    <div className="footer-base">
      <div><a className="editorial-brand" href="/"><img src="/brand/wordmark.svg" alt="Cælivren" className="brand-wordmark"/></a><p>Governed payments, made clear.</p></div>
      <nav aria-label="Footer"><a href="/?workspace=live">Workspace</a><a href="/#how-it-works">How it works</a><a href="https://caelivren-supplier.pages.dev/">Live demo</a><a href="/signin">Sign in</a></nav>
      <span>Ethereum Sepolia<br/><small>Test assets only</small></span>
    </div>
  </footer>
}
