import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { SimeticWispControls } from './SimeticWispControls';

interface Props {
  onClose: () => void;
}

interface WispSettings {
  // Bloom Effect
  enableBloom: boolean;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;

  // Color Settings
  volumeColor: string;
  surfaceColor: string;
  backgroundColor: string;

  // Granular Controls
  flowFieldInfluence: number;
  flowFieldStrength: number;
  flowFieldFrequency: number;
  particleSpeed: number;
  particleSize: number;

  // Aesthetics
  targetLerpThreshold: number;
  zeroPointPrecision: number;
  rotationSpeed: number;
}

const defaultSettings: WispSettings = {
  // Bloom Effect
  enableBloom: true,
  bloomStrength: 1.2,
  bloomRadius: 0.5,
  bloomThreshold: 0.4,

  // Color Settings
  volumeColor: '#4a90e2',  // Bright blue core
  surfaceColor: '#ff6b81', // Soft pink surface
  backgroundColor: '#000000',

  // Granular Controls
  flowFieldInfluence: 0.8,    // Stronger field effect
  flowFieldStrength: 1.5,     // More pronounced waves
  flowFieldFrequency: 0.4,    // Slower wave movement
  particleSpeed: 0.3,         // Gentle movement
  particleSize: 2.0,          // Increased particle size for visibility

  // Aesthetics
  targetLerpThreshold: 0.3,   // Smoother color transition
  zeroPointPrecision: 0.02,   // More precise wave patterns
  rotationSpeed: 0.2          // Slower rotation
};

