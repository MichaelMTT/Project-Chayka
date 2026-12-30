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
  float d=r.y-lineY(r)+.046*(ns(r.xy*31.)-.5);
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
  // The mouth is an oval in rest space. Blend the corners down into the
  // chin and sweep the cheek line up to the sideburns.
  float tuftNoise=.038*(ns(r.xy*21.)-.5)+.026*(ns(r.xy*54.)-.5);
  float edge=7.54 + .335*smoothstep(.20,.78,x)+.21*(1.-smoothstep(.72,1.1,r.z))-beardA.w*.19+tuftNoise;
  float neck=7.00+.42*smoothstep(1.24,.56,r.z);
  float jaw=(1.-smoothstep(edge-.19,edge+.13,r.y))*smoothstep(neck-.09,neck+.09,r.y)*smoothstep(.56,.82,r.z);
  float outside=smoothstep(.94,1.47,length(vec2(x/.264,(r.y-7.535+tuftNoise*.2)/.117)));
  float lipY=7.684-.11*pow(x/.34,2.)-.018*(1.-smoothstep(0.,.055,x));
  float lip=(1.-smoothstep(.025,.115,abs(r.y-lipY)))*(1.-smoothstep(.22,.38,x))*smoothstep(1.29,1.44,r.z);
  float goatee=(1.-smoothstep(.24,.39,x))*smoothstep(.95,1.29,r.z);
  float link=(1.-smoothstep(.018,.112,abs(x-.30+.22*(r.y-7.5))))*smoothstep(7.25,7.4,r.y)*(1.-smoothstep(7.52,7.65,r.y));
  float tuft=(1.-smoothstep(.030,.142,x))*(1.-smoothstep(7.34,7.45,r.y));
  float chin=max(jaw*goatee*(1.-smoothstep(7.21,7.49,r.y+.05*x)),max(link,tuft*smoothstep(7.06,7.23,r.y))*smoothstep(1.23,1.38,r.z));
  return vec3(jaw*(1.-goatee),chin,lip)*outside;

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
  vec2 g=T*vec2(780.,780.)*curl.z;
  if(curl.x>0.){float k=ns(T*90.)*6.28;g+=vec2(sin(H*9.+k),cos(H*9.+k))*curl.x*H*Len*9.;}
  vec2 i=floor(g),f=fract(g)-.5;
  float r=h2(i),r2=h2(i+17.);
  f-=(vec2(r,r2)-.5)*.5;
  float lock=ns(T*vec2(70.,70.)*curl.z),lock2=ns(T*160.*curl.z+9.);
  float reach=mix(.96,.55+.37*lock+.20*lock2,curl.y)*(.89+.11*r);
  tip=H/reach;
  return tip<1.&&length(f)<mix(.65,.18,tip*tip);
}
`;
export const depthFragment = `${common}
in vec3 P,N,R,D;in vec2 T;in float E,H,Len;in vec4 Q;uniform sampler2D tex;uniform int kind;out vec4 o;
${noise}${grow}${strands}
void main(){
  if((kind==5||kind==3)&&texture(tex,T).a<.5)discard;
  if(kind==8||kind==9){float a,b=kind==8?scalpAt(R)*(1.-earAt(R)):dot(beardAt(R),vec3(1));if(Len<.012||b<h2(floor(T*780.*curl.z)+3.)*.9+.1||!strand(a))discard;}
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
vec3 hairTone(float r){return mix(hair,grey,clamp(greying*greying*.72+.28*smoothstep(-.25,.25,greying-r),0.,1.)*step(.001,greying));}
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
    a=tone*pow(k,vec3(1.24));
    // Warm reflected colour in the cheeks, shadow below the eyes and jaw.
    vec2 face=vec2(abs(R.x),R.y);
    float cheek=exp(-dot((face-vec2(.44,7.92))*vec2(5.,6.),(face-vec2(.44,7.92))*vec2(5.,6.)));
    float socket=length((face-vec2(.32,8.17))*vec2(3.25,5.6));
    a*=mix(vec3(1),vec3(1.08,.76,.72),cheek);
    a*=1.-.34*(1.-smoothstep(.23,1.15,socket))*smoothstep(1.02,1.3,R.z);
    float grain=ns(T*1250.)-.5, freckles=pow(ns(T*385.),12.);
    float pores=ns(T*2100.+3.);n=normalize(n+vec3(grain,pores-.5,0.)*.064);
    a*=1.+grain*.097+(pores-.5)*.055-freckles*.44*cheek;
    a*=mix(vec3(1.),vec3(1.02,.90,.88),.72*cheek);
    a*=1.-.30*(1.-smoothstep(6.72,7.13,R.y));
    float f=ns(T*vec2(1600.,1600.)),f2=ns(T*1900.+7.);
    vec3 b3=beardAt(R);float b=max(max(b3.x,b3.y),b3.z);
    float grown=b3.x*beardA.x+b3.y*beardA.y+b3.z*beardA.z;
    vec2 follicle=vec2(R.x-.29*sign(R.x)*R.y,R.y-.32*R.z)*vec2(69.,41.);
    follicle+=2.*vec2(ns(R.xy*17.),ns(R.yx*25.));
    vec2 cell=floor(follicle);
    vec2 st=fract(follicle)-.5-(vec2(h2(cell),h2(cell+42.))-.5)*.83;
    float whisker=(1.-smoothstep(.10,.30,length(st*vec2(1.4,.84))))*h2(cell+22.);
    float bs=clamp(max(stubble*b*(.55+whisker*.97),smoothstep(.0,.046,grown)*.91*sqrt(b)),0.,1.)*mix(.65,1.,f);
    a*=1.-.47*whisker*b*stubble;
    a=mix(a,mix(a*.5,hairTone(f2)*.86,.74),bs);
    float len=hairLen(R);
    float s=sc*smoothstep(.0,.02,len+.004)*(.70+.3*f);
    s*=mix(.72,1.,smoothstep(.01,.06,len));
    a=mix(a,hairTone(f2)*.75,s*.9);
    r=mix(.47,.75,max(bs,s));sp=1.-.75*max(bs,s);wrap=vec3(.40,.17,.11)*(1.-.6*max(bs,s));
    ao=1.-.45*sc*smoothstep(.06,.3,len);
  }else if(kind==1){
    float d=abs(R.y);
    float w=.73+.41*ns(P.xy*vec2(135.,180.))+.09*cos((P.x+P.y)*380.)*cos((P.x-P.y)*226.);
    vec2 stitch=fract(vec2(P.x*87.+.3*sin(P.y*175.),P.y*74.))-.5;
    w*=.83+.23*smoothstep(.04,.39,length(stitch));
    a=field*w;r=.85;sp=.35;
    // Ribbed collar and double-stitched shoulder yoke in garment space.
    float x=abs(R.x);
    float band=length(vec2(x*.848,(6.95-R.y)*1.21));
    float collar=1.-smoothstep(.76,.769,band);
    float piping=smoothstep(.702,.71,band)*collar;
    float seam=abs(R.y-6.45+.29*x)+max(.0,.82-x);
    a=mix(a,field*.47*w*(.91+.09*cos(x*202.)),collar);
    a=mix(a,trim*w*(.88+.12*cos(x*202.)),piping);
    a*=1.-.29*(1.-smoothstep(.0,.012,abs(band-.778)));
    a*=1.-.31*(1.-smoothstep(.0,.027,seam));
    a+=.08*(1.-smoothstep(.0,.008,abs(seam-.018)))*step(.46,fract(x*52.));
    n=normalize(n+vec3(ns(P.xy*1.7)-.5,ns(P.yx*1.5+4.)-.5,0)*.5+vec3(sin(P.x*150.),sin(P.y*150.),0)*.05);
  }else if(kind==2){
    vec3 t=texture(tex,T).rgb;float g=lum(t);a=t;r=.78;sp=.3;
    vec2 u=vec2(T.x,1.-T.y);
    vec2 ta=vec2(.361,.186),tb=vec2(.409,.080)-ta;float tl=clamp(dot(u-ta,tb)/dot(tb,tb),-.02,1.02);
    bool tieIs=length(u-ta-tb*tl)<.0205-.004*tl&&g>.02;
    if(g<.14&&!tieIs)a=field*(.50+g*16.)*(.76+.43*ns(P.xy*vec2(190.,85.)));
    else if(tieIs){float st=smoothstep(.45,.55,fract((P.y+P.x*.9)*5.5));a=mix(tie*.8,mix(tie,vec3(.7),.45),st*.0+smoothstep(.80,.83,fract((P.y+P.x*.9)*4.)))*(.75+.25*smoothstep(0.,.012,.0205-length(u-ta-tb*tl)));r=.5;sp=.7;}
    else a=vec3(.78,.8,.84)*(.52+.49*g)*(.93+.14*ns(P.xy*155.));
    a*=.67+.33*smoothstep(0.,.65,abs(P.x));
    a*=1.+.087*sin((P.x+P.y)*255.)+.068*cos((P.x-P.y)*193.);
  }
  else if(kind==3){al=pow(texture(tex,T).a,.72);a=mix(mix(hairTone(ns(T*900.)),hair,.6)*.6,vec3(.03,.018,.012),.3);r=.8;sp=.15;}
  else if(kind==6){al=texture(tex,T).a*.55;a=vec3(.03,.018,.014);r=.9;sp=.0;}
  else if(kind==5){vec4 t=texture(tex,T);al=t.a;float l=sqrt(lum(t.rgb));float s=ns(vec2(T.x*900.,T.y*22.))*.6+ns(vec2(T.x*320.,T.y*9.))*.4;
    // Curved highlights follow the centre part and soften the polygon edges.
    float x=abs(R.x);
    float arc=sqrt(pow(x,2.)+pow(max(0.,R.y-8.18+.095*x),2.)*.54);
    float along=arc+.04*sin(R.y*6.+R.x)+.007*sin(R.y*11.+R.x*8.);
    float wave=ns(vec2(along*52.,R.y*1.2)),fine=ns(vec2(along*210.,R.y*2.6));
    a=hairTone(ns(vec2(T.x*1400.,1.)))*(.12+1.72*l)*(.16+.31*s+.67*wave+.62*fine);r=.5;sp=0.;isHair=true;if(pass==0&&al<.6)discard;}
  else if(kind==7){
    vec4 t=texture(tex,T);al=t.a;
    // Two islands on the eye atlas, with texture coordinates flipped on load.
    vec2 uv=vec2(T.x,1.-T.y);
    vec2 q=(uv-(uv.x>uv.y?vec2(.706,.299):vec2(.291,.708)))/.106;
    float d=length(q),angle=atan(q.y,q.x);
    float radial=ns(vec2(angle*36.,d*3.))+.53*ns(vec2(angle*105.,d*7.));
    float warm=1.-smoothstep(.38,.79,d);
    vec3 tint=iris*(.23+radial*1.05+max(0.,q.y)*.72)+vec3(.065,.033,.006)*warm;
    tint=mix(tint,vec3(.006,.004,.003),smoothstep(.77,1.,d)*.92);
    tint=mix(vec3(.003,.002,.003),tint,smoothstep(.42,.48,d));
    a=mix(tint,vec3(.63,.59,.55)*(.4+lum(t.rgb)),smoothstep(.96,1.07,d));
    a*=mix(.22,1.,smoothstep(-.54,.18,q.y));r=.22;sp=.12;
    if(pass==0){if(al<.9)discard;}else if(al<.02)discard;}
  else if(kind==10){a=field;r=.25;sp=2.;}
  else{ // strands
    vec3 zones=beardAt(R);
    float density=dot(zones,step(vec3(.012),beardA.xyz));
    float tip,on=kind==8?scalpAt(R)*(1.-earAt(R)):min(1.,density+.17*zones.z)*smoothstep(.004,.031,Len);
    float id=h2(floor(T*780.*curl.z)+3.);
    if(Len<.012||on<id*.9+.1||!strand(tip))discard;
    a=hairTone(id)*(.48+.93*ns(T*220.*curl.z));
    if(kind==9){
      // Fade isolated tufts at the edges, preserving density at the jaw.
      al=smoothstep(.14,1.,on)*(.62-.45*tip)*smoothstep(.009,.059,Len);
      a*=.80+.69*ns(vec2(R.x*180.,R.y*45.));
    }
    ao=mix(.28,1.,smoothstep(0.,.85,H));isHair=true;r=.5;sp=0.;n=normalize(n+D*.35);
  }
  vec3 L2=normalize(vec3(.85,.12,.6)),L3=normalize(vec3(.8,.4,-.7)),L4=normalize(vec3(-.8,.35,-.7));
  float nl=dot(n,key);vec3 dif=max((vec3(nl)+wrap)/(1.+wrap),0.)*mix(vec3(sh),vec3(1),wrap*.35);
  if(isHair)dif=vec3(sqrt(max(0.,nl*.5+.5))*.8*mix(.25,1.,sh));
  vec3 amb=mix(vec3(.085,.055,.06),vec3(.25,.28,.34),n.y*.5+.5);
  if(kind==0||kind==7)ao*=mix(.6,1.,sh*.5+.5);if(kind==7)ao*=mix(.45,1.,smoothstep(.085,.0,P.y-neckY));
  vec3 c=a*ao*(dif*vec3(1.28,1.16,1.10)+max((dot(n,L2)+.2)/1.2,0.)*vec3(.14,.17,.24)+amb*.85+(max(dot(n,L3),0.)+max(dot(n,L4),0.))*.6);
  c+=sp*(ggx(n,key,v,r)*sh*2.3+ggx(n,L2,v,r)*.4+(ggx(n,L3,v,r)+ggx(n,L4,v,r))*.9);
  if(kind==7) {
    vec2 uv=vec2(T.x,1.-T.y);
    vec2 q=(uv-(uv.x>uv.y?vec2(.706,.299):vec2(.291,.708)))/.106;
    c+=vec3(.052,.068,.086)*(1.-smoothstep(.07,.27,abs(q.y-.46)))*(1.-smoothstep(.64,.88,length(q)));
    c+=vec3(.83,.92,1.)*((1.-smoothstep(.075,.14,length(q+vec2(.28,.19))))*1.5+.24*(1.-smoothstep(.05,.10,length(q-vec2(.34,.25)))));
  }
  if(kind==0){
    float rim=pow(1.-clamp(dot(n,v),0.,1.),3.);
    c+=rim*vec3(.34,.36,.42)*smoothstep(.25,.8,abs(n.x));
  }
  if(isHair){vec3 tt=kind==5?normalize(cross(n,vec3(1,0,0))+vec3(0,0,1e-4)):normalize(D);vec3 hh=normalize(key+v),h3=normalize(L4+v);
    float t1=dot(tt,hh),t2=dot(tt,h3);float s1=pow(sqrt(max(0.,1.-t1*t1)),55.),s2=pow(sqrt(max(0.,1.-t1*t1)),14.),s3=pow(sqrt(max(0.,1.-t2*t2)),20.);
    float j=kind==5?ns(vec2(T.x*700.,T.y*12.)):.4+.6*h2(floor(T*780.*curl.z)+5.);
    c+=ao*ao*((vec3(.022)+a*.3)*s1*sh*j+a*s2*sh*.55+(a*.5+.012)*s3*.5);}
  c=max(c,vec3(0));c=c*(1.+c*.12)/(1.+c*.55);c=pow(c,vec3(1./2.10));
  o=vec4(c,pass==1||kind==3||kind==6||kind==9?al:1.);
}`;
