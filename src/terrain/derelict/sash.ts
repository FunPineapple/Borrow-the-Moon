import { board, iron, type Works } from './blocks'
import { colony } from './fittings'

/** One lintel and the remains of a painted casement in the western lane.
 * The salt-water flood reaches the top rail. The broken wall behind it
 * leaves a long view of the sea through the window from the landing. */
export function sash(b:Works) {
  const detailed=b.fine
  b.fine=false
  // Torn ends lose height across a single stone. Each course is laid on
  // the one below. Keep the lee side broken right down to the footing.
  function rubble(a:number,y:number,c:number,h:number,lift=0,sink=0) {
    const n=Math.max(1,Math.round((c-a)/.46))
    let x=a
    for(let i=1;i<=n;i++){
      const u=i<n?a+(c-a)*(i+.47*(b.random()-.5))/n:c
      const left=i===1,right=i===n
      const chip=.025+.017*b.random()
      b.piece([[x,y],[u,y-.002],[u-(right?.032:0),h-(right?sink:0)],
        [x+(left?.025:0),h-(left?lift:0)]],.102*(b.random()-.5),.401+.164*b.random(),b.stone(),chip)
      x=u-.008
    }
  }
  rubble(.032,.103,5.974,.326,.104,.141)
  rubble(.165,.302,4.29,.553,.114,.127)
  rubble(4.69,.306,5.33,.466,.102,.064)
  b.piece([[4.097,.297],[4.652,.310],[4.636,.408],[4.187,.746]],.117,.43,b.stone(),.038)
  b.piece([[3.578,.526],[3.988,.532],[3.939,.657],[3.669,.849]],.277,.324,b.stone(),.04)
  rubble(.266,.535,1.079,.732,.148)
  rubble(3.293,.534,4.02,.725,0,.082)
  // A sill laid in two parts. The displaced end drops into the outer
  // rubble. The split goes all the way across the stone.
  b.fine=true
  b.piece([[1.063,.52],[2.563,.533],[2.603,.731],[1.05,.75]],.064,.692,0x887a68,.021)
  b.piece([[2.57,.532],[3.302,.50],[3.317,.712],[2.618,.731]],.060,.675,0x927a65,.023)
  b.fine=false
  const beds=[.722,1.001,1.245,1.536,1.746,2.031]
  const left=[.289,.414,.424,.697,.717],right=[3.87,3.672,3.485,3.426]
  for(let j=0;j<5;j++){
    const base=beds[j]-.014,top=beds[j+1]
    // Dressed inner jambs sit slightly proud of the rough shoulders.
    // The stone thins at each reveal so that light reaches the recess.
    for(const side of [-1,1]) {
      const x=side<0?1.409:2.954
      const width=.234+.052*(j%2)
      const end=x+side*width
      b.block((x+end)*.5,(base+top)*.5,.032,width,top-base,.323,b.trim(),.023)
      if(side<0)rubble(left[j],base,end+.023,top,.064+.069*(j%3))
      else if(j<4)rubble(end-.019,base,right[j],top,0,.079+.057*(j%2))
    }
  }
  // A strip of surviving lime under a sheared corner. The lost rafters
  // expose a few narrow courses of slate beneath the last cap.
  b.piece([[.402,.993],[.806,.94],[.849,1.236],[.571,1.18]],.225,.144,0x7e7460,.027)
  b.piece([[.661,1.554],[.723,1.446],[.939,1.855],[.791,2.065]],.108,.356,b.stone(),.04)
  b.piece([[.689,1.992],[1.215,1.976],[1.147,2.11],[.717,2.14]],.013,.445,0x615249,.035)
  b.block(.909,2.141,.053,.412,.092,.451,0x645f63,.019,.046)
  b.piece([[.801,2.139],[1.139,2.178],[1.064,2.374],[.857,2.272]],.062,.387,b.stone(),.041)
  b.fine=true
  b.piece([[1.057,2.012],[3.324,2.007],[3.119,2.179],[1.111,2.248]],.014,.486,0x998777,.028)
  b.fine=false
  b.piece([[1.109,2.209],[1.769,2.207],[1.711,2.338],[1.158,2.424]],.022,.419,b.stone(),.041)
  b.piece([[1.756,2.2],[2.296,2.188],[2.173,2.235],[1.758,2.315]],.036,.377,b.stone(),.029)
  // A plane of blue-green wood in the rebate, opening to the east.
  // Only the upper hinge and a loose glazing bar survive the backwash.
  const paint=0x557775
  b.block(2.167,1.972,.008,1.559,.096,.121,paint,.009,-.004,board)
  b.block(1.445,1.335,.004,.098,1.292,.102,0x3a5758,.006,0,board)
  b.piece([[2.87,1.428],[2.97,1.467],[2.97,1.951],[2.881,1.951]],.013,.108,paint,.007,board)
  b.piece([[2.926,1.285],[2.951,1.384],[2.966,1.549],[2.914,1.491]],.031,.052,0x8f694a,.002,board)
  b.piece([[1.469,1.443],[2.612,1.334],[2.728,1.385],[1.469,1.504]],.008,.082,0x716854,.004,board)
  b.piece([[2.318,1.377],[2.747,1.332],[2.709,1.356],[2.347,1.408]],.027,.052,0x906747,.002,board)
  b.piece([[2.083,1.39],[2.141,1.392],[2.197,1.943],[2.143,1.943]],.013,.077,0x6a8779,.004,board)
  b.block(1.415,1.796,.102,.162,.062,.067,0x593426,.009,-.041,iron)
  b.block(1.466,1.807,.098,.041,.176,.042,0x795035,.006,0,iron)
  colony(b,1.206,.625,.41,.58)
  colony(b,.63,1.096,.284,.83)
  b.fine=detailed
}
