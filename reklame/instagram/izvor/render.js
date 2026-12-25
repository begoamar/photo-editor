// node render.js [test]  -> ../diinal-reel-9x16.mp4, ../diinal-objava-4x5.png
const{chromium}=require('playwright'),{spawn}=require('child_process'),path=require('path');
(async()=>{const o=path.join(__dirname,'..'),url='file://'+path.join(__dirname,'reklama.html'),b=await chromium.launch({args:['--allow-file-access-from-files']}),out=process.argv[3]||o;
const pg=async(h,x='')=>{const p=await b.newPage({viewport:{width:1080,height:h}});p.on('pageerror',e=>console.error(e));await p.goto(url+'?h='+h+x);await p.evaluate(()=>window.ready);return p};
const s=await pg(1350,'&still&t=8');await s.screenshot({path:out+'/diinal-objava-4x5.png'});
const p=await pg(1920);
if(process.argv[2]==='test'){for(const t of[0,2,4.2,7.6,9.4,12.5]){await p.evaluate(t=>draw(t),t);await p.screenshot({path:out+`/t${t}.png`})}}
else{const f=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-c:v','mjpeg','-r','30','-i','-','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:v','libx264','-crf','17','-preset','slow','-movflags','+faststart',out+'/diinal-reel-9x16.mp4'],{stdio:['pipe','inherit','inherit']});
for(let i=0;i<390;i++){await p.evaluate(t=>draw(t),i/30);const j=await p.screenshot({type:'jpeg',quality:97});if(!f.stdin.write(j))await new Promise(r=>f.stdin.once('drain',r))}f.stdin.end();await new Promise(r=>f.on('close',r))}
await b.close()})();
