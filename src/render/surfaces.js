// Поверхности: дорога, фасады, простые тела, вывески, кузов, небо. Каждая знает про дождь, фары и отражения.
import * as T3 from 'three';
import { material } from './gpu.js';

const PLAIN = `in vec3 position;in vec4 normal,color,look;out vec3 vP,vN;out vec4 vC,vL;void main(){vP=(modelMatrix*vec4(position,1.)).xyz;vN=mat3(modelMatrix)*normal.xyz;vC=color;vL=look;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
/** Свет на простом теле: небо или город вокруг, фонари с карты, фары, солнце */
const LIT = `
vec3 around(vec3 p,vec3 n,float ao){vec3 a=mix(uGnd,mix(uHor,uZen,.55),n.y*.5+.5)*ao;
#ifdef CITY
vec3 L=lamps(p.xz+n.xz*1.6);a+=L*(.55+.45*max(n.y,0.))*mix(1.,.34,smoothstep(5.,15.,p.y))*ao;
#endif
return a;}
vec3 lit(vec3 alb,vec3 n,vec3 p,float r,float mt,float ao){vec3 v=normalize(cameraPosition-p);vec3 dif=around(p,n,ao)+beams(p,n,.1);vec3 sp=vec3(0.);
#ifdef SUN
float s=max(dot(n,uSunD),0.);if(s>0.){s*=sunVis(p,n);dif+=uSunC*s;sp+=uSunC*s*ggx(n,v,uSunD,max(r,.12))*mix(vec3(.04),alb,mt);}
#endif
float f=.04+.96*pow(1.-sat(dot(n,v)),5.);vec3 e=vec3(0.);
if(uPass==0){float g=1.-r;vec3 R=reflect(-v,n);e=textureLod(tEnv,R,r*6.).rgb*uEnvK*mix(vec3(f*g*g),alb*1.1,mt)*ao;}
return alb*(1.-mt*.85)*dif+sp+e;}
`;

export const prop = () => material({ name: 'prop', vertex: PLAIN, fragment: `in vec3 vP,vN;in vec4 vC,vL;${LIT}void main(){if(uPass==3){frag=vec4(0.);return;}if(uPass==1&&vP.y<.02)discard;vec3 n=normalize(vN),a=lin(vC.rgb);float r=vL.x,w=uWet*vL.w*sat(n.y*.7+.5);a*=mix(1.,.55,w*(1.-vL.y));r=mix(r,r*.42,w);a*=.82+.36*fine(vP.xz*.21+vP.y*.17);vec3 c=lit(a,n,vP,r,vL.y,1.);c+=a*vL.z*40.;frag=vec4(fogged(c,vP),1.);}` });

/** Памятники: подсвечены снизу прожекторами. vL.z: сила подсветки, vL.w: 1 тёплая, 0 холодная */
export const monument = () => material({ name: 'monument', vertex: PLAIN, fragment: `in vec3 vP,vN;in vec4 vC,vL;${LIT}void main(){if(uPass==1&&vP.y<.02)discard;vec3 n=normalize(vN),a=lin(vC.rgb);a*=.76+.48*fine(vP.xz*.09+vP.y*.11);float far=length(cameraPosition-vP);a*=1.-.22*smoothstep(90.,20.,far)*fine(vP.xz*.7+vP.yy*vec2(.9,.4));
float k=max(dot(n,vec3(-.62,-.4,-.67)),0.)+.75*max(dot(n,vec3(.82,-.36,.44)),0.)+.6*max(dot(n,vec3(-.1,-.4,.91)),0.)+.4*max(dot(n,vec3(.6,-.3,-.74)),0.)+.13+.1*n.y;k*=.62+.76*nz(vec2(vP.x+vP.z,vP.x-vP.z)*.013+vP.y*.004);vec3 w=mix(vec3(.7,.86,1.12),vec3(1.,.8,.56),vL.w);
/* грань, метры вдоль стены и вверх; чего не видно, то гаснет по размеру точки */
vec3 fn=cross(dFdx(vP),dFdy(vP));fn/=max(length(fn),1e-9);float side=smoothstep(.45,.25,abs(fn.y));vec2 wl=vec2(dot(vP.xz,normalize(vec2(-fn.z,fn.x)+1e-5)),vP.y);float fw=max(max(fwidth(wl.y),fwidth(wl.x)),1e-3),brick=step(.7,vL.x)*step(a.b*2.2,a.r);
/* прожекторы у стены: конусы света снизу вверх, выше свет редеет */
if(vL.z>0.&&side>0.){float y=max(vP.y,0.),h=(fract(wl.x/6.4)-.5)*6.4,o=.7+y*.2;k*=mix(1.,(.62+1.15*exp(-h*h/(o*o))*exp(-y*.045))*(.86+.3*exp(-y*.12)),side*smoothstep(1.6,.4,fw));}
/* потёки и копоть */
a*=1.-side*.3*smoothstep(.5,.8,nz(vec2(wl.x*.09,wl.y*.012)))*smoothstep(.9,.2,fw);
/* кладка: видна вблизи, вдали сливается */
if(side>0.&&vL.x>.45){vec2 sz=mix(vec2(1.5,.62),vec2(.52,.17),brick);for(int i=0;i<2;i++){vec2 q=wl/sz;q.x+=.5*mod(floor(q.y),2.);vec2 e=(.5-abs(fract(q)-.5))*sz;float g=.018*(1.+float(i)),j=1.-smoothstep(g,g+max(fw,.012),min(e.x,e.y)),s=side*smoothstep(.5,.16,fw/sz.y);a*=1.+s*(mix(.16,.4,brick)*(h12(floor(q))-.5)-.36*j)*(i==0?1.:.6);if(brick<.5)break;sz=vec2(3.4,1.36);}}float r=mix(vL.x,vL.x*.6,uWet*sat(n.y));vec3 c=lit(a,n,vP,r,vL.y,1.);float f=vL.z*2.;c+=a*w*f*(k+vL.y*k*k*1.6);frag=vec4(fogged(c,vP),1.);}` });

/** Река: тёмная вода берёт то же отражение, что и дорога, только рябью */
export const water = road => material({ name: 'water', uniforms: { tRefl: road.uniforms.tRefl, uReflM: road.uniforms.uReflM }, vertex: `in vec3 position;out vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`, fragment: `uniform sampler2D tRefl;uniform mat4 uReflM;in vec3 vP;void main(){vec3 V=cameraPosition-vP;float far=length(V);V/=far;vec2 p=vP.xz;float t=cameraPosition.y/max(cameraPosition.y-vP.y,.1);vec4 q=uReflM*vec4(mix(cameraPosition,vP,t),1.);vec2 uv=q.xy/q.w;
vec2 w=vec2(nz(p*.021+uT*vec2(.006,.003))-nz(p*.026-uT*vec2(.004,.007)),nz(p*.019+uT*vec2(-.005,.006)+.4)-nz(p*.03+uT*vec2(.006,-.003)))+.35*(vec2(fine(p*.09+uT*.012),fine(p*.09-uT*.013+.5))-.5);float calm=1./(1.+far*.02);uv+=w*vec2(.05,.16)*(.35+calm);
vec3 s=vec3(0.);float j=dith(gl_FragCoord.xy)-.5,ws=0.;for(int i=0;i<TAPS;i++){float k=(float(i)+j-float(TAPS-1)*.5)/(float(TAPS)*.5),g=exp(-k*k*2.2);s+=min(textureLod(tRefl,clamp(uv+vec2(w.x*k*.03,k*.075),.002,.998),1.6).rgb,vec3(24.))*g;ws+=g;}s/=ws;
float F=.03+.97*pow(1.-sat(V.y+w.y*.12),5.);vec3 c=vec3(.0035,.006,.0085)+lamps(p)*.012;c=mix(c,s,sat(F*1.15+.06)*uReflK);frag=vec4(fogged(c,vP),1.);}` });

export const facade = () => material({ name: 'facade', vertex: `in vec3 position,normal;in vec4 cell,seed;in vec2 metres;out vec3 vP,vN;out vec2 vG,vF;flat out vec4 vS,vK;void main(){vP=position;vN=normal;vG=cell.xy;vK=vec4(cell.zw,metres.y,metres.x);vF=vec2(0.);vS=seed;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
  fragment: `in vec3 vP,vN;in vec2 vG;flat in vec4 vS,vK;${LIT}
/* vG: номер окна по стене и этажу, vK.xy: размер клетки в метрах, vK.z: 1 витрина, vK.w: сколько света; vS: зерно дома, vS.w: вид стены */
void main(){if(uPass==1&&vP.y<.02)discard;vec3 n=normalize(vN),v=normalize(cameraPosition-vP);float far=length(cameraPosition-vP);bool shop=vK.z>.5;float kind=vS.w;vec2 id=floor(vG),q=fract(vG),cs=vK.xy,m=q*cs;float hh=h12(id+vS.xy*91.),h=h12(id*1.7+vS.yz*37.);
vec2 fp=vec2(vG.x*cs.x,vP.y);vec3 wall;float r=.88,rel=0.,trim=0.;
if(kind<.5)wall=mix(vec3(.2,.085,.06),vec3(.26,.15,.1),vS.x);else if(kind<1.5)wall=mix(mix(vec3(.42,.33,.2),vec3(.36,.24,.2),step(.33,vS.x)),vec3(.22,.3,.33),step(.66,vS.x));else if(kind<2.5)wall=vec3(.23,.225,.215)*(.8+.4*vS.x);else if(kind<3.5)wall=vec3(.03,.036,.045);else wall=vec3(.05,.052,.06);
wall*=(.68+.6*nz(fp*.021+vS.xy))*(.86+.28*fine(fp*.09));wall*=1.-.4*smoothstep(.45,.75,nz(vec2(fp.x*.13+vS.x*9.,fp.y*.011)));
/* проём окна у каждого вида свой */
vec2 a,b;if(shop){a=vec2(.05,.09);b=vec2(.95,.8);}else if(kind<.5){a=vec2(.24,.2);b=vec2(.76,.82);}else if(kind<1.5){a=vec2(.27,.16);b=vec2(.73,.84);}else if(kind<2.5){a=vec2(.14,.27);b=vec2(.86,.8);}else if(kind<3.5){a=vec2(.02,.03);b=vec2(.98,.97);}else{a=vec2(.1,.12);b=vec2(.9,.9);}
vec2 e2=min(q-a,b-q)*cs;float in_=min(e2.x,e2.y),px=max(far*.0012,.004);float win=smoothstep(-px,px,in_);
if(kind<.5&&!shop){vec2 bq=vec2(fp.x/.26+.5*mod(floor(fp.y/.078),2.),fp.y/.078),bf=abs(fract(bq)-.5);float jn=max(smoothstep(.42,.49,bf.x),smoothstep(.3,.46,bf.y)),near=smoothstep(34.,10.,far);wall*=1.+near*(.45*(h12(floor(bq))-.5)-.4*jn);rel-=jn*.006*near;}
if(kind>1.5&&kind<2.5){float s=max(smoothstep(.47,.49,abs(q.x-.5)),smoothstep(.47,.488,abs(q.y-.5)));wall*=1.-.55*s;rel-=s*.012;}
if(kind<1.5&&!shop){float fr=smoothstep(.17,.15,-in_)*step(in_,0.),top=step(b.y,q.y)*step(q.y,b.y+.09)*step(a.x-.07,q.x)*step(q.x,b.x+.07),sill=step(a.y-.05,q.y)*step(q.y,a.y)*step(a.x-.06,q.x)*step(q.x,b.x+.06);trim=max(kind>.5?fr:0.,max(top,sill));wall=mix(wall,kind>.5?vec3(.5,.47,.42):vec3(.3,.27,.23),trim);rel+=trim*.05;}
float jam=smoothstep(.0,.12,in_);rel-=win*.07*(1.-jam);
vec3 nn=far<60.?bump(n,vP,rel):n,c;
/* рама и переплёт */
float bars=min(abs(q.x-(shop?.5:.5))*cs.x,shop?1.:abs(q.y-mix(a.y,b.y,.68))*cs.y),fw=shop?.045:kind>2.5?.03:.05,fr=max(smoothstep(fw+px,fw-px,in_),kind>2.5&&!shop?0.:smoothstep(.028+px,.028-px,bars))*win;
float on=shop?step(.1,hh):step(1.-(.3+.34*vS.y),hh);if(kind>2.5&&kind<3.5)on=step(.5,h12(vec2(floor(id.x/3.),id.y)+vS.xy*17.))*step(.12,hh);on*=vK.w;vec3 em=vec3(0.);
if(win>.01){
vec3 t=normalize(cross(vec3(0.,1.,0.),n)),d=-v;vec3 dl=vec3(dot(d,t),d.y,max(-dot(d,n),1e-3));dl.xy+=step(abs(dl.xy),vec2(1e-5))*2e-5;float deep=shop?4.5:3.4;vec3 o=vec3(m,0.),bx=vec3(cs,deep);vec3 tt=(step(0.,dl)*bx-o)/dl;float tm=min(min(tt.x,tt.y),tt.z);vec3 k=(o+dl*tm)/bx;
vec3 warm=mix(vec3(1.,.55,.24),mix(vec3(1.,.8,.56),vec3(.62,.82,1.),step(.8,h)),step(.42,h));vec3 room;
if(tm==tt.z){room=vec3(.6,.55,.48);float pic=step(.28,k.x)*step(k.x,.62)*step(.45,k.y)*step(k.y,.74)*step(.5,h12(id+3.));room=mix(room,vec3(.3,.12,.08)+.5*vec3(h,hh,1.-h),pic);room*=1.-.65*step(k.y,.34)*step(.2+.3*h,k.x)*step(k.x,.62+.3*h);
}
else if(tm==tt.y)room=k.y>.5?vec3(.7)+4.*step(abs(fract(k.x*3.)-.5),.1)*step(abs(fract(k.z*2.)-.5),.3):vec3(.2,.14,.1)*(.7+.5*step(.5,fract((floor(k.x*7.)+floor(k.z*6.))*.5)));else room=vec3(.5,.44,.38);
if(shop){/* лавка с полками, кафе с лампами, ателье с манекенами */float ty=h12(vec2(floor(id.x*.5),1.)+vS.yz*53.),pal=h12(vS.xy*31.+floor(id.x*.5));ty=ty<.34?ty*1.4:.5+(ty-.34)*.757;bool back=tm==tt.z;if(tm!=tt.y){vec2 w=back?vec2(k.x*cs.x,k.y*cs.y):vec2(k.z*deep,k.y*cs.y);if(ty<.5){float sh=w.y/(.5+.3*pal),ro=floor(sh),fy=fract(sh),bw=(.05+.22*pal)*(.7+.9*h12(vec2(ro,id.x+7.))),it=h12(vec2(floor(w.x/bw),ro)+id*5.);float hgt=.35+.45*h12(vec2(floor(w.x/bw),ro+3.)+id);vec3 good=pal<.35?mix(vec3(.5,.3,.14),vec3(.3,.09,.05),it):pal<.7?mix(vec3(.62,.6,.55),.36+.34*cos(6.28*(it*.5+pal+vec3(0.,.3,.62))),.35+.3*step(.7,it)):mix(vec3(.08,.2,.12),vec3(.5,.4,.12),it*it);room=mix(vec3(.085,.06,.045),good*(.6+.6*fy),step(.09,fy)*step(fy,hgt)*step(.12,fract(w.x/bw))*step(w.y,3.));room+=vec3(.5,.36,.2)*smoothstep(.12,0.,abs(fy-.93))*step(w.y,3.1);}else if(ty<.8){room=mix(vec3(.24,.1,.07),vec3(.09,.16,.15),step(.65,ty))*(.65+.5*nz(w*.13));room*=.7+.5*step(w.y,1.1);room+=vec3(1.,.62,.3)*.5*smoothstep(.5,.0,abs(fract(w.x/1.5)-.5)*1.5)*smoothstep(1.4,2.6,w.y);}else room=vec3(.62,.58,.54)*(.8+.3*step(.5,fract(w.x/1.2)));}
/* фигуры и лампы стоят ближе задней стены */
float zp=1.5+h;vec2 f1=(o+dl*(zp/dl.z)).xy;if(zp/dl.z<tm&&f1.x>0.&&f1.x<cs.x){float n1=floor(f1.x/1.15),x1=f1.x-(n1+.5)*1.15-(h12(vec2(n1,id.x))-.5)*.5,on1=step(.45,h12(vec2(n1,id.x+4.)));float hd=length(vec2(x1,f1.y-1.62)*vec2(1.,.85))-.11,bd=max(abs(x1)-.21*smoothstep(1.6,1.36,f1.y)-.03*step(f1.y,.9),f1.y-1.5);if(ty>.5&&on1>.5&&min(hd,bd)<0.)room=ty>.8?mix(vec3(.75,.72,.68),.25+.3*cos(6.28*(h12(vec2(n1,2.))+vec3(0.,.3,.6))),step(f1.y,1.45)*step(.5,f1.y)):vec3(.05,.035,.03);if(ty>.5&&ty<.8){float lx=abs(fract(f1.x/1.5)-.5)*1.5;if(length(vec2(lx,f1.y-2.45))<.13)room=vec3(6.,3.6,1.8);if(lx<.012&&f1.y>2.5)room=vec3(.02);}}}
room*=exp(-k.z*.8)*(.4+.8*k.y);float cur=(shop?0.:1.)*step(.42,h12(id+9.));float cl=cur*max(step(1.-h12(id+5.)*.85,q.y),step(abs(q.x-.5),.5)*step(.5-.22*h12(id+15.),abs(q.x-.5)*1.25));room=mix(room,vec3(.8,.72,.6)*(.6+.18*sin(q.x*cs.x*42.)),cl*.8);
em=room*warm*on*(shop?1.7:1.15)*(.5+.9*h);if(kind>2.5&&!shop)em*=.75;
/* само стекло: отражает улицу и мокрое */
float f=.05+.95*pow(1.-sat(dot(n,v)),5.);vec3 g=vec3(0.);if(uPass==0){vec3 R=reflect(-v,normalize(n+vec3(h-.5,hh-.5,h12(id)-.5)*.02));g=textureLod(tEnv,R,1.2).rgb*f*uEnvK+mix(uHor,uZen,sat(R.y))*f*.5;}else g=uHor*f;
em=mix(em*(1.-f)+g+vec3(.004,.006,.009),vec3(0.),fr);}
r=mix(r,.45,uWet*.5);vec3 alb=mix(wall,wall*.35+.02,fr*step(kind,2.5)+fr*step(2.5,kind)*.5);alb*=1.-uWet*.28;float ao=mix(.55,1.,sat(vP.y*.4))*(1.-win*(1.-jam)*.35);
c=lit(alb,nn,vP,r,0.,ao)*(1.-win*(1.-fr))+em*win;
/* линии света на тёмных домах */
if(kind>3.5&&!shop){float ln=smoothstep(.05+px,.05-px,abs(q.x)*cs.x)*step(.62,h12(vec2(id.x,3.)+vS.xy));c+=mix(vec3(.1,.75,1.),vec3(1.,.16,.5),step(.5,vS.z))*ln*2.6*vK.w;}
/* подсветка высоток: vK.z меньше нуля */
if(vK.z<0.){float u=fp.x/(cs.x*4.),pl=.55+.45*cos(u*6.283);c+=alb*vec3(1.,.74,.46)*-vK.z*(.4+.9*pl)*(1.-win*(1.-fr))*(.35+1.1*trim+.65);}
frag=vec4(fogged(c,vP),1.);}` });

