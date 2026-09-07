/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { GoogleGenAI } from '@google/genai';
import { sound } from '../services/soundService';
import { GestureClassifier, GestureDetectionResult } from '../services/gestureRecognizer';
import { Point, Particle, FloatingText, DebugInfo, GestureType } from '../types';
import { 
  Loader2, 
  Trophy, 
  BrainCircuit, 
  RotateCcw, 
  Eye, 
  Terminal, 
  HelpCircle,
  CheckCircle2,
  ChevronRight,
  Volume2, 
  VolumeX, 
  Sparkles, 
  Hand, 
  Monitor,
  Star,
  Gauge
} from 'lucide-react';

export type BirdType = 'red' | 'bomb' | 'split' | 'speed' | 'terence';
export type MaterialType = 'wood' | 'stone' | 'glass' | 'tnt';

export interface Block {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
  vx: number;
  vy: number;
  vAngle: number;
  hp: number;
  maxHp: number;
  material: MaterialType;
  color: string;
  borderColor: string;
  isAwake: boolean;
}

export interface Pig {
  id: string;
  x: number;
  y: number;
  radius: number;
  vx: number;
  vy: number;
  hp: number;
  alive: boolean;
  isKing?: boolean;
}

export interface FlyingBird {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  type: BirdType;
  active: boolean;
  startTime: number;
  hasSplit?: boolean;
}

const GRAVITY = 0.38;
const GROUND_OFFSET = 70;
const SLINGSHOT_X = 175;
const MAX_DRAG = 145;
const PINCH_GRAB_DIST = 0.055;
const PINCH_HOLD_DIST = 0.080;
const PINCH_RELEASE_DIST = 0.088;
const MIN_FIRE_DRAG = 45;
const MIN_PINCH_HOLD_MS = 140;

const BIRD_CONFIG: Record<BirdType, { label: string, color: string, icon: string, desc: string, power: number, radius: number }> = {
  red:     { label: 'Red Leader',   color: '#e53935', icon: '🔴', desc: 'Heavy, balanced kinetic impact', power: 1.0, radius: 18 },
  speed:   { label: 'Yellow Chuck', color: '#fbc02d', icon: '⚡', desc: 'Aerodynamic speed piercer', power: 1.6, radius: 17 },
  bomb:    { label: 'Black Bomb',   color: '#212121', icon: '💣', desc: 'Explodes on impact, blasting blocks', power: 2.5, radius: 24 },
  split:   { label: 'Blue Triple',  color: '#039be5', icon: '✌️', desc: 'Splits into 3 birds for wide demolition', power: 1.2, radius: 14 },
  terence: { label: 'Big Terence',  color: '#b71c1c', icon: '🪨', desc: 'Massive boulder bird, plows through stone', power: 3.2, radius: 28 }
};

const GESTURE_LABELS: Record<GestureType, { label: string, icon: string, hint: string }> = {
  idle: { label: 'Ready', icon: '🖐️', hint: 'Pinch & pull slingshot to aim; use gestures for powers' },
  pinch: { label: 'Pinch & Pull', icon: '👌', hint: 'Aim slingshot along parabolic trajectory arc' },
  fist: { label: 'Bomb Bird', icon: '✊', hint: 'Arm Black Bomb Bird for explosive blast' },
  peace: { label: 'Triple Split', icon: '✌️', hint: 'Arm Blue Triple Bird to demolish wide structures' },
  thumbs_up: { label: 'Next Level', icon: '👍', hint: 'Show 👍 Thumbs Up to trigger Next Level' },
  open_palm: { label: 'Structural Scan', icon: '🖐️', hint: 'Gemini 3 Flash identifies building weak-points' },
  pointing: { label: 'Air Pointing', icon: '☝️', hint: 'Point to select levels or reset targets' }
};

