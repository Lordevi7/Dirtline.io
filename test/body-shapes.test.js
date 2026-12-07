import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { bodySpec, sampleBody } from '../src/bodies.js';
import { addSignatureBody, addSignatureBrakes, signatureWheel } from '../src/body-details.js';

test('reward bodies change the lower nose and rear shoulders independently of their roofs', () => {
  const stockNose = sampleBody('stock', -2.39);
  for (const id of ['fastback', 'coupe']) {
    assert.ok(Math.abs(sampleBody(id, -2.39).top - stockNose.top) > .1, `${id} needs a different nose height`);
    assert.ok(sampleBody(id, 1.39).width - sampleBody('stock', 1.39).width > .06, `${id} needs sculpted rear shoulders`);
    for (let z=-2.39;z<=2.34;z+=.025) {
      const dimensions=sampleBody(id,z);
      assert.ok(Number.isFinite(dimensions.width) && dimensions.width > .8 && dimensions.width < 1.2);
      assert.ok(Number.isFinite(dimensions.top) && dimensions.top > .5 && dimensions.top < 1.2);
    }
  }
  assert.deepEqual(sampleBody('unknown',0),sampleBody('stock',0));
});
test('custom body panels, lights and rims have valid geometry without modifying shared stock materials', () => {
  for (const id of ['fastback','coupe']) {
    const group=new THREE.Group();
    const art={carbon:new THREE.MeshStandardMaterial(),dark:new THREE.MeshStandardMaterial(),silver:new THREE.MeshStandardMaterial()};
    const paint=new THREE.MeshStandardMaterial(),accent=new THREE.MeshStandardMaterial();
    addSignatureBody(group,{body:id},bodySpec(id),art,paint,accent);
    addSignatureBrakes(group,new THREE.MeshStandardMaterial(),id);
    for(const side of [-1,1])signatureWheel(group,side,id,art);
    let meshes=0;
    group.traverse(mesh=>{
      if(!mesh.isMesh)return;meshes++;
      const {geometry}=mesh, positions=geometry.attributes.position;
      for(const [name,attribute] of Object.entries(geometry.attributes))for(const value of attribute.array)assert.ok(Number.isFinite(value),`${id}: invalid ${name}`);
      if(geometry.index)for(const index of geometry.index.array)assert.ok(index<positions.count,`${id}: missing face vertex`);
    });
    assert.ok(meshes>20);
    assert.equal(art.carbon.side,THREE.FrontSide,'custom double-sided panels must not change stock carbon rendering');
    const materials=new Set(),geometries=new Set();
    group.traverse(mesh=>{if(mesh.isMesh){materials.add(mesh.material);geometries.add(mesh.geometry);}});
    for(const geometry of geometries)geometry.dispose();for(const material of materials)material.dispose();
  }
});
