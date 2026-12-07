import * as THREE from 'three';
import { bakeStatic, placard } from './art.js';
import { EVENTS, PALETTES } from './profile.js';
import { garageAwards, LIGHTING_THEMES } from './experience.js';
function clear(group){const geometries=new Set(),materials=new Set();group.traverse(mesh=>{if(mesh.isMesh){geometries.add(mesh.geometry);materials.add(mesh.material);}});group.clear();for(const g of geometries)g.dispose();for(const m of materials){m.map?.dispose();m.dispose();}}
export function createGarageStyling(scene) {
  const root=new THREE.Group();root.name='garage-personalization';scene.add(root);
  const lights=[],accents=new Set();scene.traverse(object=>{if(object.isLight)lights.push({object,color:object.color.clone(),intensity:object.intensity});if(object.isMesh&&object.material.isMeshBasicMaterial&&[0x91d9eb,0xbbe7f3].includes(object.material.color.getHex()))accents.add(object.material);});
  const accentDefaults=new Map([...accents].map(material=>[material,material.color.clone()]));let key='';
  const box=(group,material,w,h,d,x,y,z)=>{const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);mesh.position.set(x,y,z);mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);return mesh;};
  const material=(color,metalness=.15)=>new THREE.MeshStandardMaterial({color,roughness:.5,metalness});
  return {root,update(profile){
    const style=profile.garageStyle,theme=LIGHTING_THEMES.find(t=>t.id===style.lighting),awards=garageAwards(profile,EVENTS);
    for(const item of lights){item.object.intensity=item.intensity*style.brightness/100;item.object.color.copy(style.lighting==='workshop'?item.color:new THREE.Color(item.object.isDirectionalLight&&item.object.shadow?theme.key:theme.fill));}
    for(const item of accents)item.color.copy(style.lighting==='workshop'?accentDefaults.get(item):new THREE.Color(theme.accent));
    const next=[style.banner,style.decor,style.trophies,profile.team.name,profile.palette,JSON.stringify(awards)].join('/');if(next===key)return;key=next;clear(root);root.userData.awards=awards.map(a=>a.id);root.userData.style={...style};
    const charcoal=material('#1b272b'),steel=material('#626e72',.6),accent=material(PALETTES[profile.palette].accent);
    if(style.banner!=='factory'){
      const type=style.banner==='champion'&&!awards.length?'factory':style.banner;
      const banner=new THREE.Mesh(new THREE.PlaneGeometry(7.3,1.62),placard(1536,320,(ctx,w,h)=>{
        ctx.fillStyle='#11251e';ctx.fillRect(0,0,w,h);ctx.fillStyle=PALETTES[profile.palette].accent;ctx.fillRect(0,h-15,w,15);
        if(type==='checker')for(let row=0;row<4;row++)for(let col=0;col<5;col++){ctx.fillStyle=(row+col)%2?'#18271f':'#e9eee3';ctx.fillRect(col*40,row*40,40,40);ctx.fillRect(w-200+col*40,row*40,40,40);}
        ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#f4f6e8';ctx.font='italic 900 92px Arial';ctx.fillText(type==='team'?profile.team.name.toUpperCase():type==='champion'?'CHAMPION GARAGE':'DIRTLINE RACING',w/2,h*.46,w*.83);
        ctx.font='bold 24px Arial';ctx.fillStyle=PALETTES[profile.palette].accent;ctx.fillText(type==='champion'?awards.length+' '+(awards.length===1?'TROPHY':'TROPHIES')+' / EARNED ON TRACK':'YOUR WORKSHOP / YOUR GRID',w/2,h*.77);
      },true));banner.rotation.y=Math.PI;banner.position.set(1.05,3.10,5.08);root.add(banner);
    }
    if(style.trophies){
      const visible=awards.slice(-9),rows=Math.max(1,Math.ceil(visible.length/3));
      for(let row=0;row<rows;row++)box(root,charcoal,2.8,.10,.65,-4.55,1.22+row*.8,4.75);
      visible.forEach((award,index)=>{
        const x=-4.55+((index%3)-(Math.min(3,visible.length)-1)/2)*.8,y=1.31+Math.floor(index/3)*.8,z=4.65,gold=material(award.color,.75);
        box(root,charcoal,.36,.08,.29,x,y,z);box(root,gold,.12,.20,.12,x,y+.14,z);
        const cup=new THREE.Mesh(new THREE.CylinderGeometry(.20,.095,.23,16,1,true),gold);cup.position.set(x,y+.34,z);root.add(cup);
        for(const side of [-1,1]){const handle=new THREE.Mesh(new THREE.TorusGeometry(.10,.018,6,16,Math.PI*1.5),gold);handle.position.set(x+side*.18,y+.33,z);handle.rotation.z=side*Math.PI/2;root.add(handle);}
        const label=new THREE.Mesh(new THREE.PlaneGeometry(.65,.17),placard(320,80,(ctx,w,h)=>{ctx.fillStyle='#14201c';ctx.fillRect(0,0,w,h);ctx.fillStyle=award.color;ctx.font='bold 24px Arial';ctx.textAlign='center';ctx.fillText(award.name,w/2,48);},true));label.position.set(x,y-.05,4.39);label.rotation.y=Math.PI;root.add(label);
      });
      if(!visible.length){const sign=new THREE.Mesh(new THREE.PlaneGeometry(2.6,.55),placard(640,136,(ctx,w,h)=>{ctx.fillStyle='#18251e';ctx.fillRect(0,0,w,h);ctx.fillStyle='#c5d5b8';ctx.font='bold 30px Arial';ctx.textAlign='center';ctx.fillText('YOUR TROPHIES BELONG HERE',w/2,57);ctx.font='20px Arial';ctx.fillText('Clear a Career season or win an Enduro',w/2,98);},true));sign.position.set(-4.55,1.72,4.85);sign.rotation.y=Math.PI;root.add(sign);}
    }
    if(style.decor==='race-day'){
      const rubber=material('#172024');for(const x of [4.8,5.65])for(let i=0;i<3;i++){const tyre=new THREE.Mesh(new THREE.TorusGeometry(.32,.12,8,20),rubber);tyre.rotation.x=Math.PI/2;tyre.position.set(x,.13+i*.25,3.35);root.add(tyre);}
      for(const x of [-5.9,5.9]){box(root,steel,.04,2.5,.04,x,1.25,2.7);const flag=new THREE.Mesh(new THREE.PlaneGeometry(.9,.6),placard(320,200,(ctx,w,h)=>{for(let r=0;r<5;r++)for(let c=0;c<8;c++){ctx.fillStyle=(r+c)%2?'#172324':'#e9eee3';ctx.fillRect(c*w/8,r*h/5,w/8,h/5);}},true));flag.position.set(x+.45,2.12,2.7);flag.rotation.y=Math.PI;root.add(flag);}
    }else if(style.decor==='lounge'){
      for(const x of [4.5,5.6]){box(root,charcoal,.85,.44,.83,x,.45,3.8);box(root,accent,.86,.75,.16,x,.97,4.14);box(root,accent,.82,.12,.72,x,.72,3.79);}
      const green=material('#527b46'),pot=material('#aa7755');box(root,pot,.45,.46,.45,6.5,.23,3.7);
      for(let i=0;i<7;i++){const leaf=new THREE.Mesh(new THREE.SphereGeometry(.23,8,6),green);leaf.scale.set(.5,2.5,.5);leaf.position.set(6.5+Math.sin(i)*.22,.85+(i%2)*.15,3.7+Math.cos(i)*.22);leaf.rotation.z=Math.sin(i)*.5;root.add(leaf);}
    }
    bakeStatic(root);
  }};
}
