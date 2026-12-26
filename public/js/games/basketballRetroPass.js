import * as THREE from '../../vendor/three/three.module.js';

// A distinct coin-op visual pipeline, not a CSS filter. The virtual scene
// renders at a deliberately small pixel grid; a nearest-sampled composite
// applies a limited bright palette. In AR it composites only virtual pixels
// onto the full-resolution camera image already drawn by PlinthThree.
export class BasketballRetroPass {
 constructor(renderer){
  this.renderer=renderer;
  this.target=new THREE.WebGLRenderTarget(1,1,{
    format:THREE.RGBAFormat,type:THREE.UnsignedByteType,
    minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,
    generateMipmaps:false,depthBuffer:true,stencilBuffer:false,
  });
  this.target.texture.colorSpace=THREE.LinearSRGBColorSpace;
  this.compute=new THREE.Scene();
  this.camera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  this.material=new THREE.ShaderMaterial({
   uniforms:{source:{value:this.target.texture},grid:{value:new THREE.Vector2(1,1)}},
   depthTest:false,depthWrite:false,transparent:true,toneMapped:false,
   vertexShader:`varying vec2 vUv;
    void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}`,
   fragmentShader:`uniform sampler2D source;uniform vec2 grid;varying vec2 vUv;
    float bayer(vec2 p){vec2 q=mod(p,2.0);return (q.x*2.0+q.y*3.0-mod(q.x*q.y,2.0)*4.0)*.25-.375;}
    void main(){
     vec2 ij=floor(vUv*grid),uv=(ij+.5)/grid;
     vec4 texel=texture2D(source,uv);
     if(texel.a<0.015)discard;
     // The intermediate color is linear and premultiplied for translucent
     // fragments. Convert back to display space before palette quantization.
     vec3 c=pow(max(texel.rgb/max(texel.a,.001),vec3(0.)),vec3(1./2.2));
     float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,1.26);
     c=(c-.5)*1.075+.5;
     vec3 levels=vec3(22.,25.,19.);
     c=floor(clamp(c+bayer(ij)*.016,0.,1.)*levels+.5)/levels;
     gl_FragColor=vec4(c,texel.a);
    }`,
  });
  this.quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),this.material);this.quad.frustumCulled=false;this.compute.add(this.quad);
  this.size=new THREE.Vector2();this.clear=new THREE.Color();this.viewport=new THREE.Vector4();
 }
 render(scene,camera,overlay=false){
  const r=this.renderer;
  r.getDrawingBufferSize(this.size);
  // 2–3 CSS pixels on phones, ~480 pixels wide at a desktop widescreen.
  // All actual camera pixels remain native-resolution in AR.
  const logicalW=this.size.x/r.getPixelRatio(), logicalH=this.size.y/r.getPixelRatio();
  const scale=Math.max(2.0,logicalW/(logicalW>logicalH?480:220),logicalH/480);
  const width=Math.max(1,Math.round(logicalW/scale)),height=Math.max(1,Math.round(logicalH/scale));
  if(this.target.width!==width||this.target.height!==height)this.target.setSize(width,height);
  this.material.uniforms.grid.value.set(width,height);
  const oldTarget=r.getRenderTarget(),alpha=r.getClearAlpha(),oldAuto=r.autoClear;
  r.getClearColor(this.clear);r.getViewport(this.viewport);
  try{
   r.autoClear=false;r.setRenderTarget(this.target);
   r.setClearColor(overlay?0x000000:this.clear,overlay?0:1);
   r.clear(true,true,true);r.render(scene,camera);this.lastSceneStats={...r.info.render,width,height,overlay};
   r.setRenderTarget(oldTarget);r.setClearColor(this.clear,alpha);
   r.setViewport(this.viewport);r.render(this.compute,this.camera);
  }finally{r.setRenderTarget(oldTarget);r.setClearColor(this.clear,alpha);r.setViewport(this.viewport);r.autoClear=oldAuto;}
 }
 dispose(){this.target.dispose();this.material.dispose();this.quad.geometry.dispose();}
}
