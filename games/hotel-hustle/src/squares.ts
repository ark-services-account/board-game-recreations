/** Icon paths (24 × 24, even-odd) and colours for each kind of square, shared by the 3D and flat boards. */
export const SQUARE_ICONS = {
  buy: 'M3 11.2 11.2 3H20a1 1 0 0 1 1 1v8.8L12.8 21a1.5 1.5 0 0 1-2.1 0L3 13.3a1.5 1.5 0 0 1 0-2.1Zm13.5-6.7a2 2 0 1 0 0 4a2 2 0 1 0 0-4Z',
  permit: 'M8 3h8v2h3v16H5V5h3V3Zm1.5 1.5v2h5v-2h-5Zm6.3 6.2-4.6 4.6-2.6-2.6-1.4 1.4 4 4 6-6-1.4-1.4Z',
  build: 'M12 2.5 21 9v12h-6v-6H9v6H3V9l9-6.5Zm0 4.2-1 2.1-2.3.3 1.7 1.6-.4 2.3 2-1.1 2 1.1-.4-2.3 1.7-1.6-2.3-.3-1-2.1Z',
  door: 'M6 3h12v18h2v1.5H4V21h2V3Zm2 2v16h8V5H8Zm5.5 7a1 1 0 1 0 0 2a1 1 0 1 0 0-2Z',
  start: 'M5 3h2v18H5V3Zm3 1h11l-2.5 4L19 12H8V4Z',
} as const;
export const SQUARE_COLOURS: Record<string, string> = { buy: '#2f9e57', permit: '#ef8a22', build: '#d9a21b', door: '#e2453c', start: '#f6efe0' };

