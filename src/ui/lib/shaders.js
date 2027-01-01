// Fonds vivants de Nacre. Chaque fond définit vec3 scene(vec2 p, vec2 a, float t)
// p : position 0..1 (origine en bas à gauche) ; a : proportions de l'écran ; P[0..4] : palette.
const COMMON = `#version 300 es
precision highp float;
uniform vec2 uScreen; uniform vec2 uOff; uniform vec2 uView; uniform float uT; uniform vec3 P[5]; uniform sampler2D uImg; uniform vec2 uImgSize; uniform float uS[48];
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
  onde: `
/* Une plage soyeuse sous la courbe y : liseré clair sur la crête, lumière qui se dissout vers le bas. */
vec2 crest(float x,float k,float t){ float s=2.62+.5*sin(t*.05+k*.7); float y,d;
  if(k<.5){ y=.60+.235*sin(x*2.05+2.35+s)+.045*sin(x*4.1-s*1.6+.8); d=.235*2.05*cos(x*2.05+2.35+s)+.045*4.1*cos(x*4.1-s*1.6+.8); }
  else if(k<1.5){ y=.43+.265*sin(x*1.9+1.62+s*.8)+.05*sin(x*3.7+s*1.3+2.2); d=.265*1.9*cos(x*1.9+1.62+s*.8)+.05*3.7*cos(x*3.7+s*1.3+2.2); }
  else { y=.17+.20*sin(x*2.3+.55-s*.9)+.035*sin(x*4.4+s*1.5); d=.2*2.3*cos(x*2.3+.55-s*.9)+.035*4.4*cos(x*4.4+s*1.5); }
  return vec2(y,d); }
vec3 scene(vec2 p,vec2 a,float t){ vec2 q=p*a; float w=1.6/uScreen.y; vec3 c=P[0]*(.55+.45*p.y)+P[1]*.16*exp(-length((p-vec2(.08,.95))*a)*1.7);
  for(int i=0;i<3;i++){ float k=float(i); vec2 h=crest(q.x,k,t); float n=inversesqrt(1.+h.y*h.y), d=(h.x-q.y)*n; float m=smoothstep(-w,w,d); float sh=exp(-max(-d,0.)*(9.-k))*.55; c*=1.-sh*step(d,0.); if(m<=0.) continue;
    float g=.5+.5*sin(q.x*(1.5+.35*k)+1.1+k*2.1+t*.05), lift=smoothstep(-.9,1.,h.y*-.9+.35*g);
    vec3 top=mix(P[2],P[3],smoothstep(.15,.85,g)); top=mix(top,P[4],pow(g,3.)*.62*lift+.12*lift); float depth=exp(-d*(3.1+1.3*k-1.1*g)); vec3 s=mix(P[0]*.8+P[1]*.2,mix(P[1],top,.25+.75*depth),smoothstep(.0,.9,depth)); s*=.34+.78*mix(lift,1.,.35);
    float e=exp(-max(d,0.)*(240.-60.*k)); s+=mix(P[3],P[4],.5)*e*(.24+.5*g*lift); s+=P[4]*exp(-max(d,0.)*26.)*.1*lift*g; s+=P[2]*.05*sin(d*15.+q.x*3.+t*.06)*depth; c=mix(c,s,m); }
  return c; }`,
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
  // ── Verre bleu ──
  bulles: `
vec3 scene(vec2 p,vec2 a,float t){
  vec2 q=(p-.5)*a; vec3 col=mix(P[4],P[3],smoothstep(1.15,-.1,p.y+.25*(p.x-.5)));
  for(int k=0;k<4;k++){ float i=float(k); float r=k==0?.62:k==1?.74:k==2?.9:.3;
    vec2 c=k==0?vec2(-.56,-.2):k==1?vec2(.16,.3):k==2?vec2(1.02,.42):vec2(.42,-.42); c+=.035*vec2(sin(t*.07+i*2.1),cos(t*.055+i*1.7));
    vec2 v=q-c; float l=length(v), d=l-r, w=fwidth(l)*1.2, m=smoothstep(w,-w,d); vec2 n=v/max(l,1e-4);
    float up=.5+.5*dot(n,normalize(vec2(.45,.8))), h=clamp(1.+d/r,0.,1.), sh=pow(h,2.6);
    vec3 body=mix(P[3],P[1],sh*(.25+.75*up)); body=mix(body,P[2],.35*sh*(1.-up));
    col=mix(col,mix(col*mix(vec3(1.),body,.75),body,.62),m*(k==3?.55:.8));
    vec3 iris=.5+.5*cos(6.2831*(atan(n.y,n.x)*.32+vec3(0.,.33,.67))+i); float rim=exp(-abs(d)*460.), glow=exp(-max(-d,0.)*20.)*m;
    col+=mix(vec3(1.),iris,.22)*(rim*(.16+.34*up)+glow*.07*up)*(1.-.35*dot(col,vec3(.333)));
  }
  return min(col,vec3(1.));
}`,
  petales: `
