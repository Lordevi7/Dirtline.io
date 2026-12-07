import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeProfile, resetCareerProgress, vehicleTune, EVENTS } from '../src/profile.js';
import { applyCrewResult, recruitTeammate, renameTeam, selectRivalChallenge, teamDrivers, teamStandings, RIVALS } from '../src/career-crew.js';
import { DEFAULT_LIVERY, normalizeLivery, setLivery, wheelColor } from '../src/livery.js';
import { DRIVERS, makeRace } from '../src/race.js';
import { Circuit, COURSES } from '../src/track.js';
let serial = 0;
const result = extra => ({ id: 'test-' + (++serial), finished: true, level: null, order: [0,1,2,3,4,5], contacts: 0, offTrack: 0, challenge: null, teammate: null, ...extra });
const loaded = profile => normalizeProfile(JSON.parse(JSON.stringify(profile)));

test('old profiles migrate livery, rivalry and team fields without changing inventory or Career', () => {
  const raw = { credits: 1234, number: '08', owned: { engine: 3 }, equipped: { engine: 2 }, records: [{ rank: 1, course: 0, time: 200, stars: 3 }] };
  const p = normalizeProfile(raw);
  assert.equal(p.credits,1234); assert.equal(p.equipped.engine,2); assert.equal(p.records[0].rank,1);
  assert.deepEqual(p.livery,DEFAULT_LIVERY); assert.equal(p.team.teammate,null); assert.equal(p.team.results.length,60);
  assert.equal(p.rivalry.records.cruz.wins,0); assert.deepEqual(loaded(p),p);
});
test('free livery options persist, validate atomically and leave vehicle performance unchanged', () => {
  const p=normalizeProfile(null), tune=vehicleTune(p.equipped,p.engineType);
  assert.ok(setLivery(p,{stripe:'twin',decal:'bolt',wheel:'accent',numberStyle:'outline',stripeColor:'#12AB34'}));
  assert.equal(p.livery.stripeColor,'#12ab34'); assert.equal(wheelColor({livery:p.livery,accent:'#ffffff'}),'#12ab34');
  const before=structuredClone(p.livery);
  for(const patch of [{stripe:'missing'},{wheel:'gold',decal:'<img>'},{constructor:'bad'},JSON.parse('{"__proto__":"bad"}'),{stripeColor:'red'},[]]) assert.equal(setLivery(p,patch),false);
  assert.deepEqual(p.livery,before); assert.equal(p.credits,0); assert.deepEqual(vehicleTune(p.equipped,p.engineType),tune);
  assert.deepEqual(loaded(p).livery,before); assert.deepEqual(normalizeLivery({stripe:99,wheel:null}),DEFAULT_LIVERY);
  assert.ok(setLivery(p,{...DEFAULT_LIVERY})); assert.deepEqual(p.livery,DEFAULT_LIVERY);
});
test('rival records track recurring identities independently of grid and only completed solo races count',()=>{
  const p=normalizeProfile(null); selectRivalChallenge(p,'cruz');
  for(const extra of [{qualifying:true},{multiplayer:true},{finished:false},{order:[0,1,2,3,4,4]},{level:60},{level:-1}]) assert.equal(applyCrewResult(p,result({challenge:'cruz',...extra})),null);
  assert.equal(p.rivalry.records.cruz.wins,0);
  const race=result({challenge:'cruz',order:[2,0,5,1,3,4]});
  assert.equal(applyCrewResult(p,race).messages.length,1);assert.equal(p.credits,350);
  assert.equal(p.rivalry.records.cruz.wins,1);assert.equal(p.rivalry.records.vale.losses,1);
  assert.equal(applyCrewResult(p,race),null); assert.equal(p.credits,350);
  assert.equal(p.rivalry.active,null);assert.deepEqual(loaded(p),p);
});
test('rival challenge chains pay once, preserve paused progress, and enforce clean duel metrics',()=>{
  let p=normalizeProfile(null);
  selectRivalChallenge(p,'cruz');applyCrewResult(p,result({challenge:'cruz'}));
  selectRivalChallenge(p,'cruz');applyCrewResult(p,result({challenge:'cruz'}));
  assert.equal(p.rivalry.records.cruz.progress,1);
  selectRivalChallenge(p,'vale');applyCrewResult(p,result({challenge:'vale',order:[1,0,2,3,4,5]}));
  assert.equal(p.rivalry.records.cruz.progress,1);assert.equal(p.rivalry.records.cruz.streak,0);
  p=loaded(p);selectRivalChallenge(p,'cruz');applyCrewResult(p,result({challenge:'cruz'}));
  assert.equal(p.rivalry.records.cruz.stage,2);selectRivalChallenge(p,'cruz');
  for(const extra of [{contacts:1},{offTrack:3},{offTrack:NaN},{contacts:undefined}]) applyCrewResult(p,result({challenge:'cruz',...extra}));
  assert.equal(p.rivalry.records.cruz.stage,2);
  applyCrewResult(p,result({challenge:'cruz'}));assert.equal(p.rivalry.records.cruz.stage,3);
  assert.equal(selectRivalChallenge(p,'cruz'),false);const credits=p.credits;
  applyCrewResult(p,result({challenge:'cruz'}));assert.equal(p.credits,credits);
});
test('recruitment charges once, provides a free starter, pauses teammate rivalries and persists',()=>{
  const p=normalizeProfile(null);assert.equal(recruitTeammate(p,'cruz'),false);assert.equal(recruitTeammate(p,'missing'),false);
  assert.ok(selectRivalChallenge(p,'wynn'));assert.ok(recruitTeammate(p,'wynn'));assert.equal(p.credits,0);assert.equal(p.rivalry.active,null);
  assert.equal(selectRivalChallenge(p,'wynn'),false);p.credits=1500;assert.ok(recruitTeammate(p,'rook'));assert.equal(p.credits,0);
  assert.ok(recruitTeammate(p,'wynn'));assert.ok(recruitTeammate(p,'rook'));assert.equal(p.credits,0);
  assert.equal(loaded(p).team.teammate,'rook');assert.equal(new Set(p.team.recruits).size,2);
  assert.ok(recruitTeammate(p,null));assert.ok(selectRivalChallenge(p,'rook'));
});
test('team name validates and matching colors preserve teammate number, physics and source drivers',()=>{
  const p=normalizeProfile(null);assert.ok(renameTeam(p,' Gravel Works '));assert.equal(p.team.name,'Gravel Works');
  for(const name of ['', '---','<script>', 'A'.repeat(25), null])assert.equal(renameTeam(p,name),false);
  recruitTeammate(p,'wynn');const before=structuredClone(DRIVERS), liver={paint:'#102030',accent:'#aabbcc',ink:'#010203',body:'ravager',number:'99',livery:{...DEFAULT_LIVERY,stripe:'slash'}};
  const drivers=teamDrivers(DRIVERS,p,liver);assert.equal(drivers[4].number,'63');assert.equal(drivers[4].paint,'#102030');assert.equal(drivers[4].body,undefined);
  assert.equal(drivers[4].team,0);assert.match(drivers[4].style,/Teammate/);assert.deepEqual(DRIVERS,before);
  const track=new Circuit(COURSES[0]), solo=makeRace(track), team=makeRace(track,{drivers});
  assert.deepEqual(team.cars[4].tune,solo.cars[4].tune);assert.equal(team.cars.length,6);
});
test('both actual finishing positions score in Career and replayed rounds only award the improvement',()=>{
  const p=normalizeProfile(null);recruitTeammate(p,'wynn');
  const first=result({level:0,teammate:'wynn',order:[0,4,1,2,3,5]});
  const a=applyCrewResult(p,first);assert.deepEqual(a.team,{earned:175,points:175,teammateRank:2});
  assert.equal(p.rivalry.records.wynn.wins,0);
  assert.equal(teamStandings(p,1).rounds,1);assert.equal(teamStandings(p,1).rows[0].points,175);
  assert.equal(applyCrewResult(p,result({level:0,teammate:'wynn',order:[0,4,1,2,3,5]})).team.earned,0);
  applyCrewResult(p,result({level:1,teammate:'wynn',order:[1,2,0,4,3,5]}));assert.equal(teamStandings(p,1).rows.find(r=>r.id===0).points,285);
  const improved=applyCrewResult(p,result({level:1,teammate:'wynn',order:[0,4,1,2,3,5]}));assert.equal(improved.team.earned,65);
  assert.equal(teamStandings(p,1).rows.find(r=>r.id===0).points,350);assert.equal(teamStandings(p,2).rounds,0);
  const board=teamStandings(p,1);assert.equal(board.rows.reduce((sum,r)=>sum+r.points,0),2*355);
  assert.deepEqual(teamStandings(loaded(p),1),board);
});
test('Quick Race, qualification, unsigned snapshots and past solo results cannot create team points',()=>{
  const p=normalizeProfile(null);applyCrewResult(p,result({level:0}));recruitTeammate(p,'wynn');assert.equal(teamStandings(p,1).rounds,0);
  for(const extra of [{level:null},{level:0,qualifying:true},{level:0,multiplayer:true},{level:0,teammate:'rook'}]) applyCrewResult(p,result({teammate:'wynn',...extra}));
  assert.equal(teamStandings(p,1).rounds,0);
  applyCrewResult(p,result({level:10,teammate:'wynn',order:[0,4,1,2,3,5]}));assert.equal(teamStandings(p,2).rounds,1);
  p.credits=1500;recruitTeammate(p,'rook');assert.equal(teamStandings(p,2).rows.find(r=>r.id===0).points,175);
  resetCareerProgress(p);assert.equal(teamStandings(p,2).rounds,0);assert.equal(p.team.teammate,'rook');assert.ok(p.team.recruits.includes('wynn'));assert.ok(p.rivalry.records.cruz.wins>0);
});
test('malformed crew save data is bounded, ignores unowned teammates and never trusts cached scores',()=>{
  const p=normalizeProfile({team:{name:'<script>',teammate:'cruz',recruits:['wynn','wynn','bad'],results:[{teammate:'wynn',order:[0,4,1,2,3,5],points:[9999]}, {teammate:'cruz',order:[0,1,2,3,4,5]}, {teammate:'wynn',order:[0,0,1,2,3,4]}]},rivalry:{active:'missing',records:{cruz:{wins:Infinity,losses:-2,stage:99,progress:99}}}});
  assert.equal(p.team.name,'Trail Works');assert.equal(p.team.teammate,null);assert.deepEqual(p.team.recruits,['wynn']);assert.equal(teamStandings(p,1).rounds,1);
  assert.equal(teamStandings(p,1).rows.find(r=>r.id===0).points,175);assert.equal(p.rivalry.records.cruz.wins,0);assert.equal(p.rivalry.records.cruz.stage,3);assert.deepEqual(loaded(p),p);
});
