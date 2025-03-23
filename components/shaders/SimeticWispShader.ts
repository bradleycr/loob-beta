export const VertexShader = `
uniform float time;
uniform float audioData[64];
uniform float noiseScale;
uniform float noiseSpeed;

attribute float size;
attribute vec3 color;

varying vec3 vColor;

// Simplex noise function
vec4 permute(vec4 x){return mod(((x*34.0)+1.0)*x, 289.0);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159 - 0.85373472095314 * r;}

float snoise(vec3 v){ 
  const vec2  C = vec2(1.0/6.0, 1.0/3.0) ;
  const vec4  D = vec4(0.0, 0.5, 1.0, 2.0);

  vec3 i  = floor(v + dot(v, C.yyy) );
  vec3 x0 =   v - i + dot(i, C.xxx) ;

  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min( g.xyz, l.zxy );
  vec3 i2 = max( g.xyz, l.zxy );

  vec3 x1 = x0 - i1 + 1.0 * C.xxx;
  vec3 x2 = x0 - i2 + 2.0 * C.xxx;
  vec3 x3 = x0 - 1. + 3.0 * C.xxx;

  i = mod(i, 289.0 ); 
  vec4 p = permute( permute( permute( 
             i.z + vec4(0.0, i1.z, i2.z, 1.0 ))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0 )) 
           + i.x + vec4(0.0, i1.x, i2.x, 1.0 ));

  float n_ = 1.0/7.0; // N=7
  vec3  ns = n_ * D.wyz - D.xzx;

  vec4 j = p - 49.0 * floor(p * ns.z *ns.z);  //  mod(p,N*N)

  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_ );    // mod(j,N)

  vec4 x = x_ *ns.x + ns.yyyy;
  vec4 y = y_ *ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);

  vec4 b0 = vec4( x.xy, y.xy );
  vec4 b1 = vec4( x.zw, y.zw );

  vec4 s0 = floor(b0)*2.0 + 1.0;
  vec4 s1 = floor(b1)*2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));

  vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy ;
  vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww ;

  vec3 p0 = vec3(a0.xy,h.x);
  vec3 p1 = vec3(a0.zw,h.y);
  vec3 p2 = vec3(a1.xy,h.z);
  vec3 p3 = vec3(a1.zw,h.w);

  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot( m*m, vec4( dot(p0,x0), dot(p1,x1), 
                                dot(p2,x2), dot(p3,x3) ) );
}

void main() {
  vColor = color;

  vec3 pos = position;
  float audioValue = audioData[int(pos.x * 0.1 + pos.y * 0.1 + pos.z * 0.1) % 64] / 255.0;
  
  // Update noise calculation for more fluid and organic displacement
  vec3 noisePos = vec3(pos * noiseScale + time * noiseSpeed);
  pos += snoise(noisePos) * audioValue * vec3(
    sin(time * 0.5), 
    sin(time * 0.3), 
    sin(time * 0.7)
  );
  
  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  gl_PointSize = size * (50.0 / -mvPosition.z);
  gl_Position = projectionMatrix * mvPosition;
}
`;

export const FragmentShader = `
uniform float time;
uniform float audioData[64];

varying vec3 vColor;

void main() {
  float audioValue = audioData[int(gl_FragCoord.x * 0.1 + gl_FragCoord.y * 0.1) % 64] / 255.0;
  vec2 uv = gl_PointCoord.xy;
  float circle = smoothstep(0.5, 0.45, length(uv - 0.5));
  
  // Update color calculation for pastel orange and pink hues
  vec3 orangeColor = vec3(1.0, 0.6, 0.4);
  vec3 pinkColor = vec3(1.0, 0.7, 0.8);
  vec3 color = mix(orangeColor, pinkColor, vColor.x);
  color = mix(color, vec3(1.0), 0.5 * (sin(time + vColor.x * 6.28) + 1.0));
  
  // Adjust color and opacity based on audio and circle
  color *= circle * (0.5 + 0.5 * audioValue);
  float opacity = circle * (0.5 + 0.5 * audioValue);
  
  // Add subtle color variation based on uv coordinates for a more fluid look
  color += 0.05 * vec3(sin(uv.x * 10.0 + time), sin(uv.y * 10.0 + time), sin((uv.x + uv.y) * 5.0 + time));
  
  gl_FragColor = vec4(color, opacity);
}
`; 