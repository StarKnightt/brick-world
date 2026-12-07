// Classic toy plastic colours. Stored as linear RGB for the instance buffers.
import { Color } from 'three/webgpu';

const HEX = {
  red: 0xc4160c,
  darkRed: 0x7a1010,
  orange: 0xf57a10,
  yellow: 0xf7c317,
  lightYellow: 0xf9e08a,
  lime: 0x9ac423,
  brightGreen: 0x3f9b34,
  green: 0x22772f,
  darkGreen: 0x12492b,
  olive: 0x77752b,
  blue: 0x0a57b8,
  darkBlue: 0x0c3566,
  mediumBlue: 0x3f8ed2,
  azure: 0x36aebf,
  sandBlue: 0x5e748f,
  white: 0xeeece4,
  tan: 0xd9bd83,
  darkTan: 0x948360,
  brown: 0x5b2c13,
  darkBrown: 0x3a1c0c,
  nougat: 0xc98b5c,
  lightGrey: 0x9ea2a2,
  darkGrey: 0x56595b,
  asphalt: 0x60666c,
  black: 0x17191b,
  pink: 0xf07fa6,
  lavender: 0xa88bc9,
  skin: 0xf5bd1f,
  glass: 0x243a4a,
  glow: 0xffc46b,
  water: 0x5fc3e0,
  waterDeep: 0x1b6fae,
  lakeBed: 0x0d3f6e,
  lakeShallow: 0x1d7fa6,
  cardboard: 0x9c6b3c,
};

export const C = {};
for (const [name, hex] of Object.entries(HEX)) C[name] = new Color(hex);
export const HEXES = HEX;
