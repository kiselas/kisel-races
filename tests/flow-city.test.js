import { test, expect } from 'vitest';
import { full } from './full.js';
test.each(['normal', 'dense'])('с потоком и ящиками все доезжают до финиша: city, %s', flow => full(expect, 'city', 'normal', flow), 60000);
