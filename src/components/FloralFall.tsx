'use client';
import {useEffect,useState,type CSSProperties} from 'react';

const sprites = ['petal', 'leaf', 'petal', 'blossom', 'petal'] as const;

/** A deterministic, decorative, compositor-only animation. It never captures pointer input. */
export default function FloralFall() {
  const [waterVisible,setWaterVisible]=useState(false);
  useEffect(()=>{
    const footer=document.querySelector('.sakura-landing .landscape-footer');
    if(!footer||!('IntersectionObserver' in window))return;
    const observer=new IntersectionObserver(([entry])=>setWaterVisible(entry.isIntersecting&&entry.intersectionRatio>.35),{threshold:[0,.35,.7]});
    observer.observe(footer);return()=>observer.disconnect();
  },[]);
  return (
    <div className={`floral-fall ${waterVisible?'water-visible':''}`} aria-hidden="true">
      {Array.from({ length: 28 }, (_, i) => {
        const kind = sprites[i % sprites.length];
        const lane = (i * 37 + 8) % 100;
        const duration = 13 + (i * 7 % 15);
        const delay = -(i * 11 % 27);
        const size = kind === 'blossom' ? 21 + i % 6 : 13 + (i * 3 % 14);
        const style = {
          '--lane': `${lane}%`,
          '--fall-time': `${duration}s`,
          '--fall-delay': `${delay}s`,
          '--size': `${size}px`,
          '--sway': `${38 + i * 13 % 76}px`,
          '--sway-back': `-${20 + i * 17 % 57}px`,
          '--travel': `${i % 2 ? -1 : 1}`,
          '--spin': `${i % 2 ? -1 : 1}`,
          '--turn-time': `${5 + i % 9}s`,
          '--tint-opacity': kind === 'leaf' ? .67 : .78,
        } as CSSProperties;
        return (
          <span key={i} className={`floral-particle floral-${kind}`} style={style}>
            <span className="floral-drift">
              <img src={`/images/floral/${kind}.svg`} alt="" draggable={false} />
            </span>
          </span>
        );
      })}
    </div>
  );
}