vec3 scene(vec2 p,vec2 a,float t){
  vec2 q=vec2((p.x-.56)*a.x,p.y+.2); vec3 col=mix(P[4],P[3],.5*smoothstep(1.,0.,p.y));
  for(int k=0;k<9;k++){ float i=float(k), o=mod(i,2.)<.5?i*.5:-(i+1.)*.5; o=(4.-floor(i*.5))*(mod(i,2.)<.5?1.:-1.); if(k==8) o=0.;
    float an=o*.36+.02*sin(t*.09+i); vec2 v=mat2(cos(an),sin(an),-sin(an),cos(an))*q; float L=.96-.045*abs(o)+.012*sin(t*.12+i*1.3); vec2 e=(v-vec2(0.,L*.52))/vec2(.2,L*.5);
    float r=length(e), d=(r-1.)*.2, w=fwidth(d)*1.2, m=smoothstep(w,-w,d), y=clamp(v.y/L,0.,1.);
    vec3 c=mix(P[0],mix(P[1],mix(P[2],P[4],smoothstep(.55,1.,y)),smoothstep(.12,.55,y)),smoothstep(.0,.3,y));
    col=mix(col,c,m*mix(.86,.34,y)); float ed=exp(-abs(d)*330.); col=mix(col,mix(P[1],vec3(1.),smoothstep(-.6,.6,e.x)),ed*.62); }
  return min(col,vec3(1.));
}`,
  voiles: `
float vl(float x,float i,float t){ float s=smoothstep(.15,1.25,x); return .12+.05*i+(.16+.115*i)*s*s+.055*sin(x*(2.1+i*.13)+i*.85+t*.07)*(1.-.3*s)+.02*sin(x*4.3-i*1.3-t*.05); }
vec3 scene(vec2 p,vec2 a,float t){
  float x=p.x*a.x/1.6; vec3 col=mix(P[4],P[3],smoothstep(.55,1.2,p.y+(1.-p.x)*.35));
  for(int k=7;k>=0;k--){ float i=float(k), y=vl(x,i,t), d=y-p.y, w=fwidth(d)*1.1, m=smoothstep(-w,w,d); if(m<=0.) continue;
    float sl=(vl(x+.02,i,t)-vl(x-.02,i,t))*12., g=1.-i/7.; vec3 c=mix(P[2],P[0],g*g*.85); c=mix(c,P[1],.45*smoothstep(0.,.35,d)); c=mix(c,P[4],.3*exp(-max(d,0.)*13.)*(1.-g*.5));
    float al=mix(.36,.9,g)*(.42+.58*smoothstep(-.1,.9,p.x+g*.6)); col=mix(col,min(c*(1.+.1*clamp(sl,-1.,1.)),vec3(1.)),m*al);
    col=mix(col,vec3(1.),exp(-max(d,0.)*260.)*m*(.3+.4*clamp(sl,0.,1.))); }
  return min(col,vec3(1.));
}`,
  arcs: `
