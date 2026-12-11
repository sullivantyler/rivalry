// Touch, pointer, and keyboard inspection for existing actual-score sparklines.
let tooltip;
function show(svg,index){
  const values=svg.dataset.values.split(',').map(Number),labels=svg.dataset.labels.split(',');
  if(!values.length||!Number.isFinite(values[index]))return;
  const dots=[...svg.querySelectorAll('circle:not(.rv-spark-focus)')],dot=dots[index];if(!dot)return;
  const x=Number(dot.getAttribute('cx')),y=Number(dot.getAttribute('cy'));
  const line=svg.querySelector('.rv-spark-crosshair'),focus=svg.querySelector('.rv-spark-focus');
  line?.setAttribute('x1',x);line?.setAttribute('x2',x);line?.setAttribute('opacity','1');
  focus?.setAttribute('cx',x);focus?.setAttribute('cy',y);focus?.setAttribute('opacity','1');
  if(!tooltip){tooltip=document.createElement('div');tooltip.className='rv-chart-tooltip';tooltip.role='status';document.body.append(tooltip)}
  tooltip.textContent=`Week ${labels[index]||index+1} · ${values[index].toFixed(1)} actual points`;
  const box=svg.getBoundingClientRect();tooltip.style.left=`${Math.max(8,Math.min(innerWidth-220,box.left+x/400*box.width-60))}px`;tooltip.style.top=`${Math.max(8,box.top+y/Number(svg.viewBox.baseVal.height)*box.height-44)}px`;
  svg.dataset.index=String(index);
}
function hide(svg){svg.querySelector('.rv-spark-crosshair')?.setAttribute('opacity','0');svg.querySelector('.rv-spark-focus')?.setAttribute('opacity','0');tooltip?.remove();tooltip=null}
function inspect(svg,clientX){const box=svg.getBoundingClientRect(),length=svg.dataset.values.split(',').length;if(!box.width||!length)return;const dots=[...svg.querySelectorAll('circle:not(.rv-spark-focus)')],localX=(clientX-box.left)/box.width*svg.viewBox.baseVal.width;let index=dots.reduce((best,dot,i)=>Math.abs(Number(dot.getAttribute('cx'))-localX)<Math.abs(Number(dots[best].getAttribute('cx'))-localX)?i:best,0);show(svg,index)}
document.addEventListener('pointermove',event=>{const svg=event.target.closest?.('svg.rv-spark');if(svg)inspect(svg,event.clientX)});
document.addEventListener('pointerdown',event=>{const svg=event.target.closest?.('svg.rv-spark');if(!svg)return;svg.setPointerCapture?.(event.pointerId);inspect(svg,event.clientX)});
document.addEventListener('pointerup',event=>{const svg=event.target.closest?.('svg.rv-spark');if(svg&&event.pointerType==='touch')hide(svg)});
document.addEventListener('pointercancel',event=>{const svg=event.target.closest?.('svg.rv-spark');if(svg)hide(svg)});
document.addEventListener('pointerleave',event=>{const svg=event.target.closest?.('svg.rv-spark');if(svg)hide(svg)},true);
document.addEventListener('keydown',event=>{const svg=event.target.closest?.('svg.rv-spark');if(!svg||!['ArrowLeft','ArrowRight'].includes(event.key))return;event.preventDefault();const next=Number(svg.dataset.index??0)+(event.key==='ArrowRight'?1:-1),last=svg.dataset.values.split(',').length-1;show(svg,Math.max(0,Math.min(last,next)))});
document.addEventListener('focusout',event=>{if(event.target.matches?.('svg.rv-spark'))hide(event.target)});
