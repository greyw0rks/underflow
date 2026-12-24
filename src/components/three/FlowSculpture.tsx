"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { clamp } from "@/lib/format";
import { FlowFallback } from "./FlowFallback";

const VERTEX_SHADER = `
  uniform float uTime;
  uniform vec2 uPointer;
  uniform float uScroll;
  uniform float uIntensity;

  attribute float aT;
  attribute float aU;
  attribute float aPhase;
  attribute float aAlpha;

  varying float vAlpha;
  varying float vU;
  varying float vT;
  varying float vDepth;

  void main() {
    vec3 p = position;

    float wave = sin(p.y * 1.85 + uTime * 0.42 + aPhase) * 0.036;
    float wave2 = cos(p.x * 1.45 + uTime * 0.30 + aU * 2.6) * 0.028;
    p.y += wave * (0.55 + 0.45 * sin(aT * 3.14159));
    p.z += wave2;

    vec2 pointerTarget = vec2(uPointer.x * 4.8, uPointer.y * 2.8);
    float distanceToPointer = distance(p.xy, pointerTarget);
    float pull = exp(-distanceToPointer * distanceToPointer * 0.16) * 0.075;
    p.xy += (pointerTarget - p.xy) * pull;

    float scroll = clamp(uScroll, 0.0, 1.0);
    p.x *= 1.0 + scroll * 0.18;
    p.z += aU * scroll * 0.7;
    p.y += aU * scroll * 0.22;

    vec4 viewPosition = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * viewPosition;

    float pulse = 0.5 + 0.5 * sin(aT * 7.5 - uTime * 0.55 + aPhase * 0.5);
    vAlpha = aAlpha * (0.42 + 0.35 * pulse) * uIntensity;
    vU = aU;
    vT = aT;
    vDepth = p.z;
  }
`;

const FRAGMENT_SHADER = `
  uniform vec3 uAccent;
  uniform vec3 uHighlight;
  uniform vec3 uDeep;
  uniform float uOpacity;

  varying float vAlpha;
  varying float vU;
  varying float vT;
  varying float vDepth;

  void main() {
    float depth = clamp((vDepth + 1.3) / 2.6, 0.0, 1.0);
    vec3 color = mix(uDeep, mix(uAccent, uHighlight, depth), 0.64 + 0.36 * depth);

    float highlightWave = sin(vT * 13.0 - vDepth * 1.8 + vU * 4.0) * 0.5 + 0.5;
    float highlight = smoothstep(0.72, 1.0, highlightWave);
    color = mix(color, uHighlight, highlight * 0.28);

    float alpha = vAlpha * uOpacity;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(color, alpha);
  }
`;