vec3 scene(vec2 p,vec2 a,float t){
  vec2 q=p*a, c=vec2(a.x*1.06+.02*sin(t*.06),-.12+.02*cos(t*.05)); vec2 v=q-c; float l=length(v*vec2(1.,1.12)), an=atan(v.y,-v.x);
  vec3 col=mix(P[4],P[3],.55*p.x*(1.-p.y)); float vis=smoothstep(1.75,.35,l)*smoothstep(-.2,.5,an);
  for(int k=0;k<7;k++){ float i=float(k), r=.36+i*.175+.012*sin(t*.11+i*1.9), d=l-r, w=fwidth(l)*1.2, m=smoothstep(w,-w,d), g=i/6.;
    vec3 k1=mix(P[0],P[2],g); float in1=smoothstep(-.34,0.,d); col=mix(col,mix(mix(P[3],P[4],.4),k1,in1),m*mix(.92,.3,g)*(.35+.65*vis)*(k==0?1.:step(-.2,d)+.0));
    col=mix(col,vec3(1.),exp(-abs(d)*240.)*.55*vis*(.4+.6*sin(an*1.3))); }
  return min(col,vec3(1.));
}`,
  rayons: `
vec3 scene(vec2 p,vec2 a,float t){
  vec2 q=vec2((p.x-.5)*a.x,p.y-.24); float ax=abs(q.x); vec3 col=mix(P[1],P[0],smoothstep(-.1,.75,q.y)); col=mix(col,P[0]*.8,smoothstep(0.,-.3,q.y)*.5);
  float g=length(q*vec2(.5,1.)); col+=P[2]*.55*exp(-g*4.6)+P[3]*.55*exp(-g*11.)+vec3(1.)*.75*exp(-length(q*vec2(.55,1.4))*24.); col+=P[3]*.2*exp(-abs(q.y)*70.)*exp(-ax*1.1);
  for(int k=0;k<12;k++){ float i=float(k), up=step(5.5,i), j=mod(i,6.), s=mod(i*7.,2.)<1.?1.:-1.; if(up<.5) s=mod(i,2.)<1.?1.:-1.;
    float x=q.x*s; if(x<0.) continue; float y=up>.5?(.05+.055*j)*x*x*(1.1+.12*sin(t*.1+j))+.004*j:-(.09+.24*floor(j*.5+.5))*x*(1.+.05*x);
    float w=(.0011+.0042*x)*(up>.5?.75:1.), d=abs(q.y-y), run=.55+.45*sin(x*5.-t*.7-i*1.7); float f=smoothstep(0.,.12,x)*(up>.5?.75-.09*j:.85);
    col+=mix(P[3],P[4],exp(-x*2.))*(exp(-d/w*1.3)*.62+exp(-d*46.)*.07)*f*(.4+.6*run); }
  col+=P[4]*step(.9985,h21(floor(vec2(p.x*a.x,p.y)*210.)))*.35*smoothstep(.12,.0,abs(q.y-.03*ax));
  return col/(1.+.16*col);
}`,
  collines: `
vec3 sky(float y){ return mix(P[4],mix(P[3],P[2],smoothstep(.35,1.05,y)),smoothstep(.2,.75,y)); }
vec3 land(vec2 q,float t,float dim){
  vec3 col=sky(q.y); for(int k=0;k<5;k++){ float i=float(k), x=q.x+i*2.7+t*.003*(1.+i), h=.43-.036*i+.11*exp(-pow((q.x-(.55+.33*sin(i*2.4)))*2.4,2.))+.022*sin(x*2.2+i)-.012*i;
    float d=h-q.y, w=fwidth(d)*1.2, m=smoothstep(-w,w,d); float sl=cos(x*2.2+i); vec3 c=mix(P[3],P[1],(.42+.17*i)*(.6+.4*sl)); c=mix(c,P[4],smoothstep(.01,.16,d)*.8); col=mix(col,c,m*dim); }
  return col; }
vec3 scene(vec2 p,vec2 a,float t){
  float hz=.27; vec2 q=vec2(p.x*a.x/1.6*1.1,p.y); vec3 col;
  if(p.y>hz) col=land(q,t,1.); else { float y=hz-p.y; float rip=.004*sin(q.x*30.+y*160.+t*.6)*smoothstep(0.,.1,y); col=mix(land(vec2(q.x+rip,hz+y*1.15+rip),t,.8),P[4],.42+.35*smoothstep(0.,.27,y)); col+=.05*smoothstep(.93,1.,sin(y*190.+3.*noise(vec2(q.x*5.,t*.2+y*9.))))*smoothstep(.0,.06,y); }
  col=mix(col,vec3(1.),.5*exp(-abs(p.y-hz)*260.)); return min(col,vec3(1.));
}`,
  eventail: `
