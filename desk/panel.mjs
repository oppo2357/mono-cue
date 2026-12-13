import { maxBytes, parseWave, render } from '../lib/wave.mjs';
import { reportFor } from '../lib/inspect.mjs';
import { trace } from './trace.mjs';

const $=id=>document.getElementById(id);
const screen=document.querySelector('.screen');
const cursor=document.querySelector('.cursor');
const view=key=>document.querySelector('input[name='+key+']:checked').value;
const examples=['signal','hollow'];
const buttons=['compare','playCue','playFile'];
const titles={signal:'Take A',hollow:'Take B',local:'Your file'};
const tracks={};
let rules, active='hollow', first=57600, end=76800, audio, volume;
let play=null, ticket=0, fileTicket=0, drag=null;
const shortName=()=>titles[active];
const wave=()=>tracks[active];
const valid=()=>Boolean(wave() && rules);

function problem(message='') {
  $('error').textContent=message;
  $('error').hidden=!message;
}

function displayDb(result) {
  if (result.retainedPower===null) return '—';
  if (result.fullyCancelled) return '−∞';
  if (result.changeDb<0 && result.changeDb>-.005) return '≈0.00';
  return result.changeDb.toFixed(2).replace('-','−');
}

function display() {
  if (!valid()) return;
  const w=wave(), custom=active==='local';
  const result=reportFor(w,first,end,rules);
  $('first').value=first;
  $('end').value=end;
  $('apply').disabled=true;
  $('info').textContent='PCM 16 · '+(w.rate/1000)+' kHz';
  $('interval').textContent=(first/w.rate).toFixed(3)+' – '+(end/w.rate).toFixed(3)+' s';
  $('takes').hidden=custom;
  $('filename').hidden=!custom;
  $('reset').hidden=!custom;
  $('compare').hidden=custom;
  $('heading').textContent=custom?'Check a sound.':'Listen for the pickup.';
  $('explain').textContent=custom
    ? 'Drag over a sound or enter the cue frames below. The mono check runs here on your device.'
    : 'Both takes lose 0.88\u00a0dB overall. Compare the four rising notes at 1.20\u00a0s.';
  if (!custom) document.querySelector('input[value='+active+']').checked=true;
  for (const [id,reading] of [['cue',result.cue],['prog',result.program]]) {
    const target=$(id+'Status');
    target.textContent=reading.status;
    target.parentElement.parentElement.dataset.result=reading.status;
    $(id+'Value').textContent=displayDb(reading);
  }
  $('cueLabel').textContent=custom?'Cue':'Cue · '+shortName();
  $('strength').style.transform='scaleX('+Math.max(0,1+(result.cue.changeDb??-40)/40)+')';
  $('meaning').textContent={
    PASS:'The cue window keeps at least a quarter of its energy in mono. Listen for masking.',
    LOSS:'Mono playback loses most of the energy here. Compare the cue in stereo and mono.',
    REVIEW:'This window is too quiet for a verdict. Check the range and listen again.',
  }[result.cue.status];
  if (!play) $('state').textContent='Ready · '+shortName();
  for(const id of buttons) $(id).disabled=false;
  trace(screen,w,first,end);
}

function stop() {
  ++ticket;
  if (play) {
    const t=audio.currentTime;
    play.fader.gain.cancelScheduledValues(t);
    play.fader.gain.setTargetAtTime(0,t,.004);
    for (const item of play.items) item.source.stop(t+.02);
    $(play.button).classList.remove('isPlaying');
    $(play.button).querySelector('b').textContent=play.label;
    play=null;
  }
  cursor.hidden=true;
  document.body.classList.remove('on');
  $('state').textContent=valid()?'Ready · '+shortName():'Loading';
}
function advance(current) {
  if (play!==current) return;
  const time=audio.currentTime;
  const item=current.items.find(x=>x.to>time);
  if (!item) { stop();return; }
  if (active!==item.name) {
    active=item.name;
    display();
  }
  const mode=current.mono?'mono':'stereo';
  const label=shortName()+' · '+mode;
  if($('state').textContent!==label) $('state').textContent=label;
  cursor.hidden=false;
  cursor.style.left=100*(item.start+Math.max(0,time-item.at)*wave().rate)/wave().frames+'%';
  requestAnimationFrame(()=>advance(current));
}

