import { test, expect } from 'vitest';
import { full } from './full.js';
test.each(['normal', 'dense'])('с потоком и ящиками все доезжают до финиша: forest, %s', flow => full(expect, 'forest', 'normal', flow), 60000);