vec3 scene(vec2 p,vec2 a,float t){
  vec2 v=vec2((p.x-1.03)*a.x,p.y+.1); float l=length(v), an=atan(v.y,-v.x), n=8.5, k=an*n+.35, id=floor(k), f=fract(k); float bw=.5-abs(f-.5);
  float r=l*(1.+.02*sin(id)), ph=r*1.9+id*.17+t*.02; float s=0.; float z=ph+.5*smoothstep(.12,.88,f); float cell=fract(z);
  float e=fwidth(r)*3.+.012; s=smoothstep(.0,e,cell-.02)*smoothstep(.0,e*1.2,.52-cell); float body=smoothstep(.52,.0,cell);
  vec3 dk=mix(P[0],P[1],.25+.5*pow(bw*2.,1.5)*smoothstep(.5,1.,cell)), lt=mix(P[3],P[2],smoothstep(.05,.5,cell)*.75+.25*(1.-bw*2.)); lt=mix(lt,P[4],.55*exp(-cell*13.));
  vec3 col=mix(dk,lt,s); col*=.42+.58*smoothstep(0.,.13,bw); col+=P[3]*.16*exp(-abs(bw-.02)*90.)*smoothstep(2.1,.3,l); col*=.55+.6*smoothstep(1.95,.35,l); return col;
}`,
  // ── Paysages ──
  lagon: `
float caus(vec2 q,float t){ float c=0.; mat2 m=mat2(.8,.6,-.6,.8); vec2 z=q; for(int i=0;i<3;i++){ z=m*z*1.5+vec2(t*.21,-t*.17); vec2 w=z+.9*vec2(sin(z.y*1.7+t*.5),cos(z.x*1.5-t*.4)); float r=abs(sin(w.x)*cos(w.y*1.1)); c+=pow(1.-r,9.)*(.62-.14*float(i)); } return c; }
vec3 scene(vec2 p,vec2 a,float t){
  vec2 q=p*a; float edge=q.x*.62+(q.y-.5)*.55-1.02+.075*sin(q.y*4.2+1.)+.05*fbm(q*2.3); float sw=.03*sin(t*.32)+.012*sin(t*.71+q.y*5.);
  float d=edge+sw, dep=clamp(-d*1.25,0.,1.); vec2 u=q+.012*vec2(noise(q*9.+t*.3),noise(q*9.-t*.25));
  float reef=smoothstep(.5,.72,fbm(q*2.1+vec2(4.,1.)))*smoothstep(.3,.75,dep); vec3 sea=mix(mix(P[3],P[2],smoothstep(0.,.26,dep)),P[1],smoothstep(.22,.95,dep)); sea=mix(sea,P[0],reef*.55);
  sea+=vec3(.75,1.,.95)*caus(u*6.5,t)*mix(.34,.1,smoothstep(.0,.8,dep)); sea*=.95+.09*fbm(q*5.+t*.06);
  float gr=noise(q*420.)*.5+noise(q*160.)*.5; vec3 sand=P[4]*(.9+.09*fbm(q*4.)+.05*gr); float tr=.5+.5*sin(q.x*46.+q.y*17.+5.*fbm(q*3.)); sand*=1.-.035*tr*smoothstep(.12,.4,d); sand*=mix(.8,1.,smoothstep(-.01,.11,d-.04*sin(t*.32-1.)));
  vec3 col=mix(sea,sand,smoothstep(-.012,.012,d));
  float fo=fbm(q*22.+vec2(t*.05,0.)), l1=exp(-pow((d+.008)*62.,2.)), l2=exp(-pow((d+.1+.02*sin(q.y*7.+t*.2))*30.,2.)), l3=exp(-pow((d+.235+.03*sin(q.y*5.-t*.15))*24.,2.)); float foam=l1*smoothstep(.26,.5,fo)+l2*smoothstep(.42,.62,fo)*.75+l3*smoothstep(.5,.66,fo)*.42;
  return mix(col,vec3(1.),clamp(foam,0.,.94));
}`,
  couchant: `
