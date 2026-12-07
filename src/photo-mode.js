import * as THREE from 'three';
const MOVE_KEYS=new Set(['KeyW','KeyA','KeyS','KeyD','KeyR','KeyF','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','ShiftLeft','ShiftRight']);
export function photoFilename(date=new Date()) { return 'dirtline-photo-'+date.toISOString().replaceAll(':','-').replace(/\.\d+Z$/,'')+'.png'; }
export function createPhotoMode({canvas,renderer,camera,render,groundHeight=()=>0,onExit=()=>{}}) {
  const panel=document.getElementById('photo-controls'),restore=document.getElementById('photo-show-controls');
  const status=document.getElementById('photo-status'),fov=document.getElementById('photo-fov');
  const keys=new Set(),angle=new THREE.Euler(0,0,0,'YXZ'),forward=new THREE.Vector3(),right=new THREE.Vector3(),delta=new THREE.Vector3();
  let active=false,hidden=false,drag=null,saved=null,origin=new THREE.Vector3(),busy=false;
  function showControls(value){hidden=!value;panel.hidden=hidden;restore.hidden=!hidden;}
  function reset(){if(!saved)return;camera.position.copy(saved.position);camera.quaternion.copy(saved.quaternion);angle.setFromQuaternion(camera.quaternion,'YXZ');camera.fov=Number(fov.value);camera.updateProjectionMatrix();}
  function exit(){if(!active||busy)return;active=false;keys.clear();drag=null;panel.hidden=true;restore.hidden=true;canvas.classList.remove('photo-active');camera.position.copy(saved.position);camera.quaternion.copy(saved.quaternion);camera.fov=saved.fov;camera.updateProjectionMatrix();onExit();}
  async function capture(){
    if(!active||busy)return;busy=true;status.textContent='Preparing PNG...';
    const pixelRatio=renderer.getPixelRatio(),size=renderer.getSize(new THREE.Vector2());
    const scale=Number(document.getElementById('photo-resolution').value);
    try{
      if(scale===2){renderer.setPixelRatio(pixelRatio*2);renderer.setSize(size.x,size.y,false);}
      render();const blob=await new Promise((resolve,reject)=>{try{canvas.toBlob(value=>value?resolve(value):reject(Error('Could not encode PNG.')),'image/png');}catch(error){reject(error);}});
      const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=photoFilename();link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);status.textContent='PNG download requested. No HUD is included.';
    }catch(error){status.textContent='Screenshot unavailable: '+error.message;}
    finally{if(scale===2){renderer.setPixelRatio(pixelRatio);renderer.setSize(size.x,size.y,false);render();}busy=false;}
  }
  document.getElementById('photo-exit').addEventListener('click',exit);
  document.getElementById('photo-home').addEventListener('click',reset);
  document.getElementById('photo-hide-controls').addEventListener('click',()=>showControls(false));restore.addEventListener('click',()=>showControls(true));
  document.getElementById('photo-capture').addEventListener('click',capture);
  fov.addEventListener('input',()=>{camera.fov=Number(fov.value);camera.updateProjectionMatrix();document.getElementById('photo-fov-value').textContent=fov.value+' deg';});
  window.addEventListener('keydown',event=>{
    if(!active||event.ctrlKey||event.metaKey||event.altKey)return;
    if(MOVE_KEYS.has(event.code)){if(event.target.matches('input,select'))return;keys.add(event.code);event.preventDefault();event.stopImmediatePropagation();}
    else if(!event.repeat&&['Escape','KeyH','KeyP','Enter'].includes(event.code)&&!event.target.matches('select')&&(event.code!=='Enter'||!event.target.matches('button,input'))){
      event.preventDefault();event.stopImmediatePropagation();if(event.code==='Escape')exit();else if(event.code==='KeyH')showControls(hidden);else if(event.code==='KeyP'||event.code==='Enter'&&!event.target.matches('button,input'))capture();
    }
  });
  window.addEventListener('keyup',event=>keys.delete(event.code));window.addEventListener('blur',()=>{keys.clear();drag=null;});
  canvas.addEventListener('pointerdown',event=>{if(!active||event.button!==0||drag)return;drag={id:event.pointerId,x:event.clientX,y:event.clientY};canvas.setPointerCapture(event.pointerId);});
  canvas.addEventListener('pointermove',event=>{if(!active||drag?.id!==event.pointerId)return;angle.y-=(event.clientX-drag.x)*.004;angle.x=THREE.MathUtils.clamp(angle.x-(event.clientY-drag.y)*.004,-1.5,1.5);drag.x=event.clientX;drag.y=event.clientY;});
  canvas.addEventListener('lostpointercapture',()=>{drag=null;});
  canvas.addEventListener('wheel',event=>{if(!active)return;event.preventDefault();camera.getWorldDirection(forward);camera.position.addScaledVector(forward,-Math.sign(event.deltaY)*.8);},{passive:false});
  for(const button of document.querySelectorAll('[data-photo-move]')){
    button.addEventListener('pointerdown',event=>{if(!active)return;event.preventDefault();keys.add(button.dataset.photoMove);button.setPointerCapture(event.pointerId);});
    for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,()=>keys.delete(button.dataset.photoMove));
  }
  return {
    get active(){return active;},
    enter(){if(active)return;active=true;saved={position:camera.position.clone(),quaternion:camera.quaternion.clone(),fov:camera.fov};origin.copy(camera.position);fov.value=String(Math.round(camera.fov));document.getElementById('photo-fov-value').textContent=fov.value+' deg';angle.setFromQuaternion(camera.quaternion,'YXZ');keys.clear();status.textContent='Drag to look. WASD moves; R/F rises and lowers; P saves PNG.';canvas.classList.add('photo-active');showControls(true);document.getElementById('photo-home').focus({preventScroll:true});},
    exit,capture,
    resize(){if(active){camera.fov=Number(fov.value);camera.updateProjectionMatrix();}},
    step(dt){
      if(!active)return;
      angle.y+=((keys.has('ArrowLeft')?1:0)-(keys.has('ArrowRight')?1:0))*dt*1.3;
      angle.x=THREE.MathUtils.clamp(angle.x+((keys.has('ArrowUp')?1:0)-(keys.has('ArrowDown')?1:0))*dt*1.1,-1.5,1.5);
      camera.quaternion.setFromEuler(angle);camera.getWorldDirection(forward);right.set(1,0,0).applyQuaternion(camera.quaternion);
      delta.set(0,0,0).addScaledVector(forward,Number(keys.has('KeyW'))-Number(keys.has('KeyS'))).addScaledVector(right,Number(keys.has('KeyD'))-Number(keys.has('KeyA')));delta.y+=Number(keys.has('KeyR'))-Number(keys.has('KeyF'));
      if(delta.lengthSq()>0)camera.position.addScaledVector(delta.normalize(),Math.min(dt,.1)*(keys.has('ShiftLeft')||keys.has('ShiftRight')?18:6));
      delta.copy(camera.position).sub(origin);if(delta.length()>120)camera.position.copy(origin).add(delta.setLength(120));
      camera.position.y=THREE.MathUtils.clamp(camera.position.y,groundHeight(camera.position.x,camera.position.z)+.3,origin.y+75);
    },
  };
}