function buildGeometry(lineCount: number, segmentCount: number) {
  const points = [
    new THREE.Vector3(-5.6, 2.15, 0),
    new THREE.Vector3(-3.05, 2.15, 0),
    new THREE.Vector3(-1.88, 1.08, 0),
    new THREE.Vector3(-1.64, -0.56, 0),
    new THREE.Vector3(-0.8, -1.79, 0),
    new THREE.Vector3(0, -2.02, 0),
    new THREE.Vector3(0.8, -1.79, 0),
    new THREE.Vector3(1.64, -0.56, 0),
    new THREE.Vector3(1.88, 1.08, 0),
    new THREE.Vector3(3.05, 2.15, 0),
    new THREE.Vector3(5.6, 2.15, 0),
  ];
  const curve = new THREE.CatmullRomCurve3(points, false, "centripetal", 0.5);
  const samples: Array<{
    point: THREE.Vector3;
    normal: THREE.Vector3;
    t: number;
  }> = [];

  for (let sample = 0; sample <= segmentCount; sample += 1) {
    const t = sample / segmentCount;
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const normal = new THREE.Vector3(-tangent.y, tangent.x, 0).normalize();
    samples.push({ point, normal, t });
  }

  const vertexCount = lineCount * segmentCount * 2;
  const positions = new Float32Array(vertexCount * 3);
  const aT = new Float32Array(vertexCount);
  const aU = new Float32Array(vertexCount);
  const aPhase = new Float32Array(vertexCount);
  const aAlpha = new Float32Array(vertexCount);

  let cursor = 0;

  for (let line = 0; line < lineCount; line += 1) {
    const u = (line / (lineCount - 1)) * 2 - 1;
    const phase = Math.sin(line * 12.9898) * 43758.5453;
    const resolvedPhase = phase - Math.floor(phase);
    const lineAlpha = 0.34 + 0.46 * (0.5 + 0.5 * Math.sin(line * 2.31 + 0.7));
    const flutterSeed = Math.sin(line * 7.13) * 0.5 + 0.5;

    const placed = samples.map(({ point, normal, t }) => {
      const endWeight = Math.pow(Math.abs(t * 2 - 1), 1.35);
      const halfWidth = 1.23 + endWeight * 0.86;
      const ribbonOffset = u * halfWidth;
      const flutter =
        Math.sin(t * 9.0 + resolvedPhase * 6.283 + line * 0.13) *
        0.045 *
        (0.35 + flutterSeed * 0.65);
      const zTwist =
        Math.sin(t * Math.PI) * u * 0.82 +
        Math.cos(t * Math.PI * 2 + resolvedPhase * 6.283) * 0.1;

      return new THREE.Vector3(
        point.x + normal.x * (ribbonOffset + flutter),
        point.y + normal.y * (ribbonOffset + flutter),
        zTwist,
      );
    });

    for (let segment = 0; segment < segmentCount; segment += 1) {
      const t0 = segment / segmentCount;
      const t1 = (segment + 1) / segmentCount;
      const first = placed[segment];
      const second = placed[segment + 1];

      for (const [vertex, t] of [
        [first, t0],
        [second, t1],
      ] as const) {
        positions[cursor * 3] = vertex.x;
        positions[cursor * 3 + 1] = vertex.y;
        positions[cursor * 3 + 2] = vertex.z;
        aT[cursor] = t;
        aU[cursor] = u;
        aPhase[cursor] = resolvedPhase * 6.283;
        aAlpha[cursor] = lineAlpha;
        cursor += 1;
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aT", new THREE.BufferAttribute(aT, 1));
  geometry.setAttribute("aU", new THREE.BufferAttribute(aU, 1));
  geometry.setAttribute("aPhase", new THREE.BufferAttribute(aPhase, 1));
  geometry.setAttribute("aAlpha", new THREE.BufferAttribute(aAlpha, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

function fitCamera(camera: THREE.PerspectiveCamera, aspect: number) {
  const sculptureWidth = 12.3;
  const sculptureHeight = 6.6;
  const halfFov = THREE.MathUtils.degToRad(camera.fov) / 2;
  const fitHeight = sculptureHeight / 2 / Math.tan(halfFov);
  const fitWidth = sculptureWidth / 2 / (Math.tan(halfFov) * Math.max(aspect, 0.5));
  camera.position.z = Math.max(fitHeight, fitWidth) * 1.04;
  camera.updateProjectionMatrix();
}

export default function FlowSculpture({ className }: { className?: string }) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = reducedMotionQuery.matches;
    let disposed = false;
    let visible = true;
    let raf = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let geometry: THREE.BufferGeometry | null = null;
    let material: THREE.ShaderMaterial | null = null;
    let scene: THREE.Scene | null = null;
    let camera: THREE.PerspectiveCamera | null = null;
    let observer: IntersectionObserver | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let lastTime = performance.now();
    let elapsed = 3.4;
    const pointer = new THREE.Vector2(0, 0);
    const targetPointer = new THREE.Vector2(0, 0);
    let scrollProgress = 0;
    let targetScroll = 0;

    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      setFailed(true);
      return;
    }

    if (!renderer) {
      setFailed(true);
      return;
    }

    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = "flow-canvas";
    renderer.domElement.setAttribute("aria-hidden", "true");
    mount.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    fitCamera(camera, 1.2);

    const isCompact = window.innerWidth < 768;
    const lineCount = isCompact ? 86 : 148;
    const segmentCount = isCompact ? 104 : 168;
    geometry = buildGeometry(lineCount, segmentCount);

    material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: elapsed },
        uPointer: { value: pointer },
        uScroll: { value: 0 },
        uIntensity: { value: 1 },
        uOpacity: { value: 0.95 },
        uAccent: { value: new THREE.Color("#c1ff00") },
        uHighlight: { value: new THREE.Color("#d7ff60") },
        uDeep: { value: new THREE.Color("#719f00") },
      },
    });

    const ribbons = new THREE.LineSegments(geometry, material);
    const group = new THREE.Group();
    group.rotation.z = -0.035;
    group.position.set(0, 0.04, 0);
    group.add(ribbons);
    scene.add(group);

    const resize = () => {
      if (!mount || !renderer || !camera) return;
      const width = Math.max(1, mount.clientWidth);
      const height = Math.max(1, mount.clientHeight);
      const aspect = width / height;
      renderer.setPixelRatio(
        Math.min(window.devicePixelRatio || 1, isCompact ? 1.5 : 1.75),
      );
      renderer.setSize(width, height, false);
      camera.aspect = aspect;
      fitCamera(camera, aspect);
    };

    resize();
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(mount);

    const renderFrame = (now: number, advance: boolean) => {
      if (!renderer || !scene || !camera || !material || disposed) return;
      const delta = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (advance && !reducedMotion) {
        elapsed += delta;
        pointer.lerp(targetPointer, 0.045);
        scrollProgress += (targetScroll - scrollProgress) * 0.06;

        group.rotation.y = pointer.x * 0.105 + scrollProgress * 0.05;
        group.rotation.x = -pointer.y * 0.075 - scrollProgress * 0.08;
        group.position.y = 0.04 + scrollProgress * 0.28;

        material.uniforms.uTime.value = elapsed;
        material.uniforms.uPointer.value.copy(pointer);
        material.uniforms.uScroll.value = scrollProgress;
      }

      renderer.render(scene, camera);
    };

    const loop = (now: number) => {
      if (disposed) return;
      if (visible && !document.hidden) {
        renderFrame(now, true);
      }
      raf = window.requestAnimationFrame(loop);
    };

    if (reducedMotion) {
      renderFrame(performance.now(), false);
    } else {
      lastTime = performance.now();
      raf = window.requestAnimationFrame(loop);
    }

    const onPointerMove = (event: PointerEvent) => {
      const rect = mount.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      targetPointer.x = clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      targetPointer.y = clamp(-(((event.clientY - rect.top) / rect.height) * 2 - 1), -1, 1);
    };

    const onPointerLeave = () => {
      targetPointer.set(0, 0);
    };

    const onScroll = () => {
      const rect = mount.getBoundingClientRect();
      targetScroll = clamp(-rect.top / Math.max(rect.height, window.innerHeight * 0.75), 0, 1);
      if (reducedMotion) renderFrame(performance.now(), false);
    };

    const onReducedMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      if (reducedMotion) {
        window.cancelAnimationFrame(raf);
        renderFrame(performance.now(), false);
      } else {
        lastTime = performance.now();
        raf = window.requestAnimationFrame(loop);
      }
    };

    const onVisibilityChange = () => {
      if (!document.hidden) lastTime = performance.now();
    };

    mount.addEventListener("pointermove", onPointerMove, { passive: true });
    mount.addEventListener("pointerleave", onPointerLeave, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);
    reducedMotionQuery.addEventListener("change", onReducedMotionChange);

    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(
        ([entry]) => {
          visible = entry.isIntersecting;
          if (visible) lastTime = performance.now();
        },
        { threshold: 0.02 },
      );
      observer.observe(mount);
    }

    onScroll();
    setReady(true);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(raf);
      observer?.disconnect();
      resizeObserver?.disconnect();
      mount.removeEventListener("pointermove", onPointerMove);
      mount.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      reducedMotionQuery.removeEventListener("change", onReducedMotionChange);
      geometry?.dispose();
      material?.dispose();
      renderer?.dispose();
      if (renderer?.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (failed) {
    return (
      <div className={`flow-mount ${className ?? ""}`}>
        <FlowFallback className="flow-canvas-fallback" />
      </div>
    );
  }

  return (
    <div className={`flow-mount ${className ?? ""}`} aria-hidden="true">
      <FlowFallback className={`flow-canvas-fallback ${ready ? "is-hidden" : ""}`} />
      <div ref={mountRef} className={`flow-canvas-host ${ready ? "is-ready" : ""}`} />
    </div>
  );
}
