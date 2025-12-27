# Tilt Maze Game (Expo / React Native)

Mobile game where the player guides a ball through a randomly generated maze by tilting the device.

## Features
- Random maze generation (DFS)
- Ball movement using device tilt (Accelerometer via expo-sensors)
- Collision detection with maze walls
- Goal detection + haptic feedback (expo-haptics)
- Basic profiling via console logs (maze generation time, accelerometer updates/sec)

## Tech stack
- Expo + React Native
- expo-sensors (Accelerometer)
- expo-haptics

## Run locally
```bash
npm install
npx expo start