export const SimeticWisp: React.FC<Props> = ({ onClose }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const dataArrayRef = useRef<Uint8Array | null>(null);
  const wispRef = useRef<THREE.Points | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const [isClient, setIsClient] = useState(false);
  const [settings, setSettings] = useState<WispSettings>(defaultSettings);
  const [isVisible, setIsVisible] = useState(false);

  // Set isClient to true once component mounts
  useEffect(() => {
    setIsClient(true);
    setIsVisible(true);
    
    // Try to load saved settings from localStorage
    try {
      const savedSettings = localStorage.getItem('wispSettings');
      if (savedSettings) {
        setSettings(JSON.parse(savedSettings));
      }
    } catch (error) {
      console.error('Error loading saved settings:', error);
    }
    
    return () => {
      setIsVisible(false);
    };
  }, []);

  const createWispMaterial = () => {
    return new THREE.ShaderMaterial({
      vertexShader: `
        uniform float time;
        uniform float flowFieldInfluence;
        uniform float flowFieldStrength;
        uniform float flowFieldFrequency;
        uniform float particleSpeed;
        uniform float targetLerpThreshold;
        uniform float zeroPointPrecision;
        uniform float rotationSpeed;
        uniform vec3 volumeColor;
        uniform vec3 surfaceColor;
        uniform float audioData;
        uniform float pointSize;

        attribute float size;
        varying vec3 vColor;
        varying float vElevation;
        varying float vAudioInfluence;

        // Simplex noise function
        vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
        vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
        vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
        vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

        float snoise(vec3 v) {
          const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
          const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

          vec3 i = floor(v + dot(v, C.yyy));
          vec3 x0 = v - i + dot(i, C.xxx);

          vec3 g = step(x0.yzx, x0.xyz);
          vec3 l = 1.0 - g;
          vec3 i1 = min(g.xyz, l.zxy);
          vec3 i2 = max(g.xyz, l.zxy);

          vec3 x1 = x0 - i1 + C.xxx;
          vec3 x2 = x0 - i2 + C.yyy;
          vec3 x3 = x0 - D.yyy;

          i = mod289(i);
          vec4 p = permute(permute(permute(
                    i.z + vec4(0.0, i1.z, i2.z, 1.0))
                    + i.y + vec4(0.0, i1.y, i2.y, 1.0))
                    + i.x + vec4(0.0, i1.x, i2.x, 1.0));

          float n_ = 0.142857142857;
          vec3 ns = n_ * D.wyz - D.xzx;

          vec4 j = p - 49.0 * floor(p * ns.z * ns.z);

          vec4 x_ = floor(j * ns.z);
          vec4 y_ = floor(j - 7.0 * x_);

          vec4 x = x_ * ns.x + ns.yyyy;
          vec4 y = y_ * ns.x + ns.yyyy;
          vec4 h = 1.0 - abs(x) - abs(y);

          vec4 b0 = vec4(x.xy, y.xy);
          vec4 b1 = vec4(x.zw, y.zw);

          vec4 s0 = floor(b0) * 2.0 + 1.0;
          vec4 s1 = floor(b1) * 2.0 + 1.0;
          vec4 sh = -step(h, vec4(0.0));

          vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
          vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

          vec3 p0 = vec3(a0.xy, h.x);
          vec3 p1 = vec3(a0.zw, h.y);
          vec3 p2 = vec3(a1.xy, h.z);
          vec3 p3 = vec3(a1.zw, h.w);

          vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
          p0 *= norm.x;
          p1 *= norm.y;
          p2 *= norm.z;
          p3 *= norm.w;

          vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
          m = m * m;
          return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
        }

        void main() {
          vec3 pos = position;
          
          // Calculate spherical coordinates
          float radius = length(pos);
          float theta = atan(pos.z, pos.x);
          float phi = acos(pos.y / radius);
          
          // Create wave pattern using noise
          float noise = snoise(vec3(
            theta * flowFieldFrequency,
            phi * flowFieldFrequency,
            time * particleSpeed
          ));
          
          // Enhance audio reactivity
          float audioInfluence = audioData * 0.5; // Increased influence
          vAudioInfluence = audioInfluence;
          
          // Modulate radius with noise and audio
          float modRadius = radius + (noise * flowFieldStrength + audioInfluence) * flowFieldInfluence;
          
          // Apply audio-reactive pulsing to overall size
          modRadius += sin(time * 2.0) * audioInfluence * 0.5;
          
          // Convert back to Cartesian coordinates
          pos = vec3(
            modRadius * sin(phi) * cos(theta),
            modRadius * cos(phi),
            modRadius * sin(phi) * sin(theta)
          );
          
          // Rotation
          float rotTheta = time * rotationSpeed;
          mat3 rotation = mat3(
            cos(rotTheta), 0, sin(rotTheta),
            0, 1, 0,
            -sin(rotTheta), 0, cos(rotTheta)
          );
          pos = rotation * pos;
          
          // Calculate color based on elevation
          vElevation = (modRadius - radius) / flowFieldStrength;
          vColor = mix(volumeColor, surfaceColor, smoothstep(-targetLerpThreshold, targetLerpThreshold, vElevation));
          
          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          
          // Audio-reactive point size
          float dynamicPointSize = pointSize * (1.0 + audioInfluence);
          gl_PointSize = dynamicPointSize * (300.0 / length(mvPosition.xyz));
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vElevation;
        varying float vAudioInfluence;

        void main() {
          // Create soft circular particles
          float dist = length(gl_PointCoord - vec2(0.5));
          if (dist > 0.5) discard;
          
          // Add enhanced glow effect based on elevation and audio
          float glow = 1.0 - dist * 2.0;
          float audioGlow = vAudioInfluence * 0.5;
          
          // Add audio-reactive color saturation
          vec3 brightColor = vColor * (1.0 + vAudioInfluence * 0.5);
          
          // Combine base color with glow and audio effects
          vec3 finalColor = brightColor + vec3(0.2, 0.2, 0.2) * glow * (abs(vElevation) + audioGlow);
          
          // Add alpha for better blending
          float alpha = glow * (0.7 + vAudioInfluence * 0.3);
          
          gl_FragColor = vec4(finalColor, alpha);
        }
      `,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      vertexColors: true,
      uniforms: {
        time: { value: 0 },
        flowFieldInfluence: { value: settings.flowFieldInfluence },
        flowFieldStrength: { value: settings.flowFieldStrength },
        flowFieldFrequency: { value: settings.flowFieldFrequency },
        particleSpeed: { value: settings.particleSpeed },
        targetLerpThreshold: { value: settings.targetLerpThreshold },
        zeroPointPrecision: { value: settings.zeroPointPrecision },
        rotationSpeed: { value: settings.rotationSpeed },
        volumeColor: { value: new THREE.Color(settings.volumeColor) },
        surfaceColor: { value: new THREE.Color(settings.surfaceColor) },
        audioData: { value: 0 },
        pointSize: { value: settings.particleSize }
      },
    });
  };

  const initializeParticleSystem = () => {
    if (!sceneRef.current) return;

    const geometry = new THREE.BufferGeometry();
    const totalParticles = 5000; // Increased for better visual effect
    const positions = new Float32Array(totalParticles * 3);
    const colors = new Float32Array(totalParticles * 3);

    // Create a more uniform spherical distribution using fibonacci sphere
    const goldenRatio = (1 + Math.sqrt(5)) / 2;
    const angleIncrement = Math.PI * 2 * goldenRatio;

    for (let i = 0; i < totalParticles; i++) {
      const i3 = i * 3;
      const t = i / totalParticles;
      const inclination = Math.acos(1 - 2 * t);
      const azimuth = angleIncrement * i;

      const radius = 5;
      positions[i3] = radius * Math.sin(inclination) * Math.cos(azimuth);
      positions[i3 + 1] = radius * Math.cos(inclination);
      positions[i3 + 2] = radius * Math.sin(inclination) * Math.sin(azimuth);
      
      const color = new THREE.Color(settings.volumeColor);
      colors[i3] = color.r;
      colors[i3 + 1] = color.g;
      colors[i3 + 2] = color.b;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = createWispMaterial();
    const points = new THREE.Points(geometry, material);
    wispRef.current = points;
    sceneRef.current.add(points);
  };

  // Effect for handling settings changes
  useEffect(() => {
    updateWispSettings();
  }, [settings]);

  // Main setup effect
  useEffect(() => {
    if (!isClient || !canvasRef.current) return;

    let animationFrameId: number | null = null;
    let isSetupComplete = false;

    const setup = async () => {
      if (isSetupComplete) return;

      // Set up Three.js scene, camera, renderer
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(settings.backgroundColor);
      sceneRef.current = scene;
      
      // Improved camera positioning for better centering
      const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
      camera.position.z = 15; // Closer to see better
      cameraRef.current = camera;

      const renderer = new THREE.WebGLRenderer({
        canvas: canvasRef.current!,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance'
      });
      renderer.setClearColor(settings.backgroundColor, 1);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(canvasRef.current?.clientWidth || window.innerWidth, canvasRef.current?.clientHeight || window.innerHeight);
      rendererRef.current = renderer;

      // Initialize particle system
      initializeParticleSystem();

      // Set up audio context
      try {
        const audioContext = new AudioContext();
        audioContextRef.current = audioContext;
        const analyser = audioContext.createAnalyser();
        analyserRef.current = analyser;
        analyser.fftSize = 64; // Increased for better frequency resolution
        
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const source = audioContext.createMediaStreamSource(stream);
        source.connect(analyser);
        
        const bufferLength = analyser.frequencyBinCount;
        dataArrayRef.current = new Uint8Array(bufferLength);
      } catch (error) {
        console.error('Error setting up audio:', error);
      }

      // Animation loop with performance optimizations
      let lastTime = 0;
      const targetFPS = 60;
      const frameInterval = 1000 / targetFPS;

      const animate = (currentTime: number) => {
        if (!wispRef.current || !rendererRef.current || !sceneRef.current || !cameraRef.current) return;

        animationFrameId = requestAnimationFrame(animate);

        // Throttle frame rate
        const deltaTime = currentTime - lastTime;
        if (deltaTime < frameInterval) return;

        lastTime = currentTime - (deltaTime % frameInterval);
        
        // Update audio data
        if (analyserRef.current && dataArrayRef.current) {
          analyserRef.current.getByteFrequencyData(dataArrayRef.current);
          
          // Calculate average frequency for simpler audio reactivity
          const average = dataArrayRef.current.reduce((acc, val) => acc + val, 0) / dataArrayRef.current.length;
          const normalizedAverage = average / 256;
          
          const material = wispRef.current.material as THREE.ShaderMaterial;
          if (material.uniforms) {
            material.uniforms.audioData.value = normalizedAverage;
            material.uniforms.time.value = currentTime * 0.001;
          }
          
          // Add subtle rotation based on audio
          if (wispRef.current) {
            wispRef.current.rotation.y += 0.001 + (normalizedAverage * 0.002);
            wispRef.current.rotation.x += 0.0005 + (normalizedAverage * 0.001);
          }
        }

        rendererRef.current.render(sceneRef.current, cameraRef.current);
      };

      animate(0);
      isSetupComplete = true;
    };

    setup();

    const handleResize = () => {
      if (!rendererRef.current || !cameraRef.current || !canvasRef.current) return;
      
      const width = canvasRef.current.clientWidth;
      const height = canvasRef.current.clientHeight;
      
      cameraRef.current.aspect = width / height;
      cameraRef.current.updateProjectionMatrix();
      
      rendererRef.current.setSize(width, height);
      rendererRef.current.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId);
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
      if (wispRef.current) {
        wispRef.current.geometry.dispose();
        (wispRef.current.material as THREE.Material).dispose();
      }
      isSetupComplete = false;
    };
  }, [isClient]);

  const updateWispSettings = () => {
    if (!wispRef.current || !rendererRef.current || !sceneRef.current) return;
    
    const material = wispRef.current.material as THREE.ShaderMaterial;
    
    if (material.uniforms) {
      material.uniforms.flowFieldInfluence.value = settings.flowFieldInfluence;
      material.uniforms.flowFieldStrength.value = settings.flowFieldStrength;
      material.uniforms.flowFieldFrequency.value = settings.flowFieldFrequency;
      material.uniforms.particleSpeed.value = settings.particleSpeed;
      material.uniforms.targetLerpThreshold.value = settings.targetLerpThreshold;
      material.uniforms.zeroPointPrecision.value = settings.zeroPointPrecision;
      material.uniforms.rotationSpeed.value = settings.rotationSpeed;
      material.uniforms.volumeColor.value = new THREE.Color(settings.volumeColor);
      material.uniforms.surfaceColor.value = new THREE.Color(settings.surfaceColor);
      material.uniforms.pointSize.value = settings.particleSize;
    }

    if (sceneRef.current) {
      sceneRef.current.background = new THREE.Color(settings.backgroundColor);
    }
    
    if (rendererRef.current) {
      rendererRef.current.setClearColor(settings.backgroundColor);
    }
  };

  const handleSettingsChange = (newSettings: WispSettings) => {
    setSettings(newSettings);
  };

  const saveWispSettings = () => {
    if (!isClient) return;
    try {
      localStorage.setItem('wispSettings', JSON.stringify(settings));
      alert('Settings saved successfully!');
    } catch (error) {
      console.error('Error saving settings:', error);
      alert('Failed to save settings');
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="flex w-full max-w-6xl">
        {/* Main content with visualization */}
        <div className="bg-[#1a1b26] rounded-lg flex-grow overflow-hidden shadow-lg border border-gray-800 p-6 text-white relative">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-2xl font-semibold text-white">Simetic Wisp</h2>
            <button 
              onClick={onClose}
              className="text-gray-400 hover:text-white text-3xl font-thin leading-none transition-colors"
              aria-label="Close"
            >
              ×
            </button>
          </div>
          <div className="relative w-full aspect-[16/9] bg-black rounded-lg overflow-hidden">
            <canvas 
              ref={canvasRef}
              className="w-full h-full"
              style={{ 
                visibility: isVisible ? 'visible' : 'hidden'
              }}
              role="presentation"
            />
          </div>
        </div>
        
        {/* Side panel with controls */}
        <div className="ml-4 flex-shrink-0">
          <SimeticWispControls
            settings={settings}
            onSettingsChange={handleSettingsChange}
            onSave={saveWispSettings}
            onClose={onClose}
          />
        </div>
      </div>
    </div>
  );
}; 