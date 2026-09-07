/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GestureType, Point } from '../types';

export interface Landmark {
  x: number;
  y: number;
  z?: number;
}

export interface GestureDetectionResult {
  gesture: GestureType;
  confidence: number;
  handPos: Point;
  pinchDist: number;
  isIndexExtended: boolean;
  isMiddleExtended: boolean;
  isRingExtended: boolean;
  isPinkyExtended: boolean;
  isThumbExtended: boolean;
  indexTipPos: Point;
}

function dist(p1: Landmark, p2: Landmark): number {
  return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
}

export class GestureClassifier {
  private lastTriggerTimes: Record<string, number> = {};
  private history: GestureType[] = [];
  private readonly historyLimit = 6;

  public classify(landmarks: Landmark[], canvasWidth: number, canvasHeight: number): GestureDetectionResult {
    const wrist = landmarks[0];
    const thumbTip = landmarks[4];
    const thumbMcp = landmarks[2];
    const indexTip = landmarks[8];
    const indexPip = landmarks[6];
    const middleTip = landmarks[12];
    const middlePip = landmarks[10];
    const ringTip = landmarks[16];
    const ringPip = landmarks[14];
    const pinkyTip = landmarks[20];
    const pinkyPip = landmarks[18];

    // Distance to wrist normalized
    const dWristIndexTip = dist(indexTip, wrist);
    const dWristIndexPip = dist(indexPip, wrist);
    const dWristMiddleTip = dist(middleTip, wrist);
    const dWristMiddlePip = dist(middlePip, wrist);
    const dWristRingTip = dist(ringTip, wrist);
    const dWristRingPip = dist(ringPip, wrist);
    const dWristPinkyTip = dist(pinkyTip, wrist);
    const dWristPinkyPip = dist(pinkyPip, wrist);
    const dWristThumbTip = dist(thumbTip, wrist);
    const dWristThumbMcp = dist(thumbMcp, wrist);

    // Finger extension flags (invariant to rotation by comparing tip-to-wrist vs pip-to-wrist)
    const isIndexExtended = dWristIndexTip > dWristIndexPip * 1.15;
    const isMiddleExtended = dWristMiddleTip > dWristMiddlePip * 1.15;
    const isRingExtended = dWristRingTip > dWristRingPip * 1.15;
    const isPinkyExtended = dWristPinkyTip > dWristPinkyPip * 1.15;
    const isThumbExtended = dWristThumbTip > dWristThumbMcp * 1.2;

    const pinchDist = dist(indexTip, thumbTip);

    const handPos: Point = {
      x: ((indexTip.x + thumbTip.x) / 2) * canvasWidth,
      y: ((indexTip.y + thumbTip.y) / 2) * canvasHeight
    };

    const indexTipPos: Point = {
      x: indexTip.x * canvasWidth,
      y: indexTip.y * canvasHeight
    };

    let rawGesture: GestureType = 'idle';
    let confidence = 0.8;

    // 1. Pinch Detection (Thumb & Index tips very close)
    if (pinchDist < 0.055) {
      rawGesture = 'pinch';
      confidence = 1 - (pinchDist / 0.055);
    }
    // 2. Peace / V-Sign (Index & Middle extended, Ring & Pinky closed)
    else if (isIndexExtended && isMiddleExtended && !isRingExtended && !isPinkyExtended && pinchDist > 0.07) {
      rawGesture = 'peace';
      confidence = 0.95;
    }
    // 3. Thumbs Up (Thumb extended and pointing above wrist, other 4 fingers curled)
    else if (!isIndexExtended && !isMiddleExtended && !isRingExtended && !isPinkyExtended && thumbTip.y < thumbMcp.y) {
      rawGesture = 'thumbs_up';
      confidence = 0.9;
    }
    // 4. Closed Fist (All 4 main fingers curled tight, thumb tucked)
    else if (!isIndexExtended && !isMiddleExtended && !isRingExtended && !isPinkyExtended) {
      rawGesture = 'fist';
      confidence = 0.92;
    }
    // 5. Open Palm (All fingers extended and spread out)
    else if (isThumbExtended && isIndexExtended && isMiddleExtended && isRingExtended && isPinkyExtended && pinchDist > 0.09) {
      rawGesture = 'open_palm';
      confidence = 0.95;
    }
    // 6. Pointing (Index finger extended alone)
    else if (isIndexExtended && !isMiddleExtended && !isRingExtended && !isPinkyExtended && pinchDist > 0.08) {
      rawGesture = 'pointing';
      confidence = 0.85;
    }

    // Add to temporal history for smoothing
    this.history.push(rawGesture);
    if (this.history.length > this.historyLimit) {
      this.history.shift();
    }

    // Majority vote in history
    const counts: Record<string, number> = {};
    for (const g of this.history) {
      counts[g] = (counts[g] || 0) + 1;
    }

    let smoothedGesture: GestureType = rawGesture;
    let maxCount = 0;
    for (const [g, count] of Object.entries(counts)) {
      if (count > maxCount && count >= Math.floor(this.historyLimit / 2)) {
        maxCount = count;
        smoothedGesture = g as GestureType;
      }
    }

    return {
      gesture: smoothedGesture,
      confidence,
      handPos,
      pinchDist,
      isIndexExtended,
      isMiddleExtended,
      isRingExtended,
      isPinkyExtended,
      isThumbExtended,
      indexTipPos
    };
  }

  public canTrigger(actionKey: string, cooldownMs = 800): boolean {
    const now = performance.now();
    const last = this.lastTriggerTimes[actionKey] || 0;
    if (now - last >= cooldownMs) {
      this.lastTriggerTimes[actionKey] = now;
      return true;
    }
    return false;
  }
}
