# 🎯 Shooting Ball (Gemini Slingshot AR)

An Augmented Reality (AR) Bubble Shooter game powered by **Google MediaPipe Hands** computer vision and **Google Gemini 3 Flash** tactical strategy AI. Play hands-free in front of your webcam using real-time hand gestures, unleash explosive power-ups, trigger cascading avalanches, and listen to dynamic procedural Web Audio synthesizer sound effects.

---

## ✨ Features

- **👌 Real-Time Hand Gesture Controls**:
  - **Pinch & Pull**: Aim the slingshot with predictive reflective bank-shot trajectory lines.
  - **✊ Closed Fist**: Arm **Bomb Mode** — fires an explosive projectile that detonates surrounding bubbles on impact.
  - **✌️ Peace Sign (V-Sign)**: Arm **Triple Volley** — launches a 3-way split shot.
  - **👍 Thumbs Up**: Quick-cycles ammo color without touching the mouse.
  - **🖐️ Open Palm**: Prompts an on-demand AI tactical board scan from Gemini 3 Flash.
  - **☝️ Air Pointing**: Hover your index finger over the bottom palette to air-select ammo colors.
- **⚡ Avalanche Physics**: Popping ceiling anchors causes hanging bubble clusters to detach, tumble with gravity & ground bounces, and award avalanche combo multipliers.
- **🔊 Procedural Web Audio FX**: Custom synthesizer generating slingshot stretch tension, snap release, pentatonic pop chords, deep bass bomb rumbles, and sci-fi chimes with zero external audio assets.
- **🧠 Gemini 3 Flash Strategy Engine**: Real-time vision analysis recommending high-value clusters, avalanches, and color choices.

---

## 🚀 Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variable
Create a `.env` file in the root directory:
```env
GEMINI_API_KEY=your_google_gemini_api_key
```
*(Get your free API key at [Google AI Studio](https://aistudio.google.com/))*

### 3. Run Locally
```bash
npm run dev
```
Open your browser at `http://localhost:3000`. Allow camera permissions when prompted.

---

## 🌐 Deploy to Vercel

1. Push this repository to GitHub.
2. Import the project in [Vercel](https://vercel.com).
3. Under **Environment Variables**, add:
   - Key: `GEMINI_API_KEY`
   - Value: `your_gemini_api_key`
4. Deploy! Vercel will automatically build the project with Vite using `vercel.json`.

---

## 🛠️ Tech Stack
- **Framework**: React 19 + TypeScript + Vite
- **Computer Vision**: Google MediaPipe Hands
- **AI Model**: Google Gemini 3 Flash (`@google/genai`)
- **Styling**: Tailwind CSS + Material Design dark palette
- **Audio**: Web Audio API (procedural synthesis)
- **Deployment**: Vercel
