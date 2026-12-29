import { test, expect } from 'vitest';
import { full } from './full.js';
test.each(['easy', 'normal', 'hard'])('все доезжают до финиша: city, %s', level => full(expect, 'city', level), 60000);
