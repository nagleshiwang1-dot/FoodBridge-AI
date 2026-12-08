import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { DeviceCapabilities } from '../../hooks/useDeviceCapabilities';
import { PUNE_HUB_COORDS } from '../../data/mockData';
import type { NgoProfile } from '../../types';

interface HeroGlobeProps {
  ngos: NgoProfile[];
  capabilities: DeviceCapabilities;
  onSelectHub?: (label: string) => void;
}

const _tmpVec = new THREE.Vector3();

function latLngToVec3(latDeg: number, lngDeg: number, radius: number): THREE.Vector3 {
  const phi = ((90 - latDeg) * Math.PI) / 180;
  const theta = ((lngDeg + 180) * Math.PI) / 180;
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

function FallbackGlobe2D({ ngosCount }: { ngosCount: number }) {
  return (
    <div className="relative w-full h-[290px] sm:h-[320px] flex items-center justify-center rounded-2xl border border-emerald-400/20 bg-[#071713]/85 overflow-hidden">
      <div className="relative w-52 h-52 rounded-full border border-emerald-400/40 bg-gradient-to-br from-emerald-500/25 via-[#0B261F] to-[#050B0A] shadow-[0_0_50px_rgba(16,185,129,0.2)] flex flex-col items-center justify-center text-center p-4">
        <div className="w-3 h-3 rounded-full bg-amber-400 shadow-[0_0_16px_rgba(245,158,11,0.9)] mb-2" />
        <p className="font-display text-sm font-bold text-white">Pune Core Hub</p>
        <p className="font-mono text-[11px] text-emerald-300/90 mt-0.5">
          {PUNE_HUB_COORDS.lat.toFixed(2)}° N · {PUNE_HUB_COORDS.lng.toFixed(2)}° E
        </p>
        <p className="text-[11px] text-emerald-100/70 mt-2">
          {ngosCount} active rescue corridors
        </p>
      </div>
    </div>
  );
}

export function HeroGlobe({ ngos, capabilities, onSelectHub }: HeroGlobeProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [hoveredLabel, setHoveredLabel] = useState<string>('Pune Network Hub · Live Routing');
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (capabilities.useLightweightMode) return;
    const container = mountRef.current;
    if (!container) return;

    const { isSoftwareGl } = capabilities;
    const width = container.clientWidth || 380;
    const height = container.clientHeight || 320;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 0.45, 5.2);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const hemiLight = new THREE.HemisphereLight(0x34d399, 0x050b0a, 0.9);
    scene.add(hemiLight);
    const keyLight = new THREE.DirectionalLight(0xfef3c7, 1.4);
    keyLight.position.set(4, 5, 4);
    scene.add(keyLight);

    // Composite 3+ part procedural globe assembly
    const globeGroup = new THREE.Group();
    scene.add(globeGroup);

    // Center initial rotation on Pune longitude (~73.85E)
    globeGroup.rotation.y = -((PUNE_HUB_COORDS.lng + 90) * Math.PI) / 180;
    globeGroup.rotation.x = 0.28;

    const GLOBE_RADIUS = 1.42;

    // Part 1: Inner metallic-emerald core sphere
    const coreGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 36, 36);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: 0x07241c,
      roughness: 0.35,
      metalness: 0.65,
      clearcoat: 0.7,
      clearcoatRoughness: 0.2,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    globeGroup.add(coreMesh);

    // Part 2: Geodesic emerald wireframe shell
    const wireGeo = new THREE.IcosahedronGeometry(GLOBE_RADIUS * 1.015, 3);
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      wireframe: true,
      transparent: true,
      opacity: 0.22,
    });
    const wireMesh = new THREE.Mesh(wireGeo, wireMat);
    globeGroup.add(wireMesh);

    // Part 3: Tilted glowing orbital scanner rings
    const ring1Geo = new THREE.TorusGeometry(GLOBE_RADIUS * 1.24, 0.012, 12, 90);
    const ring1Mat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x0891b2,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.85,
    });
    const ring1 = new THREE.Mesh(ring1Geo, ring1Mat);
    ring1.rotation.x = Math.PI * 0.42;
    ring1.rotation.y = 0.25;
    globeGroup.add(ring1);

    const ring2Geo = new THREE.TorusGeometry(GLOBE_RADIUS * 1.38, 0.008, 10, 90);
    const ring2Mat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 0.6,
      roughness: 0.3,
      metalness: 0.8,
    });
    const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
    ring2.rotation.x = -Math.PI * 0.32;
    ring2.rotation.z = 0.4;
    globeGroup.add(ring2);

    // Part 4: Pune anchor beacon + NGO destination markers + flying food arcs
    const punePos = latLngToVec3(PUNE_HUB_COORDS.lat, PUNE_HUB_COORDS.lng, GLOBE_RADIUS * 1.03);
    const puneBeaconGeo = new THREE.SphereGeometry(0.065, 16, 16);
    const puneBeaconMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const puneBeacon = new THREE.Mesh(puneBeaconGeo, puneBeaconMat);
    puneBeacon.position.copy(punePos);
    puneBeacon.userData = { label: 'Pune Core Hub · Live Dispatch' };
    globeGroup.add(puneBeacon);

    const beaconRingGeo = new THREE.RingGeometry(0.09, 0.14, 24);
    const beaconRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8,
    });
    const beaconRing = new THREE.Mesh(beaconRingGeo, beaconRingMat);
    beaconRing.position.copy(punePos).multiplyScalar(1.015);
    beaconRing.lookAt(punePos.clone().multiplyScalar(2));
    globeGroup.add(beaconRing);

    const hubCoords = [
      { name: ngos[0]?.organizationName || 'Shivajinagar NGO Hub', lat: 18.52, lng: 73.84 },
      { name: ngos[1]?.organizationName || 'Koregaon Park Pantry', lat: 19.07, lng: 72.87 },
      { name: ngos[2]?.organizationName || 'Kothrud Community Kitchen', lat: 21.14, lng: 79.08 },
      { name: ngos[3]?.organizationName || 'Viman Nagar Rescue', lat: 12.97, lng: 77.59 },
      { name: 'Hadapsar Biogas Grid', lat: 17.38, lng: 78.48 },
      { name: 'Baner Cold-Chain Node', lat: 23.02, lng: 72.57 },
    ];

    const arcMaterial = new THREE.LineBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
    });

    const nodeMarkerGeo = new THREE.SphereGeometry(0.04, 12, 12);
    const nodeMarkerMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const packetGeo = new THREE.SphereGeometry(0.032, 10, 10);
    const packetMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });

    const clickableNodes: THREE.Mesh[] = [puneBeacon];
    const arcCurves: THREE.QuadraticBezierCurve3[] = [];
    const packets: THREE.Mesh[] = [];
    const disposableGeos: THREE.BufferGeometry[] = [
      coreGeo,
      wireGeo,
      ring1Geo,
      ring2Geo,
      puneBeaconGeo,
      beaconRingGeo,
      nodeMarkerGeo,
      packetGeo,
    ];

    hubCoords.forEach((hub, idx) => {
      // Spread hubs visibly around the regional corridor for dramatic 3D arc readability
      const spreadLat = hub.lat + (idx % 2 === 0 ? 8 : -7) * ((idx + 1) * 0.45);
      const spreadLng = hub.lng + (idx - 2) * 14;
      const targetPos = latLngToVec3(spreadLat, spreadLng, GLOBE_RADIUS * 1.025);

      const nodeMesh = new THREE.Mesh(nodeMarkerGeo, nodeMarkerMat);
      nodeMesh.position.copy(targetPos);
      nodeMesh.userData = { label: hub.name };
      globeGroup.add(nodeMesh);
      clickableNodes.push(nodeMesh);

      const mid = punePos
        .clone()
        .add(targetPos)
        .multiplyScalar(0.5)
        .normalize()
        .multiplyScalar(GLOBE_RADIUS * (1.28 + (idx % 3) * 0.08));
      const curve = new THREE.QuadraticBezierCurve3(punePos, mid, targetPos);
      arcCurves.push(curve);

      const arcPts = curve.getPoints(32);
      const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPts);
      disposableGeos.push(arcGeo);
      const arcLine = new THREE.Line(arcGeo, arcMaterial);
      globeGroup.add(arcLine);

      const packet = new THREE.Mesh(packetGeo, packetMat);
      globeGroup.add(packet);
      packets.push(packet);
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Drag-to-rotate + hover inspection
    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    let targetRotY = globeGroup.rotation.y;
    let targetRotX = globeGroup.rotation.x;
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      setDragging(true);
      prevX = e.clientX;
      prevY = e.clientY;
      renderer.domElement.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isDragging) {
        const dx = e.clientX - prevX;
        const dy = e.clientY - prevY;
        prevX = e.clientX;
        prevY = e.clientY;
        targetRotY += dx * 0.008;
        targetRotX = Math.max(-0.9, Math.min(0.9, targetRotX + dy * 0.006));
        return;
      }

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(clickableNodes, false);
      if (hits.length > 0 && hits[0].object.userData?.label) {
        const lbl = String(hits[0].object.userData.label);
        setHoveredLabel(lbl);
      }
    };

    const onPointerUp = () => {
      isDragging = false;
      setDragging(false);
    };

    const onClick = () => {
      onSelectHub?.(hoveredLabel);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);
    renderer.domElement.addEventListener('click', onClick);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 380;
      const h = container.clientHeight || 320;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize, { passive: true });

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
      if (document.visibilityState === 'hidden') {
        frameId = requestAnimationFrame(tick);
        return;
      }

      const delta = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();

      if (!isDragging) {
        targetRotY += delta * 0.22;
      }
      globeGroup.rotation.y = THREE.MathUtils.damp(globeGroup.rotation.y, targetRotY, 6, delta);
      globeGroup.rotation.x = THREE.MathUtils.damp(globeGroup.rotation.x, targetRotX, 6, delta);

      ring1.rotation.z = elapsed * 0.25;
      ring2.rotation.y = -elapsed * 0.18;

      const beaconScale = 1 + 0.35 * Math.sin(elapsed * 3.2);
      beaconRing.scale.setScalar(beaconScale);
      beaconRingMat.opacity = 0.85 - 0.35 * Math.sin(elapsed * 3.2);

      arcCurves.forEach((curve, i) => {
        const t = (elapsed * 0.35 + i * 0.19) % 1;
        curve.getPoint(t, _tmpVec);
        packets[i].position.copy(_tmpVec);
      });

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
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('click', onClick);

      disposableGeos.forEach((g) => g.dispose());
      coreMat.dispose();
      wireMat.dispose();
      ring1Mat.dispose();
      ring2Mat.dispose();
      puneBeaconMat.dispose();
      beaconRingMat.dispose();
      arcMaterial.dispose();
      nodeMarkerMat.dispose();
      packetMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [capabilities, ngos, hoveredLabel, onSelectHub]);

  if (capabilities.useLightweightMode) {
    return <FallbackGlobe2D ngosCount={ngos.length} />;
  }

  return (
    <div className="relative w-full h-[290px] sm:h-[320px] rounded-[20px] border border-emerald-400/20 bg-[#061310]/80 overflow-hidden select-none">
      <div
        ref={mountRef}
        className={`w-full h-full ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        aria-label="Interactive 3D Pune food rescue globe"
      />
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#050B0A]/85 border border-emerald-400/20 text-[11px] text-emerald-100">
        <span className="font-medium truncate">{hoveredLabel}</span>
        <span className="font-mono text-amber-300 shrink-0">Drag · Inspect</span>
      </div>
    </div>
  );
}
