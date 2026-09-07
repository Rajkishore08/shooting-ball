/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { getStrategicHint, TargetCandidate } from '../services/geminiService';
import { sound } from '../services/soundService';
import { GestureClassifier, GestureDetectionResult } from '../services/gestureRecognizer';
import { 
  Point, 
  Bubble, 
  Particle, 
  BubbleColor, 
  DebugInfo, 
  GestureType, 
  ShotType, 
  FallingBubble, 
  FloatingText, 
  Projectile 
} from '../types';
import { 
  Loader2, 
  Trophy, 
  BrainCircuit, 
  Play, 
  MousePointerClick, 
  Eye, 
  Terminal, 
  AlertTriangle, 
  Target, 
  Lightbulb, 
  Monitor, 
  Volume2, 
  VolumeX, 
  Sparkles, 
  Flame, 
  Zap, 
  Hand, 
  HelpCircle,
  CheckCircle2
} from 'lucide-react';

const PINCH_GRAB_DIST = 0.055;
const PINCH_HOLD_DIST = 0.080;
const PINCH_RELEASE_DIST = 0.088;
const MIN_FIRE_DRAG = 45;
const MIN_PINCH_HOLD_MS = 140;
const GRAVITY = 0.0; 
const FRICTION = 0.998; 

const BUBBLE_RADIUS = 22;
const ROW_HEIGHT = BUBBLE_RADIUS * Math.sqrt(3);
const GRID_COLS = 12;
const GRID_ROWS = 8;
const SLINGSHOT_BOTTOM_OFFSET = 220;

const MAX_DRAG_DIST = 180;
const MIN_FORCE_MULT = 0.15;
const MAX_FORCE_MULT = 0.45;

// Material Design Colors & Scoring Strategy
const COLOR_CONFIG: Record<BubbleColor, { hex: string, points: number, label: string }> = {
  red:    { hex: '#ef5350', points: 100, label: 'Red' },     
  blue:   { hex: '#42a5f5', points: 150, label: 'Blue' },    
  green:  { hex: '#66bb6a', points: 200, label: 'Green' },   
  yellow: { hex: '#ffee58', points: 250, label: 'Yellow' },  
  purple: { hex: '#ab47bc', points: 300, label: 'Purple' },  
  orange: { hex: '#ffa726', points: 500, label: 'Orange' }   
};

const COLOR_KEYS: BubbleColor[] = ['red', 'blue', 'green', 'yellow', 'purple', 'orange'];

// Color Helper for Gradients
const adjustColor = (color: string, amount: number) => {
  const hex = color.replace('#', '');
  const r = Math.max(0, Math.min(255, parseInt(hex.substring(0, 2), 16) + amount));
  const g = Math.max(0, Math.min(255, parseInt(hex.substring(2, 4), 16) + amount));
  const b = Math.max(0, Math.min(255, parseInt(hex.substring(4, 6), 16) + amount));
  
  const componentToHex = (c: number) => {
    const hex = c.toString(16);
    return hex.length === 1 ? "0" + hex : hex;
  };
  
  return "#" + componentToHex(r) + componentToHex(g) + componentToHex(b);
};

const GESTURE_LABELS: Record<GestureType, { label: string, icon: string, hint: string }> = {
  idle: { label: 'Ready', icon: '🖐️', hint: 'Aim with Pinch, or use gestures for powers' },
  pinch: { label: 'Pinch & Pull', icon: '👌', hint: 'Pull back to aim and release to shoot' },
  fist: { label: 'Bomb Mode', icon: '✊', hint: 'Explosive blast clears surrounding area!' },
  peace: { label: 'Triple Split', icon: '✌️', hint: 'Fires 3 spread bubbles simultaneously!' },
  thumbs_up: { label: 'Cycle Color', icon: '👍', hint: 'Switched to next available ammo color' },
  open_palm: { label: 'AI Tactical Scan', icon: '🖐️', hint: 'Gemini 3 Flash analyzes board strategy' },
  pointing: { label: 'Air Pointing', icon: '☝️', hint: 'Hover finger over bottom color to equip' }
};

