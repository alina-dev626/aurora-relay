// AURORA RELAY — original data tables. Counts here are the title spec.
export const BIOMES = [
  { id:'tundra', name:'Aurora Tundra', sky:['#07142e','#123a5e','#1d6a6e'], ground:'#dfe9f2', far:'#274b73', near:'#16283f', prop:'pine', accent:'#5ff2c0' },
  { id:'icelake', name:'Ice Lake', sky:['#0a1a3a','#1b4a73','#3d8fa8'], ground:'#cfeaf4', far:'#3a6d94', near:'#1d3d5c', prop:'ice', accent:'#8fe8ff' },
  { id:'pine', name:'Pine Canyon', sky:['#081c2c','#14424a','#2a7a62'], ground:'#27483c', far:'#1d4a44', near:'#0f2c28', prop:'pine', accent:'#7dffb0' },
  { id:'volcano', name:'Volcano Ashfield', sky:['#1c1026','#47243e','#8a4a3a'], ground:'#4a3a3c', far:'#5c3644', near:'#2c1e26', prop:'rock', accent:'#ffb35c' },
  { id:'whalebay', name:'Whale Bay Coast', sky:['#071a38','#164a7a','#2a8aa8'], ground:'#1d5a7a', far:'#245a80', near:'#12344e', prop:'wave', accent:'#6ce8ff' },
  { id:'snowvillage', name:'Snowfield Villages', sky:['#0c1838','#284a7a','#5a7aa8'], ground:'#eef2f8', far:'#46648c', near:'#24344e', prop:'house', accent:'#ffd98a' },
  { id:'cloudsea', name:'Cloud-Sea Plateau', sky:['#101038','#34347a','#6a5aa8'], ground:'#cfd4ee', far:'#4a4a8c', near:'#2a2a56', prop:'cloud', accent:'#c8a8ff' },
  { id:'polarcity', name:'Polar Night City', sky:['#050a24','#14204e','#2a3a7a'], ground:'#1a2438', far:'#22305c', near:'#0e1628', prop:'city', accent:'#ffe28a' },
];

export const AIRCRAFT = [
  { id:'moth', name:'Moth Courier', desc:'Light, nimble, forgiving rings', speed:96, climb:520, turn:0.85, hull:80, tol:1.25, color:'#ffd98a' },
  { id:'tern', name:'Tern Seaplane', desc:'Balanced bay runner', speed:108, climb:560, turn:0.75, hull:95, tol:1.1, color:'#8fe8ff' },
  { id:'lynx', name:'Lynx Relay', desc:'Fast aurora chaser', speed:128, climb:640, turn:0.68, hull:85, tol:0.95, color:'#5ff2c0' },
  { id:'bear', name:'Bear Freighter', desc:'Slow, tough, huge seed hold', speed:88, climb:440, turn:0.55, hull:140, tol:1.05, color:'#ffb35c' },
  { id:'comet', name:'Comet Prototype', desc:'Very fast, fragile, tight rings', speed:145, climb:760, turn:0.8, hull:65, tol:0.82, color:'#ff9ad5' },
];

// effect: [stat, amount] — stats aggregate in main.js
export const REFITS = [
  ['Aurora Sail','current','+40% aurora-current score & lift'],['Seed Capacitor','seed','+25% light-seed charge per ring'],
  ['Static Mesh','shield','Static clouds hurt 40% less'],['Wide Halo Lens','tol','+18% ring tolerance'],
  ['Turbo Fan','speed','+8% cruise speed'],['Feather Ailerons','turn','+15% turn rate'],
  ['Climb Prop','climb','+15% climb rate'],['Reinforced Spar','hull','+20 hull'],
  ['Combo Antenna','combo','Combo decays 50% slower'],['Lantern Array','score','+10% all score'],
  ['Current Rudder','current','+40% aurora-current score & lift'],['Deep Seed Tank','seed','+25% light-seed charge per ring'],
  ['Faraday Skin','shield','Static clouds hurt 40% less'],['Halo Guide','tol','+18% ring tolerance'],
  ['Boost Injector','boost','+25% boost power'],['Gyroscopic Trim','turn','+15% turn rate'],
  ['Thermal Wing','climb','+15% climb rate'],['Ice Plating','hull','+20 hull'],
  ['Radio Clarifier','combo','Combo decays 50% slower'],['Village Beacon','score','+10% all score'],
  ['Aurora Keel','current','+40% aurora-current score & lift'],['Prism Collector','seed','+25% light-seed charge per ring'],
  ['Grounding Tail','shield','Static clouds hurt 40% less'],['Star Chart','score','+10% all score'],
].map(([name,stat,desc],i)=>({ id:'refit'+i, name, stat, desc }));

export const FEATS = [
  'First Light','Ring Runner','Perfect Route','Aurora Surfer','Current Master','Static Dodger',
  'Village Lighter','Constellation Friend','Night Owl','Storm Piercer','Front Breaker','Seed Keeper',
  'Combo x5','Combo x10','Speed Demon','Low Flyer','High Flyer','Cockpit Pilot','Trial Finisher',
  'Trial Sprinter','Free Spirit','Refit Collector','Full Hangar','Eight Skies','Half the North',
  'All 24 Routes','Unscratched','Aurora Legend',
].map((name,i)=>({ id:'feat'+i, name }));

const VILLAGES = ['Kittila','Sodankyla','Inari','Utsjoki','Karasjok','Alta','Troms','Narvik','Kiruna','Jokkmokk','Arjeplog','Lycksele','Rovaniemi','Kemijarvi','Kuusamo','Salla','Muonio','Enontekio','Kautokeino','Hammerfest','Vardo','Murmansk Road','Lovozero','Teriberka'];
const KEEPERS = ['Aila','Mikael','Sanna','Eero','Noora','Pekka','Liisa','Olli','Aino','Juhani','Marja','Antti'];
const CARGO = ['a light-seed for the harbour lamps','a light-seed for the school windows','a light-seed for the clinic sign','a light-seed for the ice-road markers','a light-seed for the chapel bell tower','a light-seed for the market square'];
export const ROUTES = VILLAGES.map((village,i)=>{
  const front = [5,11,17,23].includes(i);
  const rings = 6 + (i % 4) + (front?2:0);
  const biome = BIOMES[i % 8];
  return {
    idx:i, village, biome:i%8, front, rings,
    title: front ? `STATIC FRONT ${[5,11,17,23].indexOf(i)+1} — ${village}` : `Route ${i+1} — ${village}`,
    keeper: KEEPERS[i % KEEPERS.length],
    cargo: CARGO[i % CARGO.length],
    par: Math.round(rings * 7.5 + (front?14:0)),
    briefing: `${village} has gone dark under the polar night. Carry ${CARGO[i%CARGO.length]} across the ${biome.name}, thread every halo ring to charge the seed, ride the aurora currents, and keep clear of static clouds${front?' — a static front is crossing this route':''}.`,
    radio: [
      `${KEEPERS[i%KEEPERS.length]} (${village}): "Relay, we can see your lantern. The whole village is watching the sky."`,
      `Tower: "Aurora current is running ${i%2?'east':'west'} of the rings tonight. Ride it if you can."`,
      `${KEEPERS[(i+3)%KEEPERS.length]}: "Static clouds on the scope — they will scramble your radio and your combo."`,
    ],
  };
});
export const TRIAL_RINGS = 72;
