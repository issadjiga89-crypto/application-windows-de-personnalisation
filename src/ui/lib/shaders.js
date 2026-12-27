// Fonds vivants de Nacre. Chaque fond définit vec3 scene(vec2 p, vec2 a, float t)
// p : position 0..1 (origine en bas à gauche) ; a : proportions de l'écran ; P[0..4] : palette.
const COMMON = `#version 300 es
precision highp float;
uniform vec2 uScreen; uniform vec2 uOff; uniform vec2 uView; uniform float uT; uniform vec3 P[5]; uniform sampler2D uImg; uniform vec2 uImgSize;
in vec2 vUv; out vec4 o;
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; mat2 m=mat2(.8,.6,-.6,.8); for(int i=0;i<5;i++){ s+=a*noise(p); p=m*p*2.03+7.1; a*=.5; } return s; }
vec3 pal(float t){ t=clamp(t,0.,1.)*4.; int i=int(min(floor(t),3.)); return mix(P[i],P[i+1],smoothstep(0.,1.,t-float(i))); }
`;
const MAIN = `
void main(){
  vec2 px = vec2(uOff.x + vUv.x*uView.x, uOff.y + (1.-vUv.y)*uView.y);
  vec2 p = vec2(px.x/uScreen.x, 1.-px.y/uScreen.y);
  vec3 c = scene(p, vec2(uScreen.x/uScreen.y,1.), uT);
  c += (h21(gl_FragCoord.xy+fract(uT)*61.)-.5)/255.*1.6;
  o = vec4(clamp(c,0.,1.),1.);
}`;

