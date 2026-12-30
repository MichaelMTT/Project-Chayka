/** The light, the skin, the cloth, and hair grown from the skin in many thin layers. */
const common = `#version 300 es
precision highp float;
precision highp int;
`;
const noise = `
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
`;
/** Where hair grows, measured on the plain head so it follows any face. */
const grow = `
uniform vec4 cut;    // length on top, sides, back, and how high the sides are cut
uniform vec4 line;   // hairline: how far back, temples, bald crown, side burn
uniform vec4 beardA; // length on cheeks, chin, lip, and how low the cheek line is
float lineY(vec3 r){
  float z=r.z,x=abs(r.x);
  float back=line.x*.5,tmp=line.y*.35;
  float y=mix(8.83+back,8.66+back,smoothstep(1.42,1.12,z));
  y+=tmp*smoothstep(.2,.45,x)*smoothstep(.7,.5,x)*smoothstep(.8,1.1,z);
  y=mix(y,8.1-line.w*.4,smoothstep(1.10,.98,z+back*.3+line.y*.1));
  y=mix(y,7.9,smoothstep(.84,.76,z)*smoothstep(.1,.25,z));
  y=mix(y,7.38,smoothstep(.2,-.05,z));
  return y;
}
float scalpAt(vec3 r){
  float d=r.y-lineY(r);
  float crown=line.z*smoothstep(1.05,.35,length((r-vec3(0.,9.2,.35))*vec3(1.1,1.,.75)));
  return smoothstep(-.02,.13,d)*(1.-smoothstep(.1,.7,crown));
}
float earAt(vec3 r){return 1.-smoothstep(.9,1.04,length((r.zy-vec2(.5,8.03))/vec2(.27,.31)));}
float hairLen(vec3 r){
  float up=smoothstep(cut.w,cut.w+.42,r.y+.12*smoothstep(.2,-.3,r.z));
  float side=mix(cut.y,cut.z,smoothstep(.35,-.05,r.z));
  float low=smoothstep(7.4,8.1,r.y);
  side*=mix(mix(.35,1.,low),1.,step(.35,cut.z));
  return mix(side,cut.x,up);
}
vec3 beardAt(vec3 r){ // cheeks, chin, lip
  float x=abs(r.x);
  float topY=mix(7.62,8.08,smoothstep(1.35,.82,r.z))-beardA.w*.22;
  float neck=mix(6.98,7.42,smoothstep(1.15,.55,r.z));
  float d=smoothstep(topY+.05,topY-.12,r.y)*smoothstep(neck-.06,neck+.12,r.y)*smoothstep(.55,.72,r.z);
  float lips=smoothstep(1.,1.25,length(vec2(r.x/.27,(r.y-7.535)/.105)))+step(r.z,1.2);
  d*=min(1.,lips);
  float lip=smoothstep(7.60,7.64,r.y)*smoothstep(7.80,7.73,r.y+x*.12)*smoothstep(.36,.27,x)*step(1.25,r.z);
  float chin=d*smoothstep(.40,.30,x)*step(r.y,7.62)*smoothstep(.95,1.2,r.z);
  float link=smoothstep(.22,.27,x)*smoothstep(.40,.33,x)*smoothstep(7.72,7.62,r.y)*step(1.15,r.z)*step(7.3,r.y);
  chin=max(chin,link);
  return vec3(d*(1.-chin)*(1.-step(7.62,r.y)*step(x,.3)*step(1.25,r.z)),chin,lip);
}
`;
export const vertex = `${common}
layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec2 t;layout(location=3)in vec4 e;
uniform mat4 VP,L;uniform int kind,shells;uniform vec4 comb;uniform vec3 flow;uniform float light;
out vec3 P,N,R,D;out vec2 T;out float E,H,Len;out vec4 Q;
${noise}${grow}
void main(){
  vec3 q=p;H=0.;Len=0.;D=vec3(0);R=e.xyz;E=e.w;T=t;N=n;
  if(kind==8||kind==9){
    H=(float(gl_InstanceID)+1.)/float(shells);
    vec3 r=e.xyz,c;float lift,bend;
    if(kind==8){
      Len=hairLen(r);
      // comb.x back(+)/forward(-), comb.y side sweep with a part at comb.z, comb.w lift
      float top=smoothstep(8.55,9.,r.y),front=smoothstep(.2,1.1,r.z);
      float s=r.x-comb.z;
      vec3 up=vec3(comb.y*(abs(comb.z)>.01?sign(s)*smoothstep(0.,.12,abs(s)):1.),.0,-comb.x);
      up.z+=mix(-.5,0.,front)*(1.-abs(comb.x));
      vec3 dn=vec3(0.,-1.,-.35*flow.x);
      c=mix(dn,up,top);
      lift=mix(.22,comb.w,top);
      lift=mix(lift,.9,smoothstep(.14,.05,Len));
      bend=1.;
    }else{
      vec3 b=beardAt(r);Len=b.x*beardA.x+b.y*beardA.y+b.z*beardA.z;
      c=vec3(sign(r.x)*b.z*.8,-1.,.12);lift=mix(.45,.3,b.z);bend=1.;
    }
    c-=n*dot(c,n);c=normalize(c+1e-4);
    float a=pow(H,1.25);
    vec3 off=n*lift*(H-.35*H*H*(1.-lift))+c*a*(1.-lift*.6)*bend;
    off.y-=flow.y*H*H*Len;
    off+=vec3(sin(r.y*9.+r.x*7.),0.,cos(r.y*8.+r.x*5.))*flow.z*H*Len*.3;
    q+=off*Len;
    D=normalize(n*lift*(1.-.7*H)+c*1.25*pow(H,.25)*(1.-lift*.6)+vec3(0,-flow.y*2.*H*Len,0)+1e-4);
  }
  P=q;Q=L*vec4(q+n*.015,1);gl_Position=light>.5?L*vec4(q,1):VP*vec4(q,1);
}`;
const strands = `
uniform vec3 curl; // curl size, clumping, strand thickness
bool strand(out float tip){
  // fine cells on the skin: one hair (a thin lock at portrait size) in each
  vec2 g=T*vec2(560.,560.)*curl.z;
  if(curl.x>0.){float k=ns(T*90.)*6.28;g+=vec2(sin(H*9.+k),cos(H*9.+k))*curl.x*H*Len*9.;}
  vec2 i=floor(g),f=fract(g)-.5;
  float r=h2(i),r2=h2(i+17.);
  f-=(vec2(r,r2)-.5)*.5;
  float lock=ns(T*vec2(70.,70.)*curl.z),lock2=ns(T*160.*curl.z+9.);
  float reach=mix(1.,.45+.75*lock*.7+.4*lock2*.5,curl.y)*(.78+.22*r);
  tip=H/reach;
  return tip<1.&&length(f)<mix(.62,.16,tip*tip);
}
`;
export const depthFragment = `${common}
in vec3 P,N,R,D;in vec2 T;in float E,H,Len;in vec4 Q;uniform sampler2D tex;uniform int kind;out vec4 o;
${noise}${grow}${strands}
void main(){
  if((kind==5||kind==3)&&texture(tex,T).a<.5)discard;
  if(kind==8||kind==9){float a,b=kind==8?scalpAt(R)*(1.-earAt(R)):dot(beardAt(R),vec3(1));if(Len<.012||b<h2(floor(T*560.*curl.z)+3.)*.9+.1||!strand(a))discard;}
  o=vec4(1);}`;