float palm(vec2 q,vec2 b,float h,float ben,float t){ float y=clamp((q.y-b.y)/h,0.,1.), sway=.006*sin(t*.6+b.x*5.); float cx=b.x+ben*y*y+sway*y; float m=smoothstep(.0085-.004*y,.0065-.004*y,abs(q.x-cx))*step(b.y-.05,q.y)*step(q.y,b.y+h);
  vec2 c=q-vec2(b.x+ben+sway,b.y+h); if(length(c)<h*.8) for(int k=0;k<9;k++){ float an=.25+float(k)*.335+.03*sin(t*.8+float(k)); vec2 e=vec2(cos(an),sin(an)); float L=h*(.42+.09*sin(float(k)*2.)); float x=dot(c,e)/L; if(x<0.||x>1.) continue; vec2 n=vec2(-e.y,e.x); float sg=e.x>0.?1.:-1.; float cy=-sg*(.0+.62*x*x)*L*abs(e.x)-.12*x*x*L*sg; float v=dot(c,n)-cy; float lf=.075*h*sin(3.14*pow(x,.7))*(.55+.45*step(.38,fract(x*26.+abs(v)*60.))); m=max(m,smoothstep(lf,lf*.75,abs(v))); }
  return m; }
vec3 scene(vec2 p,vec2 a,float t){
  vec2 q=p*a; float hz=.36; vec2 sun=vec2(a.x*.58,hz+.1); float sd=length((q-sun)*vec2(1.,1.05));
  float y=(p.y-hz)/(1.-hz); vec3 sky=mix(P[3],P[2],smoothstep(0.,.32,y)); sky=mix(sky,P[1],smoothstep(.2,.68,y)); sky=mix(sky,P[0],smoothstep(.55,1.15,y)); sky+=P[4]*.5*exp(-sd*4.2)+P[4]*.35*exp(-sd*13.);
  vec2 cq=vec2(q.x*1.15+t*.006,y*3.4); float cl=fbm(cq+vec2(0.,3.)), cl2=fbm(cq+vec2(.06,.13)+vec2(0.,3.)); float cm=smoothstep(.47,.74,cl+.06*sin(y*9.)); vec3 lit=mix(P[1]*.8,mix(P[3],P[4],.45),clamp((cl-cl2)*7.+.5,0.,1.)); sky=mix(sky,lit,cm*.72*smoothstep(1.15,.35,y)*smoothstep(.02,.16,y)); sky=mix(sky,mix(P[4],vec3(1.),.75),smoothstep(.052,.048,sd));
  vec3 col=sky; if(p.y<hz){ float dp=(hz-p.y)/hz, pz=1./(dp+.045); float w=noise(vec2(q.x*pz*1.7,pz*4.6+t*.55))*.6+noise(vec2(q.x*pz*4.1+7.,pz*10.-t*.8))*.4; vec3 sea=mix(mix(P[3],P[2],.55),P[0]*.75,smoothstep(0.,.75,dp)); sea=mix(sea,P[1],.34*w);
    float path=exp(-pow((q.x-sun.x+(w-.42)*.16)/(.045+.34*dp),2.)); sea+=mix(P[3],P[4],.6)*path*smoothstep(.36,.72,w)*(1.15-.55*dp); sea+=P[3]*.12*smoothstep(.66,.8,w)*(1.-dp);
    float sh=.118+.03*sin(q.x*2.1+.6)+.008*sin(t*.45)-.06*smoothstep(.2,1.5,q.x), ds=sh-p.y; col=sea; vec3 wet=mix(P[2],P[1],.55)*.72; col=mix(col,mix(wet,P[0]*.62,smoothstep(0.,.13,ds)),smoothstep(-.002,.004,ds)); col=mix(col,mix(P[4],P[3],.3),.62*exp(-pow((ds+.003+.004*sin(q.x*31.+t*.4))*120.,2.))*(.55+.45*noise(vec2(q.x*9.,t*.15)))); }
  float isl=hz+.012+.02*smoothstep(.36,.1,q.x)*(.6+.8*fbm(vec2(q.x*14.,2.))); if(p.y>hz) col=mix(col,mix(P[0],P[1],.35),smoothstep(.001,-.001,p.y-isl)*step(q.x,.42));
  float tr=max(max(palm(q,vec2(.13,.03),.72,.2,t),palm(q,vec2(.04,.0),.56,.1,t+2.)),palm(q,vec2(a.x-.09,.0),.62,-.19,t+4.)); col=mix(col,P[0]*.2,tr); return min(col,vec3(1.));
}`,
  alpes: `