export const SHADERS = {
  soie: `
float fold(float x,float i,float t){ return sin(x*1.55+i*1.9+t*.11)*.17+sin(x*2.9-i*2.7-t*.075)*.062+sin(x*.7+i*.8+t*.05)*.12; }
vec3 scene(vec2 p,vec2 a,float t){
  vec2 q=(p-.5)*a; float an=-.52; q=mat2(cos(an),sin(an),-sin(an),cos(an))*q;
  vec3 col=P[0]*.05;
  for(int k=0;k<11;k++){
    float i=float(k), y=1.08-i*.212+fold(q.x,i,t), d=y-q.y;
    float slope=fold(q.x+.01,i,t)-fold(q.x-.01,i,t);
    float w=fwidth(d)*1.1; float m=smoothstep(-w,w,d); if(m<=0.) continue;
    float g=clamp((i-.6)/8.6+q.x*.07,0.,1.);
    vec3 c=pal(g), hi=pal(min(1.,g+.13));
    float soft=exp(-max(d,0.)*(5.2-1.6*g)), edge=exp(-max(d,0.)*46.);
    float lit=.62+.38*sin(q.x*1.7+i*2.3+t*.09)+slope*7.;
    vec3 s=c*(.025+soft*1.02*clamp(lit,.22,1.25)) + hi*edge*(.24+.36*clamp(lit,0.,1.));
    float ao=1.-.42*exp(-max(-d,0.)*9.);
    col=mix(col*ao,s,m);
  }
  return col*(1.-.14*dot(p-.5,p-.5));
}`,
  nacre: `
vec3 scene(vec2 p,vec2 a,float t){
  vec2 q=(p-.5)*a*.62+vec2(3.1,1.7); t*=.022;
  vec2 w=vec2(fbm(q+vec2(t,-t*.7)),fbm(q+vec2(5.2,1.3)-t*.8));
  vec2 v=vec2(noise(q*1.3+1.9*w+vec2(1.7,9.2)+t*.6),noise(q*1.3+1.9*w+vec2(8.3,2.8)-t*.5));
  #define H(z) (noise((z)*1.25+1.5*v)+.42*noise((z)*2.6+2.2*v+4.))
  float e=.012, f=H(q), fx=(H(q+vec2(e,0.))-f)/e, fy=(H(q+vec2(0.,e))-f)/e;
  vec3 n=normalize(vec3(-fx*.42,-fy*.42,1.));
  float ph=f*1.5+n.x*.75+n.y*.55+w.x*.8; vec3 iris=vec3(.93,.87,.92)+vec3(.09,.1,.1)*cos(6.2831*(ph+vec3(.0,.42,.62)));
  vec3 base=mix(P[0],P[1],smoothstep(.3,.72,w.x)); base=mix(base,P[2],smoothstep(.35,.85,v.x)*.8); base=mix(base,P[3],smoothstep(.85,1.2,f)*.5);
  vec3 c=base*iris;
  float layers=sin(f*74.+w.y*16.); c*=1.+.018*layers;
  vec3 L=normalize(vec3(-.42,.62,.66)); float di=max(dot(n,L),0.), sp=pow(max(dot(n,normalize(L+vec3(0.,0.,1.))),0.),42.);
  c*=.66+.5*di; c+=P[4]*sp*.2; return c;
}`,
  horizon: `
vec3 disk(vec3 h,float t){
  float r=length(h.xz); if(r<2.3||r>8.4) return vec3(0.);
  float an=atan(h.z,h.x), sp=t*1.1/pow(r,1.5);
  float b=noise(vec2(r*7.5,(cos(an+sp*3.))*1.6+4.))*.55+noise(vec2(r*19.,sin(an+sp*3.)*2.2+9.))*.45;
  float fall=smoothstep(2.3,2.75,r)*pow(1.-smoothstep(2.6,8.4,r),1.55);
  float dop=1.+.72*sin(an+.6);
  float hot=clamp(1.18-(r-2.3)/4.6,0.,1.);
  return pal(.22+.78*hot*(.62+.38*b))*fall*(.22+1.35*b*b+.2)*dop*2.1;
}
vec3 scene(vec2 p,vec2 a,float t){
  vec2 q=(p-vec2(.56,.55))*a*2.; float roll=.32; q=mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*q;
  float inc=.17+.03*sin(t*.05);
  vec3 ro=vec3(0.,sin(inc),-cos(inc))*13.; vec3 f=normalize(-ro),r=normalize(cross(vec3(0,1,0),f)),u=cross(f,r);
  vec3 d=normalize(f*1.75+r*q.x+u*q.y), x=ro, col=vec3(0.); vec3 hv=cross(x,d); float h2=dot(hv,hv), hole=0.;
  for(int i=0;i<90;i++){
    float r2=dot(x,x), rr=sqrt(r2); if(rr<1.02){hole=1.;break;} if(rr>16.&&i>8) break;
    float st=clamp(rr*.105,.045,.95); vec3 ac=-1.5*h2*x/(r2*r2*rr);
    vec3 nd=d+ac*st, nx=x+nd*st;
    if(x.y*nx.y<0.){ vec3 hit=mix(x,nx,x.y/(x.y-nx.y)); vec3 k=disk(hit,t); col+=k*(1.-min(1.,dot(col,vec3(.24)))); }
    x=nx; d=nd;
  }
  if(hole<.5){ vec3 n=normalize(d); vec2 s=vec2(atan(n.z,n.x)*26.,n.y*42.); vec2 id=floor(s); float k=h21(id); vec2 c=fract(s)-.5-(vec2(h21(id+3.),h21(id+7.))-.5)*.7;
    col+=P[4]*smoothstep(.09,.0,length(c))*step(.86,k)*(.35+.4*sin(t*.8+k*90.)); col+=P[1]*.07*fbm(n.xy*3.+n.z); }
  col=col/(1.+col*.42); return pow(col,vec3(.92));
}`,
  vinyle: `
vec3 band(int k){ k=k%5; return P[k]; }
float grain(vec2 p){ return noise(p*vec2(620.,600.))*.6+noise(p*230.)*.4; }
vec4 rings(vec2 q,vec2 c,float r0,float w,int n,int off,float t,float id){
  float d=length(q-c); d+=(noise(q*26.+id)-.5)*.0035; float k=(d-r0)/w;
  float br=.012*sin(t*.22+id*2.); k-=br*6.; if(k<0.) return vec4(band(off),1.);
  int i=int(floor(k)); if(i>=n) return vec4(0.); float e=fract(k)*w, sh=1.-.2*exp(-e*52.);
  return vec4(band(off+1+i)*sh,1.);
}
vec3 scene(vec2 p,vec2 a,float t){
  vec2 q=p*a; vec3 col=P[3]; float dr=t*.012;
  vec4 r=rings(q,vec2(a.x*.86+.03*sin(t*.09),1.06+.02*cos(t*.07)),.2,.135,5,2,t,1.); col=mix(col,r.rgb,r.a);
  float sh=length(q-vec2(a.x*.1+.03*sin(t*.08+2.),-.2)); col*=1.-.24*smoothstep(1.02,.86,sh)*step(.86,sh);
  r=rings(q,vec2(a.x*.1+.03*sin(t*.08+2.),-.2),.3,.112,5,4,t,2.); col=mix(col,r.rgb,r.a);
  float g=grain(q); col*=.93+.13*g; col*=.97+.06*fbm(q*3.);
  vec2 z=q+(vec2(noise(q*150.),noise(q*150.+9.))-.5)*.012; float sp=noise(z*mat2(.8,.6,-.6,.8)*92.+3.)*noise(z*41.+8.); col=mix(col,P[2],smoothstep(.66,.7,sp)*.6);
  float s2=noise(z*mat2(.5,.87,-.87,.5)*130.+40.)*noise(z*37.+18.); col=mix(col,P[1],smoothstep(.69,.73,s2)*.38);
  return col*(1.02-.3*dot(p-.5,p-.5));
}`,
  dunes: `
vec3 scene(vec2 p,vec2 a,float t){
  vec2 q=p*a; float s=.5+.5*sin(t*.03);
  vec3 col=mix(P[3],mix(P[2],P[1],.35),smoothstep(.3,1.05,p.y)); col=mix(col,P[4],.35*exp(-abs(p.y-.42)*5.));
  vec2 sc=vec2(a.x*.68,.64+.07*s); float sd=length(q-sc);
  col+=P[4]*.22*exp(-sd*3.4); col=mix(col,P[4],smoothstep(.003,-.003,sd-.105));
  float cl=smoothstep(.52,.8,fbm(vec2(q.x*1.3+t*.012,q.y*7.))); col=mix(col,P[4],cl*.16*smoothstep(.45,.75,p.y));
  for(int k=0;k<6;k++){ float i=float(k), f=i/5., x=q.x*(.9+f*.75)+i*7.3+t*.006*(1.+i*1.2);
    float h=.55-.098*i+.085*sin(x*2.3+i)+.045*sin(x*4.9+i*3.)+.02*sin(x*9.+i*1.7);
    float d=h-p.y, m=smoothstep(-.0016,.0016,d); vec3 c=mix(mix(P[2],P[3],.42),P[1],smoothstep(0.,.55,f)); c=mix(c,P[0],smoothstep(.45,1.,f));
    c+=P[4]*.13*exp(-max(d,0.)*46.)*(1.-f*.6)*exp(-abs(q.x-sc.x)*1.1); c=mix(c,mix(P[3],c,.5),(1.-f)*.32*smoothstep(.0,.2,d));
    col=mix(col,c,m); }
  return col;
}`,
  aurore: `
float curtain(vec2 q,float t,float s){ float x=q.x+.34*sin(q.x*1.1+t*.06+s)+.2*fbm(vec2(q.x*1.6-t*.03,s)); float b=.36+.13*sin(x*1.7+s*3.+t*.05)+.06*sin(x*4.1-t*.07);
  float d=q.y-b; float ray=.42+.58*noise(vec2(x*13.+s*9.,t*.16+s)); ray*=.65+.35*noise(vec2(x*39.,t*.35)); return smoothstep(-.012,.035,d)*exp(-max(d,0.)*(4.2-1.7*ray))*ray; }
vec3 scene(vec2 p,vec2 a,float t){
  vec2 q=p*a; vec3 col=mix(P[1]*.55,P[0],smoothstep(.08,.85,p.y));
  vec2 g=q*68.; vec2 id=floor(g); float k=h21(id); vec2 c=fract(g)-.5-(vec2(h21(id+1.),h21(id+2.))-.5)*.7; col+=smoothstep(.07,0.,length(c))*step(.93,k)*(.45+.4*sin(t*1.1+k*70.));
  for(int i=0;i<3;i++){ float s=float(i)*1.7+.4; float v=curtain(q+vec2(float(i)*.5,-.05*float(i)),t,s); float up=clamp((p.y-.3)*1.6,0.,1.); col+=mix(P[2],mix(P[3],P[4],up),up)*v*(1.-.22*float(i))*.92; }
  float hz=.17+.05*fbm(vec2(q.x*2.2,1.))+.02*sin(q.x*3.); col=mix(col,P[0]*.7+P[2]*.035,smoothstep(.003,-.003,p.y-hz-.05));
  for(int l=0;l<2;l++){ float sc=l==0?26.:15., xx=q.x*sc+float(l)*5.3, ix=floor(xx), fx=fract(xx)-.5, hh=(l==0?.055:.1)*(.55+.75*h21(vec2(ix,float(l)))), bs=l==0?hz-.012:.045+.03*sin(q.x*2.+1.);
    float y=(p.y-bs)/hh, w=.46*(1.-y)*(.72+.28*fract(y*4.6)); float m=max(step(abs(fx),w)*step(0.,y)*step(y,1.),step(p.y,bs)); col=mix(col,P[0]*(l==0?.5:.22),m); }
  return col;
}`,
  lave: `
vec3 scene(vec2 p,vec2 a,float t){
  vec2 q=(p-.5)*a; float f=0.; vec2 g=vec2(0.); t*=.16;
  for(int k=0;k<11;k++){ float i=float(k), r=.075+.095*h21(vec2(i,3.)); float s=.4+.6*h21(vec2(i,8.));
    vec2 c=vec2((h21(vec2(i,1.))-.5)*a.x*.98+.09*sin(t*s*1.4+i*2.),.66*sin(t*s+i*1.9)); vec2 d=q-c; d.x*=1.+.18*sin(t+i); float l=dot(d,d)+.0008; f+=r*r/l; g+=-2.*d*r*r/(l*l); }
  f+=.2*smoothstep(.32,.62,abs(q.y))*3.;
  vec3 bg=mix(P[0],P[1],smoothstep(1.1,-.1,p.y)); bg+=P[2]*.2*smoothstep(.15,1.,f);
  float e=fwidth(f)*1.2, m=smoothstep(1.-e,1.+e,f); float s1=1./sqrt(max(f,1.)); vec3 n=vec3(-normalize(g+1e-5)*s1*smoothstep(0.,.35,s1),sqrt(max(0.,1.-s1*s1))+.12); n=normalize(n);
  float th=smoothstep(1.,3.6,f)*.7; vec3 c=mix(P[2],P[3],clamp(.5+n.y*.45+p.y*.3-.15,0.,1.)); c=mix(c,P[4],th*.34);
  c+=P[4]*pow(max(dot(n,normalize(vec3(-.4,.65,.65))),0.),22.)*.5; c*=.74+.36*n.z; c+=P[3]*.24*(1.-smoothstep(1.,1.28,f));
  return mix(bg,c,m);
}`,
  nebuleuse: `
vec3 scene(vec2 p,vec2 a,float t){
  vec2 q=(p-.5)*a*2.1; t*=.02; vec3 col=P[0];
  vec2 w=vec2(fbm(q*.9+t),fbm(q*.9+vec2(4.,7.)-t*.7)); float d=fbm(q*1.25+w*2.1+t*.5), e=fbm(q*2.6-w*1.7+11.);
  float dens=smoothstep(.34,.86,d); col=mix(col,P[1],smoothstep(.2,.72,w.x)*.9); col=mix(col,P[2],dens*.92); col=mix(col,P[3],smoothstep(.52,.86,d*.72+e*.36)*.95);
  col+=P[4]*pow(smoothstep(.55,.98,d*.65+e*.45),2.)*.95; float lane=smoothstep(.42,.72,fbm(q*2.1+w*3.4+30.)); col*=1.-.72*lane*(1.-.45*dens);
  for(int l=0;l<3;l++){ float s=24.+float(l)*30.; vec2 g=q*s+float(l)*17., id=floor(g); float k=h21(id); vec2 c=fract(g)-.5-(vec2(h21(id+1.),h21(id+2.))-.5)*.66; float r=length(c), tw=.7+.3*sin(t*60.+k*90.);
    float on=step(.95+float(l)*.006,k); col+=on*tw*(smoothstep(.13,0.,r)+.024/(r*r*70.+.22)*step(.985,k))*mix(vec3(.75,.86,1.),P[4],fract(k*31.))*(1.-.5*lane); }
  return col*(1.08-.4*dot(p-.5,p-.5));
}`,
  // Image ou vidéo personnelle, recadrée pour remplir l'écran
  image: `
vec3 scene(vec2 p,vec2 a,float t){ float ia=uImgSize.x/max(uImgSize.y,1.); vec2 s=ia>a.x?vec2(a.x/ia,1.):vec2(1.,ia/a.x); vec2 u=(p-.5)*s+.5; return texture(uImg,vec2(u.x,1.-u.y)).rgb; }`
};
export const source = (id) => COMMON + (SHADERS[id] || SHADERS.soie) + MAIN;
export const VERT = `#version 300 es
in vec2 aP; out vec2 vUv; void main(){ vUv=aP*.5+.5; gl_Position=vec4(aP,0.,1.); }`;
