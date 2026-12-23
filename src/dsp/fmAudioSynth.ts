import type { FB01Voice } from '../midi/fb01Model';

export class FMAudioSynth {
  private ctx: AudioContext | null = null;
  private node: AudioWorkletNode | null = null;
  private ready = false;

  async init(): Promise<void> {
    if (typeof window === 'undefined' || !('AudioContext' in window)) return;
    this.ctx = new AudioContext();
    const code = `
class FMProc extends AudioWorkletProcessor {
  constructor(){ super(); this.phase=0; this.fb1=0; this.fb2=0; this.gate=false; this.envT=0; this.noteFreq=440; this.voice=null; this.sampleRate=sampleRate;
    this.port.onmessage=(e)=>{ const d=e.data; if(d.type==='voice') this.voice=d.voice; if(d.type==='noteOn'){this.noteFreq=d.freq||440; this.envT=0; this.gate=true; this.phase=0; this.fb1=0; this.fb2=0;} if(d.type==='noteOff') this.gate=false; if(d.type==='panic'){this.gate=false; this.envT=0;} };
  }
  MUL=[0.5,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15];
  DT2=[1,1.41,1.57,1.73];
  FB=[0,0.05,0.1,0.2,0.3,0.5,0.7,1.0];
  tlAmp(tl,adj){ return Math.pow(10,(-tl*0.75+adj*0.5)/20); }
  env(op,t,gate){ const ar=op.ar,d1=op.d1r,sl=op.sl,d2=op.d2r,rr=op.rr; const aT=(32-ar)/32*0.5+0.001; const d1T=(32-d1)/32*1+0.001; const d2T=(32-d2)/32*2+0.1; const rT=(16-rr)/16*1+0.001; const sus=1-sl/15; if(t<0) return 0; if(t<gate){ if(t<aT) return t/aT; const t2=t-aT; if(t2<d1T) return 1-(1-sus)*(t2/d1T); const t3=t2-d1T; return Math.max(0,sus*Math.exp(-t3/d2T)); } let ag=0; if(gate<aT) ag=gate/aT; else { const t2g=gate-aT; if(t2g<d1T) ag=1-(1-sus)*(t2g/d1T); else { const t3g=t2g-d1T; ag=Math.max(0,sus*Math.exp(-t3g/d2T)); } } return ag*Math.exp(-(t-gate)/rT); }
  process(inputs,outputs){
    const out=outputs[0][0]; if(!this.voice){ for(let i=0;i<out.length;i++) out[i]=0; return true; }
    const v=this.voice; const topo=v.algorithm+1; const carriers=topo===1?[0]:topo===5?[0,2]:topo===6||topo===7?[0,1,2]:topo===8?[0,1,2,3]:[0];
    const conns=topo===1?[[3,2],[2,1],[1,0]]:topo===2?[[3,1],[2,1],[1,0]]:topo===3?[[3,2],[2,0],[1,0]]:topo===4?[[3,0],[2,0],[1,0]]:topo===5?[[1,0],[3,2]]:topo===6?[[3,0],[3,1],[3,2]]:topo===7?[[3,2],[2,1],[1,0]]:[];
    const fbOp=3;
    const levels=v.operators.map((op:any,i:number)=> v.opEnable[i]? this.tlAmp(op.tl,op.adjust):0);
    const ratios=v.operators.map((op:any)=> this.MUL[op.mul]*this.DT2[op.dt2]*Math.pow(2,(op.fine-3.5)/120));
    for(let i=0;i<out.length;i++){
      this.envT += 1/this.sampleRate;
      const t=this.envT;
      const phaseInc=2*Math.PI*this.noteFreq/this.sampleRate;
      const envs=v.operators.map((op:any)=> this.env(op,t,this.gate?1e9:0));
      // if not gate, use release already handled by env with gateDuration 0? We pass large gate so never release; handle gate via envT reset on noteOff not tracked. Simpler: gate flag controls sustain; if !gate, treat gateDur=0 to release immediately.
      const gateDur = this.gate ? 1e9 : 0;
      const envs2 = v.operators.map((op:any)=> this.env(op,t,gateDur));
      const modInput=[0,0,0,0];
      if(v.opEnable[fbOp]) modInput[fbOp]+= (this.fb1+this.fb2)*0.5*this.FB[v.feedback];
      const opOut=[0,0,0,0];
      for(let op=3;op>=0;op--){
        if(!v.opEnable[op]){opOut[op]=0;continue;}
        const pm=this.phase*ratios[op]+modInput[op]*5;
        const val=Math.sin(pm)*envs2[op]*levels[op];
        opOut[op]=val;
        for(const c of conns) if(c[0]===op) modInput[c[1]]+=val;
      }
      this.fb2=this.fb1; this.fb1=opOut[fbOp];
      let s=0; for(const c of carriers) s+=opOut[c];
      out[i]=Math.max(-1,Math.min(1,s*0.25));
      this.phase += phaseInc;
    }
    return true;
  }
}
registerProcessor('fm-proc',FMProc);`;
    const blob = new Blob([code], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    await this.ctx.audioWorklet.addModule(url);
    this.node = new AudioWorkletNode(this.ctx, 'fm-proc');
    this.node.connect(this.ctx.destination);
    this.ready = true;
  }

  setVoice(voice: FB01Voice): void {
    this.node?.port.postMessage({ type: 'voice', voice });
  }

  noteOn(note = 60, velocity = 100): void {
    if (!this.ready) return;
    const freq = 440 * Math.pow(2, (note - 69) / 12);
    this.node?.port.postMessage({ type: 'noteOn', freq, velocity });
    if (this.ctx?.state === 'suspended') this.ctx.resume();
  }

  noteOff(): void {
    this.node?.port.postMessage({ type: 'noteOff' });
  }

  panic(): void {
    this.node?.port.postMessage({ type: 'panic' });
  }
}
