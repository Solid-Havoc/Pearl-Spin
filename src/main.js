// main.js — entry point only. Grabs the canvas and starts the loop.

import { CANVAS_WIDTH, CANVAS_HEIGHT } from './config.js';
import { startGameLoop }               from './gameLoop.js';

const canvas = document.getElementById('gameCanvas');
canvas.width  = CANVAS_WIDTH;
canvas.height = CANVAS_HEIGHT;

startGameLoop(canvas);
