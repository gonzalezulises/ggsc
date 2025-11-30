import { useState, useEffect, useRef, useCallback } from 'react';

const MATERIALS = {
  magnetite_oil: { name: "Magnetite in Oil", desc: "Fe₃O₄", baseColor: [15, 15, 20], iridescence: 0.8, specularPower: 48, viscosity: 0.88, magneticResponse: 1.0, surfaceTension: 0.7, spikeSharpness: 1.0, fresnelColor: [40, 60, 100], particleCount: 28, saturationM: 28, color: '#4af', icon: "⚫" },
  cobalt_oil: { name: "Cobalt in Oil", desc: "Co", baseColor: [20, 25, 45], iridescence: 0.6, specularPower: 64, viscosity: 0.85, magneticResponse: 1.4, surfaceTension: 0.65, spikeSharpness: 1.2, fresnelColor: [60, 80, 180], particleCount: 25, saturationM: 35, color: '#66f', icon: "🔵" },
  iron_oil: { name: "Iron in Oil", desc: "Fe", baseColor: [35, 30, 25], iridescence: 0.3, specularPower: 24, viscosity: 0.82, magneticResponse: 1.6, surfaceTension: 0.5, spikeSharpness: 1.4, fresnelColor: [100, 70, 50], particleCount: 24, saturationM: 42, color: '#fa4', icon: "🟤" },
  nickel_oil: { name: "Nickel in Oil", desc: "Ni", baseColor: [40, 42, 45], iridescence: 0.5, specularPower: 56, viscosity: 0.86, magneticResponse: 0.8, surfaceTension: 0.75, spikeSharpness: 0.8, fresnelColor: [120, 125, 130], particleCount: 30, saturationM: 18, color: '#aaa', icon: "⚪" },
  magnetite_water: { name: "Magnetite in Water", desc: "Fe₃O₄ aq", baseColor: [25, 20, 15], iridescence: 0.4, specularPower: 32, viscosity: 0.45, magneticResponse: 0.7, surfaceTension: 1.2, spikeSharpness: 0.6, fresnelColor: [50, 70, 90], particleCount: 32, saturationM: 22, color: '#4dd', icon: "💧" },
  iron_water: { name: "Iron in Water", desc: "Fe aq", baseColor: [50, 35, 25], iridescence: 0.2, specularPower: 16, viscosity: 0.40, magneticResponse: 1.1, surfaceTension: 1.0, spikeSharpness: 0.5, fresnelColor: [80, 60, 45], particleCount: 30, saturationM: 32, color: '#f84', icon: "🟠" }
};

const langevinM = (H, Ms, a = 0.015) => {
  if (H === 0) return 0;
  const x = a * H;
  return Ms * (1 / Math.tanh(x) - 1 / x);
};

const smoothVoronoi = (x, y, particles, k = 28) => {
  let res = 0;
  for (const p of particles) {
    const dx = x - p.x, dy = y - p.y;
    res += Math.exp(-k * Math.sqrt(dx * dx + dy * dy) / 100);
  }
  return res > 0 ? -Math.log(res) / k * 100 : 100;
};