float rid(float x,float s){ float v=0.,am=.5; for(int i=0;i<6;i++){ v+=am*abs(noise(vec2(x,s+float(i)*3.1))-.5)*2.; x=x*2.07+3.7; am*=.5; } return v; }
float rg(vec2 z){ float v=0.,am=.55; mat2 m=mat2(.8,.6,-.6,.8); for(int i=0;i<4;i++){ v+=am*(1.-abs(noise(z)*2.-1.)); z=m*z*2.1+3.3; am*=.5; } return v; }
vec3 land(vec2 q,float t){
  float hz=.4; vec3 col=mix(P[3],P[2],smoothstep(hz,1.,q.y)); col=mix(col,P[1],.35*smoothstep(.75,1.15,q.y)); float c=fbm(vec2(q.x*1.5+t*.008,q.y*4.6)); col=mix(col,vec3(1.),.8*smoothstep(.55,.82,c)*smoothstep(.5,.72,q.y));
  float e=.0045; float h=hz+.05+.44*(1.-rid(q.x*1.55+1.3,2.))*exp(-pow((q.x-1.)*1.05,2.))+.05; float hx=.44*(rid(q.x*1.55+1.3,2.)-rid((q.x+e)*1.55+1.3,2.)); float d=h-q.y;
  if(d>-.002){ vec2 z=vec2(q.x*6.5,q.y*5.); z+=.35*vec2(noise(z*1.3),noise(z*1.3+7.)); float r1=rg(z), li=clamp(.46+(r1-rg(z+vec2(.09,-.05)))*2.6-hx/e*.07,0.,1.);
    vec3 rock=mix(P[1]*.6,mix(P[2],P[3],.3),li); float sn=smoothstep(-.1,.12,.2-d*1.05+(r1-.42)*.42+li*.09-.05); vec3 snow=mix(mix(P[2],P[1],.32),vec3(1.),smoothstep(.12,.62,li)); vec3 m=mix(rock,snow,sn); m=mix(m,mix(P[3],P[2],.3),.5*smoothstep(.1,.5,d)); col=mix(col,m,smoothstep(-.0015,.0015,d)); }
  float h2=hz+.055+.05*sin(q.x*2.1+.5)+.045*fbm(vec2(q.x*3.,9.)); col=mix(col,mix(P[0],P[2],.42),smoothstep(.002,-.002,q.y-h2)*.93);
  for(int l=0;l<2;l++){ float sc=l==0?44.:25., xx=q.x*sc+float(l)*7.3, id=floor(xx), f=fract(xx)-.5, side=smoothstep(.3,1.05,abs(q.x-.92)), hh=(l==0?.05:.05+.16*side)*(.6+.75*h21(vec2(id,float(l)+2.))), bs=hz-.004, y=(q.y-bs)/hh; float wd=.47*(1.-y)*(.62+.38*fract(-y*5.5+h21(vec2(id,5.)))); float m=step(abs(f),wd)*step(0.,y)*step(y,1.); col=mix(col,mix(P[0]*(l==0?.95:.55),P[2],l==0?.16:.02)*(.8+.45*(f+.5)),m); }
  return col; }
vec3 scene(vec2 p,vec2 a,float t){
  float hz=.4; vec2 q=vec2(p.x*a.x,p.y); if(p.y>hz) return land(q,t); float y=hz-p.y, r=(noise(vec2(q.x*7.,y*70.-t*.5))-.5)*.022*smoothstep(0.,.4,y)+(noise(vec2(q.x*26.,y*190.+t*.7))-.5)*.006;
  vec3 c=land(vec2(q.x+r,hz+y*1.02+r*.6),t); c=mix(c*.9,mix(P[1],P[2],.45),.16+.3*smoothstep(.1,.42,y)); c+=P[3]*.13*smoothstep(.0045,.0,abs(y-.006)); return c;
}`,
  cite: `
