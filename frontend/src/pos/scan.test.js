import test from 'node:test';
import assert from 'node:assert/strict';
import { createKeyBuffer } from './scan.js';

const type = (buffer, text, start, gap) => [...text, 'Enter'].map((key, i) => buffer(key.length === 1 || key === 'Enter' ? key : key, start + i * gap)).at(-1);

test('máy quét gõ nhanh rồi Enter thì nhận ra mã', () => {
  assert.equal(type(createKeyBuffer(), '8930000000001', 1000, 8), '8930000000001');
});

test('gõ tay chậm không bị coi là máy quét', () => {
  assert.equal(type(createKeyBuffer(), '8930000000001', 1000, 120), null);
});

test('chuỗi quá ngắn không phải mã vạch', () => {
  assert.equal(type(createKeyBuffer(), '12345', 1000, 8), null);
});

test('phím Shift máy quét chèn vào không làm đứt mã', () => {
  const buffer = createKeyBuffer();
  const keys = ['Shift', 'S', 'C', 'M', '-', '0', '1', 'Enter'];
  assert.equal(keys.map((key, i) => buffer(key, i * 5)).at(-1), 'SCM-01');
});

test('chữ gõ tay trước đó không dính vào mã quét', () => {
  const buffer = createKeyBuffer();
  buffer('a', 0);
  assert.equal(type(buffer, '893000', 500, 8), '893000');
});
