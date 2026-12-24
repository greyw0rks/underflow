const fs=require("fs"),{spawn}=require("child_process"),{once}=require("events");
const {createCanvas,loadImage}=require("@napi-rs/canvas");
(async()=>{
 const images=await Promise.all(Array.from({length:12},(_,i)=>loadImage("film/k"+i+".png")));
 const c=createCanvas(1280,720);
  const g=c.getContext("2d",{alpha:false}),lime="#c2ff00",night="#080f15";
 function rect(color,...args){g.fillStyle=color;g.fillRect(...args)}
 function type(str,x,y,size,color="white",align="left"){
  g.font="bold "+size+"px Liberation Sans";g.textAlign=align;g.fillStyle=color;g.fillText(str,x,y,1140)
 }
 const cuts=[[0,-1,""],[3,-1,"You get three seconds."],[6,-1,"Actually, keep it to yourself."],
 [8,0,"Here’s a real BSC testnet withdrawal."],[11,0,"The wallets and block are public. The amount is encrypted."],
 [15,1,"Now try a sample payroll from the employee’s side."],[18,2,"I can reveal my own earnings."],
 [21,2,"This counter estimates how much I’ve earned."],[24,2,"I’ll withdraw 250 test tokens."],
 [26,3,"That leaves just over 574.50 available."],[30,-2,""],
 [34,0,"Goldsky indexed this testnet transfer."],[37,0,"Insights checks it against the transaction receipt."],
 [40,4,"Back in our example, finance sees two withdrawals."],[43,4,"Follow payment 042."],
 [45,5,"Can an auditor open either payment?"],[48,5,"Both requests are denied."],
 [50,6,"Finance can share one payment for 15 minutes."],[53,7,"Only 042 is in scope."],
 [55,8,"The auditor can now verify the 250."],[58,8,"Payment 087 stays private. No spending rights change."],
 [61,9,"Finance revokes access."],[62.5,10,"Finance revokes access."],[63.5,11,"The next request is denied."],
 [65.5,11,"Revoking access can’t erase a saved copy."],[68,-3,""],[71.5,-4,""]];
 const cues=[[11.4,220,310],[18,1080,520],[26,1090,515],[36,1070,515],[43,128,465],[53,1060,264],[56,740,465],[59,720,519],[62.5,1070,263],[64,1140,470]];
 const clamp=x=>Math.max(0,Math.min(1,x));

 function dot(x,y,r,color=lime){g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=color;g.fill()}
 function ease(x){x=clamp(x);return x*x*(3-2*x)}
 function draw(t){
  let j=cuts.findLastIndex(r=>r[0]<=t),[start,i,caption]=cuts[j],u=t-start;
  rect(night,0,0,1280,720);
  if(i<0){
   if(i===-4){
    const z=ease((t-71.5)/.55);
    g.save();g.globalAlpha=z;g.drawImage(images[0],52,20,190,60,355,205+35*(1-z),570,180);
    type("Money moves. Numbers stay private.",640,431,36,lime,"center");g.restore();
    return
   }
   g.drawImage(images[0],0,0,300,100,0,0,300,100);
   const p=i===-1?ease((t-7.25)/.75):0;
   let lines=i===-1?["How much did you earn","last month?"]:i===-2?["How can finance","verify a private payment?"]:["Who gets to see","what you earn?"];
   g.save();g.globalAlpha=(1-p)*ease((t-(i===-1?0:start))/.24);
   lines.forEach((s,n)=>type(s,640,221+72*n,59,n===1?lime:"white","center"));
   g.restore();
   if(p){g.globalAlpha=p;g.drawImage(images[0],0,0);g.globalAlpha=1}
   for(let k=0;k<7;k++){
    const m=k-3,entry=ease((t-.24-k*.065)/.54);
    const x=(640+m*72)*(1-p)+(106+k*15.7)*p,y=(435+Math.sin(t*5+k)*32*(1-entry))*(1-p)+311*p;
    if(i===-1&&entry<1){g.globalAlpha=1-entry;type(String((k*7+Math.floor(t*12))%10),x,y+18,60,"white","center");g.globalAlpha=1}
    if(i===-1)dot(x,y,(20+6*Math.sin(t*5-k)*Math.exp(-Math.abs(t-4.8)))*entry*(1-p)+7*p,k===Math.floor((t-3)*2)&&t>=3?lime:"white");
   }
   if(t>=3&&t<6)type(String(6-Math.floor(t)),640,558,48,lime,"center");
   if(i!==-1){
    for(let k=0;k<49;k++){
     const a=k/48,b=Math.sin(t*2+a*3);
     g.beginPath();g.moveTo(120,460+70*b);g.bezierCurveTo(480,120+550*a,770,800-530*a,1160,460-70*b);
     g.strokeStyle="rgba(194,255,0,.74)";g.lineWidth=.95;g.stroke()
    }
   }
  }else{
   const prev=cuts[j-1][1];
   const mask=(x,y,w,h)=>{g.beginPath();g.rect(x,y,w,h);g.clip()};
   if(i!==prev&&u<.42&&prev>=0&&![5,8,11].includes(i)){
    g.drawImage(images[prev],0,0);
    // Two separate shutters expose the role change and the permitted line.
    for(const [y,h,delay] of [[0,105,0],[105,327,.045],[432,66,.10],[498,104,.13]]){
     const x=ease((u-delay)/.27)*1280;
     g.save();mask(0,y,x,h);g.drawImage(images[i],0,0);g.restore();
     if(x>0&&x<1280)rect(lime,x-3,y,3,h)
    }
   }else g.drawImage(images[i],0,0);
   if(i===2||i===3){
    const a=ease((t-18)/.35);g.save();mask(94,278,350*a,63);
    rect("#18212a",94,278,350,63);
    type((Math.floor(6000000000*(356184+Math.floor(t-18))/2592000)/1e6-(i===3?250:0)).toFixed(6),96,327,50);
    g.restore();
   }
   if(i===8&&t>55.3){rect("#18212a",94,254,415,55);type("042 only  ·  14:"+String(60-Math.floor(t-53))+" left",97,294,28)}
   // Carry the two actual rows forward. The second stays masked throughout the grant.
   for(const [a,b,row] of [[42,44.7,0],[46,49.7,1],[55.8,57.95,0],[58,60.9,1],[64,67.9,0]]){
    if(t<a||t>b)continue;
    const v=ease((t-a)/.35)*ease((b-t)/.3),y=438+row*56;
    rect("rgba(8,15,21,"+v*.74+")",0,95,1280,500);
    const x=82-65*v,w=1116+130*v,dy=y-(y-322)*v;
    g.drawImage(images[i],82,y,1116,56,x,dy,w,56+12*v);
    rect(lime,x,dy+56+12*v,w*ease((t-a)/.8),4*v);
    g.globalAlpha=v;type(row?"Payment 087":"Payment 042",640,278,39,"white","center");g.globalAlpha=1
   }
   if(t>34&&t<40){
    const v=ease((t-34)/.4)*ease((40-t)/.4);
    rect("rgba(8,15,21,"+v*.75+")",0,95,1280,500);
    g.drawImage(images[0],64,421,1152,156,64,421-142*v,1152,156);
    rect(lime,96,552-142*v,368*ease((t-34)/1.4),4*v);
    g.globalAlpha=v;type("BSC testnet    /    Stream 3",640,228,35,"white","center");g.globalAlpha=1;
   }
   for(const [time,x,y] of cues){
    const d=t-time;if(d<-.95||d>.55||[36,43,56,59,64].includes(time))continue;
    g.globalAlpha=clamp((d+.95)*3)*clamp((.55-d)*3);
    g.beginPath();g.arc(x+66*Math.min(d,0)**2,y+64*Math.min(d,0)**2,9+Math.max(0,d)*64,0,7);g.strokeStyle="#080f15";g.lineWidth=6;g.stroke();g.strokeStyle=lime;g.lineWidth=3;g.stroke();g.globalAlpha=1
   }
   if(t>=11&&t<=14.8)for(let k=0;k<7;k++){const v=Math.exp(-10*(t-11.4-k*.34)**2);dot(106+k*15.7,311,6+5*v,v>.3?lime:"white")}
  }
  g.globalAlpha=clamp(u*6);type(caption,640,652+7*(1-g.globalAlpha),29,"white","center");g.globalAlpha=1;
  rect("#2f3941",64,695,1152,4);rect(lime,64,695,1152*t/75,4);
 }
 const fps=60,proof=process.argv.includes("--proof"),from=proof?52:0,end=proof?57:75;
 const ff=spawn(".local/node_modules/@ffmpeg-installer/linux-x64/ffmpeg",("-v error -y -f rawvideo -pix_fmt rgba -s 1280x720 -r "+fps+" -i - -f f32le -ar 48000 -ac 2 -ss "+from+" -i film/score.f32 -t "+(end-from)+" -vf scale=out_color_matrix=bt709,format=yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:v libx264 -threads 3 -preset veryfast -crf 16 -c:a aac -b:a 192k -af volume=1.86,alimiter=limit=0.81:level=disabled -movflags +faststart "+(proof?".local/join.mp4":"UNDERFLOW-Compact.mp4")).split(" "),{stdio:["pipe","inherit","inherit"]});
 const done=once(ff,"exit");
 for(let n=from*fps;n<end*fps;n++){
  draw(n/fps);
  if(n%600===0)console.log(n/fps);
  if(!ff.stdin.write(c.data()))await once(ff.stdin,"drain");
 }
 ff.stdin.end();process.exitCode=(await done)[0]
})()
