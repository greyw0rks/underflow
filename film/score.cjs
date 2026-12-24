// 30 bars at 96 BPM. Original stereo score and interaction sounds.
const fs=require("fs"),rate=48000,N=75*rate,a=new Float32Array(N*2);
let seed=429;
function tone(t,n,len,amp,pan=0,kind="bell"){
 const f=440*2**((n-69)/12);
 for(let k=0;k<len*rate;k++){
  const i=2*(Math.round(t*rate)+k);if(i>=a.length)break;
  const x=k/rate,u=x/len,w=2*Math.PI*f*x;
  const noise=(seed=seed*16807%2147483647)/1073741824-1;
  let v=Math.sin(w+.8*Math.sin(w*2)*Math.exp(-16*x))+.28*Math.sin(w*2.006);
  let env=Math.min(1,x*220)*Math.exp(-5*u);
  if(kind==="pad"){v=Math.sin(w)+.6*Math.sin(w*1.005);env=Math.sin(Math.PI*u)**2}
  if(kind==="kick")v=Math.sin(310*x+20*(1-Math.exp(-40*x)));
  if(kind==="brush")v=noise*Math.sin(3100*x);
  if(kind==="swell"){v=Math.sin(w+24*x*x)+.14*noise;env=Math.sin(Math.PI*u)**3}
  const s=v*amp*env*Math.min(1,(1-u)*22);
  a[i]+=s*(1-pan);a[i+1]+=s*(1+pan);
 }
}
const chords=[[38,57,60,65,76],[34,53,57,62,72],[41,57,60,67,76],[36,55,62,64,72]];
for(let b=0;b<30;b++){
 const t=b*2.5,c=chords[b===29?0:b%4],beat=.625;
 c.slice(1).forEach((n,i)=>tone(t,n,3.8,.038,(i-2)*.23,"pad"));
 tone(t,c[0],2.4,.22);
 if(b===29){tone(t,81,2.2,.085);break}
 const sparse=b<3||b===12||b===13||b>=25;
 for(let j=0;j<8;j++){
  const x=t+j*beat/2;
  if(j%4===0||!sparse&&j===3)tone(x,0,.38,.23,0,"kick");
  if(!sparse&&j%2)tone(x,0,.09,.046,j%4===1?.4:-.4,"brush");
  if((sparse?[0,3]:[0,2,3,5,7]).includes(j)){
   const n=c[1+[1,2,0,3,2,1,0,2][j]]+(b%8>=4?12:0);
   tone(x,n,1.12,.072,Math.sin(j)*.48);tone(x+.46875,n,.91,.028,-Math.sin(j)*.45)
  }
 }
}
for(const t of [1.2,8,15,18,26,30,34,40,45,53,55,62.5,63.5,68,71.5]){
 tone(t-.33,51,.43,.065,-.35,"swell");tone(t,t===63.5?50:86,.23,.105,.25);tone(t,0,.042,.14,0,"brush");
}
for(let i=0;i<a.length;i++)a[i]*=Math.min(1,(a.length-i)/72000);
fs.writeFileSync("film/score.f32",Buffer.from(a.buffer));
