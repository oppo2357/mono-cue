// Cache peak envelopes by source and pixel width. Selection and playback
// can move without resampling the track.
const cache = new WeakMap();
function reduce(wave, width) {
  const previous=cache.get(wave);
  if(previous?.width===width) return previous.peaks;
  const peaks = Array.from({length:3},()=>new Float32Array(width));
  for(let x=0;x<width;x++) {
    const first=Math.floor(x*wave.frames/width);
    const end=Math.max(first+1,Math.floor((x+1)*wave.frames/width));
    let l=0,r=0,m=0;
    for(let i=first;i<end;i++) {
      const a=wave.left(i),b=wave.right(i);
      l=Math.max(l,Math.abs(a));
      r=Math.max(r,Math.abs(b));
      m=Math.max(m,Math.abs(a+b));
    }
    peaks[0][x]=l/32768;
    peaks[1][x]=r/32768;
    peaks[2][x]=m/65536;
  }
  cache.set(wave,{width,peaks});
  return peaks;
}

export function trace(screen,wave,first,end) {
  const canvas=screen.querySelector('canvas');
  const ratio=Math.min(devicePixelRatio || 1,3);
  const width=Math.max(1,Math.round(canvas.clientWidth*ratio));
  const height=Math.max(1,Math.round(canvas.clientHeight*ratio));
  canvas.width=width;
  canvas.height=height;
  const g=canvas.getContext('2d');
  const peaks=reduce(wave,width);
  const row=height/3;
  const left=width*first/wave.frames,right=width*end/wave.frames;
  screen.style.setProperty('--start',first*100/wave.frames+'%');
  screen.style.setProperty('--end',end*100/wave.frames+'%');
  g.fillStyle='#ff805125';
  g.fillRect(left,0,Math.max(1,right-left),height);
  for(let lane=0;lane<3;lane++) {
    const mid=(lane+.5)*row;
    g.fillStyle='#668985';
    g.fillRect(0,Math.round(mid),width,1);
    for(let x=0;x<width;x++){
      const h=peaks[lane][x]*.495*row;
      if(!h) continue;
      g.fillStyle=x>=left && x<right ? '#ff986b' : lane===2?'#ffdf95':'#8ce2cf';
      g.fillRect(x,mid-h,1,Math.max(1,2*h));
    }
  }
  g.fillStyle='#ff966d';
  for(const x of [left,right]) g.fillRect(Math.min(width-ratio,x),0,ratio,height);
  const ruler=screen.querySelector('.ruler');
  const total=wave.frames/wave.rate;
  const precision=total<.1?5:total<1?3:total<10?2:1;
  const labelWidth=Math.max(49, (total.toFixed(precision).length+2)*8);
  const ticks=canvas.clientWidth<5*labelWidth?2:canvas.clientWidth<9*labelWidth?4:8;
  ruler.replaceChildren();
  for(let k=0;k<=ticks;k++) {
    const span=document.createElement('span');
    span.textContent=(k*total/ticks).toFixed(precision)+(k===ticks?'s':'');
    span.style.left=(100*k/ticks)+'%';
    ruler.append(span);
  }
  canvas.setAttribute('aria-label','Peak envelopes for left, right and mono on the same scale. Frames '+first+' to '+end+' selected, end excluded.');
}