const AngryBirdsSlingshot: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameContainerRef = useRef<HTMLDivElement>(null);

  // Slingshot State Refs
  const anchorPos = useRef<Point>({ x: SLINGSHOT_X, y: 0 });
  const pullPos = useRef<Point>({ x: SLINGSHOT_X, y: 0 });
  const isPinching = useRef<boolean>(false);
  const currentBirdType = useRef<BirdType>('red');
  const birdsRemaining = useRef<number>(4);
  const flyingBirds = useRef<FlyingBird[]>([]);
  const blocks = useRef<Block[]>([]);
  const pigs = useRef<Pig[]>([]);
  const totalPigsInLevel = useRef<number>(0);
  const particles = useRef<Particle[]>([]);
  const floatingTexts = useRef<FloatingText[]>([]);
  const screenShake = useRef<{ intensity: number }>({ intensity: 0 });
  const classifierRef = useRef<GestureClassifier>(new GestureClassifier());
  const isAiThinkingRef = useRef<boolean>(false);
  const captureRequestRef = useRef<boolean>(false);
  const aiAimPointRef = useRef<Point | null>(null);

  const levelRef = useRef<number>(1);
  const levelClearedRef = useRef<boolean>(false);
  const gameOverRef = useRef<boolean>(false);
  const hasShotFired = useRef<boolean>(false);
  const nextLevelRef = useRef<() => void>(() => {});
  const pinchStartTime = useRef<number>(0);
  const lostHandFrames = useRef<number>(0);

  // React State
  const [loading, setLoading] = useState(true);
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [levelCleared, setLevelCleared] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [selectedBird, setSelectedBird] = useState<BirdType>('red');
  const [birdsLeft, setBirdsLeft] = useState(4);
  const [currentGesture, setCurrentGesture] = useState<GestureType>('idle');
  const [isMuted, setIsMuted] = useState(false);
  const [showGestureGuide, setShowGestureGuide] = useState(false);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [aiHint, setAiHint] = useState<string>("Analyzing fortress architecture...");
  const [aiRationale, setAiRationale] = useState<string | null>(null);
  const [debugInfo, setDebugInfo] = useState<DebugInfo | null>(null);
  const [stars, setStars] = useState(3);
  const [pullPowerPct, setPullPowerPct] = useState(0);

  useEffect(() => {
    currentBirdType.current = selectedBird;
  }, [selectedBird]);

  const addFloatingText = (text: string, x: number, y: number, color = '#ffffff', scale = 1.0) => {
    floatingTexts.current.push({
      id: `${Date.now()}-${Math.random()}`,
      text,
      x,
      y,
      vy: -1.6,
      color,
      alpha: 1.0,
      scale
    });
  };

  const createDebris = (x: number, y: number, color: string, count = 12, speed = 8) => {
    for (let i = 0; i < count; i++) {
      particles.current.push({
        x,
        y,
        vx: (Math.random() - 0.5) * speed,
        vy: (Math.random() - 0.7) * speed,
        life: 1.0,
        color
      });
    }
  };

  // --- 4 EXPANDED HANDCRAFTED LEVELS ---
  const loadLevel = useCallback((lvl: number, canvasWidth: number, canvasHeight: number) => {
    const groundY = canvasHeight - GROUND_OFFSET;
    const fortressX = canvasWidth * 0.68;

    flyingBirds.current = [];
    particles.current = [];
    floatingTexts.current = [];
    const birdAllowance = lvl >= 3 ? 5 : 4;
    birdsRemaining.current = birdAllowance;
    setBirdsLeft(birdAllowance);
    hasShotFired.current = false;
    levelClearedRef.current = false;
    gameOverRef.current = false;
    setLevelCleared(false);
    setGameOver(false);
    aiAimPointRef.current = null;
    levelRef.current = lvl;
    setLevel(lvl);

    if (lvl === 1) {
      // LEVEL 1: The Wooden Watchtower (9 blocks, 2 pigs)
      blocks.current = [
        { id: 'b1', x: fortressX - 55, y: groundY - 40, w: 22, h: 80, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 60, maxHp: 60, material: 'wood', color: '#8d6e63', borderColor: '#5d4037', isAwake: false },
        { id: 'b2', x: fortressX + 55, y: groundY - 40, w: 22, h: 80, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 60, maxHp: 60, material: 'wood', color: '#8d6e63', borderColor: '#5d4037', isAwake: false },
        { id: 'b3', x: fortressX, y: groundY - 88, w: 145, h: 16, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 55, maxHp: 55, material: 'wood', color: '#a1887f', borderColor: '#5d4037', isAwake: false },
        { id: 'b4', x: fortressX - 35, y: groundY - 134, w: 18, h: 76, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 50, maxHp: 50, material: 'wood', color: '#8d6e63', borderColor: '#5d4037', isAwake: false },
        { id: 'b5', x: fortressX + 35, y: groundY - 134, w: 18, h: 76, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 50, maxHp: 50, material: 'wood', color: '#8d6e63', borderColor: '#5d4037', isAwake: false },
        { id: 'b6', x: fortressX, y: groundY - 180, w: 110, h: 16, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 45, maxHp: 45, material: 'glass', color: 'rgba(128, 222, 234, 0.75)', borderColor: '#26c6da', isAwake: false },
        { id: 'b7', x: fortressX, y: groundY - 208, w: 30, h: 40, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 40, maxHp: 40, material: 'wood', color: '#8d6e63', borderColor: '#5d4037', isAwake: false },
      ];

      pigs.current = [
        { id: 'p1', x: fortressX, y: groundY - 20, radius: 20, vx: 0, vy: 0, hp: 30, alive: true },
        { id: 'p2', x: fortressX, y: groundY - 116, radius: 18, vx: 0, vy: 0, hp: 25, alive: true }
      ];
    } else if (lvl === 2) {
      // LEVEL 2: The TNT Citadel (14 blocks, 3 pigs)
      blocks.current = [
        { id: 'b1', x: fortressX - 80, y: groundY - 45, w: 26, h: 90, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 140, maxHp: 140, material: 'stone', color: '#78909c', borderColor: '#455a64', isAwake: false },
        { id: 'tnt1', x: fortressX, y: groundY - 20, w: 40, h: 40, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 15, maxHp: 15, material: 'tnt', color: '#e53935', borderColor: '#b71c1c', isAwake: false },
        { id: 'b2', x: fortressX + 80, y: groundY - 45, w: 26, h: 90, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 140, maxHp: 140, material: 'stone', color: '#78909c', borderColor: '#455a64', isAwake: false },
        { id: 'b3', x: fortressX, y: groundY - 98, w: 200, h: 18, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 120, maxHp: 120, material: 'stone', color: '#90a4ae', borderColor: '#455a64', isAwake: false },
        { id: 'b4', x: fortressX - 55, y: groundY - 145, w: 20, h: 76, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 55, maxHp: 55, material: 'wood', color: '#8d6e63', borderColor: '#5d4037', isAwake: false },
        { id: 'b5', x: fortressX + 55, y: groundY - 145, w: 20, h: 76, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 55, maxHp: 55, material: 'wood', color: '#8d6e63', borderColor: '#5d4037', isAwake: false },
        { id: 'b6', x: fortressX, y: groundY - 190, w: 150, h: 16, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 50, maxHp: 50, material: 'wood', color: '#a1887f', borderColor: '#5d4037', isAwake: false },
        { id: 'b7', x: fortressX - 25, y: groundY - 225, w: 16, h: 54, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 25, maxHp: 25, material: 'glass', color: 'rgba(128, 222, 234, 0.75)', borderColor: '#26c6da', isAwake: false },
        { id: 'b8', x: fortressX + 25, y: groundY - 225, w: 16, h: 54, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 25, maxHp: 25, material: 'glass', color: 'rgba(128, 222, 234, 0.75)', borderColor: '#26c6da', isAwake: false },
        { id: 'b9', x: fortressX, y: groundY - 258, w: 80, h: 12, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 35, maxHp: 35, material: 'wood', color: '#8d6e63', borderColor: '#5d4037', isAwake: false }
      ];

      pigs.current = [
        { id: 'p1', x: fortressX - 45, y: groundY - 20, radius: 18, vx: 0, vy: 0, hp: 30, alive: true },
        { id: 'p2', x: fortressX + 45, y: groundY - 20, radius: 18, vx: 0, vy: 0, hp: 30, alive: true },
        { id: 'p3', x: fortressX, y: groundY - 124, radius: 22, vx: 0, vy: 0, hp: 40, alive: true }
      ];
    } else if (lvl === 3) {
      // LEVEL 3: The Ice & Stone Bastion (18 blocks, 4 pigs)
      blocks.current = [
        // Ground stone pillars
        { id: 'b1', x: fortressX - 100, y: groundY - 50, w: 26, h: 100, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 150, maxHp: 150, material: 'stone', color: '#78909c', borderColor: '#455a64', isAwake: false },
        { id: 'tnt1', x: fortressX - 50, y: groundY - 20, w: 38, h: 38, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 15, maxHp: 15, material: 'tnt', color: '#e53935', borderColor: '#b71c1c', isAwake: false },
        { id: 'b2', x: fortressX, y: groundY - 50, w: 26, h: 100, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 150, maxHp: 150, material: 'stone', color: '#78909c', borderColor: '#455a64', isAwake: false },
        { id: 'tnt2', x: fortressX + 50, y: groundY - 20, w: 38, h: 38, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 15, maxHp: 15, material: 'tnt', color: '#e53935', borderColor: '#b71c1c', isAwake: false },
        { id: 'b3', x: fortressX + 100, y: groundY - 50, w: 26, h: 100, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 150, maxHp: 150, material: 'stone', color: '#78909c', borderColor: '#455a64', isAwake: false },
        // Lower stone deck
        { id: 'b4', x: fortressX, y: groundY - 108, w: 235, h: 18, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 130, maxHp: 130, material: 'stone', color: '#90a4ae', borderColor: '#455a64', isAwake: false },
        // Middle glass pillars
        { id: 'b5', x: fortressX - 65, y: groundY - 150, w: 18, h: 66, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 25, maxHp: 25, material: 'glass', color: 'rgba(128, 222, 234, 0.75)', borderColor: '#26c6da', isAwake: false },
        { id: 'b6', x: fortressX + 65, y: groundY - 150, w: 18, h: 66, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 25, maxHp: 25, material: 'glass', color: 'rgba(128, 222, 234, 0.75)', borderColor: '#26c6da', isAwake: false },
        { id: 'b7', x: fortressX, y: groundY - 190, w: 170, h: 16, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 50, maxHp: 50, material: 'wood', color: '#a1887f', borderColor: '#5d4037', isAwake: false },
        // Upper glass dome
        { id: 'b8', x: fortressX - 35, y: groundY - 228, w: 16, h: 60, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 25, maxHp: 25, material: 'glass', color: 'rgba(128, 222, 234, 0.75)', borderColor: '#26c6da', isAwake: false },
        { id: 'b9', x: fortressX + 35, y: groundY - 228, w: 16, h: 60, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 25, maxHp: 25, material: 'glass', color: 'rgba(128, 222, 234, 0.75)', borderColor: '#26c6da', isAwake: false },
        { id: 'b10', x: fortressX, y: groundY - 264, w: 100, h: 12, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 35, maxHp: 35, material: 'wood', color: '#8d6e63', borderColor: '#5d4037', isAwake: false },
      ];

      pigs.current = [
        { id: 'p1', x: fortressX - 50, y: groundY - 55, radius: 18, vx: 0, vy: 0, hp: 25, alive: true },
        { id: 'p2', x: fortressX + 50, y: groundY - 55, radius: 18, vx: 0, vy: 0, hp: 25, alive: true },
        { id: 'p3', x: fortressX, y: groundY - 134, radius: 20, vx: 0, vy: 0, hp: 35, alive: true },
        { id: 'p4', x: fortressX, y: groundY - 212, radius: 22, vx: 0, vy: 0, hp: 45, alive: true, isKing: true }
      ];
    } else {
      // LEVEL 4: Fortress Overlord Mega Castle (24 blocks, 5 pigs, King Pig)
      blocks.current = [
        // Triple stone foundation pillars
        { id: 'b1', x: fortressX - 110, y: groundY - 55, w: 26, h: 110, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 160, maxHp: 160, material: 'stone', color: '#78909c', borderColor: '#455a64', isAwake: false },
        { id: 'tnt1', x: fortressX - 60, y: groundY - 20, w: 40, h: 40, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 15, maxHp: 15, material: 'tnt', color: '#e53935', borderColor: '#b71c1c', isAwake: false },
        { id: 'b2', x: fortressX - 10, y: groundY - 55, w: 26, h: 110, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 160, maxHp: 160, material: 'stone', color: '#78909c', borderColor: '#455a64', isAwake: false },
        { id: 'tnt2', x: fortressX + 40, y: groundY - 20, w: 40, h: 40, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 15, maxHp: 15, material: 'tnt', color: '#e53935', borderColor: '#b71c1c', isAwake: false },
        { id: 'b3', x: fortressX + 90, y: groundY - 55, w: 26, h: 110, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 160, maxHp: 160, material: 'stone', color: '#78909c', borderColor: '#455a64', isAwake: false },
        { id: 'tnt3', x: fortressX + 140, y: groundY - 20, w: 40, h: 40, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 15, maxHp: 15, material: 'tnt', color: '#e53935', borderColor: '#b71c1c', isAwake: false },
        { id: 'b4', x: fortressX + 190, y: groundY - 55, w: 26, h: 110, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 160, maxHp: 160, material: 'stone', color: '#78909c', borderColor: '#455a64', isAwake: false },
        
        // Lower stone foundation span
        { id: 'b5', x: fortressX + 40, y: groundY - 118, w: 330, h: 18, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 140, maxHp: 140, material: 'stone', color: '#90a4ae', borderColor: '#455a64', isAwake: false },
        
        // Second tier wooden towers
        { id: 'b6', x: fortressX - 70, y: groundY - 165, w: 20, h: 76, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 60, maxHp: 60, material: 'wood', color: '#8d6e63', borderColor: '#5d4037', isAwake: false },
        { id: 'b7', x: fortressX + 10, y: groundY - 165, w: 20, h: 76, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 60, maxHp: 60, material: 'wood', color: '#8d6e63', borderColor: '#5d4037', isAwake: false },
        { id: 'b8', x: fortressX + 90, y: groundY - 165, w: 20, h: 76, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 60, maxHp: 60, material: 'wood', color: '#8d6e63', borderColor: '#5d4037', isAwake: false },
        { id: 'b9', x: fortressX + 170, y: groundY - 165, w: 20, h: 76, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 60, maxHp: 60, material: 'wood', color: '#8d6e63', borderColor: '#5d4037', isAwake: false },
        
        // Second tier wooden deck
        { id: 'b10', x: fortressX + 50, y: groundY - 210, w: 270, h: 16, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 65, maxHp: 65, material: 'wood', color: '#a1887f', borderColor: '#5d4037', isAwake: false },
        
        // Royal glass observation pavilion
        { id: 'b11', x: fortressX - 20, y: groundY - 250, w: 16, h: 64, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 30, maxHp: 30, material: 'glass', color: 'rgba(128, 222, 234, 0.75)', borderColor: '#26c6da', isAwake: false },
        { id: 'b12', x: fortressX + 120, y: groundY - 250, w: 16, h: 64, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 30, maxHp: 30, material: 'glass', color: 'rgba(128, 222, 234, 0.75)', borderColor: '#26c6da', isAwake: false },
        { id: 'b13', x: fortressX + 50, y: groundY - 290, w: 170, h: 16, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 50, maxHp: 50, material: 'wood', color: '#8d6e63', borderColor: '#5d4037', isAwake: false },
        
        // Crown battlement peak
        { id: 'b14', x: fortressX + 50, y: groundY - 325, w: 50, h: 54, angle: 0, vx: 0, vy: 0, vAngle: 0, hp: 45, maxHp: 45, material: 'stone', color: '#78909c', borderColor: '#455a64', isAwake: false }
      ];

      pigs.current = [
        { id: 'p1', x: fortressX - 60, y: groundY - 60, radius: 18, vx: 0, vy: 0, hp: 30, alive: true },
        { id: 'p2', x: fortressX + 40, y: groundY - 60, radius: 18, vx: 0, vy: 0, hp: 30, alive: true },
        { id: 'p3', x: fortressX + 140, y: groundY - 60, radius: 18, vx: 0, vy: 0, hp: 30, alive: true },
        { id: 'p4', x: fortressX - 30, y: groundY - 150, radius: 20, vx: 0, vy: 0, hp: 35, alive: true },
        { id: 'p5', x: fortressX + 50, y: groundY - 245, radius: 26, vx: 0, vy: 0, hp: 80, alive: true, isKing: true }
      ];
    }

    totalPigsInLevel.current = pigs.current.length;

    setTimeout(() => {
      captureRequestRef.current = true;
    }, 1200);
  }, []);

  // --- TNT DETONATION ---
  const triggerTntBlast = (tntX: number, tntY: number) => {
    sound.playBombExplosion();
    screenShake.current.intensity = 24;

    createDebris(tntX, tntY, '#ff5722', 40, 22);
    createDebris(tntX, tntY, '#ffeb3b', 30, 16);
    createDebris(tntX, tntY, '#212121', 15, 10);

    const blastRadius = 155;

    blocks.current.forEach(b => {
      const dist = Math.hypot(b.x - tntX, b.y - tntY);
      if (dist < blastRadius && dist > 1) {
        b.isAwake = true;
        const force = (1 - dist / blastRadius) * 24;
        const angle = Math.atan2(b.y - tntY, b.x - tntX);
        b.vx += Math.cos(angle) * force;
        b.vy += Math.sin(angle) * force - 6;
        b.vAngle += (Math.random() - 0.5) * 0.45;
        b.hp -= 85;
      }
    });

    pigs.current.forEach(p => {
      if (!p.alive) return;
      const dist = Math.hypot(p.x - tntX, p.y - tntY);
      if (dist < blastRadius) {
        p.alive = false;
        sound.playPigPop();
        createDebris(p.x, p.y, '#66bb6a', 20, 12);
        setScore(prev => prev + 5000);
        addFloatingText('+5000 PIG CLEARED!', p.x, p.y - 20, '#66bb6a', 1.4);
      }
    });

    addFloatingText('💥 TNT BLAST!', tntX, tntY - 40, '#ff9800', 1.5);
  };

  // --- GEMINI 3 FLASH STRUCTURAL SCAN ---
  const performAiStructuralAnalysis = async (screenshotBase64: string) => {
    isAiThinkingRef.current = true;
    setIsAiThinking(true);
    setAiHint('Gemini 3 Flash calculating fortress structural keystone...');
    setAiRationale(null);

    const startTime = performance.now();
    const debug: DebugInfo = {
      latency: 0,
      screenshotBase64,
      promptContext: 'Analyzing fortress stability and target pigs',
      rawResponse: '',
      timestamp: new Date().toLocaleTimeString()
    };

    try {
      const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
      if (!apiKey) {
        setAiHint('Aim for the foundation pillars to topple the fortress!');
        setIsAiThinking(false);
        isAiThinkingRef.current = false;
        return;
      }

      const ai = new GoogleGenAI({ apiKey });
      const cleanBase64 = screenshotBase64.replace(/^data:image\/(png|jpeg|jpg);base64,/, '');

      const prompt = `
        You are an elite ballistic demolition expert playing Angry Birds AR.
        I provide a screenshot of the current fortress structure showing targets (green pigs), TNT crates, and building materials (wood, stone, glass).
        
        Analyze the structural physics:
        1. Identify the single weakest keystone/pillar that will cause the largest domino collapse.
        2. Identify if a TNT crate can be triggered to crush nearby pigs.
        3. Recommend which bird to use: 'red', 'bomb', 'split', 'speed', or 'terence'.
        
        Return RAW JSON only:
        {
          "message": "Short operational directive (e.g., 'Target the bottom-left stone column to topple the upper tower')",
          "rationale": "One concise sentence explaining why this shot causes the biggest collapse",
          "recommendedBird": "red|bomb|split|speed|terence",
          "targetNormalizedX": float (0.5 to 0.9 representing horizontal coordinate on screen),
          "targetNormalizedY": float (0.2 to 0.9 representing vertical coordinate on screen)
        }
      `;

      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: {
          parts: [
            { text: prompt },
            { inlineData: { mimeType: 'image/jpeg', data: cleanBase64 } }
          ]
        },
        config: {
          maxOutputTokens: 1024,
          temperature: 0.3,
          responseMimeType: 'application/json'
        }
      });

      debug.latency = Math.round(performance.now() - startTime);
      const text = response.text || '{}';
      debug.rawResponse = text;

      const firstBrace = text.indexOf('{');
      const lastBrace = text.lastIndexOf('}');
      const jsonStr = firstBrace !== -1 ? text.substring(firstBrace, lastBrace + 1) : '{}';

      const parsed = JSON.parse(jsonStr);
      debug.parsedResponse = parsed;

      setDebugInfo(debug);
      setAiHint(parsed.message || 'Strike the foundation pillars!');
      setAiRationale(parsed.rationale || null);

      if (parsed.recommendedBird && BIRD_CONFIG[parsed.recommendedBird as BirdType]) {
        setSelectedBird(parsed.recommendedBird as BirdType);
        currentBirdType.current = parsed.recommendedBird as BirdType;
      }

      if (typeof parsed.targetNormalizedX === 'number' && typeof parsed.targetNormalizedY === 'number') {
        const cWidth = canvasRef.current?.width || 1000;
        const cHeight = canvasRef.current?.height || 700;
        aiAimPointRef.current = {
          x: parsed.targetNormalizedX * cWidth,
          y: parsed.targetNormalizedY * cHeight
        };
      }
    } catch (err: any) {
      console.warn('Gemini Analysis error:', err);
      setAiHint('Aim for the base pillars to topple the fortress!');
      debug.error = err.message;
      setDebugInfo(debug);
    } finally {
      isAiThinkingRef.current = false;
      setIsAiThinking(false);
    }
  };

  // --- DRAWING HELPERS ---
  const drawBird = (ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, type: BirdType) => {
    ctx.save();
    const config = BIRD_CONFIG[type];

    if (type === 'bomb') {
      const grad = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.3, radius * 0.1, x, y, radius);
      grad.addColorStop(0, '#616161');
      grad.addColorStop(0.5, '#212121');
      grad.addColorStop(1, '#000000');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ffa000';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y - radius, 5, 0, Math.PI);
      ctx.stroke();

      ctx.fillStyle = '#ffeb3b';
      ctx.beginPath();
      ctx.arc(x + 5, y - radius - 3, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'speed') {
      ctx.fillStyle = '#fbc02d';
      ctx.beginPath();
      ctx.moveTo(x + radius * 1.3, y);
      ctx.lineTo(x - radius * 0.8, y - radius * 0.9);
      ctx.lineTo(x - radius * 0.8, y + radius * 0.9);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#f57f17';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (type === 'terence') {
      // Big Terence Boulder Bird
      const grad = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.3, radius * 0.1, x, y, radius);
      grad.addColorStop(0, '#ef5350');
      grad.addColorStop(0.4, '#b71c1c');
      grad.addColorStop(1, '#4a0000');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#212121';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Battle scars
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - radius * 0.4, y - radius * 0.2);
      ctx.lineTo(x - radius * 0.1, y + radius * 0.3);
      ctx.stroke();
    } else {
      const grad = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.3, radius * 0.1, x, y, radius);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.25, config.color);
      grad.addColorStop(1, type === 'red' ? '#b71c1c' : '#01579b');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.3)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Eyes
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + radius * 0.35, y - radius * 0.2, radius * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(x + radius * 0.45, y - radius * 0.2, radius * 0.11, 0, Math.PI * 2);
    ctx.fill();

    // Eyebrows
    ctx.strokeStyle = '#212121';
    ctx.lineWidth = type === 'terence' ? 3.5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(x + radius * 0.05, y - radius * 0.45);
    ctx.lineTo(x + radius * 0.65, y - radius * 0.28);
    ctx.stroke();

    // Beak
    ctx.fillStyle = '#ff9800';
    ctx.beginPath();
    ctx.moveTo(x + radius * 0.4, y - radius * 0.05);
    ctx.lineTo(x + radius * 0.9, y + radius * 0.1);
    ctx.lineTo(x + radius * 0.4, y + radius * 0.25);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  };

  const drawPig = (ctx: CanvasRenderingContext2D, p: Pig) => {
    ctx.save();
    const x = p.x;
    const y = p.y;
    const r = p.radius;

    const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    grad.addColorStop(0, '#a5d6a7');
    grad.addColorStop(0.3, '#66bb6a');
    grad.addColorStop(1, '#2e7d32');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    [-r * 0.6, r * 0.6].forEach(offset => {
      ctx.fillStyle = '#4caf50';
      ctx.beginPath();
      ctx.arc(x + offset, y - r * 0.7, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.fillStyle = '#81c784';
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.1, r * 0.45, r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#388e3c';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#1b5e20';
    [-r * 0.18, r * 0.18].forEach(offset => {
      ctx.beginPath();
      ctx.arc(x + offset, y + r * 0.1, r * 0.09, 0, Math.PI * 2);
      ctx.fill();
    });

    [-r * 0.35, r * 0.35].forEach(offset => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x + offset, y - r * 0.25, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(x + offset - 2, y - r * 0.25, r * 0.1, 0, Math.PI * 2);
      ctx.fill();
    });

    if (p.isKing) {
      ctx.fillStyle = '#ffd54f';
      ctx.beginPath();
      ctx.moveTo(x - r * 0.6, y - r * 0.9);
      ctx.lineTo(x - r * 0.3, y - r * 1.35);
      ctx.lineTo(x, y - r * 0.95);
      ctx.lineTo(x + r * 0.3, y - r * 1.35);
      ctx.lineTo(x + r * 0.6, y - r * 0.9);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#f57f17';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.restore();
  };

  const drawBlock = (ctx: CanvasRenderingContext2D, b: Block) => {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);

    const halfW = b.w / 2;
    const halfH = b.h / 2;

    ctx.fillStyle = b.color;
    ctx.fillRect(-halfW, -halfH, b.w, b.h);

    ctx.strokeStyle = b.borderColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(-halfW, -halfH, b.w, b.h);

    if (b.material === 'tnt') {
      ctx.fillStyle = '#ffeb3b';
      ctx.save();
      ctx.scale(-1, 1); // Counteract canvas CSS scaleX(-1)
      ctx.font = 'bold 13px sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TNT', 0, 0);
      ctx.restore();
    } else if (b.material === 'wood') {
      ctx.strokeStyle = 'rgba(0,0,0,0.15)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-halfW + 4, 0);
      ctx.lineTo(halfW - 4, 0);
      ctx.stroke();
    } else if (b.material === 'glass') {
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-halfW + 4, -halfH + 4);
      ctx.lineTo(halfW - 4, halfH - 4);
      ctx.stroke();
    }

    if (b.hp < b.maxHp) {
      const damageRatio = 1 - b.hp / b.maxHp;
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-halfW * damageRatio, -halfH * damageRatio);
      ctx.lineTo(0, 0);
      ctx.lineTo(halfW * damageRatio, halfH * damageRatio * 0.6);
      ctx.stroke();
    }

    ctx.restore();
  };

  // --- INITIALIZE GAME ONCE ---
  useEffect(() => {
    if (!videoRef.current || !canvasRef.current || !gameContainerRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const container = gameContainerRef.current;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    canvas.width = container.clientWidth;
    canvas.height = container.clientHeight;

    anchorPos.current = { x: SLINGSHOT_X, y: canvas.height - 230 };
    pullPos.current = { ...anchorPos.current };

    loadLevel(levelRef.current, canvas.width, canvas.height);

    let camera: any = null;
    let hands: any = null;

    const onResults = (results: any) => {
      setLoading(false);

      if (canvas.width !== container.clientWidth || canvas.height !== container.clientHeight) {
        canvas.width = container.clientWidth;
        canvas.height = container.clientHeight;
        anchorPos.current = { x: SLINGSHOT_X, y: canvas.height - 230 };
        if (!isPinching.current && flyingBirds.current.length === 0) {
          pullPos.current = { ...anchorPos.current };
        }
      }

      ctx.save();
      let shakeX = 0;
      let shakeY = 0;
      if (screenShake.current.intensity > 0.1) {
        shakeX = (Math.random() - 0.5) * screenShake.current.intensity;
        shakeY = (Math.random() - 0.5) * screenShake.current.intensity;
        screenShake.current.intensity *= 0.88;
      }
      ctx.translate(shakeX, shakeY);

      ctx.clearRect(-20, -20, canvas.width + 40, canvas.height + 40);

      ctx.drawImage(results.image, 0, 0, canvas.width, canvas.height);
      ctx.fillStyle = 'rgba(18, 18, 18, 0.84)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const groundY = canvas.height - GROUND_OFFSET;

      // Ground Line
      ctx.fillStyle = '#263238';
      ctx.fillRect(0, groundY, canvas.width, GROUND_OFFSET);
      ctx.fillStyle = '#37474f';
      ctx.fillRect(0, groundY, canvas.width, 6);

      // --- MediaPipe Hand Tracking ---
      let detectedResult: GestureDetectionResult | null = null;
      let handPos: Point | null = null;
      let pinchDist = 1.0;

      if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        const landmarks = results.multiHandLandmarks[0];
        detectedResult = classifierRef.current.classify(landmarks, canvas.width, canvas.height);
        handPos = detectedResult.handPos;
        pinchDist = detectedResult.pinchDist;

        if (detectedResult.gesture !== currentGesture) {
          setCurrentGesture(detectedResult.gesture);
        }

        if (window.drawConnectors && window.drawLandmarks) {
          const gestureGlow = 
            detectedResult.gesture === 'fist' ? '#ff5722' :
            detectedResult.gesture === 'peace' ? '#039be5' :
            detectedResult.gesture === 'thumbs_up' ? '#fbc02d' :
            detectedResult.gesture === 'open_palm' ? '#66bb6a' : '#90caf9';

          window.drawConnectors(ctx, landmarks, window.HAND_CONNECTIONS, { color: gestureGlow, lineWidth: 2 });
          window.drawLandmarks(ctx, landmarks, { color: '#ffffff', lineWidth: 1, radius: 2.5 });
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

        // Fist -> Bomb Bird
        if (detectedResult.gesture === 'fist' && classifier.canTrigger('fist', 700)) {
          setSelectedBird('bomb');
          currentBirdType.current = 'bomb';
          sound.playGestureActivate('fist');
          const pos = getGesturePos();
          addFloatingText('💣 BOMB BIRD ARMED!', pos.x, pos.y, '#ff5722', 1.3);
        }
        // Peace -> Triple Split Bird
        else if (detectedResult.gesture === 'peace' && classifier.canTrigger('peace', 700)) {
          setSelectedBird('split');
          currentBirdType.current = 'split';
          sound.playGestureActivate('peace');
          const pos = getGesturePos();
          addFloatingText('✌️ TRIPLE SPLIT ARMED!', pos.x, pos.y, '#039be5', 1.3);
        }
        // Thumbs Up -> Trigger Next Level
        else if (detectedResult.gesture === 'thumbs_up' && classifier.canTrigger('thumbs_up', 1400)) {
          sound.playGestureActivate('thumbs_up');
          const pos = getGesturePos();
          const targetLvl = levelRef.current >= 4 ? 1 : levelRef.current + 1;
          addFloatingText(`👍 ADVANCING TO LEVEL ${targetLvl}!`, pos.x, pos.y, '#ffd54f', 1.4);
          nextLevelRef.current();
        }
        // Open Palm -> Gemini Structural Weak-Point Scan
        else if (detectedResult.gesture === 'open_palm' && classifier.canTrigger('open_palm', 2000)) {
          if (!isAiThinkingRef.current) {
            sound.playGestureActivate('open_palm');
            captureRequestRef.current = true;
            const pos = getGesturePos();
            addFloatingText('🖐️ GEMINI WEAK-POINT SCAN!', pos.x, pos.y, '#66bb6a', 1.3);
          }
        }
      }

      // --- SLINGSHOT CONTROLS ---
      const canShoot = birdsRemaining.current > 0 && flyingBirds.current.length === 0 && !levelClearedRef.current && !gameOverRef.current;

      if (canShoot) {
        if (handPos) {
          lostHandFrames.current = 0;

          // 1. Not currently pinching: grab only when pinching tightly near the bird/slingshot
          if (!isPinching.current) {
            const dToPull = Math.hypot(handPos.x - pullPos.current.x, handPos.y - pullPos.current.y);
            const dToAnchor = Math.hypot(handPos.x - anchorPos.current.x, handPos.y - anchorPos.current.y);
            if (pinchDist < PINCH_GRAB_DIST && (dToPull < 70 || dToAnchor < 70)) {
              isPinching.current = true;
              pinchStartTime.current = performance.now();
            }
          }

          // 2. Currently pinching: drag while pinch is held within generous HOLD threshold
          if (isPinching.current) {
            if (pinchDist < PINCH_HOLD_DIST) {
              pullPos.current = { x: handPos.x, y: handPos.y };
              const dragDx = pullPos.current.x - anchorPos.current.x;
              const dragDy = pullPos.current.y - anchorPos.current.y;
              const dragDist = Math.hypot(dragDx, dragDy);

              if (dragDist > MAX_DRAG) {
                const angle = Math.atan2(dragDy, dragDx);
                pullPos.current.x = anchorPos.current.x + Math.cos(angle) * MAX_DRAG;
                pullPos.current.y = anchorPos.current.y + Math.sin(angle) * MAX_DRAG;
              }

              const pPct = Math.round(Math.min(100, (dragDist / MAX_DRAG) * 100));
              setPullPowerPct(pPct);

              if (dragDist > 30) {
                sound.playStretch(dragDist / MAX_DRAG);
              }
            } else if (pinchDist >= PINCH_RELEASE_DIST) {
              // Deliberate pinch release
              const holdTime = performance.now() - pinchStartTime.current;
              const dx = anchorPos.current.x - pullPos.current.x;
              const dy = anchorPos.current.y - pullPos.current.y;
              const stretchDist = Math.hypot(dx, dy);

              isPinching.current = false;
              setPullPowerPct(0);

              // ONLY fire if genuinely dragged beyond MIN_FIRE_DRAG (45px) and held for MIN_PINCH_HOLD_MS
              if (stretchDist >= MIN_FIRE_DRAG && holdTime >= MIN_PINCH_HOLD_MS) {
                const power = stretchDist * 0.165;
                const angle = Math.atan2(dy, dx);
                const birdType = currentBirdType.current;

                sound.playBirdChirp(birdType);
                hasShotFired.current = true;

                flyingBirds.current.push({
                  x: anchorPos.current.x,
                  y: anchorPos.current.y,
                  vx: Math.cos(angle) * power,
                  vy: Math.sin(angle) * power,
                  radius: BIRD_CONFIG[birdType].radius,
                  type: birdType,
                  active: true,
                  startTime: performance.now()
                });

                birdsRemaining.current -= 1;
                setBirdsLeft(birdsRemaining.current);
                pullPos.current = { ...anchorPos.current };
              } else {
                // Drag was too small or accidental flick: cancel smoothly without consuming bird
                pullPos.current = { ...anchorPos.current };
              }
            }
          }
        } else {
          // Hand tracking briefly dropped: debounce before cancelling
          if (isPinching.current) {
            lostHandFrames.current += 1;
            if (lostHandFrames.current > 4) {
              isPinching.current = false;
              setPullPowerPct(0);
              pullPos.current = { ...anchorPos.current };
            }
          }
        }
      } else if (isPinching.current) {
        isPinching.current = false;
        setPullPowerPct(0);
        pullPos.current = { ...anchorPos.current };
      }

      if (flyingBirds.current.length === 0 && !isPinching.current) {
        pullPos.current.x += (anchorPos.current.x - pullPos.current.x) * 0.2;
        pullPos.current.y += (anchorPos.current.y - pullPos.current.y) * 0.2;
      }

      // --- PARABOLIC TRAJECTORY PREDICTION GUIDE ---
      if (isPinching.current && flyingBirds.current.length === 0) {
        const dx = anchorPos.current.x - pullPos.current.x;
        const dy = anchorPos.current.y - pullPos.current.y;
        const stretchDist = Math.hypot(dx, dy);

        if (stretchDist > 25) {
          const power = stretchDist * 0.165;
          const angle = Math.atan2(dy, dx);
          let simX = anchorPos.current.x;
          let simY = anchorPos.current.y;
          let simVx = Math.cos(angle) * power;
          let simVy = Math.sin(angle) * power;

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(simX, simY);

          for (let step = 0; step < 55; step++) {
            simX += simVx;
            simY += simVy;
            simVy += GRAVITY;

            if (simY >= groundY) break;

            if (step % 2 === 0) {
              ctx.lineTo(simX, simY);
            }
          }

          ctx.strokeStyle = BIRD_CONFIG[currentBirdType.current].color;
          ctx.lineWidth = 3;
          ctx.setLineDash([5, 5]);
          ctx.shadowColor = BIRD_CONFIG[currentBirdType.current].color;
          ctx.shadowBlur = 8;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(simX, simY, 14, 0, Math.PI * 2);
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
          ctx.restore();
        }
      }

      // --- GEMINI AI WEAK-POINT TARGET RETICLE ---
      if (aiAimPointRef.current && !levelClearedRef.current) {
        const targetPt = aiAimPointRef.current;
        const time = performance.now() * 0.005;
        const pulse = Math.sin(time) * 4;

        ctx.save();
        ctx.strokeStyle = '#66bb6a';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(targetPt.x, targetPt.y, 24 + pulse, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(targetPt.x - 30, targetPt.y);
        ctx.lineTo(targetPt.x + 30, targetPt.y);
        ctx.moveTo(targetPt.x, targetPt.y - 30);
        ctx.lineTo(targetPt.x, targetPt.y + 30);
        ctx.stroke();

        ctx.fillStyle = '#66bb6a';
        ctx.save();
        ctx.translate(targetPt.x, targetPt.y - 32);
        ctx.scale(-1, 1); // Counteract canvas CSS scaleX(-1)
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('WEAK POINT', 0, 0);
        ctx.restore();
        ctx.restore();
      }

      // --- SLINGSHOT STAND & BANDS ---
      const perchX = anchorPos.current.x;
      const perchY = anchorPos.current.y;

      ctx.fillStyle = '#5d4037';
      ctx.fillRect(perchX - 8, perchY + 20, 16, groundY - (perchY + 20));
      ctx.beginPath();
      ctx.moveTo(perchX - 25, perchY - 20);
      ctx.lineTo(perchX - 8, perchY + 20);
      ctx.lineTo(perchX + 8, perchY + 20);
      ctx.lineTo(perchX + 25, perchY - 20);
      ctx.lineWidth = 14;
      ctx.strokeStyle = '#6d4c41';
      ctx.lineCap = 'round';
      ctx.stroke();

      if (flyingBirds.current.length === 0) {
        ctx.beginPath();
        ctx.moveTo(perchX - 22, perchY - 20);
        ctx.lineTo(pullPos.current.x, pullPos.current.y);
        ctx.lineWidth = 5;
        ctx.strokeStyle = isPinching.current ? '#ffb300' : '#424242';
        ctx.stroke();
      }

      if (flyingBirds.current.length === 0 && birdsRemaining.current > 0 && !levelClearedRef.current) {
        drawBird(ctx, pullPos.current.x, pullPos.current.y, BIRD_CONFIG[currentBirdType.current].radius, currentBirdType.current);
      }

      if (flyingBirds.current.length === 0) {
        ctx.beginPath();
        ctx.moveTo(pullPos.current.x, pullPos.current.y);
        ctx.lineTo(perchX + 22, perchY - 20);
        ctx.lineWidth = 5;
        ctx.strokeStyle = isPinching.current ? '#ffb300' : '#424242';
        ctx.stroke();
      }

      // --- FLYING BIRDS SIMULATION ---
      for (let i = flyingBirds.current.length - 1; i >= 0; i--) {
        const b = flyingBirds.current[i];
        if (!b.active) continue;

        b.x += b.vx;
        b.y += b.vy;
        b.vy += GRAVITY;

        if (Math.random() > 0.4) {
          particles.current.push({
            x: b.x,
            y: b.y,
            vx: (Math.random() - 0.5) * 1.5,
            vy: (Math.random() - 0.5) * 1.5,
            life: 0.6,
            color: 'rgba(255,255,255,0.4)'
          });
        }

        // Blue Bird Split
        if (b.type === 'split' && !b.hasSplit && b.vx > 2 && performance.now() - b.startTime > 280) {
          b.hasSplit = true;
          sound.playBirdChirp('split');

          flyingBirds.current.push({
            x: b.x,
            y: b.y - 15,
            vx: b.vx * 0.95,
            vy: b.vy - 3.5,
            radius: 14,
            type: 'split',
            active: true,
            startTime: performance.now(),
            hasSplit: true
          });

          flyingBirds.current.push({
            x: b.x,
            y: b.y + 15,
            vx: b.vx * 0.95,
            vy: b.vy + 3.0,
            radius: 14,
            type: 'split',
            active: true,
            startTime: performance.now(),
            hasSplit: true
          });
        }

        // Ground Collision
        if (b.y >= groundY - b.radius) {
          b.y = groundY - b.radius;
          b.vy *= -0.25;
          b.vx *= 0.6;
          if (b.type === 'bomb') {
            triggerTntBlast(b.x, b.y);
            b.active = false;
          }
        }

        // Block Collisions
        blocks.current.forEach(blk => {
          const halfW = blk.w / 2;
          const halfH = blk.h / 2;
          const closeX = Math.max(blk.x - halfW, Math.min(b.x, blk.x + halfW));
          const closeY = Math.max(blk.y - halfH, Math.min(b.y, blk.y + halfH));
          const dist = Math.hypot(b.x - closeX, b.y - closeY);

          if (dist < b.radius) {
            blk.isAwake = true;
            const impactSpeed = Math.hypot(b.vx, b.vy);
            const damage = impactSpeed * 12 * BIRD_CONFIG[b.type].power;
            blk.hp -= damage;

            blk.vx += b.vx * 0.45;
            blk.vy += b.vy * 0.45 - 1.5;
            blk.vAngle += (Math.random() - 0.5) * 0.2;

            if (blk.material === 'wood') sound.playWoodBreak();
            else if (blk.material === 'stone') sound.playStoneHit();
            else if (blk.material === 'glass') sound.playGlassShatter();

            createDebris(closeX, closeY, blk.color, 8, 8);

            if (b.type === 'bomb') {
              triggerTntBlast(b.x, b.y);
              b.active = false;
            } else if (b.type === 'terence') {
              // Big Terence plows through blocks without slowing down as much!
              b.vx *= 0.75;
              b.vy *= 0.75;
            } else {
              b.vx *= 0.35;
              b.vy *= 0.35;
            }
          }
        });

        // Direct Pig Hits
        pigs.current.forEach(p => {
          if (!p.alive) return;
          const dist = Math.hypot(b.x - p.x, b.y - p.y);
          if (dist < b.radius + p.radius) {
            p.alive = false;
            sound.playPigPop();
            createDebris(p.x, p.y, '#66bb6a', 20, 12);
            setScore(prev => prev + 5000);
            addFloatingText('+5000 PIG DEFEATED!', p.x, p.y - 25, '#66bb6a', 1.4);

            if (b.type === 'bomb') {
              triggerTntBlast(b.x, b.y);
              b.active = false;
            }
          }
        });

        if (Math.hypot(b.vx, b.vy) < 0.6 || performance.now() - b.startTime > 4500) {
          b.active = false;
        }

        if (b.active) {
          drawBird(ctx, b.x, b.y, b.radius, b.type);
        } else {
          flyingBirds.current.splice(i, 1);
        }
      }

      // --- BLOCKS PHYSICS & DESTRUCTION ---
      for (let i = blocks.current.length - 1; i >= 0; i--) {
        const blk = blocks.current[i];

        if (blk.isAwake) {
          blk.x += blk.vx;
          blk.y += blk.vy;
          blk.angle += blk.vAngle;

          blk.vy += 0.35;
          blk.vx *= 0.95;
          blk.vAngle *= 0.92;

          const halfH = blk.h / 2;
          if (blk.y + halfH >= groundY) {
            blk.y = groundY - halfH;
            blk.vy *= -0.2;
            blk.vx *= 0.7;
            blk.vAngle *= 0.6;
          }

          blocks.current.forEach(other => {
            if (other.id !== blk.id && !other.isAwake) {
              const dx = Math.abs(blk.x - other.x);
              const dy = Math.abs(blk.y - other.y);
              if (dx < (blk.w + other.w) / 2 && dy < (blk.h + other.h) / 2) {
                other.isAwake = true;
                other.vx += blk.vx * 0.4;
                other.vy += blk.vy * 0.4;
              }
            }
          });

          pigs.current.forEach(p => {
            if (!p.alive) return;
            const dist = Math.hypot(blk.x - p.x, blk.y - p.y);
            const speed = Math.hypot(blk.vx, blk.vy);
            if (dist < p.radius + 18 && speed > 2.8) {
              p.alive = false;
              sound.playPigPop();
              createDebris(p.x, p.y, '#66bb6a', 15, 10);
              setScore(prev => prev + 5000);
              addFloatingText('+5000 CRUSHED!', p.x, p.y - 20, '#66bb6a', 1.3);
            }
          });
        }

        if (blk.hp <= 0) {
          if (blk.material === 'tnt') {
            triggerTntBlast(blk.x, blk.y);
          } else {
            createDebris(blk.x, blk.y, blk.color, 16, 12);
            setScore(prev => prev + 1000);
          }
          blocks.current.splice(i, 1);
        } else {
          drawBlock(ctx, blk);
        }
      }

      // --- DRAW PIGS ---
      pigs.current.forEach(p => {
        if (!p.alive) return;
        drawPig(ctx, p);
      });

      // --- PARTICLES ---
      for (let i = particles.current.length - 1; i >= 0; i--) {
        const p = particles.current[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.03;
        if (p.life <= 0) {
          particles.current.splice(i, 1);
        } else {
          ctx.save();
          ctx.globalAlpha = p.life;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(1, 4 * p.life), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // --- FLOATING TEXTS ---
      for (let i = floatingTexts.current.length - 1; i >= 0; i--) {
        const ft = floatingTexts.current[i];
        ft.y += ft.vy;
        ft.alpha -= 0.02;
        if (ft.alpha <= 0) {
          floatingTexts.current.splice(i, 1);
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

      // --- CHECK LEVEL WIN OR LOSS ---
      if (totalPigsInLevel.current > 0 && !levelClearedRef.current && !gameOverRef.current) {
        const livingPigs = pigs.current.filter(p => p.alive);

        if (livingPigs.length === 0) {
          levelClearedRef.current = true;
          setLevelCleared(true);
          sound.playVictoryFanfare();
          
          // Star Calculation (3 stars for 2+ birds saved, 2 stars for 1 bird saved, 1 star otherwise)
          const birdsSaved = birdsRemaining.current;
          const starsEarned = birdsSaved >= 2 ? 3 : birdsSaved === 1 ? 2 : 1;
          setStars(starsEarned);

          const bonus = birdsSaved * 10000;
          if (bonus > 0) {
            setScore(prev => prev + bonus);
            addFloatingText(`+${bonus} BIRD BONUS!`, canvas.width / 2, canvas.height / 2 - 80, '#66bb6a', 1.5);
          }
          addFloatingText('🎉 FORTRESS DEMOLISHED! LEVEL CLEARED!', canvas.width / 2, canvas.height / 2 - 40, '#ffd54f', 1.6);
        }
        else if (birdsRemaining.current === 0 && flyingBirds.current.length === 0 && hasShotFired.current) {
          const movingBlocks = blocks.current.some(b => b.isAwake && Math.hypot(b.vx, b.vy) > 0.8);
          if (!movingBlocks) {
            gameOverRef.current = true;
            setGameOver(true);
            addFloatingText('OUT OF BIRDS! TRY AGAIN', canvas.width / 2, canvas.height / 2 - 40, '#ef5350', 1.4);
          }
        }
      }

      ctx.restore();

      // AI Screenshot Capture
      if (captureRequestRef.current) {
        captureRequestRef.current = false;
        const offscreen = document.createElement('canvas');
        const targetW = 480;
        const scale = Math.min(1, targetW / canvas.width);
        offscreen.width = canvas.width * scale;
        offscreen.height = canvas.height * scale;
        const oCtx = offscreen.getContext('2d');
        if (oCtx) {
          oCtx.drawImage(canvas, 0, 0, offscreen.width, offscreen.height);
          const screenshot = offscreen.toDataURL('image/jpeg', 0.6);
          setTimeout(() => performAiStructuralAnalysis(screenshot), 0);
        }
      }
    };

    if (window.Hands) {
      hands = new window.Hands({
        locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
      });
      hands.setOptions({
        maxNumHands: 1,
        modelComplexity: 1,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5
      });
      hands.onResults(onResults);

      if (window.Camera) {
        camera = new window.Camera(video, {
          onFrame: async () => {
            if (videoRef.current && hands) await hands.send({ image: videoRef.current });
          },
          width: 1280,
          height: 720
        });
        camera.start();
      }
    }

    return () => {
      if (camera) camera.stop();
      if (hands) hands.close();
    };
  }, [loadLevel]);

  const toggleMute = () => {
    const m = sound.toggleMute();
    setIsMuted(m);
  };

  const switchLevel = (lvlNum: number) => {
    if (canvasRef.current) {
      loadLevel(lvlNum, canvasRef.current.width, canvasRef.current.height);
    }
  };

  const nextLevel = () => {
    const nxt = levelRef.current >= 4 ? 1 : levelRef.current + 1;
    switchLevel(nxt);
  };
  nextLevelRef.current = nextLevel;

  const resetCurrentLevel = () => {
    switchLevel(levelRef.current);
  };

  return (
    <div className="flex w-full h-screen bg-[#121212] overflow-hidden font-roboto text-[#e3e3e3]">
      {/* MOBILE WARNING */}
      <div className="fixed inset-0 z-[100] bg-[#121212] flex flex-col items-center justify-center p-8 text-center md:hidden">
        <Monitor className="w-16 h-16 text-[#ef5350] mb-6 animate-pulse" />
        <h2 className="text-2xl font-bold text-[#e3e3e3] mb-4">Desktop View Required</h2>
        <p className="text-[#c4c7c5] max-w-md text-lg">
          Please maximize on a desktop for webcam tracking and 2D physics.
        </p>
      </div>

      {/* LEFT: Game Canvas */}
      <div ref={gameContainerRef} className="flex-1 relative h-full overflow-hidden">
        <video ref={videoRef} className="absolute hidden" playsInline />
        <canvas ref={canvasRef} className="absolute inset-0" />

        {/* Loading */}
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#121212] z-50">
            <div className="flex flex-col items-center">
              <Loader2 className="w-12 h-12 text-[#fbc02d] animate-spin mb-4" />
              <p className="text-[#e3e3e3] text-lg font-medium">Initializing Physics & Vision...</p>
            </div>
          </div>
        )}

        {/* TOP-LEFT HUD: SCORE & LEVEL SELECTOR */}
        <div className="absolute top-6 left-6 z-40 flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-[#1e1e1e]/90 backdrop-blur-md px-5 py-3 rounded-[28px] border border-[#444746] shadow-2xl flex items-center gap-4">
              <div className="bg-[#fbc02d]/20 p-2.5 rounded-full">
                <Trophy className="w-5 h-5 text-[#fbc02d]" />
              </div>
              <div>
                <p className="text-[10px] text-[#c4c7c5] uppercase tracking-wider font-semibold">Level {level} Score</p>
                <p className="text-2xl font-bold text-white leading-none">{score.toLocaleString()}</p>
              </div>
            </div>

            <div className="bg-[#1e1e1e]/90 backdrop-blur-md px-4 py-3 rounded-full border border-[#444746] flex items-center gap-2 text-xs font-bold text-white">
              <span>Birds:</span>
              <div className="flex gap-1">
                {Array.from({ length: birdsLeft }).map((_, idx) => (
                  <span key={idx} className="text-base">{BIRD_CONFIG[selectedBird].icon}</span>
                ))}
              </div>
            </div>

            <button
              onClick={resetCurrentLevel}
              className="bg-[#1e1e1e]/90 backdrop-blur-md p-3.5 rounded-full border border-[#444746] hover:bg-[#2e2e2e] transition shadow-lg text-[#c4c7c5] hover:text-white"
              title="Restart Level"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              onClick={toggleMute}
              className="bg-[#1e1e1e]/90 backdrop-blur-md p-3.5 rounded-full border border-[#444746] hover:bg-[#2e2e2e] transition shadow-lg text-[#c4c7c5] hover:text-white"
              title={isMuted ? 'Unmute' : 'Mute'}
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-[#ef5350]" /> : <Volume2 className="w-4 h-4 text-[#66bb6a]" />}
            </button>

            <button
              onClick={() => setShowGestureGuide(!showGestureGuide)}
              className="bg-[#1e1e1e]/90 backdrop-blur-md px-3.5 py-3 rounded-full border border-[#444746] hover:bg-[#2e2e2e] transition shadow-lg text-[#c4c7c5] hover:text-white flex items-center gap-1.5 text-xs font-semibold"
            >
              <HelpCircle className="w-4 h-4 text-[#fbc02d]" />
              <span>Gestures</span>
            </button>
          </div>

          {/* LEVEL SELECTOR PILLS (LEVELS 1-4) */}
          <div className="flex items-center gap-2 bg-[#1e1e1e]/90 backdrop-blur-md p-1.5 rounded-full border border-[#444746] w-fit shadow-xl">
            <span className="text-[10px] uppercase font-bold text-gray-400 px-2">Levels:</span>
            {[1, 2, 3, 4].map(lvlNum => (
              <button
                key={lvlNum}
                onClick={() => switchLevel(lvlNum)}
                className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
                  level === lvlNum 
                    ? 'bg-[#fbc02d] text-black shadow-md scale-105' 
                    : 'text-gray-400 hover:text-white hover:bg-[#333]'
                }`}
              >
                Level {lvlNum}
              </button>
            ))}
          </div>
        </div>

        {/* TOP-CENTER GESTURE BADGE */}
        <div className="absolute top-6 left-1/2 -translate-x-1/2 z-40">
          <div className="bg-[#1e1e1e]/95 backdrop-blur-md px-5 py-2.5 rounded-full border border-[#444746] shadow-2xl flex items-center gap-3">
            <span className="text-xl">{GESTURE_LABELS[currentGesture]?.icon || '🖐️'}</span>
            <div className="flex flex-col">
              <span className="text-xs font-bold uppercase tracking-wider text-white">
                {GESTURE_LABELS[currentGesture]?.label || 'Ready'}
              </span>
              <span className="text-[11px] text-[#9e9e9e] leading-none mt-0.5">
                {GESTURE_LABELS[currentGesture]?.hint}
              </span>
            </div>
          </div>
        </div>

        {/* SLINGSHOT PULL POWER GAUGE OVERLAY */}
        {pullPowerPct > 0 && (
          <div 
            className="absolute z-40 pointer-events-none flex flex-col items-center gap-1"
            style={{ left: `${SLINGSHOT_X}px`, bottom: '260px', transform: 'translateX(-50%)' }}
          >
            <div className="bg-[#1e1e1e]/90 backdrop-blur-md px-3 py-1 rounded-full border border-[#fbc02d] flex items-center gap-1.5 shadow-lg">
              <Gauge className="w-3.5 h-3.5 text-[#fbc02d]" />
              <span className="text-xs font-bold text-white font-mono">{pullPowerPct}% POWER</span>
            </div>
            <div className="w-24 h-2 bg-[#333] rounded-full overflow-hidden border border-white/20">
              <div 
                className="h-full bg-gradient-to-r from-[#66bb6a] via-[#fbc02d] to-[#e53935] transition-all"
                style={{ width: `${pullPowerPct}%` }}
              />
            </div>
          </div>
        )}

        {/* COMPACT BOTTOM-LEFT HUD: BIRD ROSTER ARSENAL */}
        <div className="absolute bottom-3 left-6 z-40">
          <div className="bg-[#1e1e1e]/85 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-[#444746]/70 shadow-lg flex items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 pl-1 pr-1">Birds:</span>
            {(['red', 'speed', 'bomb', 'split', 'terence'] as BirdType[]).map(type => {
              const isSel = selectedBird === type;
              const cfg = BIRD_CONFIG[type];
              return (
                <button
                  key={type}
                  onClick={() => setSelectedBird(type)}
                  className={`px-2.5 py-1 rounded-full flex items-center gap-1 font-bold text-[11px] transition-all ${
                    isSel 
                      ? 'bg-white text-black shadow-md scale-105' 
                      : 'bg-[#2a2a2a]/90 text-[#c4c7c5] hover:bg-[#383838] hover:text-white'
                  }`}
                  title={`${cfg.label}: ${cfg.desc}`}
                >
                  <span className="text-xs">{cfg.icon}</span>
                  <span className="hidden xl:inline">{cfg.label.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* LEVEL CLEARED OVERLAY WITH STARS */}
        {levelCleared && (
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm z-50 flex flex-col items-center justify-center">
            <div className="bg-[#1e1e1e] p-8 rounded-3xl border border-[#444746] shadow-2xl text-center max-w-sm w-full animate-in fade-in zoom-in duration-300">
              {/* Star Rating Display */}
              <div className="flex justify-center gap-2 mb-3">
                {[1, 2, 3].map(s => (
                  <Star 
                    key={s} 
                    className={`w-9 h-9 ${s <= stars ? 'text-[#ffd54f] fill-[#ffd54f] animate-bounce' : 'text-gray-600'}`} 
                  />
                ))}
              </div>
              <h2 className="text-2xl font-bold text-white mb-1">Level {level} Demolished!</h2>
              <p className="text-xs text-[#66bb6a] font-bold mb-4 font-mono">
                {stars === 3 ? '⭐⭐⭐ 3 STARS - MASTER DEMOLITION!' : stars === 2 ? '⭐⭐ 2 STARS - GREAT SHOT!' : '⭐ 1 STAR - CLEARED!'}
              </p>
              <p className="text-xs text-[#9e9e9e] mb-6">Target pigs cleared! Unused birds awarded bonus points!</p>
              
              <div className="flex justify-center gap-3">
                <button
                  onClick={resetCurrentLevel}
                  className="px-5 py-2.5 rounded-full bg-[#333] hover:bg-[#444] text-white font-bold text-xs flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" /> Replay
                </button>
                <button
                  onClick={nextLevel}
                  className="px-6 py-2.5 rounded-full bg-[#fbc02d] hover:bg-[#f9a825] text-black font-extrabold text-xs flex items-center gap-2 shadow-lg"
                >
                  <span className="text-sm">👍</span>
                  <span>{level >= 4 ? 'Loop to Level 1' : 'Next Level'}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Hand Gesture Hint to Advance */}
              <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-center gap-1.5 text-xs text-[#fbc02d] font-semibold animate-pulse">
                <span>👍</span>
                <span>Show Thumbs Up to Camera to Advance!</span>
              </div>
            </div>
          </div>
        )}

        {/* GAME OVER OVERLAY */}
        {gameOver && (
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm z-50 flex flex-col items-center justify-center">
            <div className="bg-[#1e1e1e] p-8 rounded-3xl border border-[#444746] shadow-2xl text-center max-w-sm w-full animate-in fade-in zoom-in duration-300">
              <span className="text-5xl mb-4 block">🐷</span>
              <h2 className="text-2xl font-bold text-white mb-2">Pigs Survived!</h2>
              <p className="text-sm text-[#9e9e9e] mb-6">You ran out of birds. Try using Big Terence or the Black Bomb Bird to take down the stone columns!</p>
              
              <div className="flex justify-center gap-3">
                <button
                  onClick={resetCurrentLevel}
                  className="px-6 py-2.5 rounded-full bg-[#ef5350] hover:bg-[#e53935] text-white font-extrabold text-xs flex items-center gap-2 shadow-lg"
                >
                  <RotateCcw className="w-4 h-4" /> Try Again
                </button>
              </div>
            </div>
          </div>
        )}

        {/* GESTURE GUIDE MODAL */}
        {showGestureGuide && (
          <div className="absolute top-24 left-6 z-50 bg-[#1e1e1e]/95 backdrop-blur-md p-5 rounded-2xl border border-[#444746] shadow-2xl w-84">
            <div className="flex items-center justify-between pb-3 border-b border-[#333] mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#fbc02d]" />
                <h3 className="font-bold text-sm text-white">Demolition Gestures</h3>
              </div>
              <button onClick={() => setShowGestureGuide(false)} className="text-gray-400 hover:text-white text-xs font-bold">✕</button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="flex items-start gap-2.5">
                <span className="text-xl">👌</span>
                <div>
                  <p className="font-bold text-white">Pinch & Pull</p>
                  <p className="text-gray-400">Grab the bird in the left slingshot, drag back along the parabolic arc, release to shoot.</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="text-xl">✊</span>
                <div>
                  <p className="font-bold text-[#ff5722]">Closed Fist (Bomb Bird)</p>
                  <p className="text-gray-400">Arms the explosive Black Bomb Bird that blows structures apart on impact.</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="text-xl">✌️</span>
                <div>
                  <p className="font-bold text-[#039be5]">Peace Sign (Triple Split)</p>
                  <p className="text-gray-400">Arms the Blue Triple Bird that splits mid-air into 3 projectiles.</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="text-xl">👍</span>
                <div>
                  <p className="font-bold text-[#fbc02d]">Thumbs Up (Next Level Trigger)</p>
                  <p className="text-gray-400">Shows thumbs up to immediately trigger and advance to the next level.</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="text-xl">🖐️</span>
                <div>
                  <p className="font-bold text-[#66bb6a]">Open Palm (AI Weak-Point Scan)</p>
                  <p className="text-gray-400">Prompts Gemini 3 Flash to locate the structural keystone of the fortress.</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* RIGHT: Gemini Structural Telemetry Panel */}
      <div className="w-[380px] bg-[#1e1e1e] border-l border-[#444746] flex flex-col h-full overflow-hidden shadow-2xl">
        <div className="p-5 border-b-4 border-[#fbc02d] bg-[#252525] flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BrainCircuit className="w-5 h-5 text-[#fbc02d]" />
              <h2 className="font-bold text-sm tracking-widest uppercase text-[#fbc02d]">
                Demolition Tactical AI
              </h2>
            </div>
            {isAiThinking && <Loader2 className="w-4 h-4 animate-spin text-white/50" />}
          </div>

          <p className="text-[#e3e3e3] text-sm leading-relaxed font-bold">
            {aiHint}
          </p>

          {aiRationale && (
            <div className="flex gap-2 mt-1">
              <p className="text-[#fbc02d] text-xs italic opacity-90 leading-tight">
                {aiRationale}
              </p>
            </div>
          )}
        </div>

        <div className="p-3 border-b border-[#444746] bg-[#1e1e1e] flex items-center justify-between text-[#757575]">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Demolition Physics Engine</span>
          </div>
          <span className="text-[10px] font-mono text-[#66bb6a] flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" /> 60 FPS
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Hand Pose Telemetry */}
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
                <span className="text-gray-500 text-[10px] uppercase block">Armed Bird</span>
                <span className="font-bold uppercase text-[#fbc02d]">{selectedBird}</span>
              </div>
            </div>
          </div>

          {/* Vision Input */}
          {debugInfo?.screenshotBase64 && (
            <div>
              <div className="flex items-center gap-2 mb-2 text-[#c4c7c5] text-xs font-bold uppercase tracking-wider">
                <Eye className="w-3 h-3" /> Vision Input to Gemini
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

          {/* AI Metrics */}
          {debugInfo && (
            <div>
              <div className="flex items-center gap-2 mb-2 text-[#c4c7c5] text-xs font-bold uppercase tracking-wider">
                <BrainCircuit className="w-3 h-3" /> Analysis Metrics
              </div>
              <div className="grid grid-cols-2 gap-2 mb-3">
                <div className="bg-[#2a2a2a] p-2 rounded border border-[#444746]">
                  <p className="text-[10px] text-gray-500 mb-1">Latency</p>
                  <p className="text-[#fbc02d] font-mono font-bold">{debugInfo.latency}ms</p>
                </div>
                <div className="bg-[#2a2a2a] p-2 rounded border border-[#444746]">
                  <p className="text-[10px] text-gray-500 mb-1">Pigs Remaining</p>
                  <p className="text-[#66bb6a] font-mono font-bold">
                    {pigs.current.filter(p => p.alive).length}
                  </p>
                </div>
              </div>

              {debugInfo.rawResponse && (
                <div>
                  <p className="text-[10px] text-gray-500 mb-1">Raw Directive</p>
                  <div className="bg-[#121212] p-3 rounded-lg border border-[#444746] font-mono text-[11px] text-[#fbc02d] max-h-36 overflow-y-auto whitespace-pre-wrap">
                    {debugInfo.rawResponse}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="p-3 bg-[#252525] border-t border-[#444746] text-center">
          <p className="text-[10px] text-gray-500 font-medium">Angry Birds AR • Powered by Google Gemini 3 Flash</p>
        </div>
      </div>
    </div>
  );
};

export default AngryBirdsSlingshot;