export const fragment = `${common}
in vec3 P,N,R,D;in vec2 T;in float E,H,Len;in vec4 Q;
uniform sampler2D tex,tex2;uniform highp sampler2DShadow sm;
uniform int kind,pass;uniform vec3 cam,key,hair,grey,tone,avg,avg2,field,trim,iris,tie;uniform float agemix,stubble,greying,neckY;
out vec4 o;
${noise}${grow}${strands}
float shadow(){vec3 q=Q.xyz*.5+.5;float s=0.,r=ns(gl_FragCoord.xy)*6.28;
  for(int i=0;i<16;i++){float a=r+float(i)*2.4,d=sqrt((float(i)+.5)/16.)*.008;s+=texture(sm,vec3(q.xy+vec2(cos(a),sin(a))*d,q.z-.0014));}return s/16.;}
float ggx(vec3 n,vec3 l,vec3 v,float r){vec3 h=normalize(l+v);float a=r*r,nh=max(dot(n,h),0.),d=nh*nh*(a*a-1.)+1.,k=(r+1.)*(r+1.)/8.,nl=max(dot(n,l),0.),nv=max(dot(n,v),.05);
  float f=.035+.965*pow(1.-max(dot(h,v),0.),5.);return a*a/(3.1416*d*d)*f/((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.)*nl;}
float lum(vec3 c){return dot(c,vec3(.3,.59,.11));}
const vec2 u0=vec2(.60547,.13086),u1=vec2(.39453,.70313);
vec3 skinAt(vec2 t,float l){vec2 u=(t-u0)/u1;vec3 c=mix(textureLod(tex,u,l).rgb/avg,textureLod(tex2,u,l).rgb/avg2,agemix);
  return mix(vec3(1),c,smoothstep(-.01,.03,u.x));}
vec3 hairTone(float r){return mix(hair,grey,clamp(greying*.72+.28*smoothstep(-.25,.25,greying-r),0.,1.)*step(.001,greying));}
void main(){
  vec3 n=normalize(N),v=normalize(cam-P);if(kind!=0&&kind!=7&&dot(n,v)<0.)n=-n;
  vec3 a=vec3(0),wrap=vec3(0);float al=1.,r=.5,sp=1.,sh=shadow(),ao=1.;bool isHair=false;
  if(kind==0){
    vec2 px=vec2(1./2048.);
    float gx=lum(skinAt(T+vec2(px.x,0),0.))-lum(skinAt(T-vec2(px.x,0),0.)),gy=lum(skinAt(T+vec2(0,px.y),0.))-lum(skinAt(T-vec2(0,px.y),0.));
    vec3 dx=dFdx(P),dy=dFdy(P);vec2 ux=dFdx(T),uy=dFdy(T);vec3 tg=normalize(dx*uy.y-dy*ux.y+1e-9),bt=normalize(dy*ux.x-dx*uy.x+1e-9);
    n=normalize(n-(tg*gx+bt*gy)*.55);
    float sc=scalpAt(R)*(1.-earAt(R));
    vec3 k=skinAt(T,0.);
    // the picture carries a shaved scalp of its own: even it out, hair is grown here
    float cap=smoothstep(8.6,9.05,R.y+.6*smoothstep(1.2,.2,R.z));
    k=mix(k,vec3(lum(k))*.25+.75,cap*.85);
    k=mix(vec3(lum(k)*.3+.68),k,smoothstep(6.95,7.4,R.y));
    a=tone*pow(k,vec3(.92));
    float f=ns(T*vec2(1500.,1500.)),f2=ns(T*1900.+7.);
    vec3 b3=beardAt(R);float b=max(max(b3.x,b3.y),b3.z);
    float grown=b3.x*beardA.x+b3.y*beardA.y+b3.z*beardA.z;
    float bs=clamp(max(stubble*b*.75,smoothstep(.0,.05,grown)*.85),0.,1.)*mix(.6,1.,f);
    a=mix(a,mix(a*.5,hairTone(f2)*.9,.6),bs);
    float len=hairLen(R);
    float s=sc*smoothstep(.0,.02,len+.004)*(.70+.3*f);
    s*=mix(.72,1.,smoothstep(.01,.06,len));
    a=mix(a,hairTone(f2)*.75,s*.9);
    r=mix(.47,.75,max(bs,s));sp=1.-.75*max(bs,s);wrap=vec3(.40,.17,.11)*(1.-.6*max(bs,s));
    ao=1.-.45*sc*smoothstep(.06,.3,len);
  }else if(kind==1){
    float d=abs(R.y);
    float w=.93+.14*ns(P.xy*vec2(110.,110.));
    a=field*w;r=.85;sp=.35;
    // a V of trim at the neck, as hockey sweaters have
    float x=abs(R.x),V=neckY-.62+x*.98,dd=(R.y-V)*.71,front=smoothstep(.2,.45,R.z);
    float c1=smoothstep(-.10,-.09,dd)*front,edge=1.-.4*smoothstep(.015,.0,abs(dd+.095))*front;
    // and the band around the collar of the sweater the game draws elsewhere
    float rad=length(vec2(R.x,(R.z-.36)*.92)),band=1.-smoothstep(.775,.785,rad);
    a=mix(a,trim*w,max(c1,band));a*=edge*(1.-.35*smoothstep(.014,.0,abs(rad-.78))*(1.-c1));
    n=normalize(n+vec3(ns(P.xy*1.7)-.5,ns(P.yx*1.5+4.)-.5,0)*.5+vec3(sin(P.x*150.),sin(P.y*150.),0)*.05);
  }else if(kind==2){
    vec3 t=texture(tex,T).rgb;float g=lum(t);a=t;r=.78;sp=.3;
    vec2 u=vec2(T.x,1.-T.y);
    vec2 ta=vec2(.361,.186),tb=vec2(.409,.080)-ta;float tl=clamp(dot(u-ta,tb)/dot(tb,tb),-.02,1.02);
    bool tieIs=length(u-ta-tb*tl)<.0205-.004*tl&&g>.02;
    if(g<.14&&!tieIs)a=field*(.55+g*14.)*(.9+.2*ns(P.xy*vec2(160.,60.)));
    else if(tieIs){float st=smoothstep(.45,.55,fract((P.y+P.x*.9)*5.5));a=mix(tie*.8,mix(tie,vec3(.7),.45),st*.0+smoothstep(.80,.83,fract((P.y+P.x*.9)*4.)))*(.75+.25*smoothstep(0.,.012,.0205-length(u-ta-tb*tl)));r=.5;sp=.7;}
    else a=vec3(.78,.8,.84)*(.6+.55*g);
  }
  else if(kind==3){al=texture(tex,T).a*.95;a=mix(mix(hairTone(ns(T*900.)),hair,.6)*.6,vec3(.03,.018,.012),.3);r=.8;sp=.15;}
  else if(kind==6){al=texture(tex,T).a*.55;a=vec3(.02,.012,.01);r=.9;sp=.0;}
  else if(kind==5){vec4 t=texture(tex,T);al=t.a;float l=sqrt(lum(t.rgb));float s=ns(vec2(T.x*900.,T.y*22.))*.6+ns(vec2(T.x*320.,T.y*9.))*.4;
    a=hairTone(ns(vec2(T.x*1400.,1.)))*(.25+1.9*l)*(.55+.9*s);r=.5;sp=0.;isHair=true;if(pass==0&&al<.6)discard;}
  else if(kind==7){vec4 t=texture(tex,T);al=t.a;float w=smoothstep(1.25,2.1,t.r/max(t.b,.004)),g=lum(t.rgb);
    a=mix(vec3(g)*vec3(.80,.77,.75)*.8,iris*(.25+7.*g),w);r=.1;sp=1.2;if(pass==0){if(al<.9)discard;}else if(al<.02)discard;}
  else if(kind==10){a=field;r=.25;sp=2.;}
  else{ // strands
    float tip,on=kind==8?scalpAt(R)*(1.-earAt(R)):dot(beardAt(R),vec3(1));
    float id=h2(floor(T*560.*curl.z)+3.);
    if(Len<.012||on<id*.9+.1||!strand(tip))discard;
    a=hairTone(id)*(.75+.5*ns(T*220.*curl.z));
    ao=mix(.28,1.,smoothstep(0.,.85,H));isHair=true;r=.5;sp=0.;n=normalize(n+D*.35);
  }
  vec3 L2=normalize(vec3(.85,.12,.6)),L3=normalize(vec3(.8,.4,-.7)),L4=normalize(vec3(-.8,.35,-.7));
  float nl=dot(n,key);vec3 dif=max((vec3(nl)+wrap)/(1.+wrap),0.)*mix(vec3(sh),vec3(1),wrap*.35);
  if(isHair)dif=vec3(sqrt(max(0.,nl*.5+.5))*.8*mix(.25,1.,sh));
  vec3 amb=mix(vec3(.16,.13,.125),vec3(.36,.38,.42),n.y*.5+.5);
  if(kind==0||kind==7)ao*=mix(.6,1.,sh*.5+.5);if(kind==7)ao*=mix(.45,1.,smoothstep(.085,.0,P.y-neckY));
  vec3 c=a*ao*(dif*vec3(1.5,1.45,1.39)+max((dot(n,L2)+.2)/1.2,0.)*vec3(.32,.35,.41)+amb*.85+(max(dot(n,L3),0.)+max(dot(n,L4),0.))*.6);
  c+=sp*(ggx(n,key,v,r)*sh*2.3+ggx(n,L2,v,r)*.4+(ggx(n,L3,v,r)+ggx(n,L4,v,r))*.9);
  if(kind==0){vec2 u=(T-u0)/u1;}
  if(isHair){vec3 tt=kind==5?normalize(cross(n,vec3(1,0,0))+vec3(0,0,1e-4)):normalize(D);vec3 hh=normalize(key+v),h3=normalize(L4+v);
    float t1=dot(tt,hh),t2=dot(tt,h3);float s1=pow(sqrt(max(0.,1.-t1*t1)),55.),s2=pow(sqrt(max(0.,1.-t1*t1)),14.),s3=pow(sqrt(max(0.,1.-t2*t2)),20.);
    float j=kind==5?ns(vec2(T.x*700.,T.y*12.)):.4+.6*h2(floor(T*560.*curl.z)+5.);
    c+=ao*ao*((vec3(.022)+a*.3)*s1*sh*j+a*s2*sh*.55+(a*.5+.012)*s3*.5);}
  c=c*(1.+c*.12)/(1.+c*.55);c=pow(c,vec3(1./2.2));
  o=vec4(c,pass==1||kind==3||kind==6?al:1.);
}`;
