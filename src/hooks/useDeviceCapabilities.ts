import { useEffect, useState } from 'react';

export interface DeviceCapabilities {
  prefersReducedMotion: boolean;
  isMobile: boolean;
  isLowEnd: boolean;
  webglSupported: boolean;
  isSoftwareGl: boolean;
  isTabHidden: boolean;
  useLightweightMode: boolean;
}

function detectWebGl(): { supported: boolean; softwareGl: boolean } {
  if (typeof document === 'undefined') {
    return { supported: false, softwareGl: true };
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return { supported: false, softwareGl: true };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const softwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { supported: true, softwareGl };
  } catch {
    return { supported: false, softwareGl: true };
  }
}

export function useDeviceCapabilities(): DeviceCapabilities {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 768;
  });

  const [isTabHidden, setIsTabHidden] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    return document.visibilityState === 'hidden';
  });

  const [webglInfo] = useState<{ supported: boolean; softwareGl: boolean }>(() =>
    detectWebGl()
  );

  const [isLowEnd] = useState<boolean>(() => {
    if (typeof navigator === 'undefined') return false;
    const cores = navigator.hardwareConcurrency || 4;
    const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 8;
    return cores <= 2 || mem <= 2;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMqChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onMqChange);

    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize, { passive: true });

    const onVisibility = () => setIsTabHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      mq.removeEventListener('change', onMqChange);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const useLightweightMode =
    prefersReducedMotion || !webglInfo.supported || isLowEnd || isMobile;

  return {
    prefersReducedMotion,
    isMobile,
    isLowEnd,
    webglSupported: webglInfo.supported,
    isSoftwareGl: webglInfo.softwareGl,
    isTabHidden,
    useLightweightMode,
  };
}