async function start(button) {
  if (!valid()) return;
  const toggle=play?.button===button;
  stop();
  if(toggle) return;
  problem();
  const token=ticket;
  try {
    if (!audio) {
      audio=new (window.AudioContext||window.webkitAudioContext)();
      volume=audio.createGain();
      volume.gain.value=Number($('level').value)/100;
      volume.connect(audio.destination);
    }
    await audio.resume();
    if (ticket!==token) return;
    const mono=view('mode')==='mono';
    const items=[];
    const fader=audio.createGain();
    fader.connect(volume);
    const sources=button==='compare'?examples:[active];
    for (const key of sources) {
      const w=tracks[key];
      const from=button==='playCue'?first:0;
      const until=button==='playCue'?end:w.frames;
      const buffer=audio.createBuffer(2,until-from,w.rate);
      const channels=render(w,mono,from,until);
      channels.forEach((c,j)=>buffer.copyToChannel(c,j));
      const source=audio.createBufferSource();
      source.buffer=buffer;
      const envelope=audio.createGain();
      source.connect(envelope).connect(fader);
      items.push({source,envelope,name:key,start:from});
    }
    let next=audio.currentTime+.025;
    for (const item of items) {
      const duration=item.source.buffer.duration;
      const smooth=Math.min(.002,duration/4);
      item.at=next;
      item.to=next+duration;
      // Only the audition gets short edge fades. Meter values use raw PCM.
      item.envelope.gain.setValueAtTime(0,next);
      item.envelope.gain.linearRampToValueAtTime(1,next+smooth);
      item.envelope.gain.setValueAtTime(1,item.to-smooth);
      item.envelope.gain.linearRampToValueAtTime(0,item.to);
      item.source.start(next);
      next=item.to+.18;
    }
    play={button,items,mono,fader,label:$(button).querySelector('b').textContent};
    $(button).classList.add('isPlaying');
    $(button).querySelector('b').textContent='Stop';
    document.body.classList.add('on');
    advance(play);
  } catch {
    stop();
    problem('Playback is unavailable at this sample rate in this browser. The meter still works.');
  }
}

function defaults() {
  stop();problem();
  if(!valid()) return;
  first=active==='local'?0:57600;
  end=active==='local'?wave().frames:76800;
  display();
}

$('select').onclick=()=>$('local').click();
$('local').onchange=async()=>{
  const f=$('local').files[0];
  if(!f) return;
  const run=++fileTicket;
  stop();
  $('local').value='';
  try {
    if (f.size>maxBytes) throw new Error('Choose a WAV up to 64 MiB');
    if(!rules) throw new Error('Please wait until the measurement rules have loaded');
    const data=new Uint8Array(await f.arrayBuffer());
    if (run!==fileTicket) return;
    tracks.local=parseWave(data);
    $('filename').textContent=f.name;
    active='local';
    defaults();
  } catch (err) {
    if (run===fileTicket) problem(err.message+'. The previous selection remains active.');
  }
};
$('reset').onclick=()=>{ ++fileTicket;active='hollow';delete tracks.local;$('filename').textContent='';defaults(); };
$('default').onclick=defaults;
$('takes').onchange=()=>{++fileTicket;stop();problem();active=view('take');display();};
$('monitor').onchange=()=>{
  const previous=play?.button;
  stop();
  $('compare').querySelector('b').textContent='Play A then B · '+(view('mode')==='mono'?'Mono':'Stereo');
  if (previous) start(previous);
};
$('reveal').onclick=()=>{
  const proof=$('proof');
  proof.open=true;
  proof.querySelector('summary').focus();
  proof.scrollIntoView({block:'nearest'});
};
$('level').oninput=()=>volume?.gain.setTargetAtTime(Number($('level').value)/100,audio.currentTime,.008);
for (const id of buttons) $(id).onclick=()=>start(id);
document.onkeydown=e=>{if(e.key==='Escape') stop();};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
window.addEventListener('pagehide',stop);
$('edit').oninput=()=>{
  stop();
  problem();
  $('apply').disabled=false;
  $('playCue').disabled=true;
  $('state').textContent='Press Set to measure the new range';
};
$('edit').onsubmit=e=>{
  e.preventDefault();
  if(!valid())return;
  const a=Number($('first').value), b=Number($('end').value);
  if (![a,b].every(Number.isSafeInteger)||a<0||b<=a||b>wave().frames) {
    problem('Choose a first frame before the end, from 0 through '+wave().frames+'. The meter still shows the previous range.');
    return;
  }
  stop();problem();first=a;end=b;display();
};
const plot=$('plot');
function locate(e) {
  const box=plot.getBoundingClientRect();
  return Math.min(wave().frames,Math.max(0,Math.round((e.clientX-box.x)/box.width*wave().frames)));
}
plot.onpointerdown=e=>{
  if(!e.isPrimary||!valid()||e.button!==0)return;
  stop();
  plot.setPointerCapture(e.pointerId);
  drag=locate(e);
};
plot.onpointermove=e=>{
  if(drag===null||!e.isPrimary)return;
  const at=locate(e);
  trace(screen,wave(),Math.min(drag,at),Math.max(drag,at));
};
plot.onpointerup=e=>{
  if(drag===null||!e.isPrimary)return;
  const at=locate(e);
  if(at!==drag) { first=Math.min(at,drag);end=Math.max(at,drag); }
  drag=null;problem();display();
};
plot.onpointercancel=()=>{drag=null;display();};
new ResizeObserver(()=>{if(valid()) trace(screen,wave(),first,end);}).observe(plot);

async function get(path) {
  const r=await fetch(path);
  if (!r.ok) throw new Error('Could not load '+path);
  return r;
}
async function init() {
  const [report,...clips]=await Promise.all([get('evidence/results.json').then(r=>r.json()),
    ...examples.map(name=>get('samples/'+name+'.wav').then(r=>r.arrayBuffer()))]);
  examples.forEach((name,i)=>{tracks[name]=parseWave(new Uint8Array(clips[i]));});
  rules=report.cards;
  display();
}
init().catch(e=>problem(e.message+'. Open this page over HTTP using npm run listen.'));
