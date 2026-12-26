// Original application glyph. Generates the Windows icon and extension sizes offline.
const fs = require('node:fs'), z = require('node:zlib');
function u32(x) { const b=Buffer.alloc(4); b.writeUInt32BE(x>>>0);return b; }
function chunk(key,buf) {
  const data=Buffer.concat([Buffer.from(key),buf]);
  let c=-1;
  for(let v of data){c^=v;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0)}
  return Buffer.concat([u32(buf.length),data,u32(~c)]);
}
function inside(x,y,p) {
  let on=false;
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    const [a,b]=p[i],[c,d]=p[j];
    if ((b>y)!=(d>y)&&x<(c-a)*(y-b)/(d-b)+a) on=!on;
  }
  return on;
}
// Open pages traced by the stem of an L and a rising sun. Reuse the same
// paths in the vector mark, WebView, Windows icon and extension.
const pages=[
  ['#fffcf0','M 12 14 Q 12 12 14 13 Q 21 14 25 19 L 25 39 Q 36 37 51 42 Q 53 43 52 45 L 50 50 Q 49 52 47 51 Q 31 45 16 50 Q 12 51 12 47 Z'],
  ['#73e6c1','M 29 36 L 29 28 Q 36 19 50 18 Q 52 18 52 20 L 52 31 Q 52 33 50 33 Q 38 32 29 36 Z']
];
function polygon(d){
  const coords=d.split(' '), points=[];
  while(coords.length){
    const cmd=coords.shift();
    if(cmd==='Z')break;
    const a=Number(coords.shift()),b=Number(coords.shift());
    if(cmd==='Q'){
      const [x,y]=points.at(-1),u=Number(coords.shift()),v=Number(coords.shift());
      for(let j=1;j<=14;j++){
        const t=j/14,f=1-t;
        points.push([f*f*x+2*f*t*a+t*t*u,f*f*y+2*f*t*b+t*t*v]);
      }
    }else points.push([a,b]);
  }
  return points;
}
const contours=pages.map(([fill,d])=>[polygon(d),[...Buffer.from(fill.slice(1),'hex'),255]]);
const symbol=pages.map(([fill,d])=>'<path fill="'+fill+'" d="'+d+'"/>').join('')+'<circle cx="34" cy="15" r="5.5" fill="#ffb958"/>';
const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="leaf" x2="1" y2="1"><stop stop-color="#106261"/><stop offset="1" stop-color="#062937"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="url(#leaf)"/>'+symbol+'</svg>';
fs.writeFileSync('ui/lanyfolio.svg',svg);
let html=fs.readFileSync('ui/index.html','utf8');
html=html.replace(/<template id="brand">.*?<\/template>/,'<template id="brand"><div class="brand">'+svg+'览页<span>Lanyfolio</span></div></template>')
  .replace(/<g transform="translate\((223 303|209 291)\)[^>]*>.*?<\/g>/,'<g transform="translate(209 291) scale(1.12)">'+symbol+'</g>');
fs.writeFileSync('ui/index.html',html);
function glyph(x,y){
  if(Math.hypot(Math.max(0,Math.abs(x-32)-17),Math.max(0,Math.abs(y-32)-17))>15)return [0,0,0,0];
  if(Math.hypot(x-34,y-15)<5.5)return [255,185,88,255];
  for(const [points,rgba] of contours)if(inside(x,y,points))return rgba;
  const t=(x+y)/128;
  return [16-10*t,98-57*t,97-42*t,255];
}
const sizes=[16,32,48,64,128,256],images=[];
for(const n of sizes) {
  const rgba=Buffer.alloc(n*n*4),scan=[];
  for(let y=0;y<n;y++) {
    for(let x=0;x<n;x++){
      const s=[0,0,0,0];
      for(let j=0;j<4;j++)for(let i=0;i<4;i++)
        glyph((x+(i+.5)/4)*64/n,(y+(j+.5)/4)*64/n).forEach((v,k)=>s[k]+=v);
      s.forEach((v,k)=>rgba[(y*n+x)*4+k]=Math.round(v/16));
    }
    scan.push(Buffer.from([0]),rgba.subarray(y*n*4,(y+1)*n*4));
  }
  if(n===64)fs.writeFileSync("ui/mark.rgba",rgba);
  const png=Buffer.concat([Buffer.from("89504e470d0a1a0a","hex"),chunk("IHDR",Buffer.concat([u32(n),u32(n),Buffer.from([8,6,0,0,0])])),chunk("IDAT",z.deflateSync(Buffer.concat(scan))),chunk("IEND",Buffer.alloc(0))]);
  if(n<=128&&n!=64)fs.writeFileSync("extension/icon"+n+".png",png);
  if(n===256)fs.writeFileSync('ui/lanyfolio.png',png);
  images.push(png);
}
const dir=Buffer.alloc(6+16*sizes.length);dir[2]=1;dir[4]=sizes.length;
let pos=dir.length;
sizes.forEach((n,i)=>{
  const p=6+16*i;
  dir[p]=dir[p+1]=n;dir[p+4]=1;dir[p+6]=32;
  dir.writeUInt32LE(images[i].length,p+8);dir.writeUInt32LE(pos,p+12);
  pos+=images[i].length;
});
fs.writeFileSync('ui/lanyfolio.ico',Buffer.concat([dir,...images]));
// Prebuilt Windows resources also allow rust-lld to embed the icon on a
// machine that does not have the Windows SDK or GNU windres installed.
function record(type, id, data){
  const header=Buffer.alloc(32);
  header.writeUInt32LE(data.length);
  header.writeUInt32LE(32,4);
  header.writeUInt16LE(65535,8);
  header.writeUInt16LE(type,10);
  header.writeUInt16LE(65535,12);
  header.writeUInt16LE(id,14);
  if(type)header.writeUInt16LE(0x1030,20);
  return Buffer.concat([header,data,Buffer.alloc((4-data.length%4)%4)]);
}
const group=Buffer.alloc(6+14*sizes.length);
dir.copy(group,0,0,6);
const resources=[record(0,0,Buffer.alloc(0))];
images.forEach((buf,i)=>{
  dir.copy(group,6+14*i,6+16*i,18+16*i);
  group.writeUInt16LE(i+1,18+14*i);
  resources.push(record(3,i+1,buf));
});
resources.push(record(14,1,group));
fs.writeFileSync("ui/lanyfolio.res",Buffer.concat(resources));
