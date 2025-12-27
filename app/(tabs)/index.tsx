import * as Haptics from "expo-haptics";
import { Accelerometer } from "expo-sensors";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

const { width, height } = Dimensions.get("window");
const CELL_SIZE = 20;
const BALL_RADIUS = 8;
const MAZE_WIDTH = Math.floor((width * 0.9) / CELL_SIZE);
const MAZE_HEIGHT = Math.floor((height * 0.6) / CELL_SIZE);
const WALL_THICKNESS = 2;

type Cell = {
  x: number;
  y: number;
  walls: { top: boolean; right: boolean; bottom: boolean; left: boolean };
  visited: boolean;
};

type Position = { x: number; y: number };

export default function MazeGame() {
  const [maze, setMaze] = useState<Cell[][]>([]);
  const [ballPosition, setBallPosition] = useState<Position>({ x: 0, y: 0 });
  const [goalPosition, setGoalPosition] = useState<Position>({ x: 0, y: 0 });
  const [isGameWon, setIsGameWon] = useState(false);
  const [isGenerating, setIsGenerating] = useState(true);

  //Fix for “ball not moving”: keep latest accelerometer handler in a ref
  const accelHandlerRef = useRef<(data: { x: number; y: number; z: number }) => void>(() => {});

  //Profiling refs
  const mazeStartRef = useRef<number>(0);
  const accelCountRef = useRef<number>(0);

  const initMaze = () => {
    const newMaze: Cell[][] = [];
    for (let y = 0; y < MAZE_HEIGHT; y++) {
      const row: Cell[] = [];
      for (let x = 0; x < MAZE_WIDTH; x++) {
        row.push({
          x,
          y,
          walls: { top: true, right: true, bottom: true, left: true },
          visited: false,
        });
      }
      newMaze.push(row);
    }
    return newMaze;
  };

  // Maze stored in ref so collision checks always use latest maze
  const mazeRef = useRef<Cell[][]>(initMaze());

  //Profiling: log accelerometer updates per second (basic profiling requirement)
  useEffect(() => {
    const id = setInterval(() => {
      console.log("Accelerometer updates/sec:", accelCountRef.current);
      accelCountRef.current = 0;
    }, 1000);

    return () => clearInterval(id);
  }, []);

  // Generate maze using iterative DFS
  const generateMaze = useCallback(() => {
    //Profiling: measure maze generation time (basic profiling requirement)
    mazeStartRef.current = Date.now();
    console.log("Maze generation started...");
    setIsGenerating(true);

    requestAnimationFrame(() => {
      const newMaze = initMaze();
      const stack: Cell[] = [];
      let current = newMaze[0][0];
      current.visited = true;

      let visitedCount = 1;
      const totalCells = MAZE_WIDTH * MAZE_HEIGHT;

      while (visitedCount < totalCells) {
        const { x, y } = current;
        const neighbors: Cell[] = [];

        if (y > 0 && !newMaze[y - 1][x].visited) neighbors.push(newMaze[y - 1][x]); // top
        if (x < MAZE_WIDTH - 1 && !newMaze[y][x + 1].visited) neighbors.push(newMaze[y][x + 1]); // right
        if (y < MAZE_HEIGHT - 1 && !newMaze[y + 1][x].visited) neighbors.push(newMaze[y + 1][x]); // bottom
        if (x > 0 && !newMaze[y][x - 1].visited) neighbors.push(newMaze[y][x - 1]); // left

        if (neighbors.length > 0) {
          const next = neighbors[Math.floor(Math.random() * neighbors.length)];
          stack.push(current);

          const dx = next.x - current.x;
          const dy = next.y - current.y;

          if (dx === 1) {
            current.walls.right = false;
            next.walls.left = false;
          } else if (dx === -1) {
            current.walls.left = false;
            next.walls.right = false;
          }

          if (dy === 1) {
            current.walls.bottom = false;
            next.walls.top = false;
          } else if (dy === -1) {
            current.walls.top = false;
            next.walls.bottom = false;
          }

          next.visited = true;
          current = next;
          visitedCount++;
        } else if (stack.length > 0) {
          current = stack.pop()!;
        }
      }

      const start = { x: 0, y: 0 };
      const goal = { x: MAZE_WIDTH - 1, y: MAZE_HEIGHT - 1 };

      const newBallPos = {
        x: start.x * CELL_SIZE + CELL_SIZE / 2,
        y: start.y * CELL_SIZE + CELL_SIZE / 2,
      };
      const newGoalPos = {
        x: goal.x * CELL_SIZE + CELL_SIZE / 2,
        y: goal.y * CELL_SIZE + CELL_SIZE / 2,
      };

      requestAnimationFrame(() => {
        mazeRef.current = newMaze;
        setBallPosition(newBallPos);
        setGoalPosition(newGoalPos);
        setMaze(newMaze);
        setIsGameWon(false);
        setIsGenerating(false);

        const ms = Date.now() - mazeStartRef.current;
        console.log(`Maze generation finished in ${ms} ms`);
      });
    });
  }, []);

  const checkWallCollision = useCallback((newX: number, newY: number, radius: number) => {
    if (!mazeRef.current || !mazeRef.current.length) return false;

    const cellX = Math.floor(newX / CELL_SIZE);
    const cellY = Math.floor(newY / CELL_SIZE);

    if (cellX < 0 || cellY < 0 || cellX >= MAZE_WIDTH || cellY >= MAZE_HEIGHT) return true;

    const cell = mazeRef.current[cellY]?.[cellX];
    if (!cell) return true;

    const cellLeft = cellX * CELL_SIZE;
    const cellRight = cellLeft + CELL_SIZE;
    const cellTop = cellY * CELL_SIZE;
    const cellBottom = cellTop + CELL_SIZE;

    const ballLeft = newX - radius;
    const ballRight = newX + radius;
    const ballTop = newY - radius;
    const ballBottom = newY + radius;

    if (cell.walls.left && ballLeft <= cellLeft) return true;
    if (cell.walls.right && ballRight >= cellRight) return true;
    if (cell.walls.top && ballTop <= cellTop) return true;
    if (cell.walls.bottom && ballBottom >= cellBottom) return true;

    return false;
  }, []);

  const checkGoal = useCallback(
    (x: number, y: number) => {
      const dx = x - goalPosition.x;
      const dy = y - goalPosition.y;
      return Math.sqrt(dx * dx + dy * dy) < BALL_RADIUS * 2;
    },
    [goalPosition]
  );

  // Accelerometer movement
  const handleAccelerometer = useCallback(
    (data: { x: number; y: number; z: number }) => {
      //Profiling: count updates
      accelCountRef.current++;

      if (isGameWon || isGenerating) return;

      const SCALE_FACTOR = 10;
      const { x, y } = data;

      setBallPosition((prev) => {
        // Mapping for your device:
        // - tilt right => ball right
        // - forward/back was reversed on your phone, so we use +y
        const moveX = -x * SCALE_FACTOR;
        const moveY = y * SCALE_FACTOR;

        let newX = prev.x + moveX;
        let newY = prev.y + moveY;

        newX = Math.max(BALL_RADIUS, Math.min(MAZE_WIDTH * CELL_SIZE - BALL_RADIUS, newX));
        newY = Math.max(BALL_RADIUS, Math.min(MAZE_HEIGHT * CELL_SIZE - BALL_RADIUS, newY));

        if (checkWallCollision(newX, prev.y, BALL_RADIUS)) newX = prev.x;
        if (checkWallCollision(prev.x, newY, BALL_RADIUS)) newY = prev.y;

        if (checkGoal(newX, newY)) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          setIsGameWon(true);
          Alert.alert("Congratulations!", "You won the game!", [{ text: "Play Again", onPress: generateMaze }]);
        }

        return { x: newX, y: newY };
      });
    },
    [isGameWon, isGenerating, checkGoal, checkWallCollision, generateMaze]
  );

  //Keep the ref pointing to the newest handler (fixes stale closure)
  useEffect(() => {
    accelHandlerRef.current = handleAccelerometer;
  }, [handleAccelerometer]);

  useEffect(() => {
    generateMaze();

    if (Platform.OS === "web") {
      console.log("Running on web - accelerometer not available");
      return;
    }

    Accelerometer.setUpdateInterval(16); // ~60fps

    //Listener calls the ref, so it always uses latest state
    const sub = Accelerometer.addListener((data) => accelHandlerRef.current(data));

    Accelerometer.isAvailableAsync().then((result) => {
      console.log("Accelerometer available:", result);
    });

    return () => {
      sub.remove();
    };
  }, [generateMaze]);

  const renderMaze = () => (
    <View style={styles.mazeLayer}>
      {maze.map((row, y) =>
        row.map((cell, x) => (
          <View
            key={`${x}-${y}`}
            style={[
              styles.cell,
              {
                left: x * CELL_SIZE,
                top: y * CELL_SIZE,
              },
            ]}
          >
            {cell.walls.top && <View style={[styles.wall, styles.topWall]} />}
            {cell.walls.right && <View style={[styles.wall, styles.rightWall]} />}
            {cell.walls.bottom && <View style={[styles.wall, styles.bottomWall]} />}
            {cell.walls.left && <View style={[styles.wall, styles.leftWall]} />}
          </View>
        ))
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Tilt Maze Game</Text>

      <View style={styles.mazeContainer}>
        {renderMaze()}

        {/* Goal */}
        <View
          style={[
            styles.goal,
            {
              left: goalPosition.x - BALL_RADIUS,
              top: goalPosition.y - BALL_RADIUS,
              width: BALL_RADIUS * 2,
              height: BALL_RADIUS * 2,
              borderRadius: BALL_RADIUS,
            },
          ]}
        />

        {/* Ball */}
        <View
          style={[
            styles.ball,
            {
              left: ballPosition.x - BALL_RADIUS,
              top: ballPosition.y - BALL_RADIUS,
              width: BALL_RADIUS * 2,
              height: BALL_RADIUS * 2,
              borderRadius: BALL_RADIUS,
            },
          ]}
        />
      </View>

      <TouchableOpacity
        style={[styles.resetButton, isGenerating && styles.disabledButton]}
        onPress={isGenerating ? undefined : generateMaze}
        disabled={isGenerating}
      >
        <Text style={styles.resetButtonText}>{isGenerating ? "Generating..." : "New Maze"}</Text>
      </TouchableOpacity>

      {isGenerating && (
        <View style={styles.loadingOverlay}>
          <View style={styles.loadingContent}>
            <ActivityIndicator size="large" color="#2ecc71" />
            <Text style={styles.loadingText}>Generating Maze...</Text>
          </View>
        </View>
      )}

      <Text style={styles.instructions}>Tilt your device to move the ball to the red goal.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f0f0f0",
    alignItems: "center",
    paddingTop: 50,
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    marginBottom: 20,
    color: "#333",
  },
  mazeContainer: {
    width: MAZE_WIDTH * CELL_SIZE,
    height: MAZE_HEIGHT * CELL_SIZE,
    backgroundColor: "#fff",
    borderRadius: 8,
    overflow: "hidden",
    elevation: 3,
    position: "relative",
  },
  mazeLayer: {
    position: "absolute",
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
  },
  cell: {
    position: "absolute",
    width: CELL_SIZE,
    height: CELL_SIZE,
  },
  wall: {
    position: "absolute",
    backgroundColor: "#333",
  },
  topWall: { top: 0, left: 0, right: 0, height: WALL_THICKNESS },
  rightWall: { top: 0, right: 0, bottom: 0, width: WALL_THICKNESS },
  bottomWall: { bottom: 0, left: 0, right: 0, height: WALL_THICKNESS },
  leftWall: { top: 0, left: 0, bottom: 0, width: WALL_THICKNESS },
  ball: { position: "absolute", backgroundColor: "#3498db", zIndex: 10 },
  goal: { position: "absolute", backgroundColor: "#e74c3c", zIndex: 5 },
  resetButton: {
    marginTop: 20,
    paddingVertical: 12,
    paddingHorizontal: 30,
    backgroundColor: "#2ecc71",
    borderRadius: 25,
    elevation: 3,
  },
  resetButtonText: { color: "white", fontSize: 16, fontWeight: "bold" },
  disabledButton: { opacity: 0.6 },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 1000,
  },
  loadingContent: {
    backgroundColor: "white",
    padding: 20,
    borderRadius: 10,
    alignItems: "center",
  },
  loadingText: { marginTop: 10, fontSize: 16, color: "#333" },
  instructions: {
    marginTop: 20,
    color: "#666",
    textAlign: "center",
    paddingHorizontal: 20,
  },
});
