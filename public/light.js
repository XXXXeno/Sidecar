import * as T from './vendor/three.module.min.js'

// A depth-aware contact pass keeps small props grounded without adding more shadow maps.
export function lighting(renderer) {
  const pass = new T.Scene(),
    quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const size = new T.Vector2()
  const target = new T.WebGLRenderTarget(1, 1, {
    colorSpace: T.SRGBColorSpace,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
    samples: Math.min(renderer.capabilities.maxSamples, 4),
  })
  const uniforms = {
    frame: { value: target.texture },
    depth: { value: target.depthTexture },
    invProjection: { value: new T.Matrix4() },
    px: { value: new T.Vector2() },
    scale: { value: 1 },
  }
  const shader = new T.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: 'varying vec2 coord; void main(){ coord=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: [
      'uniform sampler2D frame, depth;',
      'uniform mat4 invProjection;',
      'uniform float scale;',
      'uniform vec2 px;',
      'varying vec2 coord;',
      'vec3 pointAt(vec2 c){',
      '  float d=texture2D(depth,c).x;',
      '  vec4 p=invProjection*vec4(c*2.-1., d*2.-1., 1.);',
      '  return p.xyz/p.w;',
      '}',
      'void main(){',
      ' vec3 rgb=texture2D(frame,coord).rgb;',
      ' vec3 p=pointAt(coord);',
      ' vec3 normal=normalize(cross(dFdx(p),dFdy(p))+vec3(0.,0.,.0000004));',
      ' float ao=0.;',
      ' float r=clamp(scale/(-p.z),2.,92.);',
      ' float angle=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))*6.283185;',
      ' vec2 dir=vec2(cos(angle),sin(angle));',
      ' vec3 spill=vec3(0.);',
      ' for(int i=0;i<16;i++){',
      '   float f=(float(i)+.75)/16.;',
      '   dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;',
      '   vec2 offset=dir*px;',
      '   vec3 delta=pointAt(coord+offset*(f*f*r+1.5))-p;',
      '   float len=max(length(delta),.0001);',
      '   float occ=max(0.,dot(normal,delta)/len-.075-.003/len);',
      '   ao+=occ*(1.-smoothstep(.07,.43,len));',
      '   vec3 glow=texture2D(frame,coord+offset*(f*18.)).rgb;',
      '   spill+=max(vec3(0.),glow-.70);',
      ' }',
      ' rgb*=1.-min(.55,ao*(1.63/16.));',
      ' rgb+=spill*(.31/16.);',
      ' rgb=mix(vec3(dot(rgb,vec3(.2126,.7152,.0722))),rgb,1.052);',
      ' gl_FragColor=vec4(max(rgb,vec3(0.)),1.);',
      ' #include <colorspace_fragment>',
      '}',
    ].join('\n'),
  })
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), shader)
  quad.frustumCulled = false
  pass.add(quad)
  return (scene, camera, enabled) => {
    if (!enabled) {
      renderer.render(scene, camera)
      return
    }
    renderer.getDrawingBufferSize(size)
    if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y)
    uniforms.px.value.set(1 / size.x, 1 / size.y)
    uniforms.scale.value = size.y * camera.projectionMatrix.elements[5] * 0.145
    uniforms.invProjection.value.copy(camera.projectionMatrixInverse)
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.render(pass, quadCam)
  }
}