function FluidCanvas({ material, magnetPos, setMagnetPos, magnetStrength, showParticles, size, onHChange, label }) {
  const canvasRef = useRef(null);
  const particlesRef = useRef([]);
  const animationRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const FLUID_CENTER = { x: size / 2, y: size * 0.68 };
  const FLUID_RADIUS = size * 0.35;

  useEffect(() => {
    const particles = [];
    const count = material.particleCount;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const r = FLUID_RADIUS * (0.25 + Math.random() * 0.4);
      particles.push({ x: FLUID_CENTER.x + Math.cos(angle) * r, y: FLUID_CENTER.y + Math.sin(angle) * r * 0.3, vx: 0, vy: 0, ax: 0, ay: 0 });
    }
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2;
      const r = FLUID_RADIUS * 0.12;
      particles.push({ x: FLUID_CENTER.x + Math.cos(angle) * r, y: FLUID_CENTER.y + Math.sin(angle) * r * 0.3, vx: 0, vy: 0, ax: 0, ay: 0 });
    }
    particlesRef.current = particles;
  }, [material, size, FLUID_CENTER.x, FLUID_CENTER.y, FLUID_RADIUS]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const render = () => {
      const particles = particlesRef.current;
      const mat = material;

      // Update particles
      const REST_DENSITY = 60 / mat.spikeSharpness;
      const STIFFNESS = 0.3 * mat.spikeSharpness;
      const DAMPING = mat.viscosity;

      const dx = FLUID_CENTER.x - magnetPos.x;
      const dy = FLUID_CENTER.y - magnetPos.y;
      const distToFluid = Math.sqrt(dx * dx + dy * dy);
      const H = Math.min(250, (magnetStrength * 3 * mat.magneticResponse) / (1 + distToFluid * 0.02));
      onHChange(H);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.ax = 0; p.ay = 0;
        const dxm = magnetPos.x - p.x, dym = magnetPos.y - p.y;
        const distMag = Math.sqrt(dxm * dxm + dym * dym) + 1;
        const magForce = magnetStrength * mat.magneticResponse * 0.6 / (distMag * 0.5);
        p.ax += (dxm / distMag) * magForce;
        p.ay += (dym / distMag) * magForce;

        for (let j = 0; j < particles.length; j++) {
          if (i === j) continue;
          const px = p.x - particles[j].x, py = p.y - particles[j].y;
          const dist = Math.sqrt(px * px + py * py) + 0.1;
          if (dist < REST_DENSITY) {
            const pressure = STIFFNESS * (1 - dist / REST_DENSITY);
            p.ax += (px / dist) * pressure;
            p.ay += (py / dist) * pressure;
          }
        }

        const tcx = FLUID_CENTER.x - p.x, tcy = FLUID_CENTER.y - p.y;
        const dc = Math.sqrt(tcx * tcx + tcy * tcy);
        if (dc > FLUID_RADIUS * 0.5) {
          const tension = (dc - FLUID_RADIUS * 0.5) * 0.02 * mat.surfaceTension;
          p.ax += (tcx / dc) * tension;
          p.ay += (tcy / dc) * tension;
        }
      }

      for (const p of particles) {
        p.vx = (p.vx + p.ax) * DAMPING;
        p.vy = (p.vy + p.ay) * DAMPING;
        p.x = Math.max(15, Math.min(size - 15, p.x + p.vx));
        p.y = Math.max(size * 0.4, Math.min(size - 10, p.y + p.vy));
      }

      // Draw
      const bgGrad = ctx.createLinearGradient(0, 0, 0, size);
      bgGrad.addColorStop(0, '#030308');
      bgGrad.addColorStop(1, '#0a0a12');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, size, size);

      // Render fluid
      const resolution = 3;
      const heightMap = [];
      const cols = Math.ceil(size / resolution), rows = Math.ceil(size / resolution);
      for (let y = 0; y < rows; y++) {
        heightMap[y] = [];
        for (let x = 0; x < cols; x++) {
          const px = x * resolution, py = y * resolution;
          const dist = smoothVoronoi(px, py, particles);
          const tcx = px - FLUID_CENTER.x, tcy = (py - FLUID_CENTER.y) * 2.2;
          const dc = Math.sqrt(tcx * tcx + tcy * tcy);
          const edge = 1 - Math.min(1, Math.max(0, (dc - FLUID_RADIUS * 0.4) / (FLUID_RADIUS * 0.6)));
          heightMap[y][x] = Math.max(0, (50 * mat.spikeSharpness - dist) * edge * edge * (3 - 2 * edge));
        }
      }

      for (let y = 1; y < rows - 1; y++) {
        for (let x = 1; x < cols - 1; x++) {
          const h = heightMap[y][x];
          if (h > 0.3) {
            const px = x * resolution, py = y * resolution;
            const nx = (heightMap[y][x - 1] - heightMap[y][x + 1]) / 2;
            const ny = (heightMap[y - 1]?.[x] - heightMap[y + 1]?.[x]) / 2 || 0;
            const nLen = Math.sqrt(nx * nx + ny * ny + 1);
            const fresnel = Math.pow(1 - 1 / nLen, 3);
            const specDot = Math.max(0, (nx * 0.4 - ny + 0.6) / (nLen * 1.17));
            const specular = Math.pow(specDot, mat.specularPower);
            const irid = fresnel * 3 * mat.iridescence;
            const r = Math.min(255, mat.baseColor[0] + fresnel * mat.fresnelColor[0] * (Math.sin(irid * Math.PI) * 0.5 + 0.5) + specular * 200);
            const g = Math.min(255, mat.baseColor[1] + fresnel * mat.fresnelColor[1] * (Math.sin(irid * Math.PI + 2) * 0.5 + 0.5) + specular * 200);
            const b = Math.min(255, mat.baseColor[2] + fresnel * mat.fresnelColor[2] * (Math.sin(irid * Math.PI + 4) * 0.5 + 0.5) + specular * 230);
            ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
            ctx.fillRect(px, py, resolution, resolution);
          }
        }
      }

      if (showParticles) {
        ctx.fillStyle = 'rgba(255,100,100,0.7)';
        for (const p of particles) { ctx.beginPath(); ctx.arc(p.x, p.y, 2, 0, Math.PI * 2); ctx.fill(); }
      }

      // Magnet
      const glowGrad = ctx.createRadialGradient(magnetPos.x, magnetPos.y, 0, magnetPos.x, magnetPos.y, 35);
      glowGrad.addColorStop(0, 'rgba(255,70,70,0.4)');
      glowGrad.addColorStop(1, 'rgba(255,40,40,0)');
      ctx.fillStyle = glowGrad;
      ctx.beginPath(); ctx.arc(magnetPos.x, magnetPos.y, 35, 0, Math.PI * 2); ctx.fill();

      const magGrad = ctx.createRadialGradient(magnetPos.x - 2, magnetPos.y - 2, 0, magnetPos.x, magnetPos.y, 12);
      magGrad.addColorStop(0, '#ff6060');
      magGrad.addColorStop(1, '#600808');
      ctx.beginPath(); ctx.arc(magnetPos.x, magnetPos.y, 12, 0, Math.PI * 2);
      ctx.fillStyle = magGrad; ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 9px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('N', magnetPos.x, magnetPos.y);

      // Label
      ctx.fillStyle = mat.color;
      ctx.font = 'bold 10px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(label, size / 2, 14);

      animationRef.current = requestAnimationFrame(render);
    };
    render();
    return () => cancelAnimationFrame(animationRef.current);
  }, [material, magnetPos, magnetStrength, showParticles, size, onHChange, label, FLUID_CENTER.x, FLUID_CENTER.y, FLUID_RADIUS]);

  const handleMove = (clientX, clientY) => {
    if (!isDragging) return;
    const rect = canvasRef.current.getBoundingClientRect();
    setMagnetPos({
      x: Math.max(15, Math.min(size - 15, clientX - rect.left)),
      y: Math.max(15, Math.min(size * 0.55, clientY - rect.top))
    });
  };

  return (
    <canvas ref={canvasRef} width={size} height={size}
      className="rounded-lg cursor-move touch-none"
      onMouseDown={() => setIsDragging(true)} onMouseUp={() => setIsDragging(false)} onMouseLeave={() => setIsDragging(false)}
      onMouseMove={(e) => handleMove(e.clientX, e.clientY)}
      onTouchStart={() => setIsDragging(true)} onTouchEnd={() => setIsDragging(false)}
      onTouchMove={(e) => { e.preventDefault(); handleMove(e.touches[0].clientX, e.touches[0].clientY); }} />
  );
}

