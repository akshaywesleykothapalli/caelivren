import type {CSSProperties} from 'react';

/** Petals arrive at the visible river, flatten, leave a ripple and dissolve. */
export default function FooterWaterMotion(){
  return <div className="footer-water-motion" aria-hidden="true">{Array.from({length:10},(_,i)=>{
    const kind=i%5===2?'leaf':i%4===3?'blossom':'petal';
    const style={
      '--water-x':`${38+(i*17%48)}%`,
      '--water-y':`${91+(i*3%7)}%`,
      '--water-drift':`${(i%2?-1:1)*(18+i*11%64)}px`,
      '--water-drift-mid':`${(i%2?1:-1)*(10+i*9%35)}px`,
      '--water-duration':`${7.8+(i*1.7%6)}s`,
      '--water-delay':`-${i*1.39%12}s`,
      '--water-size':`${13+i*3%11}px`,
      '--water-turn':`${i%2?-1:1}`,
    } as CSSProperties;
    return <div className="water-event" style={style} key={i}><div className="water-track"><img className="water-petal" src={`/images/floral/${kind}.svg`} alt="" draggable={false}/></div><div className="water-ripple"/></div>;
  })}</div>
}