const GeminiSlingshot: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameContainerRef = useRef<HTMLDivElement>(null);
  
  // Game State Refs
  const ballPos = useRef<Point>({ x: 0, y: 0 });
  const anchorPos = useRef<Point>({ x: 0, y: 0 });
  const isPinching = useRef<boolean>(false);
  const pinchStartTime = useRef<number>(0);
  const lostHandFrames = useRef<number>(0);
  const bubbles = useRef<Bubble[]>([]);
  const particles = useRef<Particle[]>([]);
  const fallingBubbles = useRef<FallingBubble[]>([]);
  const floatingTexts = useRef<FloatingText[]>([]);
  const projectiles = useRef<Projectile[]>([]);
  const scoreRef = useRef<number>(0);
  const comboStreak = useRef<number>(0);
  const screenShake = useRef<{ x: number, y: number, intensity: number }>({ x: 0, y: 0, intensity: 0 });
  
  const aimTargetRef = useRef<Point | null>(null);
  const isAiThinkingRef = useRef<boolean>(false);
  const captureRequestRef = useRef<boolean>(false);
  const selectedColorRef = useRef<BubbleColor>('red');
  const activeShotTypeRef = useRef<ShotType>('normal');
  const currentGestureRef = useRef<GestureType>('idle');
  const classifierRef = useRef<GestureClassifier>(new GestureClassifier());
  const hoverColorTimerRef = useRef<{ color: BubbleColor | null, time: number }>({ color: null, time: 0 });

  // React State
  const [loading, setLoading] = useState(true);
  const [aiHint, setAiHint] = useState<string | null>("Initializing strategy engine...");
  const [aiRationale, setAiRationale] = useState<string | null>(null);
  const [aimTarget, setAimTarget] = useState<Point | null>(null);
  const [score, setScore] = useState(0);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [selectedColor, setSelectedColor] = useState<BubbleColor>('red');
  const [availableColors, setAvailableColors] = useState<BubbleColor[]>([]);
  const [aiRecommendedColor, setAiRecommendedColor] = useState<BubbleColor | null>(null);
  const [debugInfo, setDebugInfo] = useState<DebugInfo | null>(null);
  const [currentGesture, setCurrentGesture] = useState<GestureType>('idle');
  const [activeShotType, setActiveShotType] = useState<ShotType>('normal');
  const [isMuted, setIsMuted] = useState(false);
  const [showGestureGuide, setShowGestureGuide] = useState(false);
  const [hoveredColorKey, setHoveredColorKey] = useState<BubbleColor | null>(null);

  // Sync state to ref
  useEffect(() => {
    selectedColorRef.current = selectedColor;
  }, [selectedColor]);

  useEffect(() => {
    aimTargetRef.current = aimTarget;
  }, [aimTarget]);

  useEffect(() => {
    isAiThinkingRef.current = isAiThinking;
  }, [isAiThinking]);

  useEffect(() => {
    activeShotTypeRef.current = activeShotType;
  }, [activeShotType]);

  const addFloatingText = (text: string, x: number, y: number, color = '#ffffff', scale = 1.0) => {
    floatingTexts.current.push({
      id: `${Date.now()}-${Math.random()}`,
      text,
      x,
      y,
      vy: -1.5,
      color,
      alpha: 1.0,
      scale
    });
  };

  const getBubblePos = (row: number, col: number, width: number) => {
    const xOffset = (width - (GRID_COLS * BUBBLE_RADIUS * 2)) / 2 + BUBBLE_RADIUS;
    const isOdd = row % 2 !== 0;
    const x = xOffset + col * (BUBBLE_RADIUS * 2) + (isOdd ? BUBBLE_RADIUS : 0);
    const y = BUBBLE_RADIUS + row * ROW_HEIGHT;
    return { x, y };
  };

  const updateAvailableColors = () => {
    const activeColors = new Set<BubbleColor>();
    bubbles.current.forEach(b => {
      if (b.active) activeColors.add(b.color);
    });
    const colorsArr = Array.from(activeColors);
    setAvailableColors(colorsArr);
    
    // If current selected color is gone, switch to first available
    if (!activeColors.has(selectedColorRef.current) && colorsArr.length > 0) {
      const next = colorsArr[0];
      setSelectedColor(next);
      selectedColorRef.current = next;
    }
  };

  const cycleAmmoColor = () => {
    const activeColors = Array.from(new Set(bubbles.current.filter(b => b.active).map(b => b.color))) as BubbleColor[];
    if (activeColors.length === 0) return;
    const currentIndex = activeColors.indexOf(selectedColorRef.current);
    const nextIndex = (currentIndex + 1) % activeColors.length;
    const nextColor = activeColors[nextIndex];
    setSelectedColor(nextColor);
    selectedColorRef.current = nextColor;
    sound.playGestureActivate('thumbs_up');
    addFloatingText(`Ammo: ${COLOR_CONFIG[nextColor].label.toUpperCase()}`, anchorPos.current.x, anchorPos.current.y - 60, COLOR_CONFIG[nextColor].hex);
  };

  const initGrid = useCallback((width: number) => {
    const newBubbles: Bubble[] = [];
    for (let r = 0; r < 5; r++) { 
      for (let c = 0; c < (r % 2 !== 0 ? GRID_COLS - 1 : GRID_COLS); c++) {
        if (Math.random() > 0.1) {
          const { x, y } = getBubblePos(r, c, width);
          newBubbles.push({
            id: `${r}-${c}`,
            row: r,
            col: c,
            x,
            y,
            color: COLOR_KEYS[Math.floor(Math.random() * COLOR_KEYS.length)],
            active: true
          });
        }
      }
    }
    bubbles.current = newBubbles;
    fallingBubbles.current = [];
    projectiles.current = [];
    updateAvailableColors();
    
    // Trigger initial AI analysis
    setTimeout(() => {
      captureRequestRef.current = true;
    }, 2000);
  }, []);

  const createExplosion = (x: number, y: number, color: string, count = 15, speed = 12) => {
    for (let i = 0; i < count; i++) {
      particles.current.push({
        x,
        y,
        vx: (Math.random() - 0.5) * speed,
        vy: (Math.random() - 0.5) * speed,
        life: 1.0,
        color
      });
    }
  };

  const isNeighbor = (a: Bubble, b: Bubble) => {
    const dr = b.row - a.row;
    const dc = b.col - a.col;
    if (Math.abs(dr) > 1) return false;
    if (dr === 0) return Math.abs(dc) === 1;
    if (a.row % 2 !== 0) {
      return dc === 0 || dc === 1;
    } else {
      return dc === -1 || dc === 0;
    }
  };

  // --- AVALANCHE: DETECT AND DROP DISCONNECTED BUBBLE CLUSTERS ---
  const checkAvalanche = (canvasWidth: number) => {
    const activeBubbles = bubbles.current.filter(b => b.active);
    if (activeBubbles.length === 0) return;

    // 1. Find all active bubbles in Row 0 (anchored to ceiling)
    const ceilingBubbles = activeBubbles.filter(b => b.row === 0);
    const connectedSet = new Set<string>();
    const queue: Bubble[] = [...ceilingBubbles];

    ceilingBubbles.forEach(b => connectedSet.add(b.id));

    // 2. BFS flood fill to find all bubbles connected to the ceiling
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const b of activeBubbles) {
        if (!connectedSet.has(b.id) && isNeighbor(curr, b)) {
          connectedSet.add(b.id);
          queue.push(b);
        }
      }
    }

    // 3. Any active bubble not in connectedSet is floating! Drop it!
    const disconnected = activeBubbles.filter(b => !connectedSet.has(b.id));
    if (disconnected.length > 0) {
      sound.playAvalanche();
      screenShake.current.intensity = Math.min(12, disconnected.length * 2);

      let avalanchePoints = 0;
      disconnected.forEach((b) => {
        b.active = false;
        const pts = COLOR_CONFIG[b.color].points * 2;
        avalanchePoints += pts;

        fallingBubbles.current.push({
          id: b.id,
          x: b.x,
          y: b.y,
          vx: (Math.random() - 0.5) * 6,
          vy: -Math.random() * 4 - 2,
          color: b.color,
          alpha: 1.0,
          rotation: Math.random() * Math.PI,
          rotSpeed: (Math.random() - 0.5) * 0.15
        });

        createExplosion(b.x, b.y, COLOR_CONFIG[b.color].hex, 6, 6);
      });

      scoreRef.current += avalanchePoints;
      setScore(scoreRef.current);

      const avgX = disconnected.reduce((sum, b) => sum + b.x, 0) / disconnected.length;
      const avgY = disconnected.reduce((sum, b) => sum + b.y, 0) / disconnected.length;
      addFloatingText(`⚡ AVALANCHE x${disconnected.length}! +${avalanchePoints}`, avgX, avgY, '#ffee58', 1.3);
      updateAvailableColors();
    }
  };

  // --- BOMB RADIAL EXPLOSION ---
  const triggerBombExplosion = (x: number, y: number, canvasWidth: number) => {
    sound.playBombExplosion();
    screenShake.current.intensity = 20;

    createExplosion(x, y, '#ff5722', 40, 22);
    createExplosion(x, y, '#ffeb3b', 30, 16);
    createExplosion(x, y, '#ffffff', 20, 10);

    const blastRadius = BUBBLE_RADIUS * 3.6;
    let bombPoints = 0;

    bubbles.current.forEach(b => {
      if (!b.active) return;
      const d = Math.hypot(b.x - x, b.y - y);
      if (d <= blastRadius) {
        b.active = false;
        bombPoints += COLOR_CONFIG[b.color].points * 1.5;
        createExplosion(b.x, b.y, COLOR_CONFIG[b.color].hex, 12, 10);
      }
    });

    scoreRef.current += Math.floor(bombPoints);
    setScore(scoreRef.current);

    addFloatingText(`💥 BOMB BLAST! +${Math.floor(bombPoints)}`, x, y, '#ff9800', 1.4);

    checkAvalanche(canvasWidth);
    updateAvailableColors();
    captureRequestRef.current = true;
  };

  const isPathClear = (target: Bubble) => {
    if (!anchorPos.current) return false;
    
    const startX = anchorPos.current.x;
    const startY = anchorPos.current.y;
    const endX = target.x;
    const endY = target.y;

    const dx = endX - startX;
    const dy = endY - startY;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const steps = Math.ceil(distance / (BUBBLE_RADIUS / 2)); 

    for (let i = 1; i < steps - 2; i++) { 
      const t = i / steps;
      const cx = startX + dx * t;
      const cy = startY + dy * t;

      for (const b of bubbles.current) {
        if (!b.active || b.id === target.id) continue;
        const distSq = Math.pow(cx - b.x, 2) + Math.pow(cy - b.y, 2);
        if (distSq < Math.pow(BUBBLE_RADIUS * 1.8, 2)) {
          return false; 
        }
      }
    }
    return true;
  };

  const getAllReachableClusters = (): TargetCandidate[] => {
    const activeBubbles = bubbles.current.filter(b => b.active);
    const uniqueColors = Array.from(new Set(activeBubbles.map(b => b.color))) as BubbleColor[];
    const allClusters: TargetCandidate[] = [];

    for (const color of uniqueColors) {
      const visited = new Set<string>();
      
      for (const b of activeBubbles) {
        if (b.color !== color || visited.has(b.id)) continue;

        const clusterMembers: Bubble[] = [];
        const queue = [b];
        visited.add(b.id);

        while (queue.length > 0) {
          const curr = queue.shift()!;
          clusterMembers.push(curr);
          
          const neighbors = activeBubbles.filter(n => 
            !visited.has(n.id) && n.color === color && isNeighbor(curr, n)
          );
          neighbors.forEach(n => {
            visited.add(n.id);
            queue.push(n);
          });
        }

        clusterMembers.sort((a,b) => b.y - a.y); 
        const hittableMember = clusterMembers.find(m => isPathClear(m));

        if (hittableMember) {
          const xPct = hittableMember.x / (gameContainerRef.current?.clientWidth || window.innerWidth);
          let desc = "Center";
          if (xPct < 0.33) desc = "Left";
          else if (xPct > 0.66) desc = "Right";

          allClusters.push({
            id: hittableMember.id,
            color: color,
            size: clusterMembers.length,
            row: hittableMember.row,
            col: hittableMember.col,
            pointsPerBubble: COLOR_CONFIG[color].points,
            description: `${desc}`
          });
        }
      }
    }
    return allClusters;
  };

  const checkMatches = (startBubble: Bubble, canvasWidth: number) => {
    const toCheck = [startBubble];
    const visited = new Set<string>();
    const matches: Bubble[] = [];
    const targetColor = startBubble.color;

    while (toCheck.length > 0) {
      const current = toCheck.pop()!;
      if (visited.has(current.id)) continue;
      visited.add(current.id);

      if (current.color === targetColor) {
        matches.push(current);
        const neighbors = bubbles.current.filter(b => b.active && !visited.has(b.id) && isNeighbor(current, b));
        toCheck.push(...neighbors);
      }
    }

    if (matches.length >= 3) {
      comboStreak.current += 1;
      sound.playPop(comboStreak.current);

      let points = 0;
      const basePoints = COLOR_CONFIG[targetColor].points;
      
      matches.forEach(b => {
        b.active = false;
        createExplosion(b.x, b.y, COLOR_CONFIG[b.color].hex, 16, 12);
        points += basePoints;
      });

      const multiplier = comboStreak.current > 1 ? 1.0 + (comboStreak.current * 0.5) : (matches.length > 3 ? 1.5 : 1.0);
      const earned = Math.floor(points * multiplier);
      scoreRef.current += earned;
      setScore(scoreRef.current);

      const centerMatch = matches[Math.floor(matches.length / 2)];
      const comboLabel = comboStreak.current > 1 ? ` COMBO x${comboStreak.current}!` : '';
      addFloatingText(`+${earned}${comboLabel}`, centerMatch.x, centerMatch.y - 15, COLOR_CONFIG[targetColor].hex, 1.2);

      checkAvalanche(canvasWidth);
      return true;
    } else {
      comboStreak.current = 0;
      return false;
    }
  };

  const performAiAnalysis = async (screenshot: string) => {
    isAiThinkingRef.current = true;
    setIsAiThinking(true);
    setAiHint("Gemini 3 Flash calculating best vector...");
    setAiRationale(null);
    setAiRecommendedColor(null);
    setAimTarget(null);

    const allClusters = getAllReachableClusters();
    const maxRow = bubbles.current.reduce((max, b) => b.active ? Math.max(max, b.row) : max, 0);
    const canvasWidth = canvasRef.current?.width || 1000;

    getStrategicHint(
      screenshot,
      allClusters,
      maxRow
    ).then(aiResponse => {
      const { hint, debug } = aiResponse;
      setDebugInfo(debug);
      setAiHint(hint.message);
      setAiRationale(hint.rationale || null);
      
      if (typeof hint.targetRow === 'number' && typeof hint.targetCol === 'number') {
        if (hint.recommendedColor) {
          setAiRecommendedColor(hint.recommendedColor);
          setSelectedColor(hint.recommendedColor);
          selectedColorRef.current = hint.recommendedColor;
        }
        const pos = getBubblePos(hint.targetRow, hint.targetCol, canvasWidth);
        setAimTarget(pos);
      }
      
      isAiThinkingRef.current = false;
      setIsAiThinking(false);
    });
  };

  // --- Rendering Helpers ---
  const drawBubble = (
    ctx: CanvasRenderingContext2D, 
    x: number, 
    y: number, 
    radius: number, 
    colorKey: BubbleColor, 
    shotType: ShotType = 'normal',
    alpha = 1.0
  ) => {
    ctx.save();
    ctx.globalAlpha = alpha;

    if (shotType === 'bomb') {
      const time = performance.now() * 0.005;
      const pulse = Math.sin(time) * 4;
      const auraGrad = ctx.createRadialGradient(x, y, radius * 0.5, x, y, radius + 8 + pulse);
      auraGrad.addColorStop(0, 'rgba(255, 152, 0, 0.8)');
      auraGrad.addColorStop(0.5, 'rgba(244, 67, 54, 0.5)');
      auraGrad.addColorStop(1, 'rgba(255, 235, 59, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(x, y, radius + 8 + pulse, 0, Math.PI * 2);
      ctx.fill();

      const bombGrad = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.3, radius * 0.1, x, y, radius);
      bombGrad.addColorStop(0, '#ffe082');
      bombGrad.addColorStop(0.3, '#d84315');
      bombGrad.addColorStop(1, '#212121');
      ctx.fillStyle = bombGrad;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ffd54f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y - radius, 6, 0, Math.PI);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const config = COLOR_CONFIG[colorKey] || COLOR_CONFIG.red;
    const baseColor = config.hex;
    
    const grad = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.3, radius * 0.1, x, y, radius);
    grad.addColorStop(0, '#ffffff');             
    grad.addColorStop(0.2, baseColor);           
    grad.addColorStop(1, adjustColor(baseColor, -60)); 

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = adjustColor(baseColor, -80);
    ctx.lineWidth = 1;
    ctx.stroke();
    
    ctx.beginPath();
    ctx.ellipse(x - radius * 0.3, y - radius * 0.35, radius * 0.25, radius * 0.15, Math.PI / 4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fill();

    if (shotType === 'triple') {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(-1, 1); // Counteract canvas CSS scaleX(-1)
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('3x', 0, 0);
      ctx.restore();
    }

    ctx.restore();
  };

  // --- Predictive Bank-Shot Trajectory Simulation ---
  const drawPredictiveTrajectory = (
    ctx: CanvasRenderingContext2D, 
    startX: number, 
    startY: number, 
    vx: number, 
    vy: number, 
    canvasWidth: number,
    canvasHeight: number,
    colorHex: string
  ) => {
    ctx.save();
    let simX = startX;
    let simY = startY;
    let simVx = vx;
    let simVy = vy;

    const speed = Math.hypot(simVx, simVy);
    if (speed < 1) {
      ctx.restore();
      return;
    }

    const stepSize = 8;
    const dx = (simVx / speed) * stepSize;
    const dy = (simVy / speed) * stepSize;

    let curVx = dx;
    let curVy = dy;
    const maxSteps = 120;

    ctx.beginPath();
    ctx.moveTo(simX, simY);

    for (let step = 0; step < maxSteps; step++) {
      simX += curVx;
      simY += curVy;

      if (simX <= BUBBLE_RADIUS) {
        simX = BUBBLE_RADIUS;
        curVx = -curVx;
      } else if (simX >= canvasWidth - BUBBLE_RADIUS) {
        simX = canvasWidth - BUBBLE_RADIUS;
        curVx = -curVx;
      }

      if (simY <= BUBBLE_RADIUS) {
        break;
      }

      let hit = false;
      for (const b of bubbles.current) {
        if (!b.active) continue;
        if (Math.hypot(simX - b.x, simY - b.y) < BUBBLE_RADIUS * 1.8) {
          hit = true;
          break;
        }
      }
      if (hit) break;

      if (step % 3 === 0) {
        ctx.lineTo(simX, simY);
      }
    }

    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 6]);
    ctx.shadowColor = colorHex;
    ctx.shadowBlur = 10;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(simX, simY, BUBBLE_RADIUS * 0.8, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 3]);
    ctx.stroke();

    ctx.restore();
  };

  // --- Main Game Loop ---
  useEffect(() => {
    if (!videoRef.current || !canvasRef.current || !gameContainerRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const container = gameContainerRef.current;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    
    canvas.width = container.clientWidth;
    canvas.height = container.clientHeight;

    anchorPos.current = { x: canvas.width / 2, y: canvas.height - SLINGSHOT_BOTTOM_OFFSET };
    ballPos.current = { ...anchorPos.current };
    
    initGrid(canvas.width);

    let camera: any = null;
    let hands: any = null;

    const onResults = (results: any) => {
      setLoading(false);
      
      if (canvas.width !== container.clientWidth || canvas.height !== container.clientHeight) {
        canvas.width = container.clientWidth;
        canvas.height = container.clientHeight;
        anchorPos.current = { x: canvas.width / 2, y: canvas.height - SLINGSHOT_BOTTOM_OFFSET };
        if (projectiles.current.length === 0 && !isPinching.current) {
          ballPos.current = { ...anchorPos.current };
        }
      }

      ctx.save();
      let shakeOffsetX = 0;
      let shakeOffsetY = 0;
      if (screenShake.current.intensity > 0.1) {
        shakeOffsetX = (Math.random() - 0.5) * screenShake.current.intensity;
        shakeOffsetY = (Math.random() - 0.5) * screenShake.current.intensity;
        screenShake.current.intensity *= 0.88;
      }
      ctx.translate(shakeOffsetX, shakeOffsetY);

      ctx.clearRect(-20, -20, canvas.width + 40, canvas.height + 40);
      
      ctx.drawImage(results.image, 0, 0, canvas.width, canvas.height);
      ctx.fillStyle = 'rgba(18, 18, 18, 0.85)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      let detectedResult: GestureDetectionResult | null = null;
      let handPos: Point | null = null;
      let pinchDist = 1.0;

      if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        const landmarks = results.multiHandLandmarks[0];
        detectedResult = classifierRef.current.classify(landmarks, canvas.width, canvas.height);
        handPos = detectedResult.handPos;
        pinchDist = detectedResult.pinchDist;

        if (detectedResult.gesture !== currentGestureRef.current) {
          currentGestureRef.current = detectedResult.gesture;
          setCurrentGesture(detectedResult.gesture);
        }

        if (window.drawConnectors && window.drawLandmarks) {
          const gestureGlowColor = 
            detectedResult.gesture === 'fist' ? '#ff7043' :
            detectedResult.gesture === 'peace' ? '#ab47bc' :
            detectedResult.gesture === 'thumbs_up' ? '#42a5f5' :
            detectedResult.gesture === 'open_palm' ? '#66bb6a' : '#669df6';

          window.drawConnectors(ctx, landmarks, window.HAND_CONNECTIONS, { color: gestureGlowColor, lineWidth: 2 });
          window.drawLandmarks(ctx, landmarks, { color: '#ffffff', lineWidth: 1, radius: 3 });
        }
        
        ctx.beginPath();
        ctx.arc(handPos.x, handPos.y, 22, 0, Math.PI * 2);
        ctx.strokeStyle = isPinching.current || pinchDist < PINCH_GRAB_DIST ? '#66bb6a' : '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        const classifier = classifierRef.current;

        // Position notification directly below the hand gesture (or above slingshot if no hand)
        const getGesturePos = () => {
          if (handPos) {
            const y = handPos.y < canvas.height - 100 ? handPos.y + 40 : handPos.y - 50;
            return { x: handPos.x, y };
          }
          return { x: anchorPos.current.x, y: anchorPos.current.y - 70 };
        };

        if (detectedResult.gesture === 'fist' && classifier.canTrigger('fist', 800)) {
          const newShotType: ShotType = activeShotTypeRef.current === 'bomb' ? 'normal' : 'bomb';
          setActiveShotType(newShotType);
          activeShotTypeRef.current = newShotType;
          sound.playGestureActivate('fist');
          const pos = getGesturePos();
          addFloatingText(
            newShotType === 'bomb' ? '💣 BOMB SHOT ARMED!' : 'Normal Shot Ready', 
            pos.x, 
            pos.y, 
            '#ff7043', 
            1.2
          );
        }
        else if (detectedResult.gesture === 'peace' && classifier.canTrigger('peace', 800)) {
          const newShotType: ShotType = activeShotTypeRef.current === 'triple' ? 'normal' : 'triple';
          setActiveShotType(newShotType);
          activeShotTypeRef.current = newShotType;
          sound.playGestureActivate('peace');
          const pos = getGesturePos();
          addFloatingText(
            newShotType === 'triple' ? '✌️ TRIPLE VOLLEY ARMED!' : 'Normal Shot Ready', 
            pos.x, 
            pos.y, 
            '#ab47bc', 
            1.2
          );
        }
        else if (detectedResult.gesture === 'thumbs_up' && classifier.canTrigger('thumbs_up', 700)) {
          cycleAmmoColor();
        }
        else if (detectedResult.gesture === 'open_palm' && classifier.canTrigger('open_palm', 2000)) {
          if (!isAiThinkingRef.current) {
            sound.playGestureActivate('open_palm');
            captureRequestRef.current = true;
            const pos = getGesturePos();
            addFloatingText('🖐️ TACTICAL SCAN REQUESTED!', pos.x, pos.y, '#66bb6a', 1.2);
          }
        }

        if (detectedResult.gesture === 'pointing' && detectedResult.indexTipPos) {
          const tipY = detectedResult.indexTipPos.y;
          if (tipY > canvas.height - 90) {
            const tipX = detectedResult.indexTipPos.x;
            const centerX = canvas.width / 2;
            const buttonSpacing = 64;
            const startX = centerX - (availableColors.length * buttonSpacing) / 2 + 32;

            availableColors.forEach((color, idx) => {
              const btnX = startX + idx * buttonSpacing;
              if (Math.abs(tipX - btnX) < 28) {
                setHoveredColorKey(color);
                if (hoverColorTimerRef.current.color !== color) {
                  hoverColorTimerRef.current = { color, time: performance.now() };
                } else if (performance.now() - hoverColorTimerRef.current.time > 350) {
                  if (selectedColorRef.current !== color) {
                    setSelectedColor(color);
                    selectedColorRef.current = color;
                    sound.playGestureActivate('thumbs_up');
                    addFloatingText(`Equipped: ${COLOR_CONFIG[color].label}`, btnX, canvas.height - 120, COLOR_CONFIG[color].hex);
                  }
                }
              }
            });
          } else {
            setHoveredColorKey(null);
            hoverColorTimerRef.current = { color: null, time: 0 };
          }
        } else {
          setHoveredColorKey(null);
        }
      }

      const isLocked = isAiThinkingRef.current;
      const isShootingAllowed = !isLocked && projectiles.current.length === 0;

      if (isShootingAllowed) {
        if (handPos) {
          lostHandFrames.current = 0;

          // 1. Not currently pinching: grab only when pinching tightly near the ammo ball/anchor
          if (!isPinching.current) {
            const distToBall = Math.hypot(handPos.x - ballPos.current.x, handPos.y - ballPos.current.y);
            const distToAnchor = Math.hypot(handPos.x - anchorPos.current.x, handPos.y - anchorPos.current.y);
            if (pinchDist < PINCH_GRAB_DIST && (distToBall < 70 || distToAnchor < 70)) {
              isPinching.current = true;
              pinchStartTime.current = performance.now();
            }
          }

          // 2. Currently pinching: update drag position as long as pinch is held within HOLD threshold
          if (isPinching.current) {
            if (pinchDist < PINCH_HOLD_DIST) {
              ballPos.current = { x: handPos.x, y: handPos.y };
              const dragDx = ballPos.current.x - anchorPos.current.x;
              const dragDy = ballPos.current.y - anchorPos.current.y;
              const dragDist = Math.hypot(dragDx, dragDy);
              
              if (dragDist > MAX_DRAG_DIST) {
                const angle = Math.atan2(dragDy, dragDx);
                ballPos.current.x = anchorPos.current.x + Math.cos(angle) * MAX_DRAG_DIST;
                ballPos.current.y = anchorPos.current.y + Math.sin(angle) * MAX_DRAG_DIST;
              }

              if (dragDist > 30) {
                sound.playStretch(dragDist / MAX_DRAG_DIST);
              }
            } else if (pinchDist >= PINCH_RELEASE_DIST) {
              // Deliberate pinch release
              const holdTime = performance.now() - pinchStartTime.current;
              const dx = anchorPos.current.x - ballPos.current.x;
              const dy = anchorPos.current.y - ballPos.current.y;
              const stretchDist = Math.hypot(dx, dy);

              isPinching.current = false;

              // ONLY fire if genuinely dragged beyond MIN_FIRE_DRAG (45px) and held for MIN_PINCH_HOLD_MS
              if (stretchDist >= MIN_FIRE_DRAG && holdTime >= MIN_PINCH_HOLD_MS) {
                const powerRatio = Math.min(stretchDist / MAX_DRAG_DIST, 1.0);
                const velocityMultiplier = MIN_FORCE_MULT + (MAX_FORCE_MULT - MIN_FORCE_MULT) * (powerRatio * powerRatio);
                const baseVx = dx * velocityMultiplier;
                const baseVy = dy * velocityMultiplier;

                sound.playLaunch(activeShotTypeRef.current);

                if (activeShotTypeRef.current === 'triple') {
                  const spreadAngle = 0.22;
                  const speed = Math.hypot(baseVx, baseVy);
                  const baseAngle = Math.atan2(baseVy, baseVx);

                  [-spreadAngle, 0, spreadAngle].forEach((offset) => {
                    const angle = baseAngle + offset;
                    projectiles.current.push({
                      x: anchorPos.current.x,
                      y: anchorPos.current.y,
                      vx: Math.cos(angle) * speed,
                      vy: Math.sin(angle) * speed,
                      color: selectedColorRef.current,
                      shotType: 'triple',
                      radius: BUBBLE_RADIUS,
                      startTime: performance.now(),
                      active: true
                    });
                  });

                  setActiveShotType('normal');
                  activeShotTypeRef.current = 'normal';
                } else {
                  projectiles.current.push({
                    x: anchorPos.current.x,
                    y: anchorPos.current.y,
                    vx: baseVx,
                    vy: baseVy,
                    color: selectedColorRef.current,
                    shotType: activeShotTypeRef.current,
                    radius: BUBBLE_RADIUS,
                    startTime: performance.now(),
                    active: true
                  });

                  if (activeShotTypeRef.current === 'bomb') {
                    setActiveShotType('normal');
                    activeShotTypeRef.current = 'normal';
                  }
                }

                ballPos.current = { ...anchorPos.current };
              } else {
                // Drag was too small or accidental flick: cancel smoothly without firing
                ballPos.current = { ...anchorPos.current };
              }
            }
          }
        } else {
          // Hand tracking briefly dropped: debounce before cancelling
          if (isPinching.current) {
            lostHandFrames.current += 1;
            if (lostHandFrames.current > 4) {
              isPinching.current = false;
              ballPos.current = { ...anchorPos.current };
            }
          }
        }
      } else if (isPinching.current) {
        isPinching.current = false;
        ballPos.current = { ...anchorPos.current };
      }
      else if (projectiles.current.length === 0 && !isPinching.current) {
        const dx = anchorPos.current.x - ballPos.current.x;
        const dy = anchorPos.current.y - ballPos.current.y;
        ballPos.current.x += dx * 0.15;
        ballPos.current.y += dy * 0.15;
      }

      // --- PROJECTILES PHYSICS & COLLISION ---
      for (let pIdx = projectiles.current.length - 1; pIdx >= 0; pIdx--) {
        const p = projectiles.current[pIdx];
        if (!p.active) continue;

        if (performance.now() - p.startTime > 6000) {
          projectiles.current.splice(pIdx, 1);
          continue;
        }

        const currentSpeed = Math.hypot(p.vx, p.vy);
        const steps = Math.ceil(currentSpeed / (BUBBLE_RADIUS * 0.8)); 
        let collisionOccurred = false;

        for (let i = 0; i < steps; i++) {
          p.x += p.vx / steps;
          p.y += p.vy / steps;
          
          if (p.x < BUBBLE_RADIUS || p.x > canvas.width - BUBBLE_RADIUS) {
            p.vx *= -1;
            p.x = Math.max(BUBBLE_RADIUS, Math.min(canvas.width - BUBBLE_RADIUS, p.x));
            sound.playBounce();
          }

          if (p.y < BUBBLE_RADIUS) {
            collisionOccurred = true;
            break;
          }

          for (const b of bubbles.current) {
            if (!b.active) continue;
            const dist = Math.hypot(p.x - b.x, p.y - b.y);
            if (dist < BUBBLE_RADIUS * 1.8) { 
              collisionOccurred = true;
              break;
            }
          }
          if (collisionOccurred) break;
        }

        p.vy += GRAVITY; 
        p.vx *= FRICTION;
        p.vy *= FRICTION;

        if (p.y > canvas.height + 50) {
          projectiles.current.splice(pIdx, 1);
          continue;
        }

        if (collisionOccurred) {
          p.active = false;
          projectiles.current.splice(pIdx, 1);

          if (p.shotType === 'bomb') {
            triggerBombExplosion(p.x, p.y, canvas.width);
          } else {
            let bestDist = Infinity;
            let bestRow = 0;
            let bestCol = 0;
            let bestX = 0;
            let bestY = 0;

            for (let r = 0; r < GRID_ROWS + 5; r++) {
              const colsInRow = r % 2 !== 0 ? GRID_COLS - 1 : GRID_COLS;
              for (let c = 0; c < colsInRow; c++) {
                const { x, y } = getBubblePos(r, c, canvas.width);
                const occupied = bubbles.current.some(b => b.active && b.row === r && b.col === c);
                if (occupied) continue;

                const dist = Math.hypot(p.x - x, p.y - y);
                if (dist < bestDist) {
                  bestDist = dist;
                  bestRow = r;
                  bestCol = c;
                  bestX = x;
                  bestY = y;
                }
              }
            }

            const newBubble: Bubble = {
              id: `${bestRow}-${bestCol}-${Date.now()}`,
              row: bestRow,
              col: bestCol,
              x: bestX,
              y: bestY,
              color: p.color,
              active: true
            };
            bubbles.current.push(newBubble);
            checkMatches(newBubble, canvas.width);
            updateAvailableColors();

            if (projectiles.current.length === 0) {
              captureRequestRef.current = true;
            }
          }
        }
      }

      // --- DRAW GRID BUBBLES ---
      bubbles.current.forEach(b => {
        if (!b.active) return;
        drawBubble(ctx, b.x, b.y, BUBBLE_RADIUS - 1, b.color);
      });

      // --- PREDICTIVE BANK-SHOT TRAJECTORY LINE ---
      if (isPinching.current && projectiles.current.length === 0) {
        const dx = anchorPos.current.x - ballPos.current.x;
        const dy = anchorPos.current.y - ballPos.current.y;
        const stretchDist = Math.hypot(dx, dy);

        if (stretchDist > 30) {
          const powerRatio = Math.min(stretchDist / MAX_DRAG_DIST, 1.0);
          const velocityMultiplier = MIN_FORCE_MULT + (MAX_FORCE_MULT - MIN_FORCE_MULT) * (powerRatio * powerRatio);
          const aimVx = dx * velocityMultiplier;
          const aimVy = dy * velocityMultiplier;
          const config = COLOR_CONFIG[selectedColorRef.current] || COLOR_CONFIG.red;

          drawPredictiveTrajectory(
            ctx, 
            anchorPos.current.x, 
            anchorPos.current.y, 
            aimVx, 
            aimVy, 
            canvas.width, 
            canvas.height, 
            config.hex
          );
        }
      }

      // --- GEMINI LASER SIGHT ---
      const currentAimTarget = aimTargetRef.current;
      const thinking = isAiThinkingRef.current;
      const currentSelected = selectedColorRef.current;
      const shouldShowLine = currentAimTarget && projectiles.current.length === 0 && !isPinching.current &&
                             (!aiRecommendedColor || aiRecommendedColor === currentSelected);

      if (shouldShowLine || thinking) {
        ctx.save();
        const highlightColor = thinking ? '#a8c7fa' : COLOR_CONFIG[currentSelected]?.hex || '#42a5f5'; 
        
        ctx.shadowBlur = 15;
        ctx.shadowColor = highlightColor;
        
        ctx.beginPath();
        ctx.moveTo(anchorPos.current.x, anchorPos.current.y);
        if (currentAimTarget) {
          ctx.lineTo(currentAimTarget.x, currentAimTarget.y);
        } else {
          ctx.lineTo(anchorPos.current.x, anchorPos.current.y - 200);
        }
        
        const time = performance.now();
        const dashOffset = (time / 15) % 30;
        ctx.setLineDash([20, 15]);
        ctx.lineDashOffset = -dashOffset;
        
        ctx.strokeStyle = thinking ? 'rgba(168, 199, 250, 0.5)' : highlightColor;
        ctx.lineWidth = 4;
        ctx.stroke();
        
        if (currentAimTarget && !thinking) {
          ctx.beginPath();
          ctx.arc(currentAimTarget.x, currentAimTarget.y, BUBBLE_RADIUS, 0, Math.PI * 2);
          ctx.setLineDash([5, 5]);
          ctx.strokeStyle = highlightColor;
          ctx.fillStyle = 'rgba(255,255,255,0.1)';
          ctx.fill();
          ctx.stroke();
        }
        
        ctx.restore();
      }

      // --- SLINGSHOT BANDS & HANDLE ---
      const bandColor = isPinching.current ? '#fdd835' : 'rgba(255,255,255,0.4)';
      const isFlyingAny = projectiles.current.length > 0;

      if (!isFlyingAny) {
        ctx.beginPath();
        ctx.moveTo(anchorPos.current.x - 35, anchorPos.current.y - 10);
        ctx.lineTo(ballPos.current.x, ballPos.current.y);
        ctx.lineWidth = 5;
        ctx.strokeStyle = bandColor;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.save();
        if (isLocked) ctx.globalAlpha = 0.5;
        drawBubble(ctx, ballPos.current.x, ballPos.current.y, BUBBLE_RADIUS, selectedColorRef.current, activeShotTypeRef.current);
        ctx.restore();

        ctx.beginPath();
        ctx.moveTo(ballPos.current.x, ballPos.current.y);
        ctx.lineTo(anchorPos.current.x + 35, anchorPos.current.y - 10);
        ctx.lineWidth = 5;
        ctx.strokeStyle = bandColor;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.moveTo(anchorPos.current.x, canvas.height); 
      ctx.lineTo(anchorPos.current.x, anchorPos.current.y + 40); 
      ctx.lineTo(anchorPos.current.x - 40, anchorPos.current.y); 
      ctx.moveTo(anchorPos.current.x, anchorPos.current.y + 40);
      ctx.lineTo(anchorPos.current.x + 40, anchorPos.current.y); 
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#616161';
      ctx.stroke();

      // --- DRAW FLYING PROJECTILES ---
      projectiles.current.forEach(p => {
        if (!p.active) return;
        drawBubble(ctx, p.x, p.y, p.radius, p.color, p.shotType);

        if (Math.random() > 0.4) {
          particles.current.push({
            x: p.x + (Math.random() - 0.5) * 6,
            y: p.y + (Math.random() - 0.5) * 6,
            vx: (Math.random() - 0.5) * 2,
            vy: (Math.random() - 0.5) * 2,
            life: 0.6,
            color: p.shotType === 'bomb' ? '#ff9800' : COLOR_CONFIG[p.color].hex
          });
        }
      });

      // --- DRAW FALLING AVALANCHE BUBBLES ---
      for (let fIdx = fallingBubbles.current.length - 1; fIdx >= 0; fIdx--) {
        const fb = fallingBubbles.current[fIdx];
        fb.x += fb.vx;
        fb.y += fb.vy;
        fb.vy += 0.45;
        fb.rotation += fb.rotSpeed;
        fb.alpha -= 0.008;

        if (fb.y > canvas.height - BUBBLE_RADIUS && fb.vy > 0) {
          fb.vy *= -0.55;
          fb.vx *= 0.7;
          createExplosion(fb.x, fb.y, COLOR_CONFIG[fb.color].hex, 4, 4);
        }

        if (fb.alpha <= 0 || fb.y > canvas.height + 50) {
          fallingBubbles.current.splice(fIdx, 1);
        } else {
          ctx.save();
          ctx.translate(fb.x, fb.y);
          ctx.rotate(fb.rotation);
          drawBubble(ctx, 0, 0, BUBBLE_RADIUS - 2, fb.color, 'normal', fb.alpha);
          ctx.restore();
        }
      }

      // --- PARTICLES RENDER ---
      for (let i = particles.current.length - 1; i >= 0; i--) {
        const p = particles.current[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.035;
        if (p.life <= 0) {
          particles.current.splice(i, 1);
        } else {
          ctx.globalAlpha = p.life;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(1, 5 * p.life), 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.fill();
          ctx.globalAlpha = 1.0;
        }
      }

      // --- FLOATING TEXTS RENDER ---
      for (let tIdx = floatingTexts.current.length - 1; tIdx >= 0; tIdx--) {
        const ft = floatingTexts.current[tIdx];
        ft.y += ft.vy;
        ft.alpha -= 0.02;

        if (ft.alpha <= 0) {
          floatingTexts.current.splice(tIdx, 1);
        } else {
          ctx.save();
          ctx.translate(ft.x, ft.y);
          ctx.scale(-1, 1); // Invert X-axis to counteract CSS transform: scaleX(-1) on canvas
          ctx.globalAlpha = ft.alpha;
          ctx.font = `bold ${Math.round(18 * ft.scale)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = ft.color;
          ctx.shadowColor = 'rgba(0,0,0,0.85)';
          ctx.shadowBlur = 6;
          ctx.fillText(ft.text, 0, 0);
          ctx.restore();
        }
      }
      
      ctx.restore();

      // --- CAPTURE SCREENSHOT FOR AI ---
      if (captureRequestRef.current) {
        captureRequestRef.current = false;
        
        const offscreen = document.createElement('canvas');
        const targetWidth = 480;
        const scale = Math.min(1, targetWidth / canvas.width);
        
        offscreen.width = canvas.width * scale;
        offscreen.height = canvas.height * scale;
        
        const oCtx = offscreen.getContext('2d');
        if (oCtx) {
          oCtx.drawImage(canvas, 0, 0, offscreen.width, offscreen.height);
          const screenshot = offscreen.toDataURL("image/jpeg", 0.6);
          setTimeout(() => performAiAnalysis(screenshot), 0);
        }
      }
    };

    if (window.Hands) {
      hands = new window.Hands({
        locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
      });
      hands.setOptions({
        maxNumHands: 1,
        modelComplexity: 1,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      hands.onResults(onResults);
      if (window.Camera) {
        camera = new window.Camera(video, {
          onFrame: async () => {
            if (videoRef.current && hands) await hands.send({ image: videoRef.current });
          },
          width: 1280,
          height: 720,
        });
        camera.start();
      }
    }

    return () => {
      if (camera) camera.stop();
      if (hands) hands.close();
    };
  }, [initGrid]);

  const recColorConfig = aiRecommendedColor ? COLOR_CONFIG[aiRecommendedColor] : null;
  const borderColor = recColorConfig ? recColorConfig.hex : '#444746';

  const toggleSoundMute = () => {
    const muted = sound.toggleMute();
    setIsMuted(muted);
  };

  return (
    <div className="flex w-full h-screen bg-[#121212] overflow-hidden font-roboto text-[#e3e3e3]">
      
      {/* MOBILE/TABLET BLOCKER OVERLAY */}
      <div className="fixed inset-0 z-[100] bg-[#121212] flex flex-col items-center justify-center p-8 text-center md:hidden">
        <Monitor className="w-16 h-16 text-[#ef5350] mb-6 animate-pulse" />
        <h2 className="text-2xl font-bold text-[#e3e3e3] mb-4">Desktop View Required</h2>
        <p className="text-[#c4c7c5] max-w-md text-lg leading-relaxed">
          This experience requires a larger screen for the webcam tracking and game mechanics.
        </p>
        <div className="mt-8 flex items-center gap-2 text-sm text-[#757575] uppercase tracking-wider font-bold">
          <div className="w-2 h-2 bg-[#42a5f5] rounded-full"></div>
          Please maximize window
        </div>
      </div>

      {/* LEFT: Game Area */}
      <div ref={gameContainerRef} className="flex-1 relative h-full overflow-hidden">
        <video ref={videoRef} className="absolute hidden" playsInline />
        <canvas ref={canvasRef} className="absolute inset-0" />

        {/* Loading Overlay */}
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#121212] z-50">
            <div className="flex flex-col items-center">
              <Loader2 className="w-12 h-12 text-[#42a5f5] animate-spin mb-4" />
              <p className="text-[#e3e3e3] text-lg font-medium">Starting MediaPipe Vision & Sound Engine...</p>
            </div>
          </div>
        )}

        {/* Analyzing Overlay */}
        {isAiThinking && (
          <div 
            className="absolute left-1/2 -translate-x-1/2 z-50 flex flex-col items-center justify-center pointer-events-none"
            style={{ bottom: '220px', transform: 'translate(-50%, 50%)' }}
          >
            <div className="w-[72px] h-[72px] rounded-full border-4 border-t-[#a8c7fa] border-r-[#a8c7fa] border-b-transparent border-l-transparent animate-spin" />
            <p className="mt-4 text-[#a8c7fa] font-bold text-xs tracking-widest animate-pulse">AI TACTICAL SCAN...</p>
          </div>
        )}

        {/* TOP-LEFT HUD: Score Card & Mute Toggle */}
        <div className="absolute top-6 left-6 z-40 flex items-center gap-3">
          <div className="bg-[#1e1e1e]/90 backdrop-blur-md p-4 rounded-[28px] border border-[#444746] shadow-2xl flex items-center gap-4 min-w-[180px]">
            <div className="bg-[#42a5f5]/20 p-3 rounded-full">
              <Trophy className="w-6 h-6 text-[#42a5f5]" />
            </div>
            <div>
              <p className="text-xs text-[#c4c7c5] uppercase tracking-wider font-medium">Score</p>
              <p className="text-3xl font-bold text-white">{score.toLocaleString()}</p>
            </div>
          </div>

          <button
            onClick={toggleSoundMute}
            className="bg-[#1e1e1e]/90 backdrop-blur-md p-3.5 rounded-full border border-[#444746] hover:bg-[#2e2e2e] transition shadow-lg text-[#c4c7c5] hover:text-white"
            title={isMuted ? 'Unmute Audio' : 'Mute Audio'}
          >
            {isMuted ? <VolumeX className="w-5 h-5 text-[#ef5350]" /> : <Volume2 className="w-5 h-5 text-[#66bb6a]" />}
          </button>

          <button
            onClick={() => setShowGestureGuide(!showGestureGuide)}
            className="bg-[#1e1e1e]/90 backdrop-blur-md px-3.5 py-3 rounded-full border border-[#444746] hover:bg-[#2e2e2e] transition shadow-lg text-[#c4c7c5] hover:text-white flex items-center gap-2 text-xs font-semibold"
            title="Hand Gesture Guide"
          >
            <HelpCircle className="w-4 h-4 text-[#a8c7fa]" />
            <span>Gestures</span>
          </button>
        </div>

        {/* TOP-CENTER HUD: Active Hand Gesture & Power-Up Badge */}
        <div className="absolute top-6 left-1/2 -translate-x-1/2 z-40">
          <div className="bg-[#1e1e1e]/95 backdrop-blur-md px-5 py-2.5 rounded-full border border-[#444746] shadow-2xl flex items-center gap-3">
            <span className="text-xl">{GESTURE_LABELS[currentGesture]?.icon || '🖐️'}</span>
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-white">
                  {GESTURE_LABELS[currentGesture]?.label || 'Ready'}
                </span>
                {activeShotType !== 'normal' && (
                  <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                    activeShotType === 'bomb' ? 'bg-[#ff5722] text-white animate-pulse' : 'bg-[#ab47bc] text-white animate-pulse'
                  }`}>
                    {activeShotType === 'bomb' ? 'BOMB ARMED' : 'TRIPLE VOLLEY'}
                  </span>
                )}
              </div>
              <span className="text-[11px] text-[#9e9e9e] leading-none mt-0.5">
                {GESTURE_LABELS[currentGesture]?.hint}
              </span>
            </div>
          </div>
        </div>

        {/* COMPACT BOTTOM HUD: Color Palette Picker */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-40">
          <div className="bg-[#1e1e1e]/85 backdrop-blur-md px-4 py-2 rounded-full border border-[#444746]/70 shadow-lg flex items-center gap-2.5">
            <span className="text-[10px] text-gray-400 uppercase font-bold tracking-wider mr-1 hidden sm:inline">Ammo:</span>
            {availableColors.length === 0 ? (
              <p className="text-xs text-gray-500">No ammo</p>
            ) : (
              COLOR_KEYS.filter(c => availableColors.includes(c)).map(color => {
                const isSelected = selectedColor === color;
                const isRecommended = aiRecommendedColor === color;
                const isHovered = hoveredColorKey === color;
                const config = COLOR_CONFIG[color];
                
                return (
                  <button
                    key={color}
                    onClick={() => {
                      setSelectedColor(color);
                      selectedColorRef.current = color;
                    }}
                    className={`relative w-10 h-10 rounded-full transition-all duration-300 transform flex items-center justify-center
                      ${isSelected ? 'scale-110 ring-2 ring-white/80 z-10' : 'opacity-80 hover:opacity-100 hover:scale-105'}
                      ${isHovered ? 'ring-2 ring-[#a8c7fa] scale-110 animate-pulse' : ''}
                    `}
                    style={{ 
                      background: `radial-gradient(circle at 35% 35%, ${config.hex}, ${adjustColor(config.hex, -60)})`,
                      boxShadow: isSelected 
                        ? `0 0 14px ${config.hex}, inset 0 -2px 2px rgba(0,0,0,0.3)`
                        : '0 2px 4px rgba(0,0,0,0.3)'
                    }}
                  >
                    <div className="absolute top-1 left-2 w-3 h-1.5 bg-white/40 rounded-full transform -rotate-45 filter blur-[0.5px]" />
                    
                    {isRecommended && !isSelected && (
                      <span className="absolute -top-1 -right-1 w-4 h-4 bg-white text-black text-[9px] font-bold flex items-center justify-center rounded-full animate-bounce shadow-md">
                        !
                      </span>
                    )}
                    {isSelected && (
                      <MousePointerClick className="w-4 h-4 text-white/90 drop-shadow-md" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* BOTTOM HELPER TIP */}
        {!isPinching.current && projectiles.current.length === 0 && !isAiThinking && (
          <div className="absolute bottom-28 left-1/2 -translate-x-1/2 z-30 pointer-events-none opacity-60">
            <div className="flex items-center gap-2 bg-[#1e1e1e]/90 px-4 py-2 rounded-full border border-[#444746] backdrop-blur-sm">
              <Play className="w-3 h-3 text-[#42a5f5] fill-current" />
              <p className="text-[#e3e3e3] text-xs font-medium">Pinch & Pull to Shoot | ✊ Fist = Bomb | ✌️ Peace = Triple | 👍 Thumbs = Cycle</p>
            </div>
          </div>
        )}

        {/* INTERACTIVE GESTURE GUIDE MODAL / OVERLAY */}
        {showGestureGuide && (
          <div className="absolute top-24 left-6 z-50 bg-[#1e1e1e]/95 backdrop-blur-md p-5 rounded-2xl border border-[#444746] shadow-2xl w-80">
            <div className="flex items-center justify-between pb-3 border-b border-[#333] mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#42a5f5]" />
                <h3 className="font-bold text-sm text-white">Gesture Controls</h3>
              </div>
              <button 
                onClick={() => setShowGestureGuide(false)}
                className="text-gray-400 hover:text-white text-xs font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-start gap-2.5">
                <span className="text-xl">👌</span>
                <div>
                  <p className="font-bold text-white">Pinch & Pull</p>
                  <p className="text-gray-400">Pinch index & thumb near slingshot to aim with bank-shot trajectory lines.</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="text-xl">✊</span>
                <div>
                  <p className="font-bold text-[#ff7043]">Closed Fist (Bomb Mode)</p>
                  <p className="text-gray-400">Curl all fingers to arm an explosive bomb that obliterates surrounding bubbles.</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="text-xl">✌️</span>
                <div>
                  <p className="font-bold text-[#ab47bc]">Peace Sign (Triple Shot)</p>
                  <p className="text-gray-400">Extend index & middle finger to fire a 3-bubble spread fan.</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="text-xl">👍</span>
                <div>
                  <p className="font-bold text-[#42a5f5]">Thumbs Up (Cycle Color)</p>
                  <p className="text-gray-400">Stick thumb up to instantly cycle to the next available ammo color.</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="text-xl">🖐️</span>
                <div>
                  <p className="font-bold text-[#66bb6a]">Open Palm (Tactical Scan)</p>
                  <p className="text-gray-400">Open full hand to trigger instant strategic analysis from Gemini 3 Flash.</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="text-xl">☝️</span>
                <div>
                  <p className="font-bold text-[#ffee58]">Air Pointing</p>
                  <p className="text-gray-400">Point finger at any color in the bottom palette to air-select ammo.</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* RIGHT: Gemini Tactical & Debug Panel */}
      <div className="w-[380px] bg-[#1e1e1e] border-l border-[#444746] flex flex-col h-full overflow-hidden shadow-2xl">
        
        {/* FLASH STRATEGY SECTION */}
        <div 
          className="p-5 border-b-4 transition-colors duration-500 flex flex-col gap-2"
          style={{ 
            backgroundColor: '#252525',
            borderColor: borderColor
          }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BrainCircuit className="w-5 h-5" style={{ color: borderColor }} />
              <h2 className="font-bold text-sm tracking-widest uppercase" style={{ color: borderColor }}>
                Flash Strategy
              </h2>
            </div>
            {isAiThinking && <Loader2 className="w-4 h-4 animate-spin text-white/50" />}
          </div>
          
          <p className="text-[#e3e3e3] text-sm leading-relaxed font-bold">
            {aiHint}
          </p>
          
          {aiRationale && (
            <div className="flex gap-2 mt-1">
              <Lightbulb className="w-4 h-4 text-[#a8c7fa] shrink-0 mt-0.5" />
              <p className="text-[#a8c7fa] text-xs italic opacity-90 leading-tight">
                {aiRationale}
              </p>
            </div>
          )}
          
          {aiRecommendedColor && (
            <div className="flex items-center gap-2 mt-3 bg-black/20 p-2 rounded">
              <Target className="w-4 h-4 text-gray-400" />
              <span className="text-xs text-gray-400 uppercase tracking-wide">Rec. Color:</span>
              <span className="text-xs font-bold uppercase" style={{ color: COLOR_CONFIG[aiRecommendedColor].hex }}>
                {COLOR_CONFIG[aiRecommendedColor].label}
              </span>
            </div>
          )}
        </div>

        {/* DEBUG HEADER */}
        <div className="p-3 border-b border-[#444746] bg-[#1e1e1e] flex items-center justify-between text-[#757575]">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Vision Engine & Telemetry</span>
          </div>
          <span className="text-[10px] font-mono text-[#66bb6a] flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" /> 60 FPS
          </span>
        </div>
        
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          
          {/* Active Gesture Telemetry */}
          <div>
            <div className="flex items-center gap-2 mb-2 text-[#c4c7c5] text-xs font-bold uppercase tracking-wider">
              <Hand className="w-3 h-3" /> Hand Pose Telemetry
            </div>
            <div className="bg-[#2a2a2a] p-3 rounded-lg border border-[#444746] grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-gray-500 text-[10px] uppercase block">Gesture</span>
                <span className="font-bold text-white uppercase">{currentGesture}</span>
              </div>
              <div>
                <span className="text-gray-500 text-[10px] uppercase block">Armed Power-up</span>
                <span className={`font-bold uppercase ${activeShotType !== 'normal' ? 'text-[#ff9800]' : 'text-gray-400'}`}>
                  {activeShotType}
                </span>
              </div>
            </div>
          </div>

          {/* Status Section */}
          <div>
            <div className="flex items-center gap-2 mb-2 text-[#c4c7c5] text-xs font-bold uppercase tracking-wider">
              <BrainCircuit className="w-3 h-3" /> Gemini 3 Flash Status
            </div>
            <div className={`p-3 rounded-lg border ${isAiThinking ? 'bg-[#a8c7fa]/10 border-[#a8c7fa]/30 text-[#a8c7fa]' : 'bg-[#444746]/20 border-[#444746]/50 text-[#c4c7c5]'}`}>
              <div className="flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full ${isAiThinking ? 'bg-[#a8c7fa] animate-pulse' : 'bg-[#66bb6a]'}`} />
                <span className="text-sm font-mono">{isAiThinking ? 'Analyzing Board Frame...' : 'Ready / Standing By'}</span>
              </div>
            </div>
          </div>

          {/* Vision Input */}
          {debugInfo?.screenshotBase64 && (
            <div>
              <div className="flex items-center gap-2 mb-2 text-[#c4c7c5] text-xs font-bold uppercase tracking-wider">
                <Eye className="w-3 h-3" /> Vision Input
              </div>
              <div className="rounded-lg overflow-hidden border border-[#444746] bg-black/50 relative group">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={debugInfo.screenshotBase64} alt="AI Vision" className="w-full h-auto opacity-80 group-hover:opacity-100 transition-opacity" />
                <div className="absolute bottom-0 left-0 right-0 bg-black/70 p-1 text-[10px] text-center text-gray-400 font-mono">
                  Sent to gemini-3-flash
                </div>
              </div>
            </div>
          )}

          {/* Prompt Context */}
          {debugInfo?.promptContext && (
            <div>
              <div className="flex items-center gap-2 mb-2 text-[#c4c7c5] text-xs font-bold uppercase tracking-wider">
                <Terminal className="w-3 h-3" /> Prompt Context
              </div>
              <div className="bg-[#121212] p-3 rounded-lg border border-[#444746] font-mono text-[10px] text-gray-400 h-28 overflow-y-auto whitespace-pre-wrap leading-tight">
                {debugInfo.promptContext}
              </div>
            </div>
          )}

          {/* AI Output Stats */}
          {debugInfo && (
            <div>
              <div className="flex items-center gap-2 mb-2 text-[#c4c7c5] text-xs font-bold uppercase tracking-wider">
                <BrainCircuit className="w-3 h-3" /> AI Metrics
              </div>
              
              <div className="grid grid-cols-2 gap-2 mb-3">
                <div className="bg-[#2a2a2a] p-2 rounded border border-[#444746]">
                  <p className="text-[10px] text-gray-500 mb-1">Latency</p>
                  <div className="flex items-center gap-1 text-[#a8c7fa] font-mono font-bold">
                    {debugInfo.latency}ms
                  </div>
                </div>
                <div className="bg-[#2a2a2a] p-2 rounded border border-[#444746]">
                  <p className="text-[10px] text-gray-500 mb-1">Rec. Color</p>
                  <div className="flex items-center gap-1 text-[#e3e3e3] font-mono font-bold capitalize">
                    {debugInfo.parsedResponse?.recommendedColor || '--'}
                  </div>
                </div>
              </div>

              {debugInfo.error && (
                <div className="bg-[#ef5350]/10 border border-[#ef5350]/30 p-3 rounded-lg mb-3">
                  <div className="flex items-start gap-2 text-[#ef5350]">
                    <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-xs font-bold">PARSE ERROR DETAILS</p>
                      <p className="text-[10px] font-mono mt-1 break-all">{debugInfo.error}</p>
                    </div>
                  </div>
                </div>
              )}

              <p className="text-[10px] text-gray-500 mb-1">Raw Response</p>
              <div className="bg-[#121212] p-3 rounded-lg border border-[#444746] font-mono text-[11px] text-[#66bb6a] max-h-36 overflow-y-auto whitespace-pre-wrap mb-3 border-l-2 border-l-[#66bb6a]">
                {debugInfo.rawResponse}
              </div>
            </div>
          )}
        </div>
        
        <div className="p-3 bg-[#252525] border-t border-[#444746] text-center">
          <p className="text-[10px] text-gray-500 font-medium">Powered by Google Gemini 3 Flash & MediaPipe</p>
        </div>
      </div>
    </div>
  );
};

export default GeminiSlingshot;