function MagGraph({ material1, material2, H1, H2, width, height, compare }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const ctx = canvasRef.current.getContext('2d');
    const W = width, H = height;
    const pad = { top: 20, right: 10, bottom: 28, left: 36 };
    const pW = W - pad.left - pad.right, pH = H - pad.top - pad.bottom;

    ctx.fillStyle = '#0a0a12';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = '#333'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(pad.left, pad.top); ctx.lineTo(pad.left, H - pad.bottom); ctx.lineTo(W - pad.right, H - pad.bottom); ctx.stroke();

    ctx.fillStyle = '#666'; ctx.font = '8px system-ui'; ctx.textAlign = 'center';
    for (let i = 0; i <= 5; i++) {
      const x = pad.left + (i / 5) * pW;
      ctx.fillText((i * 50).toString(), x, H - pad.bottom + 10);
      ctx.strokeStyle = '#1a1a1a'; ctx.beginPath(); ctx.moveTo(x, pad.top); ctx.lineTo(x, H - pad.bottom); ctx.stroke();
    }
    ctx.textAlign = 'right';
    const maxM = 45;
    for (let i = 0; i <= 4; i++) {
      const y = H - pad.bottom - (i / 4) * pH;
      ctx.fillStyle = '#666'; ctx.fillText(((i / 4) * maxM).toFixed(0), pad.left - 4, y + 3);
      ctx.strokeStyle = '#1a1a1a'; ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(W - pad.right, y); ctx.stroke();
    }

    ctx.fillStyle = '#555'; ctx.font = '8px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('H (kA/m)', W / 2, H - 3);
    ctx.save(); ctx.translate(9, H / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('M (kA/m)', 0, 0); ctx.restore();

    // Draw curves
    const drawCurve = (mat, highlight) => {
      ctx.strokeStyle = highlight ? mat.color : '#333';
      ctx.lineWidth = highlight ? 2 : 1;
      ctx.beginPath();
      for (let i = 0; i <= 100; i++) {
        const Hv = i * 2.5, Mv = langevinM(Hv, mat.saturationM);
        const x = pad.left + (Hv / 250) * pW, y = H - pad.bottom - (Mv / maxM) * pH;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    Object.values(MATERIALS).forEach(m => drawCurve(m, false));
    drawCurve(material1, true);
    if (compare) drawCurve(material2, true);

    // Draw dots
    const drawDot = (Hval, mat, colorOverride) => {
      const Mval = langevinM(Hval, mat.saturationM);
      const dx = pad.left + (Hval / 250) * pW, dy = H - pad.bottom - (Mval / maxM) * pH;
      ctx.setLineDash([2, 2]); ctx.strokeStyle = colorOverride || mat.color; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(dx, H - pad.bottom); ctx.lineTo(dx, dy); ctx.lineTo(pad.left, dy); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = colorOverride || mat.color;
      ctx.beginPath(); ctx.arc(dx, dy, 4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke();
    };

    drawDot(H1, material1, compare ? '#f44' : null);
    if (compare) drawDot(H2, material2, '#4f4');

  }, [material1, material2, H1, H2, width, height, compare]);

  return <canvas ref={canvasRef} width={width} height={height} className="rounded" />;
}

export default function FerrofluidLab() {
  const [compare, setCompare] = useState(false);
  const [mat1Key, setMat1Key] = useState('magnetite_oil');
  const [mat2Key, setMat2Key] = useState('iron_oil');
  const [magPos1, setMagPos1] = useState({ x: 90, y: 70 });
  const [magPos2, setMagPos2] = useState({ x: 90, y: 70 });
  const [strength, setStrength] = useState(60);
  const [showParticles, setShowParticles] = useState(false);
  const [H1, setH1] = useState(0);
  const [H2, setH2] = useState(0);
  const [screenW, setScreenW] = useState(400);

  useEffect(() => {
    const update = () => setScreenW(window.innerWidth);
    update(); window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const mat1 = MATERIALS[mat1Key], mat2 = MATERIALS[mat2Key];
  const isSmall = screenW < 640;
  const canvasSize = compare ? (isSmall ? Math.min(175, (screenW - 48) / 2) : 180) : (isSmall ? Math.min(320, screenW - 32) : 340);
  const graphW = isSmall ? Math.min(screenW - 32, 320) : (compare ? 340 : 300);
  const graphH = isSmall ? 130 : 150;

  const M1 = langevinM(H1, mat1.saturationM);
  const M2 = langevinM(H2, mat2.saturationM);

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-900 to-black p-2 sm:p-3 flex flex-col items-center">
      <div className="text-center mb-3 sm:mb-4">
        <h1 className="text-2xl sm:text-4xl md:text-5xl font-black text-white mb-1 tracking-tight">
          🧲 Ferrofluid Laboratory
        </h1>
        <p className="text-lg sm:text-2xl md:text-3xl text-blue-400 font-bold">by Gabriel Gonzalez Y11</p>
        <p className="text-xs sm:text-sm text-gray-400 mt-0.5">Science Fair Dec/2025</p>
      </div>

      <div className="flex flex-col items-center gap-2 w-full max-w-4xl">
        {/* Canvases */}
        <div className={`flex ${compare ? 'gap-2' : ''} justify-center`}>
          <FluidCanvas material={mat1} magnetPos={magPos1} setMagnetPos={setMagPos1} magnetStrength={strength}
            showParticles={showParticles} size={canvasSize} onHChange={setH1} label={mat1.name} />
          {compare && (
            <FluidCanvas material={mat2} magnetPos={magPos2} setMagnetPos={setMagPos2} magnetStrength={strength}
              showParticles={showParticles} size={canvasSize} onHChange={setH2} label={mat2.name} />
          )}
        </div>
        <p className="text-gray-500 text-xs">Drag magnet{compare ? 's' : ''} to interact</p>

        {/* Graph */}
        <div className="bg-gray-800/50 rounded-lg p-2 w-full" style={{ maxWidth: graphW + 16 }}>
          <h3 className="text-xs text-gray-400 mb-1">Magnetization Curve (M vs H)</h3>
          <MagGraph material1={mat1} material2={mat2} H1={H1} H2={H2} width={graphW} height={graphH} compare={compare} />
          <div className={`flex ${compare ? 'justify-between' : 'justify-center gap-6'} text-xs mt-1 flex-wrap`}>
            <span style={{ color: compare ? '#f44' : mat1.color }}>
              {compare && '● '}{mat1.desc}: H=<b>{H1.toFixed(0)}</b> M=<b>{M1.toFixed(1)}</b>
            </span>
            {compare && (
              <span style={{ color: '#4f4' }}>● {mat2.desc}: H=<b>{H2.toFixed(0)}</b> M=<b>{M2.toFixed(1)}</b></span>
            )}
          </div>
        </div>

        {/* Controls */}
        <div className={`grid ${isSmall ? 'grid-cols-1' : 'grid-cols-2'} gap-2 w-full`} style={{ maxWidth: 500 }}>
          <div className="bg-gray-800/50 rounded-lg p-2">
            <label className="text-gray-400 text-xs">{compare ? 'Material A' : 'Material'}</label>
            <select value={mat1Key} onChange={(e) => setMat1Key(e.target.value)}
              className="w-full bg-gray-900 text-white text-xs p-1.5 rounded border border-gray-700 mt-1">
              {Object.entries(MATERIALS).map(([k, m]) => <option key={k} value={k}>{m.icon} {m.name}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-x-2 text-xs mt-1">
              <span className="text-gray-500">Response</span><span className="text-right text-white">{(mat1.magneticResponse * 100).toFixed(0)}%</span>
              <span className="text-gray-500">Viscosity</span><span className="text-right text-white">{(mat1.viscosity * 100).toFixed(0)}%</span>
              <span className="text-gray-500">Saturation</span><span className="text-right text-white">{mat1.saturationM} kA/m</span>
            </div>
          </div>

          {compare ? (
            <div className="bg-gray-800/50 rounded-lg p-2">
              <label className="text-gray-400 text-xs">Material B</label>
              <select value={mat2Key} onChange={(e) => setMat2Key(e.target.value)}
                className="w-full bg-gray-900 text-white text-xs p-1.5 rounded border border-gray-700 mt-1">
                {Object.entries(MATERIALS).map(([k, m]) => <option key={k} value={k}>{m.icon} {m.name}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-x-2 text-xs mt-1">
                <span className="text-gray-500">Response</span><span className="text-right text-white">{(mat2.magneticResponse * 100).toFixed(0)}%</span>
                <span className="text-gray-500">Viscosity</span><span className="text-right text-white">{(mat2.viscosity * 100).toFixed(0)}%</span>
                <span className="text-gray-500">Saturation</span><span className="text-right text-white">{mat2.saturationM} kA/m</span>
              </div>
            </div>
          ) : (
            <div className="bg-gray-800/50 rounded-lg p-2">
              <label className="text-gray-300 text-xs flex justify-between">
                <span>Field Strength</span><span className="text-blue-400">{strength}%</span>
              </label>
              <input type="range" min="15" max="100" value={strength} onChange={(e) => setStrength(Number(e.target.value))}
                className="w-full h-1.5 bg-gray-700 rounded appearance-none cursor-pointer mt-1" />
              <div className="flex flex-col gap-1 mt-2">
                <label className="flex items-center gap-2 text-gray-300 text-xs cursor-pointer">
                  <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} className="w-3 h-3 rounded" />
                  Comparison Mode
                </label>
                <label className="flex items-center gap-2 text-gray-300 text-xs cursor-pointer">
                  <input type="checkbox" checked={showParticles} onChange={(e) => setShowParticles(e.target.checked)} className="w-3 h-3 rounded" />
                  Show SPH Particles
                </label>
              </div>
            </div>
          )}
        </div>

        {compare && (
          <div className="bg-gray-800/50 rounded-lg p-2 w-full" style={{ maxWidth: 500 }}>
            <label className="text-gray-300 text-xs flex justify-between">
              <span>Field Strength</span><span className="text-blue-400">{strength}%</span>
            </label>
            <input type="range" min="15" max="100" value={strength} onChange={(e) => setStrength(Number(e.target.value))}
              className="w-full h-1.5 bg-gray-700 rounded appearance-none cursor-pointer mt-1" />
            <div className="flex gap-4 mt-2 flex-wrap">
              <label className="flex items-center gap-2 text-gray-300 text-xs cursor-pointer">
                <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} className="w-3 h-3 rounded" />
                Comparison Mode
              </label>
              <label className="flex items-center gap-2 text-gray-300 text-xs cursor-pointer">
                <input type="checkbox" checked={showParticles} onChange={(e) => setShowParticles(e.target.checked)} className="w-3 h-3 rounded" />
                Show SPH Particles
              </label>
            </div>
          </div>
        )}

        {/* Info */}
        <div className="bg-blue-900/20 rounded-lg p-2 text-xs w-full" style={{ maxWidth: 500 }}>
          <h4 className="text-blue-400 font-semibold">📊 Langevin Magnetization Model</h4>
          <p className="text-gray-300 mt-1">M = Ms × [coth(αH) - 1/(αH)]. Each material has unique saturation (Ms). {compare ? 'Red dot = Material A, Green dot = Material B.' : 'Red dot tracks real-time H value.'}</p>
        </div>
      </div>
    </div>
  );
}