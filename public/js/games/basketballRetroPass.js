import * as THREE from '../../vendor/three/three.module.js';

// Smooth-pixel pipeline, not a CSS filter. The scene renders at SS times a
// small pixel grid, each cell is averaged down (so edges are anti-aliased
// inside the grid), then cells are joined with a narrow ramp instead of a
// hard step. The result reads as pixel art without crawling staircases. In AR it composites only virtual pixels
// onto the full-resolution camera image already drawn by PlinthThree.
const SS=2;
export class BasketballRetroPass {
 constructor(renderer){
  this.renderer=renderer;
  this.target=new THREE.WebGLRenderTarget(1,1,{
    format:THREE.RGBAFormat,type:THREE.UnsignedByteType,
    minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,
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
    // Linear sampling at a cell centre averages its SS x SS block.
    vec4 cell(vec2 ij){return texture2D(source,(ij+.5)/grid);}
    void main(){
     vec2 p=vUv*grid-.5,ij=floor(p),f=smoothstep(.28,.72,p-ij);
     vec4 texel=mix(mix(cell(ij),cell(ij+vec2(1.,0.)),f.x),mix(cell(ij+vec2(0.,1.)),cell(ij+1.),f.x),f.y);
     if(texel.a<0.015)discard;
     // The intermediate color is linear and premultiplied for translucent
     // fragments. Convert back to display space before palette quantization.
     vec3 c=pow(max(texel.rgb/max(texel.a,.001),vec3(0.)),vec3(1./2.2));
     float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,1.26);
     c=(c-.5)*1.075+.5;
     vec3 levels=vec3(40.,44.,36.);
     c=floor(clamp(c,0.,1.)*levels+.5)/levels;
     gl_FragColor=vec4(c,texel.a);
    }`,
  });
  this.quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),this.material);this.quad.frustumCulled=false;this.compute.add(this.quad);
  this.size=new THREE.Vector2();this.clear=new THREE.Color();this.viewport=new THREE.Vector4();
 }
 render(scene,camera,overlay=false){
  const r=this.renderer;
  r.getDrawingBufferSize(this.size);
  // ~1.6 CSS pixels per cell on phones, ~640 cells across a widescreen.
  // All actual camera pixels remain native-resolution in AR.
  const logicalW=this.size.x/r.getPixelRatio(), logicalH=this.size.y/r.getPixelRatio();
  const scale=Math.max(1.6,logicalW/(logicalW>logicalH?640:300),logicalH/640);
  const width=Math.max(1,Math.round(logicalW/scale)),height=Math.max(1,Math.round(logicalH/scale));
  if(this.target.width!==width*SS||this.target.height!==height*SS)this.target.setSize(width*SS,height*SS);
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