export const sign = atlas => material({ name: 'sign', uniforms: { tSign: { value: atlas } }, side: T3.DoubleSide, vertex: `in vec3 position,normal;in vec4 glow;in vec2 uv;out vec3 vP;out vec2 vU;out vec4 vG;out vec3 vN;void main(){vP=position;vN=normal;vU=uv;vG=glow;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
  fragment: `uniform sampler2D tSign;in vec3 vP,vN;in vec2 vU;in vec4 vG;void main(){if(uPass==1&&vP.y<.02)discard;vec2 u=vU;if(vG.z>.5)u.x=vG.x+fract((u.x-vG.x)/vG.y+uT*.045)*vG.y;vec3 t=lin(textureGrad(tSign,u,dFdx(vU),dFdy(vU)).rgb);if(!gl_FrontFacing)t=vec3(0.);float k=max(t.r,max(t.g,t.b));float fl=1.;if(vG.z<-.5)fl=.55+.45*step(.12,h12(vec2(floor(uT*17.),3.)))*step(.3,fract(uT*.31));vec3 c=t*(1.+k*k*3.2)*vG.w*fl*1.5+.006;
#ifdef SUN
/* днём щит не светится сам: его видно, потому что на него светит */
c=(t*.85+.02)*(mix(uHor,uZen,.4)*.9+uSunC*max(dot(normalize(vN),uSunD),0.)*sunVis(vP,normalize(vN)));
#endif
frag=vec4(fogged(c,vP),1.);}` });

export const road = () => material({ name: 'road', uniforms: { tRefl: { value: null }, uReflM: { value: new T3.Matrix4() }, uHalf: { value: 8 }, uLen: { value: 2489 } }, vertex: `in vec3 position;in vec2 lane;uniform mat4 uReflM;out vec3 vP;out vec2 vL;out vec4 vR;void main(){vP=position;vL=lane;vR=uReflM*vec4(position,1.);gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
  fragment: `uniform sampler2D tRefl;uniform float uHalf,uLen;in vec3 vP;in vec2 vL;in vec4 vR;
/* круги от капель: в каждой клетке капля за каплей, каждая в своём месте */
vec2 rings(vec2 p,float far){vec2 s=vec2(0.);if(uRain<.01||far>32.)return s;for(int k=0;k<RINGS;k++){float z=2.9+float(k)*1.7;vec2 q=p*z+float(k)*17.3,i=floor(q);float u=uT*(1.3+.25*float(k))+h12(i+float(k)*7.)*9.,f=fract(u),j=floor(u);if(h12(i+j*3.1)>uRain)continue;vec2 o=h22(i+j*1.7)*.5+.25,d=fract(q)-o;float l=length(d),w=l-f*.3;s+=d/(l+1e-3)*sin(w*70.)*exp(-w*w*620.)*(1.-f)*(1.-f)*smoothstep(.42,.3,l);}return s*.2*smoothstep(20.,4.,far);}
void main(){vec3 n=vec3(0.,1.,0.),V=cameraPosition-vP;float far=length(V);V/=far;float a=abs(vL.x),s=vL.y;vec2 p=vP.xz;
float pt=nz(vec2(vL.x*.021,s*.0061)),big=nz(p*.0083),g1=fine(p*.55),g2=fine(p*1.9),gr=mix(.5,g1*.55+g2*.45,smoothstep(55.,8.,far));
vec3 c=vec3(.068,.067,.07)*(.6+.8*pt)*(.55+.9*gr);
float pch=smoothstep(.6,.612,nz(vec2(floor(vL.x/3.3)*.37+.1,s*.0043)));c=mix(c,vec3(.028)*(.7+.6*gr),pch*step(a,uHalf));
float cr=abs(nz(p*.031+fine(p*.02)*.03)-.5);c*=.5+.5*smoothstep(0.,.006,cr+far*.00008);
float tr=exp(-pow((abs(a-2.)-.8)/.42,2.))*.5+exp(-pow((abs(a-5.6)-.8)/.42,2.))*.4;c*=1.-.3*tr;float r=.92-.14*tr;
/* разметка: стёрта колёсами, на поворотах её меньше */
float ew=fwidth(vL.x)*.7+.004,wr=smoothstep(.2,.5,nz(p*.12)*.6+g1*.5);
float edge=smoothstep(.075+ew,.075-ew,abs(a-(uHalf-.55))),mid=smoothstep(.06+ew,.06-ew,abs(a-.17)),dash=smoothstep(.07+ew,.07-ew,abs(a-uHalf*.5))*step(fract(s/12.),.36);
float zs=mod(s-140.,uLen/7.),zeb=step(abs(zs-20.),2.)*step(fract(vL.x/1.2),.5)*step(a,uHalf-.9),stp=step(abs(zs-15.6),.22)*step(a,uHalf-.6);
float cob=0.,hb=0.;
#ifdef CITY
/* брусчатка на Красной площади: камень к камню, вдали сливается в тон */
{float ss=s>uLen*.5?s-uLen:s;cob=smoothstep(-104.,-102.,ss)*smoothstep(252.,250.,ss);if(cob>0.){vec2 q=vec2(vL.x/.21,s/.34);q.y+=.5*mod(floor(q.x),2.);vec2 i=floor(q),e=abs(fract(q)-.5),fq=fwidth(vec2(vL.x/.21,s/.34));float near=smoothstep(.75,.2,max(fq.x,fq.y)),hs=h12(i),jn=max(smoothstep(.36,.48,e.x),smoothstep(.4,.48,e.y));vec3 st=vec3(.105,.098,.096)*(.62+.7*mix(.5,hs,near))*(.8+.45*pt);st=mix(st,st*vec3(1.12,.95,.88),step(.7,hs)*near);c=mix(c,st*(1.-.72*jn*near),cob);hb=(1.-jn)*near*cob;r=mix(r,.7,cob);}}
#endif
float ln=max(max(edge,dash),max(mid,max(zeb,stp)));ln*=1.-step(abs(zs-20.),2.4)*(1.-step(.01,max(zeb,0.)))*step(a,uHalf-.8);
#ifdef SUN
{float one=smoothstep(.075+ew,.075-ew,a)*max(step(fract(s/9.),.62),step(.5,sin(s*.013)));ln=max(edge*.9,one);}
#endif
/* решётка старта и клетчатая черта */
float st=s>uLen*.5?s-uLen:s;if(st>-90.&&st<3.){ln*=step(.5,abs(st)-1.2);float ck=step(abs(st),1.2)*step(a,uHalf-.5)*step(.5,fract((floor(vL.x/.6)+floor(st/.6))*.5));float sl=fract((-st-6.5)/7.5),box=step(5.8,-st)*step(-st,66.)*step(abs(a-uHalf*.42),1.35)*max(step(sl,.035),step(1.27,abs(a-uHalf*.42))*step(sl,.4));ln=max(ln*step(abs(a-uHalf*.42)*0.+7.,-st-60.)+edge,max(ck,box));wr=max(wr,.75);}
ln*=wr;
#ifdef SUN
c*=3.;c=mix(c,vec3(.2,.16,.105)*(.6+.7*g1),smoothstep(uHalf-1.1,uHalf+.1,a+(g1-.5)*1.1)*.8);
#endif
c=mix(c,vec3(.36,.355,.33),sat(ln)*.85);r=mix(r,.55,ln);
#ifdef SUN
/* листья: больше у края и под деревьями, колёса сметают их с колеи */
float lay=0.;for(int k=0;k<2;k++){vec2 q=p*(3.5+float(k)*1.6)+float(k)*9.7,i=floor(q);float hh=h12(i+3.);vec2 d=fract(q)-.5-(h22(i)-.5)*.5;float an=hh*39.,w=nz(p*.02+float(k)*.3);d=vec2(d.x*cos(an)+d.y*sin(an),-d.x*sin(an)+d.y*cos(an));float lf=smoothstep(.03,-.03,length(d*vec2(1.,2.1))-.2*(.7+.6*h12(i+8.)));lf*=step(h12(i+5.),(.05+.5*smoothstep(uHalf-2.6,uHalf,a)+.32*smoothstep(.5,.75,w))*(1.-.7*tr));vec3 lc=mix(mix(vec3(.5,.27,.03),vec3(.42,.1,.02),step(.7,h12(i+1.))),vec3(.2,.11,.04),step(.62,h12(i+2.)));c=mix(c,lc*(.7+.6*hh),lf*smoothstep(70.,25.,far));lay=max(lay,lf);}c=mix(c,vec3(.24,.14,.035),smoothstep(25.,70.,far)*(.03+.25*smoothstep(uHalf-2.6,uHalf,a)));
#endif
/* вода: плёнка везде, лужи в низких местах */
float low=nz(vec2(vL.x*.017+.2,s*.0052))*.55+big*.35+.1*tr+.1*smoothstep(uHalf-2.4,uHalf,a)+.05*(g1-.5),pud=smoothstep(.485,.56,low)*uWet;c*=1.-.42*uWet;
pud*=1.-.45*cob*(1.-hb);float grit=smoothstep(26.,5.,far);vec3 nn=bump(n,vP,(.0042*gr+.0016*g2)*(1.-pud)*grit+hb*.0024*(1.-pud*.7));vec2 rg=rings(p,far);float wv=nz(p*.09+uT*vec2(.021,.013))-nz(p*.11-uT*vec2(.017,.02));vec3 w=normalize(vec3(rg.x+wv*.012,1.,rg.y+wv*.012));nn=normalize(mix(nn,w,max(pud,.35*uWet)));
float ao;vec3 red;under(vP,ao,red);
#ifdef CITY
vec3 L=lamps(p);
#else
vec3 L=vec3(0.);
#endif
vec3 dif=(L+mix(uHor,uZen,.6)*.55)*ao+beams(vP,nn,.16)*ao+red*1.2;
#ifdef SUN
float sv=max(dot(nn,uSunD),0.);sv*=sunVis(vP,n);dif+=uSunC*sv;
#endif
vec3 col=c*dif;
if(uPass==0){
#ifdef CITY
/* мокрая дорога тянет каждый огонь в полосу к глазу: выборки идут вверх и вниз */
vec2 uv=vR.xy/vR.w;/* мелкое зерно не двигает отражение, а размывает его: иначе каждая точка берёт свой огонь и всё искрит */
vec2 t=nn.xz-n.xz;t*=1./(1.+length(t)*mix(9.,2.,pud));float calm=1./(1.+far*.05);vec3 rt=normalize(cross(V,n));vec3 fw=normalize(vec3(V.x,0.,V.z));uv+=vec2(dot(t,rt.xz)*.35,dot(t,fw.xz)*.55)*(.18+calm);
float rough=mix(.52,.05,pud),j=dith(gl_FragCoord.xy)-.5;vec3 sum=vec3(0.);float ws=0.;for(int i=0;i<TAPS;i++){float k=(float(i)+j-float(TAPS-1)*.5)/(float(TAPS)*.5),gg=exp(-k*k*2.4);vec2 q=uv+vec2(sin(k*19.)*.003,k*.17)*rough*(1.25-.45*calm);sum+=min(textureLod(tRefl,clamp(q,.002,.998),rough*5.2+.35).rgb,vec3(30.))*gg;ws+=gg;}sum/=ws;
float nv=sat(dot(normalize(mix(nn,n,.45)),V)),F=.02+.98*pow(1.-nv,5.);F=sat(F*1.5+.05*(1.-rough))*mix(.62,1.,pud)*uWet*uReflK;col=mix(col,sum,F*mix(1.,ao,.75));col+=red*.05*pud;
#else
float F=.04*pow(1.-sat(dot(nn,V)),4.);col+=mix(uHor,uZen,.4)*F+uSunC*sunVis(vP,n)*ggx(nn,V,uSunD,.55)*.05;
#endif
}
frag=vec4(fogged(col,vP),1.);}` });

/** Машины и мотоциклы. Место вершины сжато в int16, вес позы гонщика едет в четвёртом числе */
export const vehicle = () => material({ name: 'vehicle', uniforms: { uSpan: { value: 1 }, uPaint: { value: new T3.Vector3(.4, .02, .02) }, uPaint2: { value: new T3.Vector3(.8, .8, .78) }, uGlow: { value: new T3.Vector3(1, 1, 1) }, uPose: { value: new T3.Vector4() }, uSpin: { value: 0 }, uFlash: { value: 0 }, uMask: { value: .4 }, uSuit: { value: new T3.Vector3() }, uBlink: { value: new T3.Vector2() }, uCabin: { value: 0 }, uDent: { value: Array.from({ length: 4 }, () => new T3.Vector4(0, 0, 0, 0)) } },
  vertex: `in vec4 position,normal,color,look;uniform float uSpan;uniform vec4 uPose,uDent[4];out float vD;out vec3 vP,vO;centroid out vec3 vN;centroid out vec4 vC;centroid out vec4 vL;flat out int vK;void main(){vec3 p=position.xyz*uSpan,n=normal.xyz;float w=position.w;
/* вмятины: металл уходит внутрь и мнётся складками */
vD=0.;for(int i=0;i<4;i++){vec4 D=uDent[i];if(D.w<=0.)continue;vec3 v=p-D.xyz;v.y*=.75;float R=.42+D.w*1.7,k=exp(-dot(v,v)/(R*R));if(k<.02)continue;vec3 to=normalize(vec3(-D.x,-.12,-D.z));float f=sin(p.x*13.+p.y*21.+D.z*5.)*sin(p.z*17.-p.y*11.+D.x*7.);p+=to*D.w*k*(1.+.5*f);n=normalize(n+vec3(sin(p.y*19.+p.z*9.),cos(p.x*15.+p.z*13.),sin(p.x*17.-p.y*12.))*k*min(D.w*3.2,.55));vD=max(vD,k*min(1.,D.w*6.));}
/* гонщик: свешивается внутрь поворота, приникает к баку, голова смотрит в поворот */
if(uPose.w>0.){float k=w*w;p.x+=uPose.x*k;p.y-=(abs(uPose.x)*.32+uPose.y*.05)*k;p.z+=uPose.y*.07*k;float a=uPose.z*smoothstep(1.3,1.45,p.y)*k;vec2 c=vec2(uPose.x*k,.31);vec2 q=p.xz-c;p.xz=c+vec2(q.x*cos(a)+q.y*sin(a),-q.x*sin(a)+q.y*cos(a));n.xz=vec2(n.x*cos(a)+n.z*sin(a),-n.x*sin(a)+n.z*cos(a));}
vO=position.xyz*uSpan;vec4 q=modelMatrix*vec4(p,1.);vP=q.xyz;vN=mat3(modelMatrix)*n;vC=color;vL=vec4(look.xyz,normal.w);vK=int(look.w*255.+.5);gl_Position=projectionMatrix*viewMatrix*q;}`,
  fragment: `uniform vec3 uPaint,uPaint2,uGlow,uSuit;uniform float uSpin,uFlash,uMask;uniform vec2 uBlink;uniform float uCabin;in float vD;in vec3 vP,vO;centroid in vec3 vN;centroid in vec4 vC,vL;flat in int vK;
void main(){if(uPass==3){frag=vec4(0.);return;}if(uPass==1&&vP.y<.02)discard;vec3 n=normalize(vN),V=cameraPosition-vP;float far=length(V);V/=far;if(dot(n,V)<0.)n=normalize(n-V*dot(n,V)*1.02);float ao=vC.a*mix(vC.a,1.,vL.y*.7),r=vL.x,mt=vL.y,coat=vL.z;vec3 a=lin(vC.rgb);if(vK==4)a=uPaint;else if(vK==6)a=uPaint2;else if(vK==8){float x=abs(vO.x),e=max(far*.0011,.001);a=mix(uPaint2,uPaint,smoothstep(-e,e,.034-x)+smoothstep(-e,e,.0045-abs(x-.05)));}else if(vK==7){/* костюм: цветные плечи и бока, светлая полоса по спине, кант и швы */float x=abs(vO.x),y=vO.y-uSuit.y,e=max(far*.0011,.0012);
#define ON(v) smoothstep(-e,e,v)
float up=ON(y-.075-x*.22),sh=up*ON(x-.105-.3*(y-.1)),rib=up*ON(.012-abs(x-.105-.3*(y-.1))),flank=ON(x-.165+.25*abs(y+.12))*ON(.16-abs(y+.14)),mid=ON(.026+.05*smoothstep(-.1,.25,y)-x)*ON(y+.2);a=mix(a,uPaint,max(sh,flank));a=mix(a,uPaint2,max(rib,mid));float seam=ON(.003-abs(abs(y+.02)-.055))*(1.-max(max(sh,mid),rib));a*=1.-.5*seam;r=mix(r,.38,max(sh,rib));a*=.86+.3*fine(vO.xy*2.3+vO.z);}
if(vD>.02){/* содранная краска */float s=smoothstep(.62,.9,fine(vO.zy*vec2(.7,5.))+vD*.42)*smoothstep(.05,.4,vD);if(vK==4)a=mix(a,vec3(.2,.2,.21),s*.8);r=mix(r,.6,min(1.,vD*.8));coat*=1.-vD*.7;}
float dust=smoothstep(.55,.1,vO.y)*(1.-ao*.5)*(.4+.6*nz(vO.zy*.31+vO.x*.2))*(vK==4?.55:.25)*(1.-uWet*.6);a=mix(a,vec3(.1,.085,.07),dust);r=mix(r,.8,dust*.7);coat*=1.-dust*.6;a*=mix(.45,1.,ao);
vec3 cn=n;float bead=0.;
#if DETAIL>0
if(uWet>.3&&coat>.5&&far<14.&&uPass==0){/* капли на лаке: шарики на верху, дорожки на боках */vec3 w=abs(n);vec2 q=(w.y>w.x&&w.y>w.z?vO.xz:w.x>w.z?vO.zy:vO.xy)*46.;vec2 i=floor(q),o=h22(i)*.6+.2,d=fract(q)-o;float R=.1+.24*h12(i+3.),l=length(d);bead=smoothstep(R,R*.75,l)*step(.45,h12(i+9.))*smoothstep(14.,6.,far);vec3 up=w.y>w.x&&w.y>w.z?vec3(d.x,0.,d.y):w.x>w.z?vec3(0.,d.y,d.x):vec3(d.x,d.y,0.);cn=normalize(n+(vP-vP+up)*bead*2.4);}
#endif
vec3 L=vec3(0.),R=reflect(-V,cn),R2=reflect(-V,n);
#ifdef CITY
L=lamps(vP.xz);
#endif
/* рассеянный свет берём из самой размытой картинки вокруг машины */
vec3 am=uPass==1?mix(uGnd,mix(uHor,uZen,.5),n.y*.5+.5)+L*.6:textureLod(tEnv,n,5.).rgb*uEnvK*1.5+L*(.3+.7*max(n.y,0.));vec3 dif=am*ao+beams(vP,n,.12)*step(4.,length(vP-uHeadP[0].xyz));vec3 sp=vec3(0.);float low=smoothstep(-.05,-.55,R2.y)*smoothstep(1.,.2,vP.y);
#ifdef SUN
float s=max(dot(n,uSunD),0.);s*=sunVis(vP,n);dif+=uSunC*s;sp+=uSunC*s*(ggx(n,V,uSunD,max(r,.1))*mix(vec3(.04),a,mt)+coat*.05*ggx(cn,V,uSunD,.06));
#endif
float nv=sat(dot(n,V)),f=pow(1.-nv,5.);
#ifdef CITY
/* фонарь над головой бежит бликом по лаку */
vec3 hd=normalize(vec3(sin(vP.z*.11)*.4,1.,cos(vP.x*.09)*.4));sp+=L*(ggx(n,V,hd,max(r,.16))*mix(vec3(.05),a,mt)*.6);vec3 sd=normalize(vec3(cameraPosition.x-vP.x,2.2,cameraPosition.z-vP.z)+cross(V,vec3(0.,3.,0.)));sp+=L*ggx(n,V,sd,max(r,.2))*mix(vec3(.05),a,mt)*.3;
#endif
if(uPass==0){vec3 e=textureLod(tEnv,R2,clamp(r*6.5,0.,6.)).rgb*uEnvK;e*=mix(1.,.25,low);sp+=e*(mix(vec3(.04+.5*f*(1.-r)),a,mt)+(vK==4?a*.55*(.35+.65*nv):vec3(0.)))*ao;if(coat>.1){vec3 k=textureLod(tEnv,R,.25).rgb*uEnvK*mix(1.,.3,low);sp+=k*(.05+.95*f)*coat*mix(.5,1.,ao);}}else sp+=mix(uGnd,uHor,sat(R2.y+.4))*(.1+mt*.6);
vec3 c=a*(1.-mt)*(vK==4?.8:1.)*dif+sp;float ok=1.-smoothstep(.3,.6,vD);
if(vK==1)c+=ok*uGlow.x*vec3(1.,.96,.88)*(4.+22.*pow(nv,3.));else if(vK==3)c+=ok*uGlow.x*vec3(.8,.92,1.)*5.;else if(vK==2)c+=ok*vec3(1.,.03,.02)*(uGlow.y*(.35+.65*(.5+.5*sin(vO.x*210.)))+.02);
if(vK==5&&uCabin>0.){/* салон: свет с потолка, головы и плечи пассажиров, поручни */float side=step(.5,abs(n.x)),u=mix(vO.x,vO.z,side)/.78,i=floor(u),h=h12(vec2(i,sign(vO.x)*side*3.+7.)),y=vO.y-1.36-h*.16;vec2 q=vec2((fract(u)-.5-(h-.5)*.3)*.78,y);float man=step(.42,h)*max(smoothstep(.13,.1,length(q*vec2(1.15,.9))),smoothstep(.24,.2,abs(q.x)+max(0.,(q.y+.16))*.9)*step(q.y,-.1));float bar=smoothstep(.03,.015,abs(fract(vO.z/1.9)-.5)*1.9)*side;c+=vec3(1.,.83,.56)*uCabin*mix(.18,1.,smoothstep(1.,2.25,vO.y))*(1.-.86*man)*(1.-.5*bar)*(.75+.25*nv);}
if(vK>0&&vK<4)c+=vec3(1.,.4,.02)*7.*(vO.x>0.?uBlink.x:uBlink.y);c+=vec3(.5,.8,1.)*uFlash;frag=vec4(fogged(c,vP),uMask);}` });

/** Небо. Ночью тучи подсвечены городом и зарницей, над крышами ходят лучи прожекторов; днём облака затеняют сами себя */
export const sky = () => material({ name: 'sky', side: T3.BackSide, depthWrite: false, vertex: `in vec3 position;out vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`,
  fragment: `in vec3 vD;
float dens(vec2 w){float k=0.,am=.5;for(int i=0;i<4;i++){k+=nz(w)*am;w=w*2.07+.13;am*=.5;}return k;}
void main(){vec3 d=normalize(vD);if(uPass==1&&d.y<0.)d.y=-d.y;vec3 c=air(d);
#ifdef CITY
if(d.y>.0){vec2 q=d.xz/(d.y+.12),w=q*.062+uT*vec2(.0014,.0008);w+=.06*vec2(nz(w*1.4),nz(w*1.2+.4));float k=dens(w),up=dens(w+vec2(.02,.013)),deep=smoothstep(.36,.62,k),rim=sat((k-up)*5.+.5);
vec3 lo=mix(vec3(.088,.055,.046),vec3(.036,.043,.074),sat(d.y*2.2));c=mix(c,lo*(.16+1.3*deep)*(.45+1.1*rim),smoothstep(0.,.12,d.y)*.9);
/* луна за тучами: видна в просветах */float m=max(dot(d,normalize(vec3(-.52,.4,.6))),0.);c+=vec3(.16,.2,.29)*(pow(m,240.)*1.5+pow(m,18.)*.16)*(1.1-deep);
/* зарница внутри туч */float b=max(dot(normalize(d.xz+1e-4),uBolt.xz),0.);c+=vec3(.52,.6,1.)*uBolt.w*(.06+.5*pow(b,5.))*(.2+1.5*deep*rim)*exp(-d.y*1.4);
/* прожекторы */if(uPass!=2)for(int i=0;i<2;i++){float f=float(i),a=1.1+f*2.5;vec3 B=vec3(sin(a),0.,cos(a)),R=vec3(B.z,0.,-B.x);float z=dot(d,B);if(z<.25)continue;float x=dot(d,R)/z,y=d.y/z,g=(.32+.1*f)*sin(uT*(.17+.05*f)+f*2.),v=abs(x-g*y-.06*f)/(.012+y*.035);c+=vec3(.30,.36,.46)*.12*exp(-v*v)*exp(-y*2.1)*smoothstep(.01,.08,y)*(.75+.5*deep);}}
c+=vec3(.075,.05,.045)*exp(-max(d.y,0.)*9.);
#else
if(d.y>.005){vec2 q=d.xz/(d.y+.09),w=q*.066+uT*.0009;w+=.04*vec2(nz(w*1.7),nz(w*1.3+.5));float k=dens(w),s=dens(w+normalize(uSunD.xz)*.022),m=max(dot(d,uSunD),0.),cv=smoothstep(.45,.62,k),th=smoothstep(.5,.85,k);
/* насколько облако закрывает само себя от солнца */float lt=exp(-max(s-.44,0.)*7.)*(1.-.35*th);vec3 sh=mix(uHor,uZen,.6)*.72,cl=mix(sh,uHor*1.2+uSunC*(.15+.36*pow(m,5.)+.6*pow(m,40.)),lt);cl+=uSunC*.5*pow(m,14.)*cv*(1.-cv)*4.*.35;
float ci=nz(vec2(dot(q,vec2(.8,.6))*.012,dot(q,vec2(-.6,.8))*.07)+uT*.0003);c=mix(c,uHor*1.12+uSunC*.05,smoothstep(.5,.85,ci)*.3*smoothstep(.1,.35,d.y));c=mix(c,cl,cv*smoothstep(0.,.16,d.y)*.92);}
float m=dot(d,uSunD);if(uPass!=2)c+=uSunC*(smoothstep(.99985,.99993,m)*14.+.5*pow(max(m,0.),900.));
#endif
frag=vec4(c,1.);}` });

export const plate = map => material({ name: 'plate', uniforms: { tMap: { value: map } }, vertex: `in vec3 position,normal;in vec2 uv;out vec3 vP,vN;out vec2 vU;void main(){vP=(modelMatrix*vec4(position,1.)).xyz;vN=mat3(modelMatrix)*normal;vU=uv;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`, fragment: `uniform sampler2D tMap;in vec3 vP,vN;in vec2 vU;${LIT}void main(){vec3 c=lin(texture(tMap,vU,-1.).rgb);frag=vec4(fogged(lit(c,normalize(vN),vP,.5,0.,1.)+c*.05,vP),0.);}` });

/** Лесная земля: обочина из гравия, трава у дороги, дальше хвоя, мох и листья. lane.x: сколько метров до оси */
export const ground = () => material({ name: 'ground', uniforms: { uHalf: { value: 5.6 } }, vertex: `in vec3 position,normal;in vec2 lane;out vec3 vP,vN;out vec2 vL;void main(){vP=position;vN=normal;vL=lane;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
  fragment: `uniform float uHalf;in vec3 vP,vN;in vec2 vL;void main(){if(uPass==3){frag=vec4(0.);return;}vec3 n=normalize(vN);vec2 p=vP.xz;float far=length(cameraPosition-vP),a=abs(vL.x),g1=fine(p*.43),g2=fine(p*1.7),b=nz(p*.017),m=nz(p*.061),gr=mix(.5,g1*.5+g2*.5,smoothstep(60.,10.,far));
vec3 needles=mix(vec3(.105,.062,.032),vec3(.17,.1,.045),gr),moss=mix(vec3(.05,.075,.018),vec3(.12,.14,.035),gr),grass=mix(vec3(.09,.095,.025),vec3(.24,.19,.06),gr*.7+m*.5);
vec3 c=mix(needles,moss,smoothstep(.45,.62,b*.6+m*.4+(gr-.5)*.25));c=mix(grass,c,smoothstep(11.,19.,a+(m-.5)*9.));
float gv=smoothstep(uHalf+2.3,uHalf+1.3,a+(g1-.5)*1.6+(m-.5)*1.2);float pd=min(texture(tNoise,p*.31+g1*.004).a,texture(tNoise,p.yx*.53+.37).a+.12),peb=fine(p*.83+.4);vec3 stone=mix(vec3(.15,.128,.1),vec3(.33,.3,.26),smoothstep(.3,.7,peb))*(1.12-1.05*pd);stone=mix(vec3(.2,.175,.14)*(.6+.8*gr),stone,smoothstep(30.,8.,far));c=mix(c,stone,gv);
/* листопад на земле */
float lay=0.;for(int k=0;k<2;k++){vec2 q=p*(3.2+float(k)*1.7)+float(k)*7.3,i=floor(q);vec2 d=fract(q)-.5-(h22(i)-.5)*.5;float an=h12(i+3.)*39.;d=vec2(d.x*cos(an)+d.y*sin(an),-d.x*sin(an)+d.y*cos(an));float lf=smoothstep(.03,-.03,length(d*vec2(1.,1.9))-.24)*step(h12(i+5.),.2+.75*smoothstep(.35,.7,nz(p*.023+float(k)*.4)));vec3 lc=mix(mix(vec3(.55,.3,.03),vec3(.45,.1,.02),step(.68,h12(i+1.))),vec3(.22,.12,.045),step(.55,h12(i+2.)));c=mix(c,lc*(.65+.6*h12(i+9.)),lf*smoothstep(55.,20.,far)*(1.-gv*.75));lay=max(lay,lf);}
c=mix(c,vec3(.27,.15,.035),smoothstep(20.,55.,far)*.3*smoothstep(.35,.7,nz(p*.023))*(1.-gv));
if(far<45.)n=bump(n,vP,(.02*gr+.014*g2+.012*lay+.022*gv*(1.-pd)*smoothstep(24.,6.,far))*smoothstep(45.,20.,far));
c*=1.35;float ao;vec3 red;under(vP,ao,red);vec3 dif=mix(uGnd,mix(uHor,uZen,.5),n.y*.5+.5)*mix(.72,1.15,smoothstep(26.,9.,a))*ao+red;float s=max(dot(n,uSunD),0.);dif+=uSunC*s*(uPass==0?sunVis(vP,normalize(vN)):.5);frag=vec4(fogged(c*dif,vP),1.);}` });
