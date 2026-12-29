import { test, expect } from 'vitest';
import { full } from './full.js';
test.each(['easy', 'normal', 'hard'])('все доезжают до финиша: forest, %s', level => full(expect, 'forest', level), 60000);
