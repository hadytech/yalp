/**
 * The script that picks the theme before the first paint.
 *
 * It has to be inline and blocking: anything deferred runs after the
 * browser has already painted the default colours, and the visitor sees
 * the wrong season flash by. So it cannot import anything — it is a string
 * of plain JavaScript that carries its own copy of the sunrise equation
 * from lib/sun.ts, and lib/boot-theme.test.ts runs it against the real
 * implementation over a grid of dates and times so the two cannot drift.
 *
 * What it decides, and nothing else:
 *   data-season   spring | summer | autumn | winter   (the calendar)
 *   data-theme    light | dark                        (the sun)
 *
 * Which city's sun? The one the URL is about: /xorazm… is Urgench,
 * everything else is Tashkent. The app corrects it after hydration for
 * pages whose city is not in the path (a Khorezm business under /b/…),
 * and the two cities' sunrises are only ~35 minutes apart, so the worst
 * case is a brief shade difference twice a day.
 *
 * A manual day/night choice is stored as {t, until}: it holds only until
 * the next real sunrise or sunset, then the page goes back to following
 * the sun. An old plain "dark"/"light" value from the previous toggle is
 * ignored on purpose — it used to stick forever.
 */
import { OVERRIDE_KEY } from './theme-key'
import { LANG_KEY } from './locale'
export { OVERRIDE_KEY }

export const BOOT_SCRIPT = `(function(){try{
var D=document.documentElement,N=new Date(),R=Math.PI/180,
x=/^\\/xorazm(\\/|$)/.test(location.pathname),
la=x?41.55:41.2995,lo=x?60.6333:69.2401;
function sd(j){var n=Math.ceil(j-2451545+8e-4),s=n-lo/360,M=(357.5291+.98560028*s)%360,
C=1.9148*Math.sin(M*R)+.02*Math.sin(2*M*R)+3e-4*Math.sin(3*M*R),L=(M+C+180+102.9372)%360,
T=2451545+s+.0053*Math.sin(M*R)-.0069*Math.sin(2*L*R),sn=Math.sin(L*R)*Math.sin(23.44*R),
cd=Math.cos(Math.asin(sn)),ch=(Math.sin(-.833*R)-Math.sin(la*R)*sn)/(Math.cos(la*R)*cd);
if(ch>1)return[0,0,'n'];if(ch<-1)return[0,0,'d'];var H=Math.acos(ch)/R;return[T-H/360,T+H/360]}
var j=N.getTime()/864e5+2440587.5,day=false,k,r;
for(k=-1;k<3;k++){r=sd(j+k);if(k===0&&r[2]){day=r[2]==='d';break}if(r[0]&&j>=r[0]&&j<r[1]){day=true;break}}
var m=new Date(N.getTime()+18e6).getUTCMonth(),
se=m===11||m<2?'winter':m<5?'spring':m<8?'summer':'autumn',night=!day,v;
try{v=JSON.parse(localStorage.getItem('${OVERRIDE_KEY}'))}catch(e){}
if(v&&typeof v==='object'&&v.until>N.getTime()&&(v.t==='dark'||v.t==='light'))night=v.t==='dark';
D.setAttribute('data-season',se);D.setAttribute('data-theme',night?'dark':'light');
try{v=JSON.parse(localStorage.getItem('${LANG_KEY}'));if(v&&v.l==='ar'&&v.at+864e5>N.getTime()){D.setAttribute('lang','ar');D.setAttribute('dir','rtl')}else if(v&&v.l==='en'&&v.at+864e5>N.getTime())D.setAttribute('lang','en')}catch(e){}
}catch(e){}})()`
