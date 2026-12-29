import type { Batch, Point } from '../batch'

const {sin,cos,max,abs,PI}=Math, tau=2*PI

/** Follow the wheel up the wall, over the rolled edge and down to the
 * compost. Each station carries height, radius, clay or slip, and gain.
 * The wobble stays in phase across the wall. Slips pool under the roll
 * and a few worn spots expose the lighter body of the clay. */
function turn(b:Batch,n:number,profile:number[][],crown:number,seed?:number) {
  const lip=profile[profile.length-3][0], phase=seed??lip
  let previous=-1, edge:Point[]=[]
  for(const [h,r,clay,gain] of profile) {
    const points:Point[]=[], shades:number[]=[]
    for(let i=0;i<n;i++){
      const a=tau*i/n
      const wave=sin(3*a+phase*27), fleck=cos(9*a-phase*14)
      const roll=max(0,1-abs(h-lip)*16)
      const worn=roll*max(0,fleck+.46*wave-.62)
      const salt=max(0,1-abs(h-lip+.149)*14)*max(0,fleck+.51*wave)
      const fire=sin(5*a+phase*14+h*19)*cos(2*a-h*8)
      // Keep the original footprints on the narrow stair and the flags.
      const dr=seed===undefined?.003*cos(4*a+h):.002*wave+.0014*sin(7*a+h*12)
      const dy=seed===undefined?.003*sin(3*a):.003*cos(2*a+phase*23)*roll+.0019*fleck
      const radius=r+dr-.0027*worn
      points.push([radius*sin(a),h+dy-.004*worn,radius*cos(a)])
      shades.push(gain*(.98+.068*wave+.05*fleck+.17*fire+.32*salt+.33*worn))
    }
    previous=b.ring(points,previous,clay,shades)
    edge=points
  }
  const centre:Point=[.012,crown,-.016]
  for(let i=0;i<n;i++)b.tri(edge[i],edge[(i+1)%n],centre,i%3===1?0x45362a:0x403126,'joinery')
}

/** A low bowl at No 13 and a narrow-necked jar in the yard. */
export function crock(b:Batch,bowl:boolean) {
  const clay=bowl?0xb27759:0x657978, slip=bowl?0xc59b74:0x99a591
  const h=bowl?.354:.426, rim=bowl?.429:.348
  const profile=[
    [-.015,.287,clay,.33],[.019,.307,clay,.56],[.039,.308,clay,.71],
    [.144,bowl?.372:.364,clay,1.03],[h-.126,bowl?.4:.378,clay,1.02],
    [h-.076,bowl?.412:.362,clay,.87],[h-.049,rim-.017,clay,.57],
    [h-.042,rim,slip,.81],[h-.008,rim+.004,slip,1.08],
    [h,rim-.005,slip,1.23],[h-.001,rim-.023,slip,.96],[h-.038,rim-.026,clay,.39]
  ]
  turn(b,b.low?11:22,b.low?[0,2,3,6,7,9,10,11].map(i=>profile[i]):profile,h-.019)
}

/** The green pail has a broad shoulder under its wire bail. The daisy
 * pot bellies above the next riser, the crocus pot tapers to a long neck. */
export function thrownPot(b:Batch,clay:number,slip:number,seed:number,handle:boolean) {
  const daisy=seed<.75
  const shoulder=daisy?.231:handle?.222:.214, neck=daisy?.221:handle?.23:.218
  const profile=[
    [-.014,.163,clay,.37],[.012,.17,clay,.51],[.016,.177,clay,.74],
    [.033,.178,clay,.67],[.037,.173,clay,.49],[.058,.177,clay,.78],
    [.092,.187,clay,.93],b.low?[.134,.194,clay,.92]:[.165,.201,clay,.98],[.245,.211,clay,1.03],
    [.265,shoulder-.003,clay,1.01],[.285,shoulder,clay,.85],
    [.291,shoulder-.001,clay,.75],[.296,shoulder+.004,slip,.91],
    [.305,shoulder+.005,slip,1.16],[.311,shoulder+.002,clay,.95],
    [.329,(shoulder+neck)*.5,clay,.94],[.355,neck,clay,.79],
    [.363,neck-.002,clay,.56],[.373,.239,clay,.63],[.383,.245,slip,.86],
    [.4,daisy?.246:.249,slip,.98],[.421,.25,slip,1.06],
    [.434,.248,slip,1.13],[.442,.241,slip,1.21],[.444,.228,slip,1.15],
    [.439,.222,slip,.8],[.429,.222,clay,.45]
  ]
  // Keep three distinct sections opposite the riser even on the
  // smallest pot. The narrow foot widens gradually on Low.
  turn(b,b.low?14:26,b.low?[0,5,6,7,10,13,17,18,21,24,25,26].map(i=>profile[i]):profile,.431,seed)
  if(handle)for(const side of [-1,1]) {
    b.cyl(.232*side,.362,0,.023,.024,.034,slip,b.low?6:10,0,0,Math.PI/2,'joinery')
    b.cyl(.249*side,.362,0,.011,.013,.008,0x69574c,b.low?5:8,0,0,Math.PI/2,'joinery')
  }
}
