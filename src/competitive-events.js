const map = (id, name, points, extra = {}) => ({ id, name, subtitle: name, points,
  seed: 4801 + id.length * 119, weather: 'clear', goalTime: 180, sectors: [],
  soil: '#967356', grass: '#75864b', lightGrass: '#a1ac70', trees: 'pine',
  terrainPhase: 0, relief: 0, banking: 9, ...extra });
// Championship circuits have their own IDs outside the Quick Race course list.
export const COMPETITIVE_MAPS = [
  map('drag-strip','Dirtline Dragway',[[-60,0],[750,0]],{drag:true,banking:0}),
  map('rx-quarry','Quarry Cross',[[0,180],[180,180],[295,125],[310,-30],[220,-160],[30,-190],[-155,-130],[-215,10],[-150,140]],{weather:'dust',sectors:[{since:.32,until:.76,surface:'dirt'}],jump:{since:.48,until:.51,height:2.7}}),
  map('rx-harbor','Harbor Cross',[[0,160],[220,160],[340,60],[275,-95],[110,-150],[-70,-110],[-215,-160],[-300,-40],[-245,100]],{sectors:[{since:.29,until:.58,surface:'dirt'},{since:.71,until:.9,surface:'dirt'}],jump:{since:.38,until:.41,height:2.5}}),
  map('rotary-flow','Rotor Flow',[[0,170],[170,170],[290,70],[270,-75],[140,-170],[-40,-165],[-145,-55],[-230,50],[-165,155]]),
  map('rotary-crescent','Crescent Ring',[[0,210],[190,190],[320,70],[260,-95],[90,-160],[-55,-230],[-220,-155],[-285,15],[-180,170]]),
  map('rotary-ribbon','Redline Ribbon',[[0,170],[185,170],[305,50],[230,-80],[245,-220],[60,-290],[-100,-200],[-165,-65],[-275,50],[-175,155]]),
  map('w-launch','Traction Park',[[0,160],[320,160],[420,55],[390,-100],[240,-165],[-150,-165],[-265,-65],[-240,75],[-140,160]]),
  map('w-express','Express Circuit',[[0,195],[380,195],[500,80],[420,-70],[230,-105],[120,-260],[-100,-260],[-260,-140],[-245,70],[-130,195]]),
  map('w-summit','Torque Summit',[[0,190],[340,190],[465,45],[330,-100],[170,-150],[50,-310],[-165,-270],[-300,-130],[-270,75],[-150,185]],{relief:.12}),
  map('budget-meadow','Meadow Loop',[[0,140],[145,140],[240,45],[190,-90],[40,-145],[-120,-110],[-205,5],[-140,115]]),
  map('budget-orchard','Orchard Circuit',[[0,165],[180,155],[255,50],[190,-100],[35,-155],[-115,-180],[-230,-70],[-190,80],[-100,155]]),
  map('budget-club','Club Green',[[0,150],[175,150],[285,35],[210,-110],[65,-130],[-55,-215],[-210,-145],[-260,15],[-155,135]]),
  map('rotary-arc','Apex Arc',[[0,220],[220,220],[365,145],[400,10],[310,-110],[150,-145],[35,-255],[-135,-270],[-295,-185],[-350,-40],[-285,105],[-145,205]]),
  map('v-foundry','Foundry Sprint',[[0,180],[280,180],[395,100],[380,-35],[260,-85],[235,-205],[70,-255],[-175,-230],[-295,-125],[-270,55],[-140,175]]),
  map('v-heritage','Heritage Park',[[0,235],[300,235],[405,155],[360,45],[245,5],[285,-130],[190,-245],[-30,-265],[-220,-190],[-340,-50],[-295,115],[-140,225]]),
  map('v-revway','Revway Circuit',[[0,180],[320,180],[440,70],[400,-65],[240,-100],[145,-245],[-35,-280],[-200,-200],[-300,-90],[-370,30],[-250,150],[-110,180]]),
  map('v-cathedral','Cathedral Run',[[0,230],[275,230],[410,125],[450,-45],[325,-170],[150,-145],[30,-265],[-150,-285],[-325,-175],[-375,15],[-275,160],[-135,225]]),
  map('w-bank','Four Bank Ring',[[0,220],[330,220],[490,115],[455,-50],[290,-135],[160,-110],[65,-270],[-125,-325],[-320,-205],[-365,-35],[-280,140],[-130,210]],{relief:.18}),
  map('inline-school','Sakura School',[[0,180],[190,180],[310,75],[270,-55],[135,-100],[45,-215],[-90,-215],[-190,-105],[-280,-20],[-225,120],[-110,175]],{trees:'cedar'}),
  map('inline-weave','Ribbon Esses',[[0,225],[210,225],[335,145],[325,35],[210,-15],[240,-130],[110,-225],[-20,-155],[-145,-225],[-285,-145],[-310,10],[-220,150],[-110,215]],{trees:'cedar'}),
  map('inline-east','East Garden',[[0,195],[235,195],[360,90],[300,-25],[180,-55],[100,-175],[-35,-230],[-175,-185],[-240,-60],[-345,25],[-265,155],[-125,190]],{trees:'cedar'}),
  map('inline-horizon','Horizon Bend',[[0,225],[245,225],[380,110],[345,-40],[220,-85],[190,-220],[25,-280],[-145,-220],[-290,-260],[-385,-110],[-335,55],[-240,175],[-110,220]],{trees:'cedar'}),
  map('flat-lowland','Lowland Loop',[[0,190],[200,190],[305,100],[290,-35],[175,-100],[55,-215],[-90,-185],[-205,-225],[-310,-105],[-285,55],[-155,170]],{relief:.16}),
  map('flat-needle','Needle Grove',[[0,220],[210,220],[315,110],[270,5],[155,-35],[170,-165],[45,-245],[-85,-175],[-205,-240],[-320,-115],[-285,55],[-160,190]],{relief:.22}),
  map('flat-valley','Boxer Valley',[[0,240],[230,240],[365,130],[320,10],[205,-30],[230,-165],[110,-275],[-30,-220],[-160,-290],[-310,-180],[-370,-25],[-285,110],[-155,225]],{relief:.3}),
  map('flat-ridge','Evergreen Ridge',[[0,220],[225,220],[360,120],[385,-25],[265,-135],[145,-115],[30,-245],[-130,-270],[-265,-175],[-250,-35],[-360,65],[-270,170],[-125,215]],{relief:.38}),
  // Original routes inspired by each reference's driving character. No traced outlines.
  map('rotary-loire','Loire Valley Straight',[[0,390],[160,390],[245,355],[270,275],[225,215],[175,160],[210,80],[315,-20],[415,-125],[445,-185],[405,-235],[455,-310],[540,-420],[565,-510],[490,-555],[345,-505],[205,-420],[65,-345],[-15,-280],[-55,-335],[-130,-295],[-175,-180],[-255,-105],[-340,-115],[-410,-35],[-395,75],[-335,125],[-350,205],[-265,275],[-165,295],[-115,355],[-55,390]],{subtitle:'Long valley straights, offset chicanes and a flowing return',trees:'cedar',relief:.08,banking:5}),
  map('v-temple','Temple of Speed',[[0,350],[220,350],[365,340],[405,300],[385,250],[425,205],[425,85],[385,-35],[315,-100],[230,-145],[120,-250],[35,-345],[-25,-345],[-55,-290],[-120,-295],[-175,-235],[-165,-150],[-135,-75],[-170,-25],[-205,25],[-155,85],[-175,145],[-220,225],[-200,305],[-115,350]],{subtitle:'Extended power straights, revised chicanes and a broad final bend',trees:'cedar',banking:4}),
  map('w-crimson','Crimson Hill Circuit',[[0,300],[170,300],[245,285],[255,225],[210,190],[185,120],[220,60],[295,10],[330,-75],[425,-205],[535,-335],[530,-400],[460,-425],[420,-370],[345,-350],[300,-415],[205,-430],[110,-355],[130,-265],[215,-210],[190,-135],[75,-115],[-45,-150],[-170,-140],[-215,-55],[-180,45],[-100,90],[-105,155],[-180,190],[-220,265],[-145,305]],{subtitle:'A rising hill complex, fast hillside sweepers and a revised final chicane',weather:'alpine',soil:'#995c53',grass:'#68764a',lightGrass:'#a69a6a',relief:.62,banking:7}),
  map('inline-rising','Rising Sun Crossover',[[-300,240],[-100,240],[80,230],[170,180],[155,100],[65,50],[0,0],[-50,-50],[-80,-160],[-30,-270],[120,-340],[300,-360],[420,-300],[395,-200],[295,-160],[240,-105],[175,-45],[85,-15],[0,0],[-90,20],[-165,80],[-240,40],[-320,90],[-390,125],[-410,210]],{subtitle:'Reworked esses, a shorter hairpin and a raised crossover',trees:'cedar',banking:4,bridge:{since:.20,until:.345,height:10}}),
  map('flat-blackforest','Black Forest Gauntlet',[[0,390],[185,390],[365,345],[505,265],[560,140],[520,50],[430,20],[465,-70],[405,-135],[305,-110],[270,-205],[340,-265],[285,-355],[170,-330],[115,-425],[-15,-455],[-105,-375],[-215,-420],[-310,-335],[-285,-240],[-395,-220],[-465,-305],[-550,-235],[-535,-115],[-455,-55],[-495,40],[-395,100],[-330,35],[-240,80],[-250,175],[-355,220],[-330,305],[-210,345],[-115,390]],{subtitle:'A longer forest gauntlet of crests, compact bends and changing-radius turns',weather:'mist',grass:'#566d43',lightGrass:'#829465',relief:.72,banking:8}),
];
export const ENGINE_SERIES = ['rotary','v','w','inline','flat'];
export const CHAMPIONSHIPS = {
  rotary:{id:'rotary',name:'Rotary Series',engine:'rotary',laps:3,maps:['rotary-flow','rotary-crescent','rotary-ribbon','rotary-arc','rotary-loire']},
  v:{id:'v',name:'V-Series',engine:'v',laps:3,maps:['v-foundry','v-heritage','v-revway','v-cathedral','v-temple']},
  w:{id:'w',name:'W-Series',engine:'w',laps:3,maps:['w-launch','w-express','w-summit','w-bank','w-crimson']},
  inline:{id:'inline',name:'Inline Series',engine:'inline',laps:3,maps:['inline-school','inline-weave','inline-east','inline-horizon','inline-rising']},
  flat:{id:'flat',name:'Flat Series',engine:'flat',laps:3,maps:['flat-lowland','flat-needle','flat-valley','flat-ridge','flat-blackforest']},
  budget:{id:'budget',name:'Budget Cup',budget:25000,maps:['budget-meadow','budget-orchard','budget-club']},
};
export const COMPETITIVE_EVENTS = {
  drag201:{id:'drag201',mode:'drag',name:'Drag / 201 m',distance:201,maps:['drag-strip'],entryFee:200,prize:400,reward:'Entry: 200 DC / Winner: 400 DC'},
  drag402:{id:'drag402',mode:'drag',name:'Drag / 402 m',distance:402,maps:['drag-strip'],entryFee:300,prize:500,reward:'Entry: 300 DC / Winner: 500 DC'},
  rallycross:{id:'rallycross',mode:'rallycross',name:'Rallycross',laps:4,maps:['rx-quarry','rx-harbor'],reward:'Podium: 600 / 400 / 250 DC'},
  ...Object.fromEntries(Object.values(CHAMPIONSHIPS).map(s=>[s.id,{...s,mode:'championship',laps:s.laps??2,reward:'Series podium: 3,000 / 2,000 / 1,000 DC + round purse'}])),
};
export const SERIES_POINTS=[10,8,6,4,2,1];
export const ROUND_TARGETS=[[.8,.9],[.9,1],[.95,1.05]];
export const championshipTargets=(id,round)=>CHAMPIONSHIPS[id]?.engine
  ? [[.8,.9],[.85,.95],[.9,1],[.925,1.025],[.95,1.05]][round]
  : ROUND_TARGETS[round];
export function championshipOpponents(id,round) {
  const progress=round/Math.max(1,CHAMPIONSHIPS[id].maps.length-1);
  return {skill:.58+.38*progress,cornering:13.6+3.4*progress,pace:1};
}
export const competitiveEvent=id=>COMPETITIVE_EVENTS[id]??null;