vec4 tower(vec2 q,float l,float t){
  float sc=l<.5?17.:l<1.5?10.5:6.8, x=q.x*sc+l*13.7, id=floor(x), f=fract(x), k=h21(vec2(id,l+1.)), k2=h21(vec2(id,l+9.)); float mid=exp(-pow((q.x-1.05)*1.25,2.)); float h=(l<.5?.1+.33*k*k:l<1.5?.07+.36*k*k*k:.03+.19*k)*(.5+.85*mid), w=.42+.07*k2; if(k2>.86) h*=.45;
  float top=h; if(k>.8&&l>.5) top=h+.07*smoothstep(.055,.0,abs(f-.5))*1.; float in1=step(abs(f-.5),abs(q.y)<h?w:.03)*step(q.y,top); if(in1<.5) return vec4(0.);
  vec2 g=vec2((f-.5+w)/(2.*w)*floor(4.+5.*k2),q.y*(l<.5?95.:72.)); vec2 gi=floor(g), gf=fract(g); float on=h21(gi+id*7.+l*31.), tw=step(.42+.25*l*.4,on); float win=step(.2,gf.x)*step(gf.x,.8)*step(.3,gf.y)*step(gf.y,.78)*step(q.y,h-.008); tw*=.7+.3*sin(t*.25+on*60.);
  vec3 body=mix(mix(P[1],P[2],.35),P[0],clamp(l*.42+.12,0.,1.)); body*=.75+.5*smoothstep(h*.2,h,q.y)*(1.-l*.25); vec3 lt=mix(P[3],P[4],step(.72,h21(gi+3.)));  vec3 c=body+lt*win*tw*(.34+.22*l); if(q.y>h) c=P[0]*.7+vec3(1.,.25,.2)*step(top-.004,q.y)*(.5+.5*sin(t*1.6+id));
  return vec4(c,1.); }
vec3 city(vec2 q,float t){
  vec3 col=mix(mix(P[3],P[2],.45),P[1],smoothstep(.0,.36,q.y)); col=mix(col,P[0],smoothstep(.26,.74,q.y)); float c=fbm(vec2(q.x*1.7+t*.005,q.y*7.)); col=mix(col,mix(P[2],P[3],.4),smoothstep(.5,.78,c)*.42*smoothstep(.6,.1,q.y)); vec2 g=q*70.,id=floor(g); float k=h21(id); col+=smoothstep(.09,0.,length(fract(g)-.5))*step(.965,k)*.55*smoothstep(.3,.6,q.y);
  for(int i=0;i<3;i++){ vec4 b=tower(q,float(i),t); col=mix(col,i==0?mix(b.rgb,mix(P[2],P[1],.5),.42):i==1?mix(b.rgb,P[1],.14):b.rgb,b.a); } return col; }
vec3 scene(vec2 p,vec2 a,float t){
  float hz=.27; vec2 q=vec2(p.x*a.x,p.y-hz); if(q.y>=0.) return city(q,t); float y=-q.y; float r=(noise(vec2(q.x*9.,y*85.-t*.7))-.5)*.035*smoothstep(0.,.1,y)+(noise(vec2(q.x*30.,y*230.+t))-.5)*.008;
  vec3 c=vec3(0.); for(int i=0;i<3;i++) c+=city(vec2(q.x+r+(float(i)-1.)*.003,y*(1.25+.3*float(i))+.002),t)/3.; c=mix(c*.72,P[0]*.8,.2+.42*smoothstep(0.,.27,y)); c+=P[3]*.14*smoothstep(.72,.86,noise(vec2(q.x*26.,y*150.-t*.9)))*(1.-y*3.); c=mix(c,P[0]*.35,smoothstep(.005,.003,y)); return c;
}`,
  // Image ou vidéo personnelle, recadrée pour remplir l'écran
  image: `
vec3 scene(vec2 p,vec2 a,float t){ float ia=uImgSize.x/max(uImgSize.y,1.); vec2 s=ia>a.x?vec2(a.x/ia,1.):vec2(1.,ia/a.x); vec2 u=(p-.5)*s+.5; return texture(uImg,vec2(u.x,1.-u.y)).rgb; }`
};
export const source = (id) => COMMON + (SHADERS[id] || SHADERS.soie) + MAIN;
export const VERT = `#version 300 es
in vec2 aP; out vec2 vUv; void main(){ vUv=aP*.5+.5; gl_Position=vec4(aP,0.,1.); }`;
