import * as THREE from "three";
import { TO_PHOTO } from "./layout";

// Regular UV grid with projectively sampled vertices. At 72 subdivisions
// interpolation error is well under one source pixel even on the nearest edge.
export function boardSurface(renderer: THREE.WebGLRenderer) {
  const geometry = new THREE.PlaneGeometry(30, 30, 72, 72);
  const uv=geometry.getAttribute("uv");
  for(let i=0;i<uv.count;i++){
    const p=new THREE.Vector3(uv.getX(i),1-uv.getY(i),1).applyMatrix3(TO_PHOTO);
    uv.setXY(i,p.x/p.z/1600,1-p.y/p.z/898);
  }
  const map=new THREE.TextureLoader().load(new URL(import.meta.env.BASE_URL + "edition/textures/board.jpg", document.baseURI).href);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const face=new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({map, toneMapped:false}));
  face.rotation.x=-Math.PI/2;
  face.receiveShadow=true;
  return face;
}
