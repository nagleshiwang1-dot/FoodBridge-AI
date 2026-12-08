import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { DeviceCapabilities } from '../../hooks/useDeviceCapabilities';

export type CircuitBranchKey = 'food' | 'meals' | 'pickups' | 'ngos' | 'map' | null;

interface CircuitBackgroundProps {
  activeBranch: CircuitBranchKey;
  capabilities: DeviceCapabilities;
  pulseSignal?: number;
}

const BRANCH_INDEX: Record<Exclude<CircuitBranchKey, null>, number> = {
  food: 0,
  meals: 1,
  pickups: 2,
  ngos: 3,
  map: 4,
};

const _dummyObj = new THREE.Object3D();
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();
const _plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const _hitVec = new THREE.Vector3();

function LightweightCircuitFallback({
  prefersReducedMotion,
  activeBranch,
}: {
  prefersReducedMotion: boolean;
  activeBranch: CircuitBranchKey;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (prefersReducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let t = 0;
    const traces = Array.from({ length: 18 }).map((_, i) => ({
      y: ((i + 0.5) / 18) * 100,
      speed: 0.18 + (i % 4) * 0.08,
      offset: (i * 0.17) % 1,
      branch: (['food', 'meals', 'pickups', 'ngos', 'map'] as const)[i % 5],
      accent: i % 5 === 4 ? '#f59e0b' : i % 3 === 0 ? '#22d3ee' : '#10b981',
    }));

    const draw = () => {
      if (document.visibilityState === 'hidden') {
        raf = requestAnimationFrame(draw);
        return;
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      t += 0.014;
      traces.forEach((tr, idx) => {
        const yPx = (tr.y / 100) * h;
        const bendX = w * (0.28 + ((idx * 0.19) % 0.45));
        const highlighted = activeBranch === tr.branch;

        ctx.strokeStyle = highlighted
          ? 'rgba(16, 185, 129, 0.34)'
          : 'rgba(16, 185, 129, 0.11)';
        ctx.lineWidth = highlighted ? 1.6 : 1;
        ctx.beginPath();
        ctx.moveTo(0, yPx);
        ctx.lineTo(bendX, yPx);
        ctx.lineTo(bendX + 36, yPx + (idx % 2 === 0 ? 22 : -22));
        ctx.lineTo(w, yPx + (idx % 2 === 0 ? 22 : -22));
        ctx.stroke();

        const prog = (t * tr.speed + tr.offset) % 1;
        const px = prog * w;
        const py = px < bendX ? yPx : yPx + (idx % 2 === 0 ? 22 : -22);
        ctx.fillStyle = tr.accent;
        ctx.beginPath();
        ctx.arc(px, py, highlighted ? 2.8 : 2, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    draw();
    return () => cancelAnimationFrame(raf);
  }, [prefersReducedMotion, activeBranch]);

  if (prefersReducedMotion) {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 20% 20%, rgba(16, 185, 129, 0.16), transparent 48%), radial-gradient(circle at 80% 70%, rgba(6, 182, 212, 0.10), transparent 50%), linear-gradient(160deg, #050B0A 0%, #081714 55%, #0A1F1A 100%)',
        }}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 w-full h-full pointer-events-none"
      style={{
        background: 'linear-gradient(160deg, #050B0A 0%, #071512 52%, #0A1F1A 100%)',
      }}
    />
  );
}

export function CircuitBackground({
  activeBranch,
  capabilities,
  pulseSignal = 0,
}: CircuitBackgroundProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const activeBranchRef = useRef<CircuitBranchKey>(activeBranch);
  const pulseTriggerRef = useRef<{ x: number; y: number; age: number }>({
    x: 0,
    y: 0,
    age: 99,
  });

  useEffect(() => {
    activeBranchRef.current = activeBranch;
  }, [activeBranch]);

  useEffect(() => {
    if (pulseSignal > 0) {
      pulseTriggerRef.current = { x: 0, y: 1.5, age: 0 };
    }
  }, [pulseSignal]);

  useEffect(() => {
    if (capabilities.useLightweightMode) return;
    const container = mountRef.current;
    if (!container) return;

    const { isSoftwareGl } = capabilities;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050b0a);
    scene.fog = new THREE.FogExp2(0x050b0a, 0.026);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 120);
    camera.position.set(0, 0, 22);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const networkGroup = new THREE.Group();
    scene.add(networkGroup);

    // Build procedural orthogonal + 45-degree PCB circuit traces
    const tracePositions: number[] = [];
    const traceProgress: number[] = [];
    const traceBranch: number[] = [];
    const traceColorKind: number[] = []; // 0 = emerald, 1 = cyan, 2 = amber
    const nodePositions: THREE.Vector3[] = [];
    const nodeBranches: number[] = [];

    const TRACE_COUNT = 54;
    for (let i = 0; i < TRACE_COUNT; i++) {
      const branch = i % 5;
      const layerZ = -10 + (i % 7) * 1.4;
      const startX = -26 + ((i * 7.3) % 14);
      const startY = -14 + (i / TRACE_COUNT) * 28;
      const mid1X = startX + 7 + (i % 5) * 2.4;
      const bendY = startY + (i % 2 === 0 ? 2.2 : -2.2);
      const mid2X = mid1X + 8 + ((i * 3) % 7);
      const endX = 26;
      const endY = bendY + (i % 3 === 0 ? 1.8 : -1.2);

      const pts = [
        new THREE.Vector3(startX, startY, layerZ),
        new THREE.Vector3(mid1X, startY, layerZ),
        new THREE.Vector3(mid1X + 2.1, bendY, layerZ),
        new THREE.Vector3(mid2X, bendY, layerZ),
        new THREE.Vector3(mid2X + 1.8, endY, layerZ),
        new THREE.Vector3(endX, endY, layerZ),
      ];

      const colorKind = i % 11 === 0 ? 2 : i % 4 === 0 ? 1 : 0;

      for (let s = 0; s < pts.length - 1; s++) {
        const a = pts[s];
        const b = pts[s + 1];
        tracePositions.push(a.x, a.y, a.z, b.x, b.y, b.z);
        traceProgress.push(s / (pts.length - 1), (s + 1) / (pts.length - 1));
        traceBranch.push(branch, branch);
        traceColorKind.push(colorKind, colorKind);
      }

      // Add junction nodes on interior elbows
      nodePositions.push(pts[1], pts[3]);
      nodeBranches.push(branch, branch);
    }

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(tracePositions, 3));
    lineGeo.setAttribute('aProgress', new THREE.Float32BufferAttribute(traceProgress, 1));
    lineGeo.setAttribute('aBranch', new THREE.Float32BufferAttribute(traceBranch, 1));
    lineGeo.setAttribute('aColorKind', new THREE.Float32BufferAttribute(traceColorKind, 1));

    const lineMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uActiveBranch: { value: -1 },
        uBurstOrigin: { value: new THREE.Vector3(0, 0, 0) },
        uBurstAge: { value: 99 },
      },
      vertexShader: `
        attribute float aProgress;
        attribute float aBranch;
        attribute float aColorKind;
        varying float vProgress;
        varying float vBranch;
        varying float vColorKind;
        varying vec3 vWorldPos;
        void main() {
          vProgress = aProgress;
          vBranch = aBranch;
          vColorKind = aColorKind;
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorldPos = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uActiveBranch;
        uniform vec3 uBurstOrigin;
        uniform float uBurstAge;
        varying float vProgress;
        varying float vBranch;
        varying float vColorKind;
        varying vec3 vWorldPos;

        void main() {
          vec3 emerald = vec3(0.06, 0.72, 0.51);
          vec3 cyan = vec3(0.13, 0.83, 0.93);
          vec3 amber = vec3(0.96, 0.62, 0.04);

          vec3 baseCol = vColorKind > 1.5 ? amber : (vColorKind > 0.5 ? cyan : emerald);
          float speed = 0.24 + mod(vBranch * 0.07, 0.18);
          float pulsePos = fract(uTime * speed + vBranch * 0.21);
          float dist = abs(vProgress - pulsePos);
          float wrappedDist = min(dist, 1.0 - dist);
          float pulse = smoothstep(0.13, 0.0, wrappedDist);

          float branchMatch = 1.0 - step(0.4, abs(vBranch - uActiveBranch));
          float activeBoost = (uActiveBranch >= -0.2) ? mix(0.65, 2.2, branchMatch) : 1.0;

          float burstDist = distance(vWorldPos.xy, uBurstOrigin.xy);
          float burstWave = exp(-pow(burstDist - uBurstAge * 14.0, 2.0) * 0.35) * smoothstep(2.2, 0.0, uBurstAge);

          float alpha = (0.14 + pulse * 0.78 + burstWave * 0.9) * activeBoost;
          vec3 finalCol = baseCol * (0.45 + pulse * 1.35) + vec3(0.35, 0.95, 0.78) * burstWave;
          gl_FragColor = vec4(finalCol, clamp(alpha, 0.0, 0.95));
        }
      `,
    });

    const circuitLines = new THREE.LineSegments(lineGeo, lineMaterial);
    networkGroup.add(circuitLines);

    // Instanced nodes at trace elbows
    const nodeGeo = new THREE.SphereGeometry(0.11, 10, 10);
    const nodeMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const instancedNodes = new THREE.InstancedMesh(nodeGeo, nodeMat, nodePositions.length);
    instancedNodes.frustumCulled = false;
    const nodeColor = new THREE.Color();
    nodePositions.forEach((pos, idx) => {
      _dummyObj.position.copy(pos);
      _dummyObj.scale.setScalar(1);
      _dummyObj.updateMatrix();
      instancedNodes.setMatrixAt(idx, _dummyObj.matrix);

      const branch = nodeBranches[idx];
      if (branch === 4) nodeColor.setHex(0xf59e0b);
      else if (branch === 2) nodeColor.setHex(0x22d3ee);
      else nodeColor.setHex(0x10b981);
      instancedNodes.setColorAt(idx, nodeColor);
    });
    instancedNodes.instanceMatrix.needsUpdate = true;
    if (instancedNodes.instanceColor) instancedNodes.instanceColor.needsUpdate = true;
    networkGroup.add(instancedNodes);

    // Ambient floating spore/energy particles
    const PARTICLE_COUNT = 90;
    const pPos = new Float32Array(PARTICLE_COUNT * 3);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 44;
      pPos[i * 3 + 1] = (Math.random() - 0.5) * 26;
      pPos[i * 3 + 2] = -12 + Math.random() * 14;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0x34d399,
      size: 0.08,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const particles = new THREE.Points(pGeo, pMat);
    networkGroup.add(particles);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const mouseTarget = { x: 0, y: 0 };
    const onPointerMove = (e: PointerEvent) => {
      mouseTarget.x = (e.clientX / window.innerWidth - 0.5) * 2;
      mouseTarget.y = -(e.clientY / window.innerHeight - 0.5) * 2;
    };
    const onClick = (e: MouseEvent) => {
      _pointerNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
      _pointerNdc.y = -(e.clientY / window.innerHeight) * 2 + 1;
      _raycaster.setFromCamera(_pointerNdc, camera);
      if (_raycaster.ray.intersectPlane(_plane, _hitVec)) {
        pulseTriggerRef.current = { x: _hitVec.x, y: _hitVec.y, age: 0 };
      }
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('click', onClick, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize, { passive: true });

    let contextLost = false;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const onContextRestored = () => {
      contextLost = false;
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      if (document.visibilityState === 'hidden' || contextLost) {
        frameId = requestAnimationFrame(tick);
        return;
      }

      const delta = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();

      // Advance burst age
      if (pulseTriggerRef.current.age < 5) {
        pulseTriggerRef.current.age += delta;
      }

      lineMaterial.uniforms.uTime.value = elapsed;
      const ab = activeBranchRef.current;
      lineMaterial.uniforms.uActiveBranch.value = ab ? BRANCH_INDEX[ab] : -1;
      lineMaterial.uniforms.uBurstOrigin.value.set(
        pulseTriggerRef.current.x,
        pulseTriggerRef.current.y,
        0
      );
      lineMaterial.uniforms.uBurstAge.value = pulseTriggerRef.current.age;

      // Subtle idle camera drift + mouse parallax tilt
      const driftX = Math.sin(elapsed * 0.22) * 0.45;
      const driftY = Math.cos(elapsed * 0.18) * 0.3;
      const targetCamX = mouseTarget.x * 1.15 + driftX;
      const targetCamY = mouseTarget.y * 0.75 + driftY;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamX, 3.2, delta);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 3.2, delta);
      camera.lookAt(0, 0, -4);

      // Gentle node pulse scaling
      for (let i = 0; i < nodePositions.length; i++) {
        const branch = nodeBranches[i];
        const match = ab && BRANCH_INDEX[ab] === branch ? 1.55 : 1.0;
        const pulse = (1 + 0.26 * Math.sin(elapsed * 2.4 + i * 0.7)) * match;
        _dummyObj.position.copy(nodePositions[i]);
        _dummyObj.scale.setScalar(pulse);
        _dummyObj.updateMatrix();
        instancedNodes.setMatrixAt(i, _dummyObj.matrix);
      }
      instancedNodes.instanceMatrix.needsUpdate = true;

      particles.rotation.y = elapsed * 0.015;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('click', onClick);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      lineGeo.dispose();
      lineMaterial.dispose();
      nodeGeo.dispose();
      nodeMat.dispose();
      pGeo.dispose();
      pMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [capabilities]);

  if (capabilities.useLightweightMode) {
    return (
      <LightweightCircuitFallback
        prefersReducedMotion={capabilities.prefersReducedMotion}
        activeBranch={activeBranch}
      />
    );
  }

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none"
    />
  );
}